// 每週重算出片邏輯（tool/logic_check.js）：存檔、同類篩選、迴歸、判斷、改規則的條件、翻頁解析。不連網路。node tool/test_logic_check.js
'use strict';
const assert = require('assert');
const L = require('./logic_check.js');

const cfg = {
  features: { taiwan: { re: '台灣' }, question: { re: '[？?]' }, noise: { re: '雜' } },
  controls: ['noise'],
  rules: [
    { id: 'taiwan', name: '台灣角度', feature: 'taiwan', expect: 'up', baseline: { x: 1.8, lo: 1.2, hi: 2.6 } },
    { id: 'question', name: '問句', feature: 'question', expect: 'none', baseline: { x: 1, lo: 0.8, hi: 1.2 } },
  ],
  topics: { 黃金: '黃金', 白銀: '白銀' }, fb_sample: { last: '2026-12-04', every_days: 90 }, ours_extra: [],
  topic_test: { title: '題材：優先做「{name}」', arms: { A: '照原本', B: '優先「{name}」' }, instruction: '挑「{name}」（×{x}），做不到寫 {"id":"{id}","arm":"A"}', instruction_a: '照原本', apply: { B: [{ logic: '題材「{name}」優先（{date}）' }] } },
};
const peer = { handles: new Set(['@a', '@b', '@c', '@d', '@e']), max: 90 };

// 1. 存檔：第一次看到的日期不變，觀看更新；不是同類的不存
let arch = L.updateArchive(null, { channels: [{ handle: '@a', lang: 'zh', shorts: [{ id: 'x1', title: 't', views: 10 }] }, { handle: '@zz', lang: 'zh', shorts: [{ id: 'z1', title: 't', views: 5 }] }] }, '2026-12-01', ch => peer.handles.has(ch.handle));
arch = L.updateArchive(arch, { channels: [{ handle: '@a', lang: 'zh', shorts: [{ id: 'x1', title: 't', views: 30 }] }] }, '2026-12-08');
assert.deepStrictEqual([arch.videos.x1.f, arch.videos.x1.s, arch.videos.x1.v, !!arch.videos.z1], ['2026-12-01', '2026-12-08', 30, false]);

// 2. 樣本：只要同類、≤ 90 秒、發片 7–35 天、這次有觀看
const date = '2026-12-07', rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const big = { videos: {} };
let n = 0;
for (const h of ['@a', '@b', '@c', '@d', '@e']) for (let i = 0; i < 60; i++) {
  const tw = i % 3 === 0, q = i % 2 === 0, noise = i % 5 === 0;
  const views = Math.round(1000 * (tw ? 2 : 1) * Math.exp((rand() - 0.5) * 0.6));   // 台灣角度 ×2、問句沒差
  big.videos['v' + n++] = { h, l: 'zh', t: (tw ? '台灣' : '美國') + (q ? '嗎？' : '了') + (noise ? '雜' : ''), f: '2026-11-01', s: date, v: views, p: '2026-11-15', d: 60 };
}
big.videos.long = { h: '@a', l: 'zh', t: '台灣', f: '2026-11-01', s: date, v: 9e6, p: '2026-11-15', d: 300 };   // 太長
big.videos.new = { h: '@a', l: 'zh', t: '台灣', f: '2026-12-05', s: date, v: 9e6, p: '2026-12-05', d: 30 };    // 太新
big.videos.stale = { h: '@a', l: 'zh', t: '台灣', f: '2026-11-01', s: '2026-11-30', v: 9e6, p: '2026-11-15', d: 30 };   // 這次沒有觀看
big.videos.other = { h: '@zz', l: 'zh', t: '台灣', f: '2026-11-01', s: date, v: 9e6, p: '2026-11-15', d: 30 };   // 不是同類
const rows = L.sampleFromArchive(big, date, peer);
assert.strictEqual(rows.length, 300);

// 3. 迴歸找得回「台灣 ×2、問句沒差」
const eff = L.analyze(rows, cfg, L.compile(cfg.features));
assert.ok(eff.taiwan.lo > 1.6 && eff.taiwan.hi < 2.5, JSON.stringify(eff.taiwan));
assert.ok(eff.question.lo < 1 && eff.question.hi > 1, JSON.stringify(eff.question));

