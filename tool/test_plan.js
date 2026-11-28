// 成長計畫「開始執行」（tool/plan_action.js）的測試：用真的 playbook 複製一份，不連網路。node tool/test_plan.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
process.env.PLAYBOOK = path.join(tmp, 'playbook.md');
process.env.GROWTH_PLAN = path.join(tmp, 'plan.json');
fs.copyFileSync(path.join(__dirname, '..', 'routine', 'playbook-shorts.md'), process.env.PLAYBOOK);
const base = { why: '研究員兩週都看到', metric: 'FB 短影音 24 小時觀看中位數', baseline: '194', target: '300', impact: '高', effort: '低', status: 'proposed', created: '2026-11-30' };
fs.writeFileSync(process.env.GROWTH_PLAN, JSON.stringify({ items: [
  { ...base, id: 'G-2026-11-30-1', title: '標題改用人名＋原話', type: 'content', rule: 'R2', experiment: '單數日用「人名＋職稱：原話」，雙數日照舊' },
  { ...base, id: 'G-2026-11-30-2', title: '英文版做生活價格題', type: 'content', rule_text: '英文版每週二、四做生活裡的價格題', experiment: '週二、四做價格題，其他天照舊' },
  { ...base, id: 'G-2026-11-30-3', title: '短影音落地頁加訂閱按鈕', type: 'build', task: '在 /v/日期/ 頁面第一屏加訂閱按鈕' },
  { ...base, id: 'G-2026-11-30-4', title: '粉專簡介加訂閱連結', type: 'manual', steps: ['打開粉專', '編輯簡介', '貼上 https://fiveminute.today/?src=facebook_page'] },
  { ...base, id: 'G-2026-11-30-5', title: '不存在的規則', type: 'content', rule: 'R99', experiment: 'x' },
] }));
const P = require('./plan_action');
const now = Date.parse('2026-11-30T03:00:00Z');
const plan = () => JSON.parse(fs.readFileSync(process.env.GROWTH_PLAN, 'utf8')).items;
const pb = () => fs.readFileSync(process.env.PLAYBOOK, 'utf8').replace(/\r\n/g, '\n');
const status = r => (pb().match(new RegExp('^\\|\\s*' + r + '\\s*\\|[^|]*\\|\\s*(\\S+)\\s*\\|', 'm')) || [])[1];

// 寫稿規則（已有的 R2）：改成測試中、寫進實驗、14 天後看
let r = P.act('G-2026-11-30-1', 'start', now);
assert.ok(r.ok && /R2 改成測試中，明天寫稿就照做，12\/14 看效果/.test(r.msg), r.msg);
assert.strictEqual(status('R2'), '測試中');
assert.ok(/- R2：單數日用「人名＋職稱：原話」，雙數日照舊（2026-11-30 開始.*成長計畫 G-2026-11-30-1）/.test(pb()));
assert.ok(/\| 2026-11-30 \| R2：改成測試中（成長計畫 G-2026-11-30-1「標題改用人名＋原話」） \| 使用者按「開始執行」 \|/.test(pb()));
assert.deepStrictEqual([plan()[0].status, plan()[0].check_on], ['measuring', '2026-12-14']);
// 再按一次：不改
assert.ok(/已經做完、在看效果了/.test(P.act('G-2026-11-30-1', 'start', now).msg));
// 寫稿規則（新的）：加一列（下一個編號，playbook 有新規則時會變），兩個實驗都在
const NEXT = 'R' + (Math.max(...[...pb().matchAll(/^\|\s*R(\d+)\s*\|/gm)].map(x => +x[1])) + 1);
r = P.act('G-2026-11-30-2', 'start', now);
assert.ok(r.ok && new RegExp(NEXT + ' 改成測試中').test(r.msg), r.msg);
assert.ok(new RegExp('^\\| ' + NEXT + ' \\| 英文版每週二、四做生活裡的價格題 \\| 測試中 \\| 2026-11-30 成長計畫 G-2026-11-30-2', 'm').test(pb()), pb());
assert.ok(/- R2：/.test(pb()) && new RegExp('- ' + NEXT + '：週二、四做價格題').test(pb()));
// 程式：叫 Claude（fire），狀態執行中；做完 → 看效果
r = P.act('G-2026-11-30-3', 'start', now);
assert.ok(r.ok && r.fire && /雲端的 Claude 接手做/.test(r.msg));
assert.strictEqual(plan()[2].status, 'running');
r = P.act('G-2026-11-30-3', 'done', now);
assert.ok(r.ok && plan()[2].status === 'measuring' && /12\/14 看效果/.test(r.msg));
// 你要做的：回傳步驟；不做 → dropped
r = P.act('G-2026-11-30-4', 'start', now);
assert.strictEqual(r.steps, '1. 打開粉專\n2. 編輯簡介\n3. 貼上 https://fiveminute.today/?src=facebook_page');
r = P.act('G-2026-11-30-4', 'drop', now);
assert.ok(r.ok && plan()[3].status === 'dropped');
// 規則不存在：丟錯（workflow 會失敗、私訊出錯，計畫不變）
const before = JSON.stringify(plan()[4]);
assert.throws(() => P.act('G-2026-11-30-5', 'start', now), /R99 不在 playbook 裡/);
assert.strictEqual(JSON.stringify(plan()[4]), before);
// 格式不對、找不到
assert.ok(/格式不對/.test(P.act('../x', 'start', now).msg));
assert.ok(/格式不對/.test(P.act('G-2026-11-30-1', 'rm', now).msg));
assert.ok(/找不到/.test(P.act('G-2026-12-01-1', 'start', now).msg));
// 其他規則、段落沒被動到
assert.strictEqual(status('R1'), '採用'); assert.strictEqual(status('R3'), '觀察中');
assert.ok(/## 調整週期/.test(pb()));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('all plan tests passed');
