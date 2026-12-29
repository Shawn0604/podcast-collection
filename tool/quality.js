#!/usr/bin/env node
// 後台〈影片品質〉（使用者 2026-12-18：「可以把這個因素放在後台嗎」）：只用我們自己的 FB 影片（data/learning/table.json），不看別人。
// 影片品質分 5 個大部分，依我們的數據影響大小排：選題、開頭（第 1 場）、聲音、畫面、發布。
// 短片（30 秒以內）有兩種：12/18 以前從主影片剪的「精華」、12/19 起傍晚自己寫稿的「獨立短片」（site/admin/rules.js 的 soloPosted）
// tool/admin_bundle.js 部署時呼叫 build()，寫進 /admin/data/bot.json 的 quality；首頁〈昨天哪一支最好〉也用這份。
//   node tool/quality.js        印出結果（檢查用）
'use strict';
const fs = require('fs');
const path = require('path');

const { soloPosted, SOLO_FROM } = require('../site/admin/rules.js');

const FROM = '2026-12-02';            // v6 動畫第一天，之前的版本不比
const OPEN1_FROM = '2026-12-19';      // 第 1 場的 4 條（v8.52）
const OPEN1_NAMES = ['第一句不用前情提要', '有紀錄級的字', '第 3–4 句有第二個主角', '停在數字'];
// 設定的時期（README 版本歷史）：女聲 v8.31.1 12/05 傍晚起～12/16；深藍數據卡 v8.46 12/12～12/16；12/17 起回到 12/03 的設定（v8.51）
const voiceOf = r => (r.date < '2026-12-05' || (r.date === '2026-12-05' && r.hour < 17) || r.date >= '2026-12-17') ? 'Charon 男聲' : '女聲';
const visualOf = r => (r.date >= '2026-12-12' && r.date < '2026-12-17') ? '深藍數據卡' : 'v6 動畫';
const slotOf = r => r.hour < 6 ? '00–05 點' : r.hour < 12 ? '06–11 點' : r.hour < 17 ? '12–16 點' : '17–23 點';
const isClip = r => r.watch && r.watch.len_s < 30;

const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const readJson = (root, f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };

function videos(table) {
  return ((table && table.rows) || []).filter(r => r.platform === 'facebook' && r.type === 'video' && r.lang !== 'en'
    && r.date >= FROM && r.views_now != null && r.watch && r.watch.len_s);
}
function stat(rows) {
  return { n: rows.length, views: median(rows.map(r => r.views_now)), watch: median(rows.map(r => r.watch.pct)),
    hold3: median(rows.map(r => (r.watch.ret || [])[3])), k1: rows.filter(r => r.views_now >= 1000).length };
}
function groups(rows, fn, order) {
  const g = {};
  rows.forEach(r => { const k = fn(r); (g[k] = g[k] || []).push(r); });
  return (order || Object.keys(g).sort()).filter(k => g[k]).map(k => Object.assign({ label: k }, stat(g[k])));
}

// 每支稿子的第 1 場（issues/日期/short.json、b/short.json），用旁白第一句對上 FB 的精華
function scripts(root, dates) {
  const out = [];
  for (const d of dates) for (const slot of ['', 'b']) {
    const j = readJson(root, path.join('issues', d, slot, 'short.json'));
    if (!j || j.style !== 'v6') continue;
    const s0 = (j.scenes || [])[0] || {};
    out.push({ date: d, slot: slot || 'a', title: j.title || '', lines: (s0.lines || []).map(String), open1: (j.self_review || {}).open1 || null,
      scenes: (j.scenes || []).map(c => (c.lines || []).map(String)) });
  }
  return out;
}
// 早上那支的完整版：標題對得上，沒有就拿當天第一支完整版
const findMain = (rows, sc) => {
  const ms = rows.filter(r => !isClip(r) && r.date === sc.date).sort((a, b) => a.hour - b.hour), k = sc.title.replace(/\s/g, '').slice(0, 8);
  return ms.find(r => k && String(r.title).replace(/\s/g, '').startsWith(k)) || ms[0] || null;
};
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const brief = r => r && { date: r.date, hour: r.hour, title: r.title, url: r.url, views: r.views_now, watch: r.watch.pct, len: r.watch.len_s };

