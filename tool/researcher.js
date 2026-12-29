#!/usr/bin/env node
// 後台〈研究員〉（使用者 2026-12-27：「你直接在後台加入一個"研究員"吧」「以怎麼真的有用 真的讓流量變好來簡化」）：一句結論、改過的東西有沒有變好、接下來做什麼；2026-12-29 加三級分類、兩平台對照。
// 只算、只回報：不改寫稿規則、不改發片、不叫 Claude。資料是 data/learning/early.json（tool/learning.js early）和 research/papers.json。
// tool/admin_bundle.js 部署時呼叫 build()，寫進 /admin/data/bot.json 的 researcher。見 docs/learning.md〈研究員〉
//   node tool/researcher.js     印出結果（檢查用）
'use strict';
const fs = require('fs');
const path = require('path');

const FROM = '2026-12-02';   // v6 動畫第一天，之前的版本不比（和 tool/quality.js 一樣）
const HIT = 5000;            // 爆款：觀看 5,000 次以上。2,029 到 6,922 次之間一支都沒有（12/27），往上往下調都不會改變誰是爆款
const BROKE = 1000;          // 破千：爆款太少、要等很久，破千的支數多，早一點看得出發法有沒有變好（使用者 2026-12-29）
const EARLY_H = 6;           // 「爆之前」：發出 6 小時內的第一筆，而且那時候還沒到 HIT
const TRIED = 30;            // 最後不到 30 次＝平台幾乎沒推，是另一個問題；拿來和爆款比，什麼都會看起來有差（2026-12-27 查過：每小時觀看的差別主要是它們拉出來的）
const SETTLED_H = 24;        // 滿一天才算有結果
const MIN_N = 5;             // 兩組都要 5 支以上才比（和寫稿實驗同一個標準，routine/playbook-shorts.md〈調整週期〉）
const ALPHA = 0.05;
// 發法改動的驗收（README 待驗證 54：12/21 起一天 6 支、隔 3–4 小時，比死片比例和每天觀看；比哪幾天是改動當下就定好的）
const CHANGE = { from: '2026-12-21', before: ['2026-12-16', '2026-12-20'] };

const readJson = (root, f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const round = (x, d) => x == null ? null : Math.round(x * 10 ** d) / 10 ** d;
const per = (a, b, k) => a == null || !b ? null : a / b * k;

// 固定種子的亂數、洗牌：同一份資料每次算都一樣
const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = (r, rnd) => { for (let j = r.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)), t = r[j]; r[j] = r[k]; r[k] = t; } return r; };

// 兩組差多少才不像運氣：把「爆款」的標籤隨機重貼 20,000 次，看有幾次差得和真的一樣多（用名次，不怕極端值）。亂數固定，同一份資料每次算都一樣
function permP(a, b) {
  const all = a.concat(b), idx = all.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), rank = [];
  for (let i = 0; i < idx.length;) { let j = i; while (j < idx.length && idx[j][0] === idx[i][0]) j++; for (let k = i; k < j; k++) rank[idx[k][1]] = (i + j - 1) / 2; i = j; }
  const mid = (all.length - 1) / 2, off = r => Math.abs(r.slice(0, a.length).reduce((s, x) => s + x, 0) / a.length - mid), real = off(rank);
  let hit = 0; const N = 20000, r = rank.slice(), rnd = random(20261227);
  for (let n = 0; n < N; n++) if (off(shuffle(r, rnd)) >= real - 1e-9) hit++;
  return (hit + 1) / (N + 1);
}

// 每一項：名字、怎麼從「第一筆」拿數字、單位、幾位小數
const SIGNS = [
  { key: 'pct', name: '看完率', unit: '%', d: 0, of: e => e.pct },
  { key: 'speed', name: '每小時觀看', unit: ' 次', d: 0, of: e => e.h >= 0.5 ? e.v / e.h : null },
  { key: 'likes', name: '每百人按讚', unit: '', d: 1, of: e => per(e.likes, e.reach, 100) },
  { key: 'comments', name: '每百人留言', unit: '', d: 1, of: e => per(e.comments, e.reach, 100) },
  { key: 'shares', name: '每百人分享', unit: '', d: 1, of: e => per(e.shares, e.reach, 100) },
];

