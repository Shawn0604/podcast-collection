#!/usr/bin/env node
// 學習紀錄（使用者 2026-11-28：助理要變成自己不斷迭代的 AI，先從短影音和貼文開始）。第一階段：只量、不改。見 docs/learning.md。
//
//   node tool/learning.js snapshot <rows.json>   把 reach.js 這次抓到的每則貼文觀看數記成一筆快照（data/learning/views.json）
//                                                 觀看數會一直累積，所以要記「發出後第幾小時是多少」，才能公平地比「發出後 24 小時、3 天」
//   node tool/learning.js early <rows.json>      每支影片剛發出那幾次的讚、留言、分享、看完率（data/learning/early.json），後台〈研究員〉用（2026-12-27）
//   node tool/learning.js table                  整理成 data/learning/table.json：每則貼文的 24 小時／3 天觀看＋這支短影音的特徵，
//                                                 和各特徵、各平台的中位數比較（週一週報的「學到什麼」讀它）
// 特徵分兩種：程式自己算得出來的（標題長度、問句、數字、引號、星期幾、幾點發、場數…），
// 和要看內容判斷的（標題類型、題材、有沒有具名人物、台灣角度），後者由週一週報的 Claude 標在 data/learning/labels.json，標過就不改
'use strict';
// 比較的起點：版型大改的那天（2026-12-02 中文短影音改成 v6）。之前的影片不算進「量夠了沒」，寫稿實驗等新版量滿 5 支才開始
const BASELINE = process.env.LEARNING_BASELINE || '2026-12-02';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const DIR = process.env.LEARNING_DIR || path.join(root, 'data', 'learning');   // 測試時換成暫存資料夾
const ISSUES = process.env.ISSUES_DIR || path.join(root, 'issues');
const H = 3600e3, KEEP_DAYS = 60;
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const tpDate = ms => new Date(ms + 8 * H).toISOString().slice(0, 10);
const CJK = /[㐀-鿿]/;

// 發出時間：平台給的 published；沒有就當那天台北 08:30（短影音、圖文大多在這附近發）
const publishedMs = p => { const t = Date.parse(p.published || ''); return isNaN(t) ? Date.parse(p.date + 'T08:30:00+08:00') : t; };

function snapshot(file, now) {
  const src = readJson(file, null);
  if (!src || !Array.isArray(src.rows)) throw new Error('讀不到 ' + file);
  const at = Date.parse(src.fetched_at || '') || now || Date.now();
  const db = readJson(path.join(DIR, 'views.json'), { posts: {} });
  let added = 0;
  for (const r of src.rows) {
    // 各平台的追蹤人數（2026-12-04 使用者：以 FB 追蹤人數為核心不斷迭代）：一天一筆，同一天重抓就蓋過去；不算進 added
    if (r.kind === 'audience' && r.platform && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.value != null) {
      ((db.audience = db.audience || {})[r.platform] = db.audience[r.platform] || {})[r.date] = Number(r.value) || 0;
      continue;
    }
    if (r.kind !== 'post' || !r.item || !r.platform) continue;
    const k = r.platform + '|' + r.item;
    const p = db.posts[k] = db.posts[k] || { platform: r.platform, item: String(r.item), snaps: [] };
    Object.assign(p, { date: r.date, published: r.published || p.published || '', type: r.type || p.type || '', title: r.title || p.title || '', url: r.url || p.url || '' });
    const h = Math.round((at - publishedMs(p)) / H * 10) / 10;
    const last = p.snaps[p.snaps.length - 1];
    if (h < 0 || (last && h - last.h < 6)) continue;  // 6 小時內重抓的不重複記
    p.snaps.push({ h, v: Number(r.value) || 0 });
    // 留存（2026-12-02）：只留最新一次（看幾秒、看完幾 %、前 3 秒滑走），後幾天會越來越準
    if (r.extra && r.extra.avg_s != null) p.watch = { avg_s: r.extra.avg_s, len_s: r.extra.len_s, pct: r.extra.pct, skip3: r.extra.skip3, h };
    // FB 留存曲線（2026-12-04：每天檢討兩支影片要看觀眾在第幾秒走掉）：每個點還剩幾 %，平均分在影片長度上
    if (r.extra && Array.isArray(r.extra.ret) && p.watch) p.watch.ret = r.extra.ret;
    // Facebook 看到的人（不重複）、看了影片後追蹤粉專的人（2026-12-03，v8.24）：只留最新一次
    if (r.extra && r.extra.reach != null) p.fb = { reach: Number(r.extra.reach) || 0, follows: r.extra.follows != null ? Number(r.extra.follows) || 0 : null, h };
    if (r.extra && r.extra.clip) p.clip = r.extra.clip;  // 中文短版（reach.js 從刊頭「早上五分鐘・精華 n」認出來）
    if (r.extra && r.extra.slot) p.slot = r.extra.slot;  // 傍晚那支中文（刊頭「早上五分鐘｜短影音 2」，2026-12-03）
    added++;
  }
  const cut = tpDate((now || Date.now()) - KEEP_DAYS * 864e5);
  for (const k of Object.keys(db.posts)) if (db.posts[k].date < cut) delete db.posts[k];
  for (const pl of Object.keys(db.audience || {})) for (const d of Object.keys(db.audience[pl])) if (d < cut) delete db.audience[pl][d];
  db.updated = new Date(at).toISOString();
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, 'views.json'), JSON.stringify(db));
  return added;
}

