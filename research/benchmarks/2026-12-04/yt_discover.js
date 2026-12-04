// 用 YouTube 搜尋找出做台灣財經短影音的頻道（只讀公開頁面）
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
async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW,zh;q=0.9' }, signal: AbortSignal.timeout(30000) });
  return r.text();
}
const kws = process.argv.slice(2).length ? process.argv.slice(2) : ['台股 shorts', '台積電 shorts', 'ETF 配息 shorts', '勞保 退休 shorts', '油價 台灣 shorts', '出口 台灣 經濟 shorts', '新台幣 匯率 shorts', '美股 輝達 shorts', '關稅 台灣 shorts', '房貸 利率 shorts', '存股 shorts', '健保 shorts', '電價 shorts', '0050 shorts', '00878 shorts', '高股息 shorts', '退休金 shorts', '央行 升息 shorts', 'AI 伺服器 台灣 shorts', '川普 台灣 經濟 shorts'];
(async () => {
  const chans = {};
  for (const q of kws) {
    let html;
    try { html = await get('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)); } catch (e) { console.error(q, e.message); continue; }
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
    if (!m) { console.error(q, 'no data'); continue; }
    let n = 0;
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      if (o.videoRenderer) {
        const v = o.videoRenderer;
        const owner = v.ownerText && v.ownerText.runs && v.ownerText.runs[0];
        const url = owner && owner.navigationEndpoint && owner.navigationEndpoint.browseEndpoint && owner.navigationEndpoint.browseEndpoint.canonicalBaseUrl;
        const name = owner && owner.text;
        const len = v.lengthText && v.lengthText.simpleText;
        const vc = v.viewCountText && (v.viewCountText.simpleText || (v.viewCountText.runs || []).map(r => r.text).join(''));
        const title = v.title && v.title.runs && v.title.runs.map(r => r.text).join('');
        if (url) { const c = chans[url] = chans[url] || { name, hits: 0, q: new Set(), ex: [] }; c.hits++; c.q.add(q); if (c.ex.length < 3) c.ex.push([title, len, views(vc)]); n++; }
        return;
      }
      for (const k in o) walk(o[k]);
    })(JSON.parse(m[1]));
    console.error(q, n);
    await sleep(1500);
  }
  const out = Object.entries(chans).map(([url, c]) => ({ url, name: c.name, hits: c.hits, kws: c.q.size, ex: c.ex })).sort((a, b) => b.kws - a.kws || b.hits - a.hits);
  fs.writeFileSync(process.env.OUT || 'yt_channels.json', JSON.stringify(out, null, 1));
  for (const c of out.slice(0, 80)) console.log(c.kws, c.hits, c.url, c.name, '|', c.ex.map(e => (e[1] || '') + ' ' + e[2]).join(' ; '));
})();
