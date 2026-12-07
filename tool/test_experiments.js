#!/usr/bin/env node
// tool/experiments.js 的測試（不連網路、不動 repo 的檔案）：排班、3 秒留存、bootstrap 找得回已知的差、
// 自動決定與套用、分不出來留原本、寫稿沒照排的不算、觀察型不自動改、下一個自動開始、排了的日子不改
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exp-'));
const P = n => path.join(tmp, n);
Object.assign(process.env, { EXP_FILE: P('experiments.json'), EXP_LIVE: P('live.json'), LEARNING_TABLE: P('table.json'), ISSUES_DIR: P('issues'),
  HOOKS_FILE: P('hooks.json'), LOGIC_MD: P('short-logic.md'), EXP_NOTES: P('notes'), GROWTH_PLAN: P('plan.json'), PLAYBOOK: P('playbook.md') });
const X = require('./experiments');
const W = (f, o) => fs.writeFileSync(P(f), typeof o === 'string' ? o : JSON.stringify(o, null, 1));
const R = f => JSON.parse(fs.readFileSync(P(f), 'utf8'));

// 1. 排班：pattern 1 每天換、2 每兩天換；傍晚那支一定和早上相反
const e1 = { from: '2026-12-06', pattern: 1 }, e2 = { from: '2026-12-06', pattern: 2 };
assert.deepStrictEqual(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map(d => X.armsFor(e1, d)), [null, { a: 'B', b: 'A' }, { a: 'A', b: 'B' }, { a: 'B', b: 'A' }]);
assert.deepStrictEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'].map(d => X.armsFor(e2, d).a), ['B', 'B', 'A', 'A']);

// 2. 3 秒還在看：留存曲線照影片長度平均分
assert.strictEqual(X.hold3({ len_s: 10, ret: [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0] }), 70);
assert.strictEqual(Math.round(X.hold3({ len_s: 4, ret: [100, 50, 0] })), 25);
assert.strictEqual(X.hold3(null), null);

// 假資料：每天早上 a、傍晚 b 各一支，B 那支觀看是 A 的兩倍（加一點雜訊），留存一樣
const days = n => Array.from({ length: n }, (_, i) => X.addDays('2026-12-06', i));
function rows(n, fx, e) {
  const out = [];
  days(n).forEach((d, i) => {
    const ab = X.armsFor(e, d), base = 300 * (1 + (i % 3));
    for (const slot of ['a', 'b']) {
      const arm = ab[slot], noise = 1 + ((i * 7 + (slot === 'b' ? 3 : 0)) % 5 - 2) * 0.05;
      out.push({ platform: 'facebook', lang: 'zh', type: 'video', date: d, short: (slot === 'b' ? 'b/' : '') + d, weekday: new Date(d).getUTCDay(), age_h: 48,
        views_24h: Math.round(base * noise * (arm === 'B' ? fx : 1)), watch: { len_s: 60, ret: Array.from({ length: 41 }, (_, k) => 100 - k * 2) }, fb: { reach: 500, follows: 1 } });
    }
  });
  return out;
}
const days0 = e => { const o = {}; for (const d of days(20)) o[d] = X.armsFor(e, d); return o; };

// 3. bootstrap：B 是兩倍 → 機率接近 100%、倍數約 ×2；一樣 → 看不出來
const eA = { id: 'T', design: 'pair', unit: 'main', from: '2026-12-06', pattern: 1, arm_by: { type: 'days' } };
eA.days = days0(eA);
const ev = X.evaluate(eA, rows(8, 2, eA), 'views24');
assert.strictEqual(ev.n, 8);
assert.ok(ev.p >= 0.99, 'B 兩倍時 B 比較好的機率要很高：' + ev.p);
assert.ok(Math.abs(Math.exp(ev.d) - 2) < 0.15, '倍數要接近 2：' + ev.lift);
assert.strictEqual(X.label(ev), 'B 勝出');
const ev0 = X.evaluate(eA, rows(8, 1, eA), 'hold3');
assert.strictEqual(ev0.d, 0);
assert.strictEqual(X.label(ev0), '還看不出來');

// 3b. 兩個實驗同時跑：Q（每兩天換）是 ×3、P（每天換）沒有效果；量到第 5 天（四天一輪多一天）時，P 不能被 Q 帶偏
const Pe = { id: 'P', design: 'pair', unit: 'main', from: '2026-12-06', pattern: 1, arm_by: { type: 'days' }, status: 'running' };
const Qe = { id: 'Q', design: 'pair', unit: 'main', from: '2026-12-06', pattern: 2, arm_by: { type: 'days' }, status: 'running' };
Pe.days = days0(Pe); Qe.days = days0(Qe);
const both = [];
days(5).forEach((d, i) => { for (const slot of ['a', 'b']) both.push({ platform: 'facebook', lang: 'zh', type: 'video', date: d, short: (slot === 'b' ? 'b/' : '') + d, age_h: 48,
  views_24h: Math.round(400 * (1 + (i % 2) * 0.3) * (Qe.days[d][slot] === 'B' ? 3 : 1) * (slot === 'b' ? 1.02 : 1)) }); });
const naive = X.evaluate(Pe, both, 'views24'), adj = X.evaluate(Pe, both, 'views24', [Pe, Qe]);
assert.ok(Math.abs(Math.exp(naive.d) - 1) > 0.2, '沒扣掉時會被另一個實驗帶偏：' + naive.lift);
assert.ok(Math.abs(Math.exp(adj.d) - 1) < 0.05, '扣掉另一個實驗後要接近 ×1：' + adj.lift);
assert.strictEqual(adj.adjusted, true);
const adjQ = X.evaluate(Qe, both, 'views24', [Pe, Qe]);
assert.ok(Math.abs(Math.exp(adjQ.d) - 3) < 0.2, 'Q 自己的效果要找得回 ×3：' + adjQ.lift);

