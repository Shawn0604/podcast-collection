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
let analyticsOk = true;
const reply = (status, body, headers) => ({ ok: status < 400, status, headers: { get: k => (headers || {})[k.toLowerCase()] || null }, json: async () => body });
global.fetch = async (url, opt) => {
  opt = opt || {};
  calls.push({ url: String(url), opt });
  const u = new URL(url);
  if (u.host === 'oauth2.googleapis.com') {
    const b = new URLSearchParams(String(opt.body));
    return b.get('refresh_token') === 'good' ? reply(200, { access_token: 'AT' }) : reply(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
  }
  if (u.pathname === '/youtube/v3/channels') return reply(200, { items: [{ id: 'UC1', snippet: { title: '早上五分鐘' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } }, statistics: { subscriberCount: '12', hiddenSubscriberCount: false } }] });
  if (u.pathname === '/youtube/v3/playlistItems') return reply(200, { items: [
    { snippet: { title: '新的', description: 'x\n早上五分鐘｜短影音｜12/1（二）', publishedAt: '2026-12-02T08:40:00Z' }, contentDetails: { videoId: 'V1', videoPublishedAt: '2026-12-02T08:40:00Z' } },
    { snippet: { title: '很舊的', description: '', publishedAt: '2026-10-01T00:00:00Z' }, contentDetails: { videoId: 'V0', videoPublishedAt: '2026-10-01T00:00:00Z' } }] });
  if (u.pathname === '/youtube/v3/videos') return reply(200, { items: u.searchParams.get('id').split(',').map(id => ({ id, statistics: { viewCount: '345', likeCount: '7', commentCount: '2' }, contentDetails: { duration: 'PT1M14S' } })) });
  if (u.host === 'youtubeanalytics.googleapis.com') return analyticsOk
    ? reply(200, { columnHeaders: [{ name: 'video' }, { name: 'averageViewDuration' }, { name: 'averageViewPercentage' }], rows: [['V1', 21, 28.6]] })
    : reply(403, { error: { message: 'Insufficient Permission' } });
  // Facebook Graph（reach.js fbWatch）
  if (u.host === 'graph.facebook.com' && /\/VID9\/video_insights$/.test(u.pathname)) return /blue_reels/.test(u.searchParams.get('metric'))
    ? reply(200, { data: [{ name: 'blue_reels_play_count', values: [{ value: 310 }] }, { name: 'post_video_avg_time_watched', values: [{ value: 9600 }] }] })
    : reply(400, { error: { message: 'x' } });
  if (u.host === 'graph.facebook.com' && /\/VID9$/.test(u.pathname)) return reply(200, Object.assign({ length: 80, id: 'VID9' }, /picture/.test(u.searchParams.get('fields')) ? { picture: 'https://scontent.example/v9.jpg' } : {}));
  if (u.pathname === '/youtube/v3/commentThreads') return reply(200, { items: [
    { snippet: { topLevelComment: { snippet: { textDisplay: '會破千億', publishedAt: '2026-12-02T10:00:00Z', authorChannelId: { value: 'UCviewer' } } } } },
    { snippet: { topLevelComment: { snippet: { textDisplay: '頻道自己的留言', publishedAt: '2026-12-02T10:01:00Z', authorChannelId: { value: 'UC1' } } } } }] });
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
  assert.deepStrictEqual([c.id, c.title, c.uploads, c.subscribers], ['UC1', '早上五分鐘', 'UU1', 12]);
  const up = await yt.recentUploads(tok, 50);
  assert.deepStrictEqual(up.items.map(v => v.id), ['V1', 'V0']);
  const st = await yt.stats(tok, ['V1']);
  assert.deepStrictEqual(st.V1, { views: 345, likes: 7, comments: 2, len: 74 });
  assert.deepStrictEqual([yt.isoSec('PT1M14S'), yt.isoSec('PT59.5S'), yt.isoSec('PT1H2M')], [74, 59.5, 3720]);
  assert.deepStrictEqual(await yt.watch(tok, ['V1'], '2026-11-19', '2026-12-03'), { V1: { avg_s: 21, pct: 28.6 } });
  const cm = await yt.comments(tok, 'V1', 'UC1');
  assert.deepStrictEqual(cm, [{ text: '會破千億', date: '2026-12-02' }], 'own channel comments are dropped');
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

  // reach.js：只算最近 14 天的影片（V0 是 10 月的不算），觀看數、按讚、留言，和訂閱人數
  const reachRows = await require('./reach').youtube(auth, '2026-12-03');
  const vid = reachRows.filter(r => r.kind === 'post');
  assert.deepStrictEqual(vid.map(r => [r.platform, r.item, r.date, r.type, r.value, r.extra.likes, r.extra.comments]), [['youtube', 'V1', '2026-12-02', 'video', 345, 7, 2]]);
  assert.deepStrictEqual([vid[0].extra.avg_s, vid[0].extra.len_s, vid[0].extra.pct], [21, 74, 29], 'YouTube watch time and percent from Analytics');
  assert.strictEqual(vid[0].extra.thumb, 'https://i.ytimg.com/vi/V1/hqdefault.jpg', 'YouTube thumbnail');
  analyticsOk = false;  // 舊權杖沒有 yt-analytics.readonly：觀看數照寫，只少了留存
  const noW = (await require('./reach').youtube(auth, '2026-12-03')).find(r => r.kind === 'post');
  assert.deepStrictEqual([noW.value, noW.extra.avg_s, noW.extra.len_s], [345, undefined, 74]);
  analyticsOk = true;

  // reach.js：Facebook Reels 留存（毫秒 → 秒）、Instagram 毫秒判斷、watchOf
  const R = require('./reach');
  const fw = await R.fbWatch('https://graph.facebook.com/v27.0', 'access_token=t', { attachments: { data: [{ target: { id: 'VID9' } }] } });
  assert.deepStrictEqual(fw, { avg_s: 9.6, len_s: 80, pct: 12, plays: 310, thumb: 'https://scontent.example/v9.jpg' }, 'FB watch + thumbnail');
  // 權杖少了 read_insights：觀看數全部失敗照樣報錯，但追蹤人數要留下來（2026-12-24）
  const f0 = global.fetch;
  global.fetch = async url => { const u = new URL(url), ok = d => ({ ok: true, status: 200, json: async () => d });
    if (/published_posts$/.test(u.pathname)) return ok({ data: [{ id: 'P1', message: 'x', created_time: '2026-12-24T01:00:00+0000' }] });
    if (/insights$/.test(u.pathname)) return { ok: false, status: 400, json: async () => ({ error: { message: '(#100) The value must be a valid insights metric' } }) };
    return ok({ followers_count: 412, fan_count: 400 }); };
  await assert.rejects(R.facebook({ id: '1', token: 't' }, '2026-12-24'), e => /每一支都抓不到/.test(e.message) && e.rows.length === 1 && e.rows[0].kind === 'audience' && e.rows[0].value === 412);
  global.fetch = f0;
  // 發出時間（台北）放進 extra.t（2026-12-04，後台〈影片〉週曆）
  const stp = R.stamp([{ kind: 'post', published: '2026-12-02T16:30:00Z', extra: { a: 1 } }, { kind: 'audience' }, { kind: 'post', published: '' }]);
  assert.deepStrictEqual([stp[0].extra, stp[1].extra, stp[2].extra], [{ a: 1, t: '00:30' }, undefined, undefined]);
  assert.deepStrictEqual(await R.fbWatch('g', 'q', {}), {}, 'no attachment → nothing');
  assert.deepStrictEqual(R.watchOf(12, null, { skip3: 40 }), { avg_s: 12, skip3: 40 }, 'Instagram has no length → seconds only');
  assert.strictEqual(R.watchOf(120, 60).pct, 100, 'replays never push past 100%');
  // Facebook 觀眾輪廓（2026-12-03，數字取自 12/02 精華 1 的實測回應）：性別不分母不算未知、55 歲以上、台灣以外
  const ag = { 'F.45-54': 4659500, 'M.45-54': 35204220, 'U.55-64': 291654, 'F.55-64': 6628104, 'M.55-64': 67900843, 'F.65+': 7582633, 'M.65+': 76535360 };
  const ct = { 'Taiwan (TW)': 3434, 'United States (US)': 98, 'Malaysia (MY)': 65, 'Hong Kong (HK)': 47 };
  assert.deepStrictEqual(R.audOf({ ag, ct }), { male: 90, o55: 80, abroad: 6 });
  const acc = R.audAcc();
  acc.add({ ag, rg: { 'New Taipei City - Taiwan': 300, 'Taichung - Taiwan': 200, 'California - United States': 100 }, ct });
  acc.add({ ag: { 'F.25-34': 1000 }, rg: { 'Taipei - Taiwan': 100 }, ct: { 'Taiwan (TW)': 10 } });
  const sm = acc.summary();
  assert.ok(sm.n === 2 && sm.region[0][0] === '新北' && sm.region.some(r => r[0] === 'California（United States）'), JSON.stringify(sm.region));
  assert.ok(sm.country[0][0] === '美國' && sm.abroad > 5 && sm.abroad < 7 && Math.abs(sm.g.M + sm.g.F + sm.g.U - 100) < 0.5 && sm.age['65+'] > 0, JSON.stringify(sm));
  assert.strictEqual(R.audAcc().summary(), null, '沒有影片就不寫');
  assert.deepStrictEqual(R.rawOf({ data: [{ name: 'x', period: 'lifetime', values: [{ value: 5 }] }, { name: 'x', period: 'day', values: [{ value: 0 }] }] }), { x: 5 }, 'lifetime 優先');
  assert.strictEqual(vid[0].url, 'https://www.youtube.com/shorts/V1');
  assert.deepStrictEqual(reachRows.filter(r => r.kind === 'audience').map(r => [r.platform, r.value]), [['youtube', 12]]);

  // short_post：YouTube 說明文字有刊頭和網站網址（Shorts 說明的網址不能點，不放帶參數的落地頁）
  const dir = fs.readdirSync('issues').filter(d => fs.existsSync(path.join('issues', d, 'short.json'))).sort().pop();
  const short = JSON.parse(fs.readFileSync(path.join('issues', dir, 'short.json'), 'utf8'));
  const cap = captionOf(short, 'youtube');
  assert.ok(cap.includes(headOf(short)), 'YouTube caption carries the head line used for dedupe');
  assert.ok(cap.includes('https://fiveminute.today') && !cap.includes('?src='), 'plain site link');
  assert.strictEqual(PLATFORMS.zh.youtube, 'youtube-shorts');
  assert.strictEqual(PLATFORMS.en.youtube, 'youtube-shorts-en');

  // Apps Script 收得下這兩個社群紀錄名稱，和曝光紀錄的 youtube
  assert.ok(/REACH_PLATFORMS = \[[^\]]*'youtube'/.test(fs.readFileSync('apps-script/Code.gs', 'utf8')), 'Code.gs REACH_PLATFORMS has youtube');
  const gs = fs.readFileSync('apps-script/Code.gs', 'utf8');
  for (const k of ['youtube-shorts', 'youtube-shorts-en']) assert.ok(gs.includes("'" + k + "'"), 'Code.gs SOCIAL_PLATFORMS has ' + k);

  // 後台：YOUTUBE_FROM 是空白或之後的日期時，短影音不列 YouTube（不會因為還沒開始就顯示沒發）
  const rules = require('../site/admin/rules.js');
  // 英文短影音暫停 FB、IG、Threads（2026-12-02～12-15）：只擋這三個、只擋這段期間；YouTube、TG 英文照發
  assert.deepStrictEqual(['facebook-video-en', 'instagram-reels-en', 'threads-video-en', 'telegram-en-video', 'youtube-shorts-en', 'facebook-video'].map(k => rules.enPaused(k, '2026-12-05')), [true, true, true, false, false, false]);
  assert.deepStrictEqual([rules.enPaused('facebook-video-en', '2026-12-01'), rules.enPaused('facebook-video-en', '2026-12-15'), rules.enPaused('facebook-video-en', '2026-12-16')], [false, true, false]);
  assert.ok(typeof rules.YOUTUBE_FROM === 'string', 'rules.js exports YOUTUBE_FROM');
  assert.ok(!rules.YOUTUBE_FROM || /^\d{4}-\d{2}-\d{2}$/.test(rules.YOUTUBE_FROM), 'YOUTUBE_FROM is blank or a date');
  console.log('test_youtube：全部通過');
})().catch(e => { console.error(e); process.exit(1); });
