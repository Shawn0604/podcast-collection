// 後台〈策略〉（使用者 2026-12-27：「後台記得也要說目前的策略 以前的策略 等等」）：research/strategy.json 換策略時容易漏改，這裡擋。node tool/test_strategy.js（docs.yml 會跑）
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), s = JSON.parse(fs.readFileSync(path.join(root, 'research', 'strategy.json'), 'utf8'));
const T = /^\d{4}-\d\d-\d\d \d\d$/, ms = t => Date.parse(t.replace(' ', 'T') + ':00:00Z');

for (const k of ['from', 'name', 'line', 'check', 'judge']) assert.ok(s.now[k], 'now 少了 ' + k);
assert.ok(s.now.rules.length && s.now.why.length);
let next = s.now.from;
for (const p of s.past) {
  assert.ok(T.test(p.from) && T.test(p.to) && p.from < p.to, p.name + ' 的日期不對');
  assert.strictEqual(ms(next) - ms(p.to), 3600e3, p.name + ' 的結束時間和下一段接不起來（from、to 是台北「日期 時」，to 包含那個小時）');
  assert.ok(p.did && p.changed, p.name + ' 要寫 did、changed'); next = p.from;
}
for (const t of s.trials) assert.ok(t.name && t.what && /^\d{4}-\d\d-\d\d$/.test(t.check), '試驗要有名字、做法、看結果的日期');
const { _說明, ...shown } = s;
assert.ok(!/。/.test(JSON.stringify(shown)), '給 Shawn 看的文字不加句號');

// 現在的策略寫的支數和起始日要和檢查程式一樣
const src = fs.readFileSync(path.join(__dirname, 'check_short.js'), 'utf8');
if (s.now.name === '世界 × 台灣') {
  assert.ok(s.now.rules.some(x => x.includes('傍晚 ' + src.match(/LINK_MIN = (\d+)/)[1] + ' 支全部')), '支數和 check_short.js 的 LINK_MIN 不一樣');
  assert.strictEqual(s.now.from.slice(0, 10), src.match(/LINK_FROM = '([\d-]+)'/)[1]);
}

// 成績算得出來：每一支只算在一段時期
const r = require('./quality').strategy(root);
for (const p of r.past) assert.ok(p.score.n > 0 && p.score.views != null, p.name + ' 沒有成績');
assert.ok(r.now.score.n >= 0 && r.now.compare, '現在的成績對照沒算出來');
console.log('策略測試通過：' + r.past.map(p => p.name + ' ' + p.score.n + ' 支、中位 ' + p.score.views + '、破 5,000 ' + p.score.hits + '、追蹤 ' + p.score.follows).join('｜'));
