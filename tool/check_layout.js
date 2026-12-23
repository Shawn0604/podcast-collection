// 全站版面檢查：每一頁 × 每種登入／訂閱狀態 × 手機到桌機寬度 × 深色／淺色 × WebKit（iPhone 的引擎）與 Chrome。
// 抓：文字重疊、字和底色對比不足、超出畫面、內容撐出自己的框、短連結被拆行、程式錯誤。Apps Script 用假資料，不會動到線上。
// 改網站畫面（site/index.html、tool/pdf_layout.js、tool/seo_pages.js）後、上線前在自己電腦跑（docs/quality.md 規則 12、39）：
//   npm i --no-save playwright-core && npx playwright-core install webkit      （第一次）
//   mkdir _site && cp -r site/. _site/ && node tool/build_site.js _site          （先把網站做出來）
//   node tool/check_layout.js --site _site --quick                               （375px、WebKit，約 3 分鐘；有嚴重問題時結束碼 1）
//   node tool/check_layout.js --site _site                                       （完整：5 種寬度 × 兩種引擎，約 20 分鐘）
// 其他參數：--widths 320,412  --engines webkit,chromium  --only '^zh-home'（頁面名稱的正規表示式）  --out 資料夾（截圖、results.json、summary.txt）
// 已知限制：Windows 上的 WebKit 不支援可變字重，標題裡的英數字會偏細（iPhone 不會）；Google 登入按鈕與真的 LINE 流程不在範圍內。
const { webkit, chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
let BASE = arg('base');
const OUT = path.resolve(arg('out') || 'layout-report');
const REPO = path.resolve(__dirname, '..');
const SITE = path.resolve(arg('site') || '_site');
const ONLY = arg('only');
const QUICK = process.argv.includes('--quick');
// 自己開一個靜態伺服器（不存在的網址回 404.html，和 Cloudflare Pages 一樣）
const MIME = { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon', pdf: 'application/pdf', xml: 'text/xml', txt: 'text/plain', webmanifest: 'application/manifest+json' };
function serve() {
  return new Promise(ok => {
    const srv = require('http').createServer((q, r) => {
      let f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(SITE)) { r.writeHead(403); return r.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      const hit = fs.existsSync(f);
      // 和 Cloudflare Pages 一樣：/en/ 底下先找 en/404.html
      if (!hit) f = /^\/en\//.test(q.url) && fs.existsSync(path.join(SITE, 'en', '404.html')) ? path.join(SITE, 'en', '404.html') : path.join(SITE, '404.html');
      if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(hit ? 200 : 404, { 'Content-Type': MIME[f.split('.').pop()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(srv));
  });
}
if (!fs.existsSync(path.join(SITE, 'index.html'))) { console.error('找不到 ' + SITE + '/index.html：先 cp -r site/. _site/ && node tool/build_site.js _site'); process.exit(2); }
if (!fs.existsSync(path.join(SITE, 'line.json'))) fs.writeFileSync(path.join(SITE, 'line.json'), '{"basicId":"@test"}');
if (!fs.existsSync(path.join(SITE, 'telegram.json'))) fs.writeFileSync(path.join(SITE, 'telegram.json'), '{"channel":"test_en","channel_zh":"test_zh"}');
fs.mkdirSync(OUT, { recursive: true });

const menu = JSON.parse(fs.readFileSync(path.join(SITE, 'menu.json'), 'utf8'));
const CORE = menu.groups.find(g => g.id === 'core').items.map(i => i.key);
const EXTRA = menu.groups.filter(g => g.id !== 'core').flatMap(g => g.items.slice(0, 2).map(i => i.key));
const zhIssues = fs.readdirSync(path.join(SITE, 'issues')).filter(d => /^\d{4}/.test(d));
const enIssues = fs.readdirSync(path.join(SITE, 'en', 'issues')).filter(d => /^\d{4}/.test(d));
const LAST = zhIssues[zhIssues.length - 1], LAST_EN = enIssues[enIssues.length - 1];

// 個人版（Email 的版面）：和寄信用同一支 assemble
let mineZh = '', mineEn = '';
try {
  const sm = require(path.join(REPO, 'tool', 'send_mail.js'));
  const j = JSON.parse(fs.readFileSync(path.join(REPO, 'issues', LAST, 'sections.json'), 'utf8'));
  const a = sm.assemble(j, CORE.slice(0, 4).concat(EXTRA), '', { web: true });
  mineZh = a.html || a;
  // 英文：預設版（美洲地區版，沒有就舊的 en/，見 tool/en_edition.js）
  const enSub = require(path.join(REPO, 'tool', 'en_edition.js')).defaultSub(path.join(REPO, 'issues', LAST_EN)) || 'en';
  const je = JSON.parse(fs.readFileSync(path.join(REPO, 'issues', LAST_EN, enSub, 'sections.json'), 'utf8'));
  const b = sm.assemble(je, CORE.slice(0, 4), '', { web: true, lang: 'en' });
  mineEn = b.html || b;
} catch (e) { console.log('assemble 失敗（個人版改測退回共用版）：' + e.message); }

const st = (o) => Object.assign({ ok: true, mode: 'manage', token: 'tok_email_12345678', email: 'reader.with.long.name@example-mail.com', keys: CORE.concat(EXTRA), status: 'active',
  ref: 'abcd1234', refCount: 2, line: false, lineCode: 'a1b2c3d4', lineOnly: false, lineName: '', linePic: '', view: '0123456789abcdef', lang: 'zh', wave: 'asia', tz: 'Asia/Taipei' }, o || {});
const STATES = {
  tok_email_12345678: st(),
  tok_both_123456789: st({ token: 'tok_both_123456789', line: true, lineName: '王小明 Shawn 🌿' }),
  tok_lineonly_12345: st({ token: 'tok_lineonly_12345', email: '', line: true, lineOnly: true, lineName: '王小明', refCount: 0 }),
  tok_unsub_12345678: st({ token: 'tok_unsub_12345678', status: 'unsubscribed' }),
  tok_en_1234567890: st({ token: 'tok_en_1234567890', lang: 'en', wave: 'americas', tz: 'America/New_York', keys: CORE }),
  tok_newtz_12345678: st({ token: 'tok_newtz_12345678', tz: '', refCount: 0 }),
};
function mockApi(body) {
  const b = body || {};
  if (b.api === 'page') {
    const tok = b.confirm || b.t;
    if (!tok) return { ok: true, mode: 'signup' };
    const s = STATES[tok];
    if (!s) return { ok: true, mode: 'invalid' };
    const o = Object.assign({}, s);
    if (b.confirm) o.mode = 'confirmed';
    else if (b.rate) { o.mode = 'rated'; o.rating = b.rate; o.date = b.d; }
    return o;
  }
  if (b.api === 'loginStart') return { ok: true, code: '482913', session: 'f'.repeat(32) };
  if (b.api === 'loginPoll') return { ok: true };
  if (b.api === 'subscribe') return { ok: true, msg: b.lang === 'en' ? 'You are subscribed. Check your inbox for our email (look in spam too).' : '訂閱完成，信件已寄至你的信箱（也請檢查垃圾郵件）' };
  if (b.api === 'manageLink') return { ok: true, msg: b.lang === 'en' ? 'If this address is subscribed, a sign-in link is on its way.' : '若此 Email 已訂閱，登入連結已寄出，請至信箱查看' };
  if (b.api === 'savePrefs') return { ok: true, msg: '已儲存，下一期起生效' };
  if (b.api === 'myIssue') return b.v === '0123456789abcdef' && b.d === LAST && mineZh ? { ok: true, html: mineZh } : b.v === 'eeeeeeeeeeeeeeee' && mineEn ? { ok: true, html: mineEn } : { ok: false };
  if (b.api === 'archive') return { ok: true, items: [] };
  if (b.api === 'issue') return { ok: false, msg: '找不到 ' + b.date + ' 這一期' };
  return { ok: false, msg: '系統發生錯誤，請稍後再試' };
}
const prof = (s, v) => ({ fm_t: s.token, fm_p: JSON.stringify({ name: s.lineOnly ? s.lineName : s.email, email: s.email, lineName: s.lineName, linePic: '', lineOnly: s.lineOnly, line: s.line, status: s.status, n: s.keys.length, v: v || s.view, lang: s.lang }) });

const click = sel => async p => { await p.click(sel); await p.waitForTimeout(700); };
const S = [];
const add = (name, url, o) => S.push(Object.assign({ name, url }, o || {}));
// ---- 首頁 ----
for (const [lg, pre] of [['zh', '/'], ['en', '/en/']]) {
  add(lg + '-home', pre);
  add(lg + '-home-line', pre, { act: click('#seg [data-m=line]') });
  // Telegram 分頁 2026-12-12 起關掉（site/index.html SUB_TG = false），不再測
  // add(lg + '-home-tg', pre, { act: click('#seg [data-m=tg]') });
  add(lg + '-home-open', pre, { act: async p => { await p.evaluate(() => { document.querySelectorAll('details').forEach(d => d.open = true); const g = document.getElementById('gsi'); if (g) { g.hidden = false; g.style.cssText = ''; } }); await p.waitForTimeout(300); } });
  add(lg + '-home-bademail', pre, { act: async p => { await p.fill('#email', 'not-an-email'); await p.click('#go'); await p.waitForTimeout(900); }, viewport: true });
  add(lg + '-home-submitted', pre, { act: async p => { await p.fill('#email', 'someone.with.long.name@gmail.com'); await p.click('#go'); await p.waitForTimeout(1200); await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true)); } });
  add(lg + '-home-dock', pre, { act: async p => { await p.evaluate(() => scrollTo(0, 1600)); await p.waitForTimeout(900); }, viewport: true });
  add(lg + '-home-ref', pre + '?ref=abcd1234');
  const me = lg === 'zh' ? STATES.tok_both_123456789 : STATES.tok_en_1234567890;
  add(lg + '-home-me', pre, { ls: prof(me) });
  add(lg + '-home-me-unsub', pre, { ls: prof(Object.assign({}, STATES.tok_unsub_12345678, lg === 'en' ? { lang: 'en' } : {})) });
  add(lg + '-archive', lg === 'zh' ? '/?archive' : '/en/issues/');
  add(lg + '-archive-me', lg === 'zh' ? '/?archive' : '/en/issues/', { ls: prof(me) });
  add(lg + '-login', pre + '?me', { act: async p => { await p.evaluate(() => { const g = document.getElementById('gsilg'); if (g) { g.hidden = false; g.style.cssText = ''; } }); } });
  add(lg + '-login-sent', pre + '?me', { act: async p => { await p.fill('#email', 'me@example.com'); await p.click('#go'); await p.waitForTimeout(900); }, viewport: true });
  add(lg + '-about', lg === 'zh' ? '/about/' : '/en/?about');
  add(lg + '-privacy', lg === 'zh' ? '/privacy/' : '/en/?privacy');
  add(lg + '-method', lg === 'zh' ? '/method/' : '/en/?method');
  add(lg + '-learn', pre + 'learn/');
  add(lg + '-learn-term', pre + 'learn/fomc/');
  add(lg + '-learn-term2', pre + 'learn/national-stabilization-fund/');
  add(lg + '-podcasts', pre + 'podcasts/');
  add(lg + '-podcast-show', pre + 'podcasts/a16z/');
  add(lg + '-tsmc-adr', pre + 'tsmc-adr/');
  add(lg + '-usd-twd', pre + 'usd-twd/');
  add(lg + '-twse-holidays', pre + 'twse-holidays/');
  add(lg + '-videos', pre + 'videos/');
  add(lg + '-companies', pre + 'companies/');
  add(lg + '-company-tsmc', pre + 'companies/tsmc/');
  add(lg + '-company-amazon', pre + 'companies/amazon/');
  add(lg + '-company-aramco', pre + 'companies/saudi-aramco/');
  add(lg + '-company-apple', pre + 'companies/apple/');
  add(lg + '-company-nvidia', pre + 'companies/nvidia/');
  // 短影音落地頁（tool/short_pages.js）：最新一支；訂閱框、切到 LINE、已訂閱（不顯示訂閱框）
  const vDir = path.join(SITE, pre.slice(1), 'v'), vLast = fs.existsSync(vDir) ? fs.readdirSync(vDir).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop() : '';
  if (vLast) {
    add(lg + '-short', pre + 'v/' + vLast + '/');
    add(lg + '-short-line', pre + 'v/' + vLast + '/', { act: click('#seg [data-m=line]') });
    add(lg + '-short-me', pre + 'v/' + vLast + '/', { ls: prof(me) });
  }
  add(lg + '-404', pre + 'no-such-page/', { notfound: true });
  add(lg + '-invalid', pre + '?t=tok_gone_12345678');
  add(lg + '-rated-up', pre + '?t=' + (lg === 'zh' ? 'tok_email_12345678' : 'tok_en_1234567890') + '&rate=up&d=' + LAST);
  add(lg + '-rated-down', pre + '?t=' + (lg === 'zh' ? 'tok_email_12345678' : 'tok_en_1234567890') + '&rate=down&d=' + LAST);
}
// ---- 設定頁 ----
add('zh-manage-email', '/?t=tok_email_12345678');
add('zh-manage-saved', '/?t=tok_email_12345678', { act: async p => { await p.click('#go'); await p.waitForTimeout(900); }, viewport: true });
add('zh-manage-dock', '/?t=tok_email_12345678', { act: async p => { await p.evaluate(() => { document.querySelectorAll('details').forEach(d => d.open = true); scrollTo(0, 300); }); await p.waitForTimeout(900); }, viewport: true });
add('zh-manage-confirmed', '/?confirm=tok_email_12345678');
add('zh-manage-both', '/?t=tok_both_123456789');
add('zh-manage-lineonly', '/?t=tok_lineonly_12345&joined=1');
add('zh-manage-joined-g', '/?t=tok_email_12345678&joined=g');
add('zh-manage-unsub', '/?t=tok_unsub_12345678');
add('zh-manage-proposed', '/?t=tok_email_12345678&k=' + CORE.slice(0, 2).join(','));
add('zh-manage-to-en', '/?t=tok_email_12345678&l=en');
add('zh-manage-lineon', '/?t=tok_email_12345678', { act: async p => { await p.waitForSelector('#lineon', { timeout: 8000, state: 'attached' }); await p.click('#lineon', { timeout: 8000, force: true }); await p.waitForTimeout(500); } });
add('zh-manage-newtz', '/?t=tok_newtz_12345678', { tz: 'America/Los_Angeles' });
add('en-manage', '/en/?t=tok_en_1234567890');
add('en-manage-confirmed', '/en/?confirm=tok_en_1234567890');
add('en-manage-to-zh', '/en/?t=tok_en_1234567890&l=zh');
// ---- 每一期 ----
zhIssues.forEach(d => add('zh-issue-' + d, '/issues/' + d + '/'));
enIssues.forEach(d => add('en-issue-' + d, '/en/issues/' + d + '/'));
// 英文地區版（2026-11-25 起）：每一版自己的網頁，?r=1 不依時區轉頁
enIssues.forEach(d => ['asia', 'europe', 'americas'].forEach(r => {
  if (fs.existsSync(path.join(SITE, 'en', 'issues', d, r, 'index.html'))) add('en-issue-' + d + '-' + r, '/en/issues/' + d + '/' + r + '/?r=1');
}));
add('zh-issue-line', '/issues/' + LAST + '/', { act: async p => { await p.click('#seg [data-m=line]'); await p.waitForTimeout(700); } });
add('zh-issue-mine', '/issues/' + LAST + '/', { ls: prof(STATES.tok_email_12345678) });
add('zh-issue-mine-old', '/issues/' + zhIssues[0] + '/', { ls: prof(STATES.tok_email_12345678) });
add('zh-issue-v-link', '/issues/' + LAST + '/?v=0123456789abcdef');
add('en-issue-mine', '/en/issues/' + LAST_EN + '/', { ls: prof(STATES.tok_en_1234567890, 'eeeeeeeeeeeeeeee') });
add('zh-issue-legacy-missing', '/?issue=2026-01-01');

// ---------- 頁面裡跑的檢查 ----------
function inPage() {
  const out = [];
  const W = innerWidth;
  const sel = el => { const p = []; for (let e = el, i = 0; e && e.nodeType === 1 && i < 4; e = e.parentElement, i++) p.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')); return p.join('>'); };
  const txt = el => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
  const parse = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0]; const v = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
  const over = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const visible = el => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < .05) return false;
      if (e.classList.contains('dock') && !e.classList.contains('show')) return false;
      if (e.tagName === 'DETAILS' && !e.open && !(el.closest('summary') && el.closest('summary').parentElement === e)) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const layer = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
  const bodyBg = parse(getComputedStyle(document.body).backgroundColor);
  // 背景：從最外層往內疊。base 可換（導覽列會蓋在白紙、墨綠、底色上）
  const bgOf = (el, base) => {
    const top = base ? layer(el) : null;
    const chain = []; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { chain.unshift(e); if (e === top) break; }
    let bg = base || bodyBg;
    chain.forEach(e => { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) bg = over(c, bg); });
    return bg;
  };
  const all = [...document.body.querySelectorAll('*')].filter(e => !e.closest('.sky, script, style, noscript, svg'));
  const textEls = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && visible(e));

  // 1. 超出畫面
  if (document.documentElement.scrollWidth > W + 1) out.push({ k: 'hscroll', m: 'page scrollWidth ' + document.documentElement.scrollWidth + ' > ' + W });
  all.forEach(e => {
    if (!visible(e)) return;
    const r = e.getBoundingClientRect();
    if (r.right > W + 1.5 || r.left < -1.5) {
      if (e.closest('.gslot')) return;
      for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll' || o === 'hidden') && p !== document.body && p !== document.documentElement) return; }
      out.push({ k: 'offscreen', s: sel(e), m: Math.round(r.left) + '..' + Math.round(r.right) + ' / ' + W + ' ' + txt(e) });
    }
  });

  // 1b. 被外層裁掉：內容比有 overflow:hidden 的外框（例如墨綠圓角區塊）還寬，右邊的字被切掉
  all.forEach(e => {
    if (!visible(e) || e.closest('.gslot, .gbtn, .me-chip, .deck')) return;
    const r = e.getBoundingClientRect();
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX !== 'hidden') continue;
      const b = p.getBoundingClientRect();
      if (r.right > b.right + 2 || r.left < b.left - 2) out.push({ k: 'offscreen', s: sel(e), m: '被 ' + sel(p).split('>').pop() + ' 裁掉 ' + Math.round(r.left) + '..' + Math.round(r.right) + ' / ' + Math.round(b.left) + '..' + Math.round(b.right) + ' ' + txt(e) });
      break;
    }
  });

  // 2. 對比
  const bases = { nav: [[255, 255, 255, 1], [15, 61, 46, 1], bodyBg] };
  textEls.forEach(e => {
    const s = getComputedStyle(e);
    let fg = parse(s.color);
    const fill = s.webkitTextFillColor && parse(s.webkitTextFillColor); if (fill && fill[3] > 0 && s.webkitTextFillColor !== s.color) fg = fill;
    let op = 1; for (let p = e; p && p.nodeType === 1; p = p.parentElement) op *= parseFloat(getComputedStyle(p).opacity);
    fg = [fg[0], fg[1], fg[2], fg[3] * op];
    const inNav = e.closest('.nav, .dock, .toast');
    const list = e.closest('.nav') ? bases.nav : e.closest('.dock, .toast') ? [[255, 255, 255, 1], bodyBg] : [null];
    let worst = 99, wb = null;
    list.forEach(b => { const bg = bgOf(e, b); const r = ratio(over(fg, bg), bg); if (r < worst) { worst = r; wb = bg; } });
    const px = parseFloat(s.fontSize), bold = parseInt(s.fontWeight) >= 700;
    const need = px >= 24 || (px >= 18.6 && bold) ? 3 : 4.5;
    if (worst < need) out.push({ k: worst < 3 ? 'contrast' : 'contrast-weak', s: sel(e), m: worst.toFixed(2) + ' (need ' + need + ') ' + Math.round(px) + 'px fg ' + fg.slice(0, 3).map(Math.round).join(',') + ' a' + fg[3].toFixed(2) + ' bg ' + wb.slice(0, 3).map(Math.round).join(',') + (inNav ? ' [overlay]' : '') + ' “' + txt(e) + '”' });
  });
  document.querySelectorAll('input, textarea').forEach(e => {
    if (!visible(e) || !e.placeholder || e.value) return;
    const c = parse(getComputedStyle(e, '::placeholder').color), bg = bgOf(e), r = ratio(over(c, bg), bg);
    if (r < 3) out.push({ k: 'contrast', s: sel(e), m: r.toFixed(2) + ' placeholder “' + e.placeholder.slice(0, 20) + '”' });
  });

  // 3. 文字重疊
  const clippedOut = (e, r) => { for (let p = e; p && p.nodeType === 1; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowY === 'hidden' || s.overflowX === 'hidden') { const b = p.getBoundingClientRect(); if (r.top >= b.bottom - 2 || r.bottom <= b.top + 2 || r.left >= b.right - 2 || r.right <= b.left + 2) return true; } } return false; };
  const rects = [];
  textEls.forEach(e => {
    const L = layer(e);
    [...e.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).forEach(n => {
      const rg = document.createRange(); rg.selectNodeContents(n);
      [...rg.getClientRects()].forEach(r => { if (r.width > 3 && r.height > 3 && !clippedOut(e, r)) rects.push({ e, L, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }); });
    });
  });
  const seen = new Set();
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.e === b.e || a.L !== b.L || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix <= 2 || iy <= 2) continue;
    const area = ix * iy, small = Math.min(a.w * a.h, b.w * b.h);
    if (area > 24 && area / small > .2) { const key = sel(a.e) + '|' + sel(b.e); if (!seen.has(key)) { seen.add(key); out.push({ k: 'overlap', s: sel(a.e), m: '“' + txt(a.e) + '” × “' + txt(b.e) + '” ' + sel(b.e) }); } }
  }

  // 4. 內容撐出自己的框（固定寬高的框裝不下）
  all.forEach(e => {
    if (!visible(e)) return;
    const s = getComputedStyle(e);
    if (s.display === 'inline' || !e.clientWidth || !e.clientHeight) return;
    if (e.closest('.gslot') || e === document.body || e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SUMMARY') return;
    const dx = e.scrollWidth - e.clientWidth, dy = e.scrollHeight - e.clientHeight;
    if (s.overflowX === 'visible' && s.overflowY === 'visible' && (dx > 3 || dy > 8)) out.push({ k: 'spill', s: sel(e), m: 'dx ' + dx + ' dy ' + dy + ' box ' + e.clientWidth + 'x' + e.clientHeight + ' “' + txt(e) + '”' });
    else if ((s.overflowX === 'hidden' && dx > 3 && s.textOverflow !== 'ellipsis') || (s.overflowY === 'hidden' && dy > 3 && !/\d/.test(s.webkitLineClamp || ''))) {
      if (e.classList.contains('slab') || e.classList.contains('sky') || e.classList.contains('gbtn')) return;
      out.push({ k: 'clipped', s: sel(e), m: 'dx ' + dx + ' dy ' + dy + ' “' + txt(e) + '”' });
    }
  });

  // 5. 斷行：短連結／按鈕被拆成兩行、標題最後一行只剩一個字
  document.querySelectorAll('a, button, .btn, .pill, .tag, .badge').forEach(e => {
    if (!visible(e) || e.children.length > 1) return;
    const t = (e.textContent || '').trim(); if (!t || t.length > 16) return;
    const s = getComputedStyle(e);
    const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5;
    let lines = 1;
    const ys = new Set(); [...e.querySelectorAll('*'), e].forEach(x => [...x.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).forEach(n => { const rg = document.createRange(); rg.selectNodeContents(n); [...rg.getClientRects()].filter(r => r.width > 1).forEach(r => ys.add(Math.round(r.top / 6))); }));
    lines = ys.size;
    if (lines > 1) out.push({ k: 'wrap', s: sel(e), m: '“' + t + '” 拆成 ' + lines + ' 行' });
  });
  document.querySelectorAll('h1, h2, h3, .ti, .issue-row .t, .pager span, .grp-h b, .opt b').forEach(e => {
    if (!visible(e)) return;
    const n = [...e.childNodes].filter(x => x.nodeType === 3 && x.textContent.trim()).pop(); if (!n) return;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rs = [...rg.getClientRects()].filter(r => r.width > 1); if (rs.length < 2) return;
    const last = rs[rs.length - 1], fs = parseFloat(getComputedStyle(e).fontSize);
    if (Math.round(last.top) > Math.round(rs[0].top) + 2 && last.width < fs * 1.25) out.push({ k: 'orphan', s: sel(e), m: '最後一行只剩「' + n.textContent.trim().slice(-1) + '」 “' + txt(e) + '”' });
  });

  // 6. 手機上太小的按鈕
  if (W <= 480) document.querySelectorAll('.btn, .nav a, .seg button, .chip, summary, .sw, .langhint button, .pager, .issue-row').forEach(e => {
    if (!visible(e)) return;
    const r = e.getBoundingClientRect();
    if (r.height < 30 || r.width < 30) out.push({ k: 'tap', s: sel(e), m: Math.round(r.width) + 'x' + Math.round(r.height) + ' “' + txt(e) + '”' });
  });
  // 7. 圖片壞掉
  document.querySelectorAll('img').forEach(i => { if (visible(i) && i.complete && !i.naturalWidth) out.push({ k: 'img', s: sel(i), m: i.src.slice(0, 80) }); });
  return out;
}

