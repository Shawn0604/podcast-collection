// 後台〈選題〉的資料（tool/admin_bundle.js topics()）：用 repo 裡真的稿子，時間固定在 2026-12-06（台北），結果不會隨日子變
//   node tool/test_topics.js
'use strict';
const assert = require('assert');
const { topics } = require('./admin_bundle');
const t = topics(Date.parse('2026-12-05T20:00:00Z'));  // 台北 12/6 04:00
assert.strictEqual(t.today, '2026-12-06', '台北的今天');
const at = (d, s) => t.items.find(x => x.date === d && x.slot === s);
assert.ok(at('2026-12-02', 'a') && at('2026-12-02', 'a').kind === '新聞事件', '12/2 早上補標成新聞事件');
assert.strictEqual(at('2026-12-04', 'b').kind, '錢包換算', '12/4 傍晚補標成錢包換算');
assert.strictEqual(at('2026-12-05', 'a').style, 'v6');
assert.ok(!t.items.some(x => x.date === '2026-11-14'), '只看最近 21 天');
assert.deepStrictEqual(t.kinds, ['新聞事件', '錢包換算', '台股行情', '其他']);
// 影片裡提到、還沒到的日子：12/4 那支的「12.14 00919 公布實際配息」
assert.ok(t.upcoming.some(u => u.date === '2026-12-14' && /00919/.test(u.text)), '結尾 datecard 的日子');
assert.ok(t.upcoming.every(u => u.date >= t.today), '過去的日子不列');
assert.ok(t.upcoming.every((u, i, a) => !i || a[i - 1].date <= u.date), '照日期排');
// 每一類只算 v6 版型、而且有 FB 數字的
for (const k of t.byKind) assert.ok(k.n === 0 ? k.views === null : k.views >= 0, k.kind);
assert.strictEqual(t.known.length, 94, '可以做的公司'); assert.deepStrictEqual(t.cares, [], '12/30 以前的稿子沒有 care，不列');
console.log('test_topics 通過（' + t.items.length + ' 支、' + t.upcoming.length + ' 個日子）');
