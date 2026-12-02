#!/usr/bin/env node
// 週一週報的資料（使用者 2026-11-27：要成長分析師、讀者之聲）：從後台（Apps Script）和社群平台整理成 data/research/weekly.json，
// 給 Claude 的「週一週報」routine 讀（routine/growth-prompt.txt、routine/readers-prompt.txt）。.github/workflows/research.yml 每週一凌晨跑。
// 只放加總後的數字和留言的文字：不放讀者的 Email、LINE 名稱、社群帳號名稱（repo 雖然是私人的，也不需要）。
//   growth：有效訂閱、最近 30 天每天加入／退訂、訂閱來源、各平台最近 14 天每則貼文的觀看、網站造訪、熱門頁面與來源、追蹤人數
//   readers：最近 14 天的評分（👍👎 與留言）、最近 30 天讀者想追的、最近 14 天 Threads／Facebook／Instagram 貼文底下的留言（不含我們自己的回覆）
// 環境變數：SEND_API_KEY（必要）；THREADS_TOKEN／THREADS_KEY／FB_PAGE_TOKEN（讀留言，沒有或權限不夠就記在 readers.comment_errors）
//   node tool/weekly_data.js          寫檔
//   node tool/weekly_data.js --print  只印摘要
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const OURS = ['fiveminute.brief'];  // 我們自己在 Threads、Instagram 的帳號：自己的回覆不算讀者留言
const daysAgo = n => new Date(Date.now() + 8 * 3600e3 - n * 864e5).toISOString().slice(0, 10);

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  let j = null; try { j = await r.json(); } catch (e) { /* 不是 JSON */ }
  if (!r.ok || !j || j.error) throw new Error(r.status + ' ' + ((j && j.error && j.error.message) || '').slice(0, 160));
  return j;
}

// 一則貼文底下的留言 → [{ text, date }]（只留文字和日期）
async function comments(platform, id, tokens) {
  if (platform === 'threads') {
    const j = await getJson('https://graph.threads.com/v1.0/' + id + '/replies?fields=text,timestamp,username&access_token=' + encodeURIComponent(tokens.threads));
    return (j.data || []).filter(c => !OURS.includes(String(c.username || '').toLowerCase())).map(c => ({ text: c.text || '', date: String(c.timestamp || '').slice(0, 10) }));
  }
  if (platform === 'facebook') {
    const j = await getJson('https://graph.facebook.com/v27.0/' + id + '/comments?fields=message,created_time,from&limit=50&access_token=' + encodeURIComponent(tokens.page.token));
    return (j.data || []).filter(c => !(c.from && c.from.id === tokens.page.id)).map(c => ({ text: c.message || '', date: String(c.created_time || '').slice(0, 10) }));
  }
  if (platform === 'instagram') {
    const j = await getJson('https://graph.facebook.com/v27.0/' + id + '/comments?fields=text,timestamp,username&limit=50&access_token=' + encodeURIComponent(tokens.ig.token));
    return (j.data || []).filter(c => !OURS.includes(String(c.username || '').toLowerCase())).map(c => ({ text: c.text || '', date: String(c.timestamp || '').slice(0, 10) }));
  }
  if (platform === 'youtube') {
    const yt = require('./youtube');
    tokens.ytTok = tokens.ytTok || await yt.accessToken(tokens.yt);
    tokens.ytCh = tokens.ytCh || (await yt.channel(tokens.ytTok)).id;
    return yt.comments(tokens.ytTok, id, tokens.ytCh);
  }
  return [];
}

