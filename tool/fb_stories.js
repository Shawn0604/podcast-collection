// 刪掉 Facebook 自動跟著 Reel 冒出來的限時動態（2026-12-13，使用者：「請你盡全力解決會自動分享限動的問題」）
// 現象：粉專每發一支 Reel（/videos 或 /video_reels 都一樣），Facebook 同一分鐘自動多發一則「相片 · 6秒」限時動態（Reel 分享卡），幾乎 0 人看；
//   粉專「一律將貼文分享到限時動態」是關的，我們的程式也沒有發限動的呼叫。關不掉，就發完自己刪。
// 12/13 實測結果：刪不掉。限動的相片是 Facebook 自己做的（Reel 發出後約 16 秒），API 回「App can only delete photos created by the same app」，
//   post_id／粉專_post_id／卡片編號都回 Unsupported delete request。所以 clean 目前只會報錯，留著 list／who 當查看工具。
// 用法：node tool/fb_stories.js list [小時]｜clean [小時]（預設看最近 26 小時）
//   short_post.js 發完 Facebook 影片後也會呼叫 clean（module.exports.cleanStories）
'use strict';
const fb = require('./facebook');
const GRAPH = 'https://graph.facebook.com/v27.0';
// 實測（12/13）：每支 Reel 發出後 20–55 秒，冒出一則 media_type=photo 的限動。只刪「相片限動、在某支影片發出後 0–5 分鐘內」的；
// 影片限動（例如 12/13 20:18 那則，來源不明）不動
const AFTER = 5 * 60 * 1000;

async function api(method, url, params) {
  const q = new URLSearchParams(params);
  const res = method === 'GET' ? await fetch(url + '?' + q) : await fetch(url + (method === 'DELETE' ? '?' + q : ''), method === 'DELETE' ? { method } : { method, body: q });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(method + ' ' + url.replace(GRAPH, '') + '：' + res.status + ' ' + ((j.error && j.error.message) || ''));
  return j;
}

const t = x => /^\d+$/.test(String(x)) ? Number(x) * (Number(x) < 1e12 ? 1000 : 1) : Date.parse(String(x).replace(/\+0000$/, 'Z'));

async function stories(page) {
  const j = await api('GET', GRAPH + '/' + page.id + '/stories', { fields: 'post_id,status,creation_time,media_type,media_id,url', limit: '50', access_token: page.token });
  return j.data || [];
}

async function videos(page) {
  const get = edge => api('GET', GRAPH + '/' + page.id + '/' + edge, { fields: 'id,created_time,updated_time,description', limit: '50', access_token: page.token }).then(j => j.data || []).catch(e => (console.log('讀不到 ' + edge + '：' + e.message), []));
  return [...await get('video_reels'), ...await get('videos')];
}

// 回傳 { found, deleted, failed: [訊息] }
async function cleanStories(page, hours, dry) {
  hours = hours || 26;
  const since = Date.now() - hours * 3600e3;
  const [ss, vs] = await Promise.all([stories(page), videos(page)]);
  const times = vs.map(v => t(v.created_time)).filter(Boolean);
  const out = { found: 0, deleted: 0, failed: [] };
  for (const s of ss) {
    const at = t(s.creation_time);
    if (!at || at < since || String(s.status || '').toUpperCase() === 'ARCHIVED') continue;
    if (String(s.media_type || '').toLowerCase() !== 'photo') continue;
    if (!times.some(v => at - v >= -30e3 && at - v <= AFTER)) continue;
    out.found++;
    if (dry) continue;
    // post_id 直接刪會回「Unsupported delete request」（12/13 實測）；依序試 粉專_post_id、限動卡片編號（網址裡 base64 的 S:_ISC:編號）、相片 media_id
    const card = (() => { try { const m = Buffer.from(decodeURIComponent((String(s.url).match(/stories\/\d+\/([^/]+)/) || [])[1] || ''), 'base64').toString().match(/(\d+)$/); return m && m[1]; } catch (e) { return null; } })();
    const ids = [page.id + '_' + s.post_id, card, s.media_id].filter(Boolean);
    let ok = false, last = '';
    for (const id of ids) {
      try { await api('DELETE', GRAPH + '/' + id, { access_token: page.token }); ok = true; console.log('刪掉限動 ' + s.post_id + '（用 ' + id + '）'); break; } catch (e) { last = e.message; console.log('試 ' + id + '：' + e.message.slice(0, 120)); }
    }
    if (ok) out.deleted++; else out.failed.push(last.slice(0, 200));
  }
  return out;
}

