// 傍晚「世界 × 台灣」（12/27 起至少 4 支，12/30 起 6 支）（tool/check_short.js linkCheck）和成績對照（tool/link_report.js）的離線測試。node tool/test_link.js（docs.yml 會跑）
'use strict';
const assert = require('assert');
const { linkCheck, screenHints, storyCheck, easyMath } = require('./check_short'), R = require('./link_report');
const S = (lines, tw, world) => Object.assign({ lines }, tw ? { link: { tw, world } } : {});
const good = [
  S(['南亞科一口氣下單 134 億', '賣家是曝光機巨頭 ASML', '明年還要花 3,028 億', '今年才 697 億'], '南亞科', 'ASML'),
  S(['美國出口黑名單新增 47 家', '台灣一次占了 10 家', '理由是轉運 AI 晶片', '下一步看 1 月 10 日'], '台灣', '美國'),
  S(['鴻海砸 273 億買算力', '賣家是戴爾', '設備放在高雄', '一次買齊'], '鴻海', '戴爾'),
  S(['荷莫茲海峽兩艘油輪觸雷', '台灣約 6 成石油走這裡', '油價一天漲 3%', '船東開始繞路'], '台灣', '荷莫茲'),
];
const rest = [S(['英國 12 月房屋開價', '比上月跌 2.9%']), S(['美國新屋年化 56.2 萬戶', '比去年少 25.8%'])];
const run = (beats, extra) => { const e = [], w = []; linkCheck(Object.assign({ date: '2026-12-27' }, extra), beats, e, w); return { e, w }; };

assert.deepStrictEqual(run([...good, ...rest]), { e: [], w: [] }, '4 支剛好過');
assert.match(run([...good.slice(1), ...rest]).e[0], /要 4 支以上.*現在 3 支/);
let r = run([...good.slice(1), ...rest], { link_short: '三天的日報和雷達都查過，只有 3 件牽到台灣' });
assert.deepStrictEqual(r.e, [], '有寫原因就不擋，整批照發'); assert.match(r.w[0], /現在 3 支；這次的原因/);
assert.deepStrictEqual(run(rest, { date: '2026-12-26' }), { e: [], w: [] }, '以前的稿子不檢查');
const one = s => run([...good, s]).e[0];
assert.match(one(S(['南韓昨天公布', '11 月出口 1,216 億美元', '比去年多一倍', '台灣 10 月也創紀錄'], '台灣', '南韓')), /前兩句就要講到台灣/);
assert.match(one(S(['台灣外銷訂單創新高', '一個月多了三成'], '台灣', '美國')), /旁白裡沒有 link\.world/);
assert.match(one(S(['輝達昨晚大跌', '台股開盤就跌 467 點'], '台股', '輝達')), /漲跌不算/);
assert.match(one(S(['台灣出口創紀錄', '台灣連 36 個月成長'], '台灣', '台灣')), /國際那一邊/);
assert.match(one(Object.assign(S(['a', 'b']), { link: true })), /link 要寫/);
// 2026-12-30 起 6 支都要（使用者 2026-12-29）
const more = [S(['中油宣布跨年油價不漲', '美伊開戰後第 33 次'], '中油', '美伊'), S(['欣銓買進 47 億設備', '賣家是泰瑞達'], '欣銓', '泰瑞達')], all6 = { date: '2026-12-30' };
assert.deepStrictEqual(run([...good, ...more], all6), { e: [], w: [] }, '6 支都是就過');
assert.match(run([...good, more[0], rest[0]], all6).e[0], /要 6 支（.*現在 5 支/);
r = run([...good, ...rest], Object.assign({ link_short: '三天的日報和雷達都查過，只有 4 件牽到台灣' }, all6));
assert.deepStrictEqual(r.e, [], '寫了原因照發'); assert.match(r.w[0], /現在 4 支；這次的原因/);
assert.deepStrictEqual(run([...good, ...rest], { date: '2026-12-29' }), { e: [], w: [] }, '12/29 以前還是 4 支');

// 畫面一個大數字，最多再加一個對比（只提醒）
const C = (at, value) => ({ type: 'counter', at, value }), scr = (o, date = '2026-12-28') => { const w = []; screenHints({ date }, [Object.assign({ lines: ['南亞科一口氣下單 134 億', '賣家是 ASML', '今年才 697 億', '明年上看 3,028 億'], head: '南亞科掃貨 ASML', head_hl: '明年上看 3,028 億' }, o)], w); return w; };
assert.deepStrictEqual(scr({ els: [C(0, 134), C(3, 3028)] }), [], '一個大數字加一個對比');
assert.deepStrictEqual(scr({ els: [C(0, 134)], head_hl: '一次 134 億' }), [], '只有一個大數字也可以');
assert.deepStrictEqual(scr({ els: [C(0, 134), C(2, 697)], lines: ['a', 'b', 'c', '下一步看 1 月 10 日'], head_hl: '12/22 公告' }), [], '日期不算數字');
assert.match(scr({ els: [C(0, 134), { type: 'bars', at: 2 }] })[0], /拿掉 bars/);
assert.match(scr({ els: [C(0, 134), C(1, 697), C(3, 3028)] })[0], /現在 3 個/);
assert.match(scr({ els: [C(1, 134), C(3, 3028)] })[0], /at 要寫 0/);
assert.match(scr({ els: [C(0, 134), C(2, 697)], head_hl: '掃貨' })[0], /最後一句的 3028/);
assert.match(scr({ els: [C(0, 134)] })[0], /head、head_hl 的數字 3028/);
assert.deepStrictEqual(scr({ els: [] }, '2026-12-27'), [], '以前的稿子不提醒');