// 4. 判斷
const up = { expect: 'up', baseline: { x: 1.8, lo: 1.2, hi: 2.6 } };
assert.strictEqual(L.verdict(up, { x: 1.9, lo: 1.3, hi: 2.5, n: 50 }), '成立');
assert.strictEqual(L.verdict(up, { x: 0.6, lo: 0.4, hi: 0.9, n: 50 }), '反轉');
assert.strictEqual(L.verdict(up, { x: 1.1, lo: 0.8, hi: 1.5, n: 50 }), '減弱');      // 基準 1.8 在區間外
assert.strictEqual(L.verdict(up, { x: 1.3, lo: 0.9, hi: 1.9, n: 50 }), '成立');      // 區間寬、基準還在裡面
assert.strictEqual(L.verdict(up, { x: 1.3, lo: 0.9, hi: 1.9, n: 10 }), '樣本不足');
assert.strictEqual(L.verdict({ expect: 'up', baseline: { x: 1.1, lo: 0.9, hi: 1.3 } }, { x: 1.1, lo: 0.9, hi: 1.4, n: 50 }), '不明顯');
assert.strictEqual(L.verdict({ expect: 'none' }, { x: 1.4, lo: 1.2, hi: 1.7, n: 50 }), '改變');
assert.strictEqual(L.verdict({ expect: 'down', baseline: { x: 0.6, lo: 0.4, hi: 0.8 } }, { x: 0.6, lo: 0.4, hi: 0.8, n: 50 }), '成立');

// 5. 只有同類連兩週變了、我們自己的 FB 也相反（兩邊同意）才直接改；兩邊不一致排 A/B 實驗（使用者 2026-12-05：「改成只排實驗」）
assert.strictEqual(L.action('反轉', 1, '沒差'), 'watch');           // 同類只變一週：先看
assert.strictEqual(L.action('反轉', 2, '沒差'), 'experiment');      // 同類變了、我們的資料沒跟著變
assert.strictEqual(L.action('反轉', 2, '同方向'), 'experiment');    // 同類反轉、我們的資料說規則有用
assert.strictEqual(L.action('反轉', 2, '相反'), 'revise');          // 兩邊都說不對
assert.strictEqual(L.action('改變', 2, 'n/a'), 'experiment');
assert.strictEqual(L.action('反轉', 1, '相反'), 'experiment');
assert.strictEqual(L.action('減弱', 2, '沒差'), 'experiment');
assert.strictEqual(L.action('減弱', 2, '相反'), 'soften');
assert.strictEqual(L.action('減弱', 2, '同方向'), 'keep');
assert.strictEqual(L.action('成立', 0, '相反'), 'experiment');      // 同類成立、我們的資料相反（像名人）
assert.strictEqual(L.action('成立', 0, '沒差'), 'keep');
assert.strictEqual(L.action('樣本不足', 0, '沒差'), 'wait');

// 6. 整輪：連兩週變熱的題材才排實驗；5 天內重跑算同一週；上週該改沒改要警告
const prev = { history: [{ date: '2026-11-30', verdicts: { taiwan: '反轉' }, actions: { taiwan: 'revise' }, hot: ['黃金'], per1k: 2 }] };
for (const [id, a] of Object.entries(big.videos)) if (id.startsWith('v') && +id.slice(1) % 4 === 0) { a.t += '黃金'; a.v *= 3; }
const { out } = L.run({ arch: big, cfg, peer, table: null, md: '# x\n\n## 修改紀錄\n\n- 2026-11-20 舊的\n', prev, date });
assert.strictEqual(out.sample.n, 300);
assert.ok(out.hot.some(t => t.name === '黃金'), JSON.stringify(out.hot));
assert.deepStrictEqual(out.topic_tests.map(t => [t.name, t.test]), [['黃金', null]]);   // 沒給 experiments.json：只判斷、不排
assert.deepStrictEqual(out.queued, []);
assert.deepStrictEqual(out.triggers.unapplied, ['taiwan revise']);
assert.strictEqual(out.history.length, 2);
const again = L.run({ arch: big, cfg, peer, table: null, md: '## 修改紀錄\n\n- 2026-12-07 已改 taiwan\n', prev: out, date: '2026-12-09' });
assert.strictEqual(again.out.history.length, 2);                    // 12/09 取代 12/07（同一週）
assert.deepStrictEqual(again.out.triggers.unapplied, []);           // 修改紀錄有 11/30 之後的日期
assert.deepStrictEqual(L.logDates('## 修改紀錄\n- 2026-12-07 a\n- 2026-12-14 b'), ['2026-12-07', '2026-12-14']);

