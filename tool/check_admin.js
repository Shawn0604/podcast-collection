// 後台頁面檢查（使用者 2026-12-02 同意：後台壞了要有檢查抓得到）：用假資料打開 /admin 的每一個分頁，抓程式錯誤、「打不開」、空白頁。
// 假資料在 tool/fixtures/admin-api.json（照 functions/admin/api 回傳的欄位，數字是假的）；bot.json 用 tool/admin_bundle.js 真的整理一份。
// 版面也檢查（使用者 2026-12-24：側邊選單只畫一半、字疊在一起都是使用者自己發現的）：字超出格子、表格超出卡片、直排的字、選單沒有蓋滿整個高度、停發平台被當成少發。
// 用法：node tool/check_admin.js [網站資料夾，預設 site] [--shots 截圖資料夾] [--dark]
//   需要 playwright-core（tool/explainer 裡 npm install 過）和 Chrome（CHROME 環境變數，或系統的 Chrome）
//   有問題時結束碼 1。site.yml 部署後跑（有問題會變紅，不擋部署）。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..');
const { chromium } = require(require.resolve('playwright-core', { paths: [path.join(__dirname, 'explainer'), __dirname, root] }));
const SITE = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(root, 'site'));
const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? path.resolve(process.argv[si + 1]) : null;
const MOCK = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'admin-api.json'), 'utf8'));

function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  return ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
}

