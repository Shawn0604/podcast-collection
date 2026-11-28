#!/usr/bin/env node
// 短影音研究員的資料：抓 research/shorts-watchlist.json 每個 YouTube 頻道的 Shorts 頁（最新約 10–50 支），
// 記下標題、觀看次數，算出每個頻道的中位數，挑出「比這個頻道平常多很多」的（觀看 ≥ 中位數 2.5 倍＝這個頻道裡特別成功的）。
// 有 SEND_API_KEY 時另外附上我們自己最近 14 天短影音的觀看次數（ours）。
// 輸出 data/research/shorts.json；Claude 的「短影音研究員」routine 每週讀它寫報告（routine/researcher-prompt.txt）。
// 為什麼在 Action 抓：Claude 的雲端環境只能打開搜尋結果裡出現過的網址，YouTube 頻道頁在 GitHub Actions 打得開。
// 看不到：影片內容、上傳日期（Shorts 頁不給）、Instagram／TikTok／Facebook（要登入）。
//   node tool/fetch_shorts.js            抓全部、寫檔
//   node tool/fetch_shorts.js --check    只印每個頻道抓到幾支，不寫檔
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUTLIER = 2.5;

// 「1.3萬次」「2.1億」「12,345 次」「1.2M views」「350K views」→ 數字
function views(s) {
  s = String(s || '').replace(/,/g, '');
  const m = s.match(/([\d.]+)\s*(萬|万|億|亿|K|M|B)?/i);
  if (!m) return null;
  const n = parseFloat(m[1]), u = (m[2] || '').toUpperCase();
  return Math.round(n * ({ '萬': 1e4, '万': 1e4, '億': 1e8, '亿': 1e8, K: 1e3, M: 1e6, B: 1e9 }[u] || 1));
}

// 頻道的訂閱人數（頁首的「53.9萬位訂閱者」「1.2M subscribers」）；成長研究拿來比「追蹤數高」的同類型頻道
function subscribers(html) {
  const m = html.match(/"content":"([\d.,]+\s*(?:萬|万|億|亿|K|M|B)?)\s*(?:位訂閱者|位订阅者| subscribers)"/i);
  return m ? views(m[1]) : null;
}

function parse(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('頁面裡沒有 ytInitialData（可能被擋，或不是這個 handle）');
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.shortsLockupViewModel) {
      const v = o.shortsLockupViewModel, cmd = v.onTap && v.onTap.innertubeCommand, id = cmd && cmd.reelWatchEndpoint && cmd.reelWatchEndpoint.videoId;
      const om = v.overlayMetadata || {};
      const acc = String(v.accessibilityText || '');
      const title = (om.primaryText && om.primaryText.content) || acc.replace(/,\s*(觀看次數|[\d.,]+\s*(K|M|B)?\s*views).*$/i, '').trim();
      const vt = (om.secondaryText && om.secondaryText.content) || (acc.match(/觀看次數：([^ -]+)|([\d.,]+\s*[KMB]?\s*views)/i) || [])[0] || '';
      if (id && title) out.push({ id, title, views: views(vt.replace(/^觀看次數：/, '')), url: 'https://www.youtube.com/shorts/' + id });
      return;
    }
    for (const k in o) walk(o[k]);
  })(JSON.parse(m[1]));
  return out;
}

const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) { if (i) throw e; await sleep(2000); }
  }
}

async function main() {
  const check = process.argv.includes('--check');
  const list = JSON.parse(fs.readFileSync(path.join(root, 'research', 'shorts-watchlist.json'), 'utf8')).channels;
  const result = { fetched_at: new Date().toISOString(), outlier_ratio: OUTLIER, channels: [], top: [], failed: [] };
  for (const ch of list) {
    try {
      const html = await get('https://www.youtube.com/' + ch.handle + '/shorts');
      const vids = parse(html).filter(v => v.views != null);
      if (!vids.length) throw new Error('沒有 Shorts');
      const med = median(vids.map(v => v.views));
      const shorts = vids.map(v => Object.assign(v, { ratio: med ? Math.round(v.views / med * 10) / 10 : null }));
      result.channels.push({ handle: ch.handle, name: ch.name, lang: ch.lang, kind: ch.kind, subscribers: subscribers(html), count: shorts.length, median: med, shorts });
      console.log(ch.handle + '：' + shorts.length + ' 支，中位數 ' + med + '，特別成功的 ' + shorts.filter(v => v.ratio >= OUTLIER).length + ' 支');
    } catch (e) {
      result.failed.push({ handle: ch.handle, name: ch.name, error: e.message });
      console.log(ch.handle + '：失敗 ' + e.message);
    }
    await sleep(800);
  }
  // 全部頻道裡「比自己平常好最多」的前 30 支（同一頻道最多 4 支，避免被大頻道洗版）
  const per = {};
  result.top = result.channels.flatMap(c => c.shorts.filter(v => v.ratio >= OUTLIER).map(v => ({ ...v, channel: c.name, handle: c.handle, lang: c.lang, median: c.median })))
    .sort((a, b) => b.ratio - a.ratio).filter(v => (per[v.handle] = (per[v.handle] || 0) + 1) <= 4).slice(0, 30);
  // 我們自己最近 14 天的短影音（後台「曝光」的資料，每天 23:30 抓；要 SEND_API_KEY），給研究員對照
  if (process.env.SEND_API_KEY) {
    try {
      const { app } = await import('../lib/admin_data.mjs');
      const r = await app(process.env, { api: 'adminReach' });
      const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
      result.ours = (r.posts || []).filter(p => p.type === 'video' && p.date >= since)
        .map(p => ({ date: p.date, platform: p.platform, title: p.title, views: p.views, url: p.url }));
      console.log('我們自己的短影音：' + result.ours.length + ' 則');
    } catch (e) { result.ours_error = e.message; console.log('讀不到我們自己的數字：' + e.message); }
  }
  console.log('特別成功的共 ' + result.top.length + ' 支（觀看 ≥ 該頻道中位數 ' + OUTLIER + ' 倍）；抓不到的頻道 ' + result.failed.length + ' 個');
  if (check) return;
  const dir = path.join(root, 'data', 'research');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'shorts.json'), JSON.stringify(result, null, 1));
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { views, parse, median, subscribers };