// 4. 整個流程：E1 B 勝出 → hooks 自動改 fixed、記修改紀錄、成長清單結案、通知；E9 接著自動開始（同一種輪法空出來了）
W('hooks.json', { from: '2026-12-03', even: 'direct', odd: 'cover' });
W('short-logic.md', '# 核心出片邏輯\n\n## 一、選題\n\n- 三關\n\n## 修改紀錄\n\n- 2026-12-05 建立\n');
W('playbook.md', '## 規則\n\n| 編號 | 規則 | 狀態 | 根據 |\n|---|---|---|---|\n| R2 | 人名：原話 | 觀察中 | x |\n\n## 進行中的實驗\n\n## 改動紀錄\n\n| 日期 | 改了什麼 | 誰同意 |\n|---|---|---|\n| 2026-11-28 | 建立 | 使用者 |\n');
W('plan.json', { items: [{ id: 'G-2026-12-02-3', type: 'build', title: '開頭', status: 'measuring', check_on: '2026-12-16' }, { id: 'G-2026-11-30-2', type: 'content', title: '人名', rule: 'R2', status: 'proposed' }] });
const E1 = { id: 'E1', plan: 'G-2026-12-02-3', title: '開頭', kind: 'visual', unit: 'main', arms: { A: '封面', B: '直接' }, set: { key: 'hook', A: 'cover', B: 'direct' },
  arm_by: { type: 'days' }, design: 'pair', pattern: 1, metric: 'views24', min_n: 5, max_n: 10, status: 'running', from: '2026-12-06',
  apply: { B: [{ json: 'tool/explainer/hooks.json', set: { fixed: 'direct' } }], A: [{ json: 'tool/explainer/hooks.json', set: { fixed: 'cover' } }] } };
E1.days = {}; for (const d of days(8)) E1.days[d] = X.armsFor(E1, d);
const E9 = { id: 'E9', plan: 'G-2026-11-30-2', title: '人名', kind: 'writing', unit: 'main', arms: { A: '原本', B: '人名' }, arm_by: { type: 'tag' }, verify: { field: 'head', re: '^[^：:]{2,8}[：:]' },
  design: 'pair', pattern: 1, metric: 'views24', min_n: 5, max_n: 12, instruction: '用人名', instruction_a: '照原本', apply: { B: [{ logic: '刊頭用人名：原話' }] }, status: 'queued', source: 'imitate' };
const E8 = { id: 'E8', title: '排隊', kind: 'writing', design: 'pair', pattern: 2, arms: { A: 'a', B: 'b' }, status: 'queued', source: 'imitate', min_n: 5, max_n: 12, metric: 'views24', arm_by: { type: 'tag' } };
W('experiments.json', { items: [E1, E9, E8] });
W('table.json', { rows: rows(8, 2, E1) });
const live = X.run({ date: '2026-12-14', now: Date.parse('2026-12-14T15:40:00Z') });
const db = R('experiments.json');
assert.strictEqual(db.items[0].status, 'decided');
assert.strictEqual(db.items[0].result.winner, 'B');
assert.deepStrictEqual(R('hooks.json'), { from: '2026-12-03', even: 'direct', odd: 'cover', fixed: 'direct', fixed_from: '2026-12-15' });
const logic = fs.readFileSync(P('short-logic.md'), 'utf8');
assert.ok(/- 2026-12-14 自動實驗 E1「開頭」B「直接」勝出：24 小時觀看 A \d+、B \d+，B 是 A 的 ×/.test(logic), '修改紀錄要有這次的決定和數字');
const plan = R('plan.json').items;
assert.strictEqual(plan[0].status, 'done'); assert.strictEqual(plan[0].outcome, 'worked'); assert.ok(/自動實驗/.test(plan[0].result));
// E9 用空出來的 pattern 1 自動開始，明天才開始排；E8（pattern 2）同時開始
assert.strictEqual(db.items[1].status, 'running'); assert.strictEqual(db.items[1].from, '2026-12-15');
assert.strictEqual(db.items[2].status, 'running');
assert.deepStrictEqual(db.items[1].days, { '2026-12-15': { a: 'B', b: 'A' } }, '只排今天、明天，今天還沒開始');
assert.strictEqual(plan[1].status, 'measuring'); assert.strictEqual(plan[1].started_by, 'auto');
assert.ok(/\| R2 \| 人名：原話 \| 測試中 \|/.test(fs.readFileSync(P('playbook.md'), 'utf8')), '寫稿實驗開始時 playbook 那條改成測試中');
assert.strictEqual(live.assign['2026-12-15'].a[0].instruction, '用人名');
assert.strictEqual(live.assign['2026-12-15'].b[0].instruction, '照原本');
const note = fs.readFileSync(P('notes/exp-2026-12-14.txt'), 'utf8');
assert.ok(/^✅ 「開頭」B「直接」勝出/.test(note) && /🧪 開始比「人名」/.test(note));
assert.strictEqual(X.hookFor('2026-12-16', 'a'), 'direct', '決定之後每一支都用 B');
assert.strictEqual(X.hookFor('2026-12-08', 'b'), E1.days['2026-12-08'].b === 'B' ? 'direct' : 'cover', '過去的日子照當天排的');

