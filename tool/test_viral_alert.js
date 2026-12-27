// 爆量提醒（tool/viral_alert.js，成長清單 G-2026-12-25-1）：哪幾支要提醒、同一支只提醒一次、私訊稿
//   node tool/test_viral_alert.js
'use strict';
const assert = require('assert');
const V = require('./viral_alert');
const T = '2030-01-03';
const row = (item, date, title, reach, more) => Object.assign({ kind: 'post', platform: 'facebook', type: 'video', item, date, title, url: 'https://fb/' + item, value: reach * 1.3, extra: Object.assign({ reach }, more || {}) }, {});
const rows = { fetched_at: 'x', rows: [
  row('a', T, '景碩再砸 146.5 億元擴產', 43542, { likes: 900, follows: 155 }),
  row('b', '2030-01-02', '美元 11 年來最強', 21915),
  row('c', '2030-01-02', '歐盟逆差創紀錄', 4999),                   // 沒到 5,000
  row('d', '2029-12-31', '三天前的爆量影片', 90000),                  // 超過 3 天
  row('e', T, 'The dollar is having its best year', 50000),          // 英文
  Object.assign(row('f', T, '圖文貼文', 50000), { type: 'post' }),     // 不是影片
  Object.assign(row('g', T, '別的平台', 50000), { platform: 'instagram' }),
  { kind: 'audience', platform: 'facebook', item: T, date: T, value: 498 },
] };
let xs = V.pick(rows, {}, T);
assert.deepStrictEqual(xs.map(r => r.item), ['a', 'b'], '最近 3 天、FB 中文影片、≥ 5,000，看到的人多的在前');
assert.deepStrictEqual(V.pick(rows.rows, {}, T).map(r => r.item), ['a', 'b'], '直接給陣列也可以');
assert.deepStrictEqual(V.pick(rows, { a: { date: T } }, T).map(r => r.item), ['b'], '提醒過的不再提醒');
const msg = V.message(xs);
assert.match(msg, /^FB 有 2 支影片爆量了/);
assert.match(msg, /43,542 人看到、900 個讚、已帶來 155 位追蹤/);
assert.match(msg, /https:\/\/fb\/a/);
assert.match(msg, /後台首頁〈要你處理〉按「做完了」/);
assert.match(msg, /content_calendar/);
assert.ok(require('fs').readFileSync(__dirname + '/../site/admin/index.html', 'utf8').includes('INVITE_REACH = ' + V.MIN_REACH + ','), '首頁的門檻要和提醒一樣');
assert.match(V.message(xs.slice(0, 1)), /^FB 有一支影片爆量了/);
console.log('test_viral_alert 通過');
