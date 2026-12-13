// 本機測試 apps-script/Code.gs：用假的試算表、不寄信，跑 LINE 訂閱、綁定、取消等流程。node tool/test_code_gs.js
const fs = require('fs'), crypto = require('crypto'), assert = require('assert');
const code = fs.readFileSync(process.argv[2] || require('path').join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');

const OLD = ['email', 'sections', 'token', 'status', 'created', 'updated', 'last_sent'];
const data = [OLD.slice(), ['shawn901011@gmail.com', 'markets,macro', 'admintoken', 'active', new Date(), new Date(), '2026-11-09']];
const cell = (r, c) => ({
  getValue: () => (data[r - 1] || [])[c - 1] ?? '',
  setValue(v) { while (data.length < r) data.push([]); data[r - 1][c - 1] = v; return this; },
  setNumberFormat() { return this; },
  setValues(vs) { vs[0].forEach((v, i) => { data[r - 1][c - 1 + i] = v; }); return this; },
});
const sheetObj = {
  getDataRange: () => ({ getValues: () => data.map(r => { const a = r.slice(); while (a.length < 16) a.push(''); return a; }) }),
  getRange: (r, c) => cell(r, c),
  appendRow: row => data.push(row.slice()),
  deleteRow: i => data.splice(i - 1, 1),
  getParent: () => parent,
};
// 其他分頁（評分、想追、後台紀錄、菜單紀錄）：簡單的假試算表；個人版等沒列在這裡的照舊回 null
const named = {};
const fakeSheet = vals => ({
  vals,
  getLastRow: () => vals.length,
  getRange: (r, c, nr, nc) => ({ getValues: () => vals.slice(r - 1, r - 1 + (nr || 1)).map(x => { const a = x.slice(c - 1, c - 1 + (nc || 1)); while (a.length < (nc || 1)) a.push(''); return a; }) ,
    setValues: vs => vs.forEach((row, i) => { vals[r - 1 + i] = vals[r - 1 + i] || []; row.forEach((v, j) => { vals[r - 1 + i][c - 1 + j] = v; }); }) }),
  appendRow: row => vals.push(row.slice()),
  getLastColumn: () => Math.max(1, ...vals.map(r => r.length)),
  deleteRow: i => vals.splice(i - 1, 1),
});
const NAMED = ['評分', '想追', '後台紀錄', '菜單紀錄', '寄送紀錄', '寄送明細', '社群紀錄', '曝光紀錄'];
const parent = {
  getSheetByName: n => named[n] || null,
  insertSheet: n => NAMED.includes(n) ? (named[n] = fakeSheet([])) : ({ appendRow() {} }),
};
const props = { SHEET_ID: 'x', SEND_API_KEY: 'k' };
const sent = [];
const __cache = new Map();
globalThis.__cache = __cache;
const __triggers = [];
const __google = {};
const g = {
  ScriptApp: { getProjectTriggers: () => __triggers, newTrigger: h => { const t = { create: () => __triggers.push({ getHandlerFunction: () => h }) }; return { timeBased: () => ({ everyHours: () => t, everyMinutes: () => t }) }; }, getService: () => ({ getUrl: () => '' }) },
  CacheService: { getScriptCache: () => ({ get: k => __cache.has(k) ? __cache.get(k) : null, put: (k, v) => __cache.set(k, v), remove: k => __cache.delete(k) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v, getProperties: () => Object.assign({}, props), deleteProperty: k => { delete props[k]; } }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheetObj }) },
  Utilities: { base64EncodeWebSafe: s => Buffer.from(String(s)).toString('base64url'), getUuid: () => crypto.randomUUID(), formatDate: d => new Date(d).toISOString().slice(0, 10), DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, t) => [...crypto.createHash(a).update(t).digest()].map(b => b > 127 ? b - 256 : b) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'x' }) },
  // Google 的 tokeninfo：測試用的假 ID token 對應到 __google 裡的內容，其他一律 400
  UrlFetchApp: { fetch: u => { const t = __google[decodeURIComponent(String(u).split('id_token=')[1] || '')]; return { getResponseCode: () => t ? 200 : 400, getContentText: () => JSON.stringify(t || {}) }; } },
};
const harness = code + `
function mail(to, subject, html) { __sent.push([to, subject, html || '']); }
function sendWelcome(r) { __sent.push([r.email, 'welcome', langOf(r.lang)]); }
return { doPost, rows, apiSubscribers, waveTick, remindPending };`;
const api = new Function(...Object.keys(g), '__sent', harness)(...Object.values(g), sent);
const post = b => api.doPost({ postData: { contents: JSON.stringify(b) } });


const U = 'U' + 'a'.repeat(32);
let r = post({ api: 'page', t: 'admintoken' });
const want = crypto.createHash('sha256').update('line:admintoken').digest('hex').slice(0, 8);
assert.strictEqual(r.lineCode, want, 'lineCode'); assert.strictEqual(r.line, false);
assert.strictEqual(post({ api: 'lineBind', key: 'bad', code: want, userId: U }).error, 'unauthorized');
assert.strictEqual(post({ api: 'lineBind', key: 'k', code: 'deadbeef', userId: U }).ok, false);
assert.ok(post({ api: 'lineBind', key: 'k', code: want, userId: U }).ok, 'bind');
assert.strictEqual(data[0].length, 16, 'header 16'); assert.strictEqual(data[0][15], 'source'); assert.strictEqual(data[0][9], 'line'); assert.strictEqual(data[0][11], 'line_pic');
assert.strictEqual(post({ api: 'page', t: 'admintoken' }).line, true);
assert.strictEqual(api.apiSubscribers().subscribers[0].line, U);
assert.strictEqual(post({ api: 'lineUnbind', key: 'k', userId: U }).n, 1);
assert.strictEqual(api.apiSubscribers().subscribers[0].line, '');
post({ api: 'lineBind', key: 'k', code: want, userId: U });
assert.ok(post({ api: 'lineOff', token: 'admintoken' }).ok);
assert.strictEqual(post({ api: 'page', t: 'admintoken' }).line, false);

// LINE 訂閱（加好友）
const V = 'U' + 'c'.repeat(32);
let f = post({ api: 'lineFollow', key: 'k', userId: V });
assert.ok(f.ok && f.created && /\?t=/.test(f.manage), 'follow create');
let subs = api.apiSubscribers().subscribers; let lo = subs.find(x => x.email === 'line:' + V.toLowerCase());
assert.ok(lo && lo.line === V, 'line-only subscriber listed');
assert.ok(post({ api: 'lineFollow', key: 'k', userId: V }).already, 'follow again');
const tok = f.manage.split('?t=')[1];
const pg = post({ api: 'page', t: tok }); assert.ok(pg.lineOnly && pg.email === '', 'page lineOnly');
assert.ok(post({ api: 'lineUnbind', key: 'k', userId: V }).msg.includes('已取消訂閱'));
assert.ok(!api.apiSubscribers().subscribers.find(x => x.line === V), 'unsubscribed');
assert.ok(!post({ api: 'lineFollow', key: 'k', userId: V }).already, 'welcome back');
// 先加好友、再綁 Email：LINE 訂閱那筆停掉
const want2 = crypto.createHash('sha256').update('line:admintoken').digest('hex').slice(0, 8);
post({ api: 'lineBind', key: 'k', code: want2, userId: V });
subs = api.apiSubscribers().subscribers;
assert.strictEqual(subs.filter(x => x.line === V).length, 1, 'only email row');
assert.strictEqual(post({ api: 'lineFollow', key: 'k', userId: V }).already, true, 'bound email user');
console.log('all line tests passed');

