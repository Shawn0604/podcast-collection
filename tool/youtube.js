// YouTube Shorts：把每天的短影音上傳到「早上五分鐘」YouTube 頻道（使用者 2026-12-02）。
// - YouTube 2026-11-02 起取消「沒審核的程式上傳一律私人」的規定，預設每天 100 支上傳額度，不用送審核（docs/youtube.md）。
// - 授權：Google Cloud 專案（fiveminute.brief 帳號）的 OAuth「電腦版應用程式」用戶端，範圍 youtube.upload＋youtube.readonly。
//   一次性設定：在自己的電腦跑 `node tool/youtube.js setup <client_id> <client_secret>`，瀏覽器登入頻道帳號、按允許，
//   程式拿到 refresh token 後用 gh 寫進 repo secrets（YOUTUBE_CLIENT_ID、YOUTUBE_CLIENT_SECRET、YOUTUBE_REFRESH_TOKEN），畫面上不會印出權杖。
//   同意畫面要「發布為正式版」：測試版的 refresh token 7 天就失效。
// - 給 tool/short_post.js 用：loadAuth(env) → accessToken() → recentDescriptions()（判斷今天貼過沒）→ upload()。
'use strict';
const http = require('http');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos';
const TOKEN = 'https://oauth2.googleapis.com/token';
// yt-analytics.readonly：讀每支影片的平均觀看秒數（tool/reach.js）。2026-12-02 第一次授權時還沒有，舊權杖讀不到就略過，重跑 setup 補上
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
const REPO = 'Shawn0604/podcast-collection';

function loadAuth(env) {
  const id = env.YOUTUBE_CLIENT_ID, secret = env.YOUTUBE_CLIENT_SECRET, refresh = env.YOUTUBE_REFRESH_TOKEN;
  return id && secret && refresh ? { id, secret, refresh } : null;
}

async function json(res, name) {
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!res.ok || !j || j.error) {
    const e = j && j.error;
    throw new Error(name + ' ' + res.status + ' ' + (typeof e === 'string' ? e + ' ' + (j.error_description || '') : (e && e.message) || ''));
  }
  return j;
}

async function accessToken(auth) {
  const res = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: auth.id, client_secret: auth.secret, refresh_token: auth.refresh, grant_type: 'refresh_token' }) });
  const j = await json(res, 'YouTube 授權');  // invalid_grant＝refresh token 失效（同意畫面還是測試版、或帳號撤銷了授權）→ 重跑 setup
  return j.access_token;
}

const get = async (tok, p, q) => json(await fetch(API + p + '?' + new URLSearchParams(q), { headers: { Authorization: 'Bearer ' + tok } }), 'YouTube ' + p);

// 頻道名稱與「上傳的影片」清單 id
async function channel(tok) {
  const j = await get(tok, '/channels', { part: 'snippet,contentDetails,statistics', mine: 'true' });
  const c = (j.items || [])[0];
  if (!c) throw new Error('這個 Google 帳號還沒有 YouTube 頻道');
  const st = c.statistics || {};
  return { id: c.id, title: c.snippet.title, uploads: c.contentDetails.relatedPlaylists.uploads,
    subscribers: st.hiddenSubscriberCount ? null : Number(st.subscriberCount || 0) };
}

// 最近上傳的影片：id、標題、說明、發布時間（tool/reach.js 用；50 支內）
async function recentUploads(tok, n) {
  const c = await channel(tok);
  const j = await get(tok, '/playlistItems', { part: 'snippet,contentDetails', playlistId: c.uploads, maxResults: String(n || 50) });
  return { channel: c, items: (j.items || []).map(x => ({ id: x.contentDetails.videoId, title: x.snippet.title, description: x.snippet.description || '',
    published: x.contentDetails.videoPublishedAt || x.snippet.publishedAt })) };
}

// 任何頻道公開的上傳清單（tool/watch.js 的備用來源；清單 id 是頻道 id 的 UC 換成 UU，每次 1 單位）
async function uploads(tok, playlistId, n) {
  const items = [];
  for (let left = n || 15, page = ''; left > 0;) {  // 一頁最多 50 支
    const j = await get(tok, '/playlistItems', Object.assign({ part: 'snippet,contentDetails', playlistId, maxResults: String(Math.min(50, left)) }, page ? { pageToken: page } : {}));
    items.push(...(j.items || [])); left -= 50; page = j.nextPageToken; if (!page) break;
  }
  return items.map(x => ({ id: x.contentDetails.videoId, title: x.snippet.title, published: x.contentDetails.videoPublishedAt || x.snippet.publishedAt }));
}