// 5. 排了的日子不改；寫稿沒照排的（排 B 刊頭卻沒有「人名：」）不算
const again = X.run({ date: '2026-12-15' });
assert.deepStrictEqual(R('experiments.json').items[1].days['2026-12-15'], { a: 'B', b: 'A' });
assert.ok(again.assign['2026-12-16']);
const sh = (d, slot, arm, head) => { const dir = path.join(P('issues'), d, slot === 'b' ? 'b' : ''); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify({ date: d, head, exp: { id: 'E9', arm } })); };
sh('2026-12-15', 'a', 'B', '黃仁勳：中國不是敵人'); sh('2026-12-15', 'b', 'A', '出口 1,216 億美元');
sh('2026-12-16', 'a', 'B', '出口又創新高'); sh('2026-12-16', 'b', 'A', '油價凍漲 11 週');
const e9 = R('experiments.json').items[1];
const tagRows = [['2026-12-15', 'a'], ['2026-12-15', 'b'], ['2026-12-16', 'a'], ['2026-12-16', 'b']].map(([d, s]) => ({ platform: 'facebook', lang: 'zh', type: 'video', date: d, short: (s === 'b' ? 'b/' : '') + d, views_24h: 100, age_h: 48 }));
assert.deepStrictEqual(tagRows.map(r => X.armOf(e9, r)), ['B', 'A', null, 'A'], '12/16 早上排 B 卻沒照做：不算');

// 6. 量到上限還分不出來 → 留原本（A 的設定），不加規則
W('hooks.json', { from: '2026-12-03', even: 'direct', odd: 'cover' });
const E5 = Object.assign({}, E1, { id: 'E5', plan: null, min_n: 3, max_n: 6 });
E5.days = {}; for (const d of days(8)) E5.days[d] = X.armsFor(E5, d);
W('experiments.json', { items: [E5] });
W('table.json', { rows: rows(8, 1, E5) });
X.run({ date: '2026-12-14' });
const r5 = R('experiments.json').items[0];
assert.strictEqual(r5.result.winner, 'none');
assert.strictEqual(R('hooks.json').fixed, 'cover', '分不出來就固定用原本的');

// 7. 觀察型（前後比）：期限到才結案，不自動改設定
W('hooks.json', { from: '2026-12-03', even: 'direct', odd: 'cover' });
const O = { id: 'O1', title: '前後', kind: 'observe', unit: 'main', arms: { A: '前', B: '後' }, arm_by: { type: 'period', split: '2026-12-09' }, design: 'group', metric: 'views24', from: '2026-12-06', until: '2026-12-13', status: 'running' };
W('experiments.json', { items: [O] });
W('table.json', { rows: rows(8, 1, E5) });
X.run({ date: '2026-12-12' });
assert.strictEqual(R('experiments.json').items[0].status, 'running', '還沒到期限');
X.run({ date: '2026-12-14' });
const ro = R('experiments.json').items[0];
assert.strictEqual(ro.status, 'decided'); assert.ok(/只當參考/.test(ro.result.text));
assert.strictEqual(R('hooks.json').fixed, undefined, '觀察型不改設定');

// 8. 下一個自動開始：自己那一種輪法被占、另一種空著就用另一種；改同一個地方（同一個 verify.field）的不同時跑；
//    verify 可以要 B 組「沒有」某些字（例：每週重算排的「不硬加台灣角度」）
const wq = (id, status, pattern, verify) => ({ id, title: id, kind: 'writing', unit: 'main', design: 'pair', pattern, status, arms: { A: 'a', B: 'b' }, verify, arm_by: { type: 'tag' }, metric: 'hold3', min_n: 5, max_n: 12, days: {}, source: 'imitate', from: status === 'running' ? '2026-12-10' : undefined });
W('experiments.json', { items: [wq('E20', 'running', 2, { field: 'first_line', re: '^你' }), wq('E21', 'queued', 2, { field: 'first_line', re: '^\D{12}' }),
  wq('E22', 'queued', 2, { field: 'title', re: '台灣', not: true }), wq('E23', 'queued', 2, { field: 'head', re: '：' })] });
W('table.json', { rows: [] });
X.run({ date: '2026-12-14' });
assert.deepStrictEqual(R('experiments.json').items.map(e => [e.id, e.status, e.pattern]), [['E20', 'running', 2], ['E21', 'queued', 2], ['E22', 'running', 1], ['E23', 'queued', 2]],
  'E21 和正在比的 E20 都改第一句：等；E22 用空著的 pattern 1；E23 兩種都占了：等');
assert.deepStrictEqual([X.verifies({ re: '台灣', not: true }, '美國降息'), X.verifies({ re: '台灣', not: true }, '台灣出口'), X.verifies({ re: 'etf', flags: 'i' }, '0050 ETF')], [true, false, true]);

