// 起號成長排行的測試（tool/growth_rank.js）。node tool/test_growth_rank.js
'use strict';
const assert = require('assert');
const { rank } = require('./growth_rank');
const s = (date, followers) => ({ date, followers, source: 't' });
const out = rank({ accounts: [
  { name: '實測', peer: true, snapshots: [s('2026-11-27', 1000), s('2026-12-02', 2000)] },          // 5 天 +1000 → 每天 +200
  { name: '估計', peer: true, started: '2026-11-25', snapshots: [s('2026-12-05', 1000)] },          // 10 天 1000 → 每天 +100
  { name: '太近', peer: true, started: '2026-11-01', snapshots: [s('2026-12-03', 900), s('2026-12-05', 1000)] },   // 相隔不到 5 天 → 用估計 1000 ÷ 34
  { name: '老帳號', peer: true, started: '2020-01-01', snapshots: [s('2026-11-01', 90000), s('2026-12-01', 99000)] },   // 每天 +300 但不算起號不久
  { name: '不同類', peer: false, snapshots: [s('2026-11-27', 0), s('2026-12-02', 5000)] },
  { name: '沒數字', peer: true, snapshots: [] },
  { name: '我們', peer: true, ours: true, snapshots: [s('2026-11-30', 36), s('2026-12-05', 152)] },
  { name: '太舊', peer: true, snapshots: [s('2026-10-01', 10), s('2026-10-20', 500)] },        // 35 天外的不算實測，也沒有開始日期 → 沒有每天增加
] }, '2026-12-05');
const by = n => out.rows.find(r => r.name === n);
assert.deepStrictEqual(out.rows.filter(r => r.rank).map(r => [r.name, r.rank, r.per_day, r.basis]), [['實測', 1, 200, 'measured'], ['估計', 2, 100, 'estimated'], ['太近', 3, 29.4, 'estimated']]);
assert.deepStrictEqual(out.learn, ['實測', '估計', '太近'], '前 3 名是學習對象');
assert.ok(!by('老帳號').eligible && by('老帳號').per_day === 300 && !by('老帳號').young, '老帳號不排名');
assert.ok(!by('不同類').eligible, '不同類不排名');
assert.ok(!by('我們').rank && by('我們').per_day === 23.2 && out.rows[out.rows.length - 1].name === '我們', '我們只當對照、放最後');
assert.ok(by('太舊').per_day === null && by('太舊').basis === 'none', '35 天前的紀錄不算實測');
assert.deepStrictEqual(out.missing, ['沒數字', '太舊'], '算不出每天增加的（沒記過、或紀錄太舊）：這次要記追蹤數');
assert.strictEqual(by('實測').growth30, 6000);
assert.deepStrictEqual(rank(null, '2026-12-05').rows, [], '沒有名單不會壞');
// 正式名單讀得進來、每一筆紀錄都有出處
const real = require('../research/growth-watch.json');
for (const a of real.accounts) for (const x of a.snapshots || []) assert.ok(x.source && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(x.followers), a.name + ' 的紀錄要有日期、追蹤數、出處');
assert.ok(rank(real, '2026-12-05').rows.length === real.accounts.length);
console.log('test_growth_rank 通過');
