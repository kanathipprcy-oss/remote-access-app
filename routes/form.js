const express = require('express');
const router  = express.Router();
const { db }  = require('../database');
const { sendSubmissionNotification } = require('../utils/email');

router.get('/', (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  if (!config || !config.is_active) {
    return res.render('form-disabled', { title: 'Form Not Available' });
  }
  res.render('form', { title: 'บันทึกการเข้า Remote Access เครื่องวิเคราะห์', config });
});

router.post('/submit', async (req, res) => {
  const config = db.prepare('SELECT * FROM form_config WHERE id = 1').get();
  if (!config || !config.is_active) return res.status(400).send('Form is not active.');

  const b = req.body;

  if (!b.info_analyzer_name || !b.info_analyzer_name.trim()) {
    req.flash('error', 'กรุณากรอกชื่อเครื่องวิเคราะห์');
    return res.redirect('/');
  }
  if (!b.s1_company || !b.s1_company.trim()) {
    req.flash('error', 'กรุณากรอกชื่อบริษัท');
    return res.redirect('/');
  }
  if (!b.s1_email || !b.s1_email.trim()) {
    req.flash('error', 'กรุณากรอกอีเมล');
    return res.redirect('/');
  }
  const methods = Array.isArray(b.s1_method) ? b.s1_method : (b.s1_method ? [b.s1_method] : []);
  if (methods.length === 0) {
    req.flash('error', 'กรุณาเลือกช่องทาง Remote Access อย่างน้อย 1 ช่องทาง');
    return res.redirect('/');
  }

  const configFields = JSON.parse(config.fields || '[]');
  for (const f of configFields) {
    if (f.required && !(b[`extra_${f.id}`] || '').trim()) {
      req.flash('error', `กรุณากรอก${f.label_th || f.label}`);
      return res.redirect('/');
    }
  }
  if (!b.s5_1_name || !b.s5_1_name.trim()) {
    req.flash('error', 'กรุณากรอกชื่อ-นามสกุลเจ้าหน้าที่บริษัท');
    return res.redirect('/');
  }

  const data = {
    info: {
      department:    (b.info_department    || '').trim(),
      analyzer_name: (b.info_analyzer_name || '').trim(),
      machine_no:    (b.info_machine_no    || '').trim(),
      location:      (b.info_location      || '').trim(),
      record_date:   (b.info_record_date   || '').trim(),
    },
    s1: {
      company:      (b.s1_company      || '').trim(),
      phone:        (b.s1_phone        || '').trim(),
      email:        (b.s1_email        || '').trim(),
      method:       methods,
      method_other: (b.s1_method_other || '').trim(),
    },
    s2: {
      access_date: (b.s2_access_date || '').trim(),
      start_time:  (b.s2_start_time  || '').trim(),
      end_time:    (b.s2_end_time    || '').trim(),
      purpose:     (b.s2_purpose     || '').trim(),
      work_done:   (b.s2_work_done   || '').trim(),
      systems:     (b.s2_systems     || '').trim(),
    },
    s3: {
      items: [
        { label: 'มีการเปลี่ยนแปลงค่าตั้งค่า',           value: b.s3_1 || '', detail: (b.s3_1_detail || '').trim() },
        { label: 'มีการอัปเดตโปรแกรม/ซอฟต์แวร์',         value: b.s3_2 || '', detail: (b.s3_2_detail || '').trim() },
        { label: 'มีการติดตั้ง/ถอนการติดตั้ง',            value: b.s3_3 || '', detail: (b.s3_3_detail || '').trim() },
        { label: 'มีการแก้ไขระบบ/ฐานข้อมูล',             value: b.s3_4 || '', detail: (b.s3_4_detail || '').trim() },
        { label: 'มีการเปลี่ยนแปลงอื่น ๆ',               value: b.s3_5 || '', detail: (b.s3_5_detail || '').trim() },
      ],
      all_changes: (b.s3_all_changes || '').trim(),
    },
    s4: {
      items: [
        { label: 'เครื่องวิเคราะห์ใช้งานได้ตามปกติหลังดำเนินการ', value: b.s4_1 || '', detail: (b.s4_1_detail || '').trim() },
        { label: 'ผลการตรวจสอบค่าตั้งค่า',                         value: b.s4_2 || '', detail: (b.s4_2_detail || '').trim() },
        { label: 'มีผลกระทบต่อการใช้งานหรือไม่',                  value: b.s4_3 || '', detail: (b.s4_3_detail || '').trim() },
        { label: 'มีข้อมูลสูญหายหรือผิดปกติ',                     value: b.s4_4 || '', detail: (b.s4_4_detail || '').trim() },
        { label: 'ได้บันทึกเหตุการณ์เรียบร้อยแล้ว',               value: b.s4_5 || '', detail: (b.s4_5_detail || '').trim() },
      ],
      note: (b.s4_note || '').trim(),
    },
    s5: {
      requester: {
        name:      (b.s5_1_name     || '').trim(),
        position:  (b.s5_1_position || '').trim(),
        date:      (b.s5_1_date     || '').trim(),
        signature: (b.sig_5_1       || '').trim(),
      },
      lab_staff: {
        name:      (b.s5_2_name     || '').trim(),
        position:  (b.s5_2_position || '').trim(),
        date:      (b.s5_2_date     || '').trim(),
        signature: (b.sig_5_2       || '').trim(),
      },
      approver: {
        name:      (b.s5_3_name     || '').trim(),
        position:  (b.s5_3_position || '').trim(),
        date:      (b.s5_3_date     || '').trim(),
        signature: (b.sig_5_3       || '').trim(),
      },
    },
    s6: {
      note:               (b.s6_note               || '').trim(),
      attachment:         (b.s6_attachment          || 'ไม่มี').trim(),
      attachment_detail:  (b.s6_attachment_detail   || '').trim(),
    },
    extra_fields: configFields.map(f => ({
      label_th: f.label_th || f.label,
      label:    f.label || f.label_th,
      type:     f.type,
      value:    (b[`extra_${f.id}`] || '').trim(),
    })),
  };

  const submitterName  = data.s1.company;
  const submitterEmail = data.s1.email;

  const result = db.prepare(
    'INSERT INTO submissions (data, submitter_name, submitter_email) VALUES (?, ?, ?)'
  ).run(JSON.stringify(data), submitterName, submitterEmail);

  const subId = result.lastInsertRowid;

  if (config.notification_email) {
    sendSubmissionNotification(
      { id: subId, submitter_name: submitterName, submitter_email: submitterEmail },
      config
    ).catch(err => console.error('Email error:', err.message));
  }

  res.redirect(`/success/${subId}`);
});

router.get('/success/:id', (req, res) => {
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(req.params.id);
  if (!sub) return res.redirect('/');
  res.render('success', { title: 'ส่งแบบฟอร์มสำเร็จ', submission: sub });
});

module.exports = router;