// 6b. 排實驗：同類台灣角度連兩週「反轉」（這裡把規則設成 expect down 來造出反轉）、我們自己的 FB 樣本不足 → 排進 experiments.json 最前面
const tpl = { title: '台灣角度：一定要有對不硬加', arms: { A: '要有', B: '不硬加' }, instruction: 'B：{name}，做不到 {"id":"{id}","arm":"A"}', instruction_a: 'A', verify: { field: 'title', feature: 'taiwan', not: true }, metric: 'views24', apply: { B: [{ logic: '台灣關改成加分' }] } };
const cfgD = JSON.parse(JSON.stringify(cfg));
Object.assign(cfgD.rules[0], { expect: 'down', baseline: { x: 0.5, lo: 0.3, hi: 0.8 }, test: tpl });
cfgD.rules[1].no_test = '不測';
const prevD = { history: [{ date: '2026-11-30', verdicts: { taiwan: '反轉' }, actions: { taiwan: 'watch' }, hot: ['黃金'], per1k: 2 }] };
const exps = { items: [{ id: 'E1', status: 'running', design: 'pair', pattern: 1 }, { id: 'E2', status: 'running', source_rule: 'person' }, { id: 'E3', status: 'queued', design: 'pair', pattern: 2 }] };
const r6 = L.run({ arch: big, cfg: cfgD, peer, table: null, md: '', prev: prevD, date, exps }).out;
const tw = r6.rules.find(r => r.id === 'taiwan');
assert.deepStrictEqual([tw.verdict, tw.streak, tw.ours, tw.action], ['反轉', 2, '樣本不足', 'experiment']);
assert.deepStrictEqual(exps.items.map(e => e.id), ['E1', 'E2', 'E5', 'E4', 'E3']);   // 題材在前、規則接著、原本排隊的在後
const e4 = exps.items.find(e => e.id === 'E4'), e5 = exps.items.find(e => e.id === 'E5');
assert.deepStrictEqual([e4.source_rule, e4.status, e4.kind, e4.design, e4.arm_by.type, e4.min_n, e4.max_n, e4.queued], ['taiwan', 'queued', 'writing', 'pair', 'tag', 5, 12, date]);
assert.deepStrictEqual(e4.verify, { field: 'title', re: '台灣', not: true });
assert.strictEqual(e4.instruction, 'B：台灣角度，做不到 {"id":"E4","arm":"A"}');
assert.ok(/同類「台灣角度」.*反轉（連 2 週）.*用 A\/B 決定/.test(e4.why), e4.why);
assert.deepStrictEqual([e5.source_topic, e5.title, e5.verify], ['黃金', '題材：優先做「黃金」', { field: 'title', re: '黃金', flags: 'i' }]);
assert.ok(e5.apply.B[0].logic.includes(date) && e5.instruction.includes('"id":"E5"'));
assert.deepStrictEqual(r6.queued.map(q => [q.id, q.rule, q.topic]), [['E4', 'taiwan', null], ['E5', null, '黃金']]);
assert.deepStrictEqual(r6.todo, []);
assert.ok(/放進待測試：E4「台灣角度：一定要有對不硬加」、E5「題材：優先做「黃金」」$/.test(r6.summary[r6.summary.length - 1]), r6.summary.slice(-1)[0]);
// 同一週重跑：已經在待測試，不重複排
const r6b = L.run({ arch: big, cfg: cfgD, peer, table: null, md: '', prev: prevD, date, exps }).out;
assert.deepStrictEqual([r6b.queued.length, exps.items.length, r6b.rules[0].test.id, r6b.topic_tests[0].test.id], [0, 5, 'E4', 'E5']);
assert.ok(r6b.summary.some(l => l.includes('A/B 待測試（E4）')));
// 我們自己的 FB 也相反（有台灣的每千人觸及追蹤是沒有的 5 倍）→ 兩邊都同意，直接改
const fb = (t, f) => ({ platform: 'facebook', lang: 'zh', type: 'video', age_h: 100, title: t, fb: { reach: 1000, follows: f } });
const table = { rows: [...Array(10)].map(() => fb('台灣漲了', 5)).concat([...Array(10)].map(() => fb('美國漲了', 1))) };
const r6c = L.run({ arch: big, cfg: cfgD, peer, table, md: '', prev: prevD, date, exps: { items: [] } }).out;
assert.deepStrictEqual([r6c.rules[0].ours, r6c.rules[0].action, r6c.todo], ['相反', 'revise', ['taiwan revise']]);
assert.ok(r6c.summary[r6c.summary.length - 1].startsWith('這週直接改（同類和我們自己的資料都同意）：taiwan revise'));
// 兩邊都同意、但這條規則的 A/B 正在比 → 以 A/B 結果為準，不直接改
const r6d = L.run({ arch: big, cfg: cfgD, peer, table, md: '', prev: prevD, date, exps: { items: [{ id: 'E9', status: 'running', source_rule: 'taiwan' }] } }).out;
assert.deepStrictEqual([r6d.rules[0].action, r6d.todo, r6d.rules[0].test.id], ['experiment', [], 'E9']);
// 比完 4 週內不再排；超過 4 週可以再排
const old = d => ({ items: [{ id: 'E7', status: 'decided', source_rule: 'taiwan', result: { decided: d, winner: 'none' } }, { id: 'E8', status: 'decided', source_topic: '黃金', result: { decided: d, winner: 'A' } }] });
const x1 = old('2026-11-20'), x2 = old('2026-11-01');
assert.deepStrictEqual(L.run({ arch: big, cfg: cfgD, peer, table: null, md: '', prev: prevD, date, exps: x1 }).out.queued, []);
assert.deepStrictEqual(L.run({ arch: big, cfg: cfgD, peer, table: null, md: '', prev: prevD, date, exps: x2 }).out.queued.map(q => q.id), ['E9', 'E10']);
// 題材退燒：排隊中的拿掉；採用過的同類連兩週不熱，從出片邏輯拿掉
const cool = { items: [{ id: 'E11', status: 'queued', source: 'weekly', source_topic: '白銀', title: '題材：優先做「白銀」' }, { id: 'E12', status: 'decided', source: 'weekly', source_topic: '白銀', result: { decided: '2026-11-01', winner: 'B' } }, { id: 'E13', status: 'decided', source: 'weekly', source_topic: '白銀', result: { decided: '2026-11-01', winner: 'A' } }] };
const r6e = L.run({ arch: big, cfg: cfgD, peer, table: null, md: '', prev: prevD, date, exps: cool }).out;
const byId = id => cool.items.find(e => e.id === id);
assert.deepStrictEqual([r6e.dropped, r6e.expired, byId('E11').status, byId('E12').expired, byId('E13').expired], [[{ id: 'E11', name: '白銀' }], [{ id: 'E12', name: '白銀' }], 'dropped', date, undefined]);
const lm = '# x\n\n## 自動實驗採用的做法\n\n說明\n\n- 題材「白銀」優先（2026-11-01 自動實驗 E12：…）\n- 別的（2026-11-02 自動實驗 E2：…）\n\n## 修改紀錄\n\n- 2026-11-01 自動實驗 E12 …\n';
assert.strictEqual(L.dropLogicLine(lm, 'E12'), '# x\n\n## 自動實驗採用的做法\n\n說明\n\n- 別的（2026-11-02 自動實驗 E2：…）\n\n## 修改紀錄\n\n- 2026-11-01 自動實驗 E12 …\n');
// 沒有實驗做法的規則（聳動字這類）不排，只看
const cfgN = JSON.parse(JSON.stringify(cfgD)); delete cfgN.rules[0].test; cfgN.rules[0].no_test = '不測：會變聳動';
const r6f = L.run({ arch: big, cfg: cfgN, peer, table: null, md: '', prev: prevD, date, exps: { items: [] } }).out;
assert.deepStrictEqual([r6f.rules[0].action, r6f.rules[0].note, r6f.queued.map(q => q.topic)], ['watch', '不測：會變聳動', ['黃金']]);
// verify.feature：not 特徵（沒有台灣、也沒有錢）要 B 組「沒有」那些字
assert.deepStrictEqual(L.verifyOf({ feature: 'abs' }, { features: { abs: { re: '台灣|錢', flags: 'i', not: true } } }), { field: 'title', re: '台灣|錢', flags: 'i', not: true });
assert.deepStrictEqual(L.verifyOf({ field: 'head', re: '^x' }, cfg), { field: 'head', re: '^x' });