// 剛發出時的數字（2026-12-27 使用者：「把讚、留言、分享存進分析資料」）：影片會不會被大量推送，要拿「還沒被推之前」的數字比，
// 事後的看完率、讚會跟著推送變，不能拿來當原因。reach.yml 每次抓完都記（views.json 只在深夜記一次，白天發的第一筆常常已經十幾小時）
// early＝發出後 24 小時內每次抓到的；last＝最近一次（FB 只抓得到最近 14 天，之後就停在最後那筆）。不刪舊的：爆款很少，要累積
const EARLY_HOURS = 24;
function reading(r, h) {
  const x = r.extra || {}, o = { h, v: Number(r.value) || 0 };
  const put = (k, v) => { if (v !== undefined && v !== null && !isNaN(Number(v))) o[k] = Number(v); };  // 平台沒給就不寫，不能當成 0
  put('pct', x.pct); put('reach', x.reach); put('follows', x.follows); put('likes', x.likes);
  put('comments', x.cm !== undefined ? x.cm : x.comments); put('shares', x.sh !== undefined ? x.sh : x.shares);
  return o;
}
function early(file, now) {
  const src = readJson(file, null);
  if (!src || !Array.isArray(src.rows)) throw new Error('讀不到 ' + file);
  const at = Date.parse(src.fetched_at || '') || now || Date.now(), f = path.join(DIR, 'early.json');
  const db = fs.existsSync(f) ? readJson(f, null) : { posts: {} };
  if (!db || !db.posts) throw new Error('early.json 讀不懂，不覆蓋');  // 累積的紀錄不能因為一次壞檔就清空
  let added = 0;
  for (const r of src.rows) {
    if (r.kind !== 'post' || r.type !== 'video' || !r.item || !r.platform || isNaN(Date.parse(r.published || ''))) continue;  // 沒有發出時間就算不出第幾小時
    const k = r.platform + '|' + r.item, h = Math.round((at - Date.parse(r.published)) / H * 10) / 10;
    if (h < 0) continue;
    const p = db.posts[k] = db.posts[k] || { early: [] }, x = r.extra || {};
    Object.assign(p, { platform: r.platform, date: r.date, published: r.published, title: r.title || p.title || '', url: r.url || p.url || '' });
    if (x.len_s) p.len = x.len_s;
    if (x.clip) p.clip = x.clip;
    const o = reading(r, h), prev = p.early[p.early.length - 1];
    if (h <= EARLY_HOURS && (!prev || h - prev.h >= 0.5)) { p.early.push(o); added++; }
    if (!p.last || h >= p.last.h) p.last = o;
  }
  db.updated = new Date(at).toISOString();
  fs.mkdirSync(DIR, { recursive: true });
  // 一支一行：每次只有動到的那幾行會變
  fs.writeFileSync(f, '{"updated":' + JSON.stringify(db.updated) + ',"posts":{\n' + Object.keys(db.posts).map(k => JSON.stringify(k) + ':' + JSON.stringify(db.posts[k])).join(',\n') + '\n}}\n');
  return added;
}

// 發出後第 hours 小時的觀看數：在前後兩筆快照之間線性內插；沒有前後兩筆（太新、或中間沒抓到）就是 null，不外推
function at(snaps, hours) {
  const s = snaps.slice().sort((a, b) => a.h - b.h);
  for (let i = 0; i < s.length; i++) {
    if (s[i].h === hours) return s[i].v;
    if (s[i].h > hours) {
      if (!i) return null;
      const a = s[i - 1], b = s[i];
      if (b.h - a.h > 48) return null;  // 中間空太久就不算
      return Math.round(a.v + (b.v - a.v) * (hours - a.h) / (b.h - a.h));
    }
  }
  return null;
}

