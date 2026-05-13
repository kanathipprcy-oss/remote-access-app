const express      = require('express');
const router       = express.Router();
const path         = require('path');
const fs           = require('fs');
const { requireAuth }              = require('../middleware/auth');
const { db, nextDocumentCode }     = require('../database');
const { generatePDF }              = require('../utils/pdf');
const { sendApprovalEmail, sendRejectionEmail } = require('../utils/email');

router.use(requireAuth);

// ── Dashboard ────────────────────────────────────────────────────────────────

router.get('/', (req, res) => {
  const pending  = db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE status='pending'").get().c;
  const approved = db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE status='approved'").get().c;
  const rejected = db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE status='rejected'").get().c;
  const recent   = db.prepare('SELECT * FROM submissions ORDER BY submitted_at DESC LIMIT 10').all();
  res.render('admin/dashboard', {
    title: 'Dashboard',
    stats: { pending, approved, rejected, total: pending + approved + rejected },
    recent
  });
});

// ── Submissions list ──────────────────────────────────────────────────────────

router.get('/submissions', (req, res) => {
  const status = req.query.status || 'all';
  const submissions = status === 'all'
    ? db.prepare('SELECT * FROM submissions ORDER BY submitted_at DESC').all()
    : db.prepare('SELECT * FROM submissions WHERE status = ? ORDER BY submitted_at DESC').all(status);
  res.render('admin/submissions', { title: 'Submissions', submissions, currentStatus: status });
});

// ── Submission detail ─────────────────────────────────────────────────────────

router.get('/submissions/:id', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) { req.flash('error', 'Submission not found.'); return res.redirect('/admin/submissions'); }
  sub.data = JSON.parse(sub.data || '{}');
  res.render('admin/submission-detail', { title: `Request #${sub.id}`, submission: sub });
});

// ── Approve ───────────────────────────────────────────────────────────────────

router.post('/submissions/:id/approve', async (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub || sub.status !== 'pending') {
    req.flash('error', 'Cannot approve this submission.');
    return res.redirect('/admin/submissions');
  }

  const docCode = nextDocumentCode();
  const note    = (req.body.note || '').trim();

  db.prepare(`UPDATE submissions SET status='approved', document_code=?, admin_note=?,
    reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(docCode, note, req.session.user.id, sub.id);

  // Generate PDF
  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(sub.id);
  updated.data  = JSON.parse(updated.data || '{}');
  const config  = db.prepare('SELECT * FROM form_config WHERE id = 1').get();

  try {
    const pdfPath = path.join(__dirname, '..', 'pdfs', `${docCode}.pdf`);
    await generatePDF(updated, config, pdfPath);
    db.prepare("UPDATE submissions SET pdf_path=? WHERE id=?")
      .run(`pdfs/${docCode}.pdf`, sub.id);
  } catch (err) {
    console.error('PDF error:', err.message);
    req.flash('error', 'Approved but PDF generation failed: ' + err.message);
  }

  if (updated.submitter_email) {
    sendApprovalEmail(updated, docCode, note)
      .catch(e => console.error('Email error:', e.message));
  }

  req.flash('success', `Approved ✓ Document code: ${docCode}`);
  res.redirect(`/admin/submissions/${sub.id}`);
});

// ── Reject ────────────────────────────────────────────────────────────────────

router.post('/submissions/:id/reject', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub || sub.status !== 'pending') {
    req.flash('error', 'Cannot reject this submission.');
    return res.redirect('/admin/submissions');
  }

  const note = (req.body.note || '').trim();
  db.prepare(`UPDATE submissions SET status='rejected', admin_note=?,
    reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(note, req.session.user.id, sub.id);

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(sub.id);
  if (updated.submitter_email) {
    sendRejectionEmail(updated, note)
      .catch(e => console.error('Email error:', e.message));
  }

  req.flash('success', 'Submission rejected.');
  res.redirect(`/admin/submissions/${sub.id}`);
});

// ── Download PDF ──────────────────────────────────────────────────────────────

router.get('/submissions/:id/pdf', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub || sub.status !== 'approved') {
    req.flash('error', 'PDF not available.'); return res.redirect('/admin/submissions/' + req.params.id);
  }
  const pdfPath = path.join(__dirname, '..', 'pdfs', `${sub.document_code}.pdf`);
  if (!fs.existsSync(pdfPath)) {
    req.flash('error', 'PDF file not found. Please regenerate.');
    return res.redirect('/admin/submissions/' + req.params.id);
  }
  res.download(pdfPath, `${sub.document_code}.pdf`);
});

// ── Regenerate PDF ────────────────────────────────────────────────────────────

router.post('/submissions/:id/regenerate-pdf', async (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub || sub.status !== 'approved') {
    req.flash('error', 'Cannot regenerate PDF.'); return res.redirect('/admin/submissions/' + req.params.id);
  }
  sub.data = JSON.parse(sub.data || '{}');
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  try {
    const pdfPath = path.join(__dirname, '..', 'pdfs', `${sub.document_code}.pdf`);
    await generatePDF(sub, config, pdfPath);
    req.flash('success', 'PDF regenerated successfully.');
  } catch (err) {
    req.flash('error', 'PDF generation failed: ' + err.message);
  }
  res.redirect('/admin/submissions/' + req.params.id);
});

// ── Form Builder ──────────────────────────────────────────────────────────────

router.get('/builder', (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  const fields = JSON.parse(config.fields || '[]');
  res.render('admin/builder', { title: 'Form Builder', config, fields: JSON.stringify(fields) });
});

router.post('/builder', (req, res) => {
  const { form_title, form_title_th, form_description, form_description_th, fields } = req.body;
  let parsed = [];
  try { parsed = JSON.parse(fields || '[]'); } catch { /* malformed JSON */ }

  db.prepare(`UPDATE form_config SET form_title=?, form_title_th=?, form_description=?,
    form_description_th=?, fields=?, updated_at=CURRENT_TIMESTAMP WHERE id=1`)
    .run(form_title, form_title_th, form_description, form_description_th, JSON.stringify(parsed));

  req.flash('success', 'Form configuration saved.');
  res.redirect('/admin/builder');
});

// ── Settings ──────────────────────────────────────────────────────────────────

router.get('/settings', (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  res.render('admin/settings', { title: 'Settings', config });
});

router.post('/settings', (req, res) => {
  const { org_name, notification_email, is_active } = req.body;
  db.prepare(`UPDATE form_config SET org_name=?, notification_email=?, is_active=?,
    updated_at=CURRENT_TIMESTAMP WHERE id=1`)
    .run(org_name, notification_email, is_active === 'on' ? 1 : 0);
  req.flash('success', 'Settings saved.');
  res.redirect('/admin/settings');
});

module.exports = router;
