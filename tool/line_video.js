// LINE 每天的卡片後面，附「前一天最多人看的中文短影音」（2026-12-03，使用者：觀眾是台灣男性長輩，「三項都做」）
// 長輩每天用 LINE、很常把影片轉傳到家族群組：影片訊息可以直接轉傳，前面一句請他轉傳給家人朋友。
// 為什麼是前一天：早上寄信、推 LINE（約 08:15）時，今天的影片還沒做好（約 08:25 才上傳）。
// 怎麼挑：前一天早上、傍晚兩支主影片和各四支短版裡，Facebook 觀看最多的一支（data/learning/views.json，reach.yml 每晚 23:30 更新；
//   用標題對上：主影片是 short.json 的 title，短版是 日期[-b]-clips.json 的 title）。沒有觀看數就用前一天早上那支。
// 影片和縮圖放在 fiveminute-shorts.pages.dev（short.yml 留 7 天、做縮圖）；兩個網址都要打得開才附，不然只推卡片。
// LINE 的則數照「推給幾個人」算，同一次推送多幾個對話框不會多算（developers.line.biz 計費說明），所以不會多用免費額度。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const BASE = process.env.SHORTS_BASE || 'https://fiveminute-shorts.pages.dev';
const SITE = 'https://fiveminute.today';

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const dayBefore = date => new Date(Date.parse(date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const lastViews = p => (p.snaps && p.snaps.length ? Number(p.snaps[p.snaps.length - 1].v) || 0 : 0);

// 候選：主影片（日期.mp4、日期-b.mp4）＋短版（clips.json 列的檔案）
async function candidates(y, o) {
  const out = [];
  for (const s of ['', '-b']) {
    const short = readJson(path.join(o.issues, y, s ? 'b' : '', 'short.json'), null);
    if (short && short.title && short.lang !== 'en') out.push({ title: String(short.title), file: y + s + '.mp4', main: true, page: SITE + '/v/' + y + '/' + (s ? 'b/' : '') });
    try {
      const r = await o.fetch(o.base + '/' + y + s + '-clips.json');
      if (r.ok) for (const c of ((await r.json()).clips || [])) if (c.title && c.file) out.push({ title: String(c.title), file: String(c.file), main: false, page: SITE + '/v/' + y + '/' + (s ? 'b/' : '') });
    } catch (e) { /* 沒有短版 */ }
  }
  return out;
}

async function pick(date, opts) {
  const o = Object.assign({ fetch: global.fetch, base: BASE, issues: path.join(ROOT, 'issues'), views: path.join(ROOT, 'data', 'learning', 'views.json') }, opts || {});
  const y = dayBefore(date);
  const list = await candidates(y, o);
  if (!list.length) return null;
  // Facebook 的觀看數：前一天、今天發的中文 FB 影片（前一天傍晚那支的短版有些隔天一大早才發），用標題對上
  const posts = Object.values((readJson(o.views, { posts: {} }).posts) || {}).filter(p => p.platform === 'facebook' && p.type === 'video' && (p.date === y || p.date === date));
  for (const c of list) c.views = posts.filter(p => String(p.title || '').trim() === c.title.trim()).reduce((m, p) => Math.max(m, lastViews(p)), 0);
  list.sort((a, b) => b.views - a.views || (b.main - a.main));
  // 觀看數都沒有：用前一天早上那支主影片
  const order = list[0].views > 0 ? list : list.filter(c => c.file === y + '.mp4').concat(list.filter(c => c.file !== y + '.mp4'));
  for (const c of order) {
    const video = o.base + '/' + c.file, preview = video.replace(/\.mp4$/, '.jpg');
    if (await ok(o.fetch, video, 100000) && await ok(o.fetch, preview, 1000)) return { title: c.title, views: c.views, video, preview, page: c.page };
  }
  return null;
}
// 網址打得開而且夠大（找不到的檔案以前會拿到首頁 200、約 200 bytes）
async function ok(f, url, min) {
  try { const r = await f(url, { headers: { Range: 'bytes=0-0' } }); if (!(r.ok || r.status === 206)) return false;
    const len = Number((r.headers.get('content-range') || '').split('/')[1] || r.headers.get('content-length') || 0); return !len || len >= min; }
  catch (e) { return false; }
}
// 推送用的兩個對話框：一句話（請轉傳）＋影片
function messages(p) {
  if (!p) return [];
  return [
    { type: 'text', text: '📺 昨天最多人看的一支\n' + p.title + '\n\n覺得有用，長按影片就能轉傳給家人朋友' },
    { type: 'video', originalContentUrl: p.video, previewImageUrl: p.preview },
  ];
}

module.exports = { pick, messages, dayBefore };

if (require.main === module) {
  // 看今天會附哪一支：node tool/line_video.js 2026-12-04
  const d = process.argv[2] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  pick(d).then(p => console.log(p ? JSON.stringify(p, null, 1) : '沒有可以附的影片')).catch(e => { console.error('✗ ' + e.message); process.exit(1); });
}
