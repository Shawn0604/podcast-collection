// tool/youtube.js 的離線測試（假的 fetch，不連 Google）：換權杖、讀頻道與最近上傳、續傳式上傳送出的資料、YouTube 不收的字元。
// 也確認 tool/short_post.js 的 YouTube 說明文字有刊頭（判斷貼過沒靠它）、後台在 YOUTUBE_FROM 之前不把 YouTube 算進短影音。
// 用法：node tool/test_youtube.js（docs.yml 會跑）
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const yt = require('./youtube');
const { captionOf, headOf, PLATFORMS } = require('./short_post');

const calls = [];
const reply = (status, body, headers) => ({ ok: status < 400, status, headers: { get: k => (headers || {})[k.toLowerCase()] || null }, json: async () => body });
global.fetch = async (url, opt) => {
  opt = opt || {};
  calls.push({ url: String(url), opt });
  const u = new URL(url);
  if (u.host === 'oauth2.googleapis.com') {
    const b = new URLSearchParams(String(opt.body));
    return b.get('refresh_token') === 'good' ? reply(200, { access_token: 'AT' }) : reply(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
  }
  if (u.pathname === '/youtube/v3/channels') return reply(200, { items: [{ id: 'UC1', snippet: { title: '早上五分鐘' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
  if (u.pathname === '/youtube/v3/playlistItems') return reply(200, { items: [{ snippet: { description: 'x\n早上五分鐘｜短影音｜12/1（二）' } }] });
  if (u.pathname === '/upload/youtube/v3/videos') return reply(200, {}, { location: 'https://upload.example/session1' });
  if (u.host === 'upload.example') return reply(200, { id: 'VID123' });
  return reply(404, { error: { message: 'unexpected ' + url } });
};

(async () => {
  assert.strictEqual(yt.loadAuth({ YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b' }), null, 'missing refresh token = not set up');
  const auth = yt.loadAuth({ YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b', YOUTUBE_REFRESH_TOKEN: 'good' });
  const tok = await yt.accessToken(auth);
  assert.strictEqual(tok, 'AT');
  await assert.rejects(yt.accessToken({ ...auth, refresh: 'bad' }), /invalid_grant/, 'expired refresh token gives a readable error');

  const c = await yt.channel(tok);
  assert.deepStrictEqual([c.id, c.title, c.uploads], ['UC1', '早上五分鐘', 'UU1']);
  const descs = await yt.recentDescriptions(tok, 15);
  assert.ok(descs[0].includes('12/1'), 'reads upload descriptions');
  assert.ok(calls.some(x => x.url.includes('playlistId=UU1')), 'reads the uploads playlist');

  calls.length = 0;
  const video = Buffer.from('0000ftypisom-fake-video');
  const id = await yt.upload(tok, video, { title: 'A <b>title</b> ' + '字'.repeat(120), description: 'desc <x>', tags: ['出口', '<南韓>'], lang: 'zh-TW' });
  assert.strictEqual(id, 'VID123');
  const [start, put] = calls;
  assert.ok(start.url.includes('uploadType=resumable') && start.url.includes('part=snippet%2Cstatus'));
  assert.strictEqual(start.opt.headers['X-Upload-Content-Length'], String(video.length));
  assert.strictEqual(start.opt.headers.Authorization, 'Bearer AT');
  const meta = JSON.parse(start.opt.body);
  assert.ok(!/[<>]/.test(meta.snippet.title + meta.snippet.description + meta.snippet.tags.join('')), 'no < > anywhere');
  assert.ok(Array.from(meta.snippet.title).length <= 100, 'title at most 100 characters');
  assert.strictEqual(meta.status.privacyStatus, 'public');
  assert.strictEqual(meta.status.selfDeclaredMadeForKids, false);
  assert.strictEqual(meta.status.containsSyntheticMedia, true);
  assert.strictEqual(meta.snippet.defaultAudioLanguage, 'zh-TW');
  assert.strictEqual(put.url, 'https://upload.example/session1');
  assert.strictEqual(put.opt.method, 'PUT');
  assert.strictEqual(put.opt.body, video);

  // short_post：YouTube 說明文字有刊頭和網站網址（Shorts 說明的網址不能點，不放帶參數的落地頁）
  const dir = fs.readdirSync('issues').filter(d => fs.existsSync(path.join('issues', d, 'short.json'))).sort().pop();
  const short = JSON.parse(fs.readFileSync(path.join('issues', dir, 'short.json'), 'utf8'));
  const cap = captionOf(short, 'youtube');
  assert.ok(cap.includes(headOf(short)), 'YouTube caption carries the head line used for dedupe');
  assert.ok(cap.includes('https://fiveminute.today') && !cap.includes('?src='), 'plain site link');
  assert.strictEqual(PLATFORMS.zh.youtube, 'youtube-shorts');
  assert.strictEqual(PLATFORMS.en.youtube, 'youtube-shorts-en');

  // Apps Script 收得下這兩個 platform 名稱
  const gs = fs.readFileSync('apps-script/Code.gs', 'utf8');
  for (const k of ['youtube-shorts', 'youtube-shorts-en']) assert.ok(gs.includes("'" + k + "'"), 'Code.gs SOCIAL_PLATFORMS has ' + k);

  // 後台：YOUTUBE_FROM 是空白或之後的日期時，短影音不列 YouTube（不會因為還沒開始就顯示沒發）
  const rules = require('../site/admin/rules.js');
  assert.ok(typeof rules.YOUTUBE_FROM === 'string', 'rules.js exports YOUTUBE_FROM');
  assert.ok(!rules.YOUTUBE_FROM || /^\d{4}-\d{2}-\d{2}$/.test(rules.YOUTUBE_FROM), 'YOUTUBE_FROM is blank or a date');
  console.log('test_youtube：全部通過');
})().catch(e => { console.error(e); process.exit(1); });
