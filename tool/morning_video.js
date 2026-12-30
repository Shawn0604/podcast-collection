#!/usr/bin/env node
// 供應鏈動畫的影片上傳（supply_fb.js 用），還有「早晨日報」粉專排程的查看和取消（.github/workflows/morning_video.yml 手動跑）。見 docs/watch.md
//   node tool/morning_video.js list                列出還沒發出的排程，不改任何東西
//   node tool/morning_video.js cancel 貼文編號      取消一則還沒發出的
// - 只讀 state/morning_token.enc，不會發到「早上五分鐘」
'use strict';
const fs = require('fs'), path = require('path');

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
  await post({ upload_phase: 'finish', upload_session_id: st.upload_session_id, title, description: text, ...(at ? { published: 'false', unpublished_content_type: 'SCHEDULED', scheduled_publish_time: at } : {}) });
  // 封面換不成只提醒，影片照排
  if (fs.existsSync(thumb)) { const ok = await require('./short_post').uploadThumb(st.video_id, fs.readFileSync(thumb), page).catch(e => e.message); console.log(ok === true ? '封面換好了' : '注意：封面沒換成：' + ok); }
  return st.video_id;
}

// supply_fb.js 用：從 Release 下載 video.mp4、thumb.jpg 再上傳，at 是 null 就直接發
async function publish(page, tag, title, text, at) {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'film-')), base = 'https://github.com/' + (process.env.GITHUB_REPOSITORY || 'Shawn0604/podcast-collection') + '/releases/download/' + encodeURIComponent(tag) + '/';
  try {
    for (const f of ['video.mp4', 'thumb.jpg']) {
      const r = await fetch(base + f); if (!r.ok) throw new Error('下載 ' + tag + '/' + f + ' ' + r.status);
      fs.writeFileSync(path.join(dir, f), Buffer.from(await r.arrayBuffer()));
    }
    return await upload(page, path.join(dir, 'video.mp4'), path.join(dir, 'thumb.jpg'), title, text, at);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function main([cmd, id]) {
  const fb = require('./facebook'), page = fb.loadStored(process.env, fb.MORNING_STORE);
  if (!page || page.id !== fb.MORNING_PAGE_ID) throw new Error('讀不到早晨日報粉專的權杖');
  if (cmd === 'cancel') {
    const p = (await scheduled(fb, page)).find(x => x.id === id); if (!p) throw new Error('排程裡沒有這一則：' + id);
    await fb.call('POST', fb.GRAPH + '/' + p.id, { method: 'delete', access_token: page.token }); console.log('取消：' + show(p.scheduled_publish_time) + '　' + first(p.message));
  } else if (cmd !== 'list') throw new Error('用法：node tool/morning_video.js list｜cancel 貼文編號');
  for (const p of await scheduled(fb, page)) console.log('還沒發出：' + show(p.scheduled_publish_time) + '　' + p.id + '　' + first(p.message));
  const v = (await fb.call('GET', fb.GRAPH + '/' + page.id + '/videos', { fields: 'id,title,description,published,scheduled_publish_time,status,length', limit: '5', access_token: page.token })).data || [];
  for (const x of v) console.log('影片：' + x.id + '　' + (x.published ? '已公開' : '未公開') + (x.scheduled_publish_time ? '　' + show(x.scheduled_publish_time) : '') + '　' + ((x.status || {}).video_status || '') + '　' + (x.length || '?') + ' 秒　' + first(x.description));
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { publish };
