// 後台頁面檢查（使用者 2026-12-02 同意：後台壞了要有檢查抓得到）：用假資料打開 /admin 的每一個分頁，抓程式錯誤、「打不開」、空白頁。
// 假資料在 tool/fixtures/admin-api.json（照 functions/admin/api 回傳的欄位，數字是假的）；bot.json 用 tool/admin_bundle.js 真的整理一份。
// 用法：node tool/check_admin.js [網站資料夾，預設 site] [--shots 截圖資料夾] [--dark]
//   需要 playwright-core（tool/explainer 裡 npm install 過）和 Chrome（CHROME 環境變數，或系統的 Chrome）
//   有問題時結束碼 1。site.yml 部署前跑。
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
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 1800 }, colorScheme: process.argv.includes('--dark') ? 'dark' : 'light' });  // --dark：深色模式也看一次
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
        return { alert, bad, len: m.innerText.trim().length, over: document.documentElement.scrollWidth > window.innerWidth + 2 };
      });
      const tag = tab + '（' + width + 'px）';
      errs.forEach(e => problems.push(tag + ' ' + e));
      st.alert.filter(a => /打不開/.test(a)).forEach(a => problems.push(tag + ' 顯示「' + a + '」'));
      if (st.len < 40) problems.push(tag + ' 幾乎是空白頁');
      st.bad.forEach(b => problems.push(tag + ' 畫面上出現程式的字：「' + b.trim() + '」'));
      if (st.over) problems.push(tag + ' 內容超出畫面寬度（左右可以捲動）');
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, tab + '-' + width + '.png'), fullPage: true }); }
    }
    await page.close();
  }
  await browser.close();
  if (problems.length) { console.error('後台檢查沒通過（' + problems.length + ' 項）：\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log('後台檢查通過（' + TABS.length + ' 個分頁 × 電腦、手機寬度）');
}
main().catch(e => { console.error(e); process.exit(1); });