// ISO 8601 的影片長度（PT1M14S）→ 秒
const isoSec = d => { const m = String(d || '').match(/^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : null; };

// 影片的觀看、按讚、留言數和長度（一次最多 50 支，每次 1 單位）
async function stats(tok, ids) {
  if (!ids.length) return {};
  const j = await get(tok, '/videos', { part: 'statistics,contentDetails', id: ids.slice(0, 50).join(',') });
  return Object.fromEntries((j.items || []).map(v => [v.id, { views: Number(v.statistics.viewCount || 0), likes: Number(v.statistics.likeCount || 0), comments: Number(v.statistics.commentCount || 0),
    len: isoSec((v.contentDetails || {}).duration) }]));
}

// 任何公開影片的發片時間、長度、觀看（tool/logic_check.js 重算出片邏輯用；一次最多 50 支，每次 1 單位）。下架、私人的不會回來
async function videos(tok, ids) {
  if (!ids.length) return {};
  const j = await get(tok, '/videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(0, 50).join(','), maxResults: '50' });
  return Object.fromEntries((j.items || []).map(v => [v.id, { published: v.snippet.publishedAt, len: isoSec((v.contentDetails || {}).duration), views: Number((v.statistics || {}).viewCount || 0), title: v.snippet.title }]));
}

// 每支影片的平均觀看秒數、平均看了幾 %（YouTube Analytics；資料晚 1–2 天才有）。權杖沒有 yt-analytics.readonly 會 403
async function watch(tok, ids, startDate, endDate) {
  if (!ids.length) return {};
  const q = { ids: 'channel==MINE', startDate, endDate, metrics: 'averageViewDuration,averageViewPercentage', dimensions: 'video', filters: 'video==' + ids.slice(0, 200).join(',') };
  const j = await json(await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + new URLSearchParams(q), { headers: { Authorization: 'Bearer ' + tok } }), 'YouTube Analytics');
  const col = (j.columnHeaders || []).map(c => c.name);
  return Object.fromEntries((j.rows || []).map(r => [r[col.indexOf('video')], { avg_s: Number(r[col.indexOf('averageViewDuration')]) || 0, pct: Number(r[col.indexOf('averageViewPercentage')]) || 0 }]));
}

// 整個頻道的觀眾（YouTube Analytics，使用者 2026-12-30：「加進去」）：年齡性別（viewerPercentage，合計 100）、國家（觀看次數）、訂閱者占觀看時間。人太少時 YouTube 不給年齡性別
async function audience(tok, startDate, endDate) {
  const q = async (dimensions, metrics, more) => (await json(await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + new URLSearchParams(Object.assign({ ids: 'channel==MINE', startDate, endDate, metrics, dimensions }, more)), { headers: { Authorization: 'Bearer ' + tok } }), 'YouTube Analytics')).rows || [];
  const [ag, ct, sub] = await Promise.all([q('ageGroup,gender', 'viewerPercentage'), q('country', 'views', { sort: '-views', maxResults: '200' }), q('subscribedStatus', 'estimatedMinutesWatched')]);
  return { ag, ct, sub };
}

// 影片底下的留言（週一週報的讀者之聲用；頻道自己的留言不算）
async function comments(tok, videoId, channelId) {
  const j = await get(tok, '/commentThreads', { part: 'snippet', videoId, maxResults: '50', textFormat: 'plainText' });
  return (j.items || []).map(t => t.snippet.topLevelComment.snippet).filter(s => !(s.authorChannelId && s.authorChannelId.value === channelId))
    .map(s => ({ text: s.textDisplay || '', date: String(s.publishedAt || '').slice(0, 10) }));
}

// 最近上傳的影片說明文字（判斷今天貼過沒；每次 1 單位額度）
async function recentDescriptions(tok, n) {
  const c = await channel(tok);
  const j = await get(tok, '/playlistItems', { part: 'snippet', playlistId: c.uploads, maxResults: String(n || 15) });
  return (j.items || []).map(x => String((x.snippet && x.snippet.description) || ''));
}

// YouTube 不收 < >；標題 100 字、說明 5000 bytes 內
const clean = s => String(s || '').replace(/[<>]/g, '');
function cut(s, max) { const a = Array.from(clean(s)); return a.length > max ? a.slice(0, max - 1).join('') + '…' : a.join(''); }
function cutBytes(s, max) { let t = clean(s); while (Buffer.byteLength(t) > max) t = t.slice(0, -1); return t; }