// 一支短影音的特徵（程式算得出來的）
// 開頭版本（tool/experiments.js hookFor；tool/short_video.py hook_of 同一套規則）：v6 中文才有，cover＝封面字卡、direct＝第 0 秒就開始
function openingOf(short) {
  if (short.style !== 'v6' || short.lang === 'en') return '';
  if (short.hook) return short.hook;
  return require('./experiments').hookFor(short.date, short.slot === 'b' ? 'b' : 'a');  // 2026-12-06 起自動實驗 E1：同一天兩支一支一種（research/experiments.json）
}

function features(short, lang) {
  const t = String(short.title || ''), scenes = short.scenes || [];
  const words = scenes.flatMap(s => s.lines || []).join('');
  return {
    title_len: lang === 'zh' ? [...t].length : t.split(/\s+/).filter(Boolean).length,
    question: /[?？]\s*$/.test(t) || /^(為什麼|why)\b/i.test(t),
    digits: /\d/.test(t),
    quote: /[「『"“:：]/.test(t),
    scenes: scenes.length,
    narration: lang === 'zh' ? [...words].length : words.split(/\s+/).filter(Boolean).length,
    style: short.style || '',
    hook: (scenes[0] && (scenes[0].lines || [])[0]) || '',
    opening: openingOf(short),
  };
}

// 每千位看到的人帶來幾個追蹤（2026-12-03 使用者：核心是越多追蹤、越多訂閱 → 判斷影片好壞的主指標）。看到的人不到 MIN_REACH 太少，算出來只是雜訊，不算
const MIN_REACH = 100;
const per1kOf = fb => fb && fb.follows != null && fb.reach >= MIN_REACH ? Math.round(fb.follows / fb.reach * 10000) / 10 : null;
const median1 = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); if (!s.length) return null; const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return Math.round(m * 10) / 10; };
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : null; };

// 最近 7 天、14 天 Facebook 短影音（中、英分開）：看到的人合計、新追蹤合計、每千人追蹤（合計除合計，比中位數穩）；精華、主影片也分開
function followRate(rows, now) {
  const out = {};
  for (const days of [7, 14]) {
    const from = tpDate((now || Date.now()) - (days - 1) * 864e5);
    for (const lang of ['zh', 'en']) for (const kind of ['all', 'main', 'clip']) {
      const a = rows.filter(r => r.platform === 'facebook' && r.type === 'video' && r.lang === lang && r.date >= from && r.fb && r.fb.follows != null && (kind === 'all' || (kind === 'clip') === !!r.clip));
      if (!a.length) continue;
      const reach = a.reduce((s, r) => s + r.fb.reach, 0), follows = a.reduce((s, r) => s + r.fb.follows, 0);
      out[days + 'd|' + lang + '|' + kind] = { n: a.length, reach, follows, per1k: reach >= MIN_REACH ? Math.round(follows / reach * 10000) / 10 : null };
    }
  }
  return out;
}

// 追蹤人數（每個平台）：最新一筆、比前一天、比 7 天前（找 7 天前或更早最近的一筆；沒有就 null）、最近 30 天的每日數字。
// facebook 是成長清單的北極星（docs/growth-system.md），每天的成長迭代讀它
function followersOf(db) {
  const out = {};
  for (const [pl, byDate] of Object.entries(db.audience || {})) {
    const s = Object.entries(byDate).sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (!s.length) continue;
    const [date, n] = s[s.length - 1], ms = Date.parse(date + 'T00:00:00Z');
    const back = days => { const d = new Date(ms - days * 864e5).toISOString().slice(0, 10); const e = s.filter(x => x[0] <= d).pop(); return e ? n - e[1] : null; };
    const prev = s.length > 1 && s[s.length - 2][0] === new Date(ms - 864e5).toISOString().slice(0, 10) ? n - s[s.length - 2][1] : null;
    out[pl] = { latest: n, date, d1: prev, d7: back(7), d28: back(28), series: s.slice(-30) };
  }
  return out;
}

