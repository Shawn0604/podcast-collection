// 曝光數字：每天抓一次各平台的觀看數和追蹤人數，寫進 Apps Script 試算表「曝光紀錄」，後台「曝光」分頁讀它。見 docs/reach.md。
//
// 目前接上的：
//   Telegram 中文、英文頻道：公開網頁 https://t.me/s/<頻道> 上每則貼文的觀看數、頻道人數（不用權杖）
//   LINE 官方帳號：好友數、封鎖數（GET /v2/bot/insight/followers）、那天送出的訊息則數（GET /v2/bot/insight/message/delivery）
//   Threads、Facebook、Instagram（第二階段，2026-11-26）：每則貼文的觀看數、追蹤人數，權杖沿用發文的
//   網站（第三階段，2026-11-26）：Cloudflare Web Analytics 每天的造訪與瀏覽次數、最近 14 天最多人看的頁面、從哪個網站連過來
//   YouTube（2026-12-02）：頻道最近上傳的每支 Shorts 觀看、按讚、留言數，訂閱人數（權杖沿用發片的 YOUTUBE_*，tool/youtube.js）
//
// 短影音另外記「留不留得住人」（2026-12-02，使用者：先專注短影音、解決曝光太低）：extra 的 avg_s＝一次播放平均看幾秒、len_s＝影片長度、
//   pct＝平均看了幾 %（avg_s ÷ len_s；YouTube 直接給）、skip3＝Instagram 前 3 秒就滑走的比例（官方標示估算、開發中）。抓不到就不寫，不影響觀看數。
// 觀看數在發文後幾天內還會增加，所以每次都重抓最近 DAYS 天的貼文，用同一個 key 蓋掉舊的數字。
// 每個平台每天寫一筆 kind=status（成功 1、失敗 0 和原因）。一個平台抓不到只印警告，其他平台照寫；全部都抓不到才 exit 1。
//
// node tool/reach.js          抓數字並寫進試算表（要 SEND_API_KEY；LINE 要 LINE_CHANNEL_ACCESS_TOKEN）
// node tool/reach.js --dry    只印出要寫的資料，不寫
const APP_URL = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const DAYS = 14;        // 重抓最近幾天的貼文
const LINE_DAYS = 7;    // LINE 每天的好友數抓最近幾天（LINE 約一天後才算好）
const MAX_PAGES = 5;    // t.me/s 一頁 20 則，往前最多翻幾頁
const CHANNELS = {      // 平台名 → 頻道帳號（secret 是 @帳號 就用它；沒設或是數字編號就用預設）
  'telegram-zh': uname(process.env.TELEGRAM_CHANNEL_ZH) || 'fiveminute_daily_zh',
  'telegram-en': uname(process.env.TELEGRAM_CHANNEL) || 'fiveminute_daily',
};
function uname(v) { const m = String(v || '').trim().match(/^@?([A-Za-z][A-Za-z0-9_]{3,31})$/); return m ? m[1] : ''; }

const taipeiDate = t => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
const decode = s => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
// 「1.2K」「3M」→ 數字
const count = s => { const m = String(s || '').trim().match(/^([\d.,]+)\s*([KM]?)$/i); if (!m) return null; const n = parseFloat(m[1].replace(/,/g, '')); return Math.round(n * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1)); };

