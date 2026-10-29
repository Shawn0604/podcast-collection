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
  await p.pdf({ path: out, width: '390px', height: '693px', printBackground: true });
  await b.close();
  console.log('ok ' + out + ' ' + fs.statSync(out).size + ' bytes');
})();
