// 〈日曆〉的計算（2026-12-27）：哪一週有哪幾條、哪一天有哪些事、專案現在到哪。畫面在 index.html，測試在 tools/test_cal.js
// 資料是 podcast-collection 的 tool/calendar.js 做的 /admin/data/calendar.json；日期一律是墨爾本的日期 YYYY-MM-DD
(function (root) {
  const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const zone = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)), mel = ms => zone(ms, 'Australia/Melbourne');
  const shift = (m, n) => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  // 一個月的每一週，週日開頭，前後補滿
  function weeks(m) { const out = []; for (let d = add(m + '-01', -wd(m + '-01')); d.slice(0, 7) <= m; d = add(d, 7)) out.push([0, 1, 2, 3, 4, 5, 6].map(i => add(d, i))); return out; }
  const RANK = { project: 0, idea: 1, try: 2 }, isBar = x => x.kind in RANK;
  // 這一週的長條：c＝從第幾格開始、n＝幾格、lane＝第幾層、l、r＝左右是不是真的頭尾（不是就代表接到別週）
  function bars(items, w) {
    const end = [];
    return items.filter(x => isBar(x) && x.from <= w[6] && x.to >= w[0]).sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)).map(x => {
      const c = x.from > w[0] ? w.indexOf(x.from) : 0, e = x.to < w[6] ? w.indexOf(x.to) : 6;
      let lane = end.findIndex(v => v < c); if (lane < 0) lane = end.length; end[lane] = e;
      return { x, c, n: e - c + 1, lane, l: x.from >= w[0], r: x.to <= w[6] };
    });
  }
  // 那一天要標記號的：看成績、到期日
  const marks = (items, d) => items.filter(x => x.kind === 'date' ? x.from === d : x.check === d);
  const isLate = (x, today) => !!x.check && x.check < today && !x.paused;
  // 那一天的清單：有時間的（照時間排）→ 看成績 → 到期日 → 進行中的
  function day(items, d) {
    const ev = [], ck = [], dt = [], on = [];
    items.forEach(x => {
      const mine = (x.events || []).filter(e => mel(Date.parse(e.at)) === d).map(e => ({ type: 'event', at: Date.parse(e.at), name: e.name, s: e.s, x }));
      if (mine.length) ev.push(...mine); else if (x.check === d) ck.push({ type: 'check', name: x.name, s: x.judge || x.what, x }); else if (x.kind === 'date') { if (x.from === d) dt.push({ type: 'date', name: x.name, s: x.what, x }); }
      else if (isBar(x) && x.from <= d && x.to >= d) { const st = (x.steps || []).filter(s => s.date === d); on.push({ type: 'on', name: x.name, s: st.length ? st.map(s => s.t).join('，') : '', x }); }
    });
    return ev.sort((a, b) => a.at - b.at).concat(ck, dt, on.sort((a, b) => RANK[a.x.kind] - RANK[b.x.kind]));
  }
  // 步驟的狀態：done 做完、you 等你、late 時間過了還沒記結果、wait 還沒到；「不做也沒關係」的過了就算完
  const step = (s, today) => s.done || (s.opt && s.date < today) ? 'done' : s.date < today ? 'late' : s.you ? 'you' : 'wait';
  // 專案頁最上面那一句。祝福送出之後不猜結果：這裡沒有寄送紀錄，只說時間過了
  function state(x, now) {
    const S = x.send, today = mel(now);
    if (x.kind === 'idea') return { t: '提案，等你點頭', act: ['ok', 'no'] };
    if (S && !S.live) return now >= Date.parse(S.end) ? { t: '取消了' } : { t: now < Date.parse(S.until) ? '取消了，不會送出' : '取消了，還沒輪到的不會送', act: ['resume'] };
    if (S) { const first = Math.min(...x.events.map(e => Date.parse(e.at))), t = md(mel(first)) + ' 0 點';
      return now < first ? { t: '排好了，' + t + '自動送出', act: ['cancel'] } : now < Date.parse(S.end) ? { t: '正在送，每個人當地 0 點', act: ['cancel'] } : { t: '送完了，等看結果' }; }
    const nx = (x.steps || []).find(s => step(s, today) !== 'done');
    return { t: nx ? '下一步：' + nx.t : '做完了' };
  }
  const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
  // 要他看一下的：提案、過了看成績日的（暫停的不算）、專案的步驟過期
  const need = (items, today) => items.filter(x => x.kind === 'idea' || isLate(x, today) || x.kind === 'project' && !(x.send && !x.send.live) && x.steps.some(s => step(s, today) === 'late'));
  // 按過、網站還沒更新的：先照按的結果顯示；半小時還沒變就照網站的（代表沒存進去）
  const WANT = { ok: x => x.kind === 'project', no: x => !x, cancel: x => x.send && !x.send.live, resume: x => x.send && x.send.live };
  function apply(items, P, now) {
    return items.map(x => { const p = P[x.id]; if (!p || now - p.at > 18e5 || !WANT[p.a] || WANT[p.a](x)) return x;
      return p.a === 'no' ? null : Object.assign({}, x, { saving: true }, p.a === 'ok' ? { kind: 'project' } : { send: Object.assign({}, x.send, { live: p.a === 'resume' }) }); }).filter(Boolean);
  }
  const api = { add, wd, mel, md, shift, weeks, bars, marks, isLate, day, step, state, need, apply };
  if (typeof module !== 'undefined') module.exports = api; else root.FMCal = api;
})(this);