// 6c. 我們自己的 A/B 有答案之後（使用者 2026-12-05：「B 比 A 好，但如果去看同類頻道發現 A 比 B 好，你怎麼去調整」）：
// 證據排名 我們的 A/B ＞ 我們 FB 的前後比 ＞ 同類；相反先照我們的，連兩週相反、結果 4 週以上才重新驗證，不直接改
const cfgH = JSON.parse(JSON.stringify(cfgD)); cfgH.rules[0].test.holds = 'A';   // 台灣關成立＝A；同類連兩週反轉 → 同類支持 B
const own = (w, d) => ({ items: [{ id: 'E20', status: 'decided', kind: 'writing', source_rule: 'taiwan', arms: { A: '要有', B: '不硬加' }, result: { decided: d, winner: w } }] });
// 一致（我們的 A/B 也是 B 比較好）：照我們的；我們 FB 的前後比相反也不直接改
const h1 = L.run({ arch: big, cfg: cfgH, peer, table, md: '', prev: prevD, date, exps: own('B', '2026-11-01') }).out;
assert.deepStrictEqual([h1.rules[0].action, h1.rules[0].note, h1.todo, h1.queued.map(q => q.topic)], ['keep', '和我們自己的 A/B（E20）一致', [], ['黃金']]);
// 相反（我們的 A/B 是 A 比較好）第一週：先照我們的，記下來
const h2 = L.run({ arch: big, cfg: cfgH, peer, table, md: '', prev: prevD, date, exps: own('A', '2026-11-01') }).out;
assert.deepStrictEqual([h2.rules[0].action, h2.rules[0].conflict, h2.todo, h2.history[0].conflicts], ['keep', 1, [], { taiwan: 1 }]);
assert.ok(/相反，先以我們的為準；下週還相反就重新驗證/.test(h2.rules[0].note), h2.rules[0].note);
// 連兩週相反、但我們的結果還不到 4 週：還是照我們的
const prevC = { history: [Object.assign({}, prevD.history[0], { conflicts: { taiwan: 1 } })] };
const h3 = L.run({ arch: big, cfg: cfgH, peer, table: null, md: '', prev: prevC, date, exps: own('A', '2026-11-20') }).out;
assert.deepStrictEqual([h3.rules[0].action, h3.rules[0].conflict, h3.queued.filter(q => q.rule)], ['keep', 2, []]);
assert.ok(/12\/18 之後還相反就重新驗證/.test(h3.rules[0].note), h3.rules[0].note);
// 連兩週相反、結果超過 4 週 → 排「重新驗證」（現在是 A：照範本，B 贏了才改）
const x4 = own('A', '2026-11-01');
const h4 = L.run({ arch: big, cfg: cfgH, peer, table: null, md: '', prev: prevC, date, exps: x4 }).out;
const rt = x4.items.find(e => e.retest_of === 'E20');
assert.deepStrictEqual([h4.rules[0].action, rt.id, rt.title, rt.arms, rt.flip, rt.apply, rt.source], ['retest', 'E21', '重新驗證：台灣角度：一定要有對不硬加', { A: '要有', B: '不硬加' }, undefined, { B: [{ logic: '台灣關改成加分' }] }, 'weekly']);
assert.ok(/連 2 週和我們自己的 A\/B（E20，2026-11-01 A 比較好）相反/.test(rt.why), rt.why);
assert.ok(h4.summary.some(l => l.includes('重新驗證：A/B 待測試（E21）')), h4.summary.join('\n'));
// 現在是 B（已經改了）→ 兩組對調：A＝現在的做法、B＝改回原本；改回原本贏了才拿掉 E20 加的那一條
const cfgH2 = JSON.parse(JSON.stringify(cfgD)); cfgH2.rules[0].test.holds = 'B';
const x5 = own('B', '2026-11-01');
L.run({ arch: big, cfg: cfgH2, peer, table: null, md: '', prev: prevC, date, exps: x5 });
const rb = x5.items.find(e => e.retest_of === 'E20');
assert.deepStrictEqual([rb.arms, rb.flip, rb.apply, rb.verify.not, rb.instruction, rb.instruction_a], [{ A: '現在的做法：不硬加', B: '改回原本：要有' }, true, { B: [{ logic_remove: 'E20' }] }, false, 'A', 'B：台灣角度，做不到 {"id":"E21","arm":"A"}']);
// 重新驗證有結果就以它為準（對調過的 A 贏＝現在的 B 撐住）
assert.deepStrictEqual(L.ownResult([{ id: 'E20', status: 'decided', source_rule: 'taiwan', result: { decided: '2026-11-01', winner: 'B' } }, { id: 'E21', status: 'decided', source_rule: 'taiwan', flip: true, result: { decided: '2026-12-01', winner: 'A' } }], 'taiwan'), { id: 'E21', decided: '2026-12-01', winner: 'B' });
assert.strictEqual(L.ownResult([{ id: 'E22', status: 'decided', source_rule: 'taiwan', result: { decided: '2026-12-01', winner: 'none' } }], 'taiwan'), null);   // 分不出來不算答案

