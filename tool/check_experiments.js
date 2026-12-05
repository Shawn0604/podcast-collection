#!/usr/bin/env node
// 自動實驗的結果只能由程式寫（2026-12-05 使用者：「很像是直接寫死的」「去參考其他別人的成熟產品」；Statsig、Eppo 的結果都只由統計程式產生，人做的決定另外記原因和快照）
// 檢查 research/experiments.json：
// - 每一筆結果都要標誰決定的：formula（公式判定）、rule（規則自動拿掉）、user（你決定，只能用 node tool/experiments.js --decide 寫，要有原話和當下的快照）
// - 公式判定的要有開始前鎖住的規則（protocol）；正在測的沒有 protocol 只提醒（12/5 以前開始的，第一次每晚重算時補存）
// 用法：node tool/check_experiments.js [檔案]；docs.yml 推上 main 時跑，每晚 tool/experiments.js 也會檢查一次、有問題私訊
'use strict';
const fs = require('fs');
const path = require('path');
const X = require('./experiments');

const f = process.argv[2] || path.join(__dirname, '..', 'research', 'experiments.json');
const db = JSON.parse(fs.readFileSync(f, 'utf8'));
const errs = [], warns = [];
for (const e of db.items || []) {
  errs.push(...X.resultProblems(e));
  if (e.status === 'running' && e.kind !== 'observe' && !e.protocol) warns.push(e.id + ' 正在測但還沒有鎖住的規則（下一次每晚重算會補存）');
  if (e.status === 'running' && e.protocol && e.kind !== 'observe' && (e.metric !== e.protocol.metric || e.min_n !== e.protocol.min_n || e.max_n !== e.protocol.max_n))
    errs.push(e.id + ' 開始後改了規則（metric／min_n／max_n 和開始前鎖住的不一樣）：要改就拿掉重排一個新的實驗');
}
for (const w of warns) console.log('WARN ' + w);
for (const x of errs) console.log('ERROR ' + x);
if (errs.length) process.exit(1);
console.log('check_experiments：' + (db.items || []).length + ' 筆都沒問題');