// 9. 閉環（使用者 2026-12-05：「以企業的角度，用最高的標準把邏輯作閉環」）
// 9a. 執行率：照做、沒照做、做不到（有寫原因）、FB 數字裡沒有
const shw = (d, slot, j) => { const dir = path.join(P('issues'), d, slot === 'b' ? 'b' : ''); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify(Object.assign({ date: d }, j))); };
const fbRow = (d, slot, extra) => Object.assign({ platform: 'facebook', lang: 'zh', type: 'video', date: d, short: (slot === 'b' ? 'b/' : '') + d, age_h: 48, views_24h: 500, fb: { reach: 500, follows: 1 } }, extra || {});
const Ev = { id: 'E40', title: '開頭', kind: 'visual', unit: 'main', arms: { A: '封面', B: '直接' }, arm_by: { type: 'days' }, design: 'pair', pattern: 1, metric: 'views24', from: '2026-12-06', days: {} };
for (const d of days(4)) Ev.days[d] = X.armsFor(Ev, d);
const hv = X.health(Ev, [fbRow('2026-12-06', 'a'), fbRow('2026-12-06', 'b'), fbRow('2026-12-07', 'a')], '2026-12-10');
assert.deepStrictEqual([hv.due, hv.ok, hv.missing, hv.data_pct, hv.follow_pct], [8, 3, 5, 38, 100]);
const Ew = { id: 'E41', title: '人名', kind: 'writing', unit: 'main', arms: { A: '原本', B: '人名' }, arm_by: { type: 'tag' }, verify: { field: 'head', re: '^[^：:]{2,8}[：:]' }, design: 'pair', pattern: 2, metric: 'views24', from: '2026-12-06', days: {} };
for (const d of days(3)) Ew.days[d] = X.armsFor(Ew, d);   // 12/6、12/7 早上 B；12/8 早上 A
shw('2026-12-06', 'a', { head: '黃仁勳：中國不是敵人', exp: { id: 'E41', arm: 'B' } }); shw('2026-12-06', 'b', { head: '出口 1,216 億', exp: { id: 'E41', arm: 'A' } });
shw('2026-12-07', 'a', { head: '出口又創新高', exp: { id: 'E41', arm: 'B' } }); shw('2026-12-07', 'b', { head: '油價凍漲', exp: { id: 'E41', arm: 'A' } });
shw('2026-12-08', 'a', { head: '房貸利率', exp: { id: 'E41', arm: 'A' } }); shw('2026-12-08', 'b', { head: '油價', exp: { id: 'E41', arm: 'A', skip: '今天沒有名人原話' } });
const wrows = ['2026-12-06', '2026-12-07', '2026-12-08'].flatMap(d => [fbRow(d, 'a'), fbRow(d, 'b')]);
const hw = X.health(Ew, wrows, '2026-12-09');
assert.deepStrictEqual([hw.due, hw.ok, hw.not_followed, hw.skipped, hw.follow_pct], [6, 4, 1, 1, 67], JSON.stringify(hw));
assert.deepStrictEqual(hw.list.filter(x => x.state !== 'ok').map(x => [x.date, x.slot, x.state]), [['2026-12-07', 'a', 'not_followed'], ['2026-12-08', 'b', 'skipped']]);
// 每晚：沒照做的當晚私訊，同一支只提醒一次
W('experiments.json', { items: [Object.assign({}, Ew, { status: 'running', min_n: 5, max_n: 12, instruction: 'B', instruction_a: 'A' })] });
W('table.json', { rows: wrows });
const n1 = X.run({ date: '2026-12-09' });
assert.ok(n1.events.some(t => /^⚠️ 12\/7 早上那支沒照「人名」的 B 組做/.test(t)), JSON.stringify(n1.events));
assert.strictEqual(n1.running[0].health.follow_pct, 67);
assert.ok(!X.run({ date: '2026-12-09' }).events.some(t => /沒照/.test(t)), '同一支不重複提醒');

// 9b. 護欄：B 的觀看是兩倍，但每千位看到的人帶來的追蹤明顯比較少 → 不上線（追蹤是北極星）
W('short-logic.md', '# 核心出片邏輯\n\n## 修改紀錄\n\n- 2026-12-05 建立\n');
const Eg = Object.assign({}, E1, { id: 'E42', plan: null, apply: { B: [{ logic: '開頭直接開始' }] }, days: days0(E1) });
const grows = rows(8, 2, Eg).map(r => Object.assign(r, { fb: { reach: 500, follows: X.armsFor(Eg, r.date)[r.short.startsWith('b/') ? 'b' : 'a'] === 'B' ? 0 : 6 } }));
W('experiments.json', { items: [Eg] });
W('table.json', { rows: grows });
X.run({ date: '2026-12-14' });
const rg = R('experiments.json').items[0];
assert.deepStrictEqual([rg.status, rg.result.winner, rg.result.verify_on], ['decided', 'A', undefined]);
assert.ok(/追蹤是北極星，不上線/.test(rg.result.text), rg.result.text);
assert.ok(!/開頭直接開始/.test(fs.readFileSync(P('short-logic.md'), 'utf8').split('## 修改紀錄')[0]), '護欄擋下就不改出片邏輯');
// 追蹤一樣：照常上線，並排 14 天後驗收
W('experiments.json', { items: [Object.assign({}, Eg, { status: 'running', result: undefined })] });
W('table.json', { rows: rows(8, 2, Eg) });
X.run({ date: '2026-12-14' });
const rs = R('experiments.json').items[0];
assert.deepStrictEqual([rs.result.winner, rs.result.verify_on, !!rs.result.guard], ['B', '2026-12-31', true]);

// 9c. 上線後驗收：前後 14 天每千位看到的人帶來的追蹤 4 → 1（×0.25）→ 排「要不要改回原本」的 A/B 在待測試最前面
W('short-logic.md', '# 核心出片邏輯\n\n## 自動實驗採用的做法\n\n說明\n\n- 刊頭用人名：原話（2026-12-01 自動實驗 E43：…）\n\n## 修改紀錄\n\n- 2026-12-01 自動實驗 E43 …\n');
const Ed = { id: 'E43', title: '人名', kind: 'writing', unit: 'main', arms: { A: '刊頭寫事件', B: '刊頭人名：原話' }, arm_by: { type: 'tag' }, verify: { field: 'head', re: '^[^：:]{2,8}[：:]' },
  design: 'pair', pattern: 2, metric: 'views24', instruction: '寫人名', instruction_a: '寫事件', apply: { B: [{ logic: '刊頭用人名：原話' }] }, from: '2026-11-20', status: 'decided',
  result: { decided: '2026-12-01', winner: 'B', text: 'x', verify_on: '2026-12-18' } };
