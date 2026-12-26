#!/usr/bin/env node
// 後台〈研究員〉（使用者 2026-12-27：「你直接在後台加入一個"研究員"吧」）：為什麼有些影片會被大量推送，用自己的數據驗證論文的說法。
// 只算、只回報：不改寫稿規則、不改發片、不叫 Claude。資料是 data/learning/early.json（tool/learning.js early）和 research/papers.json。
// tool/admin_bundle.js 部署時呼叫 build()，寫進 /admin/data/bot.json 的 researcher。見 docs/learning.md〈研究員〉
//   node tool/researcher.js     印出結果（檢查用）
'use strict';
const fs = require('fs');
const path = require('path');

const FROM = '2026-12-02';   // v6 動畫第一天，之前的版本不比（和 tool/quality.js 一樣）
const HIT = 5000;            // 爆款：觀看 5,000 次以上。這個數字落在我們影片觀看分布的空白裡（見 gap），往上往下調都不會改變誰是爆款
const EARLY_H = 6;           // 「爆之前」：發出 6 小時內的第一筆，而且那時候還沒到 HIT
const TRIED = 30;            // 最後不到 30 次＝平台幾乎沒推，是另一個問題；拿來和爆款比，什麼都會看起來有差（2026-12-27 查過：每小時觀看的差別主要是它們拉出來的）
const SETTLED_H = 24;        // 滿一天才算有結果
const MIN_N = 5;             // 兩組都要 5 支以上才比（和寫稿實驗同一個標準，routine/playbook-shorts.md〈調整週期〉）
const ALPHA = 0.05;
const BUCKETS = [[0, 30], [30, 200], [200, 500], [500, 1000], [1000, 2500], [2500, 5000], [5000, 10000], [10000, Infinity]];

const readJson = (root, f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const round = (x, d) => x == null ? null : Math.round(x * 10 ** d) / 10 ** d;
const per = (a, b, k) => a == null || !b ? null : a / b * k;

// 兩組差多少才不像運氣：把「爆款」的標籤隨機重貼 20,000 次，看有幾次差得和真的一樣多（用名次，不怕極端值）。亂數固定，同一份資料每次算都一樣
function permP(a, b) {
  const all = a.concat(b), idx = all.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), rank = [];
  for (let i = 0; i < idx.length;) { let j = i; while (j < idx.length && idx[j][0] === idx[i][0]) j++; for (let k = i; k < j; k++) rank[idx[k][1]] = (i + j - 1) / 2; i = j; }
  const mid = (all.length - 1) / 2, off = r => Math.abs(r.slice(0, a.length).reduce((s, x) => s + x, 0) / a.length - mid), real = off(rank);
  let seed = 20261227, hit = 0; const N = 20000, r = rank.slice();
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let n = 0; n < N; n++) { for (let j = r.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)), t = r[j]; r[j] = r[k]; r[k] = t; } if (off(r) >= real - 1e-9) hit++; }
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

function build(root) {
  root = root || path.join(__dirname, '..');
  const db = readJson(root, 'data/learning/early.json');
  const all = Object.values((db && db.posts) || {}).filter(p => p.platform === 'facebook' && p.date >= FROM && /[㐀-鿿]/.test(p.title || '') && p.last);
  const done = all.filter(p => p.last.h >= SETTLED_H);
  if (!done.length) return null;
  const isHit = p => p.last.v >= HIT, hits = done.filter(isHit).sort((a, b) => b.last.v - a.last.v), rest = done.filter(p => !isHit(p));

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

  // 是不是靠分享傳開：有記到分享的影片，每千個看到的人有幾次分享
  const eng = ps => { const q = ps.filter(p => p.last.shares != null && p.last.reach >= 100), sum = k => q.reduce((s, p) => s + (p.last[k] || 0), 0), reach = sum('reach');
    return { n: q.length, reach, shares: sum('shares'), likes: sum('likes'), follows: sum('follows'), sharesPer1k: round(per(sum('shares'), reach, 1000), 1), likesPer1k: round(per(sum('likes'), reach, 1000), 1), followsPer1k: round(per(sum('follows'), reach, 1000), 1) }; };

  const views = done.map(p => p.last.v), papers = readJson(root, 'research/papers.json');
  return {
    updated: db.updated, total: done.length, hits: hits.length, hitAt: HIT, minN: MIN_N, earlyH: EARLY_H, tried: TRIED, dead: views.filter(v => v < TRIED).length, from: FROM,
    gap: { below: rest.length ? Math.max(...rest.map(p => p.last.v)) : null, above: hits.length ? Math.min(...hits.map(p => p.last.v)) : null },
    dist: BUCKETS.map(([a, b]) => ({ from: a, to: b === Infinity ? null : b, n: views.filter(v => v >= a && v < b).length })),
    signs, share: { hit: eng(hits), rest: eng(rest) },
    starts: hits.map(p => { const e = first(p); return { title: p.title, url: p.url, date: p.date, len: p.len || null, first: e ? { h: e.h, v: e.v, pct: e.pct == null ? null : e.pct } : null, last: { v: p.last.v, pct: p.last.pct == null ? null : p.last.pct } }; }),
    papers: papers ? { read: papers.read, items: papers.items } : null,
  };
}

if (require.main === module) console.log(JSON.stringify(build(), null, 1));
module.exports = { build, permP, median, HIT, MIN_N };
