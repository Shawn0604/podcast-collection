#!/usr/bin/env node
// 自動實驗（使用者 2026-12-05：「沒有感受到你有自動在研究，或研究完會自動去改進；參考市面上成熟的產品怎麼讓 AI 自動迭代」）。
// 參考：YouTube 標題、縮圖 A/B（Test & Compare：同時給兩三個版本，用觀看時間自動選贏家，沒有明顯贏家就用原本的）、
// Netflix／Duolingo（系統自己分配、自己挑贏家）、Google Ads（自動套用＋異動紀錄可以撤回）、DeepMind OPRO（把試過的做法和成績餵回去想下一個）。
// 每天晚上 reach.yml 學習紀錄之後跑（data/learning/table.json 剛更新）：
//   1. research/experiments.json 每個 running 的實驗：FB 中文影片分 A、B 兩組，算差多少、B 比 A 好的機率（bootstrap）
//   2. 夠了就自動決定：B 勝出 → 照 apply.B 改設定檔或 routine/short-logic.md，記〈修改紀錄〉、成長清單結案；
//      A 勝出或量到上限還分不出來 → 留原本（apply.A）
//   3. queued 的下一個自動開始（同一種輪法一次一個）；寫出今天、明天每一支排到哪一組（days、assign），寫稿 routine 照做
//   4. 有開始、有決定就寫 notes/research/exp-日期.txt（reach.yml 直接私訊）；結果 data/research/experiments-live.json（後台〈自動迭代〉）
//   node tool/experiments.js [--date 2026-12-06] [--dry]
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const F = {
  exp: () => process.env.EXP_FILE || path.join(root, 'research', 'experiments.json'),
  live: () => process.env.EXP_LIVE || path.join(root, 'data', 'research', 'experiments-live.json'),
  table: () => process.env.LEARNING_TABLE || path.join(root, 'data', 'learning', 'table.json'),
  issues: () => process.env.ISSUES_DIR || path.join(root, 'issues'),
  hooks: () => process.env.HOOKS_FILE || path.join(root, 'tool', 'explainer', 'hooks.json'),
  logic: () => process.env.LOGIC_MD || path.join(root, 'routine', 'short-logic.md'),
  notes: () => process.env.EXP_NOTES || path.join(root, 'notes', 'research'),
};
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const writeJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); };
const taipei = now => new Date((now == null ? Date.now() : now) + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const between = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
const BOOT = 2000;
// follows（2026-12-05 使用者：「以每支影片來說 97/13 遠遠大於 38/10」）：每支影片帶來幾個追蹤。一天能發的支數固定，同一個時段發哪一種，看的就是每支帶來多少追蹤
const METRIC = { views24: '24 小時觀看', hold3: '3 秒還在看', follow_rate: '每千位看到的人帶來的追蹤', follows: '每支影片帶來的追蹤' };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = s => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const q = (s, p) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];

