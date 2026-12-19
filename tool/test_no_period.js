// 中文句尾不放句號（使用者 2026-12-19）：no_period 本身、信件、網頁／PDF、短影音說明文字、LINE 卡片
const assert = require('assert'), fs = require('fs'), path = require('path');
const np = require('./no_period');
assert.strictEqual(np.text('第一句。第二句。'), '第一句，第二句', '最後拿掉、中間改逗號');
assert.strictEqual(np.text('他說「好。」\n下一行。'), '他說「好」\n下一行', '每一行、引號前');
assert.strictEqual(np.text('English stays.'), 'English stays.', '英文句點不動');
assert.strictEqual(np.text('A。B'), 'A，B', '中間的句號改逗號');
assert.strictEqual(np.html('<div>一。二。</div>'), '<div>一，二</div>');
assert.strictEqual(np.html('<div>更久。 <a href="x">來源 →</a></div>'), '<div>更久 <a href="x">來源 →</a></div>');
const ends = h => (h.match(/。[」』）)]*\s*(?:<\/(?:div|p|td|li|b|span)>|<br\s*\/?>)/g) || []).length;
const dir = path.join(__dirname, '..', 'issues', '2026-12-19');
const j = JSON.parse(fs.readFileSync(path.join(dir, 'sections.json'), 'utf8'));
require('./takeaways').withSummary(j, dir);
const m = require('./send_mail.js').assemble(j, require('./send_mail.js').KEYS, '', {});
assert.strictEqual(ends(m.html), 0, '信件沒有段落句尾句號');
assert(!m.html.includes('。') && !m.text.includes('。'), '信件完全沒有句號');
assert(!/。\s*$/m.test(m.text), '純文字版沒有行尾句號');
const L = require('./pdf_layout');
assert.strictEqual(ends(L.webIssue(j, {})), 0, '單期網頁');
assert.strictEqual(ends(L.pdfPage(j, {})), 0, 'PDF');
const sp = require('./short_post');
const short = JSON.parse(fs.readFileSync(path.join(dir, 'short.json'), 'utf8'));
for (const p of ['facebook', 'youtube']) assert(!/。\s*$/m.test(sp.captionOf(short, p)), p + ' 說明文字');
(async () => {
  const lc = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'lib', 'line_card.mjs')).href);
  const card = JSON.stringify(lc.lineCard({ date: '2026-12-19', subject: 'x', takeaways: ['一件事。', '兩件事；說明。', '三'] }, {}));
  assert(!/。"/.test(card), 'LINE 卡片');
  console.log('no period tests passed');
})();