// 解析 t.me/s/<頻道> 的網頁：每則貼文 { id, time, date, title, type, views }，和頻道人數 members。
// 置頂通知那種系統訊息沒有觀看數，不算。
function parseTelegram(html, channel) {
  const posts = [];
  for (const part of html.split('tgme_widget_message_wrap').slice(1)) {
    const id = (part.match(new RegExp('data-post="' + channel + '/(\\d+)"', 'i')) || [])[1];
    const views = count((part.match(/tgme_widget_message_views">([^<]*)</) || [])[1]);
    const time = (part.match(/<time[^>]*datetime="([^"]+)"/) || [])[1];
    if (!id || views === null || !time || /service_message/.test(part.slice(0, 400))) continue;
    const text = decode((part.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
    if (/^[^\n]{0,40} pinned «/.test(text)) continue;
    // 第一行是刊頭（「早上五分鐘｜11/26（四）」「FiveMinute Daily | Short | Nov 26」），日期和類型另外有欄位，標題用第二行（當期標題）
    const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
    const t = (/[｜|]/.test(lines[0] || '') && lines[1]) || lines[0] || '', title = t.length > 120 ? t.slice(0, 119) + '…' : t;
    const type = /tgme_widget_message_video_player|tgme_widget_message_roundvideo/.test(part) ? 'video' : 'post';
    posts.push({ id: +id, time, date: taipeiDate(Date.parse(time)), title, type, views });
  }
  const members = count((html.match(/counter_value">([^<]+)<\/span>\s*<span class="counter_type">(?:subscribers?|members?)</) || [])[1]);
  return { posts, members };
}

async function telegram(platform, channel, today) {
  const cutoff = taipeiDate(Date.parse(today + 'T00:00:00+08:00') - DAYS * 86400e3);
  const all = new Map();
  let members = null, before = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await fetch('https://t.me/s/' + channel + (before ? '?before=' + before : ''), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-reach)' } });
    if (!r.ok) throw new Error('t.me ' + r.status);
    const p = parseTelegram(await r.text(), channel);
    if (page === 0) members = p.members;
    p.posts.forEach(x => all.set(x.id, x));
    if (!p.posts.length) break;
    const oldest = p.posts.reduce((a, b) => a.id < b.id ? a : b);
    if (oldest.date < cutoff || oldest.id <= 1) break;
    before = String(oldest.id);
  }
  if (!all.size && members === null) throw new Error('網頁上找不到貼文也找不到人數（頻道改成私人，或 Telegram 改了網頁格式）');
  const rows = [...all.values()].filter(x => x.date >= cutoff).map(x => ({
    kind: 'post', platform, item: String(x.id), date: x.date, published: x.time || '', title: x.title, url: 'https://t.me/' + channel + '/' + x.id, type: x.type, value: x.views,
  }));
  if (members !== null) rows.push({ kind: 'audience', platform, item: today, date: today, value: members });
  return rows;
}

// LINE 的日期是 UTC+9；台北的「昨天」到 LINE 那邊還是同一個日曆日，直接用。
async function line(token, today) {
  const h = { Authorization: 'Bearer ' + token };
  const get = async path => { const r = await fetch('https://api.line.me/v2/bot/insight/' + path, { headers: h }); if (!r.ok) throw new Error('LINE ' + r.status + ' ' + (await r.text()).slice(0, 120)); return r.json(); };
  const rows = [];
  for (let i = 1; i <= LINE_DAYS; i++) {
    const d = taipeiDate(Date.parse(today + 'T00:00:00+08:00') - i * 86400e3), q = d.replace(/-/g, '');
    const f = await get('followers?date=' + q);
    // followers＝累計加過好友的次數（封鎖不會減）；blocks＝那天封鎖中的人數。實際收得到訊息的好友≈followers−blocks
    if (f.status === 'ready' && f.followers !== null) rows.push({ kind: 'audience', platform: 'line', item: d, date: d, value: Math.max(0, f.followers - (f.blocks || 0)), extra: { followers: f.followers, blocks: f.blocks || 0 } });
    const m = await get('message/delivery?date=' + q);
    if (m.status === 'ready') {
      const sent = ['apiPush', 'apiMulticast', 'apiBroadcast', 'apiNarrowcast', 'apiReply', 'broadcast', 'targeting', 'autoResponse', 'welcomeResponse', 'chat'].reduce((s, k) => s + (+m[k] || 0), 0);
      rows.push({ kind: 'delivered', platform: 'line', item: d, date: d, value: sent, extra: { push: (+m.apiPush || 0) + (+m.apiMulticast || 0), reply: +m.apiReply || 0 } });
    }
  }
  return rows;
}

// ---------- Meta：Threads、Facebook、Instagram（第二階段，2026-11-26 使用者開了讀取洞察報告的權限）----------
// 權杖沿用發文的：Threads＝threads.js loadToken（state/threads_token.enc 或 secret THREADS_TOKEN，要有 threads_manage_insights）；
// Facebook、Instagram＝facebook.js loadPage（state/facebook_token.enc 的粉專權杖，要有 read_insights、instagram_manage_insights）
// 標題：第一行是刊頭（日期、類型另外有欄位）就用第二行，和 Telegram 一樣
// 2026-12-16 起 FB 說明文字第一行是追蹤句（short_post.js FOLLOW），標題要跳過它
const titleOf = text => { const lines = String(text || '').split('\n').map(s => s.trim()).filter(s => s && !/^按「追蹤」/.test(s));
  const t = (/[｜|]/.test(lines[0] || '') && lines[1]) || lines[0] || ''; return t.length > 120 ? t.slice(0, 119) + '…' : t; };
// 深度訪談（2026-12-12）：長片，說明／貼文帶這個標記，另外歸成 type interview，不算進短影音的成績、警報和學習
const isInterview = text => /早上五分鐘｜深度訪談/.test(String(text || ''));
// 早晨日報每天一篇（2026-12-28，tool/supply_fb.js）：最後一行是「資料來源放在留言」，另外歸成 type supply
const isSupply = text => /\n資料來源放在留言$/.test(String(text || '').trim());
const isShort = text => /^(早上五分鐘｜短影音|FiveMinute Daily \| Short)/.test(String(text || '').trim());
// 中文短版（tool/short_post.js clip）：說明文字最後一行是「早上五分鐘・精華 1｜12/2（三）」→ 1
// 2026-12-30 修：以前只認一位數，第 10 支（隔天台北 0 點那支）被當成早上影片，成績也算錯
const clipOf = text => { const m = String(text || '').match(/早上五分鐘・精華 (\d+)｜/); return m ? Number(m[1]) : null; };
// 傍晚那支中文（2026-12-03）：刊頭「早上五分鐘｜短影音 2｜12/3（四）」→ 'b'（學習循環拿 issues/日期/b/short.json 的特徵）
const slotOf = text => /早上五分鐘｜短影音 2｜/.test(String(text || '')) ? 'b' : null;
async function getJson(url, label) {
  const r = await fetch(url);
  let j = null; try { j = await r.json(); } catch (e) { /* 不是 JSON */ }
  if (!r.ok || !j || j.error) throw new Error(label + ' ' + r.status + ' ' + ((j && j.error && j.error.message) || '').slice(0, 160));
  return j;
}
// insights 的回應：data[{ name, values:[{ value }] } 或 { name, total_value:{ value } }] → { name: 數字 }
const metricsOf = j => Object.fromEntries((j.data || []).map(m => [m.name, Number(m.total_value ? m.total_value.value : ((m.values || [])[0] || {}).value) || 0]));
const sinceOf = today => Math.floor((Date.parse(today + 'T00:00:00+08:00') - DAYS * 86400e3) / 1000);
// 留存欄位：平均觀看秒數、長度 → 看了幾 %（四捨五入到整數；長度不知道就只記秒數）
function watchOf(avg_s, len_s, more) {
  const w = {};
  if (avg_s != null && isFinite(avg_s)) w.avg_s = Math.round(avg_s * 10) / 10;
  if (len_s) w.len_s = Math.round(len_s * 10) / 10;
  if (w.avg_s != null && w.len_s) w.pct = Math.min(100, Math.round(w.avg_s / w.len_s * 100));
  return Object.assign(w, more || {});
}

async function threads(token, today) {
  const API = 'https://graph.threads.com/v1.0', q = 'access_token=' + encodeURIComponent(token);
  const list = await getJson(API + '/me/threads?fields=id,text,timestamp,media_type,permalink&limit=50&since=' + sinceOf(today) + '&' + q, 'Threads 貼文列表');
  const rows = [];
  for (const p of list.data || []) {
    const m = metricsOf(await getJson(API + '/' + p.id + '/insights?metric=views,likes,replies,reposts,quotes,shares&' + q, 'Threads 洞察報告'));
    rows.push({ kind: 'post', platform: 'threads', item: p.id, date: taipeiDate(Date.parse(p.timestamp)), published: p.timestamp || '', title: titleOf(p.text), url: p.permalink || '',
      type: p.media_type === 'VIDEO' || isShort(p.text) ? 'video' : 'post', value: m.views || 0, extra: Object.assign({ likes: m.likes || 0, replies: m.replies || 0, reposts: m.reposts || 0, quotes: m.quotes || 0, shares: m.shares || 0 }, slotOf(p.text) ? { slot: 'b' } : {}) });
  }
  const f = metricsOf(await getJson(API + '/me/threads_insights?metric=followers_count&' + q, 'Threads 追蹤人數'));
  if (f.followers_count !== undefined) rows.push({ kind: 'audience', platform: 'threads', item: today, date: today, value: f.followers_count });
  return rows;
}

// Facebook 貼文的觀看數：Meta 2025-11 起用 views 系列（post_media_view）取代 impressions；舊的指標名稱留著當備援
const FB_VIEW_METRICS = ['post_media_view', 'post_impressions'];
async function facebook(page, today) {
  const G = 'https://graph.facebook.com/v27.0', q = 'access_token=' + encodeURIComponent(page.token);
  const list = await getJson(G + '/' + page.id + '/published_posts?fields=id,message,created_time,permalink_url,status_type,attachments%7Btarget%7Bid%7D%7D&limit=50&since=' + sinceOf(today) + '&' + q, 'Facebook 貼文列表');
  const rows = [], aud = audAcc(), skipped = [];
  for (const p of list.data || []) {
    const type = isInterview(p.message) ? 'interview' : isSupply(p.message) ? 'supply' : /video/.test(p.status_type || '') || isShort(p.message) || /\/reel\//.test(p.permalink_url || '') ? 'video' : 'post';
    // 先一次拿觀看＋觸及＋互動（短影音再加觀眾輪廓）；拿不到就退回原本只拿觀看數的寫法
    const st = await fbPostStats(G, q, p.id, type === 'video');
    let views = st ? st.views : null, used = st ? 'post_media_view' : '', last = '';
    if (views === null) for (const metric of FB_VIEW_METRICS) {
      try { const m = metricsOf(await getJson(G + '/' + p.id + '/insights?metric=' + metric + '&' + q, 'Facebook 洞察報告')); if (m[metric] !== undefined) { views = m[metric]; used = metric; break; } }
      catch (e) { last = e.message; }
    }
    // 2026-12-14：一支貼文抓不到（例：被 FB 轉成一般影片）只跳過那一支，不讓整個 Facebook 一起斷掉（12/13–14 斷了一天半）
    if (views === null) { skipped.push(p.id + '（' + (last || '沒有觀看數').slice(0, 80) + '）'); continue; }
    const extra = Object.assign({ metric: used }, st ? st.extra : {});
    if (clipOf(p.message)) extra.clip = clipOf(p.message);
    if (slotOf(p.message)) extra.slot = 'b';
    if (type === 'video') try { Object.assign(extra, await fbWatch(G, q, p)); } catch (e) { console.warn('Facebook 觀看秒數抓不到（' + p.id + '）：' + e.message); }
    if (st && st.aud) aud.add(st.aud);
    rows.push({ kind: 'post', platform: 'facebook', item: p.id, date: taipeiDate(Date.parse(p.created_time)), published: p.created_time || '', title: titleOf(p.message), url: p.permalink_url || '',
      type, value: views, extra });
  }
  if (skipped.length) console.warn('⚠ Facebook 有 ' + skipped.length + ' 支貼文抓不到觀看數，先跳過：' + skipped.join('、'));
  const info = await getJson(G + '/' + page.id + '?fields=followers_count,fan_count&' + q, 'Facebook 粉專資料');
  const fans = info.followers_count !== undefined ? info.followers_count : info.fan_count;
  const aRow = fans !== undefined ? [{ kind: 'audience', platform: 'facebook', item: today, date: today, value: fans }] : [];
  // 觀看數全部抓不到（例：權杖少了 read_insights）照樣算失敗，但追蹤人數不用那個權限，讀得到就照寫（2026-12-24：12/19 起追蹤人數跟著停了 5 天）
  if (!rows.length && skipped.length) throw Object.assign(new Error('Facebook 每一支都抓不到觀看數'), { rows: aRow });
  rows.push(...aRow);
  const sum = aud.summary();
  if (sum) rows.push({ kind: 'fbaud', platform: 'facebook', item: today, date: today, value: sum.n, extra: sum });
  return rows;
}

async function morning(page, today) {
  const own = rows => rows.filter(r => r.kind === 'post' || r.kind === 'audience' || r.kind === 'fbaud').map(r => Object.assign(r, { platform: 'facebook-morning' }, r.kind === 'post' ? { type: 'supply' } : {}));
  try { return own(await facebook(page, today)); } catch (e) { throw Object.assign(e, { rows: own(e.rows || []) }); }
}

// 早晨日報的 YouTube 頻道（tool/morning_youtube.js，2026-12-30）：和粉專一樣另外取平台代號，不混進早上五分鐘
const morningYT = async (auth, today) => (await youtube(auth, today)).map(r => Object.assign(r, { platform: 'youtube-morning' }, r.kind === 'post' ? { type: 'supply' } : {}));

// ===== Facebook 觀眾輪廓與互動（2026-12-03，使用者：FB 後台的數據蠻有參考意義的，你可以抓出來嗎）=====
// Graph API 實測（tool 探測 2026-12-03）：年齡性別、地區、國家要從「貼文」的 insights 拿（從影片的 video_insights 拿會回 unknown error）；
// 三個都是「觀看時間」的分布（年齡性別、地區是毫秒，國家是分鐘），所以用來看比例，不是人數。粉專層級的人口統計（page_fans_*）Meta 已經停用
const FB_POST_BASE = 'post_media_view,post_total_media_view_unique,post_clicks_by_type,post_activity_by_action_type';
const FB_POST_AUD = 'post_video_view_time_by_age_bucket_and_gender,post_video_view_time_by_region_id,post_video_view_time_by_country_id';
// insights 原始值：{ name: 數字或物件 }；同名多筆（例：lifetime 和 day）取 lifetime
const rawOf = j => { const o = {}; (j.data || []).forEach(m => { if (o[m.name] !== undefined && m.period !== 'lifetime') return;
  o[m.name] = m.total_value ? m.total_value.value : ((m.values || [])[0] || {}).value; }); return o; };
async function fbPostStats(G, q, id, video) {
  let raw = null;
  for (const metric of video ? [FB_POST_BASE + ',' + FB_POST_AUD, FB_POST_BASE] : [FB_POST_BASE]) {
    try { raw = rawOf(await getJson(G + '/' + id + '/insights?metric=' + metric + '&' + q, 'Facebook 洞察報告')); break; } catch (e) { /* 換下一種 */ }
  }
  if (!raw || raw.post_media_view === undefined) return null;
  const n = v => Number(v) || 0, clicks = raw.post_clicks_by_type || {}, act = raw.post_activity_by_action_type;
  // 互動那一項有回傳、但沒有讚＝真的是 0；整項沒回傳＝不知道，不寫（2026-12-27：寫成 0 會被當成「沒有人按讚」拿去比）
  const extra = Object.assign({ reach: n(raw.post_total_media_view_unique), link: n(clicks['link clicks']) }, act && typeof act === 'object' ? { likes: n(act.like), cm: n(act.comment), sh: n(act.share) } : {});
  const ag = raw.post_video_view_time_by_age_bucket_and_gender, rg = raw.post_video_view_time_by_region_id, ct = raw.post_video_view_time_by_country_id;
  const aud = ag && typeof ag === 'object' ? { ag, rg: rg || {}, ct: ct || {} } : null;
  if (aud) Object.assign(extra, audOf(aud));
  return { views: n(raw.post_media_view), extra, aud };
}
// 一支影片的三個重點：男性占幾 %、55 歲以上占幾 %、台灣以外占幾 %（都以觀看時間算；不知道性別的不算進分母）
function audOf({ ag, ct }) {
  let mf = 0, m = 0, all = 0, o55 = 0;
  for (const [k, v] of Object.entries(ag || {})) { const [g, a] = k.split('.'); all += v; if (g === 'M' || g === 'F') { mf += v; if (g === 'M') m += v; } if (a === '55-64' || a === '65+') o55 += v; }
  const cAll = Object.values(ct || {}).reduce((s, v) => s + v, 0), tw = Object.entries(ct || {}).filter(([k]) => /\(TW\)$/.test(k)).reduce((s, [, v]) => s + v, 0);
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  const o = {}; if (mf) o.male = pct(m, mf); if (all) o.o55 = pct(o55, all); if (cAll) o.abroad = 100 - pct(tw, cAll);
  return o;
}
const AGES = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];
const TW_CITY = { 'New Taipei City': '新北', Taipei: '台北', Taoyuan: '桃園', 'Taoyuan City': '桃園', Taichung: '台中', Tainan: '台南', Kaohsiung: '高雄', Keelung: '基隆', 'Keelung City': '基隆',
  Hsinchu: '新竹縣', 'Hsinchu City': '新竹市', 'Hsinchu County': '新竹縣', Miaoli: '苗栗', Changhua: '彰化', Nantou: '南投', Yunlin: '雲林', Chiayi: '嘉義縣', 'Chiayi City': '嘉義市', 'Chiayi County': '嘉義縣',
  Pingtung: '屏東', Yilan: '宜蘭', Hualien: '花蓮', Taitung: '台東', Penghu: '澎湖', Kinmen: '金門', Lienchiang: '連江' };
const COUNTRY = { TW: '台灣', US: '美國', MY: '馬來西亞', HK: '香港', SG: '新加坡', CA: '加拿大', JP: '日本', TH: '泰國', AU: '澳洲', VN: '越南', CN: '中國', GB: '英國', MO: '澳門', ID: '印尼',
  PH: '菲律賓', NZ: '紐西蘭', DE: '德國', FR: '法國', KR: '南韓', BR: '巴西', NL: '荷蘭', KH: '柬埔寨', MM: '緬甸', IN: '印度', AE: '阿聯' };
const regionName = k => { const [a, b] = String(k).split(' - '); return b === 'Taiwan' ? (TW_CITY[a] || a) : b ? a + '（' + b + '）' : a; };
const countryName = k => { const m = String(k).match(/\(([A-Z]{2})\)$/); return m && COUNTRY[m[1]] ? COUNTRY[m[1]] : String(k).replace(/\s*\([A-Z]{2}\)$/, ''); };
// 最近 14 天每支 Facebook 短影音的觀眾加總（以觀看時間加權）→ 一列 kind fbaud（後台〈曝光〉「誰在看」）
function audAcc() {
  const g = { M: 0, F: 0, U: 0 }, a = {}, r = {}, c = {}; let n = 0;
  const top = (o, name, k) => { const all = Object.values(o).reduce((s, v) => s + v, 0); const m = {};
    for (const [key, v] of Object.entries(o)) { const nm = name(key); m[nm] = (m[nm] || 0) + v; }
    return Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, k).map(([nm, v]) => [nm, Math.round(v / all * 1000) / 10]); };
  return {
    add({ ag, rg, ct }) { n++;
      for (const [k, v] of Object.entries(ag)) { const [gg, age] = k.split('.'); g[gg in g ? gg : 'U'] += v; a[age] = (a[age] || 0) + v; }
      for (const [k, v] of Object.entries(rg)) r[k] = (r[k] || 0) + v;
      for (const [k, v] of Object.entries(ct)) c[k] = (c[k] || 0) + v; },
    summary() {
      const all = g.M + g.F + g.U; if (!n || !all) return null;
      const p = v => Math.round(v / all * 1000) / 10;
      const cAll = Object.values(c).reduce((s, v) => s + v, 0), tw = Object.entries(c).filter(([k]) => /\(TW\)$/.test(k)).reduce((s, [, v]) => s + v, 0);
      const abroad = Object.fromEntries(Object.entries(c).filter(([k]) => !/\(TW\)$/.test(k)));
      return { n, hours: Math.round(all / 3600e3), g: { M: p(g.M), F: p(g.F), U: p(g.U) }, age: Object.fromEntries(AGES.map(k => [k, p(a[k] || 0)])),
        region: top(r, regionName, 8), abroad: cAll ? Math.round((cAll - tw) / cAll * 1000) / 10 : 0, country: top(abroad, countryName, 8).map(([nm, v]) => [nm, Math.round(v * (cAll - tw) / cAll * 10) / 10]) };
    } };
}

// Facebook 短影音：貼文的附件是影片本身（target.id）→ Reels 洞察（blue_reels_play_count、post_video_avg_time_watched 毫秒）＋影片長度（length 秒）。
// 不是 Reels 的舊影片改用一般影片的 total_video_avg_time_watched
async function fbWatch(G, q, p) {
  const vid = ((((p.attachments || {}).data || [])[0] || {}).target || {}).id;
  if (!vid) return {};
  let m;
  try { m = metricsOf(await getJson(G + '/' + vid + '/video_insights?metric=blue_reels_play_count,post_video_avg_time_watched&' + q, 'Facebook Reels 洞察')); }
  catch (e) { const t = metricsOf(await getJson(G + '/' + vid + '/video_insights?metric=total_video_avg_time_watched&' + q, 'Facebook 影片洞察')); m = { post_video_avg_time_watched: t.total_video_avg_time_watched }; }
  // 2026-12-04：順便拿縮圖（picture，後台〈影片〉週曆用；Facebook 的圖片網址過幾天會失效，所以每晚重抓的 14 天內才準）。拿不到縮圖就只拿長度
  let info;
  try { info = await getJson(G + '/' + vid + '?fields=length,picture&' + q, 'Facebook 影片長度'); } catch (e) { info = await getJson(G + '/' + vid + '?fields=length&' + q, 'Facebook 影片長度'); }
  const more = m.blue_reels_play_count != null ? { plays: m.blue_reels_play_count } : {};
  if (/^https:\/\//.test(info.picture || '')) more.thumb = info.picture;
  // 2026-12-03：重播次數、這支影片帶來的新追蹤、留存曲線（post_video_retention_graph：每個點還剩幾 % 的人；實測 10 秒、13.7 秒的影片約一秒一點（13、17 個點），
  // 68.6 秒的影片固定 41 個點平均分在影片長度上，所以要配 len_s 才知道是第幾秒）。拿不到不影響上面的數字
  try {
    const x = await getJson(G + '/' + vid + '/video_insights?metric=fb_reels_replay_count,post_video_followers,post_video_retention_graph&' + q, 'Facebook Reels 洞察');
    const r = rawOf(x);
    if (r.fb_reels_replay_count != null) more.replays = Number(r.fb_reels_replay_count) || 0;
    if (r.post_video_followers != null) more.follows = Number(r.post_video_followers) || 0;
    const g = r.post_video_retention_graph;
    if (g && typeof g === 'object') more.ret = Object.keys(g).map(Number).sort((a, b) => a - b).slice(0, 100).map(k => Math.round(Number(g[k]) * 100));
  } catch (e) { /* 舊影片或非 Reels 沒有這些指標 */ }
  return watchOf(m.post_video_avg_time_watched != null ? m.post_video_avg_time_watched / 1000 : null, Number(info.length) || null, more);
}

async function instagram(acct, today) {
  const G = 'https://graph.facebook.com/v27.0', q = 'access_token=' + encodeURIComponent(acct.token), since = sinceOf(today) * 1000;
  const list = await getJson(G + '/' + acct.id + '/media?fields=id,caption,timestamp,media_type,media_product_type,permalink,thumbnail_url&limit=50&' + q, 'Instagram 貼文列表');
  const rows = [];
  for (const p of (list.data || []).filter(x => Date.parse(x.timestamp) >= since)) {
    const reel = p.media_product_type === 'REELS' || p.media_type === 'VIDEO';
    const m = metricsOf(await getJson(G + '/' + p.id + '/insights?metric=views,reach&' + q, 'Instagram 洞察報告'));
    const extra = { reach: m.reach || 0 };
    if (reel && /^https:\/\//.test(p.thumbnail_url || '')) extra.thumb = p.thumbnail_url;  // 縮圖（2026-12-04，後台〈影片〉）
    if (clipOf(p.caption)) extra.clip = clipOf(p.caption);
    if (slotOf(p.caption)) extra.slot = 'b';
    // Reels 的平均觀看時間（文件沒寫單位；實測是毫秒，超過 600 就當毫秒）和前 3 秒滑走比例（開發中，抓不到就只記平均時間）
    if (reel) for (const metric of ['ig_reels_avg_watch_time,reels_skip_rate', 'ig_reels_avg_watch_time']) {
      try {
        const w = metricsOf(await getJson(G + '/' + p.id + '/insights?metric=' + metric + '&' + q, 'Instagram Reels 洞察'));
        const avg = w.ig_reels_avg_watch_time;
        Object.assign(extra, watchOf(avg == null ? null : avg > 600 ? avg / 1000 : avg, null, w.reels_skip_rate != null ? { skip3: Math.round(w.reels_skip_rate) } : {}));
        break;
      } catch (e) { if (!/,/.test(metric)) console.warn('Instagram 觀看秒數抓不到（' + p.id + '）：' + e.message); }
    }
    rows.push({ kind: 'post', platform: 'instagram', item: p.id, date: taipeiDate(Date.parse(p.timestamp)), published: p.timestamp || '', title: titleOf(p.caption), url: p.permalink || '',
      type: reel ? 'video' : 'post', value: m.views || 0, extra });
  }
  const info = await getJson(G + '/' + acct.id + '?fields=followers_count&' + q, 'Instagram 帳號資料');
  if (info.followers_count !== undefined) rows.push({ kind: 'audience', platform: 'instagram', item: today, date: today, value: info.followers_count });
  return rows;
}

// ---------- 網站（第三階段，2026-11-26）：Cloudflare Web Analytics（2026-11-15 起就在統計，不放 Cookie）----------
// GraphQL rumPageloadEventsAdaptiveGroups：count＝瀏覽次數、sum.visits＝造訪次數（同一個人連續看幾頁算一次）。
// 權杖 CF_ANALYTICS_TOKEN 只有「帳戶分析：讀取」；帳戶編號沿用部署用的 CLOUDFLARE_ACCOUNT_ID。
// 每天的數字用小時分組再換成台北日期；頁面和來源是最近 DAYS 天的合計（每次重算、蓋掉舊的）
// YouTube：上傳的是短影音（type video）；說明有深度訪談標記的是長片（type interview）。訂閱人數設成隱藏時不寫 audience
async function youtube(auth, today) {
  const yt = require('./youtube'), tok = await yt.accessToken(auth), since = sinceOf(today) * 1000;
  const { channel, items } = await yt.recentUploads(tok, 50);
  const recent = items.filter(v => Date.parse(v.published) >= since);
  const st = await yt.stats(tok, recent.map(v => v.id));
  let w = {};
  try { w = await yt.watch(tok, recent.map(v => v.id), taipeiDate(since), today); }
  catch (e) { console.warn('YouTube 觀看秒數抓不到（權杖要有 yt-analytics.readonly，重跑 node tool/youtube.js setup）：' + e.message.slice(0, 160)); }
  const rows = recent.map(v => { const s = st[v.id] || {}, x = w[v.id];
    return { kind: 'post', platform: 'youtube', item: v.id, date: taipeiDate(Date.parse(v.published)), published: v.published || '', title: titleOf(v.title), url: 'https://www.youtube.com/' + (isInterview(v.description) ? 'watch?v=' : 'shorts/') + v.id,
      type: isInterview(v.description) ? 'interview' : 'video', value: s.views || 0, extra: Object.assign({ likes: s.likes || 0, comments: s.comments || 0, thumb: 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg' }, clipOf(v.description) ? { clip: clipOf(v.description) } : {}, slotOf(v.description) ? { slot: 'b' } : {}, x ? Object.assign(watchOf(x.avg_s, s.len), { pct: Math.round(x.pct) }) : (s.len ? { len_s: s.len } : {})) }; });
  if (channel.subscribers !== null) rows.push({ kind: 'audience', platform: 'youtube', item: today, date: today, value: channel.subscribers });
  if (items.length) try { const from = new Date(Date.parse(today + 'T00:00:00Z') - 28 * 864e5).toISOString().slice(0, 10), x = ytAud(await yt.audience(tok, from, today)); if (x) rows.push({ kind: 'ytaud', platform: 'youtube', item: today, date: today, value: x.views, extra: Object.assign({ from }, x) }); }
  catch (e) { console.warn('YouTube 觀眾抓不到：' + e.message.slice(0, 160)); }
  return rows;
}
// 觀眾 → 和 Facebook 的 fbaud 同一種欄位（g、age、country、abroad），另外多 subs＝訂閱者占觀看時間 %。最近 28 天；人太少時沒有年齡性別（age 是 null）
function ytAud({ ag, ct, sub }) {
  const r1 = v => Math.round(v * 10) / 10, sum = a => a.reduce((s, r) => s + Number(r[r.length - 1] || 0), 0), views = sum(ct), mins = sum(sub), all = sum(ag);
  if (!views) return null;
  const pick = f => r1(sum(ag.filter(f)) / all * 100), AGE = a => String(a).replace(/^age/, '').replace(/-$/, '+');
  return { views, age: all ? Object.fromEntries(AGES.map(k => [k, pick(r => AGE(r[0]) === k)])) : null, g: all ? { M: pick(r => r[1] === 'male'), F: pick(r => r[1] === 'female'), U: pick(r => r[1] !== 'male' && r[1] !== 'female') } : null,
    abroad: r1(sum(ct.filter(r => r[0] !== 'TW')) / views * 100), country: ct.filter(r => r[0] !== 'TW' && r[0] !== 'ZZ').slice(0, 8).map(r => [COUNTRY[r[0]] || r[0], r1(r[1] / views * 100)]),
    subs: mins ? r1(sum(sub.filter(r => r[0] === 'SUBSCRIBED')) / mins * 100) : null };
}

const SITE_HOST = 'fiveminute.today';
async function cfQuery(token, query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  let j = null; try { j = await r.json(); } catch (e) { /* 不是 JSON */ }
  if (!r.ok || !j || (j.errors && j.errors.length)) throw new Error('Cloudflare ' + r.status + ' ' + ((j && j.errors && j.errors.map(e => e.message).join('; ')) || '').slice(0, 200));
  return j.data;
}
// 頁面路徑 → 給人看的名稱；item 只能有英數字和 . : - _，所以路徑另外放 title
const pathItem = p => (String(p).replace(/[^\w.:-]+/g, '_').replace(/^_+|_+$/g, '') || 'home').slice(0, 40);
async function site(token, account, today) {
  const since = new Date(Date.parse(today + 'T00:00:00+08:00') - DAYS * 86400e3).toISOString();
  const until = new Date(Date.parse(today + 'T00:00:00+08:00') + 86400e3).toISOString();
  // 不算後台（/admin/，自己開的）；Cloudflare 的數字是抽樣估算，所以多半是 10 的倍數
  const f = '{ datetime_geq: $since, datetime_lt: $until, requestHost: "' + SITE_HOST + '", requestPath_notlike: "/admin%" }';
  const d = await cfQuery(token, `query($acct: String!, $since: Time!, $until: Time!) { viewer { accounts(filter: { accountTag: $acct }) {
    hours: rumPageloadEventsAdaptiveGroups(limit: 2000, filter: ${f}) { count sum { visits } dimensions { datetimeHour } }
    pages: rumPageloadEventsAdaptiveGroups(limit: 30, filter: ${f}, orderBy: [count_DESC]) { count sum { visits } dimensions { requestPath } }
    refs: rumPageloadEventsAdaptiveGroups(limit: 20, filter: ${f}, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { refererHost } }
  } } }`, { acct: account, since, until });
  const a = ((d && d.viewer && d.viewer.accounts) || [])[0];
  if (!a) throw new Error('Cloudflare 沒有回傳這個帳戶的資料（CLOUDFLARE_ACCOUNT_ID 對嗎？）');
  const days = {};
  for (const h of a.hours || []) {
    const day = taipeiDate(Date.parse(h.dimensions.datetimeHour));
    const x = days[day] = days[day] || { visits: 0, views: 0 };
    x.visits += (h.sum && h.sum.visits) || 0; x.views += h.count || 0;
  }
  const rows = Object.entries(days).map(([day, x]) => ({ kind: 'visits', platform: 'site', item: day, date: day, value: x.visits, extra: { views: x.views } }));
  for (const p of a.pages || []) rows.push({ kind: 'page', platform: 'site', item: pathItem(p.dimensions.requestPath), date: today, title: String(p.dimensions.requestPath || '/').slice(0, 200),
    url: 'https://' + SITE_HOST + (p.dimensions.requestPath || '/'), value: p.count || 0, extra: { visits: (p.sum && p.sum.visits) || 0 } });
  for (const x of a.refs || []) { const host = String(x.dimensions.refererHost || '');
    if (host === SITE_HOST || /cloudflareaccess\.com$/.test(host)) continue;  // 站內換頁、後台登入不算來源
    rows.push({ kind: 'ref', platform: 'site', item: pathItem(host || 'direct'), date: today, title: host || '', value: (x.sum && x.sum.visits) || 0, extra: { views: x.count || 0 } }); }
  return rows;
}

async function main() {
  const dry = process.argv.includes('--dry');
  const today = taipeiDate(Date.now());
  const rows = [], problems = [];
  // 停發的平台（rules.js 的 SOCIAL_STOP：Telegram 頻道、Threads、Instagram）不再抓（使用者 2026-12-30：「用不到的也可以關一關」）；要恢復發文，那邊改了這裡就會跟著抓
  const off = require('../site/admin/rules.js').socialStopped;
  const tryOne = async (platform, fn) => {
    if (off(platform, today)) return console.log(platform + '：停發了，不抓');
    const status = (ok, why) => ({ kind: 'status', platform, item: today, date: today, title: why || '', value: ok ? 1 : 0 });
    try { const r = await fn(); rows.push(...r, status(true)); console.log(platform + '：' + r.length + ' 筆'); }
    catch (e) { problems.push(platform); console.warn('⚠ ' + platform + ' 抓不到：' + e.message); rows.push(...(e.rows || []), status(false, String(e.message).slice(0, 200))); }
  };
  for (const [platform, ch] of Object.entries(CHANNELS)) await tryOne(platform, () => telegram(platform, ch, today));
  if (process.env.LINE_CHANNEL_ACCESS_TOKEN) await tryOne('line', () => line(process.env.LINE_CHANNEL_ACCESS_TOKEN, today));
  else console.log('line：沒有 LINE_CHANNEL_ACCESS_TOKEN，跳過');
  const thToken = require('./threads').loadToken(process.env);
  if (thToken) await tryOne('threads', () => threads(thToken, today)); else console.log('threads：沒有權杖，跳過');
  const page = require('./facebook').loadPage(process.env), ig = require('./instagram').loadAccount(process.env);
  if (page) await tryOne('facebook', () => facebook(page, today)); else console.log('facebook：沒有粉專權杖，跳過');
  if (ig) await tryOne('instagram', () => instagram(ig, today)); else console.log('instagram：還沒設定，跳過');
  // 早晨日報粉專（2026-12-30 起一天一支動畫）：平台代號另外取，Apps Script 放在 adminReach 的 morning，不混進早上五分鐘的觀看、追蹤和學習紀錄
  const mp = require('./facebook').loadStored(process.env, require('./facebook').MORNING_STORE);
  if (mp) await tryOne('facebook-morning', () => morning(mp, today)); else console.log('facebook-morning：沒有粉專權杖，跳過');
  const my = require('./morning_youtube').load(process.env);
  if (my) await tryOne('youtube-morning', () => morningYT(my, today)); else console.log('youtube-morning：還沒授權，跳過');
  const ytAuth = require('./youtube').loadAuth(process.env);
  if (ytAuth) await tryOne('youtube', () => youtube(ytAuth, today)); else console.log('youtube：還沒設定，跳過');
  if (process.env.CF_ANALYTICS_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID) await tryOne('site', () => site(process.env.CF_ANALYTICS_TOKEN, process.env.CLOUDFLARE_ACCOUNT_ID, today));
  else console.log('site：沒有 CF_ANALYTICS_TOKEN，跳過');

  stamp(rows);
  // 學習紀錄（tool/learning.js snapshot）要每則貼文這次的觀看數和發出時間，還有各平台追蹤人數（audience，FB 追蹤人數是北極星；2026-12-05 修：之前只留 post，追蹤人數停在 11/30）：reach.yml 設 REACH_OUT，另外存一份
  if (process.env.REACH_OUT) require('fs').writeFileSync(process.env.REACH_OUT, JSON.stringify({ fetched_at: new Date().toISOString(), rows: rows.filter(r => (r.kind === 'post' || r.kind === 'audience') && !/-morning$/.test(r.platform)) }));
  if (dry) { console.log(JSON.stringify(rows, null, 1)); return; }
  if (!process.env.SEND_API_KEY) throw new Error('沒有 SEND_API_KEY，寫不進試算表（只看資料用 --dry）');
  const res = await fetch(APP_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
    body: JSON.stringify({ key: process.env.SEND_API_KEY, api: 'reachLog', rows }),
  });
  const j = JSON.parse(await res.text());
  if (!j.ok) throw new Error('寫入曝光紀錄失敗：' + j.error);
  console.log('已寫入曝光紀錄：新增 ' + j.added + ' 筆、更新 ' + j.updated + ' 筆');
  const tried = new Set(rows.filter(r => r.kind === 'status').map(r => r.platform)).size;
  if (problems.length === tried) throw new Error('每個平台都抓不到：' + problems.join('、'));
}

if (require.main === module) main().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
// 每則貼文的發出時間（台北 HH:MM）放進 extra.t：試算表沒有發出時間這一欄，後台〈影片〉週曆要排先後（2026-12-04）
function stamp(rows) {
  for (const r of rows) { if (r.kind !== 'post' || !r.published) continue; const t = Date.parse(r.published); if (!isFinite(t)) continue;
    r.extra = Object.assign({}, r.extra || {}, { t: new Date(t + 8 * 3600e3).toISOString().slice(11, 16) }); }
  return rows;
}
module.exports = { ytAud, facebook, morning, stamp, parseTelegram, count, uname, titleOf, metricsOf, youtube, watchOf, fbWatch, clipOf, slotOf, rawOf, fbPostStats, audOf, audAcc };