// ---- 每一支影片：哪一支（早上 a／傍晚 b）、值多少 ----
const slotOf = r => r.short ? (/^b\//.test(r.short) ? 'b' : 'a') : null;
function shortOf(date, slot) { return readJson(path.join(F.issues(), date, slot === 'b' ? 'b' : '', 'short.json'), null); }
function fieldOf(s, field) {
  if (!s) return '';
  if (field === 'first_line') { const sc = (s.scenes || [])[0] || {}; return String((sc.lines || [])[0] || sc.say || sc.text || ''); }
  return String(s[field] || '');
}
function hold3(w) {
  if (!w || !Array.isArray(w.ret) || w.ret.length < 3 || !(w.len_s > 0)) return null;
  const step = w.len_s / (w.ret.length - 1), x = 3 / step, i = Math.floor(x);
  if (i >= w.ret.length - 1) return w.ret[w.ret.length - 1];
  return w.ret[i] + (w.ret[i + 1] - w.ret[i]) * (x - i);
}
function value(metric, r) {
  if (metric === 'views24') return r.views_24h > 0 ? Math.log(r.views_24h) : null;
  if (metric === 'hold3') return r.age_h >= 20 ? hold3(r.watch) : null;
  if (metric === 'follow_rate') return r.fb && r.fb.reach > 0 && r.fb.follows != null ? { f: r.fb.follows, r: r.fb.reach } : null;
  if (metric === 'follows') return r.age_h >= 72 && r.fb && r.fb.follows != null ? r.fb.follows : null;  // 追蹤要發片 72 小時才穩
  return null;
}
function inUnit(e, r) {
  if (r.platform !== 'facebook' || r.lang !== 'zh' || r.type !== 'video') return false;
  if (e.unit === 'main' && (r.clip || !r.short)) return false;
  if (e.unit === 'clip' && !r.clip) return false;
  const from = e.from || '0000', until = e.until || '9999';
  return r.date >= from && r.date <= until;
}
// verify：B 組要符合 re（flags 可選；not: true＝B 組要「不」符合，例如「不硬加台灣角度」）
const verifies = (v, text) => new RegExp(v.re, v.flags || '').test(text) !== !!v.not;
function armOf(e, r) {
  const a = e.arm_by || {};
  if (a.type === 'period') return r.date < a.split ? 'A' : 'B';
  if (a.type === 'weekday') return (a.B || []).includes(r.weekday) ? 'B' : 'A';
  const slot = slotOf(r);
  if (!slot) return null;
  if (a.type === 'days') return ((e.days || {})[r.date] || {})[slot] || null;
  if (a.type === 'tag') {
    const s = shortOf(r.date, slot), x = s && s.exp;
    const arm = x && x.id === e.id && (x.arm === 'A' || x.arm === 'B') ? x.arm : null;
    if (!arm || !e.verify) return arm;
    const ok = verifies(e.verify, fieldOf(s, e.verify.field));
    return (arm === 'B') === ok ? arm : null;  // 排 B 卻沒照做、排 A 卻寫成 B 的，都不算（不然會把兩組混在一起）
  }
  return null;
}

// ---- A、B 差多少、B 比 A 好的機率（bootstrap）----
function stat(metric, vals) {
  if (metric === 'follow_rate') { const f = vals.reduce((s, v) => s + v.f, 0), r = vals.reduce((s, v) => s + v.r, 0); return r ? Math.log(Math.max(f, 0.5) / r * 1000) : null; }  // 0 個追蹤當 0.5，才取得了 log
  return mean(vals);
}
function show(metric, vals) {
  if (!vals.length) return null;
  if (metric === 'views24') return Math.round(Math.exp(median(vals)));
  if (metric === 'hold3') return Math.round(mean(vals));
  if (metric === 'follows') return Math.round(mean(vals) * 10) / 10;
  const f = vals.reduce((s, v) => s + v.f, 0), r = vals.reduce((s, v) => s + v.r, 0);
  return r ? Math.round(f / r * 10000) / 10 : null;
}
function liftText(metric, d) {
  if (d == null) return '';
  if (metric === 'hold3') return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + ' 個百分點';
  if (metric === 'follows') return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + ' 個追蹤';
  return '×' + Math.exp(d).toFixed(2);
}
// 兩個 pair 實驗同時跑時（一個每天換、一個每兩天換）：同一天 B − A 的差裡，另一個實驗的影響是 +（它的 B 也在這支）或 −（在另一支）。
// 用迴歸 d = 效果 + c·s 把它扣掉（s 是 ±1），四天一輪本來就會抵掉，這樣量到一半時也不會偏
function fit(ds, ss) {
  const n = ds.length, mx = mean(ss), my = mean(ds);
  const sxx = ss.reduce((t, x) => t + (x - mx) * (x - mx), 0);
  if (!ss.some(x => x !== 0) || sxx < 1e-9 || n < 3) return mean(ds);
  const b = ss.reduce((t, x, i) => t + (x - mx) * (ds[i] - my), 0) / sxx;
  return my - b * mx;
}
function evaluate(e, rows, metric, others) {
  const rnd = rng(hash(e.id + metric));
  const peers = (others || []).filter(o => o !== e && o.id !== e.id && o.design === 'pair' && o.kind !== 'observe' && (o.status === 'running' || o.status === 'decided'));
  const got = rows.filter(r => inUnit(e, r)).map(r => ({ r, arm: armOf(e, r), v: value(metric, r) })).filter(x => x.arm && x.v != null);
  const A = got.filter(x => x.arm === 'A'), B = got.filter(x => x.arm === 'B');
  const out = { metric, name: METRIC[metric], A: { n: A.length, show: show(metric, A.map(x => x.v)) }, B: { n: B.length, show: show(metric, B.map(x => x.v)) } };
  let boots = [], d = null;
  if (e.design === 'pair' && metric !== 'follow_rate') {
    const by = {};
    for (const x of got) (by[x.r.date] = by[x.r.date] || {})[x.arm] = by[x.r.date][x.arm] || x;
    const dates = Object.keys(by).sort().filter(k => by[k].A && by[k].B);
    const diffs = dates.map(k => by[k].B.v - by[k].A.v);
    // 另一個同時跑的實驗：它在這天 B 那支是 B（+1）、A（−1）、沒排（0）
    const sgn = dates.map(k => peers.reduce((t, o) => { const ob = armOf(o, by[k].B.r), oa = armOf(o, by[k].A.r); return t + (ob === 'B' && oa === 'A' ? 1 : ob === 'A' && oa === 'B' ? -1 : 0); }, 0));
    out.n = diffs.length; out.dates = dates;
    if (sgn.some(x => x !== 0)) out.adjusted = true;
    if (diffs.length) {
      d = fit(diffs, sgn);
      for (let i = 0; i < BOOT; i++) { const ix = Array.from({ length: diffs.length }, () => Math.floor(rnd() * diffs.length)); boots.push(fit(ix.map(j => diffs[j]), ix.map(j => sgn[j]))); }
    }
  } else {
    out.n = Math.min(A.length, B.length);
    if (A.length && B.length) {
      const av = A.map(x => x.v), bv = B.map(x => x.v);
      d = stat(metric, bv) - stat(metric, av);
      const pick = a => Array.from({ length: a.length }, () => a[Math.floor(rnd() * a.length)]);
      for (let i = 0; i < BOOT; i++) boots.push(stat(metric, pick(bv)) - stat(metric, pick(av)));
    }
  }
  if (boots.length) {
    boots.sort((x, y) => x - y);
    out.d = d; out.lo = q(boots, 0.05); out.hi = q(boots, 0.95);
    out.p = Math.round((boots.filter(x => x > 0).length + boots.filter(x => x === 0).length / 2) / boots.length * 1000) / 1000;
    out.lift = liftText(metric, d); out.range = liftText(metric, out.lo) + '～' + liftText(metric, out.hi);
  }
  return out;
}
function label(ev) {
  if (!ev || ev.p == null || ev.n < 2) return '剛開始，還在量';
  if (ev.p >= 0.95) return 'B 勝出';
  if (ev.p <= 0.05) return 'A 勝出';
  if (ev.p >= 0.8) return 'B 可能比較好';
  if (ev.p <= 0.2) return 'A 可能比較好';
  return '還看不出來';
}

// ---- 排班：pair 實驗每一天早上那支排 A 還是 B（傍晚那支相反）----
function armsFor(e, date) {
  if (!e.from || date < e.from) return null;
  const block = Math.floor(between(e.from, date) / (e.pattern || 1));
  const a = block % 2 === 0 ? 'B' : 'A';
  return { a, b: a === 'A' ? 'B' : 'A' };
}
// 影片開頭版本（tool/short_video.py hook_of、tool/learning.js openingOf 都照這個）：實驗排到的 → 決定後固定的 → 舊的單雙日
// 2026-12-17 起短影音回到 12/03 的設定（使用者 2026-12-16：「維持之前那個最好流量的 reels 設定，全部都維持一樣」）：
// 開頭不跟自動實驗、也不用實驗寫進 hooks.json 的 fixed，只照雙數 direct、單數 cover（tool/short_video.py REVERT_FROM 一樣）
const REVERT_FROM = '2026-12-17';
function hookFor(date, slot) {
  const db = date >= REVERT_FROM ? { items: [] } : readJson(F.exp(), { items: [] });
  for (const e of db.items || []) {
    const arm = e.set && e.set.key === 'hook' && ((e.days || {})[date] || {})[slot || 'a'];
    if (arm) return e.set[arm];
  }
  const h = readJson(F.hooks(), null);
  if (!h) return 'cover';
  if (h.fixed && date >= (h.fixed_from || '0000') && date < REVERT_FROM) return h.fixed;
  if (date < h.from) return 'cover';
  return Number(date.slice(8, 10)) % 2 === 0 ? h.even : h.odd;
}

// ---- 決定之後自動套用 ----
function logicAdd(text, today, id, evidence, dry) {
  if (dry) return;
  const f = F.logic();
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const H = '## 自動實驗採用的做法';
  if (!s.includes(H)) {
    const at = s.indexOf('## 修改紀錄');
    const block = H + '\n\n每天的兩支影片輪流用兩種做法，tool/experiments.js 每晚重算，夠把握就自動寫進來（research/experiments.json）。寫稿照做，和上面衝突時以這裡為準\n\n';
    s = at < 0 ? s.replace(/\n*$/, '\n\n') + block : s.slice(0, at) + block + s.slice(at);
  }
  const i = s.indexOf(H), j = s.indexOf('\n## ', i + H.length);
  const end = j < 0 ? s.length : j;
  s = s.slice(0, end).replace(/\n*$/, '\n') + '- ' + text + '（' + today + ' 自動實驗 ' + id + '：' + evidence + '）\n' + (j < 0 ? '' : '\n' + s.slice(end).replace(/^\n+/, ''));
  fs.writeFileSync(f, s);
}
function logicLog(line, dry) {
  if (dry) return;
  const f = F.logic();
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  if (!s.includes('## 修改紀錄')) s = s.replace(/\n*$/, '\n\n## 修改紀錄\n\n');
  fs.writeFileSync(f, s.replace(/\n*$/, '\n') + '- ' + line + '\n');
}
function logicDrop(id, dry) {
  if (dry) return;
  const f = F.logic();
  const s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), H = '## 自動實驗採用的做法', i = s.indexOf(H);
  if (i < 0) return;
  const j = s.indexOf('\n## ', i + H.length), end = j < 0 ? s.length : j;
  fs.writeFileSync(f, s.slice(0, i) + s.slice(i, end).split('\n').filter(l => !(l.startsWith('- ') && l.includes('自動實驗 ' + id + '：'))).join('\n') + s.slice(end));
}
function applyActions(e, winner, today, evidence, dry) {
  const done = [];
  for (const a of ((e.apply || {})[winner === 'none' ? 'A' : winner] || [])) {
    if (a.json) {
      const f = path.join(root, a.json), file = a.json === 'tool/explainer/hooks.json' ? F.hooks() : f;
      const o = readJson(file, {});
      Object.assign(o, a.set);
      if (a.set && a.set.fixed) o.fixed_from = addDays(today, 1);
      if (!dry) writeJson(file, o);
      done.push(a.json + ' 改成 ' + JSON.stringify(a.set));
    }
    if (a.logic) { logicAdd(a.logic, today, e.id, evidence, dry); done.push('出片邏輯加一條：' + a.logic); }
    if (a.logic_remove) { logicDrop(a.logic_remove, dry); done.push('出片邏輯拿掉 ' + a.logic_remove + ' 加的那一條'); }
  }
  return done;
}
function planUpdate(e, fn) {
  if (!e.plan) return null;
  const f = process.env.GROWTH_PLAN || path.join(root, 'research', 'growth-plan.json');
  const db = readJson(f, null), it = db && (db.items || []).find(x => x.id === e.plan);
  if (!it) return null;
  const r = fn(it, db);
  writeJson(f, db);
  return r;
}