const span = (from, n, follows) => Array.from({ length: n }, (_, i) => fbRow(X.addDays(from, i), 'a', { fb: { reach: 1000, follows } }));
W('experiments.json', { items: [Ed, { id: 'E44', title: '待測試', kind: 'writing', design: 'pair', pattern: 2, status: 'queued', source: 'imitate', arms: { A: 'a', B: 'b' }, arm_by: { type: 'tag' }, metric: 'views24', min_n: 5, max_n: 12 }] });
W('table.json', { rows: span('2026-11-18', 14, 4).concat(span('2026-12-02', 14, 1)) });
const v1 = X.run({ date: '2026-12-18' });
const dv = R('experiments.json').items;
assert.deepStrictEqual(dv.map(e => e.id), ['E43', 'E45', 'E44'], '改回原本的 A/B 排在待測試最前面');
assert.deepStrictEqual([dv[0].result.verified.status, dv[0].result.verified.before, dv[0].result.verified.after, dv[0].result.verified.ratio, dv[0].result.verified.reverse], ['flag', 4, 1, 0.25, 'E45']);
const rv = dv[1];
assert.deepStrictEqual([rv.source, rv.source_exp, rv.metric, rv.arms.A, rv.arms.B, rv.instruction, rv.instruction_a, rv.verify.not, rv.apply.B], ['verify', 'E43', 'follow_rate', '現在的做法：刊頭人名：原話', '改回原本：刊頭寫事件', '寫事件', '寫人名', true, [{ logic_remove: 'E43' }]]);
assert.ok(v1.events.some(t => /^🔍⚠️ 驗收「人名」：上線 14 天，每千位看到的人帶來的追蹤 4 → 1（×0.25），掉超過兩成/.test(t)), JSON.stringify(v1.events));
assert.ok(/- 2026-12-18 上線後驗收 E43「人名」/.test(fs.readFileSync(P('short-logic.md'), 'utf8')));
assert.strictEqual(X.run({ date: '2026-12-19' }).events.filter(t => /驗收/.test(t)).length, 0, '驗收只做一次');
// 驗收通過：追蹤沒掉，不排改回原本
W('experiments.json', { items: [Object.assign({}, Ed, { result: { decided: '2026-12-01', winner: 'B', text: 'x', verify_on: '2026-12-18' } })] });
W('table.json', { rows: span('2026-11-18', 14, 2).concat(span('2026-12-02', 14, 2)) });
X.run({ date: '2026-12-18' });
const pv = R('experiments.json').items;
assert.deepStrictEqual([pv.length, pv[0].result.verified.status, pv[0].result.verified.ratio], [1, 'pass', 1]);
// 改回原本的 A/B 裡 B 贏了：出片邏輯裡 E43 加的那一條拿掉
const Erv = Object.assign({}, E1, { id: 'E46', plan: null, set: undefined, metric: 'views24', apply: { B: [{ logic_remove: 'E43' }] }, days: days0(E1) });
W('short-logic.md', '# 核心出片邏輯\n\n## 自動實驗採用的做法\n\n說明\n\n- 刊頭用人名：原話（2026-12-01 自動實驗 E43：…）\n- 別的（2026-12-02 自動實驗 E2：…）\n\n## 修改紀錄\n\n- 2026-12-01 自動實驗 E43 …\n');
W('experiments.json', { items: [Erv] });
W('table.json', { rows: rows(8, 2, Erv) });
X.run({ date: '2026-12-14' });
const lg = fs.readFileSync(P('short-logic.md'), 'utf8');
assert.ok(!/- 刊頭用人名：原話（2026-12-01 自動實驗 E43/.test(lg) && /- 別的（2026-12-02 自動實驗 E2/.test(lg), lg);
assert.ok(/已自動套用：出片邏輯拿掉 E43 加的那一條/.test(R('experiments.json').items[0].result.text));

// 9d. 待測試用完：同時可以測 2 個卻空著 → 第一天、第三天私訊
W('experiments.json', { items: [Object.assign({}, Ed, { result: { decided: '2026-12-01', winner: 'A', text: 'x' } })] });
W('table.json', { rows: [] });
assert.ok(X.run({ date: '2026-12-20' }).events.some(t => /^⚠️ 待測試的做法用完了：同時可以測 2 個，現在只有 0 個在測/.test(t)));
assert.strictEqual(R('experiments.json').idle_since, '2026-12-20');
assert.ok(!X.run({ date: '2026-12-21' }).events.some(t => /待測試/.test(t)));
assert.ok(X.run({ date: '2026-12-22' }).events.some(t => /已經空了 2 天/.test(t)));

// 9e. 迭代成績單：7 天、28 天的提案、開始、有結果、上線、平均幾天有結果、照做率、北極星
const K = X.kpi([
  { id: 'E1', kind: 'visual', design: 'pair', status: 'decided', started: '2026-11-30', from: '2026-12-01', result: { decided: '2026-12-08', winner: 'B', health: { due: 14, ok: 14, waiting: 0, not_followed: 0, skipped: 0, missing: 0 }, verified: { date: '2026-12-09', status: 'pass' } } },
  { id: 'E2', kind: 'writing', design: 'pair', status: 'decided', started: '2026-12-01', from: '2026-12-02', result: { decided: '2026-12-09', winner: 'none', health: { due: 14, ok: 10, waiting: 0, not_followed: 2, skipped: 0, missing: 2 } } },
  { id: 'E3', kind: 'writing', design: 'pair', status: 'running', started: '2026-12-05', queued: '2026-12-04' },
  { id: 'E4', kind: 'writing', design: 'pair', status: 'queued', queued: '2026-12-09' },
  { id: 'O1', kind: 'observe', design: 'group', status: 'running', started: '2026-12-09' },
], span('2026-12-01', 7, 2), '2026-12-10', [{ due: 6, ok: 6, waiting: 0, not_followed: 0, skipped: 0, missing: 0 }]);
assert.deepStrictEqual([K.w7.proposed, K.w7.started, K.w7.decided, K.w7.shipped, K.w7.kept, K.w7.verified, K.w7.cycle], [2, 1, 2, 1, 1, 1, 7]);
assert.deepStrictEqual([K.follow_pct, K.data_pct, K.capacity.running, K.capacity.max, K.queued], [94, 94, 1, 2, 1]);
assert.deepStrictEqual([K.ns.now.n, K.ns.now.per1k, K.ns.now.from, K.ns.now.to], [7, 2, '2026-12-01', '2026-12-07']);

