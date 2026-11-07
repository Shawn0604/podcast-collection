// usage: node fetch_media.js
// 由 GitHub Actions 每天台北 02:17、05:17 執行（.github/workflows/data.yml）：讀 routine/sources.md「Podcast RSS」段落，
// 抓最近 WINDOW_H 小時的新集數，存到 data/latest/media.json。
// 雲端排程的 WebFetch 打不開沒在搜尋結果出現過的網址（會卡在權限確認），所以影音來源改由這裡先抓好。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'data', 'latest');
const WINDOW_H = 96;
const since = Date.now() - WINDOW_H * 3600e3;

// 「## Podcast RSS」段落的每一行「- 名稱：https://…」
function readSources() {
  const md = fs.readFileSync(path.join(root, 'routine', 'sources.md'), 'utf8');
  const rss = [];
  let section = '';
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) section = line;
    const r = section.includes('Podcast RSS') && line.match(/^-\s*([^：:]+)[：:]\s*(https?:\/\/\S+)/);
    if (r) rss.push({ name: r[1].trim(), feed: r[2] });
  }
  return rss;
}

const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…' };
// 人名常見的重音字母：&iacute; → í
const ACC = { acute: '́', grave: '̀', uml: '̈', tilde: '̃', circ: '̂', cedil: '̧' };
for (const v of 'aeiouyAEIOUYncNC') for (const [k, m] of Object.entries(ACC)) ENT[v + k] = (v + m).normalize('NFC');
const decode = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, k) => ENT[k] ?? m);
// RSS 的說明常是跳脫兩次的 HTML：先解一次，再去標籤，再解一次
const text = h => decode(decode(h).replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const tag = (s, k) => { const m = s.match(new RegExp(`<${k}[^>]*>([\\s\\S]*?)</${k}>`)); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
// itunes:duration 可能是秒數或 HH:MM:SS
const minutes = d => !d ? null : d.includes(':') ? Math.round(d.split(':').reduce((a, x) => a * 60 + +x, 0) / 60) : Math.round(+d / 60);
// 說明裡「(00:00) 標題」「00:00 - 標題」這種行就是時間軸
// 有些節目把整串時間軸寫在同一行，先在每個時間前斷行
const chapters = desc => desc.replace(/[ \t]+(?=[(\[]?\d{1,2}:\d{2}(:\d{2})?[)\]]?\s)/g, '\n').split('\n').filter(l => /^\s*[(\[]?\d{1,2}:\d{2}(:\d{2})?[)\]]?\s*[-–:]?\s*\S/.test(l)).map(l => l.trim()).slice(0, 40);
const clip = (s, n = 1500) => s.length > n ? s.slice(0, n) + '…' : s;

// 大節目的 RSS 有好幾 MB，偶爾逾時或 5xx：重試一次
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'podcast-collection/1.0' }, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) { if (i) throw e; }
  }
}

async function podcast(p) {
  const xml = await get(p.feed);
  // 有些節目單集沒有網頁連結（只有 mp3），就連到節目首頁；首頁也沒有就留空，由 routine 搜尋
  const home = tag(xml.split(/<item[\s>]/)[0], 'link');
  return [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)].map(m => m[1])
    .map(i => {
      const desc = text(tag(i, 'content:encoded') || tag(i, 'description') || tag(i, 'itunes:summary'));
      return {
        title: text(tag(i, 'title')),
        url: tag(i, 'link') || home,
        published: new Date(tag(i, 'pubDate')).toISOString(),
        minutes: minutes(tag(i, 'itunes:duration')),
        chapters: chapters(desc),
        description: clip(desc),
      };
    })
    .filter(x => Date.parse(x.published) >= since);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const result = { fetched_at: new Date().toISOString(), window_hours: WINDOW_H, podcasts: [], failed: [] };
  for (const p of readSources()) {
    try { result.podcasts.push({ source: p.name, feed: p.feed, items: await podcast(p) }); }
    catch (e) { result.failed.push({ source: p.name, error: e.message }); }
  }
  fs.writeFileSync(path.join(out, 'media.json'), JSON.stringify(result, null, 1));
  const n = result.podcasts.reduce((a, s) => a + s.items.length, 0);
  console.log(`media.json：${n} 集新內容，${result.failed.length} 個來源失敗`);
  for (const f of result.failed) console.log('  失敗', f.source, f.error);
})();
