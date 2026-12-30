// 本機測試 apps-script/Code.gs：用假的試算表、不寄信，跑 LINE 訂閱、綁定、取消等流程。node tool/test_code_gs.js
const fs = require('fs'), crypto = require('crypto'), assert = require('assert');
// 固定的假時間（2026-12-16 起）：不用真實日期，同一份程式今天過、明天也過（12/15 曾因為換日而失敗）。
// 測試裡的 new Date()、Date.now() 和 Code.gs 讀到的都是這個時間。Code.gs 依日期切換做法時（例如 CLIP_PLAN「某天起」），把這裡改到那天以後
// 要看別的日期：FAKE_NOW=2026-12-20T01:00:00Z node tool/test_code_gs.js
const FAKE_NOW = Date.parse(process.env.FAKE_NOW || '2026-12-17T01:00:00Z');  // 台北 09:00（12-17 起精華回到 12/03 的時段）
if (isNaN(FAKE_NOW)) throw new Error('FAKE_NOW 不是時間：' + process.env.FAKE_NOW);
globalThis.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [FAKE_NOW])); } static now() { return FAKE_NOW; } };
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
return { doPost, rows, apiSubscribers, waveTick, greetTick, bossTick, filmTick, startPending, mergeSame, mailbox };`;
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
// 首頁待辦收起來、放回（2026-12-25）
assert.strictEqual(post({ api: 'homeHide', key: 'bad', k: 'miss:abc', on: true }).error, 'unauthorized', 'homeHide needs key');
assert.strictEqual(post({ api: 'homeHide', key: 'k', k: '<b>', on: true }).ok, false, 'homeHide bad key');
assert.ok(post({ api: 'homeHide', key: 'k', k: 'miss:abc', on: true }).hide['miss:abc'], 'hidden');
post({ api: 'homeHide', key: 'k', k: '2026-12-25:short:fail', on: true });
assert.deepStrictEqual(Object.keys(post({ api: 'healthState', key: 'k' }).hide), ['miss:abc', '2026-12-25:short:fail'], 'healthState 帶收起來的');
assert.deepStrictEqual(Object.keys(post({ api: 'homeHide', key: 'k', k: 'miss:abc', on: false }).hide), ['2026-12-25:short:fail'], '放回');
for (let i = 0; i < 130; i++) post({ api: 'homeHide', key: 'k', k: 'miss:x' + i, on: true });
assert.strictEqual(Object.keys(post({ api: 'healthState', key: 'k' }).hide).length, 120, '最多 120 個');
assert.ok(post({ api: 'adminLog', key: 'k', who: 'a@b', act: 'home-fix', note: 'x' }).ok, 'adminLog 認得 home-fix');
console.log('all admin v2 tests passed');

// ===== 英文版訂閱（lang 欄）=====
const last = () => sent[sent.length - 1];
let x = post({ api: 'subscribe', email: 'Ann@Example.com', keys: ['markets', 'ai'], lang: 'en' });
assert.ok(x.ok && /inbox/.test(x.msg), 'en subscribe reply in English');
assert.ok(!x.token, 'token never goes back to the page');
assert.deepStrictEqual(last(), ['ann@example.com', 'welcome', 'en'], 'subscribed at once: english welcome, no confirmation mail');
let row = api.rows().find(r => r.email === 'ann@example.com');
assert.ok(row.lang === 'en' && row.status === 'active', 'lang stored, active at once');
const nAnn = sent.length;
post({ api: 'subscribe', email: 'ann@example.com', keys: ['ai', 'markets'], lang: 'en' });
assert.strictEqual(sent.length, nAnn, 'same request within 10 minutes sends nothing');
let pg2 = post({ api: 'page', confirm: row.token });
assert.ok(pg2.mode === 'manage' && pg2.lang === 'en', 'active reader: old confirm link just opens settings');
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

// 中文短版與傍晚那支（2026-12-02 起；2026-12-17 起回到 12/03 的一天 6 支：精華 6、7 3–6 點，1 9–12 點，2、3 15–18 點，5 傍晚那支後）：CLIP_PLAN 每一支有自己的時段，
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
  // 2026-12-17 起回到 12/03 的時段（使用者 2026-12-16：回到流量最好時的設定）：一大早 3、4 點＝昨天傍晚那支的精華 6、7；9 點起精華 1；
  // 15、16 點精華 2、3；傍晚那支完整版 17 點起，發出 45 分鐘後精華 5（afterB）；一小時只發一支，照 CLIP_PLAN 順序
  tick(2);
  assert.deepStrictEqual(cl(), [], 'nothing before 3 AM Taipei');
  tick(3);
  assert.deepStrictEqual(cl(), [], "yesterday evening video's list not up: wait");
  ready['yday-b'] = true; tick(3); tick(3);
  assert.deepStrictEqual(cl(), ['6y'], '3 AM: clip 6 of yesterday evening video (dated yesterday), once');
  assert.ok(calls.some(c => c[1].get && new RegExp(yd + '-b-clips\\.json$').test(c[0])), 'clip 6 checks the evening video list (-b-clips.json)');
  tick(4); tick(4); tick(5);
  assert.deepStrictEqual(cl(), ['6y', '7y'], '4 AM: clip 7 (third segment of yesterday evening video), once');
  ready.today = true; tick(8);
  assert.deepStrictEqual(cl(), ['6y', '7y'], 'clip 1 not before 9 AM');
  tick(9); tick(10);
  assert.deepStrictEqual(cl(), ['6y', '7y', '1'], '9 AM: clip 1 of this morning video, once');
  assert.ok(calls.some(c => c[1].get && new RegExp(td + '-clips\\.json$').test(c[0])), 'clip 1 checks the morning video list (-clips.json)');
  tick(15); tick(16);
  assert.deepStrictEqual(cl(), ['6y', '7y', '1', '2', '3'], '3 PM clip 2, 4 PM clip 3');
  page = 200; ready['today-b'] = true; tick(17);
  assert.strictEqual(sb(), 1, 'evening video triggered at 5 PM once the script is up');
  tick(18);
  assert.deepStrictEqual(cl(), ['6y', '7y', '1', '2', '3'], 'clip 5 waits 45 minutes after the evening video');
  P.setProperty('wave_shortb_' + td, new Date(Date.now() - 3600e3).toISOString()); tick(18); tick(19);
  assert.strictEqual(sb(), 1, 'evening video only once');
  assert.deepStrictEqual(cl(), ['6y', '7y', '1', '2', '3', '5'], '6 PM: clip 5 (first segment of the evening video), once');
  tick(22); tick(23);
  assert.deepStrictEqual(cl().length, 6, 'six clips a day');
  // 3 點起沒發到：同一小時只發一支，精華 6 先、精華 7 下一小時
  P.deleteProperty('wave_clip6_' + td); P.deleteProperty('wave_clip7_' + td); tick(4); tick(5);
  assert.deepStrictEqual(cl().slice(6), ['6y', '7y'], 'late list: clip 6 at 4 AM, clip 7 the next hour');
  // 過了時段還沒做好：記成 missed，不再觸發
  P.deleteProperty('wave_clip6_' + td); ready['yday-b'] = false; tick(5); ready['yday-b'] = true; tick(6);
  assert.strictEqual(P.getProperty('wave_clip6_' + td), 'missed', 'past its window → missed');
  assert.strictEqual(cl().filter(x => x === '6y').length, 2, 'a missed clip is not posted later');
  // 觸發了但 GitHub 沒真的跑：一小時後社群紀錄沒有這支 → 補觸發一次（帶 retry）；有紀錄就不補
  const soc = named['社群紀錄'] = named['社群紀錄'] || fakeSheet([['time', 'date', 'platform', 'status', 'note', 'source']]);
  const ago = m => new Date(Date.now() - m * 60e3).toISOString(), rt = () => calls.filter(c => c[1].wave === 'clip' && c[1].retry).map(c => c[1].n + (c[1].date === yd ? 'y' : ''));
  P.setProperty('wave_clip6_' + td, ago(30)); P.setProperty('wave_clip1_' + td, 'missed'); tick(23);
  assert.deepStrictEqual(rt(), [], 'not before an hour has passed');
  P.setProperty('wave_clip6_' + td, ago(70)); tick(23); tick(23);
  assert.deepStrictEqual(rt(), ['6y'], 'clip 6 with no log rows is re-triggered once, dated yesterday');
  P.setProperty('wave_clip1_' + td, ago(90));
  soc.vals.push([new Date(Date.now() - 80 * 60e3), td, 'youtube-clip', 'failed', '精華 1：影片網址一直讀不到', 'short']);
  tick(23);
  assert.deepStrictEqual(rt(), ['6y'], 'a failed log row still means the run started: no retry');
  assert.strictEqual(P.getProperty('wave_clipretry1_' + td), 'ok', 'a clip that wrote a log row is marked ok');
  g.Utilities.formatDate = fmt; g.UrlFetchApp.fetch = fetch0;
  console.log('all clip trigger tests passed (six a day, 12/03 times)');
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
  assert.strictEqual(sa(), 0, 'morning video waits for its landing page');
  assert.ok(calls.some(c => c[1].get && new RegExp('/v/' + td + '/$').test(c[0])), 'checks /v/date/');
  pageA = 200; tick(11); tick(12);
  assert.strictEqual(sa(), 1, 'morning backup trigger once at 9 AM or later');
  assert.ok(calls.some(c => c[1].wave === 'short-a' && c[1].date === td), 'short-a carries today');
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
data.find(r => r[0] === 'pat@example.com')[3] = 'pending';  // 2026-12-23 以前留下來的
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
post({ api: 'subscribe', email: 'src1@example.com', keys: ['ai'], src: 'google:learn', lang: 'en' });
assert.strictEqual(srcOf('src1@example.com'), 'threads:issue', 'first source is kept');
post({ api: 'subscribe', email: 'src3@example.com', keys: ['ai'], src: 'facebook:home', lang: 'en' });
assert.strictEqual(srcOf('src3@example.com'), '', 'active reader: nothing changes until they press save');
post({ api: 'unsubscribe', token: api.rows().find(r => r.email === 'src3@example.com').token });
post({ api: 'subscribe', email: 'src3@example.com', keys: ['ai'], src: 'facebook:home', lang: 'en' });
assert.strictEqual(srcOf('src3@example.com'), 'facebook:home', 'empty source filled on resubscribe');
data.push(['pend@example.com', 'markets', 'pendtoken1', 'pending', new Date(), new Date(), '', '', '', '', '', '', '', '', '', 'only:pending']);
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
assert.ok(!pick('only:pending') && pick('threads:issue').active === 1, 'pending rows are not counted');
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
const tg = d => ({ kind: 'post', platform: 'facebook', item: '24', date: '2026-11-23', title: 'x', url: 'https://t.me/a/24', type: 'video', value: d });
let rl = post({ api: 'reachLog', key: 'k', rows: [tg(1), { kind: 'audience', platform: 'line', item: '2026-11-23', date: '2026-11-23', value: 5, extra: { blocks: 1 } },
  { kind: 'status', platform: 'line', item: '2026-11-23', date: '2026-11-23', value: 1 }, { kind: 'post', platform: 'tiktok', item: '1', date: '2026-11-23', value: 9 }] });
assert.deepStrictEqual([rl.ok, rl.added, rl.updated], [true, 3, 0], 'reachLog adds 3 rows, skips unknown platform');
rl = post({ api: 'reachLog', key: 'k', rows: [tg(7), { kind: 'post', platform: 'youtube', item: '9', date: '2026-11-24', value: 2 }] });
assert.deepStrictEqual([rl.added, rl.updated], [1, 1], 'same key updates in place');
assert.strictEqual(named['曝光紀錄'].vals.length, 5, 'header + 4 rows');
assert.strictEqual(post({ api: 'reachLog', key: 'bad', rows: [] }).ok, false, 'reachLog needs key');
assert.strictEqual(post({ api: 'reachLog', key: 'k', rows: 'x' }).ok, false, 'rows must be an array');
const ar = post({ api: 'adminReach', key: 'k' });
assert.ok(ar.ok && ar.posts.length === 2 && ar.posts[0].date === '2026-11-24', 'adminReach lists posts newest first');
assert.strictEqual(ar.posts.find(x => x.platform === 'facebook').views, 7, 'adminReach shows the updated view count');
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
  { kind: 'post', platform: 'youtube', item: 'I_1', date: '2026-12-02', title: '精華', type: 'video', value: 172, extra: { reach: 100, thumb: 'javascript:alert(1)', slot: 'b' } },
  { kind: 'fbaud', platform: 'facebook', item: '2026-12-02', date: '2026-12-02', value: 3, extra: { n: 3, g: { M: 88, F: 11, U: 1 } } },
  { kind: 'fbaud', platform: 'facebook', item: '2026-12-03', date: '2026-12-03', value: 4, extra: { n: 4, g: { M: 89, F: 10, U: 1 }, region: [['新北', 16.3]] } }] });
const ar3 = post({ api: 'adminReach', key: 'k' }), fbp = ar3.posts.find(x => x.item === 'P_1');
assert.ok(fbp.watch.pct === 90 && fbp.fb.follows === 51 && fbp.fb.reach === 18646 && fbp.fb.ret.length === 80, 'FB post keeps watch + reach/follows/retention');
assert.ok(ar3.fbaud && ar3.fbaud.date === '2026-12-03' && ar3.fbaud.n === 4 && ar3.fbaud.region[0][0] === '新北', 'latest fbaud only');
assert.strictEqual(ar3.posts.find(x => x.platform === 'youtube' && x.item !== 'I_1').fb, null, 'other platforms have no fb block');
// 後台〈影片〉（2026-12-04）：發出時間、縮圖（只收 https）、精華第幾支、傍晚那支
assert.deepStrictEqual([fbp.t, fbp.thumb, fbp.clip, fbp.slot], ['00:30', 'https://scontent.example/p1.jpg', 1, ''], 'FB post time/thumb/clip');
const igp = ar3.posts.find(x => x.item === 'I_1');
assert.deepStrictEqual([igp.t, igp.thumb, igp.clip, igp.slot], ['', '', 0, 'b'], 'non-https thumb dropped; slot b');
// 早晨日報的粉專和 YouTube 頻道：放在 morning、morning.yt，不混進早上五分鐘（2026-12-30）
post({ api: 'reachLog', key: 'k', rows: [{ kind: 'post', platform: 'facebook-morning', item: 'M_1', date: '2026-12-02', title: '動畫', type: 'supply', value: 88 }, { kind: 'post', platform: 'youtube-morning', item: 'Y_1', date: '2026-12-02', title: '動畫', type: 'supply', value: 7, extra: { likes: 1 } }, { kind: 'audience', platform: 'youtube-morning', item: '2026-12-02', date: '2026-12-02', value: 3 }] });
const rm = post({ api: 'adminReach', key: 'k' });
// YouTube 觀眾：最新一列；早晨日報的兩種觀眾各放各的；停發的平台（rules.js SOCIAL_STOP）不再給後台（2026-12-30）
post({ api: 'reachLog', key: 'k', rows: [{ kind: 'ytaud', platform: 'youtube', item: '2026-12-02', date: '2026-12-02', value: 10, extra: { abroad: 30 } }, { kind: 'ytaud', platform: 'youtube', item: '2026-12-03', date: '2026-12-03', value: 11, extra: { abroad: 35 } }, { kind: 'ytaud', platform: 'youtube-morning', item: '2026-12-03', date: '2026-12-03', value: 2, extra: { abroad: 1 } }, { kind: 'fbaud', platform: 'facebook-morning', item: '2026-12-03', date: '2026-12-03', value: 1, extra: { n: 1 } }] });
const ry = post({ api: 'adminReach', key: 'k' });
assert.deepStrictEqual([ry.ytaud.abroad, ry.morning.yt.ytaud.abroad, ry.morning.fbaud.n, ry.fbaud.n], [35, 1, 1, 4]);
{ const R = require('../site/admin/rules.js'), off = JSON.parse(code.match(/REACH_OFF = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert.deepStrictEqual(['telegram-zh', 'telegram-en', 'threads', 'instagram', 'facebook', 'youtube', 'line', 'site'].filter(p => R.socialStopped(p, '2026-12-30')), off, 'Code.gs REACH_OFF 要和 rules.js SOCIAL_STOP 一樣');
  post({ api: 'reachLog', key: 'k', rows: off.map(p => ({ kind: 'post', platform: p, item: 'off_1', date: '2026-12-03', title: 'x', type: 'video', value: 1 })) });
  const ro = post({ api: 'adminReach', key: 'k' });
  assert.ok(ro.posts.length && ro.posts.concat(ro.audience).every(p => !off.includes(p.platform)), '停發的平台不給後台'); }
assert.deepStrictEqual([rm.morning.posts.map(p => p.views), rm.morning.yt.posts.map(p => [p.item, p.views, p.likes]), rm.morning.yt.audience[0].value, rm.posts.some(p => /-morning/.test(p.platform)), rm.audience.some(p => /-morning/.test(p.platform))], [[88], [['Y_1', 7, 1]], 3, false, false]);
console.log('all reach log tests passed');

// 訂閱不用驗證（使用者 2026-12-23）：填了就生效；以前待確認的每小時自動開通；打錯的網域先擋；LINE 讀者加 Email 直接合併
{
  const fmt = g.Utilities.formatDate; let hour = 23;
  g.Utilities.formatDate = (d, tz, f) => f === 'H' ? String(hour) : new Date(d).toISOString().slice(0, 10);
  const find = e => api.rows().find(r => r.email === e), to = e => sent.filter(x => x[0] === e);
  data.filter(r => r[3] === 'pending').forEach(r => { r[3] = 'unsubscribed'; });
  const row = (email, token, status, lang, tz) => data.push([email, 'markets', token, status, new Date(), new Date(), '', '', '', '', '', '', lang || '', tz || '', '', '']);
  row('p1@example.com', 'ptoken1', 'pending', '', 'Asia/Taipei');
  row('p2@example.com', 'ptoken2', 'pending', 'en', 'Europe/London');
  row('p3@example.com', 'ptoken3', 'unsubscribed');
  row('p4@example.com', 'ptoken4', 'pending');
  sent.length = 0;
  // 舊的確認信還可以按，歡迎信只寄一次
  assert.strictEqual(post({ api: 'page', confirm: 'ptoken4' }).mode, 'confirmed', 'old confirmation link still works');
  assert.ok(find('p4@example.com').status === 'active' && to('p4@example.com').length === 1, 'confirmed once');
  assert.strictEqual(api.startPending(), 0, 'nobody is started at night');
  hour = 10;
  assert.strictEqual(api.startPending(), 2, 'starts every pending reader');
  assert.ok(['p1', 'p2'].every(x => find(x + '@example.com').status === 'active'), 'pending -> active');
  assert.deepStrictEqual(to('p2@example.com'), [['p2@example.com', 'welcome', 'en']], 'welcome in their language, once');
  assert.strictEqual(find('p3@example.com').status, 'unsubscribed', 'people who left stay out');
  assert.strictEqual(find('p1@example.com').token, 'ptoken1', 'links in old mails keep working');
  assert.strictEqual(api.startPending(), 0, 'nothing left');
  for (let i = 0; i < 35; i++) row('many' + i + '@example.com', 'manytoken' + i, 'pending');
  assert.deepStrictEqual([api.startPending(), api.startPending()], [30, 5], '30 per run, the rest next hour');
  // 後台可以直接開通
  row('p5@example.com', 'ptoken5', 'pending');
  const id5 = post({ api: 'adminList', key: 'k' }).subscribers.find(x => x.email === 'p5@example.com').id;
  assert.ok(post({ api: 'adminAction', key: 'k', id: id5, act: 'resume', who: 'test' }).ok && find('p5@example.com').status === 'active', 'admin can start a pending reader');
  // 三天前填的、今天這個時段寄完才自動開通：不算今天沒收到（2026-12-23）；寄出以前就開通的還是要算
  {
    g.Utilities.formatDate = (d, tz, f) => f === 'H' ? '10' : new Date(new Date(d).getTime() + 8 * 3600e3).toISOString().replace('T', ' ').slice(0, /HH:mm$/.test(f) ? 16 : 10);
    const ov = () => post({ api: 'adminOverview', key: 'k' }), T = ov().today, base = ov().waves.americas, key = 'wave_americas_' + T;
    data.push(['p6@example.com', 'markets', 'ptoken6', 'pending', new Date(Date.now() - 3 * 864e5), new Date(Date.now() - 3 * 864e5), '', '', '', '', '', '', 'en', 'America/New_York', 'americas', '']);
    named['訂閱動態'] = fakeSheet([['time', 'kind', 'id', 'how', 'active']]);
    assert.strictEqual(api.startPending(), 1, 'starts the old pending reader');
    props[key] = new Date(Date.now() - 3600e3).toISOString();
    const isUn = () => ov().waves.americas.unsent.some(x => x.name === 'p6@example.com');
    assert.ok(!isUn(), 'started after the wave was sent -> not missed');
    props[key] = new Date(Date.now() + 3600e3).toISOString();
    assert.ok(isUn() && ov().waves.americas.active === base.active + 1, 'started before the wave -> still expected');
    delete props[key]; delete named['訂閱動態'];
  }
  g.Utilities.formatDate = fmt;
  // 打錯的網域
  sent.length = 0;
  for (const [bad, good] of [['a@gmaii.com', 'gmail.com'], ['a@gmail.con', 'gmail.com'], ['a@hotmial.com', 'hotmail.com'], ['a@yahooo.com', 'yahoo.com']]) {
    const b = post({ api: 'subscribe', email: bad, keys: ['markets'] });
    assert.ok(!b.ok && b.msg.includes(good) && !find(bad), 'typo is stopped: ' + bad);
  }
  for (const ok of ['a@gmail.com', 'a@hotmail.co.uk', 'a@yahoo.com.tw', 'a@mail.com', 'a@gmx.com']) assert.ok(post({ api: 'subscribe', email: ok, keys: ['markets'] }).ok, 'fine: ' + ok);
  // 取消後又填一次：重新開始，舊連結失效
  const old = find('a@gmx.com').token;
  post({ api: 'unsubscribe', token: old }); sent.length = 0;
  post({ api: 'subscribe', email: 'a@gmx.com', keys: ['ai'] });
  assert.ok(find('a@gmx.com').status === 'active' && find('a@gmx.com').token !== old && to('a@gmx.com').length === 1, 'comes back at once');
  // LINE 讀者加 Email：合成一份，LINE 那筆停掉，回新的 token
  const L9 = 'U' + '9'.repeat(32);
  post({ api: 'lineFollow', key: 'k', userId: L9 });
  const lt = find('line:' + L9).token; sent.length = 0;
  const la = post({ api: 'lineAddEmail', token: lt, email: 'both@example.com', keys: ['markets'] });
  assert.ok(la.ok && la.token === find('both@example.com').token && find('both@example.com').status === 'active' && find('both@example.com').line === L9, 'email added at once');
  assert.ok(find('line:' + L9).status === 'unsubscribed' && to('both@example.com').length === 1, 'line-only row stopped, one welcome');
  // Email 已經有人在用：不改它、不給 token，寄連結給信箱本人
  const L8 = 'U' + '8'.repeat(32);
  post({ api: 'lineFollow', key: 'k', userId: L8 });
  const lb = post({ api: 'lineAddEmail', token: find('line:' + L8).token, email: 'both@example.com', keys: ['ai'] });
  assert.ok(lb.ok && !lb.token && find('both@example.com').line === L9 && find('line:' + L8).status === 'active', 'someone else cannot take over an email');
  console.log('all no-confirmation tests passed');
}

// 節日祝福（2026-12-27）：節日前後才觸發、登記過的不會再登記
{
  const fetch0 = g.UrlFetchApp.fetch, calls = [], Z = s => Date.parse(s);
  g.UrlFetchApp.fetch = (u, o) => { calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' }; };
  for (const [t, n] of [['2026-12-31T08:00:00Z', 0], ['2026-12-31T08:45:00Z', 1], ['2027-01-01T14:59:00Z', 1], ['2027-01-01T16:00:00Z', 0]]) { calls.length = 0; api.greetTick(Z(t), 'k'); assert.strictEqual(calls.length, n, 'greeting ' + t); }
  calls.length = 0; api.greetTick(Z('2026-12-31T15:00:00Z'), 'k');
  assert.ok(/\/mail\/wave$/.test(calls[0][0]) && calls[0][1].wave === 'greeting' && calls[0][1].date === '2027-01-01' && calls[0][1].key === 'k');
  g.UrlFetchApp.fetch = fetch0;
  g.UrlFetchApp.fetch = (u, o) => { calls.push([u, JSON.parse(o.payload)]); return { getResponseCode: () => 200, getContentText: () => '{}' }; };
  const fmt0 = g.Utilities.formatDate, SP = g.PropertiesService.getScriptProperties();
  g.Utilities.formatDate = (d, tz, f) => { const s = new Date(d).toLocaleString('sv-SE', { timeZone: tz }); return f === 'H' ? String(Number(s.slice(11, 13))) : f === 'm' ? String(Number(s.slice(14, 16))) : s.slice(0, 10); };
  // 早上的信：每小時一次的 waveTick 不管落在第幾分，墨爾本 07:50–08:50 之間剛好叫一次；夏令、冬令時間都一樣（2026-12-30）
  for (const [d0, off] of [['2027-01-05', 11], ['2027-07-05', 10]]) for (const min of [0, 14, 29, 44, 49, 50, 59]) { calls.length = 0; const hit = [];
    for (let h = 0; h < 24; h++) { const t = Z(d0 + 'T00:00:00Z') + (h - off) * 3600e3 + min * 6e4, n = calls.length; api.bossTick(t, 'k'); if (calls.length > n) hit.push(h * 60 + min); }
    assert.ok(hit.length === 1 && hit[0] >= 470 && hit[0] < 530 && calls[0][1].wave === 'boss', d0 + ' 第 ' + min + ' 分：' + hit); SP.deleteProperty('wave_boss_' + d0); }
  // 早晨日報傳 YouTube：每 15 分鐘的 commentTick 不管落在第幾分，台北 18:03–18:18 之間叫一次、19:00–19:15 之間再叫一次；沒叫成功下一輪再叫（2026-12-30）
  for (let off = 0; off < 15; off++) { calls.length = 0; const hit = [];
    for (let m = off; m < 1440; m += 15) { const n = calls.length; api.filmTick(Z('2027-01-05T00:00:00+08:00') + m * 6e4, 'k'); if (calls.length > n) hit.push(m); }
    assert.ok(hit.length === 2 && hit[0] >= 1083 && hit[0] < 1098 && hit[1] >= 1140 && hit[1] < 1155 && calls[0][1].wave === 'film', '早晨日報 YouTube 第 ' + off + ' 分：' + hit);
    SP.deleteProperty('wave_film1_2027-01-05'); SP.deleteProperty('wave_film2_2027-01-05'); }
  { const ok = g.UrlFetchApp.fetch; let n = 0; g.UrlFetchApp.fetch = () => { n++; return { getResponseCode: () => 502, getContentText: () => '' }; };
    for (const t of ['18:05', '18:20']) api.filmTick(Z('2027-01-05T' + t + ':00+08:00'), 'k'); assert.strictEqual(n, 2, '沒叫成功要再叫'); g.UrlFetchApp.fetch = ok; }
  g.UrlFetchApp.fetch = fetch0; g.Utilities.formatDate = fmt0;
  const L = o => post(Object.assign({ api: 'greetLog', key: 'k', date: '2027-01-01' }, o));
  assert.strictEqual(post({ api: 'greetLog', key: 'no', date: '2027-01-01' }).ok, false, 'greetLog needs the key');
  assert.deepStrictEqual(L({ add: ['a-m', 'b-m', 'a-m'] }).added, ['a-m', 'b-m']);
  assert.deepStrictEqual(L({ add: ['b-m', 'facebook'] }).added, ['facebook'], 'claimed once');
  L({ remove: ['b-m'] }); assert.deepStrictEqual(L({}).ids, ['a-m', 'facebook']);
  assert.strictEqual(L({ date: 'x' }).ok, false);
  console.log('all greeting tests passed');
}

// 重複的信箱只留一個（使用者 2026-12-23）
{
  const at = e => api.rows().find(r => r.email === e), st = e => at(e).status, D = h => new Date(Date.UTC(2026, 11, 23, h));
  data.splice(1);
  const row = (email, token, o) => { o = o || {}; data.push([email, 'markets', token, o.status || 'active', o.created || D(1), o.created || D(1), o.last || '', '', '', o.line || '', '', '', '', o.tz === undefined ? 'Asia/Hong_Kong' : o.tz, '', '']); };
  assert.deepStrictEqual(['A.b+x@Gmail.com', 'ab@googlemail.com', 'ab@gmaii.com', 'a.b@outlook.com'].map(api.mailbox), ['ab@gmail.com', 'ab@gmail.com', 'ab@gmail.com', 'a.b@outlook.com'], 'mailbox');
  // 網域打錯又重填：留收得到信的
  row('readertesttwoo@gmaii.com', 'd1'); row('readertesltwo@gmail.com', 'd2', { created: D(2) });
  // 差太多、隔太久、不同時區、名字太短：不是同一個人，不動
  row('somebodyelse1@gmaii.com', 'd3'); row('longnamereader@gmaii.com', 'd4', { created: new Date(Date.UTC(2026, 11, 1)) }); row('longnamereaderr@gmail.com', 'd5');
  row('zonedreader99@gmaii.com', 'd6', { tz: 'Europe/London' }); row('zonedreader98@gmail.com', 'd7'); row('amy1@gmaii.com', 'd8'); row('amy2@gmail.com', 'd9');
  // 兩個正確的網域，名字很像也不動
  row('twinreader01@gmail.com', 'e1'); row('twinreader02@gmail.com', 'e2');
  // 同一個 Gmail 的不同寫法：留有綁 LINE 的；取消過的不動
  row('dot.reader@gmail.com', 'f1', { last: '2026-12-22' }); row('dotreader+news@gmail.com', 'f2', { line: 'U' + '7'.repeat(32), created: D(3) }); row('d.otreader@gmail.com', 'f3', { status: 'unsubscribed' });
  sent.length = 0;
  assert.strictEqual(api.mergeSame(), 2, 'two duplicates');
  assert.deepStrictEqual([st('readertesttwoo@gmaii.com'), st('readertesltwo@gmail.com'), st('dot.reader@gmail.com'), st('dotreader+news@gmail.com'), st('d.otreader@gmail.com')], ['merged', 'active', 'merged', 'active', 'unsubscribed'], 'keeps one');
  assert.ok(['d3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'e1', 'e2'].every(t => api.rows().find(r => r.token === t).status === 'active'), 'different people stay');
  assert.strictEqual(api.mergeSame(), 0, 'nothing left'); assert.strictEqual(sent.length, 0, 'no mail');
  const shown = post({ api: 'adminList', key: 'k' }).subscribers.map(x => x.email);
  assert.ok(!shown.includes('readertesttwoo@gmaii.com') && shown.includes('readertesltwo@gmail.com'), 'admin lists one');
  assert.ok(!api.apiSubscribers().subscribers.some(x => x.email === 'dot.reader@gmail.com'), 'merged gets no mail');
  // 舊信裡的取消連結：停掉留下來的那一筆
  post({ api: 'unsubscribe', token: 'f1' }); assert.strictEqual(st('dotreader+news@gmail.com'), 'unsubscribed', 'old unsubscribe link still works');
  // 用另一種寫法再訂：不會多一筆
  const n = data.length; post({ api: 'subscribe', email: 'twin.reader01@gmail.com', keys: ['markets'] });
  assert.ok(data.length === n && st('twinreader01@gmail.com') === 'active', 'same mailbox, no second row');
  console.log('all duplicate mailbox tests passed');
}
