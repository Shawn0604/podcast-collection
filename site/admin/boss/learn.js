// 〈英文聽力〉的複習和進度、〈今日重點〉每天整理好的內容、搜尋。純計算，不連網路
// 12-24 使用者：「我目前的重點是英文聽力」「如果要選項 應該是英文才對」→ 只考英文聽力，日報、供應鏈、勵志只整理不考
// 頁面和早上的後台報告（podcast-collection 的 tool/boss_mail.mjs）共用，不要改名或搬走。測試：node tools/test_learn.js
// 依據：先回想再看答案、隔幾天再考，是 10 種學習方法裡最有用的兩種，重看和畫線幾乎沒用（Dunlosky 2013）；要記越久、間隔拉越長（Cepeda 2008）
// 今天那支答對幾題也存成卡片：v20261224 → 答對幾題.99990 加總題數.哪一天
// 卡片存「第幾關.下次哪天.上次哪天」，天數是 1970 年起算；筆記存 { x 內容, s 看到什麼, d 日期, r 0 還沒 1 做了 2 不做了, n 下次問 }
(function (root) {
  const GAP = [1, 3, 7, 21, 60], TOP = 4, DONE = 99999, MAX = 3;
  const dayNo = s => Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
  const dayStr = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const parse = v => { const m = /^(\d)\.(\d{5})\.(\d{5})$/.exec(v || ''); return m ? { g: +m[1], due: +m[2], last: +m[3] } : null; };
  const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10));
  // 聽對或聽錯之後，這張卡要存成什麼；聽對 4 次就不再考
  function grade(k, v, ok, today) {
    const t = dayNo(today), c = parse(v), g = ok ? (c ? c.g : 0) + 1 : 0;
    return g + '.' + (g > TOP ? DONE : t + GAP[g]) + '.' + t;
  }
  // 第一次看新概念、今天那支的句子聽錯：不算今天的複習，所以上次那天記成昨天
  const learn = (k, ok, today) => { const c = grade(k, '', ok, today).split('.'); c[2] = dayNo(today) - 1; return c.join('.'); };
  // 名詞和主題 → 一個編號：g 名詞、k 主題
  function deck(L) {
    const C = {};
    ((L && L.terms) || []).forEach(x => { C[x.k] = { k: x.k, q: x.q, a: [x.a], en: x.en, u: x.u, m: x.m }; });
    ((L && L.topics) || []).forEach(x => { C[x.k] = { k: x.k, q: x.q, a: [x.a], u: x.u, m: x.m }; });
    return C;
  }
  // 今天要複習的句子：到期的先，不夠 3 句用前幾天聽過、還沒考過的補；今天答過的算在 3 句裡，換一台裝置也接得下去
  function quiz(L, S, today) {
    const t = dayNo(today), card = S.card || {}, E = ((L && L.eng) || []).filter(x => x.d < today).map(x => ({ x, c: parse(card[x.k]) }));
    const done = E.filter(e => e.c && e.c.last === t).length, left = Math.max(0, MAX - done);
    const due = E.filter(e => e.c && e.c.due <= t && e.c.last !== t).sort((a, b) => a.c.due - b.c.due || (a.x.k < b.x.k ? -1 : 1));
    const fresh = E.filter(e => !e.c).sort((a, b) => a.x.d < b.x.d ? 1 : a.x.d > b.x.d ? -1 : a.x.k < b.x.k ? -1 : 1);
    return { done, left, list: due.concat(fresh).slice(0, left).map(e => e.x), due: due.length };
  }
  // 聽原句三選一：錯的選項用別句真的說法，長短差不多；同一支影片的先不放，因為整段 1 分鐘裡可能也聽得到，不夠才放離得遠的
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
  function options(x, pool) {
    const wd = s => s.toLowerCase().split(/\s+/), n = wd(x.en).length, seen = { [x.en.toLowerCase()]: 1 }, near = y => y.id === x.id && Math.abs(y.t - x.t) < 15, far = y => y.id === x.id ? 1 : 0;
    const L = pool.slice().sort((a, b) => far(a) - far(b)).filter(y => { const l = y.en.toLowerCase(); if (seen[l] || near(y) || l.includes(x.en.toLowerCase()) || x.en.toLowerCase().includes(l)) return false; seen[l] = 1; return true; })
      .map(y => ({ y: y.en, s: far(y), d: Math.abs(wd(y.en).length - n), h: hash(x.k + y.en) })).sort((a, b) => a.s - b.s || a.d - b.d || a.h - b.h).slice(0, 2).map(v => v.y);
    return [x.en].concat(L).sort((a, b) => hash(a + x.k) - hash(b + x.k));
  }
  // 今天那支答對幾題，和近 7 天的成績
  const vkey = today => 'v' + today.replace(/-/g, ''), heard = (n, all, today) => n + '.' + (99990 + all) + '.' + dayNo(today);
  function ear(S, today) {
    const t = dayNo(today), V = Object.keys(S.card || {}).filter(k => /^v\d{8}$/.test(k)).map(k => parse(S.card[k])).filter(Boolean).map(c => ({ n: c.g, all: c.due - 99990, d: c.last })), w = V.filter(v => v.d > t - 7 && v.d <= t);
    return { now: V.find(v => v.d === t) || null, days: V.length, n: w.reduce((s, v) => s + v.n, 0), all: w.reduce((s, v) => s + v.all, 0) };
  }
  // 漸進（12-25 使用者：「我希望是大概1分鐘左右的英文聽力」「當然我之後可以聽長一點的 但就是漸進」）：一次聽多長照成績，最近 5 天答對八成就加長，連 3 天不到一半就退一級
  // 12-26 使用者：「題目有點難 我希望是漸進式的」→ 最前面加一階簡單題（one.z，兩個選項、答案直接聽得到），3 天就能升；一次只變難一樣：先變題目，再變長度
  // 只看今天以前的，今天答完不會變長；日期從改成 1 分鐘那天算起
  const LEN = [60, 60, 90, 120, 180], UP = [3, 5, 5, 5, 5], FROM = dayNo('2026-12-26');
  function level(S, today) {
    const t = dayNo(today), V = Object.keys(S.card || {}).filter(k => /^v\d{8}$/.test(k)).map(k => parse(S.card[k])).filter(c => c && c.last >= FROM && c.last < t).map(c => ({ n: c.g, all: c.due - 99990, d: c.last })).sort((a, b) => a.d - b.d);
    let l = 0, w = [], dir = 0; const rate = a => a.reduce((s, v) => s + v.n, 0) / a.reduce((s, v) => s + v.all, 0);
    for (const v of V) {
      w.push(v);
      if (l < LEN.length - 1 && w.length >= UP[l] && rate(w.slice(-UP[l])) >= .8) { l++; w = []; dir = 1; } else if (l && w.length >= 3 && rate(w.slice(-3)) < .5) { l--; w = []; dir = -1; }
    }
    return { l, easy: !l, up: UP[l], len: LEN[l], next: LEN[l + 1] || 0, n: w.length, left: Math.max(0, UP[l] - w.length), dir: w.length ? 0 : dir };
  }
  // 今天聽到哪一秒、考哪幾題：影片沒有那麼長的段落就用最長的
  function cut(o, S, today) { const v = level(S, today), e = o.e[Math.min(Math.max(0, v.l - 1), o.e.length - 1)], easy = !!(v.easy && o.z && o.z.length); return { s: o.s, e, len: e - o.s, easy, q: easy ? o.z : o.q.filter(q => q.t < e - 2) }; }
  const mins = s => { const h = Math.max(2, Math.round(s / 30)); return h % 2 ? (h - 1) / 2 + ' 分半' : h / 2 + ' 分鐘'; };
  // 今天的勵志：沒讀過的裡面一天換一支，沒按讀過明天也會換；手機、電腦、早晨信同一支
  function daily(items, seen, today) { const l = (items || []).filter(x => !seen(x)), a = l.length ? l : items || []; return a.length ? a[dayNo(today) % a.length] : null; }
  // 今天的新概念：還沒學過的裡面，挑最近的日報提到的，看新聞時馬上用得到
  function concept(L, S, today) {
    const card = S.card || {}, t = dayNo(today), all = Object.values(deck(L));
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
    const out = [], add = (g, t, b, u, d, x) => { const T = String(t || '').toLowerCase(), B = [].concat(b, d || '', d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : '').join(' ').toLowerCase(); if (!W.every(w => T.includes(w) || B.includes(w))) return; out.push(Object.assign({ g, t, b: [].concat(b).filter(v => String(v) !== String(t) && W.some(w => String(v).toLowerCase().includes(w))).slice(0, 2), u, d: d || '', r: W.every(w => T.includes(w)) ? 1 : 0 }, x)); };
    noteList(S).forEach(x => add('你寫的', x.x, [x.s], '', x.d));
    L = L || {};
    (L.terms || []).forEach(x => add('名詞和主題', x.q, [x.a, x.en], x.u)); (L.topics || []).forEach(x => add('名詞和主題', x.q, [x.a], x.u)); (L.firms || []).forEach(x => add('名詞和主題', x.q, [x.a].concat(x.p), x.u));
    (L.news || []).forEach(x => add('日報', x.s || x.h, [x.h].concat(x.t, x.en ? x.en.t : []), '/issues/' + x.d + '/', x.d));
    (L.supply || []).forEach(x => add('供應鏈分析', x.t, [x.l].concat(x.p || [], x.k ? [x.k.one].concat(['who', 'num', 'idea'].map(f => x.k[f]).filter(Boolean).map(v => v.n + '，' + v.t)) : []), x.u, x.d));
    (mo || []).forEach(x => add('勵志', x.t, x.p, '#mo', '', { mo: x.id }));
    (L.eng || []).forEach(x => add('英文', x.en, [x.df || '', x.zh || '', x.ex].filter(Boolean), 'https://www.youtube.com/watch?v=' + x.id + '&t=' + Math.max(0, x.t - 3) + 's', x.d));
    (en || []).forEach(x => add('英文', x.zh || x.title, [x.title, x.why, x.channel], '#en'));
    const G = ['你寫的', '名詞和主題', '日報', '供應鏈分析', '勵志', '英文'];
    return G.map(g => ({ g, l: out.filter(x => x.g === g).sort((a, b) => b.r - a.r || (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)) })).filter(x => x.l.length);
  }
  root.FMLearn = { dayNo, dayStr, parse, grade, learn, quiz, options, vkey, heard, ear, level, cut, mins, LEN, daily, concept, noteList, noteDue, newNote, week, find, MAX };
  if (typeof module !== 'undefined') module.exports = root.FMLearn;
})(typeof window !== 'undefined' ? window : globalThis);
