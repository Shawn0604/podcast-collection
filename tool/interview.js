#!/usr/bin/env node
// 深度訪談（2026-12-12）：每週一集的長片，拿別人的訪談精選、翻譯、單字解說（仿一句英文）。影片在使用者電腦做好，
// 放到 GitHub Release（tag interview-epNN），.github/workflows/interview.yml 下載後跑這支。見 docs/interview.md。
//   node tool/interview.js publish DIR   發布 DIR 裡的 episode.mp4、thumbnail.jpg、youtube.txt（第一行標題，其餘說明）、facebook.txt
//        環境變數 YT=now|skip|ISO 時間（排程公開）、FB=now|skip|ISO 時間（排程，10 分鐘到 30 天內）、EP=ep01-buffett
//   node tool/interview.js check         版權監測：已發的每一集還在不在、有沒有被封鎖；有問題 → 暫停（state/interview.json paused）＋私訊
// 停播規則（使用者 2026-12-12 確認）：第一次被版權申訴、下架或封鎖，就自動暫停，之後每一集都不發，直到使用者決定。
// 說明和貼文最後一定帶「早上五分鐘｜深度訪談」：tool/reach.js 靠它把這類影片歸成 type interview，不算進短影音的成績、警報和學習。
'use strict';
const fs = require('fs'), path = require('path');
const yt = require('./youtube'), fb = require('./facebook');
const env = process.env;
const STATE = path.join(__dirname, '..', 'state', 'interview.json');
const MARK = '早上五分鐘｜深度訪談';

const readState = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return { paused: null, episodes: [] }; } };
const writeState = s => fs.writeFileSync(STATE, JSON.stringify(s, null, 1) + '\n');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function dm(text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_OWNER_CHAT) { console.log('（沒有 Telegram 設定，不私訊）\n' + text); return; }
  const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_OWNER_CHAT, text, parse_mode: 'HTML', disable_web_page_preview: true }) }).then(x => x.json());
  if (!r.ok) console.warn('Telegram 私訊失敗：' + r.description);
}

function withMark(text, ep) { return text.trim() + '\n\n' + MARK + (ep ? '・' + ep : ''); }

async function ytThumb(tok, id, file) {
  const r = await fetch('https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' + id, {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'image/jpeg' }, body: fs.readFileSync(file) });
  if (!r.ok) throw new Error('YouTube 縮圖 ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// Facebook 粉專影片（長片，不是 Reels）：分段上傳（start → transfer → finish；一次傳整支會 413）。when = null 立即發；否則是 Unix 秒，排程
async function fbVideo(page, file, thumb, title, message, when) {
  const G = 'https://graph-video.facebook.com/v27.0/' + page.id + '/videos';
  const post = async (fields, blob) => {
    const form = new FormData();
    form.append('access_token', page.token);
    for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
    if (blob) form.append('video_file_chunk', blob, 'chunk.mp4');
    const r = await fetch(G, { method: 'POST', body: form });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.error) throw new Error('Facebook 影片（' + fields.upload_phase + '）' + r.status + ' ' + ((j && j.error && j.error.message) || ''));
    return j;
  };
  const buf = fs.readFileSync(file);
  const st = await post({ upload_phase: 'start', file_size: buf.length });
  let start = Number(st.start_offset), end = Number(st.end_offset);
  while (start < end) {
    const t = await post({ upload_phase: 'transfer', upload_session_id: st.upload_session_id, start_offset: start }, new Blob([buf.subarray(start, end)], { type: 'video/mp4' }));
    start = Number(t.start_offset); end = Number(t.end_offset);
  }
  const fin = { upload_phase: 'finish', upload_session_id: st.upload_session_id, title, description: message };
  if (when) Object.assign(fin, { published: 'false', scheduled_publish_time: when });
  await post(fin);
  if (thumb && fs.existsSync(thumb)) try {
    const form = new FormData();
    form.append('access_token', page.token); form.append('is_preferred', 'true');
    form.append('source', new Blob([fs.readFileSync(thumb)], { type: 'image/jpeg' }), 'thumb.jpg');
    const r = await fetch('https://graph.facebook.com/v27.0/' + st.video_id + '/thumbnails', { method: 'POST', body: form });
    if (!r.ok) console.warn('Facebook 縮圖 ' + r.status + ' ' + (await r.text()).slice(0, 160));
  } catch (e) { console.warn('Facebook 縮圖：' + e.message); }
  return st.video_id;
}

