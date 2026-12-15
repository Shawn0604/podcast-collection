#!/usr/bin/env node
// 爆款續集（2026-12-07，使用者：「4 做」＝任何一支超過 5,000 觸及，24 小時內做同主題延伸）：
// 追蹤幾乎全靠爆款（11/22–12/06 影片帶來的 157 位追蹤，3 支佔 123 位），看過爆款的人最可能因為「還有下一集」按追蹤。
//   起來＝FB 中文短影音（主影片或精華）觸及 5,000 以上（沒有觸及就看觀看），發文日在最近 2 天內（台北：今天、昨天、前天）
//   同一支稿子的主影片和精華算同一個題目，取觸及最高的那支；最近 7 天已經有一支續集指到它（self_review.sequel.of）就不再做
//   誰做（使用者 2026-12-07「放早上那支」）：週一到週五由早上那支做（routine 6.6；早上沒做，傍晚那支也可以做，2026-12-16 起），週六、週日由傍晚那支做（6.6b）
//   資料是 data/learning/table.json（reach.yml 每天台北 23:30 那次寫，實際約早上 6–7 點進 repo）
// 用法：
//   node tool/sequel.js routine [--date YYYY-MM-DD]   選題前跑（平日早上那支、週末傍晚那支），印出要不要做續集、做哪一支
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const HIT = 5000, DAYS = 2, DONE_DAYS = 7;
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };
const nf = n => Number(n || 0).toLocaleString('en-US');
const norm = s => String(s || '').replace(/[^0-9A-Za-z一-鿿]/g, '');
const dayAdd = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const taipeiToday = now => new Date((now || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);
const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const shortPath = (d, slot) => 'issues/' + d + (slot === 'b' ? '/b' : '') + '/short.json';
const KEY_RE = /^(\d{4}-\d{2}-\d{2})\|(a|b)$/;

// 這一列影片是哪一支稿子的（和 tool/admin_bundle.js〈選題〉同一套對法）：主影片比標題或 short 欄，精華比旁白裡有沒有這句；精華最晚隔兩天才發
function sourceOf(r, read) {
  for (let k = 0; k <= 2; k++) {
    const d = dayAdd(r.date, -k);
    for (const slot of ['a', 'b']) {
      const j = read(shortPath(d, slot));
      if (!j || j.lang === 'en' || !Array.isArray(j.scenes)) continue;
      const text = norm(j.title + j.scenes.map(s => (s.lines || []).join('')).join(''));
      const hit = r.clip ? norm(r.title).length >= 6 && text.includes(norm(r.title))
        : r.short === (slot === 'b' ? d + '/b' : d) || norm(r.title) === norm(j.title);
      if (hit) return { key: d + '|' + slot, date: d, slot, title: j.title || '', path: shortPath(d, slot) };
    }
  }
  return null;
}

// 最近 7 天的稿子裡，已經做過續集的（self_review.sequel.of）
function doneKeys(today, read) {
  const out = new Set();
  for (let k = 0; k <= DONE_DAYS; k++) for (const slot of ['a', 'b']) {
    const j = read(shortPath(dayAdd(today, -k), slot)), of = j && j.self_review && j.self_review.sequel && j.self_review.sequel.of;
    if (of) out.add(String(of));
  }
  return out;
}

// 最近 2 天起來、還沒做續集的題目，觸及高的在前
function pending(today, opts) {
  const o = opts || {}, read = o.read || readJson;
  const rows = o.rows || ((read('data/learning/table.json') || {}).rows) || [];
  const done = doneKeys(today, read), best = new Map();
  for (const r of rows) {
    if (r.platform !== 'facebook' || r.lang !== 'zh' || r.type !== 'video') continue;
    if (!(r.date >= dayAdd(today, -DAYS) && r.date <= today)) continue;
    const reach = r.fb && r.fb.reach != null ? r.fb.reach : r.views_now || 0;
    if (reach < HIT) continue;
    const src = sourceOf(r, read);
    if (!src || done.has(src.key)) continue;
    const prev = best.get(src.key);
    if (!prev || reach > prev.reach) best.set(src.key, Object.assign({}, src, { reach, views: r.views_now || 0, follows: (r.fb && r.fb.follows) || 0, clip: r.clip || 0, posted: r.date, hit: r.title || '' }));
  }
  return [...best.values()].sort((a, b) => b.reach - a.reach);
}

// self_review.sequel 指到的是不是一支真的稿子（check_short 用：只有指對了才放行 7 天不撞題）
function validOf(of, folderDate, read) {
  const m = String(of || '').match(KEY_RE);
  if (!m || m[1] > folderDate || m[1] < dayAdd(folderDate, -(DAYS + 2))) return false;
  const j = (read || readJson)(shortPath(m[1], m[2]));
  return !!(j && Array.isArray(j.scenes));
}

function advice(list) {
  if (!list.length) return '續集：沒有。最近 ' + DAYS + ' 天沒有一支 FB 觸及破 ' + nf(HIT) + '（或已經做過續集），照平常選題';
  const h = list[0];
  return ['續集：要做。' + md(h.posted) + (h.clip ? ' 精華' : ' 影片') + '「' + cut(h.hit, 26) + '」FB 觸及 ' + nf(h.reach) + '、新追蹤 ' + h.follows + ' 位',
    '原稿：' + h.path + '（' + md(h.date) + (h.slot === 'b' ? ' 傍晚' : ' 早上') + '「' + cut(h.title, 30) + '」）',
    '這支（傍晚）做它的續集，取代 6.6b 的選題；做法照 6.6b〈續集〉',
    'self_review 加 "sequel": {"of":"' + h.key + '","hit":"' + cut(h.hit, 40).replace(/"/g, '') + '","reach":' + h.reach + ',"new":"一句話：這支多了什麼上一支沒有的"}',
    list.length > 1 ? '其他也起來的（今天只做第一個，明天還在 ' + DAYS + ' 天內就輪到它）：' + list.slice(1).map(x => md(x.posted) + '「' + cut(x.hit, 18) + '」' + nf(x.reach)).join('、') : ''].filter(Boolean).join('\n');
}

function main() {
  const [mode] = process.argv.slice(2), di = process.argv.indexOf('--date');
  const today = di > 0 ? process.argv[di + 1] : taipeiToday();
  if (mode === 'routine') { console.log(advice(pending(today))); return; }
  console.error('用法：node tool/sequel.js routine [--date YYYY-MM-DD]');
  process.exit(2);
}

if (require.main === module) main();
module.exports = { pending, advice, validOf, sourceOf, HIT, DAYS };
