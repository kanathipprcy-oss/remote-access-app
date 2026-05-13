const puppeteer = require('puppeteer');

async function generatePDF(submission, config, outputPath) {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  try {
    const page = await browser.newPage();
    await page.setContent(buildHTML(submission, config), { waitUntil: 'networkidle0', timeout: 30000 });
    await page.pdf({
      path:            outputPath,
      format:          'A4',
      printBackground: true,
      margin:          { top: '15mm', right: '18mm', bottom: '15mm', left: '18mm' }
    });
  } finally {
    await browser.close();
  }
}

function esc(s) {
  if (!s) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('th-TH', {
    day: '2-digit', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok'
  });
}

function fmtDateEn(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok'
  });
}

function buildHTML(submission, config) {
  const fields = Object.values(submission.data || {});
  const rows = fields.map(f => `
    <tr>
      <td class="lbl">
        <span class="lbl-th">${esc(f.label_th || f.label)}</span>
        <span class="lbl-en">${esc(f.label)}</span>
      </td>
      <td class="val">${esc(f.value) || '<span style="color:#9ca3af">—</span>'}</td>
    </tr>`).join('');

  const now  = new Date();
  const issueDate = now.toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Bangkok' });

  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<style>
@import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;600;700&display=swap');

* { margin:0; padding:0; box-sizing:border-box; }

body {
  font-family: 'Sarabun', 'TH Sarabun New', Arial, sans-serif;
  font-size: 14px;
  color: #1a1a2e;
  background: white;
  line-height: 1.7;
}

.page { padding: 0; }

/* Header */
.header {
  background: linear-gradient(135deg, #1e3a5f 0%, #2d6a9f 100%);
  color: white;
  padding: 22px 28px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header-left .org { font-size: 13px; opacity: 0.85; margin-bottom: 3px; }
.header-left .title-th { font-size: 20px; font-weight: 700; }
.header-left .title-en { font-size: 13px; opacity: 0.8; margin-top: 2px; }

.doc-box {
  background: rgba(255,255,255,0.15);
  border: 1.5px solid rgba(255,255,255,0.4);
  border-radius: 8px;
  padding: 10px 16px;
  text-align: center;
  min-width: 170px;
}
.doc-box .code-lbl { font-size: 10px; opacity: 0.8; margin-bottom: 3px; }
.doc-box .code-val { font-size: 17px; font-weight: 700; letter-spacing: 1px; }
.doc-box .status-pill {
  display: inline-block;
  margin-top: 5px;
  background: #10b981;
  padding: 2px 10px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 600;
}

/* Meta bar */
.meta-bar {
  background: #f0f4f8;
  border-bottom: 1px solid #cbd5e0;
  padding: 8px 28px;
  display: flex;
  gap: 30px;
  font-size: 12px;
  color: #4a5568;
}
.meta-bar span b { color: #1e3a5f; }

/* Content */
.content { padding: 20px 28px; }

.section-head {
  font-size: 13px;
  font-weight: 700;
  color: white;
  background: #1e3a5f;
  padding: 6px 14px;
  border-radius: 4px;
  margin-bottom: 0;
}

table.data-tbl {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 20px;
}
table.data-tbl tr:nth-child(even) td { background: #f8fafc; }
.lbl {
  padding: 9px 14px;
  width: 36%;
  border: 1px solid #e2e8f0;
  vertical-align: top;
}
.lbl-th { display: block; font-weight: 600; color: #1e3a5f; font-size: 13px; }
.lbl-en { display: block; font-size: 10px; color: #9ca3af; }
.val {
  padding: 9px 14px;
  border: 1px solid #e2e8f0;
  font-size: 13px;
  vertical-align: top;
}

/* Admin note */
.note-box {
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-left: 4px solid #f59e0b;
  border-radius: 6px;
  padding: 10px 14px;
  margin-bottom: 20px;
  font-size: 13px;
}
.note-box .note-lbl { font-weight: 700; color: #92400e; margin-bottom: 3px; }

/* Approval */
.approval-section {
  margin-top: 24px;
  border-top: 2px solid #1e3a5f;
  padding-top: 20px;
}
.approval-title {
  text-align: center;
  font-size: 15px;
  font-weight: 700;
  color: #1e3a5f;
  margin-bottom: 16px;
}

.stamp-wrap { text-align: center; margin-bottom: 20px; }
.stamp {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 110px;
  height: 110px;
  border: 3px solid #059669;
  border-radius: 50%;
  color: #059669;
  font-weight: 700;
}
.stamp .s1 { font-size: 20px; }
.stamp .s2 { font-size: 10px; }

.sig-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}
.sig-box {
  border: 1px solid #cbd5e0;
  border-radius: 6px;
  padding: 14px;
  min-height: 90px;
  position: relative;
}
.sig-label {
  position: absolute;
  bottom: 8px;
  left: 0; right: 0;
  text-align: center;
  font-size: 11px;
  color: #6b7280;
  border-top: 1px solid #e2e8f0;
  margin: 0 14px;
  padding-top: 5px;
}

/* Footer */
.footer {
  margin-top: 30px;
  border-top: 1px solid #e2e8f0;
  padding: 10px 28px;
  font-size: 10px;
  color: #9ca3af;
  display: flex;
  justify-content: space-between;
}
</style>
</head>
<body>
<div class="page">

  <div class="header">
    <div class="header-left">
      <div class="org">${esc(config.org_name || 'Organization')}</div>
      <div class="title-th">แบบฟอร์มขอเข้าถึงระบบจากระยะไกล</div>
      <div class="title-en">Remote Access Request Form</div>
    </div>
    <div class="doc-box">
      <div class="code-lbl">รหัสเอกสาร / Document Code</div>
      <div class="code-val">${esc(submission.document_code)}</div>
      <div class="status-pill">✓ APPROVED</div>
    </div>
  </div>

  <div class="meta-bar">
    <span>เลขที่คำขอ / Request No.: <b>#${submission.id}</b></span>
    <span>วันที่ยื่น / Submitted: <b>${fmtDate(submission.submitted_at)}</b></span>
    <span>วันที่อนุมัติ / Approved: <b>${fmtDate(submission.reviewed_at)}</b></span>
    <span>วันที่ออกเอกสาร / Issued: <b>${issueDate}</b></span>
  </div>

  <div class="content">

    <div class="section-head">ข้อมูลผู้ขอ / Requester Information</div>
    <table class="data-tbl">
      ${rows}
    </table>

    ${submission.admin_note ? `
    <div class="note-box">
      <div class="note-lbl">หมายเหตุจากผู้ดูแล / Admin Note</div>
      <div>${esc(submission.admin_note)}</div>
    </div>` : ''}

    <div class="approval-section">
      <div class="approval-title">การอนุมัติ / Authorization</div>
      <div class="stamp-wrap">
        <div class="stamp">
          <span class="s1">อนุมัติ</span>
          <span class="s2">APPROVED</span>
        </div>
      </div>
      <div class="sig-grid">
        <div class="sig-box">
          <div style="height:55px"></div>
          <div class="sig-label">ลายเซ็นผู้ขอ / Requester Signature</div>
        </div>
        <div class="sig-box">
          <div style="height:55px"></div>
          <div class="sig-label">ลายเซ็นผู้อนุมัติ / Approver Signature</div>
        </div>
      </div>
    </div>

  </div>

  <div class="footer">
    <span>${esc(config.org_name || 'Organization')} | ${esc(submission.document_code)}</span>
    <span>Generated: ${fmtDateEn(now)} (ICT)</span>
    <span>เอกสารนี้ออกโดยระบบอัตโนมัติ</span>
  </div>

</div>
</body>
</html>`;
}

module.exports = { generatePDF };