// ---- ③ 執行有沒有到位：排了的每一支有沒有照做、數字有沒有進來（企業的執行率；只有照做又有數字的才算進實驗）----
// ok＝照排的做、數字也進來了；waiting＝照做了、數字還沒滿（3 秒留存要發片 20 小時後）；not_followed＝沒照排的寫（沒有 exp、或 verify 對不上）；
// skipped＝排 B 但找不到合適的題材，照 A 寫並寫了原因；missing＝FB 數字裡沒有這支（沒發、或抓數字失敗）
function health(e, rows, today) {
  const out = { due: 0, ok: 0, waiting: 0, not_followed: 0, skipped: 0, missing: 0, list: [] };
  if (e.design !== 'pair' || !e.days) return out;
  for (const d of Object.keys(e.days).sort()) {
    if (d > addDays(today, -1)) continue;   // 24 小時的數字隔天才有
    for (const slot of ['a', 'b']) {
      const want = e.days[d][slot], r = rows.find(x => inUnit(e, x) && x.date === d && slotOf(x) === slot);
      let st = 'missing';
      if (r) {
        const arm = armOf(e, r);
        if (arm === want) st = value(e.metric, r) == null ? 'waiting' : 'ok';
        else { const sh = e.arm_by && e.arm_by.type === 'tag' ? shortOf(d, slot) : null; st = sh && sh.exp && sh.exp.id === e.id && sh.exp.skip ? 'skipped' : 'not_followed'; }
      }
      out.due++; out[st]++; out.list.push({ date: d, slot, arm: want, state: st });
    }
  }
  const did = out.ok + out.waiting, all = did + out.not_followed + out.skipped;
  out.follow_pct = all ? Math.round(did / all * 100) : null;                        // 照做率
  out.data_pct = out.due ? Math.round((out.due - out.missing) / out.due * 100) : null;  // 數字有進來的比例
  out.list = out.list.slice(-8);
  return out;
}
// 北極星：FB 中文影片每千位看到的人帶來幾個追蹤（主影片＋精華；from–to 是發片日，台北）
function northStar(rows, from, to) {
  const g = rows.filter(r => r.platform === 'facebook' && r.lang === 'zh' && r.type === 'video' && r.date >= from && r.date <= to && r.fb && r.fb.reach > 0 && r.fb.follows != null);
  const reach = g.reduce((t, r) => t + r.fb.reach, 0), fo = g.reduce((t, r) => t + r.fb.follows, 0);
  return { n: g.length, reach, follows: fo, per1k: reach ? Math.round(fo / reach * 10000) / 10 : null, from, to };
}
// 每天帶來的追蹤（全部中文 FB 影片，主影片＋精華）：改「一天發幾支」的做法（例如 E5 精華加量）看每天總共帶來幾個追蹤，
// 每千人會被支數稀釋，看不出來；每支平均也一起記，看精華多了會不會互相搶
function dailyFollows(rows, from, to) {
  const g = rows.filter(r => r.platform === 'facebook' && r.lang === 'zh' && r.type === 'video' && r.date >= from && r.date <= to && r.fb && r.fb.follows != null);
  const fo = g.reduce((t, r) => t + r.fb.follows, 0), days = new Set(g.map(r => r.date)).size;
  return { n: g.length, days, follows: fo, per_day: days ? Math.round(fo / days * 10) / 10 : null, per_video: g.length ? Math.round(fo / g.length * 10) / 10 : null, from, to };
}
// ④⑤ 用現有數據決定的（design data，例如 E5 精華加量）：每晚重算，不是寫死的（使用者 2026-12-05：「很像是直接寫死的，而不是跑出結果然後還會去再進行回測」）
// - basis：決定時的依據再算一次（上線前每支精華對每支主影片帶來的追蹤、精華比較好的機率、拿掉最多的那一支還成不成立）
// - before／after：上線前對上線後到今天，每天帶來的追蹤（只算發片 72 小時以上、追蹤數字穩了的）
// - added：新加的那一段（每支影片的第 CLIP_PER 段＝精華 4、8）每支帶來幾個，對上線後其他精華；精華加量有沒有用，最直接看這個
const CLIP_PER = 4;
function trackData(e, rows, today) {
  const on = e.result.shipped || addDays(e.result.decided, 1);
  const fb = rows.filter(r => r.platform === 'facebook' && r.lang === 'zh' && r.type === 'video' && r.fb && r.fb.follows != null);
  const grp = a => { const v = a.map(r => r.fb.follows).sort((x, y) => x - y), s = v.reduce((t, x) => t + x, 0), n = v.length;
    return { n, follows: s, mean: n ? Math.round(s / n * 10) / 10 : null, median: n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : null, top: n ? v[n - 1] : null, stable: a.filter(r => r.age_h >= 72).length }; };
  const inR = (r, a, b) => r.date >= a && r.date <= b;
  const bFrom = e.basis_from || '2026-12-02', bTo = addDays(on, -1);
  const bc = fb.filter(r => r.clip && inR(r, bFrom, bTo)), bm = fb.filter(r => !r.clip && inR(r, bFrom, bTo));
  const basis = { from: bFrom, to: bTo, clip: grp(bc), main: grp(bm), p: null, without_top: null };
  if (bc.length >= 3 && bm.length >= 3) {
    const rnd = rng(hash(e.id + 'basis')), cv = bc.map(r => r.fb.follows), mv = bm.map(r => r.fb.follows);
    const mean = v => v.reduce((t, x) => t + x, 0) / v.length, pick = v => Array.from({ length: v.length }, () => v[Math.floor(rnd() * v.length)]);
    let win = 0; for (let i = 0; i < BOOT; i++) if (mean(pick(cv)) > mean(pick(mv))) win++;
    basis.p = Math.round(win / BOOT * 100);
    const rest = cv.slice().sort((x, y) => x - y).slice(0, -1);
    basis.without_top = { mean: Math.round(mean(rest) * 10) / 10, share: basis.clip.follows ? Math.round(basis.clip.top / basis.clip.follows * 100) : 0 };
  }
  const st = fb.filter(r => r.age_h >= 72), end = addDays(on, 13) < today ? addDays(on, 13) : today;
  const before = dailyFollows(st, e.verify_from || addDays(on, -14), addDays(on, -1)), after = dailyFollows(st, on, end);
  const ac = st.filter(r => r.clip && inR(r, on, end));
  const added = grp(ac.filter(r => r.clip === CLIP_PER || r.clip === 2 * CLIP_PER)), others = grp(ac.filter(r => r.clip !== CLIP_PER && r.clip !== 2 * CLIP_PER));
  const waiting = fb.filter(r => r.age_h < 72 && r.date >= on).length;
  return { at: today, basis, before, after, added, others, waiting, first_stable: addDays(on, 3) };
}
// ① 開始前定好的判定規則（參考 Eppo／Datadog 的 protocol、GrowthBook／Statsig 的 decision framework，2026-12-05 使用者：「去參考其他別人的成熟產品」）：
// 開始那一刻存進 e.protocol 鎖住，之後判定一律照它；開始後有人改 metric、天數，不算數（照開始前的判，並私訊）
function protocolOf(e) {
  if (e.kind === 'observe') return { metric: e.metric, until: e.until || null, auto: false };
  if (e.design === 'data') return { by: 'user', verify: e.verify_metric || 'north_star', verify_days: 14, verify_ratio: TARGET.verify_ratio, reverse: 'ask' };
  return { metric: e.metric, min_n: e.min_n, max_n: e.max_n, ship_p: 0.95, keep_p: 0.05, guard: e.metric === 'follow_rate' || e.metric === 'follows' ? null : 'follow_rate', guard_p: 0.1,
    verify: 'north_star', verify_days: 14, verify_ratio: TARGET.verify_ratio, reverse: 'auto' };
}
// 規則寫成人看得懂的句子（後台、私訊都用這個，不另外手寫）
function rulesText(p) {
  if (!p) return [];
  if (p.auto === false) return ['只觀察、不自動改：' + (p.until ? md(p.until) + ' 結案，' : '') + '前後比只當參考'];
  if (p.by === 'user') return ['你決定上線（沒有 A/B）', '上線 ' + p.verify_days + ' 天後驗收：' + (p.verify === 'daily_follows' ? '每天帶來的追蹤' : '每千位看到的人帶來的追蹤') + '掉超過 ' + Math.round((1 - p.verify_ratio) * 100) + '% → 私訊你決定要不要改回'];
  return ['比「' + (METRIC[p.metric] || p.metric) + '」：同一天早上、傍晚一支 A 一支 B',
    '量滿 ' + p.min_n + ' 天後，B 比 A 好的機率 ≥' + Math.round(p.ship_p * 100) + '% → B 上線；≤' + Math.round(p.keep_p * 100) + '% → 留 A；量到 ' + p.max_n + ' 天還分不出來 → 留 A',
    p.guard ? '護欄：每千位看到的人帶來的追蹤，B 比 A 好的機率 ≤' + Math.round(p.guard_p * 100) + '% → 不上線' : '指標本身就是追蹤，不另外設護欄',
    '上線 ' + p.verify_days + ' 天後驗收：追蹤掉超過 ' + Math.round((1 - p.verify_ratio) * 100) + '% → 自動排「要不要改回原本」的測試'];
}
// ④ 你直接決定的（沒有 A/B，參考 Statsig「Make Decision」：一定要填原因、存一份當下結果的快照）：只能用這個寫，不能手寫 result
// node tool/experiments.js --decide E5 --winner B --quote "主影片照舊、精華加量" [--ship 2026-12-07] [--date 2026-12-05]
function decideByUser(db, rows, id, { winner, quote, ship, date }) {
  const e = db.items.find(x => x.id === id);
  if (!e) throw new Error('沒有 ' + id);
  if (!quote || !String(quote).trim()) throw new Error('要附你的原話（--quote）');
  if (!['A', 'B', 'none'].includes(winner)) throw new Error('--winner 只能是 A、B、none');
  const today = date || taipei();
  e.design = 'data'; e.status = 'decided'; e.protocol = Object.assign(protocolOf(e), { at: today });
  e.result = { decided: today, winner, by: 'user', quote: String(quote).trim(), text: '你決定：「' + String(quote).trim() + '」' };
  if (winner === 'B') { e.result.shipped = ship || addDays(today, 1); e.result.verify_on = addDays(today, 17); }
  e.result.snapshot = trackData(e, rows, today);  // 決定那一刻程式算的數字（唯讀快照，之後每晚的 track 另外算）
  return e;
}
// 結果只能由程式寫（check_experiments.js、test 都用這個檢查）：by＝formula（公式判定）、rule（規則自動拿掉）、user（你決定，要有原話和快照）
function resultProblems(e) {
  const R = e.result, out = [];
  if (!R) return out;
  if (!['formula', 'rule', 'user'].includes(R.by)) out.push(e.id + ' 的結果沒有標誰決定的（by 要是 formula、rule、user）：結果只能由 tool/experiments.js 寫');
  if (R.by === 'user') {
    if (!R.quote || R.text !== '你決定：「' + R.quote + '」') out.push(e.id + ' 是你決定的：text 只能是「你決定：「原話」」，數字由程式算，不能手寫');
    if (!R.snapshot) out.push(e.id + ' 是你決定的：要有決定當下程式算的快照（用 --decide 寫）');
  }
  if (R.by === 'formula' && (!String(R.text || '').startsWith('「' + e.title + '」') || R.n == null)) out.push(e.id + ' 是公式判定的：text、n 要是程式產生的');
  if (R.by === 'formula' && e.kind !== 'observe' && !e.protocol) out.push(e.id + ' 是公式判定的：要有開始前鎖住的規則（protocol）');
  return out;
}
const nextId = items => 'E' + (Math.max(0, ...items.map(x => +((/^E(\d+)$/.exec(x.id) || [])[1] || 0))) + 1);
const enqueueFront = (items, e) => { const i = items.findIndex(x => x.status === 'queued'); if (i < 0) items.push(e); else items.splice(i, 0, e); };
// ⑤ 驗收沒過：排「要不要改回原本」的 A/B（A＝現在的做法、B＝改回原本；B 贏了才改回去，分不出來就留現在的）
function reverseOf(e, items, today, why) {
  if (items.some(x => x.source === 'verify' && x.source_exp === e.id)) return null;
  const back = [];
  for (const a of (e.apply || {}).B || []) {
    if (a.logic) back.push({ logic_remove: e.id });
    if (a.json) { const old = ((e.apply || {}).A || []).find(x => x.json === a.json); back.push(old ? { json: a.json, set: old.set } : { json: a.json, set: { fixed: e.set ? e.set.A : null } }); }
  }
  const r = { id: nextId(items), title: '驗收：「' + e.title + '」要不要改回原本', kind: e.kind, unit: e.unit || 'main',
    arms: { A: '現在的做法：' + e.arms.B, B: '改回原本：' + e.arms.A }, arm_by: e.arm_by, design: 'pair', pattern: e.pattern || 2,
    metric: 'follow_rate', also: [e.metric].filter(m => m && m !== 'follow_rate'), min_n: 7, max_n: 14,
    apply: { B: back }, status: 'queued', days: {}, source: 'verify', source_exp: e.id, queued: today, why: why + '。前後比會受新聞、粉專成長影響，所以用 A/B 確認，不直接改回' };
  if (e.set) r.set = { key: e.set.key, A: e.set.B, B: e.set.A };
  if (e.verify) r.verify = Object.assign({}, e.verify, { not: !e.verify.not });
  if (e.source_rule) { r.source_rule = e.source_rule; r.flip = !e.flip; }
  if (e.kind === 'writing') { r.instruction = e.instruction_a || '照原本的出片邏輯寫'; r.instruction_a = e.instruction; }
  return r;
}
// ⑦ 迭代成績單（每週一週報、後台〈自動迭代〉最上面）：7 天和 28 天的提案、開始、有結果、上線、驗收、平均幾天有結果、照做率、北極星
// 標準（沒達到後台標紅、週報寫原因和改法）：照做率、數字有進來 ≥90%；同時 2 個在測；待測試至少 1 個；平均 14 天內有結果；上線後追蹤不能掉超過兩成
const TARGET = { follow_pct: 90, data_pct: 90, running: 2, queued: 1, cycle: 14, verify_ratio: 0.8 };
function kpi(items, rows, today, healths) {
  const ab = items.filter(e => e.kind !== 'observe' && e.design === 'pair');
  const inW = (d, n) => !!d && d > addDays(today, -n) && d <= today;
  const win = n => {
    const dec = ab.filter(e => e.status === 'decided' && e.result && inW(e.result.decided, n)), ver = ab.filter(e => e.result && e.result.verified && inW(e.result.verified.date, n));
    return { proposed: ab.filter(e => inW(e.queued || e.started, n)).length, started: ab.filter(e => inW(e.started, n)).length, decided: dec.length,
      shipped: dec.filter(e => e.result.winner === 'B').length, kept: dec.filter(e => e.result.winner !== 'B').length,
      verified: ver.length, flagged: ver.filter(e => e.result.verified.status === 'flag').length,
      cycle: dec.length ? Math.round(dec.reduce((t, e) => t + between(e.from || e.started, e.result.decided), 0) / dec.length * 10) / 10 : null };
  };
  const h = healths.concat(ab.filter(e => e.status === 'decided' && e.result && e.result.health && inW(e.result.decided, 28)).map(e => e.result.health));
  const sum = k => h.reduce((t, x) => t + (x[k] || 0), 0), did = sum('ok') + sum('waiting'), all = did + sum('not_followed') + sum('skipped'), due = sum('due');
  return { w7: win(7), w28: win(28), follow_pct: all ? Math.round(did / all * 100) : null, data_pct: due ? Math.round((due - sum('missing')) / due * 100) : null,
    // 追蹤要發片 72 小時才穩：這週＝3–9 天前發的、上週＝10–16 天前發的
    ns: { now: northStar(rows, addDays(today, -9), addDays(today, -3)), prev: northStar(rows, addDays(today, -16), addDays(today, -10)) },
    capacity: { running: ab.filter(e => e.status === 'running').length, max: 2 }, queued: items.filter(e => e.status === 'queued').length, target: TARGET };
}