function build(root, opts) {
  root = root || path.join(__dirname, '..');
  const rows = videos(readJson(root, 'data/learning/table.json'));
  if (!rows.length) return null;
  const clips = rows.filter(isClip), mains = rows.filter(r => !isClip(r));
  const last = rows.map(r => r.date).sort().pop();
  const tpToday = (opts && opts.today) || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

  // ① 5 個大部分：現在的設定、我們的數據、結論
  const voice = groups(clips, voiceOf, ['Charon 男聲', '女聲']);
  const visual = groups(clips, visualOf, ['v6 動畫', '深藍數據卡']);
  const slot = groups(clips, slotOf, ['00–05 點', '06–11 點', '12–16 點', '17–23 點']);
  const parts = [
    { key: 'topic', name: '選題', weight: '最大', now: '傍晚 6 支都是「世界 × 台灣」（12/27 起至少 4 支、12/30 起 6 支，見〈策略〉）；早上那支是最近 3 天日報裡最有格局的一件',
      evidence: '同樣的畫面和聲音，題目不同，觀看從個位數到幾萬', verdict: 'keep' },
    { key: 'open1', name: '開頭（第 1 場）', weight: '最大', now: '早上那支照 4 條寫：第一句不用前情提要、有紀錄級的字、第 3–4 句有第二個主角、停在數字（12/19 起）；獨立短片每支第一句要單獨看得懂',
      evidence: '12/02 同一個題目：14 秒的短片 48,110 次、看完 92%；73 秒的完整版 22 次', verdict: 'watch' },
    { key: 'voice', name: '聲音', weight: '中', now: 'Charon 男聲（12/17 起）；獨立短片每天 3 支用完整版語音、語氣有輕重，每天換時段（12/28 那批起），1/10 看結果', rows: voice, verdict: 'keep' },
    { key: 'visual', name: '畫面', weight: '中', now: 'v6 動畫（12/17 起）', rows: visual, verdict: 'keep' },
    { key: 'publish', name: '發布時段', weight: '小', now: '台北 9 點早上那支；獨立短片當天 20 點、隔天 0、3、6、12、16 點（12/29 起加 0 點，每支隔 3–4 小時）', rows: slot,
      evidence: '同一個時段有爆有冷：12/03 15、16 點 11,657、9,750 次，12/04 同時段 11、19 次', verdict: 'keep' },
  ];

  // ② 開頭的 4 條：12/19 起早上那支的稿子，對上它的完整版（12/21 起早上那支不再剪精華發，所以看完整版）。傍晚的獨立短片沒有勾這 4 條，不列
  const dates = [...new Set(rows.map(r => r.date))].filter(d => d >= OPEN1_FROM).sort();
  const open1 = scripts(root, dates).filter(sc => sc.slot === 'a').map(sc => {
    const c = findMain(rows, sc), pass = Array.isArray(sc.open1) ? sc.open1.filter(x => x === 1).length : null;
    return { date: sc.date, slot: sc.slot, lines: sc.lines, open1: sc.open1, pass, main: brief(c) };
  });
  const allPass = open1.filter(x => x.pass === 4 && x.main && x.date < tpToday), notAll = open1.filter(x => x.pass != null && x.pass < 4 && x.main && x.date < tpToday);
  const open1Sum = { since: OPEN1_FROM, names: OPEN1_NAMES,
    all: { n: allPass.length, views: median(allPass.map(x => x.main.views)), watch: median(allPass.map(x => x.main.watch)) },
    not: { n: notAll.length, views: median(notAll.map(x => x.main.views)), watch: median(notAll.map(x => x.main.watch)) } };

  // ③ 還沒解開的一題：主影片和精華每天的看完率、3 秒還在看
  const byDay = {};
  rows.forEach(r => { const d = byDay[r.date] = byDay[r.date] || { main: [], clip: [] }; (isClip(r) ? d.clip : d.main).push(r); });
  const trend = Object.keys(byDay).filter(d => d < tpToday).sort().map(d => ({ date: d,
    main: { n: byDay[d].main.length, watch: median(byDay[d].main.map(r => r.watch.pct)), hold3: median(byDay[d].main.map(r => (r.watch.ret || [])[3])) },
    clip: { n: byDay[d].clip.length, watch: median(byDay[d].clip.map(r => r.watch.pct)), hold3: median(byDay[d].clip.map(r => (r.watch.ret || [])[3])) } }));
  const gap = { main: stat(mains), clip: stat(clips) };

  // ④ 首頁〈昨天哪一支最好〉：最近有數字的那一天，精華最高、最低各一支，附第 1 場的 4 條
  // 「昨天」＝台北今天以前、最近有影片的一天（今天的還沒滿一天，數字不準）
  const day = (opts && opts.day) || [...new Set(rows.map(r => r.date))].filter(d => d < tpToday).sort().pop() || last;
  const dayClips = clips.filter(r => r.date === day).sort((a, b) => b.views_now - a.views_now);
  const sc = scripts(root, [day, addDays(day, -1)]);
  // 精華是哪一支稿子的第幾場：用旁白第一句對標題；第 1 場才附 4 條的分數
  const sceneOf = r => { const t = String(r.title).replace(/\s/g, '');
    for (const x of sc) for (let i = 0; i < x.scenes.length; i++) { const k = (x.scenes[i][0] || '').replace(/\s/g, '').slice(0, 6); if (k && t.startsWith(k)) return { x, i }; }
    return null; };
  const withScript = r => { const m = r && sceneOf(r); return r && Object.assign(brief(r), { scene: m ? m.i + 1 : null, slot: m ? m.x.slot : null,
    open1: m && m.i === 0 ? m.x.open1 : null, lines: m ? m.x.scenes[m.i] : null }); };
  const yesterday = dayClips.length ? { date: day, best: withScript(dayClips[0]), worst: dayClips.length > 1 ? withScript(dayClips[dayClips.length - 1]) : null,
    n: dayClips.length, mainViews: median(rows.filter(r => r.date === day && !isClip(r)).map(r => r.views_now)) } : null;

  // ⑤ 獨立短片（2026-12-19 起）對之前從主影片剪的精華（12/02–12/20 發的，12/21 起不發了）：都只算滿一天的
  const isSolo = r => soloPosted(r.clip, r.date), full = clips.filter(r => r.date < tpToday), cuts = full.filter(r => !isSolo(r));
  const solo = { since: SOLO_FROM, solo: stat(full.filter(isSolo)), cut: stat(cuts), cutTo: cuts.map(r => r.date).sort().pop() || null };
  return { at: new Date().toISOString(), last, solo, total: { videos: rows.length, clips: clips.length, mains: mains.length }, parts, open1, open1Sum, trend, gap, yesterday };
}

