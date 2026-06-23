const express   = require('express');
const router    = express.Router();
const QRCode    = require('qrcode');
const { requireAuth } = require('../middleware/auth');
const { db }          = require('../database');

// Public QR scan page — no auth required
router.get('/c/:id', async (req, res) => {
  const computer = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!computer) return res.status(404).render('404', { title: 'ไม่พบข้อมูล' });
  res.render('computer-info', { title: `ทะเบียน: ${computer.name}`, computer });
});

// All admin routes require auth
router.use(requireAuth);

// List computers
router.get('/admin/computers', (req, res) => {
  const computers = db.prepare('SELECT * FROM computers ORDER BY created_at DESC').all();
  res.render('admin/computers', { title: 'ทะเบียนคอมพิวเตอร์', computers });
});

// New computer form
router.get('/admin/computers/new', (req, res) => {
  res.render('admin/computer-form', { title: 'เพิ่มทะเบียนคอมพิวเตอร์', computer: null });
});

// Create computer
router.post('/admin/computers', (req, res) => {
  const f = req.body;
  const result = db.prepare(`
    INSERT INTO computers (asset_no, name, brand, model, serial_no, cpu, ram, storage, os,
      mac_address, ip_address, department, location, owner, purchase_date, warranty_exp, status, note)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    (f.asset_no||'').trim(), (f.name||'').trim(), (f.brand||'').trim(), (f.model||'').trim(),
    (f.serial_no||'').trim(), (f.cpu||'').trim(), (f.ram||'').trim(), (f.storage||'').trim(),
    (f.os||'').trim(), (f.mac_address||'').trim(), (f.ip_address||'').trim(),
    (f.department||'').trim(), (f.location||'').trim(), (f.owner||'').trim(),
    (f.purchase_date||'').trim(), (f.warranty_exp||'').trim(),
    (f.status||'ปกติ').trim(), (f.note||'').trim()
  );
  req.flash('success', 'เพิ่มทะเบียนคอมพิวเตอร์เรียบร้อยแล้ว');
  res.redirect(`/admin/computers/${result.lastInsertRowid}`);
});

// View computer detail + QR
router.get('/admin/computers/:id', async (req, res) => {
  const computer = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!computer) { req.flash('error', 'ไม่พบข้อมูล'); return res.redirect('/admin/computers'); }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const qrUrl   = `${baseUrl}/c/${computer.id}`;
  const qrSvg   = await QRCode.toString(qrUrl, { type: 'svg', width: 200, margin: 1 });

  res.render('admin/computer-detail', {
    title: `ทะเบียน: ${computer.name}`,
    computer,
    qrSvg,
    qrUrl,
  });
});

// Edit form
router.get('/admin/computers/:id/edit', (req, res) => {
  const computer = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!computer) { req.flash('error', 'ไม่พบข้อมูล'); return res.redirect('/admin/computers'); }
  res.render('admin/computer-form', { title: 'แก้ไขทะเบียนคอมพิวเตอร์', computer });
});

// Update computer
router.post('/admin/computers/:id/edit', (req, res) => {
  const f = req.body;
  db.prepare(`
    UPDATE computers SET asset_no=?, name=?, brand=?, model=?, serial_no=?, cpu=?, ram=?,
      storage=?, os=?, mac_address=?, ip_address=?, department=?, location=?, owner=?,
      purchase_date=?, warranty_exp=?, status=?, note=?, updated_at=datetime('now')
    WHERE id=?
  `).run(
    (f.asset_no||'').trim(), (f.name||'').trim(), (f.brand||'').trim(), (f.model||'').trim(),
    (f.serial_no||'').trim(), (f.cpu||'').trim(), (f.ram||'').trim(), (f.storage||'').trim(),
    (f.os||'').trim(), (f.mac_address||'').trim(), (f.ip_address||'').trim(),
    (f.department||'').trim(), (f.location||'').trim(), (f.owner||'').trim(),
    (f.purchase_date||'').trim(), (f.warranty_exp||'').trim(),
    (f.status||'ปกติ').trim(), (f.note||'').trim(),
    req.params.id
  );
  req.flash('success', 'แก้ไขข้อมูลเรียบร้อยแล้ว');
  res.redirect(`/admin/computers/${req.params.id}`);
});

// Delete computer
router.post('/admin/computers/:id/delete', (req, res) => {
  db.prepare('DELETE FROM computers WHERE id = ?').run(req.params.id);
  req.flash('success', 'ลบข้อมูลเรียบร้อยแล้ว');
  res.redirect('/admin/computers');
});

// Download QR as PNG data URL (for printing)
router.get('/admin/computers/:id/qr.png', async (req, res) => {
  const computer = db.prepare('SELECT * FROM computers WHERE id = ?').get(req.params.id);
  if (!computer) return res.status(404).send('Not found');
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const qrUrl   = `${baseUrl}/c/${computer.id}`;
  const buffer  = await QRCode.toBuffer(qrUrl, { width: 400, margin: 2 });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `attachment; filename="qr-${computer.id}.png"`);
  res.send(buffer);
});

module.exports = router;