// 待測試收哪些來源（使用者 2026-12-05 同意）：imitate＝每週模仿檢討從成長最快的同類學來的；user＝使用者在對話裡同意要測的；
// verify＝上線後驗收沒過、要不要改回原本（程式自己排）。其他來源不再測（run 會把還沒開始的拿掉）
const AB_SOURCES = new Set(['imitate', 'user', 'verify']);

// ④→① B 贏了：B 變成新的 A（冠軍）。2026-12-05 起不再排細修版（A/B 只測模仿來的改動，見 AB_SOURCES），這份清單只給後台看哪些做法是現在的冠軍
// 以前：成長迭代接著提一個在 B 上再細修的版本（B1）來挑戰（source refine、parent）。
// 細修版贏了就換它當冠軍、再往下細修；同一個冠軍試了兩個細修版都沒贏、或已經細修 3 代，這條線先停（到了我們量得出來的極限：一天一組只抓得到 1.5–2 倍的差）
// 驗收沒過的不細修（正在排改回原本）
function refineList(items) {
  const byId = Object.fromEntries(items.map(x => [x.id, x]));
  const depth = e => { let d = 0, x = e; while (x && x.parent && d < 9) { d++; x = byId[x.parent]; } return d; };
  return items.filter(e => e.kind !== 'observe' && e.design === 'pair' && e.status === 'decided' && e.result && e.result.winner === 'B' && e.source !== 'verify' && !e.flip
      && !(e.result.verified && e.result.verified.status === 'flag') && depth(e) < 3)
    .filter(e => { const ch = items.filter(x => x.parent === e.id && x.status !== 'dropped');
      return ch.length < 2 && !ch.some(x => x.status === 'queued' || x.status === 'running' || (x.result && x.result.winner === 'B')); })
    .map(e => ({ id: e.id, title: e.title, kind: e.kind, now: e.arms.B, was: e.arms.A, decided: e.result.decided, lift: e.result.lift || null, depth: depth(e),
      tried: items.filter(x => x.parent === e.id && x.result).map(x => ({ id: x.id, arm: x.arms.B, winner: x.result.winner })) }))
    .sort((a, b) => a.decided < b.decided ? -1 : 1);
}