// ⑥ 後台〈策略〉（使用者 2026-12-27）：內容在 research/strategy.json，這裡補每一段時期的 FB 成績（中文影片、發出滿 20 小時）和現在這個策略的兩組對照
function strategy(root) {
  root = root || path.join(__dirname, '..');
  const s = readJson(root, 'research/strategy.json'); if (!s) return null;
  const rows = (((readJson(root, 'data/learning/table.json') || {}).rows) || []).filter(r => r.platform === 'facebook' && r.type === 'video' && r.lang !== 'en' && r.views_now != null && r.watch && r.watch.len_s && !(r.age_h < 20));
  const at = r => r.date + ' ' + String(r.hour).padStart(2, '0');
  const score = p => { const v = rows.filter(r => at(r) >= p.from && (!p.to || at(r) <= p.to));
    return { n: v.length, views: median(v.map(r => r.views_now)), hits: v.filter(r => r.views_now >= 5000).length, follows: v.reduce((n, r) => n + ((r.fb && r.fb.follows) || 0), 0) }; };
  let compare = null;
  try {
    const L = require('./link_report'), R = L.report(root, s.now.from.slice(0, 10));
    compare = { link: L.stat(R.filter(x => x.link)), other: L.stat(R.filter(x => !x.link)) };
  } catch (e) { compare = null; }
  return Object.assign({}, s, { now: Object.assign({}, s.now, { score: score(s.now), compare }), past: s.past.map(p => Object.assign({}, p, { score: score(p) })) });
}

if (require.main === module) {
  const q = build();
  console.log(JSON.stringify(q && { last: q.last, total: q.total, voice: q.parts[2].rows, visual: q.parts[3].rows, gap: q.gap, yesterday: q.yesterday, open1: q.open1.length }, null, 1));
}
module.exports = { build, strategy, videos, stat, voiceOf, visualOf, slotOf, OPEN1_NAMES };