// 10. B 贏了接著細修（使用者 2026-12-05：「如果 B 比 A 好了，你會再將 B 做更細部的提案嗎」）：B 變新的 A，成長迭代提 B1 來挑戰
assert.ok(live.events.some(t => /下一步：B 變成新的 A$/.test(t)), JSON.stringify(live.events));
assert.ok(live.refine.some(x => x.id === 'E1'));
const dec = (id, w, extra) => Object.assign({ id, title: id, kind: 'writing', design: 'pair', arms: { A: 'a-' + id, B: 'b-' + id }, status: 'decided', result: { decided: '2026-12-01', winner: w } }, extra || {});
const RL = items => X.refineList(items).map(x => x.id);
assert.deepStrictEqual(RL([dec('E50', 'B'), dec('E51', 'A'), dec('E52', 'none')]), ['E50']);   // 只有 B 贏的
assert.deepStrictEqual(RL([dec('E50', 'B'), Object.assign(dec('E53', 'x', { parent: 'E50' }), { status: 'queued', result: undefined })]), []);   // 細修版已經在待測試
assert.deepStrictEqual(RL([dec('E50', 'B'), dec('E53', 'B', { parent: 'E50' })]), ['E53']);   // 細修版贏了：換它當冠軍
assert.deepStrictEqual(RL([dec('E50', 'B'), dec('E53', 'none', { parent: 'E50' })]), ['E50']);   // 一個細修版沒贏：可以再提一個
assert.deepStrictEqual(RL([dec('E50', 'B'), dec('E53', 'none', { parent: 'E50' }), dec('E54', 'A', { parent: 'E50' })]), []);   // 兩個都沒贏：這條線停
assert.deepStrictEqual(RL([dec('E50', 'B'), dec('E53', 'B', { parent: 'E50' }), dec('E54', 'B', { parent: 'E53' }), dec('E55', 'B', { parent: 'E54' })]), []);   // 細修 3 代就停
assert.deepStrictEqual(RL([dec('E50', 'B', { result: { decided: '2026-12-01', winner: 'B', verified: { status: 'flag' } } }), dec('E56', 'B', { source: 'verify' })]), []);   // 驗收沒過、改回原本的不細修
const tr = X.refineList([dec('E50', 'B'), dec('E53', 'none', { parent: 'E50' })])[0];
assert.deepStrictEqual([tr.now, tr.was, tr.depth, tr.tried], ['b-E50', 'a-E50', 0, [{ id: 'E53', arm: 'b-E53', winner: 'none' }]]);
// 待測試只收模仿來的（2026-12-05）：沒有來源、每週重算、細修的還沒開始就拿掉；先後：驗收沒過的「要不要改回原本」→ 使用者同意的 → 模仿來的
const qx = (id, source, pattern) => ({ id, title: id, kind: 'writing', unit: 'main', design: 'pair', pattern, status: 'queued', arms: { A: 'a', B: 'b' }, arm_by: { type: 'tag' }, metric: 'views24', min_n: 5, max_n: 12, source });
W('experiments.json', { items: [qx('E60', undefined, 1), qx('E61', 'weekly', 1), qx('E62', 'refine', 2), qx('E64', 'imitate', 1), qx('E65', 'user', 2), qx('E63', 'verify', 1)] });
W('table.json', { rows: [] });
const lq = X.run({ date: '2026-12-20' });
assert.deepStrictEqual(R('experiments.json').items.map(e => [e.id, e.status]), [['E60', 'dropped'], ['E61', 'dropped'], ['E62', 'dropped'], ['E64', 'queued'], ['E65', 'running'], ['E63', 'running']]);
assert.deepStrictEqual(lq.queue.map(x => x.id), ['E64']);
assert.ok(/模仿/.test(R('experiments.json').items[0].result.text) && lq.events.filter(t => /^🗑/.test(t)).length === 3, 'dropped with reason');
// 改回原本的 A/B 帶著規則：每週重算才知道我們自己的答案（arms 和範本相反＝flip）
const rvr = X.reverseOf(Object.assign(dec('E57', 'B'), { source_rule: 'person', apply: { B: [{ logic: 'x' }] } }), [], '2026-12-20', 'w');
assert.deepStrictEqual([rvr.source_rule, rvr.flip], ['person', true]);

// 15. 片長實驗（E5，2026-12-05）：B 組的 short.json 要寫 "length": "15s"（check_short 照 15 秒版的字數檢查）；A 組不能寫
const vlen = { field: 'length', re: '^15s$' };
assert.deepStrictEqual([X.verifies(vlen, '15s'), X.verifies(vlen, ''), X.verifies(vlen, 'short')], [true, false, false]);
// E5 後來改成直接上線（使用者 2026-12-05「主影片照舊、精華加量」）：用現有數據決定，12/24 看每天帶來的追蹤（第 4、8 支 12-08 才真的發出去）
const realE5 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'research', 'experiments.json'), 'utf8')).items.find(e => e.id === 'E5');
assert.ok(realE5 && realE5.source === 'user' && realE5.design === 'data' && realE5.status === 'decided' && realE5.result.winner === 'B' && realE5.result.verify_on === '2026-12-24' && realE5.verify_metric === 'daily_follows', 'E5 精華加量：12/08 才真的一天 8 支、12/24 驗收每天的追蹤');
// 指標 follows（每支影片帶來的追蹤，2026-12-05 使用者：「以每支影片來說 97/13 遠遠大於 38/10」）：發片 72 小時後才算；同一天兩支相減
assert.strictEqual(X.value('follows', { age_h: 80, fb: { reach: 100, follows: 4 } }), 4);
assert.strictEqual(X.value('follows', { age_h: 48, fb: { reach: 100, follows: 4 } }), null, '72 小時前追蹤還沒穩，不算');
const eF = { id: 'TF', design: 'pair', unit: 'main', from: '2026-12-06', pattern: 1, arm_by: { type: 'days' } };
eF.days = days0(eF);
const fr = rows(10, 1, eF).map((r, k) => Object.assign(r, { age_h: 90, fb: { reach: 500, follows: (eF.days[r.date][r.short.startsWith('b/') ? 'b' : 'a'] === 'B' ? 6 : 2) + (k % 3) } }));
const evF = X.evaluate(eF, fr, 'follows');
assert.ok(evF.p >= 0.95 && evF.B.show > evF.A.show && /^\+/.test(evF.lift) && /個追蹤$/.test(evF.lift), 'B 每支多 4 個追蹤：B 比較好的機率要很高：' + JSON.stringify(evF));


