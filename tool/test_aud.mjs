// 澳幣匯率檢查：node tool/test_aud.mjs（加 --live 真的上網讀一次）
import assert from 'node:assert/strict';
import { aud, model, cathay, esun, ctbc, bot, yahoo } from '../lib/aud.mjs';
const NOW = Date.parse('2026-12-30T04:00:00Z'), D = 864e5, day = i => new Date(NOW - i * D).toISOString().slice(0, 10);
const CH = '<b>資料時間 Board time：</b> 2026年12月30日 11:13:13 <h3>港幣HKD</h3>即期匯率 4.1 4.2 <h3>澳大利亞幣AUD</h3><a>歷史走勢</a> 項目 Item 銀行買進 Bank buy 銀行賣出 Bank sell <td>即期匯率</td><td>21.3300</td><td>21.5500</td><td>數位通路優惠匯率</td><td>21.3600</td><td>21.5200</td>現鈔匯率 -- -- 紐西蘭幣NZD 即期匯率 19 19.2';
const c = cathay(CH); assert.deepEqual(c, { id: 'cathay', name: '國泰世華', sell: 21.55, app: 21.52, at: Date.parse('2026-12-30T11:13:00+08:00') });
assert.equal(cathay('系統維護公告'), null); assert.equal(cathay(CH.replace('21.5500', '2.15')), null);
const e = esun({ Rates: [{ CCY: 'AUD/TWD', SBoardRate: 21.54, SellDecreaseRate: '21.5', UpdateTime: '/Date(1798600340000)/' }] }); assert.equal(e.sell, 21.54); assert.equal(esun({}), null); assert.equal(esun(null), null);
const cn = (a, b) => '<td>國泰世華</td><td>21.33</td><td>' + a + '</td><td>中國信託</td><td>21.3410</td><td>' + b + '</td>';
assert.equal(ctbc(cn('21.65', '21.651'), c), null); assert.equal(ctbc(cn('21.55', '21.5410'), c).sell, 21.54); assert.equal(ctbc(cn('21.55', '21.54'), null), null);  // 舊價不用
// 一年：一半 21、一半 23，最近 30 天 21.6
const S = Array.from({ length: 365 }, (_, i) => 365 - i).map(i => [day(i), i <= 31 ? 21.6 : i % 2 ? 21 : 23]);
let m = model([c, null, e], S, NOW); assert.equal(m.price, 21.55); assert.equal(m.bank, '國泰世華'); assert.equal(m.pos, 28); assert.equal(m.sig, 'low'); assert.equal(m.per.length, 3); assert.equal(m.per[0].diff, -.2); assert.match(m.why, /^比 30 天平均便宜 0.2%，比一年平均便宜/);
assert.equal(m.series.at(-1)[1], 21.55); assert.deepEqual(m.banks.map(b => b.id), ['esun', 'cathay']);  // 玉山只列出來比，不當主價格
const at = p => model([{ ...c, sell: p }], S, NOW).sig; assert.deepEqual([at(21.65), at(21.7), at(22.7)], ['mid', 'mid', 'high']);
assert.equal(model([e], S, NOW).bank, '玉山'); m = model([], S, NOW); assert.equal(m.bank, '台灣銀行'); assert.equal(m.day, day(1));
assert.equal(model([], [], NOW).ok, false); m = model([c], [], NOW); assert.equal(m.ok, true); assert.equal(m.sig, ''); assert.equal(m.why, ''); assert.equal(m.pos, null);  // 歷史讀不到：只有價格，不判斷
assert.deepEqual(bot({ data: [{ date: 'a', spot_sell: -1 }, { date: 'b', spot_sell: 21.6 }] }), [['b', 21.6]]); assert.deepEqual(yahoo({}), []);
// 歷史的順序：存好的那份 → FinMind → Yahoo；太舊的不用
const web = (saved, fin) => async u => { const R = x => ({ ok: true, json: async () => x, text: async () => x }); if (/cathaybk/.test(u)) return R(CH); if (/aud-twd/.test(u) && saved) return R({ series: saved }); if (/finmind/.test(u) && fin) return R({ data: S.map(x => ({ date: x[0], spot_sell: 22 })) }); if (/yahoo/.test(u)) return R({ chart: { result: [{ timestamp: S.map(x => Date.parse(x[0]) / 1e3), indicators: { quote: [{ close: S.map(() => 22) }] } }] } }); throw new Error('x'); };
m = await aud(NOW, web(S)); assert.deepEqual([m.src, m.per[0].avg], ['bot', 21.6]); m = await aud(NOW, web(null, 1)); assert.deepEqual([m.src, m.per[0].avg], ['bot', 22]); m = await aud(NOW, web(S.slice(0, 300), 1)); assert.equal(m.per[0].avg, 22); m = await aud(NOW, web()); assert.deepEqual([m.src, m.per[0].avg], ['yahoo', 22.1]);
m = await aud(NOW, async () => { throw new Error('斷線'); }); assert.equal(m.ok, false);
if (process.argv.includes('--live')) { const x = await aud(); console.log({ ...x, series: x.series && x.series.length }); }
console.log('澳幣匯率測試通過');
