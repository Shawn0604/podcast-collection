// 〈日曆〉的計算（2026-12-27）：哪一週有哪幾條、哪一天有哪些事、專案現在到哪。畫面在 index.html，測試在 tools/test_cal.js
// 資料是 podcast-collection 的 tool/calendar.js 做的 /admin/data/calendar.json；日期一律是墨爾本的日期 YYYY-MM-DD
(function (root) {
  const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const zone = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)), mel = ms => zone(ms, 'Australia/Melbourne');
  const shift = (m, n) => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  // 一個月的每一週，週日開頭，前後補滿
  function weeks(m) { const out = []; for (let d = add(m + '-01', -wd(m + '-01')); d.slice(0, 7) <= m; d = add(d, 7)) out.push([0, 1, 2, 3, 4, 5, 6].map(i => add(d, i))); return out; }
  const RANK = { project: 0, idea: 1, try: 2 }, isBar = x => x.kind in RANK;
  const isLate = (x, today) => !!x.check && x.check < today && !x.paused;
  // 顏色和開關用的分類：專案的步驟、時間跟著專案
  const cat = o => o.type === 'check' ? 'check' : o.type === 'date' ? 'date' : o.x.kind;
  // 專案範圍外、還沒做的步驟（例如元旦過後的看結果）：自己佔那一天，不把長條拉長；提案還沒點頭、取消了的不放
  const loose = x => x.kind === 'project' && !(x.send && !x.send.live) ? (x.steps || []).filter(s => !s.done && (s.date < x.from || s.date > x.to)).map(s => ({ type: 'step', x, d: s.date, name: s.t + '・' + x.name, short: s.t, s: s.s })) : [];
  const times = x => x.send && !x.send.live ? [] : (x.events || []).map(e => ({ type: 'event', x, at: Date.parse(e.at), d: mel(Date.parse(e.at)), name: e.name, s: e.s }));
  // 只佔一天的，順序和 Google 日曆一樣：整天的在前，有時間的在後
  const ones = items => [].concat(...items.map(loose), items.filter(x => x.check).map(x => ({ type: 'check', x, d: x.check, name: x.kind === 'try' ? '策略看成績' : x.name, s: x.judge || x.what })),
    items.filter(x => x.kind === 'date').map(x => ({ type: 'date', x, d: x.from, name: x.name, s: x.what })), [].concat(...items.map(times)).sort((a, b) => a.at - b.at));
  // 一週怎麼排：每件事 c＝從第幾格開始、n＝幾格、lane＝第幾層、l、r＝左右是不是真的頭尾；一天放不下 max 層就收成 more（還有幾個）；hide＝哪幾類不看
  function lay(items, w, max, hide = {}) {
    const use = [], put = (c, n) => { let k = 0; while ((use[k] || (use[k] = [])).slice(c, c + n).some(Boolean)) k++; for (let i = c; i < c + n; i++) use[k][i] = 1; return k; };
    const list = items.filter(x => isBar(x) && !hide[x.kind] && x.from <= w[6] && x.to >= w[0]).sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)).map(x => {
      const c = x.from > w[0] ? w.indexOf(x.from) : 0, e = x.to < w[6] ? w.indexOf(x.to) : 6;
      return { type: 'bar', x, name: x.name, c, n: e - c + 1, lane: put(c, e - c + 1), l: x.from >= w[0], r: x.to <= w[6] };
    }), one = ones(items).filter(o => !hide[cat(o)] && o.d >= w[0] && o.d <= w[6]).map(o => { const c = w.indexOf(o.d); return Object.assign({ c, n: 1, lane: put(c, 1), l: true, r: true }, o); });
    const more = [];
    w.forEach((d, c) => { const mine = one.filter(o => o.c === c); if (!mine.some(o => o.lane >= max)) return; const cut = mine.filter(o => o.lane >= max - 1), low = Math.min(...cut.map(o => o.lane)); cut.forEach(o => { o.hide = 1; }); more.push({ d, c, n: cut.length, lane: low }); });
    const out = list.concat(one.filter(o => !o.hide));
    return { list: out, more, lanes: out.concat(more).reduce((n, o) => Math.max(n, o.lane + 1), 0) };
  }
  // 那一天的清單：進行中的 → 專案範圍外的步驟 → 看成績 → 到期日 → 有時間的（照時間排）；策略的最後一天只列看成績
  function day(items, d, hide = {}) {
    const one = ones(items).filter(o => o.d === d && !hide[cat(o)]);
    return items.filter(x => isBar(x) && !hide[x.kind] && x.from <= d && x.to >= d && x.check !== d).sort((a, b) => RANK[a.kind] - RANK[b.kind]).map(x => ({ type: 'on', name: x.name, s: (x.steps || []).filter(s => s.date === d && !s.done).map(s => s.t).join('，'), x })).concat(one);
  }
  // 步驟的狀態：done 做完、you 等你、late 時間過了還沒記結果、wait 還沒到；「不做也沒關係」的過了就算完
  const step = (s, today) => s.done || (s.opt && s.date < today) ? 'done' : s.date < today ? 'late' : s.you ? 'you' : 'wait';
  // 現在輪到哪一步；mine＝輪到他而且可以回答了（卡片準備好，或日期到了）
  const turn = (x, today) => (x.steps || []).find(s => step(s, today) !== 'done'), mine = (s, today) => !!s && !!s.you && (!!s.ask || s.date <= today);
  // 專案頁最上面那一句。祝福送出之後不猜結果：這裡沒有寄送紀錄，只說時間過了
  function state(x, now) {
    const S = x.send, today = mel(now);
    if (x.kind === 'idea') return { t: '提案，等你點頭', act: ['ok', 'no'] };
    if (S && !S.live) return now >= Date.parse(S.end) ? { t: '取消了' } : { t: now < Date.parse(S.until) ? '取消了，不會送出' : '取消了，還沒輪到的不會送', act: ['resume'] };
    if (S) { const first = Math.min(...x.events.map(e => Date.parse(e.at))), t = md(mel(first)) + ' 0 點';
      return now < first ? { t: '排好了，' + t + '自動送出', act: ['cancel'] } : now < Date.parse(S.end) ? { t: '正在送，每個人當地 0 點', act: ['cancel'] } : { t: '送完了，等看結果' }; }
    const nx = turn(x, today); if (!nx) return { t: '做完了' };
    // 輪到他：選照片、可以送、做好了；Claude 正在做的寫正在做。還沒排定要送的都可以不做
    if (mine(nx, today)) return { t: '等你：' + nx.t, ask: nx.ask, act: (nx.ask ? nx.ask.kind === 'pick' ? ['redo'] : ['go'] : ['did']).concat('no') };
    return { t: (nx.woke ? '正在做：' : '下一步：') + nx.t, act: ['no'] };
  }
  const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
  // 要他看一下的：提案、過了看成績日的（暫停的不算）、專案輪到他的、步驟過期的
  const need = (items, today) => items.filter(x => x.kind === 'idea' || isLate(x, today) || x.kind === 'project' && !(x.send && !x.send.live) && (mine(turn(x, today), today) || x.steps.some(s => step(s, today) === 'late')));
  // 按過、網站還沒更新的：先照按的結果顯示；半小時還沒變就照網站的（代表沒存進去）
  const WANT = { ok: x => x.kind === 'project', no: x => !x, cancel: x => x.send && !x.send.live, resume: x => x.send && x.send.live };
  // 回答步驟的（選照片、重找、可以送、做好了）：那一步記的樣子變了就是存進去了
  const mark = x => JSON.stringify((x.steps || []).map(s => [s.done, !!s.ask, s.redo]));
  ['pick', 'redo', 'go', 'did'].forEach(a => { WANT[a] = (x, p) => mark(x) !== p.m; });
  function apply(items, P, now) {
    return items.map(x => { const p = P[x.id]; if (!p || now - p.at > 18e5 || !WANT[p.a] || WANT[p.a](x, p)) return x;
      return p.a === 'no' ? null : Object.assign({}, x, { saving: true }, p.a === 'ok' ? { kind: 'project' } : !['cancel', 'resume'].includes(p.a) ? {} : { send: Object.assign({}, x.send, { live: p.a === 'resume' }) }); }).filter(Boolean);
  }
  const api = { add, wd, mel, md, shift, weeks, lay, cat, isLate, day, step, state, turn, mine, mark, need, apply };
  if (typeof module !== 'undefined') module.exports = api; else root.FMCal = api;
})(this);
