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
  getDataRange: () => ({ getValues: () => data.map(r => { const a = r.slice(); while (a.length < 15) a.push(''); return a; }) }),
  getRange: (r, c) => cell(r, c),
  appendRow: row => data.push(row.slice()),
  getParent: () => parent,
};
// 其他分頁（評分、想追、後台紀錄、菜單紀錄）：簡單的假試算表；個人版等沒列在這裡的照舊回 null
const named = {};
const fakeSheet = vals => ({
  vals,
  getLastRow: () => vals.length,
  getRange: (r, c, nr, nc) => ({ getValues: () => vals.slice(r - 1, r - 1 + (nr || 1)).map(x => { const a = x.slice(c - 1, c - 1 + (nc || 1)); while (a.length < (nc || 1)) a.push(''); return a; }) }),
  appendRow: row => vals.push(row.slice()),
});
const NAMED = ['評分', '想追', '後台紀錄', '菜單紀錄', '寄送紀錄'];
const parent = {
  getSheetByName: n => named[n] || null,
  insertSheet: n => NAMED.includes(n) ? (named[n] = fakeSheet([])) : ({ appendRow() {} }),
};
const props = { SHEET_ID: 'x', SEND_API_KEY: 'k' };
const sent = [];
const __cache = new Map();
globalThis.__cache = __cache;
const __triggers = [];
const g = {
  ScriptApp: { getProjectTriggers: () => __triggers, newTrigger: h => ({ timeBased: () => ({ everyHours: () => ({ create: () => __triggers.push({ getHandlerFunction: () => h }) }) }) }), getService: () => ({ getUrl: () => '' }) },
  CacheService: { getScriptCache: () => ({ get: k => __cache.has(k) ? __cache.get(k) : null, put: (k, v) => __cache.set(k, v), remove: k => __cache.delete(k) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheetObj }) },
  Utilities: { base64EncodeWebSafe: s => Buffer.from(String(s)).toString('base64url'), getUuid: () => crypto.randomUUID(), formatDate: d => new Date(d).toISOString().slice(0, 10), DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, t) => [...crypto.createHash(a).update(t).digest()].map(b => b > 127 ? b - 256 : b) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'x' }) },
};
const harness = code + `
function mail(to, subject, html) { __sent.push([to, subject, html || '']); }
function sendWelcome(r) { __sent.push([r.email, 'welcome', langOf(r.lang)]); }
return { doPost, rows, apiSubscribers };`;
const api = new Function(...Object.keys(g), '__sent', harness)(...Object.values(g), sent);
const post = b => api.doPost({ postData: { contents: JSON.stringify(b) } });


const U = 'U' + 'a'.repeat(32);
let r = post({ api: 'page', t: 'admintoken' });
const want = crypto.createHash('sha256').update('line:admintoken').digest('hex').slice(0, 8);
assert.strictEqual(r.lineCode, want, 'lineCode'); assert.strictEqual(r.line, false);
assert.strictEqual(post({ api: 'lineBind', key: 'bad', code: want, userId: U }).error, 'unauthorized');
assert.strictEqual(post({ api: 'lineBind', key: 'k', code: 'deadbeef', userId: U }).ok, false);
assert.ok(post({ api: 'lineBind', key: 'k', code: want, userId: U }).ok, 'bind');
assert.strictEqual(data[0].length, 15, 'header 15'); assert.strictEqual(data[0][9], 'line'); assert.strictEqual(data[0][11], 'line_pic');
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
const ws = post({ api: 'waveStatus', key: 'k' });
assert.ok(ws.trigger && ws.readers.americas >= 1, 'wave status');
console.log('all wave tests passed');

// ===== Brevo 金鑰：只能經 setSecret（帶 SEND_API_KEY）寫入白名單的名字 =====
assert.strictEqual(post({ api: 'setSecret', key: 'bad', name: 'BREVO_API_KEY', value: 'x'.repeat(30) }).error, 'unauthorized', 'setSecret needs key');
assert.strictEqual(post({ api: 'setSecret', key: 'k', name: 'SEND_API_KEY', value: 'x'.repeat(30) }).ok, false, 'only whitelisted names');
assert.ok(post({ api: 'setSecret', key: 'k', name: 'BREVO_API_KEY', value: 'xkeysib-' + 'a'.repeat(40) }).ok, 'brevo key stored');
assert.strictEqual(props.BREVO_API_KEY, 'xkeysib-' + 'a'.repeat(40));
console.log('all secret tests passed');