// 續傳式上傳：先送資料拿上傳網址，再送整支影片。回傳影片 id
async function upload(tok, video, meta) {
  const body = {
    snippet: { title: cut(meta.title, 100), description: cutBytes(meta.description, 5000), tags: (meta.tags || []).map(clean).slice(0, 15),
      categoryId: meta.categoryId || '25', defaultLanguage: meta.lang, defaultAudioLanguage: meta.audioLang || meta.lang },
    // 旁白是 AI 語音（深度訪談是真人原音，傳 synthetic: false），和 Threads is_made_with_ai、Instagram is_ai_generated 一樣主動標示
    status: { privacyStatus: meta.publishAt ? 'private' : meta.privacy || 'public', ...(meta.publishAt ? { publishAt: meta.publishAt } : {}), selfDeclaredMadeForKids: false, containsSyntheticMedia: meta.synthetic !== false, embeddable: true },
  };
  const start = await fetch(UPLOAD + '?' + new URLSearchParams({ uploadType: 'resumable', part: 'snippet,status' }), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(video.length), 'X-Upload-Content-Type': 'video/mp4' },
    body: JSON.stringify(body),
  });
  if (!start.ok) await json(start, 'YouTube 上傳準備');
  const loc = start.headers.get('location');
  if (!loc) throw new Error('YouTube 上傳準備沒有回傳上傳網址');
  const done = await json(await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(video.length) }, body: video }), 'YouTube 上傳');
  return done.id;
}

// ---------- 一次性設定（在自己的電腦跑） ----------
async function setup(id, secret) {
  if (!id || !secret) throw new Error('用法：node tool/youtube.js setup <OAuth 用戶端 ID> <用戶端密碼>（見 docs/youtube.md）');
  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const got = await new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/') { res.writeHead(404); res.end(); return; }
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(ok ? '<p>授權完成，可以關掉這個分頁，回到終端機。</p>' : '<p>授權沒有完成：' + clean(u.searchParams.get('error') || 'state 不符') + '</p>');
      const redirect = 'http://127.0.0.1:' + srv.address().port;  // 關掉之前先記下來（關掉後 address() 是 null）
      srv.close();
      ok ? resolve({ code: u.searchParams.get('code'), redirect }) : reject(new Error('授權沒有完成：' + (u.searchParams.get('error') || 'state 不符')));
    });
    srv.listen(0, '127.0.0.1', () => {
      const redirect = 'http://127.0.0.1:' + srv.address().port;
      const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent',
        state, code_challenge: challenge, code_challenge_method: 'S256',
      });
      console.log('用頻道的 Google 帳號（fiveminute.brief）登入並按「允許」。瀏覽器沒有自己打開的話，複製這個網址：\n\n' + url + '\n');
      if (!process.env.YT_NO_OPEN) try { if (process.platform === 'win32') execFileSync('rundll32', ['url.dll,FileProtocolHandler', url]); else execFileSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]); } catch (e) { /* 手動複製 */ }
    });
  });
  const tok = await json(await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, code: got.code, code_verifier: verifier, redirect_uri: got.redirect, grant_type: 'authorization_code' }) }), 'YouTube 授權');
  if (!tok.refresh_token) throw new Error('Google 沒有給 refresh token：到 https://myaccount.google.com/permissions 移除這個應用程式的授權再跑一次');
  const c = await channel(tok.access_token);
  console.log('授權的頻道：' + c.title + '（' + c.id + '）');
  for (const [k, v] of [['YOUTUBE_CLIENT_ID', id], ['YOUTUBE_CLIENT_SECRET', secret], ['YOUTUBE_REFRESH_TOKEN', tok.refresh_token]]) {
    execFileSync('gh', ['secret', 'set', k, '-R', REPO], { input: v, stdio: ['pipe', 'ignore', 'inherit'] });
    console.log('已寫進 GitHub secret ' + k);
  }
  console.log('完成。到 Actions → short → Run workflow 選 check，確認 YouTube 那一項通過');
}

module.exports = { loadAuth, accessToken, channel, recentDescriptions, recentUploads, uploads, stats, videos, watch, audience, comments, upload, isoSec, SCOPES };

if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  (cmd === 'setup' ? setup(a, b) : Promise.reject(new Error('用法：node tool/youtube.js setup <OAuth 用戶端 ID> <用戶端密碼>')))
    .catch(e => { console.error(e.message); process.exit(1); });
}
