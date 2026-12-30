#!/usr/bin/env node
// 值班助理 bot 選單要的資料（使用者 2026-11-28：選單要有數據統計、研究分析…）：部署網站時把 repo 裡的週報、研究、學習紀錄、
// 學到的規則整理成 <out>/admin/data/bot.json。/admin 在 Cloudflare Access 後面，外面看不到；
// functions/telegram/webhook.js 用 env.ASSETS 在網站裡面讀。.github/workflows/site.yml 在 build_site 之後跑。
//   node tool/admin_bundle.js _site
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };

// 最新一份週一週報（notes/weekly/日期.txt；日期-時間.txt 是之後的補充，不算）切成四段
const SECTIONS = { '🔎': 'research', '📈': 'growth', '💬': 'readers', '🧪': 'learning' };  // 2026-11-28 起 📈 是成長研究（含原本的研究員），🔎 只在舊的週報
function latestWeekly() {
  const dir = path.join(root, 'notes', 'weekly');
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^\d{4}-\d{2}-\d{2}\.txt$/.test(n)).sort().pop() : null;
  if (!f) return null;
  const text = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim();
  const sections = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const k = Object.keys(SECTIONS).find(e => line.trim().startsWith(e));
    if (k) { cur = SECTIONS[k]; sections[cur] = []; continue; }
    if (/^完整報告在/.test(line.trim())) cur = null;
    if (cur) sections[cur].push(line);
  }
  for (const k of Object.keys(sections)) sections[k] = sections[k].join('\n').trim();
  return { date: f.slice(0, 10), text, sections };
}

// 學到的規則：routine/playbook-shorts.md〈規則〉表的每一列
function playbook() {
  let md = '';
  try { md = fs.readFileSync(path.join(root, 'routine', 'playbook-shorts.md'), 'utf8'); } catch (e) { return []; }
  return md.replace(/\r\n/g, '\n').split('\n').map(l => l.match(/^\|\s*(R\d+)\s*\|\s*([^|]+?)\s*\|\s*(採用|測試中|觀察中|不採用)\s*\|/))
    .filter(Boolean).map(m => ({ id: m[1], rule: m[2], status: m[3] }));
}

