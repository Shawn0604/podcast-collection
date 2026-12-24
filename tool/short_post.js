// 每日短影音發文：把 short.yml 做好、放上 https://fiveminute-shorts.pages.dev/日期.mp4 的影片，
// 貼到 Threads、Facebook 粉專、Instagram Reels、Telegram 中文頻道、YouTube Shorts（2026-12-02 起，設定好 YOUTUBE_* 才發，見 docs/youtube.md）。和每天的圖片貼文分開，是當天的第二則貼文。
// 英文版（issues/日期/en/short.json，"lang": "en"）：影片是 日期-en.mp4，貼到同一組 Threads、Facebook、Instagram 帳號（使用者 2026-11-23：同帳號），
//   Telegram 貼英文頻道（TELEGRAM_CHANNEL）。貼文開頭「FiveMinute Daily | Short | Nov 23 (Mon)」，和中文版分開判斷有沒有貼過。
//   發文時間由 Apps Script waveTick 控制（紐約早上 8 點，見 docs/shorts.md），不是稿子推上來就發。
// - 影片要公開網址才發得了（Threads、Instagram 只收網址）：先等網址讀得到，最多等 6 分鐘。
// - 不重複貼：Threads、Facebook、Instagram 發之前先讀最近的貼文，開頭是「早上五分鐘｜短影音｜M/D」就跳過。
//   Telegram 沒辦法查舊訊息：改查後台社群紀錄，今天這個頻道已經貼成功就跳過（讀不到紀錄就照貼）。
// - Facebook、Threads 的說明文字連到短影音落地頁 /v/日期/（影片重點＋訂閱框），Facebook 影片下面再由粉專留言放同一個連結
//   （使用者 2026-11-27：FB 觀看多，但到訂閱的路太長）。落地頁還沒上線就改連當期網頁；留言失敗不算發文失敗。
// - 一個平台失敗不影響其他平台；最後有任何失敗就 exit 1（GitHub 會寄通知），並寫進後台社群紀錄。
// - 帳號、權杖沿用每天圖片貼文的設定（tool/threads.js、tool/facebook.js、tool/instagram.js、TELEGRAM_*），不用另外設定。
// - 短版（2026-12-02，使用者：先專注短影音、提高曝光）：`clip 1|2|3` 發當天中文影片的第 1／2／3 支短版（tool/explainer/clips.py 做的 日期-c1.mp4），
//   只發 Facebook、Instagram、YouTube（Threads 影片觀看太低、Telegram 不打擾訂閱的人）。刊頭「早上五分鐘・精華 1｜12/2（三）」和主影片分開判斷貼過沒。
//   .github/workflows/clips.yml 依 Apps Script waveTick 的時段發（台北一大早 3、4、5 點（昨天傍晚那支的精華 6、7、8）、9 點起（早上那支的精華 1），下午 3 點起：15 點精華 2、16 點精華 3、17 點精華 4、傍晚那支完整版發出後一小時精華 5；2026-12-06 起每支 4 段）
// - 傍晚那支（2026-12-03，使用者：一天 2+6，「1+3 1+3」）：issues/日期/b/short.json（"slot": "b"），影片 日期-b.mp4、精華 日期-b-c1..4.mp4，
//   台北 17 點起（稿子推上來後）由 Apps Script 觸發發到 Threads、Facebook、Instagram、YouTube（不發 Telegram：不打擾訂閱的人一天兩次）。
//   刊頭「早上五分鐘｜短影音 2｜M/D（週）」和早上那支互不包含；精華編號接著排（精華 5–8；12/5 以前每支 3 段、4–6），刊頭也不會和早上的精華混
// 見 docs/shorts.md。用法：node tool/short_post.js issues/日期[/en|/b] [preview|check|clip 1..6]
'use strict';
const fs = require('fs');
const path = require('path');
const th = require('./threads');
const fb = require('./facebook');
const ig = require('./instagram');
const yt = require('./youtube');
const { enPaused, socialStopped, clipsStopped } = require('../site/admin/rules.js');  // 英文短影音暫停哪些平台、哪幾天（2026-12-02 起兩週，見 rules.js SHORT_EN_PAUSE）
const { logSocial, socialPosted } = require('./social_log');

