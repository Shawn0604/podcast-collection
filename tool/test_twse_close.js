// 測試 tool/twse_close.js 的計算（不上網）：用 2026-12-04 證交所的真實回應（tool/fixtures/twse-2026-12-04.json，只留 12/3、12/4 兩天）
'use strict';
const assert = require('assert'), path = require('path');
const T = require('./twse_close.js');
const raw = require(path.join(__dirname, 'fixtures', 'twse-2026-12-04.json'));

assert.strictEqual(T.roc('2026-12-04'), '115/12/04', '民國日期');
const s = T.summarize(raw, '2026-12-04');
assert.ok(s, '12/4 有收盤資料');
assert.deepStrictEqual([s.index.close, s.index.chg, s.index.pct], [40963.46, -1079.63, -2.57], '收盤、漲跌點數、漲跌幅');
assert.strictEqual(s.index.max_up, 423.54, '盤中最多漲＝最高 − 前一天收盤');
assert.strictEqual(s.index.reversal, 'up_then_down', '盤中漲超過 300 點、收跌＝反轉');
assert.deepStrictEqual(s.breadth, { up: 275, limit_up: 17, down: 715, limit_down: 0, flat: 86 }, '漲跌家數用「股票」那欄，不是含權證的整體市場');
assert.strictEqual(s.sectors.top[0].name, '資訊服務', '類股漲最多');
assert.ok(s.sectors.total > 20 && s.sectors.top.every(x => !/類指數/.test(x.name)), '類股名稱去掉「類指數」');
const lot = s.stocks.find(x => x.no === '0050');
assert.deepStrictEqual([lot.close, lot.chg, lot.per_lot], [96.4, -2.8, -2800], '0050 一張少 2,800 元');
assert.ok(s.derived.some(d => d.value === '一張元大台灣50少了 2,800 元'), 'derived 寫好換算');
assert.ok(['跌約 1,080 點', '盤中最多漲約 424 點', '收盤約 40,963 點'].every(v => s.derived.some(d => d.value === v)), '旁白念的整數也在 derived');
assert.ok(s.evidence.every(e => e.source === '臺灣證券交易所' && /^https:\/\/www\.twse\.com\.tw\//.test(e.url) && e.date === '2026-12-04'), 'evidence 都是證交所網址');
assert.strictEqual(T.summarize(raw, '2026-12-05'), null, '週六沒有資料回 null');
console.log('all twse_close tests passed');