// 〈進行中的實驗〉的每一行（- R2：…）
function experiments() {
  let md = '';
  try { md = fs.readFileSync(path.join(root, 'routine', 'playbook-shorts.md'), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return []; }
  const i = md.indexOf('## 進行中的實驗');
  if (i < 0) return [];
  const j = md.indexOf('\n## ', i + 5);
  return md.slice(i, j < 0 ? md.length : j).split('\n').filter(l => /^- R\d+：/.test(l)).map(l => l.slice(2));
}

// 每週模仿檢討（docs/shorts-v6.md〈每週模仿檢討〉）：research/imitation/日期.json 最新一份＋最近幾次的結論；
// 學習對象清單 research/benchmarks/shorts-benchmarks.json 的標準與最新一週找到的
function imitation() {
  const dir = path.join(root, 'research', 'imitation');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort() : [];
  const all = files.map(f => readJson('research/imitation/' + f)).filter(Boolean);
  const bench = readJson('research/benchmarks/shorts-benchmarks.json');
  return {
    latest: all.slice(-1)[0] || null,
    history: all.slice(-8, -1).reverse().map(x => ({ date: x.date, summary: x.summary, status: x.change && x.change.status })),
    criteria: bench && bench.criteria || null,
    benchmarks: bench ? (bench.benchmarks || []).map(b => ({ name: b.name, url: b.facebook_reels || b.url, why: b.why })) : [],
    candidates: bench ? (bench.candidates || []).map(b => ({ name: b.name, url: b.url, why: b.why })) : [],
  };
}

// 自動實驗的資料（後台〈自動迭代〉2026-12-27 拿掉，Telegram 還在用；使用者 2026-12-05：「沒有感受到你有自動在研究、研究完自動改進」「這是我目前流量的重中之重」）：
// 自動實驗的即時數字（tool/experiments.js 每晚寫的 data/research/experiments-live.json）＋ AI 這幾天自己做了什麼
// （實驗開始、決定；出片邏輯〈修改紀錄〉；每週重算；成長清單自己做的、結案的；模仿檢討），新的在前
function lab() {
  const live = readJson('data/research/experiments-live.json');
  const exp = (readJson('research/experiments.json') || {}).items || [];
  const logic = readJson('data/research/logic-check.json');
  const plan = (readJson('research/growth-plan.json') || {}).items || [];
  const inExp = id => exp.some(e => e.plan === id && e.kind !== 'observe');  // 只當參考的前後比：成長清單自己做的那一筆照樣列
  const OUT = { worked: '有效', no_effect: '沒差', worse: '變差', adopted: '採用' };
  const ev = [];
  for (const e of exp) {
    if (e.started && e.kind !== 'observe') ev.push({ date: e.started, src: '自動實驗', by: 'formula', kind: 'try', text: '開始比「' + e.title + '」：每天兩支，一支 A「' + e.arms.A + '」、一支 B「' + e.arms.B + '」' });
    if (e.result) ev.push({ date: e.result.decided, src: e.result.by === 'user' ? '上線' : '自動實驗', by: e.result.by || 'formula', kind: e.kind === 'observe' ? 'keep' : e.result.winner === 'B' ? 'change' : 'keep', text: e.result.by === 'user' ? '「' + e.title + '」' + e.result.text : e.result.text });
    const vf = e.result && e.result.verified;
    if (vf) ev.push({ date: vf.date, src: '上線後驗收', by: 'formula', kind: vf.status === 'flag' ? 'try' : 'keep', text: '「' + e.title + '」' + (vf.text || '') });
  }
  let md = '';
  try { md = fs.readFileSync(path.join(root, 'routine', 'short-logic.md'), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { /* 沒有出片邏輯 */ }
  const i = md.indexOf('## 修改紀錄');
  if (i >= 0) md.slice(i).split('\n').forEach(l => { const m = l.match(/^- (\d{4}-\d{2}-\d{2}) (.+)$/); if (m && !/^(自動實驗|上線後驗收) E\d/.test(m[2])) ev.push({ date: m[1], src: '出片邏輯', by: 'ai', kind: 'change', text: m[2] }); });
  if (logic && logic.date) { const s = logic.summary || []; ev.push({ date: logic.date, src: '每週重算', by: 'formula', kind: (logic.todo || []).length ? 'change' : (logic.queued || []).length ? 'try' : 'keep', text: [s[0], s[s.length - 1]].filter(Boolean).join('；') }); }
  for (const it of plan) {
    if (inExp(it.id)) continue;
    if (it.started_by === 'auto' && it.started) ev.push({ date: it.started, src: '成長清單', by: 'ai', kind: 'change', text: '自己做了「' + it.title + '」' + (it.check_on ? '，' + it.check_on.slice(5).replace('-', '/') + ' 看效果' : '') });
    if (it.closed && OUT[it.outcome]) ev.push({ date: it.closed, src: '成長清單', by: 'ai', kind: it.outcome === 'worked' || it.outcome === 'adopted' ? 'change' : 'keep', text: '「' + it.title + '」' + OUT[it.outcome] + (it.result ? '：' + it.result : '') });
  }
  const im = imitation().latest;
  if (im && im.date) ev.push({ date: im.date, src: '模仿檢討', by: 'ai', kind: im.change && im.change.status === 'merged' ? 'change' : 'keep', text: im.summary || '' });
  ev.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  // 每週一找題目（使用者 2026-12-05：「改成只排實驗」）：每條規則同類這週怎樣、我們自己的 FB 怎樣、結果（不用改／排 A/B／直接改）
  const t = logic && logic.triggers || {};
  const weekly = logic && logic.date ? {
    date: logic.date, sample: logic.sample ? { n: logic.sample.n, channels: logic.sample.channels, enough: logic.sample.enough, min_n: logic.sample.min_n } : null,
    rules: (logic.rules || []).map(r => ({ id: r.id, name: r.name, verdict: r.verdict, streak: r.streak || 0, ours: r.ours, action: r.action, note: r.note || '', own: r.own || null,
      // 這條規則現在有沒有 A/B 在排隊、在比（每週重算之後才開始的也算，例如 E2 就是「有名人」這條）
      test: (x => x ? { id: x.id, status: x.status, retest: !!x.retest_of } : r.test || null)(exp.find(e => e.source_rule === r.id && (e.status === 'running' || e.status === 'queued'))),
      now: r.now ? { x: r.now.x, lo: r.now.lo, hi: r.now.hi } : null, base: r.baseline ? r.baseline.x : null })),
    hot: (logic.hot || []).slice(0, 5).map(x => ({ name: x.name, x: x.x, channels: x.channels })),
    topics: (logic.topic_tests || []).map(x => ({ name: x.name, x: x.x, test: x.test || null })),
    queued: (logic.queued || []).map(q => ({ id: q.id, title: q.title, why: q.why || '' })), dropped: logic.dropped || [], expired: logic.expired || [], todo: logic.todo || [],
    warn: [t.follow_drop ? '每千人觸及的追蹤連兩週比前 4 週平均少三成以上' : '', t.unapplied && t.unapplied.length ? '上週該直接改的沒改，也沒寫原因：' + t.unapplied.join('、') : '',
      t.fb_sample_due ? '該重抽 FB 同類樣本（上次 ' + (t.fb_sample_last || '—') + '）：要你在內建瀏覽器登入 FB' : ''].filter(Boolean),
  } : null;
  // B 勝出後自動寫進出片邏輯的做法（routine/short-logic.md〈自動實驗採用的做法〉）
  const adopted = [];
  const ai = md.indexOf('## 自動實驗採用的做法');
  if (ai >= 0) { const aj = md.indexOf('\n## ', ai + 5); md.slice(ai, aj < 0 ? md.length : aj).split('\n').forEach(l => { const m = l.match(/^- (.+?)（(\d{4}-\d{2}-\d{2}) 自動實驗 (E\d+)：/); if (m) adopted.push({ text: m[1], date: m[2], id: m[3] }); }); }
  return { live, timeline: ev.slice(0, 14), heart: { exp: live ? live.at : null, logic: logic ? logic.date : null, imitation: im ? im.date : null }, weekly, adopted };
}

// 後台〈選題〉分頁（2026-12-06，使用者：「選題在後台也需要一個分頁」「一天就兩個大的，怎麼選才有流量也是很重要」）：
// 最近 21 天每一支中文影片（早上 a、傍晚 b）選了什麼題目、什麼類型、想過哪些候選題、FB 主影片加精華的觀看和追蹤；
// 每一類題目平均多少（只算 v6 版型，12/2 起，版型不同不好比）；之前影片提過、還沒到的日子；同類最近特別紅的影片。
// 精華沒有記是哪一支剪的：精華的標題就是那支影片的旁白，拿旁白比對（去掉標點、空白）
const KINDS = ['新聞事件', '錢包換算', '台股行情', '其他'];
const EMOTIONS = ['怕', '比', '錢包'];  // 和 tool/check_short.js 一樣
const norm = s => String(s || '').replace(/[^0-9A-Za-z\u4e00-\u9fff]/g, '');
const dayAdd = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
function topics(now) {
  const today = new Date((now || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);  // 台北的今天
  const table = readJson('data/learning/table.json'), rows = (table && table.rows) || [];
  const back = (readJson('research/topic-kinds.json') || {}).kinds || {};
  const dir = path.join(root, 'issues');
  const dates = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n) && n >= dayAdd(today, -21) && n <= dayAdd(today, 1)).sort().reverse();
  const items = [], upcoming = new Map(), solo = [], soloWhy = {};
  const TG = require('./topic_gate'), gdb = TG.load(root);
  for (const D of dates) for (const slot of ['a', 'b']) {
    const j = readJson('issues/' + D + (slot === 'b' ? '/b' : '') + '/short.json');
    if (!j || j.lang === 'en') continue;
    const scenes = Array.isArray(j.scenes) ? j.scenes : [];
    // 傍晚每一支是嚴格還是寬鬆（使用者 2026-12-30：「後台要註記一下哪些是嚴格哪些是寬鬆」）：n＝第幾個時段，key＝旁白，用來對影片標題
    if (slot === 'b' && j.solo && gdb.on && D >= gdb.from) {
      const out = require('./check_short').badBeats(j, root).filter(x => x.i < scenes.length - 1), order = TG.soloOrder(j, out.map(x => x.i));
      const rs = rows.filter(r => r.platform === 'facebook' && r.clip && r.date >= D && r.date <= dayAdd(D, 2) && norm(r.title).length >= 6);
      scenes.slice(0, -1).forEach((s, i) => {
        const key = norm((s.lines || []).join('')), r = rs.find(x => key.includes(norm(x.title))), n = order.indexOf(i) + 1;
        solo.push({ date: D, n: n || null, tier: s.tier === 'strict' ? 'strict' : 'loose', key, company: TG.companyOf(s, gdb), title: [s.head, s.head_hl].filter(Boolean).join('，') || String((s.lines || [])[0] || ''),
          care: s.tier === 'strict' ? String(s.care || '') : '', out: (out.find(x => x.i === i) || {}).msg || null, views: r ? r.views_now : null, follows: r && r.fb ? r.fb.follows || 0 : null, age: r ? r.age_h : null });
      });
      if (j.strict_short) soloWhy[D] = [].concat(j.strict_short).map(String);
    }
    const text = norm(j.title + scenes.map(s => (s.lines || []).join('')).join(''));
    const fb = rows.filter(r => r.platform === 'facebook' && r.lang === 'zh' && r.type === 'video' && r.date >= D && r.date <= dayAdd(D, 2));
    const main = fb.find(r => !r.clip && (r.short === (slot === 'b' ? D + '/b' : D) || norm(r.title) === norm(j.title)));
    const clips = fb.filter(r => r.clip && norm(r.title).length >= 6 && text.includes(norm(r.title)));
    const all = (main ? [main] : []).concat(clips), sum = f => all.reduce((a, r) => a + (f(r) || 0), 0);
    const sr = j.self_review || {};
    items.push({
      date: D, slot, title: j.title || '', head: j.head || '', head_hl: j.head_hl || '', series: j.series || '', style: j.style || '',
      kind: KINDS.includes(j.kind) ? j.kind : back[D + '|' + slot] || null,
      gates: Array.isArray(sr.gates) ? sr.gates : null, open: sr.open || null,
      resonance: String(sr.resonance || '') || null, learn: String(sr.learn || '') || null, from: sr.from || null, why_over: String(sr.why_over_three || '') || null,  // 共鳴、新知（2026-12-07 起每支寫）
      emotion: EMOTIONS.includes(sr.emotion) ? sr.emotion : null,  // 開頭的情緒：怕、比、錢包（2026-12-07 起每支寫）
      sequel: sr.sequel && sr.sequel.of ? { of: String(sr.sequel.of), hit: String(sr.sequel.hit || ''), reach: Number(sr.sequel.reach) || null, new: String(sr.sequel.new || '') } : null,  // 爆款續集（tool/sequel.js，2026-12-07）
      peer: sr.peer && sr.peer.topic ? { name: sr.peer.name || '', topic: sr.peer.topic } : null,
      close_skip: String(sr.close_skip || '') || null,  // 傍晚那支沒做收盤的原因（2026-12-16 起，routine 6.6b〈收盤門檻〉）
      candidates: (Array.isArray(sr.topics) ? sr.topics : []).slice(0, 5).map(t => ({ t: String(t.t || ''), kind: t.kind || '', why: String(t.why || '') })).filter(t => t.t),
      fb: all.length ? { views: sum(r => r.views_now), follows: sum(r => r.fb && r.fb.follows), reach: sum(r => r.fb && r.fb.reach), main: main ? main.views_now : null, clips: clips.length } : null,
    });
    // 影片裡提到、還沒到的日子（結尾 datecard：「12.14」「12.03 23:00」）
    if (D >= dayAdd(today, -10)) for (const s of scenes) for (const e of (s.els || [])) {
      const m = e && e.type === 'datecard' && String(e.date || '').match(/^(\d{1,2})\.(\d{1,2})/);
      if (!m) continue;
      let y = +D.slice(0, 4); if (+m[1] < +D.slice(5, 7)) y++;  // 12 月的影片講 1 月的事＝明年
      const when = y + '-' + String(m[1]).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0');
      if (when >= today && !upcoming.has(when + e.text)) upcoming.set(when + e.text, { date: when, text: String(e.text || ''), from: j.title || '' });
    }
  }
  const byKind = KINDS.map(k => {
    const xs = items.filter(x => x.kind === k && x.style === 'v6' && x.fb && x.date < today);
    return { kind: k, n: xs.length, views: xs.length ? Math.round(xs.reduce((a, x) => a + x.fb.views, 0) / xs.length) : null,
      follows: xs.length ? Math.round(xs.reduce((a, x) => a + x.fb.follows, 0) / xs.length * 10) / 10 : null, best: xs.slice().sort((a, b) => b.fb.views - a.fb.views)[0] || null };
  }).map(k => (k.best = k.best && { title: k.best.title, views: k.best.fb.views, date: k.best.date }, k));
  // 同類（research/shorts-watchlist.json 標 peer 的）最近的影片裡，比該頻道中位數多 1.5 倍以上的
  const shorts = readJson('data/research/shorts.json'), watch = readJson('research/shorts-watchlist.json') || { channels: [] };
  const peerSet = new Set(watch.channels.filter(c => c.peer).map(c => c.handle));
  const peers = shorts ? (shorts.channels || []).filter(c => peerSet.has(c.handle)).flatMap(c => (c.shorts || []).slice(0, 12).map(s => ({ channel: c.name, title: s.title, views: s.views, ratio: s.ratio, url: s.url })))
    .filter(s => s.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio).slice(0, 8) : [];
  // 流量警示（tool/traffic_alert.js，2026-12-06）：最近 7 天每一天的 2+8 有沒有起來，今天還沒過完不算
  const TA = require('./traffic_alert'), ps = TA.posts(rows, 'table');
  const alerts = [...Array(7).keys()].map(k => TA.judge(ps, dayAdd(today, -1 - k))).filter(Boolean)
    .map(j => ({ day: j.day, mains: j.mains, clips: j.clips, total: j.total, follows: j.follows, best: j.best, low: j.low, why: j.low ? TA.why(j) : '' }));
  return { today, titles: require('./clip_titles').build(root, now),  // 每支短片的標題，〈發文時間表〉用
    built_at: table ? table.built_at : null, kinds: KINDS, items, solo: solo.sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.n || 9) - (b.n || 9)), soloWhy, known: gdb.on ? [...gdb.known] : [], byKind, alerts, hit: TA.HIT, upcoming: [...upcoming.values()].sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 8),
    peers, peers_at: shorts ? shorts.fetched_at : null };
}

