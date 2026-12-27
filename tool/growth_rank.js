// 起號成長排行（使用者 2026-12-05：找起號成長最好、類型跟我們相似的帳號來模仿，不再挑熱門影片）。
// 讀 research/growth-watch.json（每週模仿檢討記的追蹤數），算每個帳號每天增加幾位追蹤：
//   - 實測（measured）：最近 35 天內有兩次以上、相隔 5 天以上的紀錄 → (最新 − 最早) ÷ 天數
//   - 估計（estimated）：只有一次紀錄 → 追蹤數 ÷ 開始發片（started，沒有就用開粉專 created）到那天的天數（假設從接近 0 開始）
//   - 沒有數字（none）：還沒記過追蹤數，或紀錄太舊又沒有開始日期（missing 列出來，這次模仿檢討要記）
// 能排名的＝同類（peer）、起號不久（young：開始發片 180 天內或追蹤不到 30,000）、不是我們自己（ours）；依每天增加排，前 3 名是這週的學習對象。
// 用法：node tool/growth_rank.js（印排行）、node tool/growth_rank.js --json（印 JSON）。tool/admin_bundle.js 也會呼叫 rank()（後台頁面 2026-12-27 拿掉）
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const WINDOW = 35, MIN_GAP = 5, YOUNG_DAYS = 180, YOUNG_FOLLOWERS = 30000, LEARN = 3;

const taipei = (t = new Date()) => new Date(t.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

function one(a, today) {
  const snaps = (a.snapshots || []).filter(s => isDate(s.date) && Number.isFinite(s.followers) && s.date <= today).sort((x, y) => x.date < y.date ? -1 : 1);
  const last = snaps[snaps.length - 1] || null;
  const start = isDate(a.started) ? a.started : isDate(a.created) ? a.created : null;
  const r = { name: a.name, url: a.fb || a.found || '', peer: !!a.peer, ours: !!a.ours, why: a.why || '', note: a.note || '', started: a.started || '', created: a.created || '',
    followers: last ? last.followers : null, as_of: last ? last.date : '', basis: 'none', per_day: null, growth30: null, from: null };
  if (last) {
    const base = snaps.find(s => days(s.date, today) <= WINDOW && days(s.date, last.date) >= MIN_GAP);
    if (base) {
      const d = days(base.date, last.date);
      r.basis = 'measured'; r.per_day = Math.round((last.followers - base.followers) / d * 10) / 10; r.from = { date: base.date, followers: base.followers, days: d };
    } else if (start && days(start, last.date) >= 1) {
      r.basis = 'estimated'; r.per_day = Math.round(last.followers / days(start, last.date) * 10) / 10; r.from = { date: start, followers: 0, days: days(start, last.date) };
    }
    if (r.per_day != null) r.growth30 = Math.round(r.per_day * 30);
  }
  r.young = (start ? days(start, today) <= YOUNG_DAYS : false) || (r.followers != null && r.followers < YOUNG_FOLLOWERS);
  r.eligible = r.peer && r.young && !r.ours && r.per_day != null;
  return r;
}

function rank(watch, today) {
  today = today || taipei();
  const rows = ((watch && watch.accounts) || []).map(a => one(a, today));
  const ok = rows.filter(r => r.eligible).sort((a, b) => b.per_day - a.per_day);
  ok.forEach((r, i) => { r.rank = i + 1; r.learn = i < LEARN; });
  const rest = rows.filter(r => !r.eligible).sort((a, b) => (a.ours ? 1 : 0) - (b.ours ? 1 : 0) || (b.per_day ?? -1) - (a.per_day ?? -1));
  return { date: today, criteria: (watch && watch.criteria) || null, rows: ok.concat(rest), learn: ok.slice(0, LEARN).map(r => r.name),
    missing: rows.filter(r => !r.ours && r.basis === 'none').map(r => r.name) };
}

function main() {
  const watch = JSON.parse(fs.readFileSync(path.join(root, 'research', 'growth-watch.json'), 'utf8'));
  const out = rank(watch, process.env.TODAY || undefined);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); return; }
  console.log('起號成長排行 ' + out.date + '（每天增加的追蹤；實測＝兩次紀錄相減，估計＝追蹤數 ÷ 開始發片天數）');
  for (const r of out.rows) {
    const how = r.basis === 'measured' ? '實測 ' + r.from.date + ' 起 ' + r.from.days + ' 天' : r.basis === 'estimated' ? '估計：開始發片 ' + r.from.days + ' 天' : '還沒有數字';
    console.log((r.rank ? '#' + r.rank + (r.learn ? ' ★' : '  ') : r.ours ? '對照 ' : '—   ') + ' ' + r.name + '　追蹤 ' + (r.followers ?? '—') + '　每天 ' + (r.per_day == null ? '—' : '+' + r.per_day)
      + '　（' + how + (r.eligible || r.ours ? '' : r.per_day != null && !r.young ? '；不算起號不久' : '') + '）');
  }
  if (out.missing.length) console.log('這次要記追蹤數（沒記過或紀錄太舊）：' + out.missing.join('、'));
}

if (require.main === module) main();
module.exports = { rank, one };
