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
  getDataRange: () => ({ getValues: () => data.map(r => { const a = r.slice(); while (a.length < 12) a.push(''); return a; }) }),
  getRange: (r, c) => cell(r, c),
  appendRow: row => data.push(row.slice()),
  getParent: () => ({ getSheetByName: () => null, insertSheet: () => ({ appendRow() {} }) }),
};
const props = { SHEET_ID: 'x', SEND_API_KEY: 'k' };
const sent = [];
const g = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheetObj }) },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: d => new Date(d).toISOString().slice(0, 10), DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, t) => [...crypto.createHash(a).update(t).digest()].map(b => b > 127 ? b - 256 : b) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 1 } },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'x' }) },
};
const harness = code + `
function mail(to, subject) { __sent.push([to, subject]); }
function sendWelcome(r) { __sent.push([r.email, 'welcome']); }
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
assert.strictEqual(data[0].length, 12, 'header 12'); assert.strictEqual(data[0][9], 'line'); assert.strictEqual(data[0][11], 'line_pic');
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