// ---- 主流程 ----
function run(opts) {
  opts = opts || {};
  const today = opts.date || taipei(opts.now), dry = !!opts.dry;
  const db = readJson(F.exp(), { items: [] });
  const table = readJson(F.table(), { rows: [] });
  const rows = table.rows || [];
  const events = [];
  const P = require('./plan_action');
  for (const e of db.items) if (e.status === 'queued' && !e.queued) e.queued = today;
  // 待測試只收模仿來的改動（使用者 2026-12-05：「該起號成長最好、類型跟我相似的來做模仿」「直接進行模仿後對影片有顯著的提升」）：
  // AB_SOURCES 以外的（每天成長迭代提的 daily、細修 refine、每週重算 weekly）還沒開始就拿掉、寫原因；已經在跑的照常比完
  for (const e of db.items) {
    if (e.status !== 'queued' || e.kind === 'observe' || AB_SOURCES.has(e.source)) continue;
    e.status = 'dropped';
    e.result = { decided: today, winner: 'none', by: 'rule', text: '「' + e.title + '」還沒開始就拿掉：2026-12-05 起待測試只放從成長最快的同類模仿來的改動' };
    events.push('🗑 拿掉待測試「' + e.title + '」：不是模仿來的改動（2026-12-05 起 A/B 只測模仿來的、使用者同意的、驗收要改回原本的）');
  }
  // 用現有數據決定的：每晚重算依據和上線後到今天的數字（驗收完也繼續算，就是持續回測）
  for (const e of db.items) if (e.status === 'decided' && e.design === 'data' && e.result) e.result.track = trackData(e, rows, today);
  // ⑤ 上線後驗收：B 上線 14 天（再等 3 天讓追蹤數字穩）看北極星前後 14 天；掉超過兩成 → 排「要不要改回原本」的 A/B 在待測試最前面
  for (const e of db.items) {
    const R = e.result;
    // ended（2026-12-13）：使用者後來用另一個決定取代了這一項（例：E5 精華加量 → E7 停發精華），不再驗收
    if (e.status !== 'decided' || !R || R.winner !== 'B' || !R.verify_on || R.verified || R.verify_on > today || e.ended) continue;
    if (e.verify_metric === 'daily_follows') {
      // 上線前（verify_from 起，最多 14 天）對上線後 14 天，每天帶來的追蹤；掉超過兩成不自動排改回原本（一天發幾支沒辦法同一天 A/B），私訊等使用者決定
      const on = R.shipped || addDays(R.decided, 1);
      const db0 = dailyFollows(rows, e.verify_from && e.verify_from > addDays(on, -14) ? e.verify_from : addDays(on, -14), addDays(on, -1)), da = dailyFollows(rows, on, addDays(on, 13));
      if (db0.days < 3 || da.days < 7 || !db0.per_day) {
        R.verify_tries = (R.verify_tries || 0) + 1;
        if (R.verify_tries < 3) { R.verify_on = addDays(today, 7); continue; }
        R.verified = { date: today, status: 'no_data', text: '資料不夠，沒辦法驗收（上線前 ' + db0.days + ' 天、上線後 ' + da.days + ' 天有追蹤數字）' };
        events.push('🔍 驗收「' + e.title + '」：' + R.verified.text); continue;
      }
      const ratio = Math.round(da.per_day / db0.per_day * 100) / 100, pass = ratio >= TARGET.verify_ratio;
      R.verified = { date: today, status: pass ? 'pass' : 'flag', metric: 'daily_follows', before: db0.per_day, after: da.per_day, ratio, n: [db0.n, da.n], per_video: [db0.per_video, da.per_video] };
      const txt = '上線 14 天，每天帶來的追蹤 ' + db0.per_day + ' → ' + da.per_day + ' 個（×' + ratio + '）；每支平均 ' + db0.per_video + ' → ' + da.per_video + ' 個'
        + (pass ? '，通過' : '，掉超過兩成：要不要改回原本，等你決定（一天發幾支沒辦法同一天 A/B，不自動排）');
      R.verified.text = txt;
      logicLog(today + ' 上線後驗收 ' + e.id + '「' + e.title + '」：' + txt, dry);
      events.push((pass ? '🔍✅ ' : '🔍⚠️ ') + '驗收「' + e.title + '」：' + txt);
      continue;
    }
    const nb = northStar(rows, addDays(R.decided, -13), R.decided), na = northStar(rows, addDays(R.decided, 1), addDays(R.decided, 14));
    if (nb.n < 5 || na.n < 5 || !nb.per1k) {
      R.verify_tries = (R.verify_tries || 0) + 1;
      if (R.verify_tries < 3) { R.verify_on = addDays(today, 7); continue; }
      R.verified = { date: today, status: 'no_data', text: '資料不夠，沒辦法驗收（上線前 ' + nb.n + ' 支、上線後 ' + na.n + ' 支有追蹤數字）' };
      events.push('🔍 驗收「' + e.title + '」：' + R.verified.text); continue;
    }
    const ratio = Math.round(na.per1k / nb.per1k * 100) / 100, pass = ratio >= TARGET.verify_ratio;
    R.verified = { date: today, status: pass ? 'pass' : 'flag', before: nb.per1k, after: na.per1k, ratio, n: [nb.n, na.n] };
    let txt = '上線 14 天，每千位看到的人帶來的追蹤 ' + nb.per1k + ' → ' + na.per1k + '（×' + ratio + '）';
    if (pass) txt += '，通過';
    else {
      const rv = reverseOf(e, db.items, today, '「' + e.title + '」' + txt);
      if (rv) { enqueueFront(db.items, rv); R.verified.reverse = rv.id; txt += '，掉超過兩成：已排「要不要改回原本」的 A/B（' + rv.id + '）在待測試最前面'; }
      else txt += '，掉超過兩成（改回原本的 A/B 之前排過了）';
    }
    R.verified.text = txt;
    logicLog(today + ' 上線後驗收 ' + e.id + '「' + e.title + '」：' + txt, dry);
    events.push((pass ? '🔍✅ ' : '🔍⚠️ ') + '驗收「' + e.title + '」：' + txt);
  }
  const healths = [], seen = new Set(db.alerted || []);
  for (const e of db.items) {
    if (e.status !== 'running') continue;
    // ③ 執行率：排了沒照做、或數字兩天還沒進來，當晚就私訊（同一支只提醒一次）
    const h = e.health = health(e, rows, today);
    healths.push(h);
    for (const x of h.list) {
      const when = md(x.date) + (x.slot === 'b' ? ' 傍晚' : ' 早上') + '那支';
      if (x.state === 'not_followed' && !seen.has(e.id + x.date + x.slot)) { seen.add(e.id + x.date + x.slot); events.push('⚠️ ' + when + '沒照「' + e.title + '」的 ' + x.arm + ' 組做（' + e.arms[x.arm] + '），這一天不算進實驗'); }
      if (x.state === 'missing' && x.date <= addDays(today, -2) && !seen.has(x.date + x.slot)) { seen.add(x.date + x.slot); events.push('⚠️ ' + when + '在 FB 的數字裡找不到（沒發、或抓數字失敗），這一天不算進實驗'); }
    }
    // 照開始前鎖住的規則判（之前開始的沒有存，第一次跑到時補存，標 backfill）
    if (!e.protocol) e.protocol = Object.assign(protocolOf(e), { at: today, backfill: true });
    const PR = e.protocol;
    if (e.kind !== 'observe' && (e.metric !== PR.metric || e.min_n !== PR.min_n || e.max_n !== PR.max_n) && !seen.has('drift' + e.id + e.metric + e.min_n + e.max_n)) {
      seen.add('drift' + e.id + e.metric + e.min_n + e.max_n);
      events.push('⚠️ 「' + e.title + '」開始後規則被改過（現在 ' + e.metric + ' ' + e.min_n + '–' + e.max_n + ' 天），照開始前鎖住的規則判（' + PR.metric + ' ' + PR.min_n + '–' + PR.max_n + ' 天）');
    }
    const metric = PR.metric || e.metric, minN = PR.min_n ?? e.min_n, maxN = PR.max_n ?? e.max_n;
    e.eval = evaluate(e, rows, metric, db.items);
    e.eval.label = label(e.eval);
    e.eval.also = (e.also || []).map(m => { const x = evaluate(e, rows, m, db.items); x.label = label(x); return x; });
    e.eval.at = today;
    let winner = null, why = '', guard = null;
    const ev = e.eval;
    if (e.kind === 'observe') {
      if (today > e.until) { winner = ev.p == null ? 'none' : ev.p >= 0.95 ? 'B' : ev.p <= 0.05 ? 'A' : 'none'; why = '觀察期結束'; }
    } else if (ev.n >= minN && ev.p >= PR.ship_p) {
      // 護欄：北極星是追蹤。B 的觀看或留存比較好、但每千位看到的人帶來的追蹤明顯比較差（B 比 A 好的機率 ≤10%）→ 不上線
      guard = PR.guard ? evaluate(e, rows, PR.guard, db.items) : null;  // 指標本身就是追蹤的不用再護
      const g = guard && guard.p != null && guard.A.n >= 3 && guard.B.n >= 3 ? guard : null;
      if (g && g.p <= PR.guard_p) { winner = 'A'; why = '量了 ' + ev.n + ' 天，B 的' + METRIC[e.metric] + '比較好（' + Math.round(ev.p * 100) + '%），但每千位看到的人帶來的追蹤 A ' + g.A.show + '、B ' + g.B.show + '（B 比 A 好的機率只有 ' + Math.round(g.p * 100) + '%）；追蹤是北極星，不上線'; }
      else { winner = 'B'; why = '量了 ' + ev.n + ' 天，B 比 A 好的機率 ' + Math.round(ev.p * 100) + '%' + (g ? '；追蹤沒有變差（每千位看到的人 A ' + g.A.show + '、B ' + g.B.show + ' 位）' : ''); }
    }
    else if (ev.n >= minN && ev.p != null && ev.p <= PR.keep_p) { winner = 'A'; why = '量了 ' + ev.n + ' 天，B 比 A 好的機率只有 ' + Math.round(ev.p * 100) + '%'; }
    else if (ev.n >= maxN) { winner = 'none'; why = '量到上限 ' + maxN + ' 天還分不出來，照規則留原本'; }
    else if (e.from && between(e.from, today) > maxN * 2 + 7) { winner = 'none'; why = '排了 ' + between(e.from, today) + ' 天只量到 ' + ev.n + ' 天（有幾天沒照排的寫），先停，留原本'; }
    if (!winner) continue;
    const res = e.metric && ev.p != null ? METRIC[e.metric] + ' A ' + (ev.A.show ?? '—') + '、B ' + (ev.B.show ?? '—') + '，B 是 A 的 ' + ev.lift + '（90% 區間 ' + ev.range + '）' : '樣本不夠，算不出來';
    const verdict = winner === 'B' ? 'B「' + e.arms.B + '」勝出' : winner === 'A' ? 'A「' + e.arms.A + '」比較好' : '分不出來';
    const evidence = res + '，' + why;
    const done = e.kind === 'observe' ? [] : applyActions(e, winner, today, evidence, dry);
    const text = '「' + e.title + '」' + verdict + '：' + evidence + (e.kind === 'observe' ? '（前後比、只當參考，沒有自動改）' : done.length ? '。已自動套用：' + done.join('；') : '。留原本的做法');
    e.status = 'decided';
    e.result = { decided: today, winner, by: 'formula', text, n: ev.n, p: ev.p, lift: ev.lift || null, health: e.health || null,
      snapshot: { metric, A: ev.A.show ?? null, B: ev.B.show ?? null, An: ev.A.n, Bn: ev.B.n, range: ev.range || null, rules: rulesText(PR) } };
    if (guard && guard.p != null) e.result.guard = { A: guard.A.show, B: guard.B.show, p: guard.p };
    if (winner === 'B' && e.kind !== 'observe') e.result.verify_on = addDays(today, 17);   // ⑤ 上線 14 天後驗收（追蹤再等 3 天才穩）
    if (e.kind !== 'observe') logicLog(today + ' 自動實驗 ' + e.id + text, dry);
    const outcome = winner === 'B' ? 'worked' : winner === 'A' ? 'worse' : 'no_effect';
    if (e.plan && !dry) { try { planUpdate(e, it => { if (it.status !== 'measuring') it.status = 'measuring'; }); P.act(e.plan, 'close', Date.parse(today + 'T12:00:00Z'), { outcome, result: (e.kind === 'observe' ? '（自動結案、前後比只當參考）' : '（自動實驗）') + evidence }); } catch (err) { /* 成長清單那一項不在了：只記在實驗裡 */ } }
    events.push((winner === 'B' ? '✅ ' : winner === 'A' ? '↩️ ' : '➖ ') + text + (winner === 'B' && e.kind !== 'observe' && e.source !== 'verify' && !e.flip ? '。下一步：B 變成新的 A' : ''));
  }
  // 下一個自動開始：pair 實驗同一種輪法一次一個（1＝每天換、2＝每兩天換，兩個同時跑會互相抵掉）；
  // 自己那一種被占了、另一種空著就用另一種（兩個 pattern 一起跑不會混在一起）。改同一個地方（同一個 verify.field 或 set.key）的不同時跑
  const touch = e => e.set ? 'set:' + e.set.key : e.verify ? 'field:' + e.verify.field : 'id:' + e.id;
  const pairs = db.items.filter(e => e.status === 'running' && e.design === 'pair');
  const busy = new Set(pairs.map(e => e.pattern || 1)), touched = new Set(pairs.map(touch));
  // 待測試的先後：驗收沒過的「要不要改回原本」→ B 贏了接著細修的 → 每週一同類提的 → 每天成長迭代提的（同一種照放進來的順序）
  // user＝使用者在對話裡同意要測的（2026-12-05 E4 起），排在驗收之後、其他之前
  // 2026-12-05 起只剩三種：驗收沒過的「要不要改回原本」→ 使用者同意的 → 每週模仿檢討排的（imitate）
  const PRI = { verify: 0, user: 0.5, imitate: 1 }, pri = e => PRI[e.source] ?? 3;
  const order = db.items.filter(e => e.status === 'queued').map((e, i) => [e, i]).sort((a, b) => pri(a[0]) - pri(b[0]) || a[1] - b[1]).map(x => x[0]);
  for (const e of order) {
    if (e.design !== 'pair' || touched.has(touch(e))) continue;
    const want = e.pattern || 1, p = !busy.has(want) ? want : !busy.has(3 - want) ? 3 - want : 0;
    if (!p) continue;
    e.pattern = p; busy.add(p); touched.add(touch(e));
    e.status = 'running'; e.started = today; e.from = addDays(today, 1);
    e.protocol = Object.assign(protocolOf(e), { at: today });   // 開始前定好的規則，從這裡鎖住
    const check = addDays(e.from, e.max_n + 1);
    if (!dry) planUpdate(e, it => {
      if (it.status === 'proposed' && it.type === 'content' && it.rule) { try { const r = P.playbookTest(it, today, 'auto'); it.rule_prev = r.prev; } catch (err) { /* playbook 沒這條：只改清單 */ } }
      if (it.status === 'proposed') { it.started_by = 'auto'; it.started = today; }
      it.status = 'measuring'; it.check_on = check; it.metric = METRIC[e.metric] + '（同一天兩支 B − A）'; it.baseline = ''; it.target = 'B 比 A 好的機率 ≥95% 就自動改，分不出來留原本';
      it.experiment = '自動實驗 ' + e.id + '：' + md(e.from) + ' 起每天早上、傍晚兩支一支 A「' + e.arms.A + '」一支 B「' + e.arms.B + '」，比「' + METRIC[e.metric] + '」' + '；最快 ' + md(addDays(e.from, e.min_n + 1)) + '、最晚 ' + md(check) + ' 自動決定';
    });
    events.push('🧪 開始比「' + e.title + '」：' + md(e.from) + ' 起每天兩支，一支 A「' + e.arms.A + '」、一支 B「' + e.arms.B + '」，比「' + METRIC[e.metric] + '」。B 勝出就自動改，最晚 ' + md(check) + ' 有結果');
  }
  // ② 待測試用完：同時可以測 2 個，有空位卻沒有待測試的 → 私訊（第一天、第三天各一次）
  const nRun = db.items.filter(e => e.status === 'running' && e.design === 'pair' && e.kind !== 'observe').length, nQ = db.items.filter(e => e.status === 'queued').length;
  if (nRun < 2 && !nQ) {
    db.idle_since = db.idle_since || today;
    const k = between(db.idle_since, today);
    if (k === 0 || k === 2) events.push('⚠️ 待測試的做法' + (k ? '已經空了 ' + k + ' 天' : '用完了') + '：同時可以測 2 個，現在只有 ' + nRun + ' 個在測。每天的成長迭代（週一由週報）會補 1 個');
  } else delete db.idle_since;
  // 今天、明天每一支排哪一組（排了就不改）
  const assign = {};
  for (const d of [today, addDays(today, 1)]) {
    for (const e of db.items) {
      if (e.status !== 'running' || e.design !== 'pair') continue;
      const ab = armsFor(e, d);
      if (!ab) continue;
      e.days = e.days || {};
      if (!e.days[d]) e.days[d] = ab;
      for (const slot of ['a', 'b']) {
        const arm = e.days[d][slot];
        ((assign[d] = assign[d] || { a: [], b: [] })[slot]).push({ id: e.id, kind: e.kind, arm, does: e.arms[arm],
          instruction: e.kind === 'writing' ? (arm === 'B' ? e.instruction : e.instruction_a || '照原本寫') : null, set: e.set ? { [e.set.key]: e.set[arm] } : null });
      }
    }
  }
  // 結果只能由程式寫：有人手改 experiments.json 的結果，當晚私訊（同一筆只提醒一次）
  for (const e of db.items) for (const x of resultProblems(e)) if (!seen.has('bad' + e.id)) { seen.add('bad' + e.id); events.push('⚠️ 實驗結果不是程式寫的：' + x); }
  const live = {
    at: new Date(opts.now || Date.now()).toISOString(), date: today,
    running: db.items.filter(e => e.status === 'running').map(e => ({ id: e.id, title: e.title, kind: e.kind, arms: e.arms, why: e.why || '', metric: e.metric, from: e.from || null, until: e.until || null,
      rules: rulesText(e.protocol), rules_at: e.protocol ? e.protocol.at : null, rules_backfill: !!(e.protocol && e.protocol.backfill),
      min_n: e.min_n || null, max_n: e.max_n || null, eval: e.eval || null, health: e.health || null, source: e.source || 'daily',
      eta: e.kind === 'observe' ? e.until : e.from ? { min: addDays(e.from, (e.min_n || 0) + 1), max: addDays(e.from, (e.max_n || 0) + 1) } : null,
      if_b: e.kind === 'observe' ? '' : ((e.apply || {}).B || []).map(a => a.logic ? '出片邏輯加一條：' + a.logic : a.json ? (a.set && a.set.fixed ? '之後每一支都用 B' : a.json + ' 改掉') : '').filter(Boolean).join('；') })),
    decided: db.items.filter(e => e.status === 'decided').map(e => ({ id: e.id, title: e.title, kind: e.kind, parent: e.parent || null, source: e.source || 'daily', design: e.design || null, verify_metric: e.verify_metric || null, ended: e.ended || null, rules: rulesText(e.protocol), ...e.result,
      kids: db.items.filter(x => x.parent === e.id).map(x => ({ id: x.id, status: x.status, winner: x.result ? x.result.winner : null })) })).sort((a, b) => a.decided < b.decided ? 1 : -1).slice(0, 12),
    queue: order.filter(e => e.status === 'queued').map(e => ({ id: e.id, title: e.title, arms: e.arms, why: e.why || '', source: e.source || 'daily', rule: e.source_rule || null, topic: e.source_topic || null, metric: e.metric, parent: e.parent || null, retest_of: e.retest_of || null })),
    refine: refineList(db.items),
    // 後台〈自動迭代〉點 ① 提案看得到這 7 天提了哪些（含已經開始、拿掉的）
    proposed: db.items.filter(e => e.kind !== 'observe' && e.design === 'pair' && (e.queued || e.started) && (e.queued || e.started) > addDays(today, -7) && (e.queued || e.started) <= today)
      .map(e => ({ id: e.id, title: e.title, source: e.source || 'daily', date: e.queued || e.started, status: e.status, why: e.why || '', result: e.result ? e.result.text || '' : '' })),
    assign, events, idle_since: db.idle_since || null,
    kpi: kpi(db.items, rows, today, healths),
  };
  db.alerted = [...seen].slice(-60);
  for (const e of db.items) { delete e.eval; delete e.health; }
  if (!dry) {
    writeJson(F.exp(), db);
    writeJson(F.live(), live);
    if (events.length) {
      fs.mkdirSync(F.notes(), { recursive: true });
      const f = path.join(F.notes(), 'exp-' + today + '.txt');
      fs.appendFileSync(f, events.join('\n\n') + '\n\n後台左邊選單〈自動迭代〉看即時數字\n');
      live.note = path.relative(root, f).replace(/\\/g, '/');
    }
  }
  return live;
}

