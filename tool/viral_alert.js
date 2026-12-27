#!/usr/bin/env node
// 爆量提醒（成長清單 G-2026-12-25-1，2026-12-26 自動上線）：FB 中文短影音被 5,000 人以上看到時私訊使用者，
// 趁按讚的人還在就去邀請追蹤（G-2026-12-04-1 的步驟）。12/22、12/23 兩支精華 65,457 人看到、帶來 277 位追蹤，那時沒有人提醒。
// 用法：
//   node tool/viral_alert.js reach /tmp/reach-rows.json
//     reach.yml 每次跑完（台北 12:07、18:07、23:30）：最近 3 天發的 FB 中文影片 fb.reach 第一次 ≥ 5,000 →
//     寫 notes/research/viral-<日期>.txt（只在這次的機器上，不推回 repo）、印「NOTE 路徑」給 health_notify 私訊；
//     提醒過的記在 data/viral_alert.json，同一支只提醒一次
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const MIN_REACH = 5000, DAYS = 3;
const SEEN = 'data/viral_alert.json';
const zh = s => /[\u4e00-\u9fff]/.test(String(s || ''));
const nf = n => Number(n || 0).toLocaleString('en-US');
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const dayAdd = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const taipeiToday = now => new Date((now || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);

// REACH_OUT 是 { fetched_at, rows }；也收直接一個陣列
const rowsOf = j => Array.isArray(j) ? j : (j && j.rows) || [];

// 這次要提醒的：最近 DAYS 天（含今天）發的 FB 中文影片、看到的人 ≥ MIN_REACH、還沒提醒過
function pick(rows, seen, today) {
  const from = dayAdd(today, -(DAYS - 1));
  return rowsOf(rows).filter(r => r.platform === 'facebook' && r.kind === 'post' && r.type === 'video' && zh(r.title)
    && r.date >= from && r.date <= today && Number((r.extra || {}).reach) >= MIN_REACH && !(seen || {})[r.item])
    .sort((a, b) => b.extra.reach - a.extra.reach);
}

function message(xs) {
  return [
    xs.length === 1 ? 'FB 有一支影片爆量了，可以去邀請按讚的人追蹤' : 'FB 有 ' + xs.length + ' 支影片爆量了，可以去邀請按讚的人追蹤',
    ...xs.map(r => '・「' + cut(r.title, 24) + '」' + nf(r.extra.reach) + ' 人看到' + (r.extra.likes ? '、' + nf(r.extra.likes) + ' 個讚' : '')
      + (r.extra.follows != null ? '、已帶來 ' + nf(r.extra.follows) + ' 位追蹤' : '') + (r.url ? '\n  ' + r.url : '')),
    '做法（2 分鐘，用電腦、身分切成粉專）：打開影片 → 點心情人數打開按讚名單 → 還沒追蹤的人旁邊按「邀請」',
    '沒看到「邀請」：到 https://business.facebook.com/latest/content_calendar ，在那幾天下面找「心情」或 Reactions，按傳送邀請',
    '做完在後台首頁〈要你處理〉按「做完了」；同一支只提醒一次',
  ].join('\n');
}

function main() {
  const [mode, file] = process.argv.slice(2);
  if (mode !== 'reach' || !file) { console.error('用法：node tool/viral_alert.js reach <REACH_OUT 檔>'); process.exit(2); }
  const today = taipeiToday();
  const seenPath = path.join(root, SEEN);
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(seenPath, 'utf8')); } catch (e) { /* 第一次 */ }
  const xs = pick(JSON.parse(fs.readFileSync(file, 'utf8')), seen, today);
  if (!xs.length) { console.log('爆量提醒：最近 ' + DAYS + ' 天沒有新的 FB 影片被 ' + nf(MIN_REACH) + ' 人以上看到'); return; }
  for (const r of xs) seen[r.item] = { date: r.date, reach: r.extra.reach, at: today };
  // 只留最近 30 天，檔案不會一直長
  const keep = dayAdd(today, -30);
  for (const k of Object.keys(seen)) if (!(seen[k].date >= keep)) delete seen[k];
  fs.mkdirSync(path.dirname(seenPath), { recursive: true });
  fs.writeFileSync(seenPath, JSON.stringify(seen, null, 1) + '\n');
  const out = 'notes/research/viral-' + today + '.txt';
  fs.mkdirSync(path.join(root, 'notes', 'research'), { recursive: true });
  fs.writeFileSync(path.join(root, out), message(xs) + '\n');
  console.log(message(xs));
  console.log('NOTE ' + out);
}

if (require.main === module) main();
module.exports = { pick, message, rowsOf, MIN_REACH, DAYS };
