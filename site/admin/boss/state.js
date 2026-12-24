// 自己按過的選擇（12-24）：勵志讀過 seen、求職放掉 drop、追過了 ask、今日重點做完的日子 day；有內容的兩種：考過的卡片 card、寫的一句話 note（格式在 learn.js）。手機和電腦同步
// 先記在這台裝置、畫面馬上變，再送到後台（POST /admin/api/boss，存在求職試算表那支 Apps Script，不進公開 repo）
// 沒網路或登入過期就留在佇列，下次打開再送；別台裝置改的，讀到 career 時一起拿到。測試：node tools/test_job.js
(function (root) {
  const T = ['seen', 'drop', 'ask', 'day'], M = ['card', 'note'], A = T.concat(M), KEY = 'boss_state';
  function make(store, send) {
    let s = { seen: {}, drop: {}, ask: {}, day: {}, card: {}, note: {}, q: [], ok: false }, going = null;
    try { s = Object.assign(s, JSON.parse(store.getItem(KEY) || '{}')); } catch (e) { }
    const good = o => o && A.includes(o.t) && /^[0-9a-z]{4,12}$/.test(o.k) && (!o.v || (o.t === 'card' ? /^\d\.\d{5}\.\d{5}$/.test(o.v) : o.t === 'note' ? !!(o.v.x && o.v.d) : true));  // 後台只收這種編號，壞的一筆不能卡住後面的
    s.q = (s.q || []).filter(good);
    const save = () => { try { store.setItem(KEY, JSON.stringify(s)); } catch (e) { } };
    const put = (t, k, v) => { if (v) s[t][k] = M.includes(t) ? v : 1; else delete s[t][k]; };
    const add = (t, k, v) => { s.q = s.q.filter(o => o.t !== t || o.k !== k); s.q.push({ t, k, v: v ? (M.includes(t) ? v : 1) : 0 }); };
    const flush = () => {
      if (going) return going;
      if (!s.q.length) return Promise.resolve(true);
      const now = s.q.slice(0, 300);
      return going = send(now).then(ok => { going = null; if (!ok) return false; s.q = s.q.filter(o => !now.includes(o)); save(); return s.q.length ? flush() : true; }, () => { going = null; return false; });
    };
    return {
      has: (t, k) => !!s[t][k], get: (t, k) => s[t][k], all: t => s[t], waiting: () => s.q.length, flush,
      set(t, ks, v) { [].concat(ks).filter(k => good({ t, k, v })).forEach(k => { put(t, k, v); add(t, k, v); }); save(); return flush(); },
      // 後台的為準，還沒送出去的蓋上去；第一次同步先把這台以前讀過的補上去
      merge(app) {
        if (!app) return false;
        if (!s.ok) { T.forEach(t => Object.keys(s[t]).forEach(k => { if (!(app[t] || []).includes(k)) add(t, k, 1); })); s.ok = true; }
        T.forEach(t => { if (!app[t]) return; s[t] = {}; app[t].forEach(k => { s[t][k] = 1; }); });  // 舊版後台沒給的種類就留著
        M.forEach(t => { if (app[t]) s[t] = Object.assign({}, app[t]); });
        s.q.forEach(o => put(o.t, o.k, o.v)); save(); flush(); return true;
      },
      seed(t, ks) { if (!s.ok) { ks.forEach(k => { s[t][k] = 1; }); save(); } }
    };
  }
  root.FMState = { make };
  if (typeof module !== 'undefined') module.exports = root.FMState;
})(typeof window !== 'undefined' ? window : globalThis);