async function main() {
  const [mode, h] = process.argv.slice(2);
  const page = fb.loadPage(process.env);
  if (!page) throw new Error('沒有設定 Facebook 粉專');
  const hours = Number(h) || 26;
  if (mode === 'list') {
    const since = Date.now() - hours * 3600e3;
    const [ss, vs] = await Promise.all([stories(page), videos(page)]);
    console.log('限時動態 API 回傳 ' + ss.length + ' 則，前 3 則原始：' + JSON.stringify(ss.slice(0, 3)));
    console.log('限時動態（最近 ' + hours + ' 小時）：');
    for (const s of ss.filter(s => t(s.creation_time) >= since)) console.log(JSON.stringify(s));
    console.log('影片（最近 ' + hours + ' 小時）：');
    for (const v of vs.filter(v => t(v.created_time) >= since)) console.log(v.id, v.created_time, String(v.description || '').slice(0, 30).replace(/\n/g, ' '));
    const r = await cleanStories(page, hours, true);
    console.log('會刪：' + r.found + ' 則');
    return;
  }
  if (mode === 'sched') {  // 粉專有沒有排程中的貼文／影片（Reddit：排程貼文會把「總是分享到限時動態」打開，12/13）
    const tryGet = async (edge, params) => { try { return JSON.stringify((await api('GET', GRAPH + '/' + page.id + '/' + edge, { ...params, access_token: page.token })).data).slice(0, 1500); } catch (e) { return e.message.slice(0, 200); } };
    console.log('scheduled_posts', await tryGet('scheduled_posts', { fields: 'id,message,scheduled_publish_time,created_time', limit: '50' }));
    console.log('videos 未發布', await tryGet('videos', { fields: 'id,description,published,scheduled_publish_time,created_time', limit: '50', type: 'uploaded' }).then(x => x));
    console.log('promotable 未發布', await tryGet('promotable_posts', { fields: 'id,message,is_published,scheduled_publish_time', is_published: 'false', limit: '50' }));
    return;
  }
  if (mode === 'vid') {  // 最近幾支影片看不看得到（no_story 試驗用）
    const j = await api('GET', GRAPH + '/' + page.id + '/videos', { fields: 'id,created_time,permalink_url,published,status,description', limit: '3', access_token: page.token });
    for (const v of j.data || []) console.log(JSON.stringify({ id: v.id, at: v.created_time, url: v.permalink_url, published: v.published, status: v.status && v.status.video_status, d: String(v.description || '').slice(0, 20) }));
    const r = await api('GET', GRAPH + '/' + page.id + '/video_reels', { fields: 'id,created_time', limit: '3', access_token: page.token }).catch(e => ({ data: [e.message] }));
    console.log('video_reels', JSON.stringify(r.data));
    return;
  }
  if (mode === 'who') {  // 查限動是哪個應用程式發的（12/13 找原因用）
    const ss = (await stories(page)).slice(0, 3);
    const tryGet = async (id, fields) => { try { return await api('GET', GRAPH + '/' + id, { fields, access_token: page.token }); } catch (e) { return { error: e.message.slice(0, 160) }; } };
    for (const s of ss) {
      console.log('限動', s.post_id, s.media_type);
      console.log(' media', JSON.stringify(await tryGet(s.media_id, 'id,from,created_time,name,link,album,can_delete,page_story_id,images')).slice(0, 600));
      console.log(' post', JSON.stringify(await tryGet(s.post_id, 'id,application,from,created_time,status_type,permalink_url')).slice(0, 600));
      console.log(' page_post', JSON.stringify(await tryGet(page.id + '_' + s.post_id, 'id,application,from,created_time,status_type,permalink_url')).slice(0, 600));
    }
    const vs = (await videos(page)).slice(0, 2);
    for (const v of vs) console.log('影片', v.id, JSON.stringify(await tryGet(v.id, 'id,application,from,created_time,post_id,permalink_url')).slice(0, 400));
    console.log('subscribed_apps', JSON.stringify(await tryGet(page.id + '/subscribed_apps', 'id,name')).slice(0, 600));
    console.log('me', JSON.stringify(await api('GET', GRAPH + '/debug_token', { input_token: page.token, access_token: page.token }).catch(e => ({ error: e.message }))).slice(0, 300));
    return;
  }
  if (mode === 'clean') {
    const r = await cleanStories(page, hours, false);
    console.log('跟著影片冒出來的限動：' + r.found + ' 則，刪掉 ' + r.deleted + ' 則' + (r.failed.length ? '；刪不掉：' + r.failed.join('｜') : ''));
    if (r.failed.length) process.exitCode = 1;
    return;
  }
  throw new Error('用法：node tool/fb_stories.js list|clean [小時]');
}

module.exports = { cleanStories };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
