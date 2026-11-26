// 曝光數字：每天抓一次各平台的觀看數和追蹤人數，寫進 Apps Script 試算表「曝光紀錄」，後台「曝光」分頁讀它。見 docs/reach.md。
//
// 目前接上的（第一階段，不用另外開權限）：
//   Telegram 中文、英文頻道：公開網頁 https://t.me/s/<頻道> 上每則貼文的觀看數、頻道人數（不用權杖）
//   LINE 官方帳號：好友數、封鎖數（GET /v2/bot/insight/followers）、那天送出的訊息則數（GET /v2/bot/insight/message/delivery）
// 還沒接上：Threads、Facebook、Instagram（要先開讀取洞察報告的權限）、網站（要先開 Cloudflare 網站分析）
//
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
    kind: 'post', platform, item: String(x.id), date: x.date, title: x.title, url: 'https://t.me/' + channel + '/' + x.id, type: x.type, value: x.views,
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

async function main() {
  const dry = process.argv.includes('--dry');
  const today = taipeiDate(Date.now());
  const rows = [], problems = [];
  const tryOne = async (platform, fn) => {
    const status = (ok, why) => ({ kind: 'status', platform, item: today, date: today, title: why || '', value: ok ? 1 : 0 });
    try { const r = await fn(); rows.push(...r, status(true)); console.log(platform + '：' + r.length + ' 筆'); }
    catch (e) { problems.push(platform); console.warn('⚠ ' + platform + ' 抓不到：' + e.message); rows.push(status(false, String(e.message).slice(0, 200))); }
  };
  for (const [platform, ch] of Object.entries(CHANNELS)) await tryOne(platform, () => telegram(platform, ch, today));
  if (process.env.LINE_CHANNEL_ACCESS_TOKEN) await tryOne('line', () => line(process.env.LINE_CHANNEL_ACCESS_TOKEN, today));
  else console.log('line：沒有 LINE_CHANNEL_ACCESS_TOKEN，跳過');

  if (dry) { console.log(JSON.stringify(rows, null, 1)); return; }
  if (!process.env.SEND_API_KEY) throw new Error('沒有 SEND_API_KEY，寫不進試算表（只看資料用 --dry）');
  const res = await fetch(APP_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
    body: JSON.stringify({ key: process.env.SEND_API_KEY, api: 'reachLog', rows }),
  });
  const j = JSON.parse(await res.text());
  if (!j.ok) throw new Error('寫入曝光紀錄失敗：' + j.error);
  console.log('已寫入曝光紀錄：新增 ' + j.added + ' 筆、更新 ' + j.updated + ' 筆');
  const tried = Object.keys(CHANNELS).length + (process.env.LINE_CHANNEL_ACCESS_TOKEN ? 1 : 0);
  if (problems.length === tried) throw new Error('每個平台都抓不到：' + problems.join('、'));
}

if (require.main === module) main().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
module.exports = { parseTelegram, count, uname };
