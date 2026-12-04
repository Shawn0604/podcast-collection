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
  topics: { 黃金: '黃金' }, trials: [], fb_sample: { last: '2026-12-04', every_days: 90 }, ours_extra: [],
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

// 5. 什麼時候真的改：反轉連兩週、或我們自己的資料也相反；減弱連兩週而且我們自己沒撐住
assert.strictEqual(L.action('反轉', 1, '沒差'), 'watch');
assert.strictEqual(L.action('反轉', 2, '沒差'), 'revise');
assert.strictEqual(L.action('反轉', 1, '相反'), 'revise');
assert.strictEqual(L.action('減弱', 2, '沒差'), 'soften');
assert.strictEqual(L.action('減弱', 2, '同方向'), 'watch');
assert.strictEqual(L.action('成立', 0, '相反'), 'keep');

// 6. 整輪：連兩週變熱的題材才試用；5 天內重跑算同一週；上週該改沒改要警告
const prev = { history: [{ date: '2026-11-30', verdicts: { taiwan: '反轉' }, actions: { taiwan: 'revise' }, hot: ['黃金'], per1k: 2 }] };
for (const [id, a] of Object.entries(big.videos)) if (id.startsWith('v') && +id.slice(1) % 4 === 0) { a.t += '黃金'; a.v *= 3; }
const { out } = L.run({ arch: big, cfg, peer, table: null, md: '# x\n\n## 修改紀錄\n\n- 2026-11-20 舊的\n', prev, date });
assert.strictEqual(out.sample.n, 300);
assert.ok(out.hot.some(t => t.name === '黃金'), JSON.stringify(out.hot));
assert.deepStrictEqual(out.add_trials.map(t => t.name), ['黃金']);
assert.deepStrictEqual(out.triggers.unapplied, ['taiwan revise']);
assert.strictEqual(out.history.length, 2);
const again = L.run({ arch: big, cfg, peer, table: null, md: '## 修改紀錄\n\n- 2026-12-07 已改 taiwan\n', prev: out, date: '2026-12-09' });
assert.strictEqual(again.out.history.length, 2);                    // 12/09 取代 12/07（同一週）
assert.deepStrictEqual(again.out.triggers.unapplied, []);           // 修改紀錄有 11/30 之後的日期
assert.deepStrictEqual(L.logDates('## 修改紀錄\n- 2026-12-07 a\n- 2026-12-14 b'), ['2026-12-07', '2026-12-14']);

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
