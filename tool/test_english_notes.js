// 〈英文〉句子檢查的測試：node tool/test_english_notes.js，不連網路
const A = require('assert'), { ratio, usable, okQuiz, told, cut, fit, archive, secs, zh, words } = require('./english_notes.js');
const T = "so we were, you know, burning through cash and I had to make a call. It turns out nobody wanted to pull the plug on it";
A.equal(ratio('I had to make a call', T), 1); A.ok(ratio("nobody wanted to pull the plug", T) >= 0.99); A.ok(ratio('we decided to raise a new round of money', T) < 0.5); A.equal(ratio('', T), 0); A.equal(ratio('make a call', ''), 0);
A.ok(ratio('it turned out nobody wanted to pull the plug', T) >= 0.85);  // 差一個字可以
A.equal(secs('02:15'), 135); A.equal(secs('1:02:15'), 3735); A.equal(secs('abc'), null); A.equal(secs(''), null);
const x = { en: 'pull the plug', quote: 'nobody wanted to pull the plug on it', at: '02:15', df: 'stop something for good', ex: 'We had to pull the plug on the old server last night' };
A.ok(usable(x)); for (const bad of [{ en: 'plug' }, { quote: 'we stopped it right there and then' }, { at: '' }, { df: '喊停' }, { df: '' }, { ex: '我們把 server 停掉 last night again ok' }, { quote: 'a '.repeat(20) }]) A.ok(!usable(Object.assign({}, x, bad)), JSON.stringify(bad));
A.equal(zh('他說了。然後走了。', 40), '他說了，然後走了');
// 題目格式
const Q = { q: 'What does he say his job is?', o: ['To know more', 'To help people work together', 'To write plans'], a: 1, at: '0:31', x: 'He helps smart people work together' };
A.ok(okQuiz(Q, 240)); for (const bad of [{ a: 3 }, { o: ['a', 'b'] }, { o: ['Yes', 'yes', 'No'] }, { at: '9:00' }, { x: '讓聰明的人能合作' }, { q: '他說 what does he say here' }]) A.ok(!okQuiz(Object.assign({}, Q, bad), 240), JSON.stringify(bad));
// 簡單題只有兩個選項
{ const z = { q: 'What did she win?', o: ['A poker game', 'A car race'], a: 0, at: '0:31', x: 'She won a poker game' }; A.ok(okQuiz(z, 240, 0, 2)); A.ok(!okQuiz(z, 240)); A.ok(!okQuiz(Object.assign({}, z, { a: 2 }), 240, 0, 2)); A.ok(!okQuiz(Q, 240, 0, 2)); }
// 答案要真的講出來
{ const tx = 'the stock was trading around two dollars a share and she was really excited', q = { o: ['Two dollars', 'Ten dollars'], a: 0, say: 'trading around two dollars a share' };
  A.ok(told(q, tx, 1)); A.ok(!told(q, 'something else was said here today', 1)); A.ok(!told(Object.assign({}, q, { a: 1 }), tx, 1)); A.ok(!told(Object.assign({}, q, { say: '' }), tx, 1)); A.ok(!told({ o: ['Yes', 'No'], a: 0, say: 'she was really excited' }, tx, 1)); A.ok(told({ o: ['She was excited about it'], a: 0, say: 'she was really excited' }, tx, 0.5)); }
