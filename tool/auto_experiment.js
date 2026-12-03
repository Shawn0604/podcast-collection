#!/usr/bin/env node
// 寫稿實驗自動開始（使用者 2026-11-28：要靠 AI 不斷迭代；寫稿類自動，網站和要使用者做的等使用者按）。見 docs/growth-system.md。
// 週一週報最後一步跑（routine/monday-report-prompt.txt）。規則：
//   1. 一次只試一個：playbook 已經有「測試中」的規則 → 不動
//   2. 量得準才開始：至少 5 支短影音有發出後 24 小時的觀看（data/learning/table.json 的 coverage.shorts_with_24h）
//   3. 從 research/growth-plan.json 還沒開始的寫稿計畫挑一個：成長清單分數（ice 三個數相乘÷100）高的先；沒有 ice 的照效果高 > 中 > 低，同樣就照計畫的順序
//   4. 寫了 after 的，要等那一項結束（不是提案、執行中、看效果中）才能開始（2026-12-03：同一個地方兩個實驗會混在一起）
//   開始的方式和後台按「開始執行」一樣（tool/plan_action.js），改動紀錄寫「自動開始」；使用者隨時可以在後台或 Telegram 按停止
//   node tool/auto_experiment.js        印出一行結果（週報直接引用）
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('./plan_action');
const root = path.join(__dirname, '..');
const MIN_SHORTS = 5;

// 成長清單分數（後台〈研究〉也用同一個算法）：[追蹤影響, 把握, 容易] 相乘÷100，0–10；沒打分數的照效果給 高 5／中 3／低 1
const score = x => Array.isArray(x.ice) && x.ice.length === 3 ? Math.round(x.ice.reduce((m, v) => m * (Number(v) || 0), 1) / 10) / 10 : ({ 高: 5, 中: 3, 低: 1 }[x.impact] || 0);
function waiting(x, items) {
  if (!x.after) return false;
  const dep = (items || []).find(y => y.id === x.after);
  return !!dep && ['proposed', 'running', 'measuring'].includes(dep.status);
}
function queue(items) {
  return (items || []).map((x, i) => [x, i]).filter(([x]) => x.type === 'content' && x.status === 'proposed' && !waiting(x, items))
    .sort((a, b) => (score(b[0]) - score(a[0])) || a[1] - b[1]).map(([x]) => x);
}
const pick = items => queue(items)[0] || null;

function run(now) {
  const busy = P.testing();
  if (busy.length) return { started: false, msg: '寫稿實驗：' + busy.join('、') + ' 還在試，一次只試一個' };
  let cov = 0;
  try { cov = JSON.parse(fs.readFileSync(process.env.LEARNING_TABLE || path.join(root, 'data', 'learning', 'table.json'), 'utf8')).coverage.shorts_with_24h || 0; } catch (e) { /* 還沒有表 */ }
  if (cov < MIN_SHORTS) return { started: false, msg: '寫稿實驗：還在量（' + cov + '／' + MIN_SHORTS + ' 支短影音有 24 小時觀看），量夠了才自動開始' };
  const db = JSON.parse(fs.readFileSync(process.env.GROWTH_PLAN || path.join(root, 'research', 'growth-plan.json'), 'utf8'));
  const q = queue(db.items), skipped = [];
  if (!q.length) return { started: false, msg: '寫稿實驗：沒有排隊中的寫稿計畫' };
  for (const it of q) {
    try { const r = P.act(it.id, 'start', now, { by: 'auto' }); if (r.ok) return { started: true, id: it.id, msg: r.msg + (skipped.length ? '（跳過：' + skipped.join('；') + '）' : '') }; skipped.push(it.id + ' ' + r.msg); }
    catch (e) { skipped.push(it.id + ' ' + e.message); }  // 這一項寫錯了（例如規則不存在）：跳過，下一個
  }
  return { started: false, msg: '寫稿實驗：排隊的都開始不了（' + skipped.join('；') + '）' };
}

if (require.main === module) {
  // 結果也存一份給後台〈研究〉的「每週一自動執行」看（research/growth/auto.json，週報一起 commit）
  const save = r => fs.writeFileSync(process.env.AUTO_LOG || path.join(root, 'research', 'growth', 'auto.json'), JSON.stringify({ at: new Date().toISOString(), ...r }, null, 1) + '\n');
  try { const r = run(); console.log(r.msg); save(r); } catch (e) { console.error('寫稿實驗沒有自動開始：' + e.message); save({ started: false, msg: '寫稿實驗沒有自動開始：' + e.message }); process.exit(1); }
}
module.exports = { run, pick, queue, score, waiting, MIN_SHORTS };
