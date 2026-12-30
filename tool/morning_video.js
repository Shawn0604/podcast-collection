#!/usr/bin/env node
// 供應鏈動畫排進「早晨日報」粉專（使用者 2026-12-30：「排明天墨爾本 12:00（台北 09:00）發到早晨日報，不碰現有排程」）。
// 影片在使用者電腦做好，放 GitHub Release（tag morning-video-日期），.github/workflows/morning_video.yml 手動下載後跑這支。見 docs/watch.md
//   node tool/morning_video.js schedule DIR 時間   DIR 裡的 video.mp4、thumb.jpg、post.txt（第一行是標題）；時間是 ISO（2026-12-31T09:00+08:00）
//   node tool/morning_video.js list                列出這個粉專還沒發出的排程（文章和影片都有），不改任何東西
// - 只讀 state/morning_token.enc，不會發到「早上五分鐘」；不寫 state/，和 supply_fb.js 每天那篇互不影響
// - 同一個標題已經排過或發過就跳過，重跑不會重複發；要取消，在 Meta 商業套件刪掉排程
'use strict';
const fs = require('fs'), path = require('path');

const MIN = 60e3;
// 時間要寫時區；Facebook 的排程要在 10 分鐘以後、30 天以內
function when(iso, now) {
  const at = /(Z|[+-]\d\d:\d\d)$/.test(String(iso)) ? Date.parse(iso) : NaN;
  if (!at) throw new Error('時間要寫成 2026-12-31T09:00+08:00：' + iso);
  if (at - now < 15 * MIN || at - now > 29 * 24 * 60 * MIN) throw new Error('排程要在 15 分鐘以後、29 天以內：' + iso);
  return Math.floor(at / 1000);
}
const first = s => String(s || '').trim().split('\n')[0].trim();
const show = t => new Date((typeof t === 'number' ? t * 1000 : Date.parse(t)) + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + '（台北）';

async function scheduled(fb, page) {
  return (await fb.call('GET', fb.GRAPH + '/' + page.id + '/scheduled_posts', { fields: 'id,message,scheduled_publish_time', limit: '50', access_token: page.token })).data || [];
}

// 分段上傳（start → transfer → finish，和 interview.js 同一種做法），at 是 Unix 秒：Facebook 自己到時間發
async function upload(page, file, thumb, title, text, at) {
  const post = async (fields, blob) => {
    const form = new FormData();
    form.append('access_token', page.token);
    for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
    if (blob) form.append('video_file_chunk', blob, 'chunk.mp4');
    const r = await fetch('https://graph-video.facebook.com/v27.0/' + page.id + '/videos', { method: 'POST', body: form }), j = await r.json().catch(() => null);
    if (!r.ok || !j || j.error) throw new Error('Facebook 影片（' + fields.upload_phase + '）' + r.status + ' ' + ((j && j.error && j.error.message) || ''));
    return j;
  };
  const buf = fs.readFileSync(file), st = await post({ upload_phase: 'start', file_size: buf.length });
  for (let a = Number(st.start_offset), b = Number(st.end_offset); a < b;) {
    const t = await post({ upload_phase: 'transfer', upload_session_id: st.upload_session_id, start_offset: a }, new Blob([buf.subarray(a, b)], { type: 'video/mp4' }));
    a = Number(t.start_offset); b = Number(t.end_offset);
  }
  await post({ upload_phase: 'finish', upload_session_id: st.upload_session_id, title, description: text, published: 'false', unpublished_content_type: 'SCHEDULED', scheduled_publish_time: at });
  // 封面換不成只提醒，影片照排
  if (fs.existsSync(thumb)) { const ok = await require('./short_post').uploadThumb(st.video_id, fs.readFileSync(thumb), page).catch(e => e.message); console.log(ok === true ? '封面換好了' : '注意：封面沒換成：' + ok); }
  return st.video_id;
}

// 讀不到清單就丟錯，寧可不排也不要重複發
async function schedule(o) {
  const { fb, page, upload, dir, iso, now } = o, at = when(iso, now), text = fs.readFileSync(path.join(dir, 'post.txt'), 'utf8').replace(/\r\n/g, '\n').trim(), title = first(text);
  if (!title) throw new Error('post.txt 是空的');
  const vids = (await fb.call('GET', fb.GRAPH + '/' + page.id + '/videos', { fields: 'id,description', limit: '25', access_token: page.token })).data || [];
  const old = (await scheduled(fb, page)).find(p => first(p.message) === title) || vids.find(v => first(v.description) === title);
  if (old) { console.log('已經排過或發過（' + old.id + '），跳過'); return null; }
  const id = await upload(page, path.join(dir, 'video.mp4'), path.join(dir, 'thumb.jpg'), title, text, at);
  console.log('影片排好了：' + id + '　' + show(at) + '　' + title);
  return id;
}

async function main([cmd, dir, iso]) {
  const fb = require('./facebook'), page = fb.loadStored(process.env, fb.MORNING_STORE);
  if (!page || page.id !== fb.MORNING_PAGE_ID) throw new Error('讀不到早晨日報粉專的權杖');
  if (cmd === 'schedule' && dir && iso) await schedule({ fb, page, upload, dir, iso, now: Date.now() });
  else if (cmd !== 'list') throw new Error('用法：node tool/morning_video.js schedule DIR 時間｜list');
  for (const p of await scheduled(fb, page)) console.log('還沒發出：' + show(p.scheduled_publish_time) + '　' + p.id + '　' + first(p.message));
  const v = (await fb.call('GET', fb.GRAPH + '/' + page.id + '/videos', { fields: 'id,title,description,published,scheduled_publish_time,status,length', limit: '5', access_token: page.token })).data || [];
  for (const x of v) console.log('影片：' + x.id + '　' + (x.published ? '已公開' : '未公開') + (x.scheduled_publish_time ? '　' + show(x.scheduled_publish_time) : '') + '　' + ((x.status || {}).video_status || '') + '　' + (x.length || '?') + ' 秒　' + first(x.description));
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { when, schedule };
