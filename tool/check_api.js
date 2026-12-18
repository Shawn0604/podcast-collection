#!/usr/bin/env node
// 對線上的 API 做「不會改資料、不會寄信」的檢查，確認 docs/api.md 寫的呼叫方式和回應是真的。
//   node tool/check_api.js            檢查正式站（https://fiveminute.today）
//   node tool/check_api.js --verbose  同時印出每個回應
// 只呼叫安全的東西：用不存在的 token／閱讀碼／session、不帶 key、讀靜態檔。
// 不會呼叫：subscribe、manageLink、lineAddEmail（會寄信）、savePrefs、unsubscribe、comment（會改資料）、任何要 key 的 API（沒有 key，只確認會被擋）。
// 需要 Node 18 以上（內建 fetch）。有一項不符就 exit 1。
'use strict';
const fs = require('fs');
const path = require('path');
const SITE = 'https://fiveminute.today';
const verbose = process.argv.includes('--verbose');
// Apps Script 的網址寫在 site/index.html（const APP = '…/exec'），從那裡讀，不另外抄一份
const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8');
const APP = (html.match(/https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/) || [])[0];
if (!APP) { console.error('site/index.html 裡找不到 Apps Script 的 /exec 網址'); process.exit(2); }

let fail = 0, n = 0;
const ok = (name, cond, got) => {
  n++;
  if (!cond) fail++;
  console.log((cond ? 'OK    ' : 'FAIL  ') + name + (cond && !verbose ? '' : '  → ' + String(JSON.stringify(got)).slice(0, 300)));
};
const has = (o, keys) => o && keys.every(k => k in o);
// Apps Script：POST、內文是 JSON、Content-Type 用 text/plain；它會回 302，fetch 預設會跟過去
const api = async body => {
  const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return { __notJson: t.slice(0, 120), __status: r.status }; }
};
const get = (u, init) => fetch(SITE + u, Object.assign({ redirect: 'manual' }, init));

