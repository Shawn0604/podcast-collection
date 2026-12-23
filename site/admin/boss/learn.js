// 〈三分鐘〉（12-24）：每天三題回想、一個新概念、寫一句怎麼用；還有搜尋。純計算，不連網路
// 頁面和早晨信（podcast-collection 的 tool/boss_mail.mjs）共用，不要改名或搬走。測試：node tools/test_learn.js
// 依據：先回想再看答案、隔幾天再考，是 10 種學習方法裡最有用的兩種，重看和畫線幾乎沒用（Dunlosky 2013）；要記越久、間隔拉越長（Cepeda 2008）
// 卡片存「第幾關.下次哪天.上次哪天」，天數是 1970 年起算；筆記存 { x 內容, s 看到什麼, d 日期, r 0 還沒 1 做了 2 不做了, n 下次問 }
(function (root) {
  const GAP = [1, 3, 7, 21, 60], TOP = { n: 3 }, DONE = 99999, MAX = 3;
  const dayNo = s => Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
  const dayStr = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const parse = v => { const m = /^(\d)\.(\d{5})\.(\d{5})$/.exec(v || ''); return m ? { g: +m[1], due: +m[2], last: +m[3] } : null; };
  const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10));
  // 按下記得或忘了之後，這張卡要存成什麼。新聞考 3 次就好，會過期；名詞和觀念考 4 次
  function grade(k, v, ok, today) {
    const t = dayNo(today), c = parse(v), g = ok ? (c ? c.g : 0) + 1 : 0, top = TOP[k[0]] || 4;
    return g + '.' + (g > top ? DONE : t + GAP[g]) + '.' + t;
  }
  // 第一次看新概念：不算今天答過的題，所以上次那天記成昨天
  const learn = (k, ok, today) => { const c = grade(k, '', ok, today).split('.'); c[2] = dayNo(today) - 1; return c.join('.'); };
  // 所有能考的內容 → 一張卡一個編號：n 日報、g 名詞、k 主題、m 勵志（讀過的才考）、e 英文說法
  function deck(L, mo, seen) {
    const C = {}, has = Array.isArray(seen) ? k => seen.includes(k) : k => !!(seen || {})[k];
    ((L && L.news) || []).forEach(x => (x.e || []).forEach((e, i) => { const k = 'n' + x.d.replace(/-/g, '') + i; C[k] = { k, kind: '日報', from: md(x.d) + ' 日報', d: x.d, i, q: e, ask: '發生什麼事，會影響什麼', a: [x.t[i]], u: '/issues/' + x.d + '/' }; }));
    ((L && L.terms) || []).forEach(x => { C[x.k] = { k: x.k, kind: '名詞', from: '名詞', q: x.q, ask: '用一句話說給不懂的人聽', a: [x.a], en: x.en, u: x.u, m: x.m }; });
    ((L && L.topics) || []).forEach(x => { C[x.k] = { k: x.k, kind: '主題', from: '主題研究', q: x.q, ask: '重點是什麼', a: [x.a], u: x.u, m: x.m }; });
    ((L && L.eng) || []).forEach(x => { C[x.k] = { k: x.k, kind: '英文', from: '英文，' + x.ch, q: x.zh, ask: '用英文怎麼說', a: [x.en, x.ex, x.exzh], u: 'https://www.youtube.com/watch?v=' + x.id + '&t=' + Math.max(0, x.t - 3) + 's', day: x.d }; });
    (mo || []).forEach(x => { const s = String(x.id).slice(-6); if (has(s)) C['m' + s] = { k: 'm' + s, kind: '勵志', from: '勵志，你讀過', q: x.t, ask: '還記得哪幾點', a: x.p, u: '#mo' }; });
    return C;
  }
  // 今天要考的：到期的先考，不夠 3 題用 2 到 10 天前的日報、昨天以前的英文說法、讀過的勵志補；今天答過的算在 3 題裡，換一台裝置也接得下去
  function quiz(L, mo, S, today) {
    const t = dayNo(today), C = deck(L, mo, S.seen), card = S.card || {}, all = Object.keys(card).filter(k => C[k]).map(k => Object.assign({ k }, parse(card[k]))).filter(x => x.due);
    const done = all.filter(x => x.last === t).length, left = Math.max(0, MAX - done);
    const due = all.filter(x => x.due <= t && x.last !== t).sort((a, b) => a.due - b.due || (a.k < b.k ? -1 : 1)).map(x => C[x.k]);
    const fresh = Object.values(C).filter(c => !card[c.k]), news = fresh.filter(c => c.d && dayNo(c.d) <= t - 2 && dayNo(c.d) >= t - 10).sort((a, b) => a.i - b.i || (a.d < b.d ? 1 : -1)), read = fresh.filter(c => c.kind === '勵志'), eng = fresh.filter(c => c.kind === '英文' && c.day < today).sort((a, b) => a.day < b.day ? 1 : -1);
    const pick = [], one = {};
    news.forEach(c => { if (!one[c.d]) { one[c.d] = 1; pick.push(c); } });  // 一天最多一題，不要三題都同一天
    const fill = [pick[0], eng[0], read.length ? read[t % read.length] : null, pick[1], pick[2]].filter(Boolean);
    return { done, left, list: due.concat(fill).slice(0, left), due: due.length };
  }
  // 今天的新概念：還沒學過的裡面，挑最近的日報提到的，看新聞時馬上用得到
  function concept(L, S, today) {
    const card = S.card || {}, t = dayNo(today), C = deck(L, [], []), all = Object.values(C).filter(c => c.m);
    const now = all.find(c => { const p = parse(card[c.k]); return p && p.last === t - 1 && p.g === 1 && S.con === c.k; }); if (now) return Object.assign({ done: true }, now);
    const hit = c => { const x = ((L && L.news) || []).find(n => { const s = [n.h].concat(n.t).join(' ').toLowerCase(); return (c.m || []).some(w => s.includes(w.toLowerCase())); }); return x ? { d: x.d, t: x.t.find(v => c.m.some(w => v.toLowerCase().includes(w.toLowerCase()))) || x.h } : null; };
    return all.filter(c => !card[c.k]).map(c => Object.assign({ hit: hit(c) }, c)).sort((a, b) => (a.hit ? a.hit.d : '') < (b.hit ? b.hit.d : '') ? 1 : -1)[0] || null;
  }
  // 寫過的一句話：到了日子問一次做了沒
  const noteList = S => Object.entries(S.note || {}).map(([k, v]) => Object.assign({ k }, v)).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : a.k < b.k ? 1 : -1);
  const noteDue = (S, today) => noteList(S).filter(x => !x.r && x.n <= dayNo(today)).reverse()[0] || null;
  const newNote = (x, s, today) => ({ x: String(x).replace(/\s+/g, ' ').trim().slice(0, 300), s: String(s || '').slice(0, 80), d: today, r: 0, n: dayNo(today) + 7 });
  // 這週（星期一起）哪幾天做了
  function week(S, today) {
    const t = dayNo(today), mon = t - (t + 3) % 7, D = S.day || {}, on = n => { const k = dayStr(n).replace(/-/g, ''); return Array.isArray(D) ? D.includes(k) : !!D[k]; };
    const w = Array.from({ length: 7 }, (_, i) => ({ d: dayStr(mon + i), on: on(mon + i), today: mon + i === t, later: mon + i > t }));
    return { w, n: w.filter(x => x.on).length };
  }
  // 搜尋：空白隔開的字都要出現；標題有的排前面，再比日期新的
  function find(q, L, mo, S, en) {
    const W = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!W.length) return [];
    const out = [], add = (g, t, b, u, d, x) => { const T = String(t || '').toLowerCase(), B = [].concat(b).join(' ').toLowerCase(); if (!W.every(w => T.includes(w) || B.includes(w))) return; out.push(Object.assign({ g, t, b: [].concat(b).filter(v => String(v) !== String(t) && W.some(w => String(v).toLowerCase().includes(w))).slice(0, 2), u, d: d || '', r: W.every(w => T.includes(w)) ? 1 : 0 }, x)); };
    noteList(S).forEach(x => add('你寫的', x.x, [x.s], '', x.d));
    L = L || {};
    (L.terms || []).forEach(x => add('名詞和主題', x.q, [x.a, x.en], x.u)); (L.topics || []).forEach(x => add('名詞和主題', x.q, [x.a], x.u)); (L.firms || []).forEach(x => add('名詞和主題', x.q, [x.a].concat(x.p), x.u));
    (L.news || []).forEach(x => add('日報', x.s || x.h, [x.h].concat(x.t, x.en ? x.en.t : []), '/issues/' + x.d + '/', x.d));
    (L.supply || []).forEach(x => add('供應鏈分析', x.t, [x.l], x.u, x.d));
    (mo || []).forEach(x => add('勵志', x.t, x.p, '#mo', '', { mo: x.id }));
    (L.eng || []).forEach(x => add('英文', x.en + '，' + x.zh, [x.ex, x.exzh], 'https://www.youtube.com/watch?v=' + x.id + '&t=' + Math.max(0, x.t - 3) + 's', x.d));
    (en || []).forEach(x => add('英文', x.zh || x.title, [x.title, x.why, x.channel], '#en'));
    const G = ['你寫的', '名詞和主題', '日報', '供應鏈分析', '勵志', '英文'];
    return G.map(g => ({ g, l: out.filter(x => x.g === g).sort((a, b) => b.r - a.r || (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)) })).filter(x => x.l.length);
  }
  root.FMLearn = { dayNo, dayStr, parse, grade, learn, deck, quiz, concept, noteList, noteDue, newNote, week, find, MAX };
  if (typeof module !== 'undefined') module.exports = root.FMLearn;
})(typeof window !== 'undefined' ? window : globalThis);
