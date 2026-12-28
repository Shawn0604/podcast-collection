#!/usr/bin/env node
// 替雲端 Claude 抓照片（.github/workflows/photos.yml）：它的環境連不到圖片網站（2026-12-28 試跑：Unsplash、Pexels、Openverse、Wikimedia 全部連不上），
// 但找得到照片頁面和網址。它把網址寫進 photos.json 推到 photos/ 開頭的分支，這裡抓下來推回同一個分支，它再打開來看、挑。
// photos.json：{ "photos": [{ "src": "https://images.unsplash.com/photo-…", "url": "照片頁面", "by": "攝影師" }, …] }，最多 20 張
// 抓到的放 photos/1.jpg、2.jpg…，結果寫進 photos/result.json。只收 Unsplash、Pexels 的圖
'use strict';
const fs = require('fs'), HOSTS = ['images.unsplash.com', 'images.pexels.com'];
// 寬 2400 的 JPEG；網址不對就丟錯
function source(src) {
  const u = new URL(src);
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) throw new Error('只抓 Unsplash、Pexels 的圖');
  u.search = u.hostname === HOSTS[0] ? '?w=2400&q=80&fm=jpg&fit=max' : '?auto=compress&cs=tinysrgb&w=2400&fm=jpg';
  return u.href;
}
async function main() {
  const list = (JSON.parse(fs.readFileSync('photos.json', 'utf8')).photos || []).slice(0, 20);
  fs.rmSync('photos', { recursive: true, force: true }); fs.mkdirSync('photos');
  const out = await Promise.all(list.map(async (x, i) => {
    const n = i + 1, r = { n, url: x.url || '', by: x.by || '' };
    try {
      const res = await fetch(source(x.src), { signal: AbortSignal.timeout(30000), redirect: 'error' }), type = res.headers.get('content-type') || '';
      if (!res.ok || !/^image\/jpeg/.test(type)) throw new Error('HTTP ' + res.status + ' ' + type);
      const b = Buffer.from(await res.arrayBuffer());
      if (b.length > 5e6) throw new Error('太大');
      fs.writeFileSync('photos/' + n + '.jpg', b);
      return { ...r, file: 'photos/' + n + '.jpg', kb: Math.round(b.length / 1024) };
    } catch (e) { return { ...r, error: e.message }; }
  }));
  fs.writeFileSync('photos/result.json', JSON.stringify(out, null, 1) + '\n');
  console.log('抓到 ' + out.filter(x => x.file).length + ' / ' + out.length + ' 張');
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { source };
