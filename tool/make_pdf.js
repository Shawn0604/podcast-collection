// usage: node make_pdf.js <fragment.html> <pdf.css> <out.pdf> [--strict]
// 每日（v5）一律加 --strict：有 ERROR 就 exit 1，不要推；WARNING 要修到沒有。每週複習不加。
// 本機沒有 Playwright 內建瀏覽器時：PW_CHANNEL=msedge（或 chrome）
const fs = require('fs');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const [frag, cssPath, out] = args.filter(a => a !== '--strict');
const html = '<!doctype html><html><head><meta charset="utf-8"><style>' + fs.readFileSync(cssPath, 'utf8') +
  '</style></head><body>' + fs.readFileSync(frag, 'utf8') + '</body></html>';
(async () => {
  const b = await pw.chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 693 } });
  await p.setContent(html, { waitUntil: 'load' });
  // 頁碼與進度條：依實際頁數填入（v5 的 CSS 用 --p、--n 與 .top 的 data-pn）
  await p.$$eval('.page', ps => ps.forEach((el, i) => {
    el.style.setProperty('--p', i + 1); el.style.setProperty('--n', ps.length);
    const top = el.querySelector('.top'); if (top) top.dataset.pn = (i + 1) + ' / ' + ps.length;
  }));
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
  let errors = [];
  if (strict) {
    const r = await p.evaluate(() => {
      const H = 693, errors = [], warns = [];
      const pages = [...document.querySelectorAll('.page')];
      pages.forEach((el, i) => {
        const n = i + 1, t = el.getBoundingClientRect().top;
        // 貼底的 .foot 不算內容；內容碰到 .foot 就是超出
        const kids = [...el.querySelectorAll('*')].filter(c => !c.closest('.sun') && !c.closest('.foot') && c.getBoundingClientRect().height > 0);
        const bottom = Math.max(0, ...kids.map(c => c.getBoundingClientRect().bottom - t));
        const foot = el.querySelector('.foot'), footTop = foot ? foot.getBoundingClientRect().top - t : H;
        if (bottom > H + 2 || bottom > footTop + 2) errors.push(`第 ${n} 頁內容超出版面或壓到頁尾`);
        else if (bottom < H * 0.55) warns.push(`第 ${n} 頁內容只佔 ${Math.round(bottom / H * 100)}%，考慮合併或加 class="roomy"`);
        const txt = el.innerText;
        const leak = txt.match(/knowledge\/|issues\/|\b[\w-]+\.(md|json)\b/);
        if (leak) errors.push(`第 ${n} 頁出現內部路徑：「${leak[0]}」`);
        if (/[✅⚠]/.test(txt) || el.querySelector('.ref, .c, .v')) errors.push(`第 ${n} 頁有查證符號或 [n] 上標；v5 一律把出處寫進句子`);
        if (/待確認|待查|TBD|TODO/.test(txt)) errors.push(`第 ${n} 頁有未完成字樣`);
        if (/Podcast收斂|PODCAST 收斂/.test(txt)) errors.push(`第 ${n} 頁有舊品牌名`);
        // 判斷句只能放在結論框或「本報看法」
        el.querySelectorAll('p, li, .b, .did, dd, .imp > div').forEach(x => {
          if (/我們認為/.test(x.innerText) && !x.closest('.me, .view') && !x.querySelector('.me, .view')) warns.push(`第 ${n} 頁「我們認為」出現在結論框或本報看法以外`);
        });
        // 點擊目標與字級
        el.querySelectorAll('a').forEach(a => { const h = a.getBoundingClientRect().height; if (h > 0 && h < 23.5) warns.push(`第 ${n} 頁連結「${a.innerText.slice(0, 12)}」點擊高度 ${h.toFixed(0)}px < 24px`); });
        el.querySelectorAll('*').forEach(x => {
          if (![...x.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return;
          const fs = parseFloat(getComputedStyle(x).fontSize); if (fs < 10.9) warns.push(`第 ${n} 頁有 ${fs}px 的字（最小 11px）：「${x.innerText.slice(0, 10)}」`);
        });
      });
      return { errors, warns: [...new Set(warns)] };
    });
    r.warns.forEach(w => console.error('WARNING: ' + w));
    r.errors.forEach(e => console.error('ERROR: ' + e));
    errors = r.errors;
  }
  await p.pdf({ path: out, width: '390px', height: '693px', printBackground: true });
  await b.close();
  console.log('ok ' + out + ' ' + fs.statSync(out).size + ' bytes');
  if (errors.length) process.exit(1);
})();
