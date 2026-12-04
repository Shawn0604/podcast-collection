#!/usr/bin/env node
// 自動實驗（使用者 2026-12-05：「沒有感受到你有自動在研究，或研究完會自動去改進；參考市面上成熟的產品怎麼讓 AI 自動迭代」）。
// 參考：YouTube 標題、縮圖 A/B（Test & Compare：同時給兩三個版本，用觀看時間自動選贏家，沒有明顯贏家就用原本的）、
// Netflix／Duolingo（系統自己分配、自己挑贏家）、Google Ads（自動套用＋異動紀錄可以撤回）、DeepMind OPRO（把試過的做法和成績餵回去想下一個）。
// 每天晚上 reach.yml 學習紀錄之後跑（data/learning/table.json 剛更新）：
//   1. research/experiments.json 每個 running 的實驗：FB 中文影片分 A、B 兩組，算差多少、B 比 A 好的機率（bootstrap）
//   2. 夠了就自動決定：B 勝出 → 照 apply.B 改設定檔或 routine/short-logic.md，記〈修改紀錄〉、成長清單結案；
//      A 勝出或量到上限還分不出來 → 留原本（apply.A）
//   3. queued 的下一個自動開始（同一種輪法一次一個）；寫出今天、明天每一支排到哪一組（days、assign），寫稿 routine 照做
//   4. 有開始、有決定就寫 notes/research/exp-日期.txt（reach.yml 直接私訊）；結果 data/research/experiments-live.json（後台〈研究〉）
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
const METRIC = { views24: '24 小時觀看', hold3: '3 秒還在看', follow_rate: '每千位看到的人帶來的追蹤' };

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
  const f = vals.reduce((s, v) => s + v.f, 0), r = vals.reduce((s, v) => s + v.r, 0);
  return r ? Math.round(f / r * 10000) / 10 : null;
}
function liftText(metric, d) {
  if (d == null) return '';
  if (metric === 'hold3') return (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + ' 個百分點';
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
function hookFor(date, slot) {
  const db = readJson(F.exp(), { items: [] });
  for (const e of db.items || []) {
    const arm = e.set && e.set.key === 'hook' && ((e.days || {})[date] || {})[slot || 'a'];
    if (arm) return e.set[arm];
  }
  const h = readJson(F.hooks(), null);
  if (!h) return 'cover';
  if (h.fixed && date >= (h.fixed_from || '0000')) return h.fixed;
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

// ---- 主流程 ----
function run(opts) {
  opts = opts || {};
  const today = opts.date || taipei(opts.now), dry = !!opts.dry;
  const db = readJson(F.exp(), { items: [] });
  const table = readJson(F.table(), { rows: [] });
  const rows = table.rows || [];
  const events = [];
  const P = require('./plan_action');
  for (const e of db.items) {
    if (e.status !== 'running') continue;
    e.eval = evaluate(e, rows, e.metric, db.items);
    e.eval.label = label(e.eval);
    e.eval.also = (e.also || []).map(m => { const x = evaluate(e, rows, m, db.items); x.label = label(x); return x; });
    e.eval.at = today;
    let winner = null, why = '';
    const ev = e.eval;
    if (e.kind === 'observe') {
      if (today > e.until) { winner = ev.p == null ? 'none' : ev.p >= 0.95 ? 'B' : ev.p <= 0.05 ? 'A' : 'none'; why = '觀察期結束'; }
    } else if (ev.n >= e.min_n && ev.p >= 0.95) { winner = 'B'; why = '量了 ' + ev.n + ' 天，B 比 A 好的機率 ' + Math.round(ev.p * 100) + '%'; }
    else if (ev.n >= e.min_n && ev.p != null && ev.p <= 0.05) { winner = 'A'; why = '量了 ' + ev.n + ' 天，B 比 A 好的機率只有 ' + Math.round(ev.p * 100) + '%'; }
    else if (ev.n >= e.max_n) { winner = 'none'; why = '量到上限 ' + e.max_n + ' 天還分不出來，照規則留原本'; }
    else if (e.from && between(e.from, today) > e.max_n * 2 + 7) { winner = 'none'; why = '排了 ' + between(e.from, today) + ' 天只量到 ' + ev.n + ' 天（有幾天沒照排的寫），先停，留原本'; }
    if (!winner) continue;
    const res = e.metric && ev.p != null ? METRIC[e.metric] + ' A ' + (ev.A.show ?? '—') + '、B ' + (ev.B.show ?? '—') + '，B 是 A 的 ' + ev.lift + '（90% 區間 ' + ev.range + '）' : '樣本不夠，算不出來';
    const verdict = winner === 'B' ? 'B「' + e.arms.B + '」勝出' : winner === 'A' ? 'A「' + e.arms.A + '」比較好' : '分不出來';
    const evidence = res + '，' + why;
    const done = e.kind === 'observe' ? [] : applyActions(e, winner, today, evidence, dry);
    const text = '「' + e.title + '」' + verdict + '：' + evidence + (e.kind === 'observe' ? '（前後比、只當參考，沒有自動改）' : done.length ? '。已自動套用：' + done.join('；') : '。留原本的做法');
    e.status = 'decided';
    e.result = { decided: today, winner, text, n: ev.n, p: ev.p, lift: ev.lift || null };
    if (e.kind !== 'observe') logicLog(today + ' 自動實驗 ' + e.id + text, dry);
    const outcome = winner === 'B' ? 'worked' : winner === 'A' ? 'worse' : 'no_effect';
    if (e.plan && !dry) { try { planUpdate(e, it => { if (it.status !== 'measuring') it.status = 'measuring'; }); P.act(e.plan, 'close', Date.parse(today + 'T12:00:00Z'), { outcome, result: (e.kind === 'observe' ? '（自動結案、前後比只當參考）' : '（自動實驗）') + evidence }); } catch (err) { /* 成長清單那一項不在了：只記在實驗裡 */ } }
    events.push((winner === 'B' ? '✅ ' : winner === 'A' ? '↩️ ' : '➖ ') + text);
  }
  // 下一個自動開始：pair 實驗同一種輪法一次一個（1＝每天換、2＝每兩天換，兩個同時跑會互相抵掉）；
  // 自己那一種被占了、另一種空著就用另一種（兩個 pattern 一起跑不會混在一起）。改同一個地方（同一個 verify.field 或 set.key）的不同時跑
  const touch = e => e.set ? 'set:' + e.set.key : e.verify ? 'field:' + e.verify.field : 'id:' + e.id;
  const pairs = db.items.filter(e => e.status === 'running' && e.design === 'pair');
  const busy = new Set(pairs.map(e => e.pattern || 1)), touched = new Set(pairs.map(touch));
  for (const e of db.items) {
    if (e.status !== 'queued' || e.design !== 'pair' || touched.has(touch(e))) continue;
    const want = e.pattern || 1, p = !busy.has(want) ? want : !busy.has(3 - want) ? 3 - want : 0;
    if (!p) continue;
    e.pattern = p; busy.add(p); touched.add(touch(e));
    e.status = 'running'; e.started = today; e.from = addDays(today, 1);
    const check = addDays(e.from, e.max_n + 1);
    if (!dry) planUpdate(e, it => {
      if (it.status === 'proposed' && it.type === 'content' && it.rule) { try { const r = P.playbookTest(it, today, 'auto'); it.rule_prev = r.prev; } catch (err) { /* playbook 沒這條：只改清單 */ } }
      if (it.status === 'proposed') { it.started_by = 'auto'; it.started = today; }
      it.status = 'measuring'; it.check_on = check; it.metric = METRIC[e.metric] + '（同一天兩支 B − A）'; it.baseline = ''; it.target = 'B 比 A 好的機率 ≥95% 就自動改，分不出來留原本';
      it.experiment = '自動實驗 ' + e.id + '：' + md(e.from) + ' 起每天早上、傍晚兩支一支 A「' + e.arms.A + '」一支 B「' + e.arms.B + '」，比「' + METRIC[e.metric] + '」' + '；最快 ' + md(addDays(e.from, e.min_n + 1)) + '、最晚 ' + md(check) + ' 自動決定';
    });
    events.push('🧪 開始比「' + e.title + '」：' + md(e.from) + ' 起每天兩支，一支 A「' + e.arms.A + '」、一支 B「' + e.arms.B + '」，比「' + METRIC[e.metric] + '」。B 勝出就自動改，最晚 ' + md(check) + ' 有結果');
  }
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
  const live = {
    at: new Date(opts.now || Date.now()).toISOString(), date: today,
    running: db.items.filter(e => e.status === 'running').map(e => ({ id: e.id, title: e.title, kind: e.kind, arms: e.arms, why: e.why || '', metric: e.metric, from: e.from || null, until: e.until || null,
      min_n: e.min_n || null, max_n: e.max_n || null, eval: e.eval || null,
      eta: e.kind === 'observe' ? e.until : e.from ? { min: addDays(e.from, (e.min_n || 0) + 1), max: addDays(e.from, (e.max_n || 0) + 1) } : null,
      if_b: e.kind === 'observe' ? '' : ((e.apply || {}).B || []).map(a => a.logic ? '出片邏輯加一條：' + a.logic : a.json ? (a.set && a.set.fixed ? '之後每一支都用 B' : a.json + ' 改掉') : '').filter(Boolean).join('；') })),
    decided: db.items.filter(e => e.status === 'decided').map(e => ({ id: e.id, title: e.title, kind: e.kind, ...e.result })).sort((a, b) => a.decided < b.decided ? 1 : -1).slice(0, 12),
    queue: db.items.filter(e => e.status === 'queued').map(e => ({ id: e.id, title: e.title, arms: e.arms, why: e.why || '', source: e.source || 'daily', rule: e.source_rule || null, topic: e.source_topic || null, metric: e.metric })),
    assign, events,
  };
  for (const e of db.items) delete e.eval;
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

if (require.main === module) {
  const a = process.argv.slice(2), opt = { dry: a.includes('--dry') };
  const i = a.indexOf('--date'); if (i >= 0) opt.date = a[i + 1];
  const live = run(opt);
  for (const r of live.running) console.log(r.id + ' ' + r.title + '：' + (r.eval ? r.eval.label + '（' + r.eval.name + ' A ' + (r.eval.A.show ?? '—') + '／B ' + (r.eval.B.show ?? '—') + '，n=' + r.eval.n + (r.eval.lift ? '，' + r.eval.lift : '') + '）' : '剛開始'));
  for (const ev of live.events) console.log(ev);
  if (live.note) console.log('NOTE ' + live.note);
}
module.exports = { verifies, run, evaluate, label, armsFor, armOf, hookFor, hold3, value, inUnit, taipei, addDays };
