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
    // 〈研究〉分頁（成長研究，2026-11-28）：計畫、成熟產品、這週的總結、觀察名單每個頻道的訂閱數與短片中位數
    plan: ((readJson('research/growth-plan.json') || {}).items || []).slice(-40),
    peers: readJson('research/peers.json') || { peers: [] },
    growth: readJson('research/growth/summary.json'),
    auto: readJson('research/growth/auto.json'),
    audience: ((readJson('research/audience.json') || {}).records || []).slice(-1)[0] || null,  // 誰在看（使用者截圖提供的平台數據）  // 週一自動開始寫稿實驗的結果（tool/auto_experiment.js）
    channels: shorts ? (shorts.channels || []).map(c => ({ name: c.name, handle: c.handle, lang: c.lang, kind: c.kind, subscribers: c.subscribers == null ? null : c.subscribers, median: c.median, count: c.count,
      best: (c.shorts || []).slice().sort((a, b) => (b.ratio || 0) - (a.ratio || 0))[0] || null })).map(c => (c.best = c.best && { title: c.best.title, views: c.best.views, ratio: c.best.ratio, url: c.best.url }, c)) : [],
    ours: shorts ? (shorts.ours || []) : [],
    imitation: imitation(),
  };
  const dir = path.join(out, 'admin', 'data');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'bot.json'), JSON.stringify(bot));
  console.log('bot.json：週報 ' + (bot.weekly ? bot.weekly.date : '沒有') + '、研究 ' + (bot.research ? bot.research.top.length : 0) + ' 支、規則 ' + bot.playbook.length + ' 條、學習紀錄 ' + (bot.learning ? '有' : '沒有'));
}

if (require.main === module) main();
module.exports = { latestWeekly, playbook, experiments, imitation };
