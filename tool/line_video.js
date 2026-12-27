// LINE 每天的卡片後面，附「前一天最多人看的中文短影音」（2026-12-03，使用者：「三項都做」）
// 2026-12-26 改版（使用者：「line 這樣打水準很低」）：原本是一則文字（📺＋標題＋「長按影片就能轉傳」）加一則影片，
//   現在合成一張和當期卡片同風格的影片卡：影片在聊天室裡直接播、下面一行標題、一個「分享給親友」按鈕。
// 為什麼是前一天：早上寄信、推 LINE（約 08:15）時，今天的影片還沒做好（約 08:25 才上傳）。
// 怎麼挑：前一天早上、傍晚兩支主影片裡 Facebook 觀看較多的一支（data/learning/views.json，reach.yml 每晚 23:30 更新；用標題對上）。
//   沒有觀看數就用早上那支。十幾秒的短版不選：是從主影片切出來的一段，標題也是旁白前兩句接起來的，單獨看不完整。
// 標題用影片畫面上那一句（short.json 的 head＋head_hl），比塞滿數字的 title 好讀；沒有就用 title。
// 分享：打開 LINE 的選好友畫面，帶 YouTube 連結（朋友看得到縮圖、永久有效）；還沒有 YouTube 連結就用影片的文字頁 /v/日期/。
// 影片和縮圖放在 fiveminute-shorts.pages.dev（short.yml 留 7 天、做縮圖）；兩個網址都要打得開才附，不然只推卡片。
// 影片網址走 fiveminute.today/video/（functions/video/[file].js）：iPhone 只播能分段給的影片，pages.dev 靜態檔不行（2026-12-27 使用者：手機版 LINE 播不了）。
//   挑的時候照 iPhone 的方式要一小段，沒有回 206 就不附，不會再發出手機播不了的影片。
// LINE 的則數照「推給幾個人」算，同一次推送多幾個對話框不會多算（developers.line.biz 計費說明），所以不會多用免費額度。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const BASE = process.env.SHORTS_BASE || 'https://fiveminute-shorts.pages.dev';
const SITE = 'https://fiveminute.today';
const VIDEO = process.env.LINE_VIDEO_BASE || SITE + '/video';
const C = { ink: '#0F3D2E', ink2: '#3E5A4F', bg: '#F2F5EF' };  // 和 lib/line_card.mjs 相同

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const dayBefore = date => new Date(Date.parse(date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const lastViews = p => (p.snaps && p.snaps.length ? Number(p.snaps[p.snaps.length - 1].v) || 0 : 0);
const plain = t => String(t || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

// 畫面上那一句：「美中休戰再延半年」＋「晶片戰會破局嗎？」
function headline(s) {
  const a = plain(s.head), b = plain(s.head_hl);
  return a && b ? a + (/[，。？！：、,?!:]$/.test(a) ? '' : '，') + b : plain(s.title);
}

// 候選：前一天的主影片（日期.mp4、日期-b.mp4）
function candidates(y, o) {
  const out = [];
  for (const s of ['', '-b']) {
    const short = readJson(path.join(o.issues, y, s ? 'b' : '', 'short.json'), null);
    if (short && short.title && short.lang !== 'en') out.push({ title: headline(short), key: String(short.title).trim(), file: y + s + '.mp4', page: SITE + '/v/' + y + '/' + (s ? 'b/' : '') });
  }
  return out;
}

async function pick(date, opts) {
  const o = Object.assign({ fetch: global.fetch, base: BASE, videoBase: VIDEO, issues: path.join(ROOT, 'issues'), views: path.join(ROOT, 'data', 'learning', 'views.json') }, opts || {});
  const y = dayBefore(date);
  const list = candidates(y, o);
  const posts = Object.values((readJson(o.views, { posts: {} }).posts) || {}).filter(p => p.type === 'video' && (p.date === y || p.date === date));
  for (const c of list) {
    const mine = posts.filter(p => String(p.title || '').trim() === c.key);
    c.views = mine.filter(p => p.platform === 'facebook').reduce((m, p) => Math.max(m, lastViews(p)), 0);
    const yt = mine.find(p => p.platform === 'youtube' && /^[\w-]{11}$/.test(p.item || ''));
    c.share = yt ? 'https://www.youtube.com/shorts/' + yt.item : c.page;
  }
  list.sort((a, b) => b.views - a.views);  // 一樣多（都沒有觀看數）時維持早上那支在前面
  for (const c of list) {
    const video = o.videoBase + '/' + c.file, preview = o.base + '/' + c.file.replace(/\.mp4$/, '.jpg');
    if (await ok(o.fetch, video, 100000, true) && await ok(o.fetch, preview, 1000)) return { title: c.title, views: c.views, video, preview, page: c.page, share: c.share };
  }
  return null;
}
// 網址打得開而且夠大（找不到的檔案以前會拿到首頁 200、約 200 bytes）
// ranged：一定要回 206（iPhone 才播得了）
async function ok(f, url, min, ranged) {
  try { const r = await f(url, { headers: { Range: 'bytes=0-0' } }); if (ranged ? r.status !== 206 : !(r.ok || r.status === 206)) return false;
    const len = Number((r.headers.get('content-range') || '').split('/')[1] || r.headers.get('content-length') || 0); return !len || len >= min; }
  catch (e) { return false; }
}

// 推送用的影片卡（Flex 的影片只能放在 hero，大小要 kilo／mega／giga，三個比例都要和影片一樣 9:16；
// kilo＝手機上整張卡一個畫面看得完）。播完畫面上的「閱讀文字版」連到 /v/日期/
function messages(p) {
  if (!p) return [];
  const kicker = p.views > 0 ? '昨日最多人觀看' : '昨日影片';  // 沒有觀看數就不說最多人看
  const shareText = p.title + '\n' + p.share + '\n\n早上五分鐘｜每天早上的財經重點，免費訂閱\n' + SITE + '/?src=share_line';
  const ratio = { aspectRatio: '9:16' };
  return [{
    type: 'flex',
    altText: (kicker + '｜' + p.title).slice(0, 400),
    contents: {
      type: 'bubble', size: 'kilo',
      hero: Object.assign({ type: 'video', url: p.video, previewUrl: p.preview, action: { type: 'uri', label: '閱讀文字版', uri: p.page },
        // 舊版 LINE 放不了影片：顯示縮圖，點了開影片
        altContent: Object.assign({ type: 'image', size: 'full', aspectMode: 'cover', url: p.preview, action: { type: 'uri', label: '播放影片', uri: p.video } }, ratio) }, ratio),
      body: { type: 'box', layout: 'vertical', spacing: 'xs', backgroundColor: C.bg, paddingAll: '16px', paddingBottom: '12px', contents: [
        { type: 'text', text: kicker, size: '13px', color: C.ink2 },
        { type: 'text', text: p.title, size: '17px', weight: 'bold', color: C.ink, wrap: true },
      ] },
      footer: { type: 'box', layout: 'vertical', backgroundColor: C.bg, paddingAll: '12px', paddingTop: '0px', contents: [
        { type: 'button', style: 'primary', color: C.ink, height: 'sm', action: { type: 'uri', label: '分享給親友', uri: 'https://line.me/R/share?text=' + encodeURIComponent(shareText),
          altUri: { desktop: 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(p.share) } } },  // 電腦版 LINE 開網頁版的分享
      ] },
    },
  }];
}

module.exports = { pick, messages, dayBefore };

if (require.main === module) {
  // 看今天會附哪一支：node tool/line_video.js 2026-12-04
  const d = process.argv[2] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  pick(d).then(p => console.log(p ? JSON.stringify(p, null, 1) : '沒有可以附的影片')).catch(e => { console.error('✗ ' + e.message); process.exit(1); });
}