// 16. 上線後驗收看「每天帶來的追蹤」（E5 精華加量這種改一天發幾支的）：上線前 verify_from 起、上線後 14 天；掉超過兩成不自動排改回原本
{
  const ship = { id: 'E70', title: '精華加量', kind: 'visual', unit: 'clip', design: 'data', source: 'user', arms: { A: '6 支', B: '8 支' }, verify_metric: 'daily_follows', verify_from: '2026-12-03', status: 'decided',
    result: { decided: '2026-12-05', shipped: '2026-12-06', winner: 'B', text: 't', verify_on: '2026-12-22' } };
  const dr = (from, n, per, k) => Array.from({ length: n }, (_, i) => Array.from({ length: k }, () => ({ platform: 'facebook', lang: 'zh', type: 'video', date: X.addDays(from, i), age_h: 99, fb: { reach: 300, follows: per } }))).flat();
  const mk = per => [...dr('2026-12-03', 3, 2, 8), ...dr('2026-12-06', 14, per, 10)];   // 上線前每天 8 支×2＝16 個；上線後每天 10 支×per
  assert.deepStrictEqual([X.dailyFollows(mk(2), '2026-12-03', '2026-12-05').per_day, X.dailyFollows(mk(2), '2026-12-06', '2026-12-19').per_day], [16, 20]);
  W('experiments.json', { items: [JSON.parse(JSON.stringify(ship))] }); W('table.json', { rows: mk(2) });
  X.run({ date: '2026-12-21' });
  assert.ok(!R('experiments.json').items[0].result.verified, '還沒到 12/22 不驗收');
  const okRun = X.run({ date: '2026-12-22' }), v = R('experiments.json').items[0].result.verified;
  assert.deepStrictEqual([v.status, v.before, v.after, v.ratio, v.per_video], ['pass', 16, 20, 1.25, [2, 2]]);
  assert.ok(/每天帶來的追蹤 16 → 20 個/.test(v.text) && okRun.events.some(t => /^🔍✅/.test(t)), v.text);
  W('experiments.json', { items: [JSON.parse(JSON.stringify(ship))] }); W('table.json', { rows: mk(1) });   // 上線後每天 10 個：×0.63
  const bad = X.run({ date: '2026-12-22' }), items = R('experiments.json').items;
  assert.deepStrictEqual([items.length, items[0].result.verified.status], [1, 'flag'], '掉超過兩成：標出來，但不自動排改回原本的 A/B');
  assert.ok(/等你決定/.test(items[0].result.verified.text) && bad.events.some(t => /^🔍⚠️/.test(t)));
  assert.ok(bad.decided.some(x => x.id === 'E70' && x.verified) && !bad.refine.length && !bad.proposed.length, '後台 ④⑤ 看得到，不進細修、不算提案');
}

// 17. 用現有數據決定的每晚重算（使用者 2026-12-05：「很像是直接寫死的」）：依據、上線後到今天、新加的第 4 段
{
  const e = { id: 'E71', design: 'data', basis_from: '2026-11-01', verify_from: '2026-12-03', result: { decided: '2026-12-05', shipped: '2026-12-06', winner: 'B' } };
  const v = (date, follows, clip, age) => ({ platform: 'facebook', lang: 'zh', type: 'video', date, age_h: age == null ? 99 : age, clip: clip || 0, fb: { reach: 300, follows } });
  const rs = [v('2026-12-02', 68, 1), v('2026-12-02', 2, 2), v('2026-12-03', 1, 1), v('2026-12-03', 0, 2), v('2026-12-02', 4), v('2026-12-03', 3), v('2026-12-04', 5),
    v('2026-12-06', 6, 4), v('2026-12-06', 1, 1), v('2026-12-06', 2), v('2026-12-07', 9, 8), v('2026-12-07', 1, 2), v('2026-12-09', 7, 4, 20)];
  const t = X.trackData(e, rs, '2026-12-10');
  assert.deepStrictEqual([t.basis.clip.n, t.basis.clip.mean, t.basis.main.n, t.basis.main.mean, t.basis.without_top.share, t.basis.without_top.mean], [4, 17.8, 3, 4, 96, 1]);
  assert.ok(t.basis.p > 50 && t.basis.p < 95, '一支爆紅撐起來的平均：機率不到 95%：' + t.basis.p);
  assert.deepStrictEqual([t.added.n, t.added.mean, t.others.n, t.others.mean, t.waiting], [2, 7.5, 2, 1, 1], '新加的第 4 段（精華 4、8）對其他精華；還不到 72 小時的不算');
  assert.deepStrictEqual([t.after.days, t.after.per_day, t.before.days], [2, 9.5, 2]);
  W('experiments.json', { items: [Object.assign({ title: 't', kind: 'visual', arms: { A: 'a', B: 'b' }, status: 'decided' }, JSON.parse(JSON.stringify(e)))] }); W('table.json', { rows: rs });
  const lt = X.run({ date: '2026-12-10' });
  assert.ok(lt.decided[0].track && lt.decided[0].track.at === '2026-12-10' && R('experiments.json').items[0].result.track, '每晚 run 都重算、寫進 live.decided');
}

