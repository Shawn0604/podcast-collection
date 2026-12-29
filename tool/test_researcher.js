// 後台〈研究員〉的計算（tool/researcher.js）：假資料，不連網路。node tool/test_researcher.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { build, permP } = require('./researcher');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'researcher-'));
fs.mkdirSync(path.join(tmp, 'data', 'learning'), { recursive: true });
const run = posts => { fs.writeFileSync(path.join(tmp, 'data', 'learning', 'early.json'), JSON.stringify({ updated: '2026-12-27T00:00:00Z', posts: Object.fromEntries(posts.map((p, i) => ['facebook|' + i, p])) })); return build(tmp); };
const post = (last, early, more) => Object.assign({ platform: 'facebook', date: '2026-12-10', published: '2026-12-10T04:00:00Z', title: '測試影片', url: 'https://fb/x', len: 12, early: early ? [early] : [], last: Object.assign({ h: 48, v: last }, (more || {}).l) }, more && more.p);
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
assert.deepStrictEqual([r.hits, r.total, r.hitShare.oneIn, r.change], [6, 18, 3, null], '12/21 前後沒有資料就不下結論');

// 不能拿來比的：已經爆了才抓到的第一筆、超過 6 小時、完整版、幾乎沒被推的、英文、還沒滿一天、別的平台
r = run([...hits(5), ...rest(5), post(50000, { h: 3, v: 6000, pct: 99 }), post(50000, { h: 9, v: 300, pct: 99 }), post(50000, first(99), { p: { len: 70 } }), post(8, first(99)),
  post(400, first(99), { p: { title: 'English only' } }), post(400, first(99), { l: { h: 5 } }), post(400, first(99), { p: { platform: 'youtube' } })]);
assert.deepStrictEqual([sign(r, 'pct').hit.n, sign(r, 'pct').rest.n, r.total], [5, 5, 14]);

// 12/21 改發法前後：以天比；還沒滿一天的那天不算；爆款不算進每天觀看
const on = (day, vs) => vs.map(v => post(v, null, { p: { date: day, published: day + 'T04:00:00Z' } }));
const days = (a, b, vs) => Array.from({ length: b - a + 1 }, (_, i) => on('2026-12-' + String(a + i).padStart(2, '0'), vs)).flat();
r = run([...days(16, 20, [5, 8, 300, 300]), ...days(21, 25, [400, 500, 9000]), ...on('2026-12-26', [1, 1, 1])]);
assert.deepStrictEqual([r.change.before.dead, r.change.after.dead, r.change.before.daily, r.change.after.daily, r.change.after.to, r.change.after.perDay, r.change.verdict], [50, 0, 613, 900, '2026-12-25', 3, 'yes']);
r = run([...days(16, 20, [5, 300]), ...days(21, 25, [5, 8, 200])]); assert.strictEqual(r.change.verdict, 'no');
r = run([...days(16, 20, [5, 300]), ...days(21, 21, [400])]); assert.strictEqual(r.change.verdict, 'maybe', '天數太少不能寫有效');

// 三級分類（2026-12-29）：邊界算進上面那一級；看到的人不到 1,000 不算每千人追蹤
const fol = (v, reach, follows) => post(v, null, { l: { reach, follows } }), tier = k => r.tiers.find(t => t.key === k);
r = run([fol(5000, 4000, 12), fol(4999, 900, 1), fol(1000, 900, 1), fol(999, 800, 0), fol(30, 25, 0), fol(29, 20, 1)]);
assert.deepStrictEqual(r.tiers.map(t => [t.key, t.n, t.follows, t.per1k]), [['hit', 1, 12, 3], ['broke', 2, 2, 1.1], ['normal', 2, 0, null], ['dead', 1, 1, null]]);
assert.strictEqual(tier('hit').share, 80); assert.strictEqual(r.tiers.reduce((s, t) => s + t.n, 0), r.total, '每一支剛好在一級');
assert.strictEqual(r.cross, null, 'YouTube 沒有同一支就不出現');

// 兩平台對照：標題對得上才算、差太久的不算、同一份資料每次一樣
const both = (day, i, fb, yt, more) => [['facebook', fb], ['youtube', yt]].map(([platform, v]) => post(v, null, { p: Object.assign({ platform, date: day, published: day + 'T04:00:00Z', title: '影片 ' + day + ' 第 ' + i + ' 支' }, platform === 'youtube' ? more : {}) }));
const week = fn => Array.from({ length: 6 }, (_, d) => Array.from({ length: 6 }, (_, i) => both('2026-12-' + String(10 + d), i, ...fn(d, i))).flat()).flat();
r = run(week((d, i) => i === 0 ? [2000, 2000] : [100, 100])); assert.deepStrictEqual([r.cross.n, r.cross.both, r.cross.none, r.cross.verdict], [36, 6, 30, 'yes'], '每次都同一支紅');
r = run(week((d, i) => i === 0 ? [2000, 100] : i === 1 ? [100, 2000] : [100, 100])); assert.deepStrictEqual([r.cross.both, r.cross.fbOnly, r.cross.ytOnly, r.cross.verdict], [0, 6, 6, 'no']);
assert.deepStrictEqual(run(week((d, i) => i === 0 ? [2000, 100] : i === 1 ? [100, 2000] : [100, 100])).cross, r.cross);
r = run(week((d, i) => d < 3 ? [2000, 2000] : [100, 100])); assert.strictEqual(r.cross.verdict, 'no', '整天一起好是平台那幾天好，不是題目');
r = run(week((d, i) => d < 4 && i === 0 ? [2000, 2000] : [100, 100])); assert.deepStrictEqual([r.cross.verdict, r.cross.p], ['wait', null], '破千不到 5 支不下結論');
r = run([...both('2026-12-10', 1, 100, 100), ...both('2026-12-11', 1, 100, 100, { title: '別的標題' }), ...both('2026-12-12', 1, 100, 100, { published: '2026-12-15T04:00:00Z' })]); assert.strictEqual(r.cross.n, 1);

// 真的資料也算得出來，論文清單每一條都有出處和限制
const live = build(); assert.ok(live && live.total > 100 && live.change); live.papers.items.forEach(p => assert.ok(p.q && p.say && p.limit && p.src && /^https:\/\//.test(p.url)));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('researcher tests passed');