const SITE = 'https://fiveminute.today';
const BASE = process.env.SHORTS_BASE || 'https://fiveminute-shorts.pages.dev';
const CLIP_PER = 4;  // 每支主影片的精華段數（2026-12-06 起，和 tool/explainer/clips.py N、apps-script/Code.gs CLIP_PER 一致）
const GRAPH = 'https://graph.facebook.com/v27.0';
const THREADS = 'https://graph.threads.com/v1.0';
const WD = '日一二三四五六';
const TAGS = '#早上五分鐘 #財經新聞 #台股 #美股 #新聞解說';
const TAGS_EN = '#FiveMinuteDaily #Taiwan #TSMC #Markets #NewsExplained';
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const DOW_EN = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
// 後台社群紀錄的 platform 名稱（Apps Script SOCIAL_PLATFORMS 要收得下，tool/test_code_gs.js 會比對）
const PLATFORMS = {
  zh: { threads: 'threads-video', facebook: 'facebook-video', instagram: 'instagram-reels', telegram: 'telegram-zh-video', youtube: 'youtube-shorts' },
  clip: { facebook: 'facebook-clip', instagram: 'instagram-clip', youtube: 'youtube-clip' },  // 中文短版（每天八支寫同一個 key，後台看最新一次）
  b: { threads: 'threads-video-b', facebook: 'facebook-video-b', instagram: 'instagram-reels-b', youtube: 'youtube-shorts-b' },  // 傍晚那支（2026-12-03），沒有 Telegram
  en: { threads: 'threads-video-en', facebook: 'facebook-video-en', instagram: 'instagram-reels-en', telegram: 'telegram-en-video', youtube: 'youtube-shorts-en' },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isEn = short => short.lang === 'en';
const isB = short => !isEn(short) && short.slot === 'b';  // 傍晚那支中文影片（issues/日期/b/short.json）
const sufOf = short => isEn(short) ? '-en' : isB(short) ? '-b' : '';  // 網址上的檔名：日期.mp4／日期-en.mp4／日期-b.mp4
const vPath = short => (isEn(short) ? '/en' : '') + '/v/' + short.date + '/' + (isB(short) ? 'b/' : '');  // 落地頁

// 貼文開頭：用來判斷今天貼過沒，中英文各自一個
function headOf(short) {
  const date = short.date, dow = new Date(date + 'T12:00:00+08:00').getUTCDay();
  if (isEn(short)) return 'FiveMinute Daily | Short | ' + MON[Number(date.slice(5, 7)) - 1] + ' ' + Number(date.slice(8, 10)) + ' (' + DOW_EN[dow] + ')';
  // 深度解說（2026-12-12，tool/post_long.js）：刊頭不能包含「早上五分鐘｜短影音」，不然會跟同一天的短影音互相當成貼過
  if (short.series === '深度解說') return '早上五分鐘｜深度解說｜' + Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10)) + '（' + WD[dow] + '）';
  return '早上五分鐘｜短影音' + (isB(short) ? ' 2' : '') + '｜' + Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10)) + '（' + WD[dow] + '）';
}
// 短版的刊頭：不能包含主影片的刊頭（「早上五分鐘｜短影音｜…」），不然主影片重跑時會以為貼過了
function clipHead(short, n) {
  const date = short.date, dow = new Date(date + 'T12:00:00+08:00').getUTCDay();
  return '早上五分鐘・精華 ' + n + '｜' + Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10)) + '（' + WD[dow] + '）';
}
// 短版的說明文字：這一段的重點（標題）→ 主影片的標題當背景 → 去哪裡看完整版 → 標籤 → 免責聲明＋刊頭
// n＝當天的精華編號（早上那支 1–4、傍晚那支 5–8）；沒給就用 clip.n
function clipCaption(short, clip, platform, n) {
  // 獨立短片用自己那一支的 tags（2026-12-24 修：12/19 起這句註解把後半行程式吃掉，標籤變成「早上五分鐘,景碩」沒有 #）
  const tags = ['早上五分鐘'].concat((clip.solo ? clip.tags : short.tags) || []).map(t => '#' + String(t).replace(/^#/, '')).join(' ');
  // 傍晚那支的精華 6、7、8 隔天一大早（3、4、5 點）才發（2026-12-03）：那時要說「昨天傍晚」
  const day = short.date < new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) ? '昨天' : '今天';
  const where = platform === 'facebook' ? '完整解說在粉專' + day + (isB(short) ? '傍晚' : '早上') + '的影片，連結在留言' : '完整解說與免費訂閱：' + SITE;
  // 2026-12-16 使用者「都做」（FB 追蹤成長清單 1）：追蹤放第一行（Reels 全螢幕只露出前一兩行）；精華的觀眾幾乎都是陌生人，
  // 只給「追蹤」一個行動，不再寫「留言訂閱」（主影片照舊寫）
  // 2026-12-17 起回到 12/03 的寫法（使用者 2026-12-16：回到流量最好時的設定）：沒有追蹤句，「完整解說在粉專…的影片」
  if (clip.solo) return [clip.title, clip.caption, '每天早上的完整解說在「早上五分鐘」粉專', tags, DISCLAIMER.zh + '\n' + clipHead(short, n || clip.n)].filter(Boolean).join('\n\n');  // 傍晚獨立短片（2026-12-19）：沒有完整版
  if (reverted(short)) return [clip.title, day + '的主題：' + short.title, '完整解說在粉專' + day + (isB(short) ? '傍晚' : '早上') + '的影片', tags, DISCLAIMER.zh + '\n' + clipHead(short, n || clip.n)].join('\n\n');
  return [followOf(platform, false), clip.title, day + '的主題：' + short.title, where, tags, DISCLAIMER.zh + '\n' + clipHead(short, n || clip.n)].filter(Boolean).join('\n\n');
}
const linkOf = (short, src) => SITE + (isEn(short) ? '/en' : '') + '/issues/' + short.date + '/?src=' + src + (isEn(short) ? '_en' : '');
// 短影音落地頁 /v/日期/（英文 /en/v/日期/，tool/short_pages.js 在部署網站時做）：影片的重點＋訂閱框，看完影片的人一點就能訂閱。
// 發文前 main() 先確認落地頁已經上線（short.landing），還沒上線就退回當期網頁，貼文照發（使用者 2026-11-19：無論如何都要發文）
const landingOf = (short, src) => SITE + vPath(short) + '?src=' + src + (isEn(short) ? '_en' : '');
const videoOf = short => BASE + '/' + short.date + sufOf(short) + '.mp4';
// 貼文說明文字（使用者 2026-11-27，學「晶思 Chip Think」）：標題 → 一篇小短文（short.json 的 caption，最後問觀眾一句）→ 標籤 → 免責聲明＋刊頭。
// - Facebook 不放連結：訂閱連結只放在粉專自己的留言（facebookComment）
// - Threads 沒有自動留言，最後一段放落地頁連結；Threads 上限 500 字，放不下先拿掉標籤，再只留短文最後一段（問句）
// - Instagram 說明文字的網址不能點，照舊寫網站網址（使用者 2026-11-16）；YouTube Shorts 說明的網址也不能點，寫法同 Instagram
// - 刊頭「早上五分鐘｜短影音｜M/D（週）」放最後一行，判斷貼過沒用「包含」刊頭（舊貼文刊頭在第一行，一樣認得）
// 稿子沒有 caption（舊稿子）就用下面 legacyCaption 的舊格式
const DISCLAIMER = { zh: '資訊整理，不構成投資建議', en: 'For information only, not investment advice.' };
// 留言「訂閱」就私訊連結（2026-12-03，使用者在 Meta 商業套件設好「留言以傳送訊息」：關鍵字 訂閱／我要訂閱，私訊 /go/line?src=fb_dm）
// 看完影片的人習慣留言、不習慣點留言裡的連結，所以 FB 的說明文字與訂閱留言都寫這一句；說明文字仍然不放連結（第 44 條）
const ASK_DM = '想每天早上免費收到這樣的整理，在下面留言「訂閱」，Messenger 會收到訂閱連結';
// 追蹤提示（2026-12-03 成長清單 G-2026-12-03-1，使用者：要自己列清單、不斷增加追蹤）：FB 的追蹤幾乎都來自短影音，
// 陌生人看完不會自己按追蹤，要明確說一句「按追蹤會得到什麼」。只放中文 Facebook、Instagram（兩邊都叫「追蹤」）；不要求按讚、分享、留言（Meta 的互動誘餌規則）
// 2026-12-16 起放在 FB／IG 說明文字的第一行（Reels 全螢幕時說明文字收起來，只看得到第一行），並寫明是「跟錢有關」的事
const FOLLOW = fb.FOLLOW;  // '按「追蹤」，每天陪你看懂一件跟錢有關的事'
const followOf = (platform, en) => !en && (platform === 'facebook' || platform === 'instagram') ? FOLLOW : '';
// 2026-12-17 起短影音回到 12/03 的設定（使用者 2026-12-16：「維持之前那個最好流量的 reels 設定，全部都維持一樣」；tool/check_short.js REVERT_FROM 同一天）：
// 說明文字照 12/03 早上那時：標題 → 短文 → 標籤 → 免責聲明＋刊頭，沒有追蹤句、沒有「留言訂閱」；精華留言照舊放訂閱連結
const REVERT_FROM = '2026-12-17';
const reverted = short => !isEn(short) && String(short.date || '') >= REVERT_FROM;
const THREADS_MAX = 500;
function captionOf(short, platform) {
  if (!short.caption) return legacyCaption(short, platform);
  const en = isEn(short);
  const go = short.landing === false ? linkOf(short, platform + '_short') : landingOf(short, platform + '_short');
  const tags = [en ? 'FiveMinuteDaily' : '早上五分鐘'].concat(short.tags || []).map(t => '#' + String(t).replace(/^#/, '')).join(' ');
  const tail = DISCLAIMER[en ? 'en' : 'zh'] + '\n' + headOf(short);
  let body = String(short.caption).trim();
  const extra = platform === 'threads' ? (en ? 'Get one story like this free every morning: ' : '免費訂閱，每天早上陪你看懂一件事：') + go
    : platform === 'instagram' || platform === 'youtube' ? (en ? 'Free daily brief: ' + SITE + '/en' : '完整內容與免費訂閱：' + SITE)
    : platform === 'facebook' && !en && !reverted(short) ? ASK_DM : '';
  const build = withTags => [reverted(short) ? '' : followOf(platform, en), short.title, body, extra, withTags ? tags : '', tail].filter(Boolean).join('\n\n');
  if (platform !== 'threads' || build(true).length <= THREADS_MAX) return build(true);
  if (build(false).length <= THREADS_MAX) return build(false);
  // 還是太長：只留最後一段（問觀眾的那句），影片本身就是前面的內容
  body = body.split(/\n\s*\n/).pop().trim();
  if (build(false).length <= THREADS_MAX) return build(false);
  body = body.slice(0, Math.max(0, body.length - (build(false).length - THREADS_MAX) - 1)) + '…';
  return build(false);
}
const posted = (text, short) => String(text || '').includes(headOf(short));
// 舊格式（稿子沒有 caption）：刊頭＋標題＋連結
function legacyCaption(short, platform) {
  const head = headOf(short) + '\n' + short.title + '\n\n';
  const go = short.landing === false ? linkOf(short, platform + '_short') : landingOf(short, platform + '_short');
  if (platform === 'facebook') return head.trim(); // Facebook 不放連結，連結在留言
  if (isEn(short)) {
    if (platform === 'instagram' || platform === 'youtube') return head + 'Full issue and free subscription: ' + SITE + '/en\n\n' + TAGS_EN;
    return head + (short.landing === false ? 'Full issue: ' : 'Get one story like this free every morning: ') + go;
  }
  if (platform === 'instagram' || platform === 'youtube') return head + '完整內容與免費訂閱：' + SITE + '\n\n' + TAGS;
  return head + (short.landing === false ? '當天完整內容：' : '用 LINE 或 Email 免費訂閱，每天早上陪你看懂一件事：') + go;
}
// Facebook 影片下面由粉專自己留言放訂閱連結（Reels 全螢幕播放時說明文字會收起來，留言區比較容易看到）
// 中文（2026-12-03，使用者同意「先做 A、B1、C」）：從影片到訂閱原本要 5 步，而且「加 LINE＋投資」正是警方說的詐騙樣子。
// 連結改成 /go/line（functions/go/line.js）：點了直接打開 LINE 加好友（加好友就完成訂閱），並先講清楚我們不做什麼
const goLineOf = (short, src) => SITE + '/go/line?src=' + src + '&v=' + short.date + (isB(short) ? 'b' : '');
function commentOf(short, src) {
  src = src || 'facebook_comment';
  if (isEn(short)) return 'Want one story like this every morning? It\'s free: ' + (short.landing === false ? linkOf(short, src) : landingOf(short, src));
  return '想每天早上收到這樣的整理？點這個連結加 LINE 好友，就完成免費訂閱：' + goLineOf(short, src)
    + '\n\n連結點不開的話，在這裡留言「訂閱」，Messenger 會收到同一個連結'
    + '\n\n只有財經新聞整理：不報明牌、不收費、不拉群組，也不會私訊叫你投資或匯款';
}
// 落地頁上線了沒：short.json 推上來就會部署網站（site.yml），通常比影片先好；最多等 tries 次、每次隔 30 秒，還是沒有就回 false，貼文改連當期網頁
async function landingReady(short, tries) {
  for (let i = 0; i < (tries || 1); i++) {
    try { const r = await fetch(SITE + vPath(short), { method: 'HEAD' }); if (r.ok) return true; } catch (e) { /* 再等 */ }
    if (i < (tries || 1) - 1) await sleep(30000);
  }
  return false;
}

async function call(method, url, params, name) {
  const body = new URLSearchParams(params);
  const res = method === 'GET' || method === 'DELETE' ? await fetch(url + '?' + body, { method }) : await fetch(url, { method: 'POST', body });
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!res.ok || !j || j.error) throw new Error(name + ' ' + new URL(url).pathname + ' ' + res.status + ' ' + ((j && j.error && j.error.message) || ''));
  return j;
}

// 影片網址讀得到才回傳；等不到丟錯。
// 網址專案找不到檔案時也回 200、而且 _headers 讓 .mp4 一律標成 video/mp4（內容其實是首頁），
// 所以讀開頭幾個 byte，確認是真的 MP4（第 4–8 byte 是 ftyp）
async function isMp4(url) {
  const r = await fetch(url);
  if (!r.ok || !r.body) return false;
  const reader = r.body.getReader();
  let buf = Buffer.alloc(0);
  while (buf.length < 12) { const { value, done } = await reader.read(); if (done) break; buf = Buffer.concat([buf, Buffer.from(value)]); }
  reader.cancel().catch(() => {});
  return buf.length >= 12 && buf.toString('latin1', 4, 8) === 'ftyp';
}
async function waitVideo(url, tries, gap) {
  for (let i = 0; i < tries; i++) {
    try {
      if (await isMp4(url)) return url;
    } catch (e) { /* 再等 */ }
    if (i < tries - 1) await sleep(gap);
  }
  throw new Error('影片網址一直讀不到：' + url);
}

// ---------- 各平台 ----------
async function threadsVideo(short, url, token) {
  const me = await call('GET', THREADS + '/me', { fields: 'id', access_token: token }, 'Threads');
  const recent = await call('GET', THREADS + '/' + me.id + '/threads', { fields: 'text', limit: '15', access_token: token }, 'Threads');
  if ((recent.data || []).some(p => posted(p.text, short))) return 'skipped';
  const box = await call('POST', THREADS + '/' + me.id + '/threads', { media_type: 'VIDEO', video_url: url, text: captionOf(short, 'threads'), is_made_with_ai: 'true', access_token: token }, 'Threads');
  for (let i = 0; i < 30; i++) { // 影片處理比圖片久，最多等 5 分鐘
    await sleep(10000);
    const s = await call('GET', THREADS + '/' + box.id, { fields: 'status,error_message', access_token: token }, 'Threads');
    if (s.status === 'FINISHED') break;
    if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error('Threads 處理影片失敗：' + (s.error_message || s.status));
    if (i === 29) throw new Error('Threads 5 分鐘還沒處理完影片');
  }
  await call('POST', THREADS + '/' + me.id + '/threads_publish', { creation_id: box.id, access_token: token }, 'Threads');
  return 'posted';
}

// c：短版（clip）時傳 { head, caption: platform => 文字, title }，沒有就是主影片
const headIs = (text, short, c) => c ? String(text || '').includes(c.head) : posted(text, short);
// 2026-12-12 起先用 Reels 專用上傳（/video_reels）：舊的 /videos 上傳，Facebook 每支都自動多發一則 0 人看的限時動態
// （粉專的「一律將貼文分享到限時動態」是關的也一樣；從 IG 同步過來的 Reel 就沒有）。Reels 上傳失敗就退回 /videos，影片照發。
async function facebookReel(page, url, title, description) {
  const st = await call('POST', GRAPH + '/' + page.id + '/video_reels', { upload_phase: 'start', access_token: page.token }, 'Facebook Reels');
  const r = await fetch('https://rupload.facebook.com/video-upload/v27.0/' + st.video_id, { method: 'POST', headers: { Authorization: 'OAuth ' + page.token, file_url: url } });
  const up = await r.json().catch(() => null);
  if (!r.ok || !up || !up.success) throw new Error('Facebook Reels 上傳 ' + r.status + ' ' + ((up && up.debug_info && up.debug_info.message) || (up && up.error && up.error.message) || ''));
  // 等 Facebook 抓完檔案再發布（finish 太早會回「影片還在上傳」）
  for (let i = 0; i < 20; i++) {
    const s = await call('GET', GRAPH + '/' + st.video_id, { fields: 'status', access_token: page.token }, 'Facebook Reels').catch(() => null);
    const u = s && s.status && s.status.uploading_phase;
    if (u && u.status === 'error') throw new Error('Facebook Reels 抓不到影片檔');
    if (u && u.status === 'complete') break;
    await sleep(6000);
  }
  await call('POST', GRAPH + '/' + page.id + '/video_reels', { upload_phase: 'finish', video_id: st.video_id, video_state: 'PUBLISHED', title, description, access_token: page.token }, 'Facebook Reels');
  // 發布是背景處理：明確失敗才丟錯（退回 /videos）；等太久還在處理就當作發了，不重複貼
  for (let i = 0; i < 20; i++) {
    await sleep(9000);
    const s = await call('GET', GRAPH + '/' + st.video_id, { fields: 'status', access_token: page.token }, 'Facebook Reels').catch(() => null);
    const v = s && s.status;
    if (!v) continue;
    if (v.video_status === 'error' || (v.processing_phase && v.processing_phase.status === 'error') || (v.publishing_phase && v.publishing_phase.status === 'error')) throw new Error('Facebook Reels 處理失敗：' + JSON.stringify(v).slice(0, 200));
    if (v.publishing_phase && v.publishing_phase.status === 'complete') break;
  }
  return st.video_id;
}

// FB 縮圖（使用者 2026-12-12 核可，學價值股雷達）：影片網址旁邊的 日期[-b][-cN]-cover.jpg（tool/explainer/cover.js 出片時做的）
// 上傳成這支影片的縮圖。沒有縮圖檔、或 Facebook 不收，都只寫一行提醒，不算發文失敗（影片照樣用 Facebook 自動選的畫面）
// 上傳一張 JPEG 當影片縮圖；成功回 true，失敗回錯誤訊息（剛發布的影片可能還在處理，最多試 3 次）。tool/fb_thumb.js 也用
async function uploadThumb(videoId, buf, page) {
  let last = '';
  for (let i = 0; i < 3; i++) {
    if (i) await sleep(20000);
    const f = new FormData();
    f.append('access_token', page.token); f.append('is_preferred', 'true');
    f.append('source', new Blob([buf], { type: 'image/jpeg' }), 'cover.jpg');
    const res = await fetch(GRAPH + '/' + videoId + '/thumbnails', { method: 'POST', body: f });
    const j = await res.json().catch(() => ({}));
    if (res.ok && !j.error) return true;
    last = res.status + ' ' + ((j.error && j.error.message) || '');
  }
  return last;
}

async function facebookThumb(videoId, url, page) {
  const img = url.replace(/\.mp4$/, '-cover.jpg');
  const r = await fetch(img);
  if (!r.ok) { console.log('Facebook 縮圖：沒有縮圖檔（' + img + ' ' + r.status + '），用自動縮圖'); return false; }
  const ok = await uploadThumb(videoId, Buffer.from(await r.arrayBuffer()), page);
  if (ok === true) { console.log('Facebook 縮圖：已換成封面（' + img.split('/').pop() + '）'); return true; }
  const last = ok;
  console.log('注意：Facebook 縮圖沒換成（影片已發，用自動縮圖）：' + last.slice(0, 200));
  return false;
}

async function facebookVideo(short, url, page, c) {
  const title = c ? c.title : short.title, description = c ? c.caption('facebook') : captionOf(short, 'facebook');
  // /videos 讀不到就丟錯（和以前一樣，寧可不貼也不要重複貼）；/video_reels 讀不到只少一道保險
  const get = edge => call('GET', GRAPH + '/' + page.id + '/' + edge, { fields: 'id,description', limit: '15', access_token: page.token }, 'Facebook');
  const list = async () => [...((await get('videos')).data || []), ...((await get('video_reels').catch(() => ({}))).data || [])];
  const old = (await list()).find(v => headIs(v.description, short, c));
  if (old) { short.fbVideo = old.id; return 'skipped'; }
  // 12/13 no_story 實測（都不用了）：/video_reels 帶 no_story 沒用，照樣冒出限動（精華 6）；/videos 帶 no_story 限動沒了，
  // 但影片變成一般影片、不進 Reels 也不上動態消息（精華 7，只剩粉專〈影片〉分頁看得到）→ 觸及等於沒有，改回原本發法
  // 2026-12-17 起照 12/03 走一般 /videos 上傳（12/02 4.8 萬、12/03 1.2 萬那幾支都是這樣發的；/video_reels 是 12/12 起）。代價：FB 會自動多一則 0 人看的限動
  if (!reverted(short)) try {
    short.fbVideo = await facebookReel(page, url, title, description);
    await facebookThumb(short.fbVideo, url, page).catch(e => console.log('注意：Facebook 縮圖沒換成：' + e.message));
    return 'posted';
  } catch (e) {
    console.warn(e.message + '，改用一般影片上傳');
    // 退回前再看一次：Reels 其實發出去了就不要再貼一支
    const again = (await list()).find(v => headIs(v.description, short, c));
    if (again) { short.fbVideo = again.id; return 'posted'; }
  }
  const v = await call('POST', GRAPH + '/' + page.id + '/videos', { file_url: url, title, description, access_token: page.token }, 'Facebook');
  short.fbVideo = v.id;
  await facebookThumb(v.id, url, page).catch(e => console.log('注意：Facebook 縮圖沒換成：' + e.message));
  return 'posted';
}

// 影片下面的訂閱留言：已經留過（留言裡有 /v/日期/ 或當期網址）就不再留。影片剛上傳可能還在處理，留不上去就隔 20 秒再試，最多 3 次。
// 留言失敗不算發文失敗（影片已經貼出、說明文字也有連結），原因寫進後台社群紀錄的備註。需要權杖有 pages_manage_engagement（docs/facebook.md）
// 精華下面的留言（2026-12-16 使用者「都做」，FB 追蹤成長清單 3）：連到同一天的主影片，讓陌生人多看一支我們的片（看兩支的人比較會按追蹤）。
// 連到自己粉專的 Reel 不是外部連結。找不到主影片（還沒發、被刪）就退回原本的訂閱留言
const reelOf = id => 'https://www.facebook.com/reel/' + id;
const clipCommentOf = mainId => '完整解說在這支 👉 ' + reelOf(mainId) + '\n\n' + FOLLOW;
async function mainReelId(short, page) {
  const get = edge => call('GET', GRAPH + '/' + page.id + '/' + edge, { fields: 'id,description', limit: '25', access_token: page.token }, 'Facebook').catch(() => ({}));
  const all = [...((await get('video_reels')).data || []), ...((await get('videos')).data || [])];
  const v = all.find(x => posted(x.description, short));
  return v ? v.id : null;
}
async function facebookClipComment(short, page) {
  if (!short.fbVideo) return 'no video';
  const mainId = await mainReelId(short, page);
  if (!mainId) { console.log('精華留言：找不到主影片，改留訂閱留言'); return facebookComment(short, page, 'facebook_clip'); }
  let got = null;
  try { got = await call('GET', GRAPH + '/' + short.fbVideo + '/comments', { fields: 'message', filter: 'stream', limit: '50', access_token: page.token }, 'Facebook'); }
  catch (e) { console.warn('讀不到影片留言（當作還沒留過）：' + e.message.slice(0, 160)); }
  if (got && (got.data || []).some(c => String(c.message || '').includes(reelOf(mainId)))) return 'skipped';
  let last = null;
  for (let i = 0; i < 3; i++) {
    try { await call('POST', GRAPH + '/' + short.fbVideo + '/comments', { message: clipCommentOf(mainId), access_token: page.token }, 'Facebook'); return 'posted'; }
    catch (e) { last = e; if (i < 2) await sleep(20000); }
  }
  throw last;
}
async function facebookComment(short, page, src) {
  if (!short.fbVideo) return 'no video';
  src = src || 'facebook_comment';
  // 貼過沒：新的留言有 /go/line?src=…&v=日期；12/3 以前的留言是落地頁網址
  const marks = ['src=' + src + '&v=' + short.date + (isB(short) ? 'b' : ''), '/' + short.date + '/' + (isB(short) ? 'b/' : '') + '?src=' + src];
  let last = null;
  for (let i = 0; i < 3; i++) {
    try {
      // 讀留言要 pages_read_user_content；讀不到就當作還沒留過（重跑時最多多一則留言，總比不留好）
      let got = null;
      try { got = await call('GET', GRAPH + '/' + short.fbVideo + '/comments', { fields: 'message', filter: 'stream', limit: '50', access_token: page.token }, 'Facebook'); }
      catch (e) { console.warn('讀不到影片留言（當作還沒留過）：' + e.message.slice(0, 160)); }
      if (got && (got.data || []).some(c => marks.some(m => String(c.message || '').includes(m)))) return 'skipped';
      await call('POST', GRAPH + '/' + short.fbVideo + '/comments', { message: commentOf(short, src), access_token: page.token }, 'Facebook');
      return 'posted';
    } catch (e) { last = e; if (i < 2) await sleep(20000); }
  }
  throw last;
}

async function instagramReel(short, url, acct, c) {
  const recent = await call('GET', GRAPH + '/' + acct.id + '/media', { fields: 'caption', limit: '15', access_token: acct.token }, 'Instagram');
  if ((recent.data || []).some(p => headIs(p.caption, short, c))) return 'skipped';
  const box = await call('POST', GRAPH + '/' + acct.id + '/media', { media_type: 'REELS', video_url: url, caption: c ? c.caption('instagram') : captionOf(short, 'instagram'), share_to_feed: 'true', is_ai_generated: 'true', access_token: acct.token }, 'Instagram');
  for (let i = 0; i < 30; i++) {
    await sleep(10000);
    const s = await call('GET', GRAPH + '/' + box.id, { fields: 'status_code', access_token: acct.token }, 'Instagram');
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram 處理影片失敗（' + s.status_code + '）');
    if (i === 29) throw new Error('Instagram 5 分鐘還沒處理完影片');
  }
  await call('POST', GRAPH + '/' + acct.id + '/media_publish', { creation_id: box.id, access_token: acct.token }, 'Instagram');
  return 'posted';
}

// YouTube 要上傳檔案本身（不收網址）：從影片網址下載再上傳。說明文字有刊頭，用最近上傳的說明判斷今天貼過沒
async function youtubeShort(short, url, auth, c) {
  const tok = await yt.accessToken(auth);
  if ((await yt.recentDescriptions(tok, 15)).some(d => headIs(d, short, c))) return 'skipped';
  const r = await fetch(url);
  if (!r.ok) throw new Error('下載影片失敗 ' + r.status);
  const video = Buffer.from(await r.arrayBuffer());
  const id = await yt.upload(tok, video, { title: c ? c.title : short.title, description: c ? c.caption('youtube') : captionOf(short, 'youtube'), tags: short.tags || [], lang: isEn(short) ? 'en' : 'zh-TW' });
  console.log('YouTube 影片：https://youtube.com/shorts/' + id);
  return 'posted';
}

async function telegramVideo(short, url, token, chat) {
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const res = await fetch('https://api.telegram.org/bot' + token + '/sendVideo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chat, video: url, supports_streaming: true, width: 1080, height: 1920, parse_mode: 'HTML',
      caption: '<b>' + esc(headOf(short)) + '</b>\n' + esc(short.title),
      reply_markup: { inline_keyboard: [[{ text: isEn(short) ? 'Full issue' : '當天完整內容', url: linkOf(short, 'telegram_short') }]] },
    }),
  });
  const j = await res.json().catch(() => null);
  if (!j || !j.ok) throw new Error('Telegram sendVideo ' + res.status + ' ' + ((j && j.description) || ''));
  return 'posted';
}