// 18. 參考成熟產品（使用者 2026-12-05「去參考其他別人的成熟產品」）：開始前鎖住規則、結果只能由程式寫、你決定的要附原話和快照
{
  // 開始那一刻鎖住規則；之後有人改 min_n，照開始前的判，並私訊
  const q = { id: 'E80', title: '鎖規則', kind: 'visual', unit: 'main', arms: { A: 'a', B: 'b' }, arm_by: { type: 'days' }, design: 'pair', pattern: 1, metric: 'views24', min_n: 5, max_n: 10, status: 'queued', source: 'imitate',
    set: { key: 'hook', A: 'cover', B: 'direct' }, apply: { B: [], A: [] } };
  W('experiments.json', { items: [q] }); W('table.json', { rows: [] });
  X.run({ date: '2026-12-05' });
  const s1 = R('experiments.json').items[0];
  assert.deepStrictEqual([s1.status, s1.protocol.at, s1.protocol.min_n, s1.protocol.ship_p, s1.protocol.guard], ['running', '2026-12-05', 5, 0.95, 'follow_rate'], '開始時鎖住規則');
  s1.min_n = 2; s1.days = {}; for (const d of days(8)) s1.days[d] = X.armsFor(s1, d);
  W('experiments.json', { items: [s1] }); W('table.json', { rows: rows(3, 2, s1) });
  const d1 = X.run({ date: '2026-12-10' });
  assert.strictEqual(R('experiments.json').items[0].status, 'running', '只量 3 天：改成 2 天也不算，照開始前的 5 天');
  assert.ok(d1.events.some(t => /開始後規則被改過/.test(t)) && d1.running[0].rules.length === 4 && d1.running[0].rules_at === '2026-12-05', '私訊、後台看得到鎖住的規則');
  const bad = JSON.parse(JSON.stringify(R('experiments.json')));
  fs.writeFileSync(P('exp-bad.json'), JSON.stringify(bad));
  // 公式判定：結果標 formula、附快照（數字、規則）
  const s2 = R('experiments.json').items[0]; s2.min_n = 5; W('experiments.json', { items: [s2] }); W('table.json', { rows: rows(8, 2, s2) });
  X.run({ date: '2026-12-14' });
  const r2 = R('experiments.json').items[0].result;
  assert.deepStrictEqual([r2.winner, r2.by, r2.snapshot.metric, r2.snapshot.rules.length], ['B', 'formula', 'views24', 4]);
  assert.deepStrictEqual(X.resultProblems(R('experiments.json').items[0]), []);
  // 你決定的：只能用 decideByUser 寫（原話＋快照），手寫的抓得到
  const db2 = { items: [{ id: 'E81', title: '精華加量', kind: 'visual', unit: 'clip', arms: { A: '6', B: '8' }, verify_metric: 'daily_follows', status: 'queued' }] };
  assert.throws(() => X.decideByUser(db2, [], 'E81', { winner: 'B', quote: '' }), /原話/);
  const u = X.decideByUser(db2, [], 'E81', { winner: 'B', quote: '主影片照舊、精華加量', date: '2026-12-05' });
  assert.deepStrictEqual([u.design, u.result.by, u.result.text, u.result.shipped, u.result.verify_on, !!u.result.snapshot, u.protocol.reverse], ['data', 'user', '你決定：「主影片照舊、精華加量」', '2026-12-06', '2026-12-22', true, 'ask']);
  assert.deepStrictEqual(X.resultProblems(u), []);
  const hand = JSON.parse(JSON.stringify(u)); hand.result.text = '精華每支 7.5 個追蹤，比主影片好，所以上線';
  assert.ok(X.resultProblems(hand).length === 1, '手寫的說明被抓到');
  assert.ok(X.resultProblems({ id: 'E82', title: 't', result: { decided: '2026-12-05', winner: 'B', text: 'x' } }).length === 1, '沒標誰決定的被抓到');
  // check_experiments.js：手寫的擋下來（結束碼 1）
  fs.writeFileSync(P('exp-hand.json'), JSON.stringify({ items: [hand] }));
  const cp = require('child_process');
  assert.throws(() => cp.execFileSync(process.execPath, [path.join(__dirname, 'check_experiments.js'), P('exp-hand.json')], { stdio: 'pipe' }));
  assert.throws(() => cp.execFileSync(process.execPath, [path.join(__dirname, 'check_experiments.js'), P('exp-bad.json')], { stdio: 'pipe' }), '開始後改了規則也擋');
  fs.writeFileSync(P('exp-ok.json'), JSON.stringify({ items: [u] }));
  cp.execFileSync(process.execPath, [path.join(__dirname, 'check_experiments.js'), P('exp-ok.json')], { stdio: 'pipe' });
  // 每晚重算時發現手寫的：私訊
  W('experiments.json', { items: [hand] }); W('table.json', { rows: [] });
  assert.ok(X.run({ date: '2026-12-06' }).events.some(t => /實驗結果不是程式寫的/.test(t)));
  assert.deepStrictEqual(X.rulesText(X.protocolOf({ design: 'data', verify_metric: 'daily_follows' })), ['你決定上線（沒有 A/B）', '上線 14 天後驗收：每天帶來的追蹤掉超過 20% → 私訊你決定要不要改回']);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('test_experiments 通過');
