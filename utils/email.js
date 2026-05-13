const nodemailer = require('nodemailer');

function createTransporter() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransporter({
    host:   process.env.SMTP_HOST,
    port:   parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth:   { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

const APP_URL = () => process.env.APP_URL || 'http://localhost:3000';
const FROM    = () => process.env.SMTP_FROM || process.env.SMTP_USER;

async function sendSubmissionNotification(submission, config) {
  const t = createTransporter();
  if (!t || !config.notification_email) return;

  const link = `${APP_URL()}/admin/submissions/${submission.id}`;

  await t.sendMail({
    from:    FROM(),
    to:      config.notification_email,
    subject: `[Remote Access] New Request #${submission.id} — ${submission.submitter_name || 'Unknown'}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <div style="background:#1e3a5f;color:white;padding:20px;border-radius:8px 8px 0 0">
          <h2 style="margin:0">📋 New Remote Access Request</h2>
        </div>
        <div style="border:1px solid #e2e8f0;padding:20px;border-radius:0 0 8px 8px">
          <p>มีคำขอเข้าถึงระบบจากระยะไกลใหม่ / A new remote access request has been submitted.</p>
          <table style="width:100%;border-collapse:collapse;margin:15px 0">
            <tr style="background:#f8fafc">
              <td style="padding:10px;font-weight:bold;border:1px solid #e2e8f0;width:35%">Request ID</td>
              <td style="padding:10px;border:1px solid #e2e8f0">#${submission.id}</td>
            </tr>
            <tr>
              <td style="padding:10px;font-weight:bold;border:1px solid #e2e8f0">Name / ชื่อ</td>
              <td style="padding:10px;border:1px solid #e2e8f0">${submission.submitter_name || '—'}</td>
            </tr>
            <tr style="background:#f8fafc">
              <td style="padding:10px;font-weight:bold;border:1px solid #e2e8f0">Email</td>
              <td style="padding:10px;border:1px solid #e2e8f0">${submission.submitter_email || '—'}</td>
            </tr>
          </table>
          <a href="${link}" style="display:inline-block;background:#1e3a5f;color:white;padding:12px 24px;
            text-decoration:none;border-radius:6px;font-weight:bold">
            Review Request →
          </a>
        </div>
        <p style="color:#9ca3af;font-size:12px;margin-top:10px">
          ${config.org_name || 'Remote Access Portal'}
        </p>
      </div>`
  });
}

async function sendApprovalEmail(submission, docCode, note) {
  const t = createTransporter();
  if (!t || !submission.submitter_email) return;

  await t.sendMail({
    from:    FROM(),
    to:      submission.submitter_email,
    subject: `✅ [Remote Access] คำขออนุมัติแล้ว / Approved — ${docCode}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <div style="background:#065f46;color:white;padding:20px;border-radius:8px 8px 0 0">
          <h2 style="margin:0">✅ คำขอของคุณได้รับการอนุมัติ</h2>
          <p style="margin:5px 0 0">Your request has been approved</p>
        </div>
        <div style="border:1px solid #e2e8f0;padding:20px;border-radius:0 0 8px 8px">
          <table style="width:100%;border-collapse:collapse;margin:15px 0">
            <tr style="background:#d1fae5">
              <td style="padding:10px;font-weight:bold;border:1px solid #a7f3d0">Document Code / รหัสเอกสาร</td>
              <td style="padding:10px;border:1px solid #a7f3d0;font-size:18px;font-weight:bold;color:#065f46">${docCode}</td>
            </tr>
            <tr>
              <td style="padding:10px;font-weight:bold;border:1px solid #e2e8f0">Request ID</td>
              <td style="padding:10px;border:1px solid #e2e8f0">#${submission.id}</td>
            </tr>
          </table>
          ${note ? `<div style="background:#fffbeb;border-left:4px solid #f59e0b;padding:12px;margin-top:10px">
            <strong>หมายเหตุ / Note:</strong> ${note}
          </div>` : ''}
          <p style="margin-top:20px;color:#6b7280">กรุณาเก็บรหัสเอกสารนี้ไว้เป็นหลักฐาน<br>
          Please keep this document code for your records.</p>
        </div>
      </div>`
  });
}

async function sendRejectionEmail(submission, note) {
  const t = createTransporter();
  if (!t || !submission.submitter_email) return;

  await t.sendMail({
    from:    FROM(),
    to:      submission.submitter_email,
    subject: `❌ [Remote Access] คำขอถูกปฏิเสธ / Request Rejected`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
        <div style="background:#7f1d1d;color:white;padding:20px;border-radius:8px 8px 0 0">
          <h2 style="margin:0">❌ คำขอของคุณถูกปฏิเสธ</h2>
          <p style="margin:5px 0 0">Your request has been rejected</p>
        </div>
        <div style="border:1px solid #e2e8f0;padding:20px;border-radius:0 0 8px 8px">
          <p>คำขอหมายเลข #${submission.id} ของคุณไม่ได้รับการอนุมัติ</p>
          ${note ? `<div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px;margin-top:10px">
            <strong>เหตุผล / Reason:</strong> ${note}
          </div>` : ''}
          <p style="margin-top:20px;color:#6b7280">หากมีข้อสงสัย กรุณาติดต่อผู้ดูแลระบบ<br>
          If you have questions, please contact the administrator.</p>
        </div>
      </div>`
  });
}

module.exports = { sendSubmissionNotification, sendApprovalEmail, sendRejectionEmail };
