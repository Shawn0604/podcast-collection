// 流量警示（tool/traffic_alert.js）：2+8 都沒起來才警示、原因怎麼判斷、寫稿 routine 看到什麼。用假的日子（repo 裡沒有那天的稿子）
//   node tool/test_traffic_alert.js
'use strict';
const assert = require('assert');
const T = require('./traffic_alert');
const D = '2030-01-02', P = '2030-01-01';
const row = (date, title, value, extra) => ({ platform: 'facebook', kind: 'post', type: 'video', date, title, value, extra: extra || {} });
// 2 支主影片＋8 支精華，最高 1,200、合計 4,000 → 沒起來
const low = [row(D, '台股一天跌 1,079 點', 900, { reach: 800, pct: 20 }), row(D, '新台幣跌破 33 元', 700, { reach: 600, pct: 25 })]
  .concat([...Array(8).keys()].map(i => row(D, '精華第 ' + i + ' 支', i === 0 ? 1200 : 171, { clip: i + 1, reach: 300, pct: 50 })));
let ps = T.posts(low, 'reach');
let j = T.judge(ps, D);
assert.ok(j.low, '最高 1,200、合計約 3,000 → 沒起來');
assert.strictEqual(j.mains, 2); assert.strictEqual(j.clips, 8);
assert.match(T.why(j), /滑走/, '有推但看完 50%');
// 有一支破 3,000 就不算
ps = T.posts(low.concat([row(D, '精華爆了', 3200, { clip: 9 })]), 'reach');
assert.ok(!T.judge(ps, D).low, '有一支破 3,000');
// 合計 5,000 以上也不算
ps = T.posts([...Array(10).keys()].map(i => row(D, '影片 ' + i, 600, { clip: i })), 'reach');
assert.ok(!T.judge(ps, D).low, '合計 6,000');
// 精華幾乎沒被推（看到的人中位數 < 100）→ 原因寫 FB 沒推
ps = T.posts([row(D, '主影片', 1000, { reach: 900 })].concat([...Array(5).keys()].map(i => row(D, '精華 ' + i, 10, { clip: i + 1, reach: 6, pct: 80 }))), 'reach');
assert.match(T.why(T.judge(ps, D)), /沒推精華/);
// 英文、圖文、IG 不算
ps = T.posts([row(D, 'The S&P 500 fell', 50000), Object.assign(row(D, '圖文', 50000), { type: 'post' }), Object.assign(row(D, '別的平台', 50000), { platform: 'instagram' })], 'reach');
assert.strictEqual(T.judge(ps, D), null, '只算 FB 中文短影音');
// table.json 的格式
const tr = { platform: 'facebook', type: 'video', lang: 'zh', date: P, title: '影片', views_now: 100, fb: { reach: 80, follows: 1 }, watch: { pct: 40 }, clip: 2 };
assert.deepStrictEqual(T.posts([tr], 'table')[0], { date: P, title: '影片', views: 100, reach: 80, pct: 40, follows: 1, clip: true });
// 寫稿 routine
const adv = T.routineAdvice([T.judge(T.posts(low, 'reach'), D), null]);
assert.match(adv, /^流量警示：1\/2（三） 2\+8 都沒起來/); assert.match(adv, /換方向/); assert.match(adv, /沒起來的：/); assert.match(adv, /"alert"/);
assert.match(T.routineAdvice([{ day: D, low: false, best: { views: 9000 } }]), /^流量警示：沒有/);
// 私訊稿
const msg = T.message(T.judge(T.posts(low, 'reach'), D), T.posts(low, 'reach'), null);
assert.match(msg, /^⚠️ 1\/2（三）2 支影片＋8 支精華都沒起來/); assert.match(msg, /至少一支破 3,000 次/);
console.log('test_traffic_alert 通過');
