// usage: node make_pdf.js <fragment.html> <pdf.css> <out.pdf> [--strict]
// 每日一律加 --strict：有 ERROR 就 exit 1，不要推；WARNING 要修到沒有。每週複習不加。
// 頁面大小取自 .page 的實際尺寸：v6（A4，pdf-v6.css）794×1123；v5 與每週複習 390×693。
// v6 會自動注入 tool/charts.js，把 <figure class="chart" data-spec='…'> 畫成圖。
// 本機沒有 Playwright 內建瀏覽器時：PW_CHANNEL=msedge（或 chrome）
const fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const [frag, cssPath, out] = args.filter(a => a !== '--strict');
const html = '<!doctype html><html><head><meta charset="utf-8"><style>' + fs.readFileSync(cssPath, 'utf8') +
  '</style></head><body>' + fs.readFileSync(frag, 'utf8') + '</body></html>';
(async () => {
  const b = await pw.chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const p = await b.newPage({ viewport: { width: 900, height: 1200 } });
  await p.setContent(html, { waitUntil: 'load' });
  const v6 = await p.$('.page.v6') != null;
  const { W, H } = await p.$eval('.page', el => ({ W: Math.round(el.offsetWidth), H: Math.round(el.offsetHeight) }));
  await p.setViewportSize({ width: W, height: H });
  if (v6) await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'charts.js'), 'utf8') });
  await p.evaluate(() => document.fonts.ready);
  // 頁碼與進度條：依實際頁數填入（v5 用 --p、--n 與 .top 的 data-pn；v6 用 .rf 的 data-pn）
  await p.$$eval('.page', ps => ps.forEach((el, i) => {
    el.style.setProperty('--p', i + 1); el.style.setProperty('--n', ps.length);
    const top = el.querySelector('.top'); if (top) top.dataset.pn = (i + 1) + ' / ' + ps.length;
    const rf = el.querySelector('.rf'); if (rf) rf.dataset.pn = (i + 1) + ' / ' + ps.length;
  }));
  const over = await p.$$eval('.page', (ps, H) => ps.map((el, i) => { const t = el.getBoundingClientRect().top; const m = Math.max(0, ...[...el.querySelectorAll('*')].filter(c => !c.closest('.sun')).map(c => c.getBoundingClientRect().bottom - t)); return m > H + 2 ? i + 1 : 0; }).filter(Boolean), H);
  if (over.length) console.error('WARNING: content overflows on page(s) ' + over.join(','));
  // 內文和固定在頁底的框（.me、.foot、.rf 等 absolute 元素）重疊也算超出版面；頁首 .rh 不算
  const clash = await p.$$eval('.page', ps => ps.map((el, i) => {
    const abs = [...el.children].filter(c => getComputedStyle(c).position === 'absolute' && !c.classList.contains('sun') && !c.classList.contains('rh') && c.textContent.trim());
    if (!abs.length) return 0;
    const fixed = c => abs.some(a => a.contains(c)) || c.closest('.rh');
    // 量每個有文字的區塊（含框線與內距），不只最內層標籤，才量得到框內的純文字
    const flow = [...el.querySelectorAll('*')].filter(c => !c.closest('.sun') && !fixed(c) && (c.textContent.trim() || c.tagName === 'svg'));
    const bottom = Math.max(0, ...flow.map(c => c.getBoundingClientRect().bottom));
    return abs.some(a => bottom > a.getBoundingClientRect().top - 2) ? i + 1 : 0;
  }).filter(Boolean));
  if (clash.length) console.error('WARNING: content overlaps the bottom box/footer on page(s) ' + clash.join(','));
  let errors = [];
  if (strict) {
    const r = await p.evaluate(({ H, v6 }) => {
      const errors = [], warns = [];
      const pages = [...document.querySelectorAll('.page')];
      const minFont = v6 ? 9.9 : 10.9;
      pages.forEach((el, i) => {
        const n = i + 1, t = el.getBoundingClientRect().top;
        // 貼底的 .foot／.rf 不算內容；內容碰到它就是超出
        const foot = el.querySelector(v6 ? '.rf' : '.foot');
        const kids = [...el.querySelectorAll('*')].filter(c => !c.closest('.sun') && !c.closest('.foot, .rf, .rh') && c.getBoundingClientRect().height > 0);
        const bottom = Math.max(0, ...kids.map(c => c.getBoundingClientRect().bottom - t));
        const footTop = foot ? foot.getBoundingClientRect().top - t - (v6 ? 8 : 0) : H;
        if (bottom > H + 2 || bottom > footTop + 2) errors.push(`第 ${n} 頁內容超出版面或壓到頁尾`);
        else if (bottom < H * 0.55 && !el.classList.contains('last')) warns.push(`第 ${n} 頁內容只佔 ${Math.round(bottom / H * 100)}%，考慮合併${v6 ? '' : '或加 class="roomy"'}`);
        const txt = el.innerText;
        const leak = txt.match(/knowledge\/|issues\/|\b[\w-]+\.(md|json)\b/);
        if (leak) errors.push(`第 ${n} 頁出現內部路徑：「${leak[0]}」`);
        if (/[✅⚠]/.test(txt) || el.querySelector('.ref, .c:not(.tg), .v')) errors.push(`第 ${n} 頁有查證符號或 [n] 上標；出處一律寫進句子`);
        if (/待確認|待查|TBD|TODO/.test(txt)) errors.push(`第 ${n} 頁有未完成字樣`);
        if (/Podcast收斂|PODCAST 收斂/.test(txt)) errors.push(`第 ${n} 頁有舊品牌名`);
        if (v6) {
          // 判斷句只能放在「分析」標籤或判斷框（.view）
          el.querySelectorAll('p, li, td, .why').forEach(x => {
            if (/我們認為|本報認為|我們判斷/.test(x.innerText) && !x.closest('.view') && !x.querySelector('.tg.a') && !x.closest('li')?.querySelector(':scope > .tg.a'))
              warns.push(`第 ${n} 頁判斷句沒有「分析」標籤，也不在判斷框：「${x.innerText.slice(0, 18)}」`);
          });
          // 每張圖、每個表都要有來源、資料日期、單位
          el.querySelectorAll('figure.chart, figure.table').forEach(f => {
            const name = (f.querySelector('figcaption')?.innerText || '').slice(0, 16);
            if (f.dataset.error) errors.push(`第 ${n} 頁「${name}」${f.dataset.error}`);
            if (f.matches('.chart') && !f.querySelector('.plot svg')) errors.push(`第 ${n} 頁「${name}」圖表沒有畫出來`);
            const src = f.querySelector('.src');
            if (!src) { errors.push(`第 ${n} 頁「${name}」缺 .src（來源、日期、單位）`); return; }
            const s = src.innerText;
            if (!/來源/.test(s) || !src.querySelector('a')) errors.push(`第 ${n} 頁「${name}」來源沒寫或沒有連結`);
            if (!/\d{4}[-/]\d{1,2}/.test(s)) errors.push(`第 ${n} 頁「${name}」沒有資料日期（YYYY-MM-DD 或 YYYY-MM）`);
            if (!/單位/.test(s)) errors.push(`第 ${n} 頁「${name}」沒有標示單位`);
            if (/本報計算/.test(s) && !/定義/.test(s)) errors.push(`第 ${n} 頁「${name}」有本報計算，但來源列沒有寫「定義」（指標怎麼算）`);
          });
          // 圖表內的文字：不可超出圖框，也不可互相壓到
          el.querySelectorAll('figure.chart .plot svg').forEach(svg => {
            const name = (svg.closest('figure').querySelector('figcaption')?.innerText || '').slice(0, 16);
            const sb = svg.getBoundingClientRect();
            const ts = [...svg.querySelectorAll('text')].map(t => ({ t: t.textContent, r: t.getBoundingClientRect() })).filter(x => x.t.trim() && x.r.width);
            if (ts.some(x => x.r.left < sb.left - 1 || x.r.right > sb.right + 1 || x.r.top < sb.top - 1 || x.r.bottom > sb.bottom + 1)) errors.push(`第 ${n} 頁「${name}」圖內文字超出圖框`);
            for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
              const A = ts[i].r, B = ts[j].r;
              const ox = Math.min(A.right, B.right) - Math.max(A.left, B.left), oy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
              if (ox > 2 && oy > 3) { warns.push(`第 ${n} 頁「${name}」圖內文字互相重疊：「${ts[i].t}」與「${ts[j].t}」`); i = ts.length; break; }
            }
          });
          el.querySelectorAll('.tg').forEach(x => { if (!/^(f|c|a|r)$/.test([...x.classList].filter(c => c !== 'tg').join(' '))) errors.push(`第 ${n} 頁標籤 class 只能是 tg f／c／a／r`); });
          const label = { f: '事實', c: '共識', a: '分析', r: '風險' };
          el.querySelectorAll('.tg').forEach(x => { const k = [...x.classList].find(c => label[c]); if (k && x.innerText.trim() !== label[k]) errors.push(`第 ${n} 頁標籤「${x.innerText}」和 class ${k}（${label[k]}）不符`); });
          if (!el.querySelector('figure, table, .kpis, ol.flow, .kmap, .tl, .keybox, .concept') && !el.classList.contains('last')) warns.push(`第 ${n} 頁沒有任何圖表、表格或圖解`);
        } else {
          // v5：判斷句只能放在結論框或「本報看法」
          el.querySelectorAll('p, li, .b, .did, dd, .imp > div').forEach(x => {
            if (/我們認為/.test(x.innerText) && !x.closest('.me, .view') && !x.querySelector('.me, .view')) warns.push(`第 ${n} 頁「我們認為」出現在結論框或本報看法以外`);
          });
          el.querySelectorAll('a').forEach(a => { const h = a.getBoundingClientRect().height; if (h > 0 && h < 23.5) warns.push(`第 ${n} 頁連結「${a.innerText.slice(0, 12)}」點擊高度 ${h.toFixed(0)}px < 24px`); });
        }
        el.querySelectorAll('*').forEach(x => {
          if (x.closest('svg')) return;
          if (![...x.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return;
          const fs = parseFloat(getComputedStyle(x).fontSize); if (fs < minFont) warns.push(`第 ${n} 頁有 ${fs}px 的字（最小 ${Math.round(minFont)}px）：「${x.innerText.slice(0, 10)}」`);
        });
      });
      if (v6) {
        const news = document.querySelectorAll('.news').length;
        if (news < 3 || news > 5) warns.push(`今日要聞 ${news} 則，規格是 3–5 則`);
        if (pages.length < 8 || pages.length > 12) warns.push(`全期 ${pages.length} 頁，規格約 10 頁（8–12）`);
        if (!document.querySelector('.page.deep')) errors.push('缺深度研究頁（.page.deep）');
        document.querySelectorAll('.page.deep').forEach(el => { if (!el.querySelector('.tg')) warns.push(`第 ${pages.indexOf(el) + 1} 頁（深度研究）沒有任何事實／共識／分析／風險標籤`); });
        if (!document.querySelector('.page.know')) errors.push('缺知識累積頁（.page.know）');
        const nx = pages[0]?.querySelectorAll('.next li').length || 0;
        if (nx < 2 || nx > 3) warns.push(`封面「接下來要看」${nx} 項，規格是 2–3 項（.next）`);
        if (![...document.querySelectorAll('.page.deep figure.table figcaption')].some(c => /歷史對照/.test(c.innerText))) warns.push('深度研究沒有「歷史對照」表（同一組指標比較過去相似時點與今天）');
      }
      return { errors, warns: [...new Set(warns)] };
    }, { H, v6 });
    r.warns.forEach(w => console.error('WARNING: ' + w));
    r.errors.forEach(e => console.error('ERROR: ' + e));
    errors = r.errors;
  }
  await p.pdf({ path: out, width: W + 'px', height: H + 'px', printBackground: true });
  await b.close();
  console.log('ok ' + out + ' ' + fs.statSync(out).size + ' bytes');
  if (errors.length) process.exit(1);
})();