function table(now) {
  const db = readJson(path.join(DIR, 'views.json'), { posts: {} });
  const labels = readJson(path.join(DIR, 'labels.json'), {});
  const shortOf = (date, lang, slot) => readJson(path.join(ISSUES, date, lang === 'en' ? 'en' : slot === 'b' ? 'b' : '', 'short.json'), null);
  const rows = Object.values(db.posts).map(p => {
    const lang = CJK.test(p.title || '') ? 'zh' : 'en';
    const pub = publishedMs(p);
    const r = { platform: p.platform, date: p.date, lang, type: p.type || 'post', title: p.title, url: p.url,
      weekday: new Date(pub + 8 * H).getUTCDay(), hour: new Date(pub + 8 * H).getUTCHours(),
      age_h: p.snaps.length ? p.snaps[p.snaps.length - 1].h : null, views_now: p.snaps.length ? p.snaps[p.snaps.length - 1].v : null,
      views_24h: at(p.snaps, 24), views_72h: at(p.snaps, 72), watch: p.watch || null,
      fb: p.fb ? { reach: p.fb.reach, follows: p.fb.follows, per1k: per1kOf(p.fb) } : null };
    if (p.clip) r.clip = p.clip;  // 短版不套主影片的特徵，另外比
    else if (r.type === 'video') {
      const b = lang === 'zh' && p.slot === 'b', s = shortOf(p.date, lang, b ? 'b' : '');
      if (s) { r.short = (lang === 'en' ? 'en/' : b ? 'b/' : '') + p.date; r.features = features(s, lang); r.labels = labels[p.date + '|' + (b ? 'b' : lang)] || null; }
    }
    return r;
  }).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

  // 比較：同一個平台、同一種語言的短影音裡，某個特徵是／不是時，24 小時觀看的中位數（n 很小時只當參考）
  const groups = {};
  // 每組另外記看完 % 的中位數（有留存的才算；n_pct 是有幾支）：觀看多不多和留不留得住人一起看
  const add = (key, val, r) => { const g = groups[key] = groups[key] || {}; (g[val] = g[val] || []).push(r); };
  for (const r of rows.filter(r => r.type === 'video' && r.views_24h != null)) {
    const base = r.platform + '|' + r.lang;
    add(base + '|all', 'all', r);
    if (r.clip) { add(base + '|clip', 'clip', r); continue; }  // 短版自己一組（和主影片比觀看、看完 %）
    add(base + '|clip', 'main', r);
    if (r.features) for (const f of ['question', 'digits', 'quote', 'opening']) if (r.features[f] !== '') add(base + '|' + f, String(r.features[f]), r);
    if (r.labels) for (const [f, v] of Object.entries(r.labels)) add(base + '|' + f, String(v), r);
  }
  const compare = Object.entries(groups).map(([k, g]) => {
    const [platform, lang, feature] = k.split('|');
    return { platform, lang, feature, values: Object.fromEntries(Object.entries(g).map(([v, a]) => { const pc = a.map(r => r.watch && r.watch.pct).filter(x => x != null);
      const pk = a.map(r => r.fb && r.fb.per1k).filter(x => x != null);
      return [v, { n: a.length, median_24h: median(a.map(r => r.views_24h)), n_pct: pc.length, median_pct: median(pc), n_per1k: pk.length, median_per1k: median1(pk) }]; })) };
  });
  const posts = rows.filter(r => r.type === 'post' && r.views_24h != null);
  const out = { built_at: new Date(now || Date.now()).toISOString(), note: '24 小時／3 天觀看是在前後兩次快照之間內插；null＝還沒有足夠的快照',
    coverage: { posts: rows.length, with_24h: rows.filter(r => r.views_24h != null).length, with_72h: rows.filter(r => r.views_72h != null).length,
      videos: rows.filter(r => r.type === 'video').length, videos_with_short: rows.filter(r => r.short).length, videos_labeled: rows.filter(r => r.labels).length,
      // 幾支短影音（不分平台）量到發出後 24 小時：滿 5 支才開始比。只算這一版開始之後的（BASELINE；2026-12-02 中文改成 v6 動畫解說，
      // 新舊版混在一起比不出寫法的差別）；shorts_with_24h_all 是不分版本的總數
      baseline_from: BASELINE,
      shorts_with_24h: new Set(rows.filter(r => r.short && r.views_24h != null && String(r.short).slice(-10) >= BASELINE).map(r => r.short)).size,
      shorts_with_24h_all: new Set(rows.filter(r => r.short && r.views_24h != null).map(r => r.short)).size },
    image_posts_median_24h: Object.fromEntries([...new Set(posts.map(p => p.platform))].map(pl => [pl, median(posts.filter(p => p.platform === pl).map(p => p.views_24h))])),
    followers: followersOf(db), follow_rate: followRate(rows, now), compare, rows };
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, 'table.json'), JSON.stringify(out, null, 1));
  return out.coverage;
}

if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === 'snapshot') console.log('學習紀錄：新增 ' + snapshot(arg) + ' 筆快照');
    else if (cmd === 'early') console.log('前幾小時紀錄：新增 ' + early(arg) + ' 筆');
    else if (cmd === 'table') console.log('學習紀錄表：' + JSON.stringify(table()));
    else { console.error('用法：node tool/learning.js snapshot <rows.json> ｜ early <rows.json> ｜ table'); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { openingOf, snapshot, early, table, at, features, median, DIR };