// 檢查（不發文）：用已上線的影片在 Threads、Instagram 建容器但不發布（24 小時後自己消失）、
// Facebook 上傳成「不公開」再刪掉、Telegram 確認機器人能在頻道發文。確認參數、權限、影片格式都被平台接受。
async function check(short, env) {
  const url = videoOf(short);
  const tgChat = isEn(short) ? env.TELEGRAM_CHANNEL : env.TELEGRAM_CHANNEL_ZH, tgName = isEn(short) ? '英文頻道' : '中文頻道';
  const bad = [];
  const ok = m => console.log('✓ ' + m), no = m => { console.log('✗ ' + m); bad.push(m); };
  async function poll(get, done, fail) {
    const s = Date.now();
    for (let i = 0; i < 30; i++) {
      await sleep(10000);
      const st = await get();
      if (done(st)) return Math.round((Date.now() - s) / 1000);
      if (fail(st)) throw new Error(JSON.stringify(st));
    }
    throw new Error('5 分鐘還沒處理完');
  }
  try { await waitVideo(url, 1, 0); ok('影片網址：' + url); } catch (e) { no(e.message); return bad; }
  const thToken = th.loadToken(env);
  if (!thToken) no('Threads 沒有權杖');
  else try {
    const me = await call('GET', THREADS + '/me', { fields: 'id', access_token: thToken }, 'Threads');
    await call('GET', THREADS + '/' + me.id + '/threads', { fields: 'text', limit: '15', access_token: thToken }, 'Threads');
    const box = await call('POST', THREADS + '/' + me.id + '/threads', { media_type: 'VIDEO', video_url: url, text: captionOf(short, 'threads'), is_made_with_ai: 'true', access_token: thToken }, 'Threads');
    const sec = await poll(() => call('GET', THREADS + '/' + box.id, { fields: 'status,error_message', access_token: thToken }, 'Threads'), s => s.status === 'FINISHED', s => s.status === 'ERROR' || s.status === 'EXPIRED');
    ok('Threads 影片容器處理完成（' + sec + ' 秒，沒有發布）');
  } catch (e) { no('Threads：' + e.message.slice(0, 200)); }
  const acct = ig.loadAccount(env);
  if (!acct) no('Instagram 沒有設定');
  else try {
    await call('GET', GRAPH + '/' + acct.id + '/media', { fields: 'caption', limit: '15', access_token: acct.token }, 'Instagram');
    const q = await call('GET', GRAPH + '/' + acct.id + '/content_publishing_limit', { fields: 'quota_usage,config', access_token: acct.token }, 'Instagram');
    const d = (q.data || [])[0] || {};
    ok('Instagram 發文額度：24 小時用了 ' + d.quota_usage + ' / ' + ((d.config || {}).quota_total || '?'));
    const box = await call('POST', GRAPH + '/' + acct.id + '/media', { media_type: 'REELS', video_url: url, caption: captionOf(short, 'instagram'), share_to_feed: 'true', is_ai_generated: 'true', access_token: acct.token }, 'Instagram');
    const sec = await poll(() => call('GET', GRAPH + '/' + box.id, { fields: 'status_code,status', access_token: acct.token }, 'Instagram'), s => s.status_code === 'FINISHED', s => s.status_code === 'ERROR' || s.status_code === 'EXPIRED');
    ok('Instagram Reels 容器處理完成（' + sec + ' 秒，沒有發布）');
  } catch (e) { no('Instagram：' + e.message.slice(0, 200)); }
  const page = fb.loadPage(env);
  if (!page) no('Facebook 沒有粉專權杖');
  else try {
    await call('GET', GRAPH + '/' + page.id + '/videos', { fields: 'description', limit: '15', access_token: page.token }, 'Facebook');
    const v = await call('POST', GRAPH + '/' + page.id + '/videos', { file_url: url, title: '檢查用', description: '（檢查用，不公開，會刪掉）', published: 'false', access_token: page.token }, 'Facebook');
    ok('Facebook 影片上傳被接受（不公開）');
    await sleep(20000);
    // 訂閱留言要 pages_manage_engagement；留不上去只提醒，不算檢查失敗（正式發文時留言失敗也只記在備註）
    try { await call('POST', GRAPH + '/' + v.id + '/comments', { message: '（檢查用留言，會跟影片一起刪掉）', access_token: page.token }, 'Facebook'); ok('Facebook 可以在影片下面留言'); }
    catch (e) { console.log('注意：Facebook 不能留言，訂閱留言不會出現（權杖要加 pages_manage_engagement，見 docs/facebook.md）：' + e.message.slice(0, 160)); }
    try { await call('DELETE', GRAPH + '/' + v.id, { access_token: page.token }, 'Facebook'); ok('Facebook 檢查用影片已刪除'); }
    catch (e) { console.log('注意：Facebook 檢查用影片沒刪掉（不公開，不影響）：' + e.message.slice(0, 120)); }
  } catch (e) { no('Facebook：' + e.message.slice(0, 200)); }
  // YouTube：權杖換得到、找得到頻道、讀得到最近上傳（不上傳；沒設定就略過，不算沒過）
  const ytAuth = yt.loadAuth(env);
  if (!ytAuth) console.log('YouTube 還沒設定（docs/youtube.md），略過');
  else try {
    const tok = await yt.accessToken(ytAuth);
    const c = await yt.channel(tok);
    await yt.recentDescriptions(tok, 5);
    ok('YouTube 授權有效，頻道：' + c.title);
  } catch (e) { no('YouTube：' + e.message.slice(0, 200)); }
  if (!env.TELEGRAM_BOT_TOKEN || !tgChat) no('Telegram ' + tgName + '沒有設定');
  else try {
    const tg = async (m, q) => { const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + m + '?' + new URLSearchParams(q)); const j = await r.json(); if (!j.ok) throw new Error(m + ' ' + j.description); return j.result; };
    const bot = await tg('getMe', {});
    const mem = await tg('getChatMember', { chat_id: tgChat, user_id: bot.id });
    if (mem.status === 'creator' || (mem.status === 'administrator' && mem.can_post_messages !== false)) ok('Telegram 機器人可以在' + tgName + '發文');
    else no('Telegram 機器人在頻道的身分是 ' + mem.status + '，不能發文');
  } catch (e) { no('Telegram：' + e.message.slice(0, 200)); }
  return bad;
}