(async () => {
  console.log('Apps Script：' + APP.slice(0, 60) + '…\n');

  // ---------- Apps Script：公開的 API ----------
  let r = await api({ api: 'page' });
  ok('page（不帶 token）→ mode signup，keys 是每日精選的區塊', r.ok === true && r.mode === 'signup' && Array.isArray(r.keys) && r.keys.length > 0, r);
  r = await api({ api: 'page', t: '0'.repeat(32) });
  ok('page（不存在的 token）→ mode invalid', r.ok === true && r.mode === 'invalid', r);
  ok('page 的回應欄位和文件一致', has(r, ['ok', 'mode', 'token', 'email', 'keys', 'status', 'rating', 'date', 'ref', 'refCount', 'line', 'lineCode', 'lineOnly', 'lineName', 'linePic', 'view', 'lang', 'wave', 'tz']), Object.keys(r));
  r = await api({ api: 'archive' });
  // 失敗時印整個回應（例如 { ok:false, error } 或 __notJson），不要只印 undefined
  ok('archive → items 是 { date, title } 的陣列', r.ok === true && Array.isArray(r.items) && r.items.length > 0 && has(r.items[0], ['date', 'title']), r.items ? r.items.slice(0, 1) : r);
  const someDate = r.items && r.items[0] && r.items[0].date;
  r = await api({ api: 'issue', date: someDate });
  ok('issue（' + someDate + '）→ date、title、html', r.ok === true && r.date === someDate && typeof r.html === 'string' && r.html.length > 500, { ok: r.ok, date: r.date, title: r.title, html: (r.html || '').length + ' 字' });
  r = await api({ api: 'issue', date: '2020-01-01' });
  ok('issue（沒有的日期）→ ok:false 加 msg', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'myIssue', v: '0'.repeat(16), d: someDate });
  ok('myIssue（不存在的閱讀碼）→ ok:false', r.ok === false, r);
  r = await api({ api: 'myIssue', v: 'not-hex', d: 'bad' });
  ok('myIssue（格式不對）→ ok:false', r.ok === false, r);
  r = await api({ api: 'loginPoll', session: '0'.repeat(32) });
  ok('loginPoll（不存在的 session）→ ok:false、expired:true', r.ok === false && r.expired === true, r);
  r = await api({ api: 'loginPoll', session: 'x' });
  ok('loginPoll（格式不對）→ ok:false、expired:true', r.ok === false && r.expired === true, r);
  r = await api({ api: 'unsubscribe', token: '0'.repeat(32) });
  ok('unsubscribe（不存在的 token）→ ok:false 加 msg，不改任何資料', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'savePrefs', token: '0'.repeat(32), keys: ['macro'] });
  ok('savePrefs（不存在的 token）→ ok:false 加 msg', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'lineOff', token: '0'.repeat(32) });
  ok('lineOff（不存在的 token）→ ok:false 加 msg', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'comment', token: '0'.repeat(32), date: someDate, text: 'x' });
  ok('comment（不存在的 token）→ ok:false 加 msg', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'subscribe', email: 'not-an-email', keys: ['macro'] });
  ok('subscribe（Email 格式不對）→ ok:false 加 msg，不寄信', r.ok === false && typeof r.msg === 'string', r);
  r = await api({ api: 'manageLink', email: 'not-an-email' });
  ok('manageLink（Email 格式不對）→ ok:false 加 msg，不寄信', r.ok === false && typeof r.msg === 'string', r);

  // ---------- Apps Script：錯誤與權限 ----------
  r = await api({ api: 'no-such-api' });
  ok('不認得的 api → { ok:false, error:"unknown api" }', r.ok === false && r.error === 'unknown api', r);
  r = await api('this is not json');
  ok('內文不是 JSON → { ok:false, error:"bad json" }', r.ok === false && r.error === 'bad json', r);
  for (const a of ['subscribers', 'sent', 'putIssue', 'runLog', 'lineFollow', 'lineBind', 'lineUnbind', 'lineManage', 'lineLogin', 'lineSetLang',
    'ensureTriggers', 'waveStatus', 'setSecret', 'adminOverview', 'adminList', 'adminDetail', 'adminAction', 'adminFeedback', 'adminMenu', 'adminLog', 'adminRole', 'adminTeam', 'adminTeamSave', 'reachLog', 'adminReach']) {
    r = await api({ api: a });
    ok(a + '（不帶 key）→ unauthorized', r.ok === false && r.error === 'unauthorized', r);
  }
  r = await api({ api: 'subscribers', key: 'wrong-key' });
  ok('subscribers（key 不對）→ unauthorized', r.ok === false && r.error === 'unauthorized', r);

  // ---------- Cloudflare Pages Functions ----------
  let h = await get('/line/webhook', { method: 'POST', body: '{"events":[]}' });
  ok('POST /line/webhook（沒有簽章）→ 401', h.status === 401, h.status);
  h = await get('/mail/wave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"wave":"europe"}' });
  ok('POST /mail/wave（不帶 key）→ 401 unauthorized', h.status === 401, h.status);
  h = await get('/mail/wave');
  ok('GET /mail/wave → 200（只回一行字）', h.status === 200, h.status);
  h = await get('/health/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"dry":true}' });
  ok('POST /health/tick（不帶 key）→ 401 unauthorized', h.status === 401, h.status);
  h = await get('/health/tick');
  ok('GET /health/tick → 200（只回一行字）', h.status === 200, h.status);
  h = await get('/comments/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"dry":true}' });
  ok('POST /comments/tick（不帶 key）→ 401 unauthorized', h.status === 401, h.status);
  h = await get('/comments/tick');
  ok('GET /comments/tick → 200（只回一行字）', h.status === 200, h.status);
  h = await get('/telegram/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  ok('POST /telegram/webhook（沒帶驗證碼）→ 403', h.status === 403, h.status);
  h = await get('/telegram/webhook');
  ok('GET /telegram/webhook → 200（只回一行字）', h.status === 200, h.status);
  h = await get('/api', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ api: 'page', t: '0'.repeat(32) }) });
  r = h.status === 200 ? await h.json().catch(() => null) : null;
  ok('POST /api（page，不存在的 token）→ 200，Apps Script 原樣回 mode invalid', !!r && r.ok === true && r.mode === 'invalid', [h.status, r]);
  h = await get('/api', { method: 'POST', body: 'not json' });
  ok('POST /api（內文不是 JSON）→ 400', h.status === 400, h.status);
  h = await get('/api');
  ok('GET /api → 200（只回一行字）', h.status === 200, h.status);
  h = await get('/u?t=' + '0'.repeat(32));
  ok('GET /u?t=… → 302 轉到設定頁 /?t=…', h.status === 302 && /\/\?t=0{32}$/.test(h.headers.get('location') || ''), [h.status, h.headers.get('location')]);
  h = await get('/u?t=bad', { method: 'POST' });
  ok('POST /u（token 格式不對）→ 400', h.status === 400, h.status);
  h = await get('/admin/api/overview');
  ok('GET /admin/api/overview（沒登入）→ 被 Cloudflare Access 擋下（302 到登入頁，或 403）', h.status === 302 || h.status === 403, h.status);
  h = await fetch('https://www.fiveminute.today/about/', { redirect: 'manual' });
  ok('www → 301 到 fiveminute.today（路徑照帶）', h.status === 301 && h.headers.get('location') === SITE + '/about/', [h.status, h.headers.get('location')]);
  h = await get('/this-page-does-not-exist');
  ok('不存在的網址 → 404', h.status === 404, h.status);

  // ---------- 靜態 JSON ----------
  const j = async u => { const x = await get(u); return x.status === 200 ? x.json() : { __status: x.status }; };
  r = await j('/latest.json');
  ok('/latest.json → date、subject、headline、takeaways、items（沒有 notes、dropped）', has(r, ['date', 'subject', 'headline', 'takeaways', 'items']) && !('notes' in r) && !('dropped' in r), Object.keys(r));
  r = await j('/en/latest.json');
  ok('/en/latest.json → 同樣的欄位', has(r, ['date', 'subject', 'headline', 'takeaways', 'items']), Object.keys(r));
  r = await j('/archive.json');
  ok('/archive.json → { ok, items:[{date,title}] }', r.ok === true && Array.isArray(r.items) && has(r.items[0], ['date', 'title']), r.items && r.items[0]);
  const d = r.items && r.items[0] && r.items[0].date;
  r = await j('/issues/' + d + '/issue.json');
  ok('/issues/' + d + '/issue.json → { date, title }', has(r, ['date', 'title']) && r.date === d, r);
  r = await j('/menu.json');
  ok('/menu.json → groups[].items[].key，第一組是 core', r && Array.isArray(r.groups) && r.groups[0].id === 'core' && has(r.groups[0].items[0], ['key']), r.groups && r.groups.map(g => g.id));
  r = await j('/line.json');
  ok('/line.json → basicId（LINE 官方帳號）', has(r, ['basicId']), r);
  h = await get('/sitemap.xml');
  ok('/sitemap.xml → 200', h.status === 200, h.status);
  h = await get('/issues/' + d + '/fiveminute-' + d + '.pdf', { method: 'HEAD' });
  ok('/issues/' + d + '/fiveminute-' + d + '.pdf → 200', h.status === 200, h.status);

  console.log('\n' + (fail ? '不通過：' + fail + ' 項不符（共 ' + n + ' 項）' : '通過（' + n + ' 項）'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('檢查中斷：' + e.message); process.exit(2); });