// 分級（使用者 2026-12-29：「三級分類和兩平台對照都放進〈研究員〉」）：沒被推出去、破千、爆款，中間剩下的是一般。看到的人加起來不到 1,000 就不算每千人追蹤，差一位就跳很多
const TIERS = [['hit', HIT, Infinity], ['broke', BROKE, HIT], ['normal', TRIED, BROKE], ['dead', 0, TRIED]];
function tiersOf(done) {
  const all = done.reduce((s, p) => s + (p.last.follows || 0), 0);
  return TIERS.map(([key, from, to]) => {
    const ps = done.filter(p => p.last.v >= from && p.last.v < to), sum = k => ps.reduce((s, p) => s + (p.last[k] || 0), 0), reach = sum('reach'), follows = sum('follows');
    return { key, from, n: ps.length, follows, share: Math.round(per(follows, all, 100) || 0), per1k: reach >= 1000 ? round(follows / reach * 1000, 1) : null };
  });
}

// 兩平台對照：同一支影片（標題一樣、發出時間差 36 小時內）在 Facebook 和 YouTube 是不是一起破千。
// 只在同一天的影片之間隨機重配，看運氣會有幾支兩邊都破千；這樣「那幾天平台整體比較好」不會被當成題目的功勞
function crossOf(fb, yt) {
  const norm = p => (p.title || '').replace(/\s/g, ''), byTitle = {};
  yt.forEach(p => { (byTitle[norm(p)] = byTitle[norm(p)] || []).push(p); });
  const pairs = fb.map(f => { const m = (byTitle[norm(f)] || []).filter(y => Math.abs(Date.parse(y.published) - Date.parse(f.published)) < 36 * 3600e3); return m.length === 1 ? { f, a: f.last.v >= BROKE, b: m[0].last.v >= BROKE } : null; }).filter(Boolean);
  if (!pairs.length) return null;
  const count = fn => pairs.filter(fn).length, both = count(p => p.a && p.b), a = count(p => p.a), b = count(p => p.b), days = {};
  pairs.forEach(p => { (days[p.f.date] = days[p.f.date] || []).push(p); });
  const rnd = random(20261229), N = 5000; let sum = 0, ge = 0;
  for (let n = 0; n < N; n++) {
    let k = 0;
    for (const d in days) { const bs = shuffle(days[d].map(p => p.b), rnd); days[d].forEach((p, i) => { if (p.a && bs[i]) k++; }); }
    sum += k; if (k >= both) ge++;
  }
  const p = (ge + 1) / (N + 1), enough = Math.min(a, b) >= MIN_N;
  return { n: pairs.length, both, fbOnly: a - both, ytOnly: b - both, none: pairs.length - a - b + both, luck: round(sum / N, 1), p: enough ? round(p, 3) : null, verdict: !enough ? 'wait' : p < ALPHA ? 'yes' : 'no',
    titles: pairs.filter(p => p.a && p.b).sort((x, y) => y.f.date.localeCompare(x.f.date)).slice(0, 5).map(p => ({ date: p.f.date, title: p.f.title })) };
}

