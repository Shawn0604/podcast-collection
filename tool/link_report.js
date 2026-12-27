// usage: node tool/link_report.js [起始日，預設 2026-12-27]
// 傍晚獨立短片「世界 × 台灣」（場次有 link）和其他短片的 Facebook 成績對照（使用者 2026-12-27：「1/10 比成績」；README 待驗證 59）。
// 只比同一段期間、同一批做的短片；發出不到 20 小時的不算。另外列出用公司大動作雷達（radar）的（待驗證 58）
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), FROM = '2026-12-27', MIN_H = 20, HIT = 5000, DEAD = 30;
const key = t => String(t || '').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 12);
const med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

// scripts：[{ date, scenes }]（b/short.json）、posts：early.json 的 posts 值。用旁白開頭對影片標題（標題就是前兩句），日期差 2 天內（隔天凌晨才發的）
function rows(scripts, posts) {
  const out = [];
  for (const j of scripts) for (const s of (j.scenes || []).slice(0, -1)) {
    const k = key((s.lines || []).join(''));
    const p = posts.find(p => p.platform === 'facebook' && p.last && p.last.h >= MIN_H && key(p.title) === k && Math.abs(Date.parse(p.date) - Date.parse(j.date)) <= 2 * 864e5);
    if (p) out.push({ date: j.date, title: p.title, link: !!s.link, radar: !!s.radar, v: p.last.v, follows: p.last.follows || 0, reach: p.last.reach || 0, pct: p.last.pct });
  }
  return out;
}
function stat(a) {
  const sum = k => a.reduce((n, x) => n + x[k], 0), reach = sum('reach');
  return { n: a.length, median: med(a.map(x => x.v)), hits: a.filter(x => x.v >= HIT).length, dead: a.filter(x => x.v < DEAD).length, follows: sum('follows'),
    per_video: a.length ? Math.round(100 * sum('follows') / a.length) / 100 : null, per_1000: reach ? Math.round(1e4 * sum('follows') / reach) / 10 : null, pct: med(a.filter(x => x.pct != null && x.reach >= 100).map(x => x.pct)) };
}
function report(base, from) {
  const dir = path.join(base, 'issues'), scripts = fs.readdirSync(dir).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= from && fs.existsSync(path.join(dir, d, 'b', 'short.json')))
    .map(d => Object.assign({}, JSON.parse(fs.readFileSync(path.join(dir, d, 'b', 'short.json'), 'utf8')), { date: d })).filter(j => j.solo);
  return rows(scripts, Object.values(JSON.parse(fs.readFileSync(path.join(base, 'data', 'learning', 'early.json'), 'utf8')).posts));
}
function main(from) {
  const R = report(root, from);
  console.log(from + ' 起，對到 ' + R.length + ' 支發出滿 ' + MIN_H + ' 小時的 FB 短片');
  for (const [name, a] of [['世界 × 台灣', R.filter(x => x.link)], ['其他', R.filter(x => !x.link)], ['其中用雷達的', R.filter(x => x.radar)]]) {
    const s = stat(a);
    console.log(name + '：' + (s.n ? s.n + ' 支｜中位 ' + s.median + ' 次｜破 5,000 ' + s.hits + ' 支｜不到 30 次 ' + s.dead + ' 支｜追蹤 ' + s.follows + ' 位（每支 ' + s.per_video + '、每千人 ' + s.per_1000 + '）｜看完 ' + s.pct + '%' : '還沒有'));
  }
  if (R.length) console.log('兩組的差距要看支數：爆款本來就少，各組不到 30 支時一支爆款就會翻盤，先看看完率和每千人追蹤');
}
if (require.main === module) main(process.argv[2] || FROM);
module.exports = { rows, stat, report };
