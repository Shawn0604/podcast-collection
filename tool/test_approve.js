// 一鍵同意（tool/approve_rule.js）的測試：用真的 playbook 複製一份到暫存資料夾，不連網路。node tool/test_approve.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'approve-'));
process.env.PLAYBOOK = path.join(tmp, 'playbook.md');
process.env.PROPOSALS = path.join(tmp, 'proposals.json');
// 用真的 playbook，但先把線上正在跑的實驗清掉（測試從「沒有實驗在跑」開始；2026-12-02 R8 開始後〈進行中的實驗〉不是空的，這個測試就失敗）
fs.writeFileSync(process.env.PLAYBOOK, fs.readFileSync(path.join(__dirname, '..', 'routine', 'playbook-shorts.md'), 'utf8').replace(/\r\n/g, '\n')
  .replace(/^(\|\s*R\d+\s*\|[^|]*\|\s*)測試中(\s*\|)/gm, '$1觀察中$2')
  .replace(/(## 進行中的實驗\n\n)[\s\S]*?(\n## )/, '$1（目前沒有）\n$2'));
fs.writeFileSync(process.env.PROPOSALS, JSON.stringify({ proposals: [
  { id: '2026-12-07-1', rule: 'R2', from: '觀察中', to: '測試中', reason: '研究員兩週都看到', experiment: '單數日用「人名＋職稱：原話」標題，雙數日照舊', status: 'pending' },
  { id: '2026-12-07-2', rule: 'R5', from: '觀察中', to: '採用', reason: '圖文中位數 3 次', status: 'pending' },
  { id: '2026-12-07-3', rule: 'R3', from: '採用', to: '不採用', reason: '狀態對不上', status: 'pending' },
  { id: '2026-12-07-4', rule: 'R99', from: '觀察中', to: '採用', status: 'pending' },
] }));
const A = require('./approve_rule');
const now = Date.parse('2026-12-07T03:00:00Z');
const pb = () => fs.readFileSync(process.env.PLAYBOOK, 'utf8');
const status = r => (pb().match(new RegExp('^\\|\\s*' + r + '\\s*\\|[^|]*\\|\\s*(\\S+)\\s*\\|', 'm')) || [])[1];

// 同意：R2 觀察中 → 測試中，實驗寫進〈進行中的實驗〉，改動紀錄加一行
let r = A.apply('2026-12-07-1', 'approve', now);
assert.ok(r.ok && r.changed && /R2 從「觀察中」改成「測試中」，明天寫稿開始照實驗做/.test(r.msg), r.msg);
assert.strictEqual(status('R2'), '測試中');
assert.ok(/## 進行中的實驗\n\n- R2：單數日用「人名＋職稱：原話」標題，雙數日照舊（2026-12-07 開始/.test(pb().replace(/\r\n/g, '\n')), pb());
assert.ok(!/（目前沒有）/.test(pb()));
assert.ok(/\| 2026-12-07 \| R2：觀察中 → 測試中（研究員兩週都看到） \| 使用者在 Telegram 同意 \|/.test(pb()));
// 同一條再按一次：不改
r = A.apply('2026-12-07-1', 'approve', now);
assert.ok(!r.ok && /已經處理過了（同意）/.test(r.msg));
// 不同意：狀態不變、記一筆
r = A.apply('2026-12-07-2', 'reject', now);
assert.ok(r.ok && /R5 維持「觀察中」/.test(r.msg));
assert.strictEqual(status('R5'), '觀察中');
assert.ok(/R5：建議 觀察中 → 採用，使用者不要/.test(pb()));
// 狀態對不上、規則不存在、格式不對：都不改
const before = pb();
assert.ok(/現在是「觀察中」，不是建議裡的「採用」/.test(A.apply('2026-12-07-3', 'approve', now).msg));
assert.ok(/不在 playbook 裡/.test(A.apply('2026-12-07-4', 'approve', now).msg));
assert.ok(/格式不對/.test(A.apply('../x', 'approve', now).msg));
assert.ok(/格式不對/.test(A.apply('2026-12-07-1', 'delete', now).msg));
assert.ok(/找不到/.test(A.apply('2026-12-08-1', 'approve', now).msg));
assert.strictEqual(pb(), before, '沒改的情況 playbook 一個字都不動');
// 測試中 → 採用：從〈進行中的實驗〉拿掉，回到「目前沒有」
const db = JSON.parse(fs.readFileSync(process.env.PROPOSALS, 'utf8'));
db.proposals.push({ id: '2026-12-21-1', rule: 'R2', from: '測試中', to: '採用', reason: '中位數高 35%', status: 'pending' });
fs.writeFileSync(process.env.PROPOSALS, JSON.stringify(db));
r = A.apply('2026-12-21-1', 'approve', now);
assert.strictEqual(status('R2'), '採用');
assert.ok(/## 進行中的實驗\n\n（目前沒有）/.test(pb().replace(/\r\n/g, '\n')), pb());
assert.ok(/明天寫稿開始照做/.test(r.msg));
// 其他規則、其他段落沒被動到
assert.strictEqual(status('R1'), '採用'); assert.strictEqual(status('R4'), '觀察中');
assert.ok(/## 調整週期/.test(pb()) && /\| R1 \|/.test(pb()));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('all approve tests passed');