// 12/30 起大數字下面那一塊：比例線、小地圖、時間線選一種
const D = '2026-12-30', V = (at, value, o) => Object.assign(C(at, value), { suffix: ' 億' }, o), M = { type: 'map', at: 0 }, L1 = { lines: ['a', 'b'], head: 'a', head_hl: '' };
assert.deepStrictEqual(scr({ els: [V(0, 134), V(3, 3028, { vs: true })] }, D), [], '同一種東西加比例線');
assert.deepStrictEqual(scr({ els: [V(0, 134), V(3, 3028, { vs: false })] }, D), [], '不能直接比就寫 false');
assert.match(scr({ els: [V(0, 134), V(3, 3028)] }, D)[0], /第 2 個要寫 "vs"/);
assert.match(scr({ els: [V(0, 134), V(3, 3028, { vs: true, suffix: ' 人' })] }, D)[0], /單位不同/);
assert.deepStrictEqual(scr(Object.assign({ els: [V(0, 134), M] }, L1), D), [], '大數字加小地圖');
assert.deepStrictEqual(scr(Object.assign({ els: [V(0, 134), { type: 'timeline', at: 0 }] }, L1), D), [], '大數字加時間線');
assert.match(scr(Object.assign({ els: [V(0, 134), M, { type: 'timeline', at: 0 }] }, L1), D)[0], /只放一塊.*拿掉 timeline/);
assert.match(scr({ els: [V(0, 134), V(3, 3028, { vs: true }), M] }, D)[0], /拿掉 map/);
assert.match(scr(Object.assign({ els: [V(0, 134), M] }, L1), '2026-12-29')[0], /拿掉 map/, '12/29 以前照舊');

// 12/30 起每一句都要接上一句
const T = { lines: ['川普說台積電砸 3,650 億美元', '台積電說是 2,650 億', '差在哪？', '7 月加碼的錢，他算了兩次'], story: { ask: '到底是多少，為什麼差這麼多？', answer: '7 月加碼的錢，他算了兩次' }, flow: ['台積電怎麼說？', '兩邊數字不一樣，差在哪？', '多的 1,000 億哪來的？'] };
const sty = (o, date = '2026-12-30', n = 1) => { const e = [], w = []; storyCheck({ date }, Array(n).fill(Object.assign({}, T, o)), e, w); return { e, w }; };
assert.deepStrictEqual(sty({}), { e: [], w: [] });
assert.match(sty({ story: null }).e[0], /要寫 story/);
assert.match(sty({ story: { ask: T.story.ask, answer: '他記錯了' } }).e[0], /一字不差/);
assert.match(sty({ story: { ask: T.story.ask, answer: T.lines[0] } }).e[0], /第 2 句以後/);
assert.match(sty({ flow: T.flow.slice(1) }).e[0], /flow 要 3 個.*現在 2 個/);
assert.match(sty({ flow: [T.flow[0], T.flow[1], '還有呢？'] }).e[0], /沒接上/);
assert.match(sty({ flow: [T.flow[0], T.flow[0], T.flow[2]] }).e[0], /不能重複/);
assert.match(sty({}, '2026-12-30', 4).w[0], /4 支旁白用問句/);
assert.deepStrictEqual(sty({ story: null, flow: null }, '2026-12-29'), { e: [], w: [] }, '以前的稿子不檢查');

// 一眼看得出來的倍數不用「本節目換算」
assert.deepStrictEqual(['200 萬 ÷ 100 萬', '120 萬 ÷ 30 萬', '560.1 億 ÷ 157.5 億', '7,582.9 億 × 31.7%', '10 ÷ 47', '31.2 元 + 4.5 元', '3 億 ÷ 1 萬', ''].map(easyMath), [true, true, false, false, false, false, false, false]);

// 成績對照：標題對得到、隔天凌晨才發的也算、沒滿 20 小時的不算、別的平台不算
const script = { date: '2026-12-27', scenes: [...good.slice(0, 2), Object.assign({}, good[2], { radar: true }), rest[0], { lines: ['結尾'] }] };
const post = (title, date, v, o) => ({ platform: 'facebook', title, date, last: Object.assign({ h: 40, v, reach: v, follows: 0, pct: 50 }, o) });
const rows = R.rows([script], [post('南亞科一口氣下單 134 億，賣家是曝光機巨頭 ASML', '2026-12-28', 6000, { follows: 12, pct: 80 }), post('美國出口黑名單新增 47 家，台灣一次占了 10 家', '2026-12-27', 20),
  post('鴻海砸 273 億買算力，賣家是戴爾', '2026-12-27', 900, { h: 5 }), Object.assign(post('英國 12 月房屋開價，比上月跌 2.9%', '2026-12-27', 999), { platform: 'youtube' }), post('英國 12 月房屋開價，比上月跌 2.9%', '2026-12-28', 300)]);
assert.deepStrictEqual(rows.map(x => [x.v, x.link]), [[6000, true], [20, true], [300, false]]);
const st = R.stat(rows.filter(x => x.link));
assert.deepStrictEqual([st.n, st.median, st.hits, st.dead, st.follows, st.per_video, st.per_1000, st.pct], [2, 3010, 1, 1, 12, 6, 2, 80]);
assert.deepStrictEqual([R.stat([]).n, R.stat([]).median, R.stat([]).per_1000], [0, null, null]);
console.log('「世界 × 台灣」檢查與成績對照測試通過');