// 片單：每支格式對、影片和片語不重複、秒數在影片裡
const talks = require('../data/english/listen.json').talks, { order, toPick, ready } = require('./english.js'), ids = talks.map(t => t.id), ks = [];
A.equal(new Set(ids).size, ids.length); A.ok(!JSON.stringify(talks).includes('。'));
const W = [60, 90, 120, 180], han = /[\u4e00-\u9fff]/, made = talks.filter(t => t.one); A.ok(made.length >= 16);
for (const t of talks) { A.ok(t.sec >= 130 && t.sec <= 560 && t.zh && t.tag && t.channel && !t.notes, t.id); const o = t.one; if (!o) continue;
  A.ok(!han.test(JSON.stringify(o)) && o.h && o.who, t.id + ' 只能有英文'); A.ok(o.e[0] - o.s >= 42 && o.e[0] - o.s <= 78 && o.e.length <= W.length && o.e.every((e, i) => e <= t.sec + 1 && (!i || e > o.e[i - 1])), t.id);
  o.e.forEach((e, i) => A.ok(o.q.filter(q => q.t < e - 2).length >= 2 + i, t.id + ' 第 ' + i + ' 段題目不夠')); o.q.forEach(q => A.ok(q.o.length === 3 && new Set(q.o).size === 3 && q.o[q.a] && q.t >= o.s && q.x, t.id));
  (o.z || []).concat(o.q).forEach(q => A.ok(q.k && words(q.k).length >= 2 && words(q.k).length <= 10, t.id + ' 沒有原話 ' + q.q));
  if (o.z) { A.ok(o.z.length >= 2 && o.z.length <= 3, t.id); o.z.forEach(q => A.ok(q.o.length === 2 && q.o[0] !== q.o[1] && q.o[q.a] && q.x && q.t >= o.s && q.t < o.e[0] - 2 && words(q.q).length <= 10 && !/^(yes|no)$/i.test(q.o[q.a]) && q.o.every(x => words(x).length <= 5), t.id + ' 簡單題 ' + q.q)); }
  A.ok(o.ph.length); o.ph.forEach(p => { A.ok(p.t >= o.s && p.t < o.e[0] && p.ex && p.df && words(p.en).length >= 2, t.id); ks.push(p.k); }); }
A.equal(new Set(ks).size, ks.length);
// AI 給的段落：太短太長、超過影片的不要；題目不夠就縮回來
A.deepEqual(cut({ from: '0:10', to: ['1:10', '1:40', '9:00'] }, 300), { s: 10, e: [70, 100] }); A.equal(cut({ from: '0:10', to: ['0:30'] }, 300), null); A.equal(cut({ from: 'x', to: ['1:10'] }, 300), null);
{ const q = [15, 30, 50, 60, 80].map(t => ({ t })); A.deepEqual(fit({ s: 10, e: [70, 100, 130] }, q), { e: [70, 100], q: [15, 30, 50, 80].map(t => ({ t })) }); A.equal(fit({ s: 10, e: [70] }, q.slice(4)), null); }
// 順序：看過的不再出現、不對味的換掉、喜歡的類別往前、不連續同一類
const day = '2026-12-24', o = order(talks, {}, day); A.equal(o[0].id, ids[0]); A.ok(o[0].tag !== o[1].tag); A.equal(o.length, talks.filter(t => !(t.ac && !t.ac.ok)).length);
// 口音不標準的不排
A.deepEqual(order([{ id: 'a', tag: 'x', ac: { ok: false } }, { id: 'b', tag: 'x', ac: { ok: true } }, { id: 'c', tag: 'y' }], {}, day).map(t => t.id).sort(), ['b', 'c']);
A.ok(!order(talks, { shown: [{ id: ids[0], date: '2026-12-23' }] }, day).some(t => t.id === ids[0]));
A.equal(order(talks, { shown: [{ id: ids[0], date: day }] }, day).length, o.length);
A.ok(!order(talks, { shown: [{ id: ids[0], date: day }], feedback: { [ids[0]]: { v: -1, tag: talks[0].tag } } }, day).some(t => t.id === ids[0]));
const pos = (st, tag) => order(talks, st, day).findIndex(t => t.tag === tag); A.ok(pos({ feedback: { x: { v: 1, tag: '財經' }, y: { v: 1, tag: '財經' } } }, '財經') < pos({}, '財經'));
A.equal(toPick(made[0]).seg, 1); A.equal(ready([{ id: 1 }, { id: 2, one: {} }])[0].id, 2);
// 輪到那天才進〈三分鐘〉，長的不進，重跑不重複
const st = { date: day, picks: [toPick(made[0])] }; archive(st); archive(st); A.equal(st.phrases.length, made[0].one.ph.length); A.deepEqual(st.phrases[0].c, [made[0].one.s, made[0].one.e[0]]); A.equal(st.phrases[0].d, day);
const lg = { date: day, picks: [Object.assign({ long: true }, toPick(made[0]))] }; archive(lg); A.ok(!lg.phrases);
console.log('english notes tests passed');
