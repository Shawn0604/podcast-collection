// 深度解說（使用者 2026-12-12：學價值股雷達，要一支流量也很高的長版）發到 Facebook：影片檔直接上傳（不經過 fiveminute-shorts 網址）
// 用法：node tool/post_long.js issues/日期/long 影片.mp4 [縮圖.jpg]（.github/workflows/long.yml 手動跑；影片在本機做好、放在 GitHub release）
//   Reels 專用上傳（/video_reels，二進位檔）→ 發布 → 換縮圖（cover.js 那張）→ 粉專自己留訂閱連結。說明文字裡有「早上五分鐘｜深度解說｜日期」，重跑會跳過
const fs = require('fs'), path = require('path');
const fb = require('./facebook');
const { captionOf, headOf, uploadThumb, facebookComment } = require('./short_post');
const GRAPH = 'https://graph.facebook.com/v27.0';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(method, url, params) {
  const u = new URL(url), opt = { method };
  if (method === 'GET') Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  else opt.body = new URLSearchParams(params);
  const r = await fetch(u, opt), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Facebook ' + r.status + ' ' + ((j.error && j.error.message) || JSON.stringify(j).slice(0, 200)));
  return j;
}

async function main() {
  // 2026-12-15 起長片不發 Facebook（使用者 2026-12-14「好，照 7 點改」：FB 影片要 60 秒以內，2–3 分鐘以上只放 YouTube；rules.js FB_LONG_STOP）
  if (require('../site/admin/rules').fbLongStopped(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10))) { console.log('2026-12-15 起長片不發 Facebook（只放 YouTube），不貼'); return; }
  const [dir, mp4, jpg] = process.argv.slice(2);
  if (!mp4) throw new Error('用法：node tool/post_long.js issues/日期/long 影片.mp4 [縮圖.jpg]');
  const short = JSON.parse(fs.readFileSync(path.join(dir, 'short.json'), 'utf8'));
  if (short.series !== '深度解說') throw new Error('這支不是深度解說（series）');
  const page = fb.loadPage(process.env);
  if (!page) throw new Error('沒有設定 Facebook 粉專');
  const head = headOf(short), description = captionOf(short, 'facebook');
  const list = async edge => (await api('GET', GRAPH + '/' + page.id + '/' + edge, { fields: 'id,description', limit: '25', access_token: page.token }).catch(() => ({}))).data || [];
  const old = [...await list('video_reels'), ...await list('videos')].find(v => String(v.description || '').includes(head));
  if (old) { console.log('已經貼過（' + old.id + '），跳過'); return; }
  const buf = fs.readFileSync(mp4);
  console.log('上傳 ' + path.basename(mp4) + '（' + (buf.length / 1048576).toFixed(1) + ' MB）');
  const st = await api('POST', GRAPH + '/' + page.id + '/video_reels', { upload_phase: 'start', access_token: page.token });
  const r = await fetch('https://rupload.facebook.com/video-upload/v27.0/' + st.video_id, { method: 'POST', headers: { Authorization: 'OAuth ' + page.token, offset: '0', file_size: String(buf.length) }, body: buf });
  const up = await r.json().catch(() => null);
  if (!r.ok || !up || !up.success) throw new Error('Facebook 上傳失敗 ' + r.status + ' ' + JSON.stringify(up).slice(0, 200));
  for (let i = 0; i < 30; i++) {
    const s = await api('GET', GRAPH + '/' + st.video_id, { fields: 'status', access_token: page.token }).catch(() => null);
    const u = s && s.status && s.status.uploading_phase;
    if (u && u.status === 'error') throw new Error('Facebook 收不到影片檔');
    if (u && u.status === 'complete') break;
    await sleep(6000);
  }
  await api('POST', GRAPH + '/' + page.id + '/video_reels', { upload_phase: 'finish', video_id: st.video_id, video_state: 'PUBLISHED', title: short.title, description, access_token: page.token });
  for (let i = 0; i < 40; i++) {
    await sleep(9000);
    const s = await api('GET', GRAPH + '/' + st.video_id, { fields: 'status', access_token: page.token }).catch(() => null);
    const v = s && s.status; if (!v) continue;
    if (v.video_status === 'error' || (v.processing_phase && v.processing_phase.status === 'error') || (v.publishing_phase && v.publishing_phase.status === 'error')) throw new Error('Facebook 處理失敗：' + JSON.stringify(v).slice(0, 300));
    if (v.publishing_phase && v.publishing_phase.status === 'complete') { console.log('已發布'); break; }
  }
  console.log('Facebook 影片：' + st.video_id + '　https://www.facebook.com/reel/' + st.video_id);
  if (jpg && fs.existsSync(jpg)) {
    const ok = await uploadThumb(st.video_id, fs.readFileSync(jpg), page);
    console.log(ok === true ? '縮圖：已換成封面' : '注意：縮圖沒換成：' + ok);
  }
  short.fbVideo = st.video_id;
  try { console.log('訂閱留言：' + await facebookComment(short, page, 'facebook_long')); } catch (e) { console.log('注意：訂閱留言沒放上：' + e.message); }
}
main().catch(e => { console.error(e.message); process.exit(1); });