// 7. 補發片日：YouTube 一要求確認不是機器人就停；同頻道抓到太舊的，後面沒補的直接刪
(async () => {
  const a2 = { videos: { n1: { h: '@a', l: 'zh' }, n2: { h: '@a', l: 'zh' }, n3: { h: '@a', l: 'zh' }, m1: { h: '@b', l: 'zh' } } };
  const r = await L.enrich(a2, () => true, { gap: 0, date: '2026-12-07', cutoff: 35, get: async id => { if (id === 'm1') { const e = new Error('bot'); e.botCheck = true; throw e; } return { p: id === 'n1' ? '2026-12-01' : '2026-09-01', d: 50 }; } });
  assert.deepStrictEqual([r.ok, r.dropped, r.botCheck, !!a2.videos.n3, a2.videos.n1.p], [2, 1, true, false, '2026-12-01']);
  // 官方 API：查不到的刪掉，查到的寫發片日、長度、觀看
  const a3 = { videos: { k1: { h: '@a', l: 'zh' }, k2: { h: '@a', l: 'zh' } } };
  const e3 = await L.enrichApi(a3, () => true, '2026-12-07', 35, { videos: async ids => ({ k1: { published: '2026-11-20T03:00:00Z', len: 58, views: 1234 } }) }, 'tok');
  assert.deepStrictEqual([e3.ok, e3.gone, a3.videos.k1.p, a3.videos.k1.v, a3.videos.k1.s, !!a3.videos.k2], [1, 1, '2026-11-20', 1234, '2026-12-07', false]);
  // 翻頁：下一頁的代碼取影片格子那一個，不取後面的篩選鈕
  const pg = L.lockups({ grid: [{ shortsLockupViewModel: { onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: 'id1' } } }, overlayMetadata: { primaryText: { content: '標題' }, secondaryText: { content: '1.3萬 次觀看' } } } }, { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'GRID' } } } }], other: { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'OTHER' } } } } });
  assert.deepStrictEqual([pg.vids[0].id, pg.vids[0].views, pg.token], ['id1', 13000, 'GRID']);
  console.log('test_logic_check 通過');
})().catch(e => { console.error(e); process.exit(1); });