function main() {
  const out = process.argv[2];
  if (!out) { console.error('用法：node tool/admin_bundle.js <輸出資料夾>'); process.exit(2); }
  const shorts = readJson('data/research/shorts.json'), table = readJson('data/learning/table.json');
  const watch = readJson('research/shorts-watchlist.json') || { channels: [] };
  const news = new Set(watch.channels.filter(c => /新聞台/.test(c.kind || '')).map(c => c.handle));  // 新聞台多半是政治社會新聞，選單不列
  const bot = {
    built_at: new Date().toISOString(),
    weekly: latestWeekly(),
    research: shorts ? { fetched_at: shorts.fetched_at, top: (shorts.top || []).filter(t => !news.has(t.handle)).slice(0, 10).map(t => ({ channel: t.channel, title: t.title, views: t.views, ratio: t.ratio, url: t.url, lang: t.lang })) } : null,
    learning: table ? { built_at: table.built_at, coverage: table.coverage, image_posts_median_24h: table.image_posts_median_24h, follow_rate: table.follow_rate || null } : null,
    playbook: playbook(),
    experiments: experiments(),
    proposals: ((readJson('data/learning/proposals.json') || {}).proposals || []).filter(p => p.status === 'pending'),  // 等使用者按同意／不要的
    // 成長研究（2026-11-28）：計畫（後台〈研究員〉的「等你決定」、Telegram 的成長研究）、成熟產品、這週的總結、觀察名單每個頻道的訂閱數與短片中位數
    plan: ((readJson('research/growth-plan.json') || {}).items || []).slice(-40),
    peers: readJson('research/peers.json') || { peers: [] },
    growth: readJson('research/growth/summary.json'),
    auto: readJson('research/growth/auto.json'),
    audience: ((readJson('research/audience.json') || {}).records || []).slice(-1)[0] || null,  // 誰在看（使用者截圖提供的平台數據）  // 週一自動開始寫稿實驗的結果（tool/auto_experiment.js）
    channels: shorts ? (shorts.channels || []).map(c => ({ name: c.name, handle: c.handle, lang: c.lang, kind: c.kind, subscribers: c.subscribers == null ? null : c.subscribers, median: c.median, count: c.count,
      best: (c.shorts || []).slice().sort((a, b) => (b.ratio || 0) - (a.ratio || 0))[0] || null })).map(c => (c.best = c.best && { title: c.best.title, views: c.best.views, ratio: c.best.ratio, url: c.best.url }, c)) : [],
    ours: shorts ? (shorts.ours || []) : [],
    imitation: imitation(),
    // 起號成長排行（2026-12-05）：research/growth-watch.json 每個帳號每天增加幾位追蹤，每週模仿檢討從前 3 名挑學習對象
    growthRank: require('./growth_rank').rank(readJson('research/growth-watch.json')),
    lab: lab(),
    topics: topics(),  // 〈選題〉分頁
    quota: (() => { try { return require('./quota').build(root); } catch (e) { console.warn('額度沒做成：' + e.message); return null; } })(),  // 〈設定 › 額度〉（2026-12-19）
    supply_style: (() => { try { return require('./supply_pages').style(root); } catch (e) { console.warn('製作方式沒做成：' + e.message); return null; } })(),  // 供應鏈分析〈製作方式〉（2026-12-28）
    strategy: (() => { try { return require('./quality').strategy(root); } catch (e) { console.warn('策略沒做成：' + e.message); return null; } })(),  // 〈策略〉（2026-12-27）
    quality: (() => { try { return require('./quality').build(root); } catch (e) { console.warn('影片品質沒做成：' + e.message); return null; } })(),  // 〈影片品質〉、首頁〈昨天哪一支最好〉（2026-12-18）
    researcher: (() => { try { return require('./researcher').build(root); } catch (e) { console.warn('研究員沒做成：' + e.message); return null; } })(),  // 〈研究員〉（2026-12-27）
  };
  const dir = path.join(out, 'admin', 'data');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'bot.json'), JSON.stringify(bot));
  fs.writeFileSync(path.join(dir, 'calendar.json'), JSON.stringify(require('./calendar').build(root)));  // 〈總覽 › 日曆〉（2026-12-27）
  console.log('bot.json：週報 ' + (bot.weekly ? bot.weekly.date : '沒有') + '、研究 ' + (bot.research ? bot.research.top.length : 0) + ' 支、規則 ' + bot.playbook.length + ' 條、學習紀錄 ' + (bot.learning ? '有' : '沒有'));
}

if (require.main === module) main();
module.exports = { latestWeekly, playbook, experiments, imitation, lab, topics };