// ===== 後台 v2 =====
const deny = post({ api: 'adminFeedback', key: 'bad' });
assert.strictEqual(deny.error, 'unauthorized', 'feedback needs key');
assert.strictEqual(post({ api: 'adminMenu' }).error, 'unauthorized', 'menu needs key');
assert.strictEqual(post({ api: 'adminLog', key: 'bad', who: 'a', act: 'mail-live' }).error, 'unauthorized', 'log needs key');
let fb = post({ api: 'adminFeedback', key: 'k' });
assert.ok(fb.ok && fb.ratings.length === 0 && fb.wishes.length === 0, 'empty feedback');
named['評分'] = fakeSheet([['time', 'date', 'email', 'rating', 'comment'],
  [new Date('2026-11-10T01:00:00Z'), '2026-11-10', 'shawn901011@gmail.com', 'up', '很好懂'],
  [new Date('2026-11-11T01:00:00Z'), new Date('2026-11-11T04:00:00Z'), 'gone@example.com', 'down', '']]);
named['想追'] = fakeSheet([['time', 'email', 'wish'], [new Date('2026-11-09T01:00:00Z'), 'shawn901011@gmail.com', '志祺七七、Lex Fridman'], [new Date(), 'x@y.z', '  ']]);
fb = post({ api: 'adminFeedback', key: 'k' });
assert.strictEqual(fb.ratings.length, 2); assert.strictEqual(fb.ratings[0].date, '2026-11-11', 'newest first, Date cell -> string');
assert.strictEqual(fb.ratings[0].id, '', 'deleted reader has no id');
assert.ok(/^[0-9a-f]{16}$/.test(fb.ratings[1].id) && fb.ratings[1].name === 'shawn901011@gmail.com' && fb.ratings[1].text === '很好懂');
assert.strictEqual(fb.wishes.length, 1, 'blank wish skipped'); assert.ok(fb.wishes[0].text.includes('志祺七七'));
assert.ok(!JSON.stringify(fb).includes('admintoken'), 'no tokens in feedback');
let mn = post({ api: 'adminMenu', key: 'k' });
assert.ok(mn.ok && mn.counts.markets && mn.history.length === 1, 'menu');
const act = api.rows().filter(r => r.token && r.status === 'active');
assert.strictEqual(mn.counts.markets.reduce((a, b) => a + b, 0), act.filter(r => r.keys.includes('markets')).length, 'markets count = active with key');
assert.strictEqual(named['菜單紀錄'].vals.length, 2, 'snapshot written');
post({ api: 'adminMenu', key: 'k' });
assert.strictEqual(named['菜單紀錄'].vals.length, 2, 'one snapshot per day');
assert.strictEqual(post({ api: 'adminLog', key: 'k', who: 'a@b', act: 'delete' }).ok, false, 'log only mail acts');
assert.ok(post({ api: 'adminLog', key: 'k', who: 'a@b', act: 'mail-live', note: '補寄 2026-11-12' }).ok);
assert.strictEqual(named['後台紀錄'].vals.slice(-1)[0][2], 'mail-live', 'audit row');
assert.ok(post({ api: 'adminLog', key: 'k', who: '值班助理', act: 'auto-fix', note: '2026-11-27 寄給亞洲讀者：補寄' }).ok, 'health assistant can log auto-fix');
assert.strictEqual(post({ api: 'healthState', key: 'bad' }).error, 'unauthorized', 'healthState needs key');
assert.deepStrictEqual(post({ api: 'healthState', key: 'k' }).state, {}, 'healthState empty at first');
console.log('all admin v2 tests passed');