async function main() {
  const [dir, cmd] = process.argv.slice(2);
  if (!dir) throw new Error('用法：node tool/short_post.js issues/日期 [preview|check]');
  const short = JSON.parse(fs.readFileSync(path.join(dir, 'short.json'), 'utf8'));
  if (cmd === 'preview') {
    for (const p of ['threads', 'facebook', 'instagram', 'youtube']) console.log('--- ' + p + ' ---\n' + captionOf(short, p) + '\n');
    console.log('--- facebook 留言 ---\n' + commentOf(short) + '\n');
    console.log('影片網址：' + videoOf(short));
    return;
  }
  const env = process.env;
  if (cmd === 'clip') return postClip(short, Number(process.argv[4]) || (isB(short) ? CLIP_PER + 1 : 1), env);
  if (cmd === 'check') {
    const bad = await check(short, env);
    if (bad.length) throw new Error('檢查有 ' + bad.length + ' 項沒過');
    console.log('全部通過（沒有發布任何東西）');
    return;
  }
  if (short.solo) { console.log('傍晚改發 6 支獨立短片（2026-12-19 起），完整版不發；6 支照 Apps Script 的時段由 clips.yml 發'); return; }
  const url = await waitVideo(videoOf(short), 24, 15000);
  const P = PLATFORMS[isEn(short) ? 'en' : isB(short) ? 'b' : 'zh'];
  const tgChat = isB(short) ? '' : isEn(short) ? env.TELEGRAM_CHANNEL : env.TELEGRAM_CHANNEL_ZH;  // 傍晚那支不發 Telegram
  console.log('影片已上線：' + url);
  short.landing = await landingReady(short, 10);
  console.log(short.landing ? '落地頁已上線：' + landingOf(short, 'check').replace(/\?.*/, '') : '注意：落地頁還沒上線，貼文改連當期網頁');
  const jobs = [];
  const skip = k => { if (socialStopped(P[k] || k, short.date)) { console.log((P[k] || k) + '：已停發（rules.js SOCIAL_STOP），不貼'); return true; } if (isEn(short) && enPaused(P[k], short.date)) { console.log(P[k] + '：英文短影音暫停發到這個平台（rules.js SHORT_EN_PAUSE），不貼'); return true; } return false; };
  const thToken = th.loadToken(env);
  if (skip('threads')) { /* 暫停 */ } else if (thToken) jobs.push([P.threads, () => threadsVideo(short, url, thToken)]); else console.log('沒有設定 Threads，不貼');
  const page = fb.loadPage(env);
  if (skip('facebook')) { /* 暫停 */ } else if (page) jobs.push([P.facebook, () => facebookVideo(short, url, page)]); else console.log('沒有設定 Facebook 粉專，不貼');
  const acct = ig.loadAccount(env);
  if (skip('instagram')) { /* 暫停 */ } else if (acct) jobs.push([P.instagram, () => instagramReel(short, url, acct)]); else console.log('沒有設定 Instagram，不貼');
  if (isB(short)) console.log('傍晚那支不發 Telegram（訂閱的人一天只收一支）');
  else if (skip('telegram')) { /* 停發 */ }
  else if (env.TELEGRAM_BOT_TOKEN && tgChat) jobs.push([P.telegram, async () => (await socialPosted(short.date, P.telegram)) ? 'skipped' : telegramVideo(short, url, env.TELEGRAM_BOT_TOKEN, tgChat)]);
  else console.log('沒有設定 Telegram ' + (isEn(short) ? '英文' : '中文') + '頻道，不貼');
  const ytAuth = yt.loadAuth(env);
  if (ytAuth) jobs.push([P.youtube, () => youtubeShort(short, url, ytAuth)]); else console.log('沒有設定 YouTube，不貼');
  const failed = [];
  for (const [name, fn] of jobs) {
    let r;
    try {
      try { r = await fn(); } catch (e) { console.warn(name + ' 第一次沒發成，30 秒後再試：' + e.message); await sleep(30000); r = await fn(); }
      console.log(name + '：' + (r === 'skipped' ? '今天已貼過，跳過' : '已貼出'));
      let note = short.landing ? '' : '落地頁還沒上線，連到當期網頁';
      if (name === P.facebook) {
        try { console.log('Facebook 訂閱留言：' + ({ posted: '已留言', skipped: '之前已留過' }[await facebookComment(short, page)] || '找不到影片，沒留言')); }
        catch (e) { console.warn('Facebook 訂閱留言沒放上（影片照常貼出）：' + e.message); note = (note ? note + '；' : '') + '訂閱留言沒放上：' + e.message; }
      }
      await logSocial(short.date, name, r, note, 'short');
    } catch (e) {
      console.warn(name + '：' + e.message);
      failed.push(name + '：' + e.message);
      await logSocial(short.date, name, 'failed', e.message, 'short');
    }
  }
  if (failed.length) throw new Error('短影音有 ' + failed.length + ' 個平台沒發出去：\n' + failed.join('\n'));
}

