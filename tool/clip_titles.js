#!/usr/bin/env node
// 每支短片的標題，照稿子整理（2026-12-30）：後台的時間表還沒發、還沒抓到觀看的那幾支，以前只寫「傍晚那批」，看不出是哪一支
// tool/admin_bundle.js（bot.json 的 topics.titles）和 tool/calendar.js（calendar.json 的 titles）部署時各放一份；畫面用 site/admin/timeline.js 的 useTitles
// 回傳 { 日期: { a: 早上那支, 5: 當天台北 20 點那支, …, 10: 隔天 0 點那支 } }。直接跑會印出來：node tool/clip_titles.js
'use strict';
const fs = require('fs'), path = require('path');
const { soloOrder } = require('./topic_gate'), { badBeats } = require('./check_short');

// 和 tool/explainer/clips.py 的 title_of 一樣：前兩句接起來，40 字內
const titleOf = s => (s.lines || []).slice(0, 2).map(l => String(l).replace(/[，。？！]+$/, '')).join('，').slice(0, 40);

function build(root, now) {
  root = root || path.join(__dirname, '..');
  const from = new Date((now || Date.now()) + 8 * 3600e3 - 15 * 864e5).toISOString().slice(0, 10), dir = path.join(root, 'issues'), out = {};
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  for (const d of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from) continue;
    const a = read(d + '/short.json'), b = read(d + '/b/short.json'), t = {};
    if (a && a.title) t.a = String(a.title);
    // 選題不合格沒出片的那幾支不佔位子，和 clips.py 的 SOLO_DROP 一樣；12/27 以前不是這個順序，不列
    if (b && b.solo && d >= '2026-12-27') soloOrder(b, badBeats(b, root).map(x => x.i)).forEach((i, k) => { if (k < 6) t[5 + k] = titleOf(b.scenes[i]); });
    if (Object.keys(t).length) out[d] = t;
  }
  return out;
}
module.exports = { build, titleOf };
if (require.main === module) console.log(JSON.stringify(build(), null, 1));