async function publish(dir) {
  const st = readState();
  if (st.paused) throw new Error('深度訪談已暫停（' + st.paused + '），不發。要恢復請把 state/interview.json 的 paused 改成 null');
  const ep = env.EP || path.basename(dir);
  const [title, ...rest] = fs.readFileSync(path.join(dir, 'youtube.txt'), 'utf8').trim().split('\n');
  const video = path.join(dir, 'episode.mp4'), thumb = path.join(dir, 'thumbnail.jpg');
  const rec = st.episodes.find(e => e.ep === ep) || (st.episodes.push({ ep }), st.episodes[st.episodes.length - 1]);
  const notes = [];
  const ytMode = env.YT || 'now';  // now 立即公開；ISO 時間＝排程公開（先私人，到時間 YouTube 自己公開）；skip
  if (ytMode !== 'skip' && !rec.youtube) {
    const publishAt = ytMode === 'now' ? null : new Date(Date.parse(ytMode)).toISOString();
    if (publishAt && !(Date.parse(publishAt) > Date.now() + 600e3)) throw new Error('YouTube 排程時間要 10 分鐘以後：' + ytMode);
    const auth = yt.loadAuth(env); if (!auth) throw new Error('沒有 YouTube 權杖');
    const tok = await yt.accessToken(auth);
    rec.youtube = await yt.upload(tok, fs.readFileSync(video), { title, description: withMark(rest.join('\n'), ep), lang: 'zh-TW', audioLang: 'en', categoryId: '27', synthetic: false, publishAt,
      tags: ['巴菲特', 'Warren Buffett', '學英文', '英文單字', '雙語字幕', '深度訪談'] });
    rec.youtube_at = publishAt || new Date().toISOString();
    writeState(st);
    console.log('YouTube：https://www.youtube.com/watch?v=' + rec.youtube);
    if (fs.existsSync(thumb)) try { await ytThumb(tok, rec.youtube, thumb); notes.push('縮圖已換'); }
    catch (e) { console.warn(e.message); notes.push('⚠️ 自訂縮圖沒換成功（頻道可能還沒驗證手機），請到 YouTube Studio 手動換：' + e.message.slice(0, 80)); }
  }
  // 網站 /videos/ 的資料（tool/video_pages.js）：Release 有 site.json 就加進 content/interviews.json（同一集就更新）
  const sj = path.join(dir, 'site.json');
  if (rec.youtube && fs.existsSync(sj)) {
    const CI = path.join(__dirname, '..', 'content', 'interviews.json');
    const ci = JSON.parse(fs.readFileSync(CI, 'utf8'));
    const e = Object.assign(JSON.parse(fs.readFileSync(sj, 'utf8')), { ep, youtube: rec.youtube, at: rec.youtube_at || new Date().toISOString(), date: new Date(Date.parse(rec.youtube_at || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10) });
    ci.episodes = ci.episodes.filter(x => x.ep !== ep).concat([e]);
    fs.writeFileSync(CI, JSON.stringify(ci, null, 1) + '\n');
    console.log('網站影片頁：content/interviews.json 加上 ' + ep);
  }
  const tpToday = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const { fbLongStopped } = require('../site/admin/rules');
  // 2026-12-15 起訪談不發 Facebook（使用者 2026-12-14「好，照 7 點改」：Meta 把拼接別人的片段列為非原創，可能害整個粉專不被推薦）；YouTube 照常
  const fbMode = fbLongStopped(tpToday) && (env.FB || 'skip') !== 'skip' ? (console.log('Facebook：2026-12-15 起訪談不發 Facebook（rules.js FB_LONG_STOP），只發 YouTube'), 'skip') : env.FB || 'skip';
  // 原本排程、改成立即發：先試著直接公開；Facebook 不收就刪掉重傳
  if (fbMode === 'now' && rec.facebook && Date.parse(rec.facebook_at || 0) > Date.now()) {
    const page = fb.loadPage(env); if (!page) throw new Error('沒有 Facebook 權杖');
    const G = 'https://graph.facebook.com/v27.0/' + rec.facebook;
    const r = await fetch(G, { method: 'POST', body: new URLSearchParams({ access_token: page.token, published: 'true' }) });
    const j = await r.json().catch(() => null);
    if (r.ok && j && !j.error) { rec.facebook_at = new Date().toISOString(); writeState(st); console.log('Facebook 影片 ' + rec.facebook + ' 改成立即公開'); }
    else {
      console.warn('Facebook 改立即公開失敗（' + ((j && j.error && j.error.message) || r.status) + '），刪掉重傳');
      await fetch(G + '?access_token=' + encodeURIComponent(page.token), { method: 'DELETE' });
      delete rec.facebook; delete rec.facebook_at; writeState(st);
    }
  }
  if (fbMode !== 'skip' && !rec.facebook) {
    const page = fb.loadPage(env); if (!page) throw new Error('沒有 Facebook 權杖');
    const when = fbMode === 'now' ? null : Math.floor(Date.parse(fbMode) / 1000);
    if (when !== null && !(when > Date.now() / 1000 + 600)) throw new Error('FB 排程時間要 10 分鐘以後：' + fbMode);
    const msg = withMark(fs.readFileSync(path.join(dir, 'facebook.txt'), 'utf8'), ep);
    rec.facebook = await fbVideo(page, video, thumb, title.split('｜').slice(0, 2).join('｜'), msg, when);
    rec.facebook_at = when ? new Date(when * 1000).toISOString() : new Date().toISOString();
    writeState(st);
    console.log('Facebook 影片 ' + rec.facebook + (when ? '（排程 ' + fbMode + '）' : ''));
  }
  await dm('🎬 <b>深度訪談 ' + esc(ep) + '</b>\n'
    + (rec.youtube ? 'YouTube：https://www.youtube.com/watch?v=' + rec.youtube + '\n' : '')
    + (rec.facebook ? 'Facebook：' + (fbMode === 'now' || !fbMode.includes('T') ? '已發' : '排程 ' + esc(fbMode)) + '\n' : '')
    + (notes.length ? notes.map(esc).join('\n') + '\n' : '')
    + '別忘了在 YouTube Studio 加結束畫面（訂閱＋下一支影片，最後 20 秒）');
}

// 版權監測：YouTube 看 status（rejected／failed／deleted、被改成非公開）和 regionRestriction；Facebook 看影片還在不在、能不能看
async function check() {
  const st = readState(); const eps = st.episodes.filter(e => e.youtube || e.facebook);
  if (!eps.length) { console.log('還沒有發過深度訪談'); return; }
  const problems = [];
  const auth = yt.loadAuth(env);
  if (auth && eps.some(e => e.youtube)) {
    const tok = await yt.accessToken(auth);
    const ids = eps.filter(e => e.youtube).map(e => e.youtube);
    const r = await fetch('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'status,contentDetails', id: ids.join(',') }), { headers: { Authorization: 'Bearer ' + tok } });
    const j = await r.json();
    if (!r.ok) throw new Error('YouTube 查詢 ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
    const got = Object.fromEntries((j.items || []).map(v => [v.id, v]));
    for (const e of eps.filter(e => e.youtube)) {
      const v = got[e.youtube];
      if (!v) { problems.push(e.ep + ' YouTube 影片不見了（被下架或刪除）'); continue; }
      const s = v.status || {}, rr = (v.contentDetails || {}).regionRestriction || {};
      if (s.uploadStatus === 'rejected' || s.uploadStatus === 'failed' || s.uploadStatus === 'deleted') problems.push(e.ep + ' YouTube 狀態 ' + s.uploadStatus + (s.rejectionReason ? '（' + s.rejectionReason + '）' : ''));
      else if (s.privacyStatus && s.privacyStatus !== 'public' && !s.publishAt) problems.push(e.ep + ' YouTube 被改成 ' + s.privacyStatus);
      if (rr.blocked && rr.blocked.length) problems.push(e.ep + ' YouTube 在 ' + rr.blocked.length + ' 個地區被封鎖' + (rr.blocked.includes('TW') ? '（包含台灣）' : ''));
    }
  }
  const page = fb.loadPage(env);
  if (page) for (const e of eps.filter(e => e.facebook && Date.parse(e.facebook_at || 0) < Date.now())) {
    const r = await fetch('https://graph.facebook.com/v27.0/' + e.facebook + '?fields=id,status&access_token=' + encodeURIComponent(page.token));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) problems.push(e.ep + ' Facebook 影片查不到（可能被移除）：' + ((j.error && j.error.message) || r.status));
    else if (j.status && j.status.video_status && !/ready|published/.test(j.status.video_status)) problems.push(e.ep + ' Facebook 影片狀態 ' + j.status.video_status);
  }
  if (!problems.length) { console.log('深度訪談 ' + eps.length + ' 集都正常'); return; }
  console.log(problems.join('\n'));
  if (!st.paused) {
    st.paused = new Date().toISOString().slice(0, 10) + ' ' + problems[0];
    writeState(st);
    await dm('⛔ <b>深度訪談已自動暫停</b>\n' + problems.map(esc).join('\n') + '\n\n照停播規則，之後的集數先不發，等你決定。也請看一下 YouTube Studio 和信箱有沒有版權通知。');
  }
}

// 印出每一集 YouTube 的處理狀態（除錯用）
async function status() {
  const st = readState(), ids = st.episodes.filter(e => e.youtube).map(e => e.youtube);
  const tok = await yt.accessToken(yt.loadAuth(env));
  const r = await fetch('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'status,processingDetails,contentDetails,snippet', id: ids.join(',') }), { headers: { Authorization: 'Bearer ' + tok } });
  const j = await r.json();
  for (const v of j.items || []) console.log(v.id, JSON.stringify({ status: v.status, processing: v.processingDetails, duration: (v.contentDetails || {}).duration, region: (v.contentDetails || {}).regionRestriction, title: v.snippet.title }));
  if (!(j.items || []).length) console.log('查不到影片', JSON.stringify(j).slice(0, 300));
  const up = await yt.recentUploads(tok, 8);
  console.log('頻道', JSON.stringify(up.channel));
  for (const v of up.items) console.log('最近上傳', v.id, v.published, String(v.title).slice(0, 40));
}

(async () => {
  const [cmd, dir] = process.argv.slice(2);
  if (cmd === 'publish') await publish(dir);
  else if (cmd === 'check') await check();
  else if (cmd === 'status') await status();
  else { console.log('用法：node tool/interview.js publish DIR | check'); process.exit(1); }
})().catch(e => { console.error(e.message); process.exit(1); });
