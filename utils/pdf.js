const puppeteer = require('puppeteer');

async function generatePDF(submission, config, outputPath) {
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--single-process']
  });
  try {
    const page = await browser.newPage();
    await page.setContent(buildHTML(submission, config), { waitUntil: 'networkidle0', timeout: 30000 });
    await page.pdf({
      path:            outputPath,
      format:          'A4',
      printBackground: true,
      margin:          { top: '10mm', right: '15mm', bottom: '10mm', left: '15mm' }
    });
  } finally {
    await browser.close();
  }
}

function esc(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(d) {
  if (!d) return '';
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  try {
    const dt = new Date(d);
    if (!isNaN(dt)) {
      const dd = String(dt.getDate()).padStart(2, '0');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${dt.getFullYear()}`;
    }
  } catch {}
  return String(d);
}

function cb(checked) {
  return checked ? '&#9745;' : '&#9744;';
}

function dotLine(val, len) {
  const text = val ? esc(val) : '';
  return `<span class="dot-val">${text}</span><span class="dot-line"></span>`;
}

function buildHTML(submission, config) {
  const d = submission.data || {};
  const info = d.info || {};
  const s1   = d.s1   || {};
  const s2   = d.s2   || {};
  const s3   = d.s3   || {};
  const s4   = d.s4   || {};
  const s5   = d.s5   || {};
  const s6   = d.s6   || {};

  const s3items     = s3.items || [];
  const s4items     = s4.items || [];
  const requester   = s5.requester || {};
  const labStaff    = s5.lab_staff  || {};
  const approver    = s5.approver   || {};
  const extraFields = (d.extra_fields || []).filter(f => f.value);

  const methods = s1.method || [];

  const DOC_CODE = (config && config.doc_code) ? config.doc_code : 'SD-Fo-04-MI-BM-036';
  const LAB_NAME = (config && config.org_name) ? config.org_name : 'ห้องปฏิบัติการแบคทีเรียวิทยาและราวิทยา';
  const REVISION  = '00';
  const DOC_DATE  = '1 เม.ย. 2569';

  const defaultSigners = [
    { role: 'ผู้จัดทำ',    name: 'ทนพญ.สุรีรัตน์ เจะและ' },
    { role: 'ผู้ตรวจสอบ', name: 'ทนพญ.สุนทรา กาวิละ' },
    { role: 'ผู้อนุมัติ', name: 'ทนพญ.สุรีรัตน์ เจะและ' },
  ];
  const footerSigners = (config && config.pdf_footer)
    ? JSON.parse(config.pdf_footer)
    : defaultSigners;

  function pageHeader(pageNum, totalPages) {
    return `
    <table class="hdr-table">
      <tr>
        <td class="hdr-title">บันทึกการเข้า Remote Access เครื่องวิเคราะห์</td>
        <td class="hdr-code">${DOC_CODE}</td>
      </tr>
      <tr>
        <td class="hdr-sub" colspan="2">
          <span>${LAB_NAME}</span>
          <span>แก้ไขครั้งที่ ${REVISION}</span>
          <span>วันที่ประกาศใช้ ${DOC_DATE}</span>
          <span style="float:right">หน้า ${pageNum} จากทั้งหมด ${totalPages} หน้า</span>
        </td>
      </tr>
    </table>`;
  }

  const pageFooter = `
  <div class="doc-footer">
    <table class="signers-table">
      <tr>
        ${footerSigners.map(s => `
        <td>
          <div class="signer-role">${esc(s.role)}</div>
          <div class="sig-space">
            ${s.signature && s.signature.startsWith('data:image')
              ? `<img src="${s.signature}" style="height:34px;max-width:90%;object-fit:contain;display:block;margin:0 auto;padding-left:12px">`
              : ''}
          </div>
          <div class="signer-name">(${esc(s.name)})</div>
        </td>`).join('')}
      </tr>
    </table>
  </div>`;

  function signBox(sigData) {
    if (sigData && sigData.startsWith('data:image')) {
      return `<div class="sign-box"><img src="${sigData}"></div>`;
    }
    return `<div class="sign-box">ลายมือชื่อ / Signature</div>`;
  }

  function personBlock(num, title, person) {
    return `
    <div class="person-block">
      <div class="person-title">${num} ${title}</div>
      <div class="person-fields">
        <div class="person-name-row"><span class="p-lbl">ชื่อ-นามสกุล</span><span class="p-val">${esc(person.name)}&nbsp;</span></div>
      </div>
      <div class="person-fields">
        <div class="person-pos-row"><span class="p-lbl">ตำแหน่ง</span><span class="p-val">${esc(person.position)}&nbsp;</span></div>
        <div class="person-date-row"><span class="p-lbl">วันที่</span><span class="p-val">${fmtDate(person.date)}&nbsp;</span></div>
      </div>
      ${signBox(person.signature)}
    </div>`;
  }

  function s3Row(num, item) {
    const isYes = item.value === 'มี';
    return `
    <tr>
      <td class="item-num">${num}</td>
      <td class="item-lbl">${esc(item.label)}</td>
      <td class="item-cb" style="white-space:nowrap">
        ${cb(!isYes)} ไม่มี &nbsp; ${cb(isYes)} มี
        ${item.detail ? `<span class="detail-text">${esc(item.detail)}</span>` : ''}
      </td>
    </tr>`;
  }

  function s4Row(num, item) {
    const val = item.value || '';
    let opts = '';
    if (num === '4.1') opts = `${cb(val==='ใช่')} ใช่ &nbsp; ${cb(val==='ไม่ใช่')} ไม่ใช่`;
    else if (num === '4.2') opts = `${cb(val==='ปกติ')} ปกติ &nbsp; ${cb(val==='ไม่ปกติ')} ไม่ปกติ`;
    else if (num === '4.5') opts = `${cb(val==='ใช่')} ใช่ &nbsp; ${cb(val==='ไม่ใช่')} ไม่ใช่`;
    else opts = `${cb(val==='ไม่มี')} ไม่มี &nbsp; ${cb(val==='มี')} มี`;

    return `
    <tr>
      <td class="item-num">${num}</td>
      <td class="item-lbl">${esc(item.label)}</td>
      <td class="item-cb" style="white-space:nowrap">
        ${opts}
        ${item.detail ? `<span class="detail-text">${esc(item.detail)}</span>` : ''}
      </td>
    </tr>`;
  }

  const methodDisplay = ['TeamViewer','AnyDesk','VPN'].map(m =>
    `${cb(methods.includes(m))} ${m}`
  ).join(' &nbsp; ') +
  ` &nbsp; ${cb(methods.includes('อื่น ๆ'))} อื่น ๆ ${s1.method_other ? esc(s1.method_other) : ''}`;

  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<style>
@import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;600;700&display=swap');

* { margin:0; padding:0; box-sizing:border-box; }

body {
  font-family: 'Sarabun', 'TH Sarabun New', Arial, sans-serif;
  font-size: 12.5px;
  color: #111;
  background: #fff;
  line-height: 1.6;
  padding-bottom: 22mm;
}

.page {
  padding: 0;
  page-break-after: always;
}
.page:last-child { page-break-after: avoid; }

/* Fixed footer — appears at bottom of every page */
.doc-footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
}

/* Header */
.hdr-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 6px;
}
.hdr-table td { padding: 2px 4px; border: none; }
.hdr-title { font-size: 14px; font-weight: 700; width: 65%; }
.hdr-code  { font-size: 14px; font-weight: 700; text-align: right; }
.hdr-sub   {
  font-size: 11px;
  border-top: 1px solid #777;
  border-bottom: 1.5px solid #111;
  padding: 3px 4px;
}
.hdr-sub span { margin-right: 12px; }

/* Signers footer */
.signers-table {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid #111;
  text-align: center;
  font-size: 11px;
  background: #fff;
}
.signers-table td {
  border-left: 1px solid #111;
  padding: 3px 8px;
  width: 33.33%;
  text-align: center;
}
.signers-table td:first-child { border-left: none; }
.signer-role { font-weight: 700; }
.sig-space { height: 38px; display:flex; align-items:center; justify-content:center; }
.signer-name { font-size: 10.5px; }

/* Info box */
.info-box {
  border: 1px solid #ccc;
  padding: 7px 10px;
  margin-bottom: 8px;
  font-size: 12.5px;
}
.info-row {
  display: flex;
  align-items: baseline;
  margin-bottom: 4px;
}
.info-lbl { font-weight: 700; min-width: 200px; }
.info-val { border-bottom: 1px solid #888; flex: 1; padding-left: 4px; min-height: 16px; }

/* Section title */
.sec-title {
  font-size: 13px;
  font-weight: 700;
  margin: 8px 0 4px;
}

/* Item table */
.item-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  margin-bottom: 4px;
}
.item-table tr { border-bottom: 1px solid #eee; }
.item-num { width: 30px; font-weight: 700; padding: 3px 4px; vertical-align: top; }
.item-lbl { padding: 3px 4px; }
.item-cb  { padding: 3px 4px; white-space: nowrap; }
.detail-text { margin-left: 6px; border-bottom: 1px solid #888; padding: 0 4px; }

/* Dotted value */
.dot-val  { padding-right: 4px; }
.dot-line { display: inline-block; border-bottom: 1px solid #888; flex: 1; min-width: 40px; }

/* Fill lines */
.fill-row {
  display: flex;
  align-items: baseline;
  margin-bottom: 5px;
  font-size: 12.5px;
}
.fill-lbl { min-width: 40px; font-weight: 700; }
.fill-val {
  border-bottom: 1px solid #888;
  flex: 1;
  padding: 0 4px;
  min-height: 17px;
}
.fill-indent { margin-left: 30px; }

.textarea-val {
  border: 1px solid #ccc;
  min-height: 26px;
  padding: 2px 6px;
  width: 100%;
  margin: 2px 0 6px;
  font-size: 12.5px;
  border-radius: 2px;
}

/* Section 5 - Persons */
.person-block { margin-bottom: 12px; }
.person-title { font-weight: 700; margin-bottom: 3px; }
.person-fields { display: flex; gap: 10px; align-items: baseline; margin-bottom: 3px; }
.person-name-row { flex: 3; display: flex; align-items: baseline; }
.person-pos-row  { flex: 2; display: flex; align-items: baseline; }
.person-date-row { flex: 1.5; display: flex; align-items: baseline; }
.p-lbl { white-space: nowrap; margin-right: 4px; font-size: 12px; }
.p-val { border-bottom: 1px solid #888; flex: 1; min-height: 17px; padding: 0 3px; }

/* Sign box */
.sign-box {
  border: 1px solid #bbb;
  height: 60px;
  margin: 6px 0;
  border-radius: 3px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ccc;
  font-size: 11px;
}
.sign-box img { max-height: 58px; max-width: 100%; object-fit: contain; display: block; }

/* Certification */
.certification {
  margin-top: 14px;
  padding: 8px 10px;
  border: 1px solid #ddd;
  background: #fafafa;
  font-size: 12px;
  line-height: 1.8;
  border-radius: 3px;
}
</style>
</head>
<body>

${pageFooter}

<!-- ===== PAGE 1 ===== -->
<div class="page">
  ${pageHeader(1, 2)}

  <!-- Info box -->
  <div class="info-box">
    <div class="info-row">
      <span class="info-lbl">หน่วยงาน/ห้องปฏิบัติการ:</span>
      <span class="info-val">${esc(info.department)}</span>
    </div>
    <div class="info-row">
      <span class="info-lbl">ชื่อเครื่องวิเคราะห์:</span>
      <span class="info-val">${esc(info.analyzer_name)}</span>
    </div>
    <div class="info-row">
      <span class="info-lbl">หมายเลขเครื่อง/รหัสครุภัณฑ์:</span>
      <span class="info-val">${esc(info.machine_no)}</span>
    </div>
    <div class="info-row">
      <span class="info-lbl">สถานที่ติดตั้งเครื่อง:</span>
      <span class="info-val">${esc(info.location)}</span>
    </div>
    <div class="info-row">
      <span class="info-lbl">วันที่บันทึก:</span>
      <span class="info-val">${fmtDate(info.record_date)}</span>
    </div>
  </div>

  <!-- Section 1 -->
  <div class="sec-title">1. ข้อมูลบริษัทที่เข้าใช้งาน</div>
  <table class="item-table">
    <tr>
      <td class="item-num">1.1</td>
      <td class="item-lbl">ชื่อบริษัท</td>
      <td><span class="fill-val">${esc(s1.company)}</span></td>
    </tr>
    <tr>
      <td class="item-num">1.2</td>
      <td class="item-lbl">เบอร์โทรศัพท์</td>
      <td><span class="fill-val">${esc(s1.phone)}</span></td>
    </tr>
    <tr>
      <td class="item-num">1.3</td>
      <td class="item-lbl">อีเมล</td>
      <td><span class="fill-val">${esc(s1.email)}</span></td>
    </tr>
    <tr>
      <td class="item-num">1.4</td>
      <td class="item-lbl">ช่องทาง Remote Access</td>
      <td>${methodDisplay}</td>
    </tr>
  </table>

  <!-- Section 2 -->
  <div class="sec-title">2. รายละเอียดการเข้าใช้งาน</div>
  <table class="item-table">
    <tr>
      <td class="item-num">2.1</td>
      <td class="item-lbl">วันที่เข้าใช้งาน</td>
      <td><span class="fill-val">${fmtDate(s2.access_date)}</span></td>
    </tr>
    <tr>
      <td class="item-num">2.2</td>
      <td class="item-lbl">เวลาเริ่มต้น</td>
      <td>
        <span class="fill-val" style="max-width:80px;display:inline-block">${esc(s2.start_time)}</span> น.
        &nbsp;&nbsp; เวลาสิ้นสุด
        <span class="fill-val" style="max-width:80px;display:inline-block">${esc(s2.end_time)}</span> น.
      </td>
    </tr>
    <tr>
      <td class="item-num">2.3</td>
      <td class="item-lbl">วัตถุประสงค์</td>
      <td><span class="fill-val">${esc(s2.purpose)}</span></td>
    </tr>
    <tr>
      <td class="item-num">2.4</td>
      <td class="item-lbl">งานที่ดำเนินการ</td>
      <td><span class="fill-val">${esc(s2.work_done)}</span></td>
    </tr>
    <tr>
      <td class="item-num">2.5</td>
      <td class="item-lbl">เครื่อง/ระบบที่เกี่ยวข้อง</td>
      <td><span class="fill-val">${esc(s2.systems)}</span></td>
    </tr>
  </table>

  <!-- Section 3 -->
  <div class="sec-title">3. การเปลี่ยนแปลงที่เกิดขึ้น</div>
  <table class="item-table">
    ${s3items.map((item, i) => s3Row(`3.${i+1}`, item)).join('')}
  </table>
  <div style="margin-left:30px; margin-bottom:6px; font-size:12.5px">
    รายละเอียดการเปลี่ยนแปลงทั้งหมด
    <div class="textarea-val">${esc(s3.all_changes)}</div>
  </div>

  <!-- Section 4 - all items -->
  <div class="sec-title">4. ผลการดำเนินการและการตรวจสอบ</div>
  <table class="item-table">
    ${s4items.map((item, i) => s4Row(`4.${i+1}`, item)).join('')}
  </table>
  ${s4.note ? `<div style="margin-left:30px;margin-bottom:6px;font-size:12.5px">หมายเหตุเพิ่มเติม<div class="textarea-val">${esc(s4.note)}</div></div>` : ''}
</div>

<!-- ===== PAGE 2 ===== -->
<div class="page">
  ${pageHeader(2, 2)}

  <!-- Section 5 -->
  <div class="sec-title">5. ผู้รับผิดชอบและผู้รับทราบ <span style="font-size:11px;font-weight:400">ระบุชื่อ-นามสกุล ตำแหน่ง ลงชื่อ วันที่</span></div>

  ${personBlock('5.1', 'เจ้าหน้าที่บริษัท', requester)}
  ${personBlock('5.2', 'เจ้าหน้าที่ผู้รับผิดชอบของหน่วยงาน', labStaff)}
  ${personBlock('5.3', 'ผู้อนุมัติ/ผู้รับทราบ (ถ้ามี)', approver)}

  <!-- Section 6 -->
  <div class="sec-title">6. บันทึกเพิ่มเติม / เหตุการณ์พิเศษ</div>
  <div style="font-size:12.5px;margin-bottom:6px">
    เอกสารแนบ: ${cb(s6.attachment==='ไม่มี')} ไม่มี &nbsp; ${cb(s6.attachment==='มี')} มี ระบุ
    <span class="fill-val" style="min-width:150px;display:inline-block">${esc(s6.attachment_detail)}</span>
  </div>
  <div class="textarea-val" style="min-height:40px">${esc(s6.note)}</div>

  <!-- Section 7: Extra fields -->
  ${extraFields.length > 0 ? `
  <div class="sec-title">7. ข้อมูลเพิ่มเติม / Additional Information</div>
  <table class="item-table" style="margin-bottom:8px">
    ${extraFields.map(f => `
    <tr>
      <td class="item-lbl" style="width:45%">${esc(f.label_th || f.label)}</td>
      <td><span class="fill-val">${esc(f.value)}</span></td>
    </tr>`).join('')}
  </table>` : ''}

  <!-- Certification -->
  <div class="certification">
    <strong>คำรับรองการบันทึก</strong><br>
    ข้าพเจ้าขอรับรองว่ารายการที่บันทึกข้างต้นเป็นความจริงครบถ้วนตามที่ได้ดำเนินการ และ
    ได้ตรวจสอบข้อมูลหลังการเข้าใช้งานจากระยะไกลเรียบร้อยแล้ว
  </div>
</div>

</body>
</html>`;
}

module.exports = { generatePDF };
