// 抓每個頻道 /shorts 頁最新的 Shorts（標題、觀看），算各頻道中位數與倍數（只讀公開頁面）
'use strict';
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
function views(s) {
  s = String(s || '').replace(/,/g, '');
  const m = s.match(/([\d.]+)\s*(萬|万|億|亿|K|M|B)?/i);
  if (!m) return null;
  const n = parseFloat(m[1]), u = (m[2] || '').toUpperCase();
  return Math.round(n * ({ '萬': 1e4, '万': 1e4, '億': 1e8, '亿': 1e8, K: 1e3, M: 1e6, B: 1e9 }[u] || 1));
}
function subscribers(html) {
  const m = html.match(/"content":"([\d.,]+\s*(?:萬|万|億|亿|K|M|B)?)\s*(?:位訂閱者|位订阅者| subscribers)"/i);
  return m ? views(m[1]) : null;
}
function parse(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('no ytInitialData');
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.shortsLockupViewModel) {
      const v = o.shortsLockupViewModel, cmd = v.onTap && v.onTap.innertubeCommand, id = cmd && cmd.reelWatchEndpoint && cmd.reelWatchEndpoint.videoId;
      const om = v.overlayMetadata || {};
      const acc = String(v.accessibilityText || '');
      const title = (om.primaryText && om.primaryText.content) || acc.replace(/,\s*(觀看次數|[\d.,]+\s*(K|M|B)?\s*views).*$/i, '').trim();
      const vt = (om.secondaryText && om.secondaryText.content) || (acc.match(/觀看次數：([^ -]+)|([\d.,]+\s*[KMB]?\s*views)/i) || [])[0] || '';
      if (id && title) out.push({ id, title, views: views(vt.replace(/^觀看次數：/, '')) });
      return;
    }
    for (const k in o) walk(o[k]);
  })(JSON.parse(m[1]));
  return out;
}
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
(async () => {
  const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const res = [];
  for (const ch of list) {
    try {
      const r = await fetch('https://www.youtube.com' + ch.url + '/shorts', { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW,zh;q=0.9' }, signal: AbortSignal.timeout(30000) });
      const html = await r.text();
      const shorts = parse(html).filter(s => s.views != null);
      const med = median(shorts.map(s => s.views));
      shorts.forEach(s => s.ratio = med ? +(s.views / med).toFixed(2) : null);
      res.push({ ...ch, subscribers: subscribers(html), count: shorts.length, median: med, shorts });
      console.log(ch.name, shorts.length, 'median', med, 'subs', subscribers(html));
    } catch (e) { console.log('FAIL', ch.name, e.message); }
    await sleep(1200);
  }
  fs.writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
})();
