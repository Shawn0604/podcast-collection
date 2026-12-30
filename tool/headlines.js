// usage: node tool/headlines.js          印出日經亞洲、中央社財經的最新頭條（每日排程用，routine/prompt.txt 第 1 節）
//        node tool/headlines.js --save   抓好存到 data/latest/headlines.json（.github/workflows/data.yml）
// 為什麼不用 WebFetch 開首頁：網址不是 WebSearch 給的，每次都會在使用者手機跳「允許」（2026-12-28、29 實測，.claude/settings.json 放行也沒用），
// 日經首頁還常常是舊快取。這裡讀兩家官方的 RSS：先直接抓，抓不到就用 GitHub Actions 存好的那份。
// 只印標題、不印網址：網址印出來會被拿去 WebFetch，一樣會跳「允許」。要看內文就用標題 WebSearch。
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const FILE = path.join(__dirname, '..', 'data', 'latest', 'headlines.json');
const MAX = 15, STALE_H = 24;
const SOURCES = [
  { outlet: '日經亞洲', feed: 'https://asia.nikkei.com/rss/feed/nar' },
  { outlet: '中央社', feed: 'https://feeds.feedburner.com/rsscna/finance' },
];

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, k) => ENT[k.toLowerCase()] ?? m);
const tag = (s, k) => { const m = s.match(new RegExp(`<${k}(?:\\s[^>]*)?>([\\s\\S]*?)</${k}>`)); return m ? decode(m[1].replace(/<!\[CDATA\[|\]\]>/g, '')).trim() : ''; };

// RSS 2.0（中央社，有 pubDate）和 RDF（日經，沒有日期）都是 <item …>；<items> 是 RDF 的目錄，不算
function parse(xml) {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/g)].map(m => {
    const at = Date.parse(tag(m[1], 'pubDate') || tag(m[1], 'dc:date'));
    return { title: tag(m[1], 'title'), published: at ? new Date(at).toISOString() : '' };
  }).filter(x => x.title).slice(0, MAX);
}

// 用 curl：雲端沙箱的代理 node 的 fetch 不會自己走
function live(feed) {
  const items = parse(execFileSync('curl', ['-fsSL', '-m', '20', '--retry', '1', feed], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 24 }));
  if (!items.length) throw new Error('RSS 裡沒有新聞');
  return items;
}

function load() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')).outlets || []; } catch (e) { return []; } }

// 每家：先直接抓，失敗用存好的（fetched_at 是那一份抓到的時間）
function collect(get = live, saved = load(), now = new Date()) {
  return SOURCES.map(s => {
    try { return { outlet: s.outlet, fetched_at: now.toISOString(), items: get(s.feed) }; }
    catch (e) { return saved.find(x => x.outlet === s.outlet) || { outlet: s.outlet, fetched_at: '', items: [] }; }
  });
}

const taipei = iso => new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(5, 16).replace('T', ' ');
function print(list, now = Date.now()) {
  return list.map(o => {
    if (!o.items.length || now - Date.parse(o.fetched_at) > STALE_H * 3600e3) return `${o.outlet}：抓不到（leads 的 top 寫「打不開」，不要改用 WebFetch 開首頁）`;
    return `${o.outlet}（台北 ${taipei(o.fetched_at)} 抓的）\n` + o.items.map(x => `- ${x.title}${x.published ? `（${taipei(x.published)}）` : ''}`).join('\n');
  }).join('\n\n');
}

if (require.main === module) {
  const list = collect();
  if (process.argv.includes('--save')) fs.writeFileSync(FILE, JSON.stringify({ outlets: list }, null, 1) + '\n');
  console.log(print(list));
}
module.exports = { parse, collect, print };
