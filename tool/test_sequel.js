// 爆款續集（tool/sequel.js）：門檻、同一支稿子的主影片和精華只算一次、做過就不再做、check_short 放行要指到真的稿子。
// 用假的日子和假的讀檔（不碰 repo 裡的稿子）
//   node tool/test_sequel.js
'use strict';
const assert = require('assert');
const S = require('./sequel');
const T = '2030-01-03', Y = '2030-01-02', P = '2030-01-01';
const short = (title, lines, extra) => Object.assign({ lang: 'zh', style: 'v6', title, scenes: lines.map(l => ({ lines: [l] })) }, extra || {});
const files = {
  ['issues/' + Y + '/short.json']: short('南韓 11 月出口翻倍', ['南韓昨天公布，11 月出口 1,216 億美元', '台灣 10 月出口，年增 58.9%']),
  ['issues/' + Y + '/b/short.json']: short('中油連 11 週凍漲', ['兩項加起來 5.5 元，沒有補貼的話']),
};
const read = f => files[f] || null;
const row = (date, title, reach, extra) => Object.assign({ platform: 'facebook', lang: 'zh', type: 'video', date, title, views_now: reach + 100, fb: { reach, follows: 3 } }, extra || {});

// 精華破 5,000 → 找到原稿（早上那支）
let rows = [row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 28683, { clip: 1 }), row(Y, '台灣 10 月出口，年增 58.9%', 7156, { clip: 2 })];
let list = S.pending(T, { rows, read });
assert.strictEqual(list.length, 1, '同一支稿子的兩支精華只算一個題目');
assert.strictEqual(list[0].key, Y + '|a');
assert.strictEqual(list[0].reach, 28683, '取觸及最高的那支');
assert.match(S.advice(list), /^續集：要做。1\/2 精華「南韓昨天公布/);
assert.match(S.advice(list), /"of":"2030-01-02\|a"/);

// 主影片用標題對到傍晚那支；兩個題目時觸及高的在前
rows = rows.concat([row(Y, '中油連 11 週凍漲', 9000, { short: Y + '/b' })]);
list = S.pending(T, { rows, read });
assert.deepStrictEqual(list.map(x => x.key), [Y + '|a', Y + '|b']);
assert.match(S.advice(list), /其他也起來的/);

// 門檻：4,999 不算；沒有觸及就看觀看
assert.strictEqual(S.pending(T, { rows: [row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 4999, { clip: 1 })], read }).length, 0);
assert.strictEqual(S.pending(T, { rows: [Object.assign(row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 0, { clip: 1 }), { fb: null, views_now: 6000 })], read }).length, 1);

// 超過 2 天、英文、IG、圖文都不算
const old = '2029-12-31';
files['issues/' + old + '/short.json'] = short('舊的', ['很久以前的一支影片講過的事']);
assert.strictEqual(S.pending(T, { rows: [row(old, '舊的', 50000, { short: old })], read }).length, 0, '超過 2 天');
assert.strictEqual(S.pending(T, { rows: [Object.assign(row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 50000, { clip: 1 }), { lang: 'en' })], read }).length, 0);
assert.strictEqual(S.pending(T, { rows: [Object.assign(row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 50000, { clip: 1 }), { platform: 'instagram' })], read }).length, 0);
assert.strictEqual(S.pending(T, { rows: [Object.assign(row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 50000, { clip: 1 }), { type: 'post' })], read }).length, 0);
// 對不到稿子（例如置頂的自我介紹片）不算
assert.strictEqual(S.pending(T, { rows: [row(Y, '第一次來？這裡是早上五分鐘', 50000)], read }).length, 0);

// 做過續集（最近 7 天有 self_review.sequel.of 指到它）就不再印
files['issues/' + T + '/b/short.json'] = short('台灣 11 月出口', ['台灣 11 月出口 600 億美元'], { self_review: { sequel: { of: Y + '|a', new: '台灣的數字' } } });
list = S.pending(T, { rows: [row(Y, '南韓昨天公布，11 月出口 1,216 億美元', 28683, { clip: 1 })], read });
assert.strictEqual(list.length, 0, '已經做過');
assert.match(S.advice(list), /^續集：沒有/);
delete files['issues/' + T + '/b/short.json'];

// check_short 放行用：of 要是「日期|a 或 b」、指到真的稿子、不能是未來或太久以前
assert.ok(S.validOf(Y + '|a', T, read));
assert.ok(S.validOf(Y + '|b', T, read));
assert.ok(!S.validOf(P + '|a', T, read), '那天沒有稿子');
assert.ok(!S.validOf(Y + '|c', T, read), '格式不對');
assert.ok(!S.validOf(Y, T, read), '沒寫早上或傍晚');
assert.ok(!S.validOf(Y + '|a', P, read), '不能接未來的稿子');
assert.ok(!S.validOf(Y + '|a', '2030-01-09', read), '太久以前');
console.log('test_sequel 通過');