// ===== 英文版訂閱（lang 欄）=====
const last = () => sent[sent.length - 1];
let x = post({ api: 'subscribe', email: 'Ann@Example.com', keys: ['markets', 'ai'], lang: 'en' });
assert.ok(x.ok && /inbox/.test(x.msg), 'en subscribe reply in English');
assert.ok(/confirm/i.test(last()[1]) && /\/en\/\?confirm=/.test(last()[2]), 'en confirm mail links to /en/');
let row = api.rows().find(r => r.email === 'ann@example.com');
assert.strictEqual(row.lang, 'en', 'lang stored');
const ctok = last()[2].match(/confirm=([0-9a-f]+)/)[1];
let pg2 = post({ api: 'page', confirm: ctok });
assert.ok(pg2.mode === 'confirmed' && pg2.lang === 'en', 'confirmed en');
assert.deepStrictEqual(last(), ['ann@example.com', 'welcome', 'en'], 'english welcome');
assert.strictEqual(api.apiSubscribers().subscribers.find(r => r.email === 'ann@example.com').lang, 'en', 'mailer sees lang');
// 已訂閱英文版的人到中文網站又訂閱一次：寄中文的連結，按儲存才改中文
post({ api: 'subscribe', email: 'ann@example.com', keys: ['markets', 'ai'] });
assert.ok(/訂閱設定/.test(last()[1]) && /\?t=[0-9a-f]+&(amp;)?l=zh/.test(last()[2]) && !/\/en\//.test(last()[2]), 'zh link with l=zh');
assert.strictEqual(api.rows().find(r => r.email === 'ann@example.com').lang, 'en', 'not switched before save');
let sv = post({ api: 'savePrefs', token: pg2.token, keys: ['markets'], lang: 'zh' });
assert.ok(sv.ok && sv.lang === 'zh' && /中文版/.test(sv.msg), 'switched to zh');
assert.strictEqual(api.rows().find(r => r.email === 'ann@example.com').lang, '', 'zh stored as blank');
// 中文網站平常儲存不帶 lang：語言不變
post({ api: 'savePrefs', token: pg2.token, keys: ['markets'], lang: 'en' });
post({ api: 'savePrefs', token: pg2.token, keys: ['markets', 'tw'] });
assert.strictEqual(api.rows().find(r => r.email === 'ann@example.com').lang, 'en', 'save without lang keeps it');
// 忘記連結：英文網站來的回英文，信照他訂的語言
const ml = post({ api: 'manageLink', email: 'ann@example.com', lang: 'en' });
assert.ok(/sign-in link/.test(ml.msg) && /\/en\/\?t=/.test(last()[2]), 'en manage link');
assert.ok(/You are unsubscribed/.test(post({ api: 'unsubscribe', token: pg2.token }).msg), 'en unsubscribe reply');
assert.ok(/^Saved/.test(post({ api: 'savePrefs', token: pg2.token, keys: ['markets'] }).msg), 'en save reply');
assert.strictEqual(api.rows().find(r => r.email === 'ann@example.com').status, 'active', 'save reactivates');
// 只用 LINE 的讀者也可以選英文（LINE 卡片、回覆、選單跟著換）
const lt = api.rows().find(r => String(r.email).indexOf('line:') === 0);
post({ api: 'savePrefs', token: lt.token, keys: ['markets'], lang: 'en' });
assert.strictEqual(post({ api: 'page', t: lt.token }).lang, 'en', 'line-only can be en');
// 英文網站用 LINE 訂閱：號碼帶 lang=en → 新的 LINE 訂閱是英文，回覆英文
const W = 'U' + 'e'.repeat(32);
const ls = post({ api: 'loginStart', mode: 'subscribe', lang: 'en' });
const lg = post({ api: 'lineLogin', key: 'k', code: ls.code, userId: W });
assert.ok(lg.ok && lg.joined && lg.lang === 'en' && /subscribed/.test(lg.msg), 'en line subscribe');
assert.strictEqual(api.apiSubscribers().subscribers.find(x => x.line === W).lang, 'en', 'en line row');
assert.ok(post({ api: 'loginPoll', session: ls.session }).token, 'poll gets token');
// 在 LINE 傳「中文」：換回中文
const sl = post({ api: 'lineSetLang', key: 'k', userId: W, lang: 'zh' });
assert.ok(sl.ok && /中文/.test(sl.msg), 'set zh');
assert.strictEqual(post({ api: 'lineManage', key: 'k', userId: W }).lang, 'zh', 'manage reports zh');
// 加好友（不知道語言）＝ 中文；從英文網站再拿號碼訂閱 → 換英文
const X = 'U' + 'f'.repeat(32);
assert.strictEqual(post({ api: 'lineFollow', key: 'k', userId: X }).lang, 'zh', 'follow default zh');
const ls2 = post({ api: 'loginStart', mode: 'subscribe', lang: 'en' });
assert.strictEqual(post({ api: 'lineLogin', key: 'k', code: ls2.code, userId: X }).lang, 'en', 'english site switches line-only to en');
assert.strictEqual(post({ api: 'lineSetLang', key: 'bad', userId: X, lang: 'zh' }).error, 'unauthorized', 'setLang needs key');
console.log('all english edition tests passed');

// ===== 分時段寄送（tz、wave）=====
post({ api: 'subscribe', email: 'ny@example.com', keys: ['markets'], tz: 'America/New_York' });
let ny = api.rows().find(r => r.email === 'ny@example.com');
assert.strictEqual(ny.wave, 'americas', 'NY -> americas'); assert.strictEqual(ny.tz, 'America/New_York');
post({ api: 'subscribe', email: 'ldn@example.com', keys: ['markets'], tz: 'Europe/London' });
assert.strictEqual(api.rows().find(r => r.email === 'ldn@example.com').wave, 'europe', 'London -> europe');
post({ api: 'subscribe', email: 'tpe@example.com', keys: ['markets'], tz: 'Asia/Taipei' });
assert.strictEqual(api.rows().find(r => r.email === 'tpe@example.com').wave, '', 'Taipei -> asia (blank)');
post({ api: 'subscribe', email: 'bad@example.com', keys: ['markets'], tz: '<script>' });
assert.strictEqual(api.rows().find(r => r.email === 'bad@example.com').tz, '', 'bad tz rejected');
const nyTok = api.rows().find(r => r.email === 'ny@example.com').token;
assert.strictEqual(post({ api: 'page', t: nyTok }).wave, 'americas', 'page reports wave');
post({ api: 'savePrefs', token: nyTok, keys: ['markets'], wave: 'europe' });
assert.strictEqual(post({ api: 'page', t: nyTok }).wave, 'europe', 'wave changed in settings');
post({ api: 'savePrefs', token: nyTok, keys: ['markets'], wave: 'mars' });
assert.strictEqual(post({ api: 'page', t: nyTok }).wave, 'europe', 'invalid wave ignored');
const ls3 = post({ api: 'loginStart', mode: 'subscribe', tz: 'America/Los_Angeles' });
const LA = 'U' + '9'.repeat(32);
post({ api: 'lineLogin', key: 'k', code: ls3.code, userId: LA });
assert.strictEqual(api.apiSubscribers().subscribers.find(x => x.line === LA).wave, 'americas', 'LINE subscriber from LA -> americas');
assert.strictEqual(post({ api: 'ensureTriggers', key: 'bad' }).error, 'unauthorized', 'triggers need key');
assert.ok(post({ api: 'ensureTriggers', key: 'k' }).created, 'trigger created');
assert.strictEqual(post({ api: 'ensureTriggers', key: 'k' }).created, false, 'trigger only once');
assert.ok(__triggers.some(t => t.getHandlerFunction() === 'commentTick'), '留言回覆每 15 分鐘的觸發器');
assert.ok(post({ api: 'adminLog', key: 'k', who: 'Telegram', act: 'fb-reply', note: 'x' }).ok, 'adminLog 認得 fb-reply');
assert.ok(post({ api: 'adminLog', key: 'k', who: 'AI 助理', act: 'chat-action', note: 'x' }).ok, 'adminLog 認得 chat-action');
const ws = post({ api: 'waveStatus', key: 'k' });
assert.ok(ws.trigger && ws.readers.americas >= 1, 'wave status');
console.log('all wave tests passed');

// 英文短影音的定時觸發（waveTick）：紐約當地 8–11 點觸發一次，之前不觸發，觸發過就不再觸發
{
  const fmt = g.Utilities.formatDate, fetch0 = g.UrlFetchApp.fetch, calls = [];
  let nyHour = 6, nyDay = null;  // nyDay：紐約的日期（null＝和台北同一天）
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(tz === 'America/New_York' ? nyHour : tz === 'Asia/Taipei' ? 2 : 3)
    : (f === 'yyyy-MM-dd' && tz === 'America/New_York') ? (nyDay || fmt(d, 'Asia/Taipei', f)) : fmt(d, tz, f);
  g.UrlFetchApp.fetch = (u, o) => { calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' }; };
  const shortCalls = () => calls.filter(c => c[1].wave === 'short-en');
  api.waveTick();
  assert.strictEqual(shortCalls().length, 0, 'no English short before 8 AM New York');
  // 冬令時間紐約上午 11 點＝台北隔天 00 點：紐約還是「昨天」，不觸發，也不能用掉台北今天的名額（2026-11-24、25 就是這樣漏發）
  nyHour = 11; nyDay = '2000-01-01'; api.waveTick();
  assert.strictEqual(shortCalls().length, 0, 'no English short when New York is still on the previous day');
  nyDay = null;
  // 2026-12-04 起英文短影音停掉（SHORT_EN_ON = false）：紐約 8 點也不觸發
  nyHour = 8; api.waveTick(); api.waveTick();
  assert.strictEqual(shortCalls().length, 0, 'English short is stopped: no trigger at 8 AM New York');
  g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
  console.log('all English short trigger tests passed');
}

// 中文短版與傍晚那支（2026-12-02 起；12-03 起一天 2+6，分一大早（3 點起）和下午 3 點起兩段發）：CLIP_PLAN 每一支有自己的時段，
// 網址上有那一段（日期[-b]-clips.json）才觸發，一小時只發一支，過了時段放棄；3、4 點發的是昨天傍晚那支（date＝昨天）。
// 傍晚那支 17–20 點，網站有 /v/日期/b/（稿子推上來了）才觸發，觸發過就不再觸發
{
  const fmt = g.Utilities.formatDate, fetch0 = g.UrlFetchApp.fetch, calls = [];
  let tpHour = 5, page = 404, listN = 4;
  const ready = {};  // 網址上有的 clips.json：'today' 'today-b' 'yday-b'
  const td = fmt(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'), yd = fmt(new Date(Date.now() - 864e5), 'Asia/Taipei', 'yyyy-MM-dd');
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(tz === 'Asia/Taipei' ? tpHour : 3) : fmt(d, tz, f);
  g.UrlFetchApp.fetch = (u, o) => {
    if (!o.payload) {
      calls.push([u, { get: true }]);
      if (/\/v\/\d{4}-\d{2}-\d{2}\/b\/$/.test(u)) return { getResponseCode: () => page, getContentText: () => '' };
      const m = String(u).match(/\/(\d{4}-\d{2}-\d{2})(-b)?-clips\.json$/), k = m && ((m[1] === td ? 'today' : 'yday') + (m[2] || ''));
      const ok = m && ready[k];
      return { getResponseCode: () => ok ? 200 : 404, getContentText: () => ok ? JSON.stringify({ clips: [1, 2, 3, 4].slice(0, listN).map(n => ({ n })) }) : '' };
    }
    calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' };
  };
  const cl = () => calls.filter(c => c[1].wave === 'clip').map(c => c[1].n + (c[1].date === yd ? 'y' : ''));
  const sb = () => calls.filter(c => c[1].wave === 'short-b').length;
  const tick = h => { tpHour = h; api.waveTick(); };
  const P = g.PropertiesService.getScriptProperties();
  if (td >= '2026-12-14') {
    // 2026-12-14 起不發精華（使用者 2026-12-13）：整天都不觸發精華、不補發；傍晚那支 18 點起照發
    ready.today = ready['today-b'] = ready.yday = ready['yday-b'] = true; page = 200;
    for (let h = 0; h < 24; h++) tick(h);
    assert.deepStrictEqual(cl(), [], 'no clips from 2026-12-14');
    assert.strictEqual(sb(), 1, 'evening video still triggered once');
    g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
    console.log('all clip trigger tests passed (clips off)');
  } else {
  // 使用者 2026-12-03：一大早從台北 3 點開始、晚上從下午 3 點開始
  // 2026-12-06 起每支 4 段、一天 8 支（使用者 2026-12-05「主影片照舊、精華加量」）：1–4 早上那支、5–8 傍晚那支
  tick(2);
  assert.deepStrictEqual(cl(), [], 'nothing before 3 AM Taipei');
  ready['yday-b'] = true; tick(3); tick(3);
  assert.deepStrictEqual(cl(), ['6y'], '3 AM: yesterday evening video clip 6 (dated yesterday), once');
  tick(4); tick(5);
  assert.deepStrictEqual(cl(), ['6y', '7y', '8y'], '4 and 5 AM: clips 7 and 8 of yesterday evening video');
  // 2026-12-07 起精華 1 是昨天早上那支的第 1 段，6 點發（不再接在今天的完整版後面）
  tick(6);
  assert.deepStrictEqual(cl(), ['6y', '7y', '8y'], "yesterday morning video's list not up: wait");
  ready.yday = true; tick(7);
  assert.deepStrictEqual(cl(), ['6y', '7y', '8y', '1y'], '6–7 AM: clip 1 of yesterday morning video');
  ready.today = true; tick(9); tick(10); tick(12);
  assert.deepStrictEqual(cl(), ['6y', '7y', '8y', '1y'], 'nothing in the morning after the full video');
  tick(15);
  assert.deepStrictEqual(cl().slice(4), ['2'], '3 PM: clip 2');
  tick(16);
  assert.deepStrictEqual(cl().slice(4), ['2', '3'], '4 PM: clip 3');
  page = 200; ready['today-b'] = true; tick(15); tick(16);
  assert.strictEqual(sb(), 0, 'evening video not before 6 PM even if its page is up');
  page = 404; ready['today-b'] = false; tick(17);
  assert.strictEqual(sb(), 0, 'evening video not at 5 PM (6 PM from 2026-12-14)');
  assert.deepStrictEqual(cl().slice(4), ['2', '3', '4'], '5 PM: clip 4 (morning video)');
  tick(18);
  assert.strictEqual(sb(), 0, 'evening video waits until its landing page exists');
  assert.ok(calls.some(c => c[1].get && /\/v\/\d{4}-\d{2}-\d{2}\/b\/$/.test(c[0])), 'checks /v/date/b/');
  page = 200; ready['today-b'] = true; tick(18);
  assert.strictEqual(sb(), 1, 'evening video triggered once the script is up');
  assert.deepStrictEqual(cl().length, 7, 'clip 5 waits 45 minutes after the evening video');
  P.setProperty('wave_shortb_' + td, new Date(Date.now() - 3600e3).toISOString()); tick(19); tick(19);
  assert.strictEqual(sb(), 1, 'evening video only once');
  assert.deepStrictEqual(cl().slice(4), ['2', '3', '4', '5'], 'clip 5 an hour after the evening video, once');
  tick(21); tick(22);
  assert.deepStrictEqual(cl().length, 8, 'nothing more in the evening');
  assert.ok(calls.some(c => c[1].get && new RegExp(td + '-b-clips\.json$').test(c[0])), 'clip 5 checks the evening video list (-b-clips.json)');
  const ws = post({ api: 'waveStatus', key: 'k' });
  assert.ok(ws.clips.length === 8 && ws.clips.every(Boolean) && ws.shortB, 'waveStatus shows all eight clip slots and the evening video');
  // 過了時段還沒做好：記成 missed，不再觸發
  P.deleteProperty('wave_clip6_' + td); ready['yday-b'] = false; tick(6); ready['yday-b'] = true; tick(7);
  assert.strictEqual(P.getProperty('wave_clip6_' + td), 'missed', 'past its window → missed');
  assert.strictEqual(cl().filter(x => x === '6y').length, 1, 'a missed clip is not posted later');
  // 12/5 傍晚那支只有 3 段：精華 8（第 4 段）網址上沒有 → 等到 7 點過了就 missed，不會拿別段頂替
  listN = 3; P.deleteProperty('wave_clip8_' + td); tick(5); tick(6); tick(8);
  assert.strictEqual(P.getProperty('wave_clip8_' + td), 'missed', 'a 3-segment evening video has no clip 8');
  assert.strictEqual(cl().filter(x => x === '8y').length, 1, 'no extra clip 8 from a 3-segment video');
  // 觸發了但 GitHub 沒真的跑（12/7 精華 6 startup_failure）：一小時後社群紀錄沒有這支 → 補觸發一次（帶 retry），之後不再補；有紀錄就不補
  const soc = named['社群紀錄'] = named['社群紀錄'] || fakeSheet([['time', 'date', 'platform', 'status', 'note', 'source']]);
  const ago = m => new Date(Date.now() - m * 60e3).toISOString(), rt = () => calls.filter(c => c[1].wave === 'clip' && c[1].retry).map(c => c[1].n + (c[1].date === yd ? 'y' : ''));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) P.setProperty('wave_clip' + n + '_' + td, 'missed');
  P.setProperty('wave_clip6_' + td, ago(30)); tick(22);
  assert.deepStrictEqual(rt(), [], 'not before an hour has passed');
  P.setProperty('wave_clip6_' + td, ago(70)); P.setProperty('wave_clip7_' + td, ago(65));
  soc.vals.push([new Date(Date.now() - 64 * 60e3), yd, 'facebook-clip', 'posted', '精華 7', 'short']);
  soc.vals.push([new Date(Date.now() - 69 * 60e3), yd, 'facebook-clip', 'posted', '精華 61', 'short']);  // 別支的紀錄不算
  tick(22); tick(22); tick(23);
  assert.deepStrictEqual(rt(), ['6y'], 'clip 6 with no log rows is re-triggered once, dated yesterday; clip 7 ran');
  assert.strictEqual(P.getProperty('wave_clipretry7_' + td), 'ok', 'a clip that wrote a log row is marked ok');
  P.setProperty('wave_clip2_' + td, ago(90));
  soc.vals.push([new Date(Date.now() - 80 * 60e3), td, 'youtube-clip', 'failed', '精華 2：影片網址一直讀不到', 'short']);
  tick(22);
  assert.deepStrictEqual(rt(), ['6y'], 'a failed log row still means the run started: no retry');
  g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
  console.log('all clip trigger tests passed');
  }
}

// 早上那支（2026-12-14 起，使用者 2026-12-13：時間照價值股雷達）：台北 10–15 點，網站有 /v/日期/ 才觸發 wave=short-a，只觸發一次
{
  const fmt = g.Utilities.formatDate, fetch0 = g.UrlFetchApp.fetch, calls = [];
  let tpHour = 8, pageA = 200;
  const td = fmt(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(tz === 'Asia/Taipei' ? tpHour : 3) : fmt(d, tz, f);
  g.UrlFetchApp.fetch = (u, o) => {
    if (!o.payload) { calls.push([u, { get: true }]); return { getResponseCode: () => /\/v\/\d{4}-\d{2}-\d{2}\/$/.test(u) ? pageA : 404, getContentText: () => '' }; }
    calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' };
  };
  const sa = () => calls.filter(c => c[1].wave === 'short-a').length;
  const tick = h => { tpHour = h; api.waveTick(); };
  g.PropertiesService.getScriptProperties().deleteProperty('wave_shorta_' + td);
  tick(8);
  assert.strictEqual(sa(), 0, 'morning backup trigger not before 9 AM Taipei');
  pageA = 404; tick(9);
  if (td >= '2026-12-14') {
    assert.strictEqual(sa(), 0, 'morning video waits for its landing page');
    assert.ok(calls.some(c => c[1].get && new RegExp('/v/' + td + '/$').test(c[0])), 'checks /v/date/');
    pageA = 200; tick(11); tick(12);
    assert.strictEqual(sa(), 1, 'morning backup trigger once at 9 AM or later');
    assert.ok(calls.some(c => c[1].wave === 'short-a' && c[1].date === td), 'short-a carries today');
  } else assert.strictEqual(sa(), 0, 'before 2026-12-14 the morning video is posted on push');
  g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
  console.log('all morning short trigger tests passed');
}

// 歐洲那一波 2026-11-25 起倫敦 8 點寄（英文歐洲版要等亞洲收盤才寫）：7 點不觸發、8 點觸發一次
{
  const fmt = g.Utilities.formatDate, fetch0 = g.UrlFetchApp.fetch, calls = [];
  const P = g.PropertiesService.getScriptProperties();
  Object.keys(P.getProperties()).filter(k => k.indexOf('wave_europe_') === 0).forEach(k => P.deleteProperty(k));
  let ldnHour = 7;
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(tz === 'Europe/London' ? ldnHour : tz === 'Asia/Taipei' ? 2 : 3) : fmt(d, tz, f);
  g.UrlFetchApp.fetch = (u, o) => { calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' }; };
  const eu = () => calls.filter(c => c[1].wave === 'europe');
  api.waveTick();
  assert.strictEqual(eu().length, 0, 'no Europe wave at 7 AM London');
  ldnHour = 8; api.waveTick(); api.waveTick();
  assert.strictEqual(eu().length, 1, 'Europe wave triggered once at 8 AM London');
  g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
  console.log('all Europe 8 AM wave tests passed');
}

// ===== Brevo 金鑰：只能經 setSecret（帶 SEND_API_KEY）寫入白名單的名字 =====
assert.strictEqual(post({ api: 'setSecret', key: 'bad', name: 'BREVO_API_KEY', value: 'x'.repeat(30) }).error, 'unauthorized', 'setSecret needs key');
assert.strictEqual(post({ api: 'setSecret', key: 'k', name: 'SEND_API_KEY', value: 'x'.repeat(30) }).ok, false, 'only whitelisted names');
assert.ok(post({ api: 'setSecret', key: 'k', name: 'BREVO_API_KEY', value: 'xkeysib-' + 'a'.repeat(40) }).ok, 'brevo key stored');
assert.strictEqual(props.BREVO_API_KEY, 'xkeysib-' + 'a'.repeat(40));
console.log('all secret tests passed');

// ===== 用 Google 帳號訂閱／登入 =====
const CID = '1234567890-abcdefghij.apps.googleusercontent.com';
const gtok = (name, o) => { const c = 'aaa.' + name + '.ccc'; __google[c] = Object.assign({ aud: CID, iss: 'https://accounts.google.com', email_verified: 'true', exp: String(Math.floor(Date.now() / 1000) + 600) }, o); return c; };
// 沒設用戶端 ID：一律拒絕
assert.strictEqual(post({ api: 'googleAuth', credential: gtok('early', { email: 'early@example.com' }), mode: 'subscribe' }).ok, false, 'no client id -> refused');
assert.strictEqual(post({ api: 'setSecret', key: 'k', name: 'GOOGLE_CLIENT_ID', value: 'not-a-client-id' }).ok, false, 'client id format checked');
assert.ok(post({ api: 'setSecret', key: 'k', name: 'GOOGLE_CLIENT_ID', value: CID }).ok, 'client id stored');
// 壞的憑證
for (const [why, c] of [['garbage', 'xxx'], ['unknown token', 'a.b.c'],
  ['other app', gtok('aud', { email: 'a@example.com', aud: 'someone-else.apps.googleusercontent.com' })],
  ['unverified email', gtok('unv', { email: 'a@example.com', email_verified: 'false' })],
  ['expired', gtok('exp', { email: 'a@example.com', exp: '1000' })],
  ['wrong issuer', gtok('iss', { email: 'a@example.com', iss: 'https://evil.example' })]]) {
  const bad = post({ api: 'googleAuth', credential: c, mode: 'subscribe' });
  assert.ok(bad.ok === false && bad.msg && !bad.token, 'googleAuth refuses ' + why);
}
assert.ok(!api.rows().some(r => r.email === 'a@example.com'), 'refused sign-ins create no row');
// 新讀者：直接生效、不寄確認信、寄歡迎信
const before = sent.length;
const g1 = post({ api: 'googleAuth', credential: gtok('new', { email: 'Gina@Example.com' }), mode: 'subscribe', keys: ['markets', 'tw'], lang: 'en', tz: 'America/New_York' });
assert.ok(g1.ok && g1.joined && /^[0-9a-f]{32}$/.test(g1.token), 'google subscribe returns token');
const gr = api.rows().find(r => r.email === 'gina@example.com');
assert.ok(gr.status === 'active' && gr.token === g1.token && gr.lang === 'en' && gr.wave === 'americas', 'google row active, lang and wave stored');
assert.deepStrictEqual(gr.keys, ['markets', 'tw'], 'google picks stored');
assert.strictEqual(sent.length, before + 1, 'exactly one mail');
assert.deepStrictEqual(last(), ['gina@example.com', 'welcome', 'en'], 'welcome, no confirmation mail');
assert.strictEqual(post({ api: 'page', t: g1.token }).mode, 'manage', 'token opens the settings page');
// 已訂閱的人再按一次＝登入，不重寄、不改勾選
const g2 = post({ api: 'googleAuth', credential: gtok('again', { email: 'gina@example.com' }), mode: 'subscribe', keys: ['ai'] });
assert.ok(g2.ok && g2.already && g2.token === g1.token && sent.length === before + 1, 'already subscribed -> signed in');
assert.deepStrictEqual(api.rows().find(r => r.email === 'gina@example.com').keys, ['markets', 'tw'], 'picks untouched');
// 登入模式：有訂閱給 token，沒訂閱不會建立
assert.strictEqual(post({ api: 'googleAuth', credential: gtok('login', { email: 'gina@example.com' }), mode: 'login' }).token, g1.token, 'google login');
const g3 = post({ api: 'googleAuth', credential: gtok('nobody', { email: 'nobody@example.com' }), mode: 'login' });
assert.ok(g3.ok === false && g3.none && !api.rows().some(r => r.email === 'nobody@example.com'), 'login never subscribes');
// 還在等確認信的人改用 Google：直接生效，舊的確認連結失效
post({ api: 'subscribe', email: 'pat@example.com', keys: ['markets'] });
const oldTok = api.rows().find(r => r.email === 'pat@example.com').token;
const g4 = post({ api: 'googleAuth', credential: gtok('pend', { email: 'pat@example.com' }), mode: 'subscribe', keys: ['ai'] });
assert.ok(g4.ok && g4.joined && g4.token !== oldTok, 'pending -> active with a new token');
assert.strictEqual(post({ api: 'page', confirm: oldTok }).mode, 'invalid', 'old confirmation link is dead');
assert.strictEqual(api.rows().find(r => r.email === 'pat@example.com').status, 'active', 'pending row activated');
// 取消過的人回來：沿用原本勾的
post({ api: 'unsubscribe', token: g1.token });
const g5 = post({ api: 'googleAuth', credential: gtok('back', { email: 'gina@example.com' }), mode: 'subscribe', keys: ['ai'] });
const back = api.rows().find(r => r.email === 'gina@example.com');
assert.ok(g5.ok && g5.joined && back.status === 'active', 'unsubscribed reader comes back');
assert.deepStrictEqual(back.keys, ['markets', 'tw'], 'old picks kept');
console.log('all google sign-in tests passed');

// ===== 訂閱來源 =====
const srcOf = e => api.rows().find(r => r.email === e).source;
post({ api: 'subscribe', email: 'src1@example.com', keys: ['markets'], src: 'threads:issue' });
assert.strictEqual(srcOf('src1@example.com'), 'threads:issue', 'email subscribe stores source');
post({ api: 'subscribe', email: 'src2@example.com', keys: ['markets'], src: 'Bad Source!<script>' });
assert.strictEqual(srcOf('src2@example.com'), '', 'malformed source dropped');
post({ api: 'subscribe', email: 'src3@example.com', keys: ['markets'] });
assert.strictEqual(srcOf('src3@example.com'), '', 'no source is fine');
// 第一次的來源不會被後來的蓋掉；原本空白的可以補上
__cache.clear();
post({ api: 'subscribe', email: 'src1@example.com', keys: ['ai'], src: 'google:learn', lang: 'en' }); // 換語言才會重寄確認信（同語言 10 分鐘內不重寄）
assert.strictEqual(srcOf('src1@example.com'), 'threads:issue', 'first source is kept');
post({ api: 'subscribe', email: 'src3@example.com', keys: ['ai'], src: 'facebook:home', lang: 'en' });
assert.strictEqual(srcOf('src3@example.com'), 'facebook:home', 'empty source filled on resubscribe');
// Google 帳號
post({ api: 'googleAuth', credential: gtok('src', { email: 'src4@example.com' }), mode: 'subscribe', src: 'google:learn' });
assert.strictEqual(srcOf('src4@example.com'), 'google:learn', 'google subscribe stores source');
// LINE：網站訂閱框來的帶來源；直接加好友的記 line
const S1 = 'U' + '1'.repeat(32), S2 = 'U' + '2'.repeat(32);
const ss1 = post({ api: 'loginStart', mode: 'subscribe', src: 'telegram:home' });
post({ api: 'lineLogin', key: 'k', code: ss1.code, userId: S1 });
assert.strictEqual(srcOf('line:' + S1), 'telegram:home', 'line subscribe from the site stores source');
post({ api: 'lineFollow', key: 'k', userId: S2 });
assert.strictEqual(srcOf('line:' + S2), 'line', 'direct LINE follow -> line');
// 後台統計
const ov = post({ api: 'adminOverview', key: 'k' });
const pick = k => ov.sources.find(x => x.source === k);
assert.ok(Array.isArray(ov.sources) && pick('line').total >= 1 && pick('google:learn').active === 1, 'overview lists sources');
assert.ok(!pick('threads:issue'), 'pending rows are not counted');
assert.ok(pick('').total >= 1, 'older rows show as blank source');
assert.ok(ov.waves && ['asia', 'europe', 'americas'].every(w => ov.waves[w].active >= 0 && ov.waves[w].sent <= ov.waves[w].active), 'overview has per-wave counts');
assert.strictEqual(['asia', 'europe', 'americas'].reduce((n, w) => n + ov.waves[w].active + ov.waves[w].late, 0), ov.active, 'waves (+ late joiners) add up to active');
// 今天這個時段寄出以後才訂閱的人不算「沒收到」（歡迎信已附最新一期）
{
  const T = ov.today, am = () => post({ api: 'adminOverview', key: 'k' }).waves.americas, base = am();
  assert.ok(base.active >= 1 && base.late === 0, 'americas not sent yet: everyone counts');
  props['wave_americas_' + T] = 'none';
  const n1 = am();
  assert.ok(n1.active === 0 && n1.late === base.active && n1.unsent.length === 0, 'wave found no readers -> today joiners are late, not unsent');
  props['wave_americas_' + T] = new Date(Date.now() - 3600e3).toISOString();
  assert.strictEqual(am().late, base.active, 'joined after the wave was sent -> late');
  props['wave_americas_' + T] = new Date(Date.now() + 3600e3).toISOString();
  assert.strictEqual(am().active, base.active, 'joined before the wave was sent -> still expected today');
  delete props['wave_americas_' + T];
}
assert.ok('dispatched' in ov.waves.europe && !('dispatched' in ov.waves.asia), 'only europe/americas carry dispatch time');
assert.ok(['asia', 'europe', 'americas'].every(w => Array.isArray(ov.waves[w].unsent) && ov.waves[w].unsent.length === Math.min(30, ov.waves[w].active - ov.waves[w].sent)), 'unsent lists the readers still waiting');
assert.ok(ov.waves.asia.unsent.every(u => /^[0-9a-f]{16}$/.test(u.id) && u.name), 'unsent readers carry id and name');
const s4 = post({ api: 'adminList', key: 'k' }).subscribers.find(x => x.email === 'src4@example.com');
assert.strictEqual(s4.source, 'google:learn', 'list shows source');
assert.strictEqual(post({ api: 'adminDetail', key: 'k', id: s4.id }).sub.source, 'google:learn', 'detail shows source');
console.log('all source tests passed');

// 寄送明細：寄信回報每個人的結果 → 後台「每天收到的內容」；刪除讀者時一起刪
const sr = post({ api: 'sent', key: 'k', date: '2026-11-21', emails: ['src4@example.com'], items: [
  { email: 'src4@example.com', via: 'brevo', line: true }, { email: 'nobody@example.com', via: 'brevo' }, { email: 'src3@example.com', status: 'failed', note: 'boom' }] });
assert.strictEqual(sr.ok, true); assert.strictEqual(sr.updated, 1, 'only the sent email gets last_sent'); assert.strictEqual(sr.logged, 2, 'unknown emails are not logged');
post({ api: 'sent', key: 'k', date: '2026-11-21', emails: [], items: [{ email: 'src4@example.com', status: 'failed', note: 'retry failed' }] });
const dv = post({ api: 'adminDetail', key: 'k', id: s4.id }).deliveries;
assert.deepStrictEqual(dv.map(x => [x.date, x.status, x.via, x.channel]), [['2026-11-21', 'sent', 'brevo', 'email+line']], 'a later failure does not hide a success');
const s3 = post({ api: 'adminList', key: 'k' }).subscribers.find(x => x.email === 'src3@example.com');
assert.strictEqual(post({ api: 'adminDetail', key: 'k', id: s3.id }).deliveries[0].status, 'failed', 'failures are shown');
assert.ok(!JSON.stringify(named['寄送明細'].vals).includes('@example.com'), 'delivery log stores the reader code, not the email');
assert.strictEqual(post({ api: 'adminAction', key: 'k', id: s3.id, act: 'delete', who: 'admin' }).deleted, true, 'delete succeeds');
assert.ok(!named['寄送明細'].vals.some(v => v[2] === s3.id), 'delete wipes the delivery log');
assert.ok(named['寄送明細'].vals.some(v => v[2] === s4.id), 'other readers stay');
console.log('all delivery log tests passed');

// 社群紀錄：每天的圖文和短影音（2026-11-23 以前短影音的 platform 被擋下，紀錄寫不進去）
// 短影音的 platform 名稱直接讀 tool/short_post.js（中英文），Apps Script 少收一個就會失敗（11/23 以前就是這樣漏掉的）
const { PLATFORMS: SHORT_PF } = require('./short_post');
for (const pf of ['threads'].concat(Object.values(SHORT_PF.zh), Object.values(SHORT_PF.en)))
  assert.strictEqual(post({ api: 'socialLog', key: 'k', date: '2026-11-23', platform: pf, status: 'posted', source: 'short' }).ok, true, 'socialLog accepts ' + pf);
assert.strictEqual(post({ api: 'socialLog', key: 'k', date: '2026-11-23', platform: 'tiktok', status: 'posted' }).ok, false, 'unknown platform is rejected');
assert.strictEqual(post({ api: 'socialLog', key: 'bad', date: '2026-11-23', platform: 'threads', status: 'posted' }).ok, false, 'socialLog needs key');
const sd = post({ api: 'adminOverview', key: 'k' }).social.days.find(d => d.date.replace(/^'/, '') === '2026-11-23'); // 真的試算表讀回來會去掉日期前面的 '，假的不會
assert.ok(sd && sd.p['threads-video'] && sd.p['telegram-zh-video'].ok, 'overview shows short video posts');
assert.ok(sd.p['instagram-reels-en'] && sd.p['telegram-en-video'].ok, 'overview shows English short video posts');
console.log('all social log tests passed');

// 曝光紀錄：同一個 key 再寫一次是更新，不會多一列；不認得的平台、種類不寫
const tg = d => ({ kind: 'post', platform: 'telegram-zh', item: '24', date: '2026-11-23', title: 'x', url: 'https://t.me/a/24', type: 'video', value: d });
let rl = post({ api: 'reachLog', key: 'k', rows: [tg(1), { kind: 'audience', platform: 'line', item: '2026-11-23', date: '2026-11-23', value: 5, extra: { blocks: 1 } },
  { kind: 'status', platform: 'line', item: '2026-11-23', date: '2026-11-23', value: 1 }, { kind: 'post', platform: 'tiktok', item: '1', date: '2026-11-23', value: 9 }] });
assert.deepStrictEqual([rl.ok, rl.added, rl.updated], [true, 3, 0], 'reachLog adds 3 rows, skips unknown platform');
rl = post({ api: 'reachLog', key: 'k', rows: [tg(7), { kind: 'post', platform: 'telegram-en', item: '9', date: '2026-11-24', value: 2 }] });
assert.deepStrictEqual([rl.added, rl.updated], [1, 1], 'same key updates in place');
assert.strictEqual(named['曝光紀錄'].vals.length, 5, 'header + 4 rows');
assert.strictEqual(post({ api: 'reachLog', key: 'bad', rows: [] }).ok, false, 'reachLog needs key');
assert.strictEqual(post({ api: 'reachLog', key: 'k', rows: 'x' }).ok, false, 'rows must be an array');
const ar = post({ api: 'adminReach', key: 'k' });
assert.ok(ar.ok && ar.posts.length === 2 && ar.posts[0].date === '2026-11-24', 'adminReach lists posts newest first');
assert.strictEqual(ar.posts.find(x => x.platform === 'telegram-zh').views, 7, 'adminReach shows the updated view count');
assert.ok(ar.audience[0].value === 5 && ar.audience[0].extra.blocks === 1 && ar.status.line.ok, 'adminReach audience + status');
assert.strictEqual(post({ api: 'adminReach' }).error, 'unauthorized', 'adminReach needs key');
// 網站：熱門頁面只留最近一次算的那批
post({ api: 'reachLog', key: 'k', rows: [{ kind: 'visits', platform: 'site', item: '2026-11-23', date: '2026-11-23', value: 40, extra: { views: 60 } },
  { kind: 'page', platform: 'site', item: 'old', date: '2026-11-22', title: '/old/', value: 99 }, { kind: 'page', platform: 'site', item: 'home', date: '2026-11-23', title: '/', value: 30 },
  { kind: 'page', platform: 'site', item: 'en', date: '2026-11-23', title: '/en/', value: 50 }, { kind: 'ref', platform: 'site', item: 'direct', date: '2026-11-23', title: '', value: 7 }] });
const ar2 = post({ api: 'adminReach', key: 'k' });
assert.deepStrictEqual(ar2.pages.map(x => x.title), ['/en/', '/'], 'pages: latest batch only, most viewed first');
assert.ok(ar2.visits[0].value === 40 && ar2.visits[0].extra.views === 60 && ar2.refs.length === 1, 'site visits + refs');
// Facebook 觸及、互動、觀眾輪廓（2026-12-03）：貼文的 fb 欄位、最新一列 fbaud；extra 長一點也存得下（留存曲線）
const ret = [...Array(80)].map((_, i) => 100 - i);
post({ api: 'reachLog', key: 'k', rows: [{ kind: 'post', platform: 'facebook', item: 'P_1', date: '2026-12-02', title: '精華', type: 'video', value: 29905,
    extra: { metric: 'post_media_view', avg_s: 12.3, len_s: 13.7, pct: 90, reach: 18646, link: 3, likes: 125, cm: 2, sh: 4, replays: 11295, follows: 51, ret, male: 90, o55: 70, abroad: 9, t: '00:30', thumb: 'https://scontent.example/p1.jpg', clip: 1 } },
  { kind: 'post', platform: 'instagram', item: 'I_1', date: '2026-12-02', title: '精華', type: 'video', value: 172, extra: { reach: 100, thumb: 'javascript:alert(1)', slot: 'b' } },
  { kind: 'fbaud', platform: 'facebook', item: '2026-12-02', date: '2026-12-02', value: 3, extra: { n: 3, g: { M: 88, F: 11, U: 1 } } },
  { kind: 'fbaud', platform: 'facebook', item: '2026-12-03', date: '2026-12-03', value: 4, extra: { n: 4, g: { M: 89, F: 10, U: 1 }, region: [['新北', 16.3]] } }] });
const ar3 = post({ api: 'adminReach', key: 'k' }), fbp = ar3.posts.find(x => x.item === 'P_1');
assert.ok(fbp.watch.pct === 90 && fbp.fb.follows === 51 && fbp.fb.reach === 18646 && fbp.fb.ret.length === 80, 'FB post keeps watch + reach/follows/retention');
assert.ok(ar3.fbaud && ar3.fbaud.date === '2026-12-03' && ar3.fbaud.n === 4 && ar3.fbaud.region[0][0] === '新北', 'latest fbaud only');
assert.strictEqual(ar3.posts.find(x => x.platform === 'telegram-zh').fb, null, 'other platforms have no fb block');
// 後台〈影片〉（2026-12-04）：發出時間、縮圖（只收 https）、精華第幾支、傍晚那支
assert.deepStrictEqual([fbp.t, fbp.thumb, fbp.clip, fbp.slot], ['00:30', 'https://scontent.example/p1.jpg', 1, ''], 'FB post time/thumb/clip');
const igp = ar3.posts.find(x => x.item === 'I_1');
assert.deepStrictEqual([igp.t, igp.thumb, igp.clip, igp.slot], ['', '', 0, 'b'], 'non-https thumb dropped; slot b');
console.log('all reach log tests passed');

// 確認信提醒（2026-12-05）：滿 24 小時、7 天內、當地 8–21 點、每個確認連結只寄一次；重新訂閱換 token 可以再提醒；後台看得到 reminded
{
  const fmt = g.Utilities.formatDate; let hour = 10;
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(hour) : new Date(d).toISOString().slice(0, 10);
  const now = new Date('2026-12-05T02:00:00Z'), H = 3600e3;
  const row = (email, token, status, updatedAgoH, tz, lang) => data.push([email, 'markets', token, status, new Date(now - 30 * 24 * H), new Date(now - updatedAgoH * H), '', '', '', '', '', '', lang || '', tz || '', '', '']);
  row('rm1@example.com', 'rmtoken1', 'pending', 25, 'Asia/Taipei');
  row('rm2@example.com', 'rmtoken2', 'pending', 2);
  row('rm3@example.com', 'rmtoken3', 'pending', 8 * 24);
  row('rm4@example.com', 'rmtoken4', 'active', 48);
  row('rm5@example.com', 'rmtoken5', 'pending', 30, 'Europe/London', 'en');
  delete props.confirm_reminded;
  hour = 23; sent.length = 0;
  assert.strictEqual(api.remindPending(now), 0, 'no reminders at night');
  hour = 10;
  assert.strictEqual(api.remindPending(now), 2, 'reminds 25h zh + 30h en only');
  const zh = sent.find(x => x[0] === 'rm1@example.com'), en = sent.find(x => x[0] === 'rm5@example.com');
  assert.ok(zh && zh[1] === '還差一步：確認訂閱早上五分鐘' && zh[2].includes('?confirm=rmtoken1'), 'zh reminder subject + confirm link');
  assert.ok(en && /^One step left/.test(en[1]) && en[2].includes('/en/?confirm=rmtoken5'), 'en reminder uses English site');
  assert.ok(!sent.some(x => /rm[234]@/.test(x[0])), 'too new, too old, active: no reminder');
  assert.strictEqual(api.remindPending(now), 0, 'only once per token');
  const sr = post({ api: 'adminList', key: 'k' }).subscribers;
  assert.strictEqual(sr.find(x => x.email === 'rm1@example.com').reminded, '2026-12-05', 'admin shows reminded date');
  assert.strictEqual(sr.find(x => x.email === 'rm2@example.com').reminded, '', 'not reminded yet');
  // 重新訂閱＝新 token：24 小時後可以再提醒一次
  const i1 = data.findIndex(r => r[0] === 'rm1@example.com'); data[i1][2] = 'rmtoken1b'; data[i1][5] = new Date(now - 26 * H);
  sent.length = 0;
  assert.strictEqual(api.remindPending(now), 1, 'new token can be reminded again');
  // 30 天前的紀錄會清掉
  props.confirm_reminded = JSON.stringify({ aaaa: '2026-10-01', bbbb: '2026-12-01' });
  api.remindPending(now);
  const kept = JSON.parse(props.confirm_reminded); assert.ok(!kept.aaaa && kept.bbbb === '2026-12-01', 'old entries pruned');
  g.Utilities.formatDate = fmt;
  // 後台「恢復訂閱」不能讓待確認的人直接開始收（2026-12-05）
  const pid = post({ api: 'adminList', key: 'k' }).subscribers.find(x => x.email === 'rm2@example.com').id;
  const rs = post({ api: 'adminAction', key: 'k', id: pid, act: 'resume', who: 'test' });
  assert.ok(!rs.ok && /確認信/.test(rs.msg), 'resume refuses pending');
  assert.strictEqual(data.find(r => r[0] === 'rm2@example.com')[3], 'pending', 'still pending');
  const aid = post({ api: 'adminList', key: 'k' }).subscribers.find(x => x.email === 'rm4@example.com').id;
  assert.ok(post({ api: 'adminAction', key: 'k', id: aid, act: 'stop', who: 'test' }).ok, 'stop active');
  assert.ok(post({ api: 'adminAction', key: 'k', id: aid, act: 'resume', who: 'test' }).ok && data.find(r => r[0] === 'rm4@example.com')[3] === 'active', 'resume unsubscribed still works');
  console.log('all confirm reminder tests passed');
}
