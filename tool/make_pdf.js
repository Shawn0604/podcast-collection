// usage: node make_pdf.js <fragment.html> <pdf.css> <out.pdf>
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [frag, cssPath, out] = process.argv.slice(2);
const html = '<!doctype html><html><head><meta charset="utf-8"><style>' + fs.readFileSync(cssPath, 'utf8') +
  '</style></head><body>' + fs.readFileSync(frag, 'utf8') + '</body></html>';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 693 } });
  await p.setContent(html, { waitUntil: 'load' });
  const over = await p.$$eval('.page', ps => ps.map((el, i) => { const t = el.getBoundingClientRect().top; const m = Math.max(0, ...[...el.querySelectorAll('*')].filter(c => !c.closest('.sun')).map(c => c.getBoundingClientRect().bottom - t)); return m > 693 + 2 ? i + 1 : 0; }).filter(Boolean));
  if (over.length) console.error('WARNING: content overflows on page(s) ' + over.join(','));
  // 內文和固定在頁底的框（.me、.foot 等 absolute 元素）重疊也算超出版面
  const clash = await p.$$eval('.page', ps => ps.map((el, i) => {
    const abs = [...el.children].filter(c => getComputedStyle(c).position === 'absolute' && !c.classList.contains('sun') && c.textContent.trim());
    if (!abs.length) return 0;
    // 量每個有文字的區塊（含框線與內距），不只最內層標籤，才量得到框內的純文字
    const flow = [...el.querySelectorAll('*')].filter(c => !c.closest('.sun') && !abs.some(a => a.contains(c)) && c.textContent.trim());
    const bottom = Math.max(0, ...flow.map(c => c.getBoundingClientRect().bottom));
    return abs.some(a => bottom > a.getBoundingClientRect().top - 2) ? i + 1 : 0;
  }).filter(Boolean));
  if (clash.length) console.error('WARNING: content overlaps the bottom box/footer on page(s) ' + clash.join(','));
  await p.pdf({ path: out, width: '390px', height: '693px', printBackground: true });
  await b.close();
  console.log('ok ' + out + ' ' + fs.statSync(out).size + ' bytes');
})();