const WIDTHS = QUICK ? [[375, 812]] : arg('widths') ? arg('widths').split(',').map(w => [Number(w), 800]) : [[320, 640], [375, 812], [430, 932], [768, 1024], [1280, 800]];
const SCHEMES = ['dark', 'light'];
const SHOT = new Set(['375-dark', '375-light', '1280-light', '1280-dark']);

async function runEngine(engineName) {
  const browser = engineName === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  const results = [];
  const list = S.filter(s => !ONLY || new RegExp(ONLY).test(s.name));
  const widths = engineName === 'webkit' ? WIDTHS : WIDTHS.filter(w => w[0] === 375 || w[0] === 1280);
  for (const scheme of SCHEMES) for (const [w, h] of widths) {
    const queue = list.slice();
    const worker = async () => { for (let sc = queue.shift(); sc; sc = queue.shift()) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: 1, locale: sc.name.startsWith('en') ? 'en-US' : 'zh-TW', timezoneId: sc.tz || 'Asia/Taipei', hasTouch: w < 700, isMobile: engineName === 'webkit' ? undefined : w < 700 });
      if (sc.ls) await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, sc.ls);
      await ctx.addInitScript(() => { try { localStorage.setItem('fm_langhint', '1'); } catch (e) {} });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push({ k: 'jserror', m: String(e.message).slice(0, 200) }));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push({ k: 'console', m: m.text().slice(0, 200) }); });
      page.on('response', r => { const u = r.url(); if (r.status() >= 400 && u.startsWith(BASE) && !/google\.json|favicon/.test(u) && !(sc.notfound && u.endsWith(sc.url))) errs.push({ k: 'http', m: r.status() + ' ' + u.replace(BASE, '') }); });
      await page.route('https://script.google.com/**', async route => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {} await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockApi(b)) }); });
      await page.route('https://qr-official.line.me/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
      await page.route(/cloudflareinsights|accounts\.google\.com/, route => route.abort());
      let found = [];
      try {
        await page.goto(BASE + sc.url, { waitUntil: 'load', timeout: 20000 });
        await page.waitForTimeout(1300);
        if (sc.act) await sc.act(page);
        await page.evaluate(() => document.fonts && document.fonts.ready);
        found = await page.evaluate(inPage);
        const key = w + '-' + scheme;
        if (SHOT.has(key) && (engineName === 'webkit' || w === 375)) await page.screenshot({ path: path.join(OUT, engineName + '_' + key + '_' + sc.name + '.png'), fullPage: !sc.viewport });
      } catch (e) { errs.push({ k: 'runner', m: String(e.message).split('\n')[0].slice(0, 200) }); }
      found.concat(errs).forEach(f => results.push(Object.assign({ engine: engineName, scheme, w, page: sc.name }, f)));
      await ctx.close();
    } };
    await Promise.all(Array.from({ length: Number(arg('jobs')) || 6 }, worker));
    process.stdout.write(engineName + ' ' + scheme + ' ' + w + ' done (' + results.length + ')\n');
  }
  await browser.close();
  return results;
}

