// 後台〈研究員〉的計算（tool/researcher.js）：假資料，不連網路。node tool/test_researcher.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { build, permP } = require('./researcher');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'researcher-'));
fs.mkdirSync(path.join(tmp, 'data', 'learning'), { recursive: true });
const run = posts => { fs.writeFileSync(path.join(tmp, 'data', 'learning', 'early.json'), JSON.stringify({ updated: '2026-12-27T00:00:00Z', posts: Object.fromEntries(posts.map((p, i) => ['facebook|' + i, p])) })); return build(tmp); };
const post = (last, early, more) => Object.assign({ platform: 'facebook', date: '2026-12-10', title: '測試影片', url: 'https://fb/x', len: 12, early: early ? [early] : [], last: Object.assign({ h: 48, v: last }, (more || {}).l) }, more && more.p);
const first = (pct, likes) => Object.assign({ h: 2, v: 200, pct }, likes == null ? {} : { reach: 200, likes });
const sign = (r, k) => r.signs.find(s => s.key === k);

assert.strictEqual(build(tmp), null, '沒有資料就不出現');
assert.ok(permP([10, 11, 12, 13, 14], [1, 2, 3, 4, 5, 6, 7]) < 0.01); assert.ok(permP([1, 3, 5, 7, 9], [2, 4, 6, 8, 10]) > 0.4);
assert.strictEqual(permP([1, 5, 9], [2, 3, 7]), permP([1, 5, 9], [2, 3, 7]), '同一份資料每次算都一樣');

const hits = n => Array.from({ length: n }, (_, i) => post(9000 + i, first(80 + i))), rest = n => Array.from({ length: n }, (_, i) => post(300 + i, first(30 + i)));
let r = run([...hits(4), ...rest(12)]);
assert.strictEqual(sign(r, 'pct').verdict, 'wait', '爆款不到 5 支不下結論'); assert.strictEqual(sign(r, 'pct').p, null);
r = run([...hits(6), ...rest(12)]);
assert.strictEqual(sign(r, 'pct').verdict, 'yes'); assert.strictEqual(sign(r, 'speed').verdict, 'no'); assert.strictEqual(sign(r, 'likes').verdict, 'wait');
assert.deepStrictEqual([r.hits, r.total, r.gap.below, r.gap.above], [6, 18, 311, 9000]);
assert.strictEqual(r.dist.reduce((s, b) => s + b.n, 0), r.total, '每一支都落在某一格');

// 不能拿來比的：已經爆了才抓到的第一筆、超過 6 小時、完整版、幾乎沒被推的、英文、還沒滿一天、別的平台
r = run([...hits(5), ...rest(5), post(50000, { h: 3, v: 6000, pct: 99 }), post(50000, { h: 9, v: 300, pct: 99 }), post(50000, first(99), { p: { len: 70 } }), post(8, first(99)),
  post(400, first(99), { p: { title: 'English only' } }), post(400, first(99), { l: { h: 5 } }), post(400, first(99), { p: { platform: 'youtube' } })]);
assert.deepStrictEqual([sign(r, 'pct').hit.n, sign(r, 'pct').rest.n, r.total, r.dead], [5, 5, 14, 1]);

// 分享：沒抓到的不當成 0
r = run([post(9000, null, { l: { reach: 6000, shares: 3, likes: 30, follows: 6 } }), post(9000, null), post(300, null, { l: { reach: 200, shares: 0, likes: 1, follows: 0 } })]);
assert.deepStrictEqual([r.share.hit.n, r.share.hit.sharesPer1k, r.share.rest.n, r.share.rest.sharesPer1k], [1, 0.5, 1, 0]); assert.strictEqual(r.starts[0].first, null);

// 真的資料也算得出來，論文清單每一條都有出處和限制
const live = build(); assert.ok(live && live.total > 100); live.papers.items.forEach(p => assert.ok(p.q && p.say && p.limit && p.src && /^https:\/\//.test(p.url)));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('researcher tests passed');
