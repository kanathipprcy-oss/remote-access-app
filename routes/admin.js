const express      = require('express');
const router       = express.Router();
const path         = require('path');
const fs           = require('fs');
const { requireAuth } = require('../middleware/auth');
const { db }          = require('../database');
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

  const config2    = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  const docCode    = config2.doc_code || 'SD-Fo-04-MI-BM-036';
  const pdfFilename = `${docCode.replace(/[^a-zA-Z0-9-_]/g, '_')}_${sub.id}`;
  const note        = (req.body.note || '').trim();

  db.prepare(`UPDATE submissions SET status='approved', document_code=?, admin_note=?,
    reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(docCode, note, req.session.user.id, sub.id);

  // Generate PDF
  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(sub.id);
  updated.data  = JSON.parse(updated.data || '{}');
  const config  = db.prepare('SELECT * FROM form_config WHERE id = 1').get();

  try {
    const pdfPath = path.join(__dirname, '..', 'pdfs', `${pdfFilename}.pdf`);
    await generatePDF(updated, config, pdfPath);
    db.prepare("UPDATE submissions SET pdf_path=? WHERE id=?")
      .run(`pdfs/${pdfFilename}.pdf`, sub.id);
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

// ── Preview PDF (inline) ──────────────────────────────────────────────────────

router.get('/submissions/:id/preview', async (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) { req.flash('error', 'Submission not found.'); return res.redirect('/admin/submissions'); }

  sub.data = JSON.parse(sub.data || '{}');
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();

  // If approved and PDF already exists, serve it inline
  if (sub.status === 'approved' && sub.pdf_path) {
    const pdfPath = path.join(__dirname, '..', sub.pdf_path);
    if (fs.existsSync(pdfPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="preview_${sub.id}.pdf"`);
      return fs.createReadStream(pdfPath).pipe(res);
    }
  }

  // Otherwise generate a temp PDF on the fly
  const tmpPath = path.join(__dirname, '..', 'pdfs', `_preview_${sub.id}_${Date.now()}.pdf`);
  try {
    await generatePDF(sub, config, tmpPath);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="preview_${sub.id}.pdf"`);
    const stream = fs.createReadStream(tmpPath);
    stream.pipe(res);
    stream.on('end', () => fs.unlink(tmpPath, () => {}));
  } catch (err) {
    if (fs.existsSync(tmpPath)) fs.unlink(tmpPath, () => {});
    req.flash('error', 'PDF preview failed: ' + err.message);
    res.redirect('/admin/submissions/' + sub.id);
  }
});

// ── Download PDF ──────────────────────────────────────────────────────────────

router.get('/submissions/:id/pdf', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub || sub.status !== 'approved') {
    req.flash('error', 'PDF not available.'); return res.redirect('/admin/submissions/' + req.params.id);
  }
  const pdfPath = path.join(__dirname, '..', sub.pdf_path);
  if (!fs.existsSync(pdfPath)) {
    req.flash('error', 'PDF file not found. Please regenerate.');
    return res.redirect('/admin/submissions/' + req.params.id);
  }
  res.download(pdfPath, path.basename(sub.pdf_path));
});

// ── Admin sign (5.2 & 5.3) ───────────────────────────────────────────────────

router.post('/submissions/:id/sign', async (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) { req.flash('error', 'Submission not found.'); return res.redirect('/admin/submissions'); }

  const data = JSON.parse(sub.data || '{}');
  if (!data.s5) data.s5 = {};

  data.s5.lab_staff = {
    name:      (req.body.s5_2_name     || '').trim(),
    position:  (req.body.s5_2_position || '').trim(),
    date:      (req.body.s5_2_date     || '').trim(),
    signature: (req.body.sig_5_2       || '').trim(),
  };
  data.s5.approver = {
    name:      (req.body.s5_3_name     || '').trim(),
    position:  (req.body.s5_3_position || '').trim(),
    date:      (req.body.s5_3_date     || '').trim(),
    signature: (req.body.sig_5_3       || '').trim(),
  };

  db.prepare('UPDATE submissions SET data = ? WHERE id = ?').run(JSON.stringify(data), sub.id);

  if (sub.status === 'approved' && sub.pdf_path) {
    const updatedSub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(sub.id);
    updatedSub.data = data;
    const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
    try {
      const pdfPath = path.join(__dirname, '..', sub.pdf_path);
      await generatePDF(updatedSub, config, pdfPath);
    } catch (err) {
      console.error('PDF regen error:', err.message);
    }
  }

  req.flash('success', 'บันทึกลายเซ็นเรียบร้อยแล้ว');
  res.redirect(`/admin/submissions/${sub.id}`);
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
    const pdfPath = path.join(__dirname, '..', sub.pdf_path);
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

// ── Users ─────────────────────────────────────────────────────────────────────

router.get('/users', (req, res) => {
  const users = db.prepare('SELECT id, email, full_name, is_active, created_at FROM users ORDER BY created_at ASC').all();
  res.render('admin/users', { title: 'Users', users });
});

router.post('/users/add', async (req, res) => {
  const { email, full_name, password } = req.body;
  if (!email || !full_name || !password) {
    req.flash('error', 'All fields are required.');
    return res.redirect('/admin/users');
  }
  if (password.length < 8) {
    req.flash('error', 'Password must be at least 8 characters.');
    return res.redirect('/admin/users');
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) {
    req.flash('error', 'An account with that email already exists.');
    return res.redirect('/admin/users');
  }
  const bcrypt = require('bcryptjs');
  const hash = await bcrypt.hash(password, 12);
  db.prepare('INSERT INTO users (email, password, full_name) VALUES (?, ?, ?)')
    .run(email.toLowerCase().trim(), hash, full_name.trim());
  req.flash('success', `Admin account created for ${full_name}.`);
  res.redirect('/admin/users');
});

router.post('/users/:id/toggle', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) { req.flash('error', 'User not found.'); return res.redirect('/admin/users'); }
  if (user.id === req.session.user.id) {
    req.flash('error', 'You cannot deactivate your own account.');
    return res.redirect('/admin/users');
  }
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(user.is_active ? 0 : 1, user.id);
  req.flash('success', `Account ${user.is_active ? 'deactivated' : 'activated'}.`);
  res.redirect('/admin/users');
});

// ── Settings ──────────────────────────────────────────────────────────────────

router.get('/settings', (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  res.render('admin/settings', { title: 'Settings', config });
});

router.post('/settings', (req, res) => {
  const { org_name, notification_email, is_active, doc_code } = req.body;

  const signers = [];
  let i = 0;
  while (req.body[`footer_role_${i}`] !== undefined) {
    signers.push({
      role:      (req.body[`footer_role_${i}`] || '').trim(),
      name:      (req.body[`footer_name_${i}`] || '').trim(),
      signature: (req.body[`footer_sig_${i}`]  || '').trim(),
    });
    i++;
  }
  const pdf_footer = signers.length ? JSON.stringify(signers) : null;

  db.prepare(`UPDATE form_config SET org_name=?, notification_email=?, is_active=?,
    pdf_footer=?, doc_code=?, updated_at=CURRENT_TIMESTAMP WHERE id=1`)
    .run(org_name, notification_email, is_active === 'on' ? 1 : 0, pdf_footer, (doc_code || 'SD-Fo-04-MI-BM-036').trim());
  req.flash('success', 'Settings saved.');
  res.redirect('/admin/settings');
});

module.exports = router;
