// Tra người ủng hộ theo email, đọc thẳng từ Google Sheet. Sheet để chế độ riêng tư:
// web chỉ nhận về tên và gói của đúng email được hỏi.
//
// Cài đặt: tạo dự án riêng ở script.google.com → dán toàn bộ tệp này → điền SHEET_ID → Lưu →
// Triển khai → Tuỳ chọn triển khai mới → Ứng dụng web →
// "Thực thi bằng tên: Tôi", "Người có quyền truy cập: Bất kỳ ai" → Triển khai.
// Dán URL kết thúc bằng /exec vào LOOKUP_URL trong index.html.
// Để dự án riêng (không gắn trong Sheet) thì người sửa được Sheet cũng không sửa được mã này.

// ID nằm giữa /d/ và /edit trong link Sheet. Chỉ điền trên script.google.com, không đưa lên GitHub.
const SHEET_ID = '';
const SHEET_NAME = 'Orders';
const NO_GIFT = 'Gói ủng hộ không nhận quà';
// Một email có nhiều dòng thì lấy gói cao nhất theo thứ tự này.
const RANK = ['Gói I', 'Gói II', 'Gói III', 'Gói IV', 'Gói V', 'Gói VI', 'Gói Người đỡ đầu', 'Gói nhà tài trợ'];

function doPost(e) {
  let email = '';
  try { email = String(JSON.parse(e.postData.contents).email || ''); } catch (err) {}
  const person = findBacker(email);
  const body = person ? { found: true, name: person.name, tier: person.tier } : { found: false };
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function clean(value) {
  return String(value || '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

// Cột First thường là "đệm + tên", Last là họ. Nếu First đã chứa sẵn họ thì giữ nguyên First.
function fullName(first, last) {
  if (!last) return first;
  if ((' ' + first + ' ').toLowerCase().indexOf(' ' + last.toLowerCase() + ' ') >= 0) return first;
  return clean(last + ' ' + first);
}

function score(tier) {
  if (!tier) return 0;
  return RANK.indexOf(tier) + 2; // gói lạ (chưa có trong RANK) = 1, vẫn hơn dòng trống
}

function findBacker(rawEmail) {
  const email = clean(rawEmail).toLowerCase();
  if (!email) return null;
  const book = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  const rows = book.getSheetByName(SHEET_NAME).getDataRange().getDisplayValues();
  const head = rows[0].map(clean);
  const col = name => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error('Sheet thiếu cột: ' + name);
    return i;
  };
  const iFirst = col('First Name (Billing)'), iLast = col('Last Name (Billing)');
  const iEmail = col('Email (Billing)'), iTier = col('Package');

  let best = null;
  for (let r = 1; r < rows.length; r++) {
    if (clean(rows[r][iEmail]).toLowerCase() !== email) continue;
    const tier = clean(rows[r][iTier]);
    if (best && score(tier) <= score(best.tier)) continue;
    best = { tier: tier, name: fullName(clean(rows[r][iFirst]), clean(rows[r][iLast])) };
  }
  return best && { name: best.name, tier: best.tier || NO_GIFT };
}
