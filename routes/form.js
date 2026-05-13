const express = require('express');
const router  = express.Router();
const { db }  = require('../database');
const { sendSubmissionNotification } = require('../utils/email');

// GET / — public form
router.get('/', (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  if (!config || !config.is_active) {
    return res.render('form-disabled', { title: 'Form Not Available' });
  }
  const fields = JSON.parse(config.fields || '[]');
  res.render('form', { title: config.form_title_th || config.form_title, config, fields });
});

// POST /submit
router.post('/submit', async (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  if (!config || !config.is_active) {
    return res.status(400).send('Form is not active.');
  }

  const fields = JSON.parse(config.fields || '[]');
  const data   = {};
  let submitterName  = '';
  let submitterEmail = '';

  for (const field of fields) {
    const val = (req.body[field.id] || '').trim();
    if (field.required && !val) {
      req.flash('error', `กรุณากรอกข้อมูล: ${field.label_th || field.label}`);
      return res.redirect('/');
    }
    data[field.id] = { label: field.label, label_th: field.label_th, value: val, type: field.type };

    if (field.type === 'email' && val) submitterEmail = val;
    if (!submitterName && (field.id === 'f_name' || field.label.toLowerCase().includes('name')) && val) {
      submitterName = val;
    }
  }

  const result = db.prepare(
    'INSERT INTO submissions (data, submitter_name, submitter_email) VALUES (?, ?, ?)'
  ).run(JSON.stringify(data), submitterName, submitterEmail);

  const subId = result.lastInsertRowid;

  // Non-blocking email notification
  if (config.notification_email) {
    sendSubmissionNotification(
      { id: subId, submitter_name: submitterName, submitter_email: submitterEmail },
      config
    ).catch(err => console.error('Email error:', err.message));
  }

  res.redirect(`/success/${subId}`);
});

// GET /success/:id
router.get('/success/:id', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) return res.redirect('/');
  res.render('success', { title: 'ส่งคำขอสำเร็จ', submission: sub });
});

module.exports = router;