async function main() {
  if (!process.env.SEND_API_KEY) throw new Error('沒有 SEND_API_KEY');
  const { app } = await import('../lib/admin_data.mjs');
  // Apps Script 偶爾卡住不回（2026-11-28 等了 5 分鐘才斷）：每次最多等 90 秒，最多試 3 次
  const call = async api => { for (let i = 1; ; i++) {
    try { return await Promise.race([app(process.env, { api }), new Promise((_, no) => setTimeout(() => no(new Error(api + ' 90 秒沒回應')), 90000))]); }
    catch (e) { if (i >= 3) throw e; console.log(api + ' 第 ' + i + ' 次失敗：' + e.message + '，10 秒後再試'); await new Promise(ok => setTimeout(ok, 10000)); } } };
  const [o, reach, fb] = await Promise.all([call('adminOverview'), call('adminReach'), call('adminFeedback')]);
  if (!o.ok) throw new Error('adminOverview：' + (o.error || o.msg));
  const d14 = daysAgo(14), d30 = daysAgo(30);
  const posts = (reach.posts || []).filter(p => p.date >= d14);
  const out = {
    fetched_at: new Date().toISOString(),
    growth: {
      active: o.active, by_channel: o.byChannel, new7: o.new7, left7: o.left7, pending_stuck: o.pendingStuck,
      days: (o.days || []).filter(x => x.date >= d30),
      sources: o.sources || [],
      posts: posts.map(p => ({ date: p.date, platform: p.platform, type: p.type, title: p.title, views: p.views, url: p.url })),
      visits: (reach.visits || []).filter(v => v.date >= d30).map(v => ({ date: v.date, visits: v.value, views: v.extra && v.extra.views })),
      pages: (reach.pages || []).slice(0, 15).map(p => ({ title: p.title, url: p.url, visits: p.value })),
      refs: (reach.refs || []).slice(0, 15).map(r => ({ source: r.title || 'direct', visits: r.value })),
      followers: Object.values((reach.audience || []).filter(a => a.date >= d14).reduce((m, a) => {
        const x = m[a.platform] = m[a.platform] || { platform: a.platform, latest: null, latest_date: '', first: null, first_date: '' };
        if (!x.latest_date || a.date > x.latest_date) { x.latest = a.value; x.latest_date = a.date; }
        if (!x.first_date || a.date < x.first_date) { x.first = a.value; x.first_date = a.date; }
        return m;
      }, {})),
      reach_status: reach.status || {},
    },
    readers: {
      ratings: (fb.ratings || []).filter(r => r.date >= d14).map(r => ({ date: r.date, vote: r.v, text: r.text })),
      wishes: (fb.wishes || []).filter(w => w.date >= d30).map(w => ({ date: w.date, text: w.text })),
      comments: [], comment_errors: {},
    },
  };
  // 社群留言：貼文清單來自後台的曝光紀錄（item＝貼文 id）
  const tokens = {};
  try { tokens.threads = require('./threads').loadToken(process.env); } catch (e) { out.readers.comment_errors.threads = '沒有權杖：' + e.message; }
  try { tokens.page = require('./facebook').loadPage(process.env); } catch (e) { out.readers.comment_errors.facebook = '沒有權杖：' + e.message; }
  try { tokens.ig = require('./instagram').loadAccount(process.env); } catch (e) { out.readers.comment_errors.instagram = '沒有權杖：' + e.message; }
  tokens.yt = require('./youtube').loadAuth(process.env);
  for (const p of (reach.posts || []).filter(p => p.date >= d14 && p.item && ['threads', 'facebook', 'instagram', 'youtube'].includes(p.platform))) {
    const ok = { threads: tokens.threads, facebook: tokens.page && tokens.page.token, instagram: tokens.ig && tokens.ig.token, youtube: tokens.yt }[p.platform];
    if (!ok || out.readers.comment_errors[p.platform]) continue;
    try {
      for (const c of await comments(p.platform, p.item, tokens)) if (c.text.trim()) out.readers.comments.push({ platform: p.platform, date: c.date, post: p.title, post_url: p.url, text: c.text.slice(0, 500) });
    } catch (e) { out.readers.comment_errors[p.platform] = e.message; }  // 權限不夠：同一個平台後面就不再試
  }
  const g = out.growth, r = out.readers;
  console.log('有效訂閱 ' + g.active + '，近 7 天 +' + g.new7 + '／−' + g.left7 + '；貼文 ' + g.posts.length + ' 則；網站造訪 ' + g.visits.length + ' 天');
  console.log('評分 ' + r.ratings.length + '、想追 ' + r.wishes.length + '、社群留言 ' + r.comments.length + ' 則' + (Object.keys(r.comment_errors).length ? '；讀不到：' + JSON.stringify(r.comment_errors) : ''));
  if (process.argv.includes('--print')) return;
  const dir = path.join(root, 'data', 'research');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'weekly.json'), JSON.stringify(out, null, 1));
}

main().then(() => process.exit(0), e => { console.error(e.message); process.exit(1); });  // 結束時不等卡住的連線
