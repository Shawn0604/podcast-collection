// 成長計畫「開始執行」（tool/plan_action.js）的測試：用真的 playbook 複製一份，不連網路。node tool/test_plan.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
process.env.PLAYBOOK = path.join(tmp, 'playbook.md');
process.env.GROWTH_PLAN = path.join(tmp, 'plan.json');
// 用真的 playbook，但先把線上正在跑的實驗清掉（測試從「沒有實驗在跑」開始；2026-12-02 R8 開始後這個測試就因為「一次只試一個」失敗）
fs.writeFileSync(process.env.PLAYBOOK, fs.readFileSync(path.join(__dirname, '..', 'routine', 'playbook-shorts.md'), 'utf8').replace(/\r\n/g, '\n')
  .replace(/^(\|\s*R\d+\s*\|[^|]*\|\s*)測試中(\s*\|)/gm, '$1觀察中$2')
  .replace(/(## 進行中的實驗\n\n)[\s\S]*?(\n## )/, '$1（目前沒有）\n$2'));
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
// 一次只試一個：R2 還在試，第二個寫稿計畫不能開始
r = P.act('G-2026-11-30-2', 'start', now);
assert.ok(!r.ok && /已經有一個寫稿實驗在跑（R2）/.test(r.msg), r.msg);
assert.strictEqual(plan()[1].status, 'proposed');
// 停止：R2 改回開始前的「觀察中」，實驗拿掉
r = P.act('G-2026-11-30-1', 'drop', now);
assert.ok(r.ok && /停止「標題改用人名＋原話」：R2 改回觀察中/.test(r.msg), r.msg);
assert.strictEqual(status('R2'), '觀察中');
assert.ok(/## 進行中的實驗\n\n（目前沒有）/.test(pb()), pb());
assert.ok(/R2：測試中 → 觀察中（停止成長計畫 G-2026-11-30-1.*\| 使用者按「停止」 \|/.test(pb()));
assert.deepStrictEqual([plan()[0].status, plan()[0].outcome], ['dropped', 'stopped']);
// 寫稿規則（新的）：自動開始，加一列（下一個編號），改動紀錄寫自動
const NEXT = 'R' + (Math.max(...[...pb().matchAll(/^\|\s*R(\d+)\s*\|/gm)].map(x => +x[1])) + 1);
r = P.act('G-2026-11-30-2', 'start', now, { by: 'auto' });
assert.ok(r.ok && new RegExp('自動開始寫稿實驗「英文版做生活價格題」：' + NEXT + ' 改成測試中').test(r.msg), r.msg);
assert.ok(new RegExp('^\| ' + NEXT + ' \| 英文版每週二、四做生活裡的價格題 \| 測試中 \| 2026-11-30 成長計畫 G-2026-11-30-2', 'm').test(pb()), pb());
assert.ok(/自動開始（使用者 2026-11-28 同意寫稿實驗自動跑） \|/.test(pb()));
assert.deepStrictEqual([plan()[1].rule_prev, plan()[1].started_by], ['new', 'auto']);
// 結束：還沒在看效果的不能結束；結果只能是三種
assert.ok(/結果只能是/.test(P.act('G-2026-11-30-2', 'close', now, { outcome: 'great' }).msg));
assert.ok(/不在看效果/.test(P.act('G-2026-11-30-3', 'close', now, { outcome: 'worked' }).msg));
// 變差：新規則 → 不採用，實驗拿掉
r = P.act('G-2026-11-30-2', 'close', now, { outcome: 'worse', result: '24 小時中位數 150 → 110（n=5 對 6）' });
assert.ok(r.ok && /變差：24 小時中位數 150 → 110.*（R\d+ → 不採用）/.test(r.msg), r.msg);
assert.strictEqual(status(NEXT), '不採用');
assert.deepStrictEqual([plan()[1].status, plan()[1].outcome], ['done', 'worse']);
assert.ok(/（目前沒有）/.test(pb()));
// 有效 → 採用（用一個新的寫稿計畫試）
const db = JSON.parse(fs.readFileSync(process.env.GROWTH_PLAN, 'utf8'));
db.items.push({ ...base, id: 'G-2026-11-30-6', title: '價格題 B', type: 'content', rule: 'R3', experiment: '週二做價格題', impact: '中' },
  { ...base, id: 'G-2026-11-30-7', title: '低效果的', type: 'content', rule: 'R4', experiment: 'x', impact: '低' },
  { ...base, id: 'G-2026-11-30-8', title: '高效果的', type: 'content', rule: 'R6', experiment: 'y', impact: '高' });
fs.writeFileSync(process.env.GROWTH_PLAN, JSON.stringify(db));
r = P.act('G-2026-11-30-6', 'start', now);
r = P.act('G-2026-11-30-6', 'close', now, { outcome: 'worked', result: '中位數 +35%' });
assert.ok(r.ok && /有效.*R3 → 採用/.test(r.msg) && status('R3') === '採用', r.msg);

// 自動開始（tool/auto_experiment.js）：量不夠不開始、有實驗在跑不開始、挑效果高的
const A = require('./auto_experiment');
process.env.LEARNING_TABLE = path.join(tmp, 'table.json');
fs.writeFileSync(process.env.LEARNING_TABLE, JSON.stringify({ coverage: { shorts_with_24h: 3 } }));
let a = A.run(now);
assert.ok(!a.started && /還在量（3／5/.test(a.msg), a.msg);
fs.writeFileSync(process.env.LEARNING_TABLE, JSON.stringify({ coverage: { shorts_with_24h: 6 } }));
a = A.run(now);
assert.ok(a.started && a.id === 'G-2026-11-30-8' && /自動開始寫稿實驗「高效果的」：R6.*跳過：G-2026-11-30-5 規則 R99 不在 playbook 裡/.test(a.msg), a.msg);  // 寫錯的那一項跳過
a = A.run(now);
assert.ok(!a.started && /R6 還在試，一次只試一個/.test(a.msg), a.msg);
assert.strictEqual(A.pick([{ type: 'build', status: 'proposed' }, { id: 'x', type: 'content', status: 'measuring' }]), null);
// 成長清單（2026-12-03）：分數高的先；after 那一項還沒結束就先不開始；沒打分數的照效果
assert.strictEqual(A.score({ ice: [8, 6, 9] }), 4.3);
assert.strictEqual(A.score({ impact: '高' }), 5);
const q = [{ id: 'a', type: 'content', status: 'proposed', ice: [3, 3, 3] }, { id: 'b', type: 'content', status: 'proposed', ice: [9, 9, 9], after: 'c' },
  { id: 'c', type: 'build', status: 'measuring' }, { id: 'd', type: 'content', status: 'proposed', ice: [6, 6, 6] }];
assert.deepStrictEqual(A.queue(q).map(x => x.id), ['d', 'a']);
q[2].status = 'done';
assert.deepStrictEqual(A.queue(q).map(x => x.id), ['b', 'd', 'a']);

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
assert.ok(P.act('G-2026-11-30-8', 'drop', now).ok);  // 先停掉自動開始的那個
const before = JSON.stringify(plan()[4]);
assert.throws(() => P.act('G-2026-11-30-5', 'start', now), /R99 不在 playbook 裡/);
assert.strictEqual(JSON.stringify(plan()[4]), before);
// 格式不對、找不到
assert.ok(/格式不對/.test(P.act('../x', 'start', now).msg));
assert.ok(/格式不對/.test(P.act('G-2026-11-30-1', 'rm', now).msg));
assert.ok(/找不到/.test(P.act('G-2026-12-01-1', 'start', now).msg));
// 其他規則、段落沒被動到
assert.strictEqual(status('R1'), '採用'); assert.strictEqual(status('R5'), '觀察中');
assert.ok(/## 調整週期/.test(pb()));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('all plan tests passed');