// 發第 n 支短版：讀網址上的 日期-clips.json（影片當天做的），沒有這一支就跳過（不算失敗：稿子是舊版、或短版沒做成）
async function postClip(short, n, env) {
  if (isEn(short)) { console.log('短版只有中文版'); return; }
  if (clipsStopped()) { console.log('精華已停發（2026-12-13 起，使用者：重質不重量，一天兩支；rules.js CLIPS_STOP_AT），不貼'); return; }
  // n 是當天的編號：1–4 是早上那支（issues/日期）的第 1–4 段，5–8 是傍晚那支（issues/日期/b，日期-b-clips.json）的第 1–4 段（2026-12-06 起每支 4 段）
  if ((n > CLIP_PER) !== isB(short)) throw new Error('精華 ' + n + ' 要用' + (n > CLIP_PER ? '傍晚那支 issues/日期/b' : '早上那支 issues/日期'));
  const listUrl = BASE + '/' + short.date + sufOf(short) + '-clips.json';
  let list = null;
  try { const r = await fetch(listUrl); if (r.ok) list = await r.json(); } catch (e) { /* 沒有 */ }
  const clip = list && (list.clips || []).find(x => x.n === (n > CLIP_PER ? n - CLIP_PER : n));
  if (!clip) { console.log('今天沒有精華 ' + n + '（' + listUrl + '），跳過'); return; }
  const url = await waitVideo(BASE + '/' + clip.file, 4, 15000);
  short.landing = await landingReady(short, 1);
  const c = { head: clipHead(short, n), title: clip.title, caption: p => clipCaption(short, clip, p, n) };
  console.log('短版 ' + n + '：' + clip.title + '（' + clip.seconds + ' 秒）' + url);
  const P = PLATFORMS.clip, jobs = [], failed = [];
  const page = fb.loadPage(env), acct = ig.loadAccount(env), ytAuth = yt.loadAuth(env);
  if (page) jobs.push([P.facebook, () => facebookVideo(short, url, page, c)]);
  if (acct && socialStopped(P.instagram, short.date)) console.log(P.instagram + '：已停發（rules.js SOCIAL_STOP），不貼');
  else if (acct) jobs.push([P.instagram, () => instagramReel(short, url, acct, c)]);
  if (ytAuth) jobs.push([P.youtube, () => youtubeShort(short, url, ytAuth, c)]);
  for (const [name, fn] of jobs) {
    let r;
    try {
      try { r = await fn(); } catch (e) { console.warn(name + ' 第一次沒發成，30 秒後再試：' + e.message); await sleep(30000); r = await fn(); }
      console.log(name + '：' + (r === 'skipped' ? '已貼過，跳過' : '已貼出'));
      let note = '精華 ' + n;
      if (name === P.facebook) {
        if (reverted(short)) { try { await facebookComment(short, page, 'facebook_clip'); } catch (e) { note += '；訂閱留言沒放上：' + e.message; } }  // 12/03 的做法
        else try { const r2 = await facebookClipComment(short, page); console.log('Facebook 精華留言：' + r2); } catch (e) { note += '；精華留言沒放上：' + e.message; }
      }
      await logSocial(short.date, name, r, note, 'short');
    } catch (e) {
      console.warn(name + '：' + e.message);
      failed.push(name + '：' + e.message);
      await logSocial(short.date, name, 'failed', '精華 ' + n + '：' + e.message, 'short');
    }
  }
  if (failed.length) throw new Error('短版 ' + n + ' 有 ' + failed.length + ' 個平台沒發出去：\n' + failed.join('\n'));
}

// 中文句尾不放句號（使用者 2026-12-19）：所有說明文字、留言發出去前都過 no_period
{ const np = require('./no_period'); const w = f => (...a) => { const r = f(...a); return typeof r === 'string' ? np.text(r) : r; };
  captionOf = w(captionOf); clipCaption = w(clipCaption); commentOf = w(commentOf); }
module.exports = { facebookThumb, uploadThumb, facebookComment, facebookClipComment, clipCommentOf, FOLLOW, headOf, isB, sufOf, vPath, captionOf, commentOf, videoOf, clipHead, clipCaption, PLATFORMS };

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
