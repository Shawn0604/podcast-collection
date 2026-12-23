// 〈英文〉句子檢查的測試：node tool/test_english_notes.js，不連網路
const A = require('assert'), { ratio, usable, okQuiz, archive, secs, zh } = require('./english_notes.js');
const T = "so we were, you know, burning through cash and I had to make a call. It turns out nobody wanted to pull the plug on it";
A.equal(ratio('I had to make a call', T), 1); A.ok(ratio("nobody wanted to pull the plug", T) >= 0.99); A.ok(ratio('we decided to raise a new round of money', T) < 0.5); A.equal(ratio('', T), 0); A.equal(ratio('make a call', ''), 0);
A.ok(ratio('it turned out nobody wanted to pull the plug', T) >= 0.85);  // 差一個字可以
A.equal(secs('02:15'), 135); A.equal(secs('1:02:15'), 3735); A.equal(secs('abc'), null); A.equal(secs(''), null);
const x = { en: 'pull the plug', quote: 'nobody wanted to pull the plug on it', at: '02:15', zh: '喊停、終止計畫', ex: 'We had to pull the plug on the old server last night', exzh: '我們昨晚得把舊伺服器停掉' };
A.ok(usable(x)); for (const bad of [{ en: 'plug' }, { quote: 'we stopped it right there and then' }, { at: '' }, { zh: 'stop' }, { exzh: '' }, { quote: 'a '.repeat(20) }]) A.ok(!usable(Object.assign({}, x, bad)), JSON.stringify(bad));
A.equal(zh('他說了。然後走了。', 40), '他說了，然後走了');
// 題目格式
const Q = { q: 'What does he say his job is?', o: ['To know more', 'To help people work together', 'To write plans'], a: 1, at: '0:31', x: '讓聰明的人能合作' };
A.ok(okQuiz(Q, 240)); for (const bad of [{ a: 3 }, { o: ['a', 'b'] }, { o: ['Yes', 'yes', 'No'] }, { at: '9:00' }, { x: 'ok' }]) A.ok(!okQuiz(Object.assign({}, Q, bad), 240), JSON.stringify(bad));
// 片單：每支格式對、影片和片語不重複、秒數在影片裡
const talks = require('../data/english/listen.json').talks, { order, toPick } = require('./english.js'), ids = talks.map(t => t.id), ks = [];
A.equal(new Set(ids).size, ids.length); A.ok(!JSON.stringify(talks).includes('。'));
for (const t of talks) { A.ok(t.sec >= 130 && t.sec <= 560 && t.zh && t.tag && t.channel, t.id); if (!t.notes) continue; A.ok(t.notes.quiz.length >= 2 && t.notes.ph.length, t.id); t.notes.quiz.forEach(q => A.ok(q.o.length === 3 && q.o[q.a] && q.t < t.sec && q.x, t.id)); t.notes.ph.forEach(p => { A.ok(p.t < t.sec && p.ex && p.exzh); ks.push(p.k); }); }
// 順序：看過的不再出現、不對味的換掉、喜歡的類別往前、不連續同一類
const day = '2026-12-24', o = order(talks, {}, day); A.equal(o[0].id, ids[0]); A.ok(o[0].tag !== o[1].tag); A.equal(o.length, talks.length);
A.ok(!order(talks, { shown: [{ id: ids[0], date: '2026-12-23' }] }, day).some(t => t.id === ids[0]));
A.equal(order(talks, { shown: [{ id: ids[0], date: day }] }, day).length, talks.length);
A.ok(!order(talks, { shown: [{ id: ids[0], date: day }], feedback: { [ids[0]]: { v: -1, tag: talks[0].tag } } }, day).some(t => t.id === ids[0]));
const pos = (st, tag) => order(talks, st, day).findIndex(t => t.tag === tag); A.ok(pos({ feedback: { x: { v: 1, tag: '財經' }, y: { v: 1, tag: '財經' } } }, '財經') < pos({}, '財經'));
A.equal(toPick(talks[0]).seg, 7);
// 輪到那天才進〈三分鐘〉，長的不進，重跑不重複
const st = { date: day, picks: [toPick(talks[0])] }; archive(st); archive(st); A.equal(st.phrases.length, talks[0].notes.ph.length); A.equal(st.phrases[0].d, day);
const lg = { date: day, picks: [Object.assign({ long: true }, toPick(talks[0]))] }; archive(lg); A.ok(!lg.phrases);
console.log('english notes tests passed');