function build(root) {
  root = root || path.join(__dirname, '..');
  const db = readJson(root, 'data/learning/early.json');
  const settled = pf => Object.values((db && db.posts) || {}).filter(p => p.platform === pf && p.date >= FROM && /[㐀-鿿]/.test(p.title || '') && p.last && p.last.h >= SETTLED_H);
  const done = settled('facebook');
  if (!done.length) return null;
  const isHit = p => p.last.v >= HIT, hits = done.filter(isHit);

  // 爆之前看得出來嗎：只比短片（30 秒以內），完整版長、看完率本來就低，混在一起會誤判
  const first = p => { const e = (p.early || []).find(x => x.v > 0); return e && e.h <= EARLY_H && e.v < HIT ? e : null; };
  const clips = done.filter(p => p.len && p.len < 30);
  const signs = SIGNS.map(s => {
    const val = ps => ps.map(first).filter(Boolean).map(s.of).filter(x => x != null && isFinite(x));
    const a = val(clips.filter(isHit)), b = val(clips.filter(p => !isHit(p) && p.last.v >= TRIED));
    const ok = a.length >= MIN_N && b.length >= MIN_N, p = ok ? permP(a, b) : null;
    // 一次看 5 項，標準跟著變嚴（除以項數），不然總會有一項碰巧過關
    return { key: s.key, name: s.name, unit: s.unit, hit: { n: a.length, med: round(median(a), s.d) }, rest: { n: b.length, med: round(median(b), s.d) },
      p: round(p, 3), verdict: !ok ? 'wait' : p < ALPHA / SIGNS.length ? 'yes' : p < ALPHA ? 'maybe' : 'no' };
  });

  // 12/21 改發法前後：以天為單位（同一天的影片會互相影響，不能當成各自獨立）；還沒過完、還沒滿一天的那天不算
  const dayOf = p => new Date(Date.parse(p.published) + 8 * 3600e3).toISOString().slice(0, 10), byDay = {};
  done.forEach(p => { const d = dayOf(p); (byDay[d] = byDay[d] || []).push(p); });
  const full = d => Date.parse(d + 'T00:00:00+08:00') + 48 * 3600e3 <= Date.parse(db.updated);
  const dead = ps => ps.filter(p => p.last.v < TRIED).length / ps.length * 100;
  const span = (a, b) => { const ds = Object.keys(byDay).filter(d => d >= a && d <= b && full(d)).sort(), ps = ds.flatMap(d => byDay[d]); if (!ds.length) return null;
    return { from: ds[0], to: ds[ds.length - 1], days: ds.length, n: ps.length, perDay: round(ps.length / ds.length, 1), dead: Math.round(dead(ps)), broke: Math.round(ps.filter(p => p.last.v >= BROKE).length / ps.length * 100), med: Math.round(median(ps.map(p => p.last.v))),
      daily: Math.round(ps.filter(p => !isHit(p)).reduce((s, p) => s + p.last.v, 0) / ds.length), rates: ds.map(d => dead(byDay[d])) }; };
  const b = span(...CHANGE.before), a = span(CHANGE.from, '9999');
  let change = null;
  if (a && b) {
    const p = permP(a.rates, b.rates), better = a.dead < b.dead && a.daily > b.daily;
    change = { before: b, after: a, p: round(p, 3), verdict: better ? (p < ALPHA ? 'yes' : 'maybe') : 'no' };
    delete a.rates; delete b.rates;
  }
  // 爆款占多少：流量和追蹤是不是都靠它們
  const sum = (ps, k) => ps.reduce((s, p) => s + (p.last[k] || 0), 0), pushed = done.filter(p => p.last.v >= TRIED).length;
  const papers = readJson(root, 'research/papers.json');
  return {
    updated: db.updated, total: done.length, hits: hits.length, hitAt: HIT, minN: MIN_N, earlyH: EARLY_H, tried: TRIED, from: FROM,
    hitShare: { views: Math.round(per(sum(hits, 'v'), sum(done, 'v'), 100) || 0), follows: Math.round(per(sum(hits, 'follows'), sum(done, 'follows'), 100) || 0), oneIn: hits.length ? Math.round(pushed / hits.length) : null },
    brokeAt: BROKE, tiers: tiersOf(done), cross: crossOf(done, settled('youtube')),
    change, signs,
    papers: papers ? { read: papers.read, items: papers.items } : null,
  };
}

if (require.main === module) console.log(JSON.stringify(build(), null, 1));
module.exports = { build, permP, median, HIT, MIN_N };