// 暫停（使用者 2026-12-18 同意）：短影音 12/16 起凍結回 12/03 的設定（README 待驗證 51），寫稿不照實驗做，
// 繼續分組、自動決定、自動套用 B 會破壞凍結、數據也沒有意義。暫停期間每晚只把 experiments-live.json 標成暫停、清掉分組；要恢復就清成 ''
const EXP_PAUSE = '2026-12-18';
if (require.main === module) {
  const a = process.argv.slice(2), opt = { dry: a.includes('--dry') };
  if (EXP_PAUSE && !a.includes('--force')) {
    const live = readJson(F.live(), {});
    if (!(live.paused && live.paused.since === EXP_PAUSE) || Object.keys(live.assign || {}).length) {
      Object.assign(live, { at: new Date().toISOString(), assign: {}, paused: { since: EXP_PAUSE, why: '短影音凍結回 12/03 的設定，自動實驗暫停（不分組、不自動決定、不改設定）' } });
      if (!opt.dry) writeJson(F.live(), live);
    }
    console.log('自動實驗暫停中（' + EXP_PAUSE + ' 起，tool/experiments.js EXP_PAUSE）');
    process.exit(0);
  }
  const i = a.indexOf('--date'); if (i >= 0) opt.date = a[i + 1];
  const arg = k => { const j = a.indexOf(k); return j >= 0 ? a[j + 1] : undefined; };
  if (arg('--decide')) {   // 你直接決定的：寫結果＋快照，再重算一次 live（後台馬上看得到）
    const db = readJson(F.exp(), { items: [] }), rows = (readJson(F.table(), { rows: [] }).rows) || [];
    const e = decideByUser(db, rows, arg('--decide'), { winner: arg('--winner') || 'B', quote: arg('--quote'), ship: arg('--ship'), date: opt.date });
    if (!opt.dry) writeJson(F.exp(), db);
    console.log(e.id + ' ' + e.result.text + '（' + e.result.winner + '，' + (e.result.verify_on ? e.result.verify_on + ' 驗收' : '不驗收') + '）');
  }
  const live = run(opt);
  for (const r of live.running) console.log(r.id + ' ' + r.title + '：' + (r.eval ? r.eval.label + '（' + r.eval.name + ' A ' + (r.eval.A.show ?? '—') + '／B ' + (r.eval.B.show ?? '—') + '，n=' + r.eval.n + (r.eval.lift ? '，' + r.eval.lift : '') + '）' : '剛開始'));
  for (const ev of live.events) console.log(ev);
  if (live.note) console.log('NOTE ' + live.note);
}
module.exports = { refineList, health, northStar, dailyFollows, trackData, protocolOf, rulesText, decideByUser, resultProblems, kpi, reverseOf, verifies, run, evaluate, label, armsFor, armOf, hookFor, hold3, value, inUnit, taipei, addDays };