(async () => {
  let srv = null;
  if (!BASE) { srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port; }
  const engines = (arg('engines') || (QUICK ? 'webkit' : 'webkit,chromium')).split(',');
  let all = [];
  for (const e of engines) all = all.concat(await runEngine(e));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(all, null, 1));
  // 彙整：同一種問題（類型＋元素＋訊息去掉數字）合併，列出出現在哪些頁、寬度、深淺色
  const groups = {};
  all.forEach(r => {
    const key = r.k + ' | ' + (r.s || '') + ' | ' + String(r.m).replace(/\d+(\.\d+)?/g, '#').slice(0, 90);
    const g = groups[key] = groups[key] || { k: r.k, s: r.s, eg: r.m, pages: new Set(), ws: new Set(), sch: new Set(), eng: new Set(), n: 0 };
    g.pages.add(r.page); g.ws.add(r.w); g.sch.add(r.scheme); g.eng.add(r.engine); g.n++;
  });
  const order = ['jserror', 'console', 'http', 'runner', 'overlap', 'contrast', 'hscroll', 'offscreen', 'spill', 'clipped', 'img', 'wrap', 'orphan', 'contrast-weak', 'tap'];
  const lines = Object.values(groups).sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k) || b.n - a.n).map(g =>
    '[' + g.k + '] ' + (g.s || '') + '\n    ' + g.eg + '\n    pages(' + g.pages.size + '): ' + [...g.pages].slice(0, 6).join(', ') + (g.pages.size > 6 ? '…' : '') + ' | w: ' + [...g.ws].sort((a, b) => a - b).join(',') + ' | ' + [...g.sch].join(',') + ' | ' + [...g.eng].join(','));
  fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n'));
  const count = {}; all.forEach(r => count[r.k] = (count[r.k] || 0) + 1);
  // 嚴重：會讓讀者看不到字或版面壞掉的。LINE、Telegram 按鈕是對方的品牌色；.fine a 是舊期數內文自己的顏色；.ln 是首頁大標（行距 1.1，上下兩行的框會碰到）
  const KNOWN = /btn\.line|btn\.tg|div\.fine>a|span\.ln/;
  const bad = all.filter(r => ['overlap', 'contrast', 'hscroll', 'offscreen', 'jserror'].includes(r.k) && !KNOWN.test(r.s || '') && !KNOWN.test(String(r.m)) || (r.k !== 'overlap' && /span\.ln/.test(r.s || '')));
  console.log('檢查了 ' + S.length + ' 個頁面狀態：' + JSON.stringify(count));
  console.log('嚴重問題 ' + bad.length + ' 個' + (bad.length ? '，看 ' + path.join(OUT, 'summary.txt') : '') + '；截圖在 ' + OUT);
  if (srv) srv.close();
  process.exit(bad.length ? 1 : 0);
})();