// 假資料的日期跟著今天走（後台很多地方算「最近 7 天」）
function dated(x) {
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const shift = k => new Date(Date.parse(today + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  // "TODAY@08:05"、"D-1@15:00"：那天台北幾點（社群紀錄的 at 是 ISO 時間；寄送紀錄的 time 是「日期 HH:mm」）
  const at = (k, t, iso) => iso ? new Date(Date.parse(shift(k) + 'T' + t + ':00+08:00')).toISOString() : shift(k) + ' ' + t;
  return JSON.parse(JSON.stringify(x).replace(/"(at|time)":"(TODAY|D-?\d+)@(\d\d:\d\d)"/g, (m, f, d, t) => '"' + f + '":' + JSON.stringify(at(d === 'TODAY' ? 0 : Number(d.slice(1)), t, f === 'at')))
    .replace(/"D(-?\d+)"/g, (m, k) => JSON.stringify(shift(Number(k)))).replace(/"TODAY"/g, JSON.stringify(today)));
}

async function main() {
  const bundleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-check-'));
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'admin_bundle.js'), bundleDir], { stdio: 'ignore' });
  const bot = fs.readFileSync(path.join(bundleDir, 'admin', 'data', 'bot.json'));
  const api = dated(MOCK);
  const browser = await chromium.launch({ executablePath: chrome() });
  const problems = [];
  // 分頁＝index.html 裡 const TABS = { 名稱: render… } 的每一個名稱
  const html = fs.readFileSync(path.join(SITE, 'admin', 'index.html'), 'utf8');
  const TABS = [...(html.match(/const TABS = \{([^}]*)\}/) || ['', ''])[1].matchAll(/([a-z]+)\s*:/g)].map(m => m[1]);
  const WIDTHS = [1280, 1100, 923, 390];  // 1001–1200 選單收不收的交界、923＝使用者的電腦視窗
  await Promise.all(WIDTHS.map(async width => {
    const page = await browser.newPage({ viewport: { width, height: 1800 }, colorScheme: process.argv.includes('--dark') ? 'dark' : 'light' });  // --dark：深色模式也看一次
    if (process.argv.includes('--dark')) await page.addInitScript(() => { try { localStorage.setItem('fm_admin_theme', 'dark'); } catch (e) {} });  // 後台不跟系統，要照右上角的選擇切（2026-12-29：之前 --dark 看到的還是淺色）
    let errs = [];
    page.on('pageerror', e => errs.push('程式錯誤：' + e.message + (process.env.STACK ? '\n' + e.stack : '')));
    await page.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/admin/api/')) {
        const k = u.pathname.slice('/admin/api/'.length).split('/')[0];
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({ ok: true }, api[k] || {})) });
      }
      if (u.pathname === '/admin/data/bot.json') return r.fulfill({ status: 200, contentType: 'application/json', body: bot });
      const f = path.join(SITE, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
      if (f.startsWith(SITE) && fs.existsSync(f) && fs.statSync(f).isFile())
        return r.fulfill({ status: 200, contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8', body: fs.readFileSync(f) });
      return r.fulfill({ status: 404, body: '' });
    });
    for (const tab of TABS) {
      errs = [];
      await page.goto('about:blank');  // 後台只在載入時讀網址的 #分頁，換分頁要重新載入
      await page.goto('http://admin.test/admin/#' + tab);
      await page.waitForTimeout(1500);
      const st = await page.evaluate(() => {
        const m = document.querySelector('main') || document.body;
        const alert = [...m.querySelectorAll('.card.alert h2')].map(h => h.textContent + '：' + (h.parentElement.querySelector('p') || {}).textContent);
        const bad = (m.innerText.match(/[^\n]{0,20}(undefined|NaN|\[object Object\])[^\n]{0,20}/g) || []).slice(0, 3);
        // 版面：放在可以捲動的框裡、或刻意用「…」截斷的不算
        const lay = [], seen = new Set(), add = (t, el) => { const s = t + '：「' + (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '」'; if (!seen.has(s) && lay.length < 6) { seen.add(s); lay.push(s); } };
        m.querySelectorAll('*').forEach(el => {
          const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('svg')) return;
          const cs = getComputedStyle(el), txt = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          if (txt && cs.display !== 'inline' && cs.textOverflow !== 'ellipsis' && !/auto|scroll/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 3) add('字超出格子', el);
          if (txt && el.innerText.trim().length > 3 && cs.display !== 'inline' && r.width < 28 && r.height > 90) add('字變成直的一條', el);
          if (el.tagName === 'TABLE') { let q = el.parentElement, scroll = false; for (; q && !q.classList.contains('card'); q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) scroll = true;
            if (q && !scroll && !/auto|scroll/.test(getComputedStyle(q).overflowX) && r.right > q.getBoundingClientRect().right + 1) add('表格超出卡片', el); }
        });
        // 停發的平台不能被說成少發、沒發出去
        const stopped = (['Instagram', 'IG', 'Threads', 'Telegram', 'TG']), missed = [...m.querySelectorAll('.miss, .bad, .pc.bad')].map(x => (x.title || '') + x.textContent).filter(t => stopped.some(s => t.includes(s)) && /沒發|沒有這則|少發|✗/.test(t));
        if (missed.length) lay.push('停發的平台被當成少發：「' + missed[0].slice(0, 30) + '」');
        return { lay, alert, bad, len: m.innerText.trim().length, over: document.documentElement.scrollWidth > window.innerWidth + 2 };
      });
      const tag = tab + '（' + width + 'px）';
      errs.forEach(e => problems.push(tag + ' ' + e));
      st.alert.filter(a => /打不開/.test(a)).forEach(a => problems.push(tag + ' 顯示「' + a + '」'));
      if (st.len < 40) problems.push(tag + ' 幾乎是空白頁');
      st.bad.forEach(b => problems.push(tag + ' 畫面上出現程式的字：「' + b.trim() + '」'));
      st.lay.forEach(x => problems.push(tag + ' ' + x));
      if (st.over) problems.push(tag + ' 內容超出畫面寬度（左右可以捲動）');
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, tab + '-' + width + '.png'), fullPage: true }); }
    }
    // 收合的選單（寬度 1000 以下）：打開後要蓋滿整個高度，每一項都點得到
    if (width === 1280) {  // 頂條六格：每一種寬度都放得下（2026-12-25 六格剛加上時 923 溢出，使用者的視窗就是 923）
      const bad = [];
      for (let w = 320; w <= 1400; w += 9) { await page.setViewportSize({ width: w, height: 800 }); if (await page.evaluate(() => [...document.querySelectorAll('.tb-in, .tb-s')].some(e => e.scrollWidth > e.clientWidth + 1) || document.querySelector('.tb').scrollWidth > innerWidth)) bad.push(w); }
      if (bad.length) problems.push('頂條放不下：寬度 ' + bad.join('、'));
    }
    if (width === 1280) {  // 助手開著時重新整理：頁面照樣畫得出來，打開先講的狀況也要有（2026-12-25 差點上線：問狀況時資料還沒準備好，整頁停住）
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => { sessionStorage.setItem('fm_ask', JSON.stringify({ open: true, msgs: [] })); localStorage.setItem('fm_role', 'owner'); });
      for (const tab of ['home', 'mhome']) {
        errs = []; await page.goto('about:blank'); await page.goto('http://admin.test/admin/#' + tab); await page.waitForTimeout(1500);
        const a = await page.evaluate(() => ({ n: document.querySelector('main').innerText.trim().length, w: (document.querySelector('.fa-w') || {}).innerText || '', t: document.querySelectorAll('.fa-t button').length }));
        if (errs.length || a.n < 40) problems.push('助手開著時打開 ' + tab + ' 會壞掉：' + (errs[0] || '空白頁')); if (!a.w || !a.t || /undefined|NaN/.test(a.w)) problems.push('助手在 ' + tab + ' 沒有先講狀況：「' + a.w + '」');
      }
    }
    if (width <= 1000) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.click('#menu');
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => { const s = document.querySelector('.side').getBoundingClientRect(); return { top: s.top, h: s.height, H: innerHeight, left: s.left }; });
      if (m.left < -1 || m.top > 1 || m.top + m.h < m.H - 1) problems.push('側邊選單（' + width + 'px）沒有蓋滿整個高度：高 ' + Math.round(m.h) + '，視窗 ' + m.H);
    }
    await page.close();
  }));
  await browser.close();
  if (problems.length) { console.error('後台檢查沒通過（' + problems.length + ' 項）：\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log('後台檢查通過（' + TABS.length + ' 個分頁 × 寬度 1280、1100、923、390）');
}
main().catch(e => { console.error(e); process.exit(1); });
