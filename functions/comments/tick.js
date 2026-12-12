// 留言回覆：https://fiveminute.today/comments/tick（Cloudflare Pages Function；使用者 2026-12-03）
// Facebook 粉專有新留言 → Telegram 私訊使用者，附 AI 寫的建議回覆；按「✅ 送出」或直接回覆那則訊息才用粉專身分回覆（functions/telegram/webhook.js）。
// 誰呼叫：Apps Script 的 commentTick（每 15 分鐘，帶 SEND_API_KEY 和上次的 state；這裡回傳新的 state，Apps Script 存回指令碼屬性 comment_state）。
// 讀哪些：粉專最近 7 天的貼文（/feed）和影片（/videos、/video_reels，短影音發在這裡）底下的留言；粉專已經回過的、含「訂閱」的（Meta 自動私訊）、只有貼圖的不通知。
// 邏輯在 lib/comment_reply.mjs（tool/test_comments.mjs）。見 docs/admin.md〈留言回覆〉。
// Pages secrets：SEND_API_KEY、TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT、GEMINI_API_KEY、FB_PAGE_TOKEN＋FB_PAGE_ID
//   （site.yml 從 state/facebook_token.enc 解出來寫入，和發文用同一個粉專權杖）
// { key, dry: true, suggest? }：只回傳會通知哪些（suggest：附 Gemini 的建議），不私訊、不寫 state；health.yml action=comments 用
import * as C from '../../lib/comment_reply.mjs';
import { tg } from '../health/tick.js';

export const GRAPH = 'https://graph.facebook.com/v27.0';
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
const SUB = 'comments.filter(toplevel).order(reverse_chronological).limit(25){id,message,created_time,from,permalink_url,comments.limit(25){id,message,created_time,from,permalink_url}}';

export async function graph(env, path, params, method) {
  const q = new URLSearchParams(Object.assign({}, params || {}, { access_token: env.FB_PAGE_TOKEN }));
  const r = await fetch(GRAPH + path + (method === 'POST' ? '' : '?' + q), method === 'POST' ? { method: 'POST', body: q } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error('Facebook ' + r.status + ' ' + ((j.error && j.error.message) || '').slice(0, 160));
  return j;
}
// 粉專編號：FB_PAGE_ID，沒有就問 /me（粉專權杖的 me 就是粉專）
export async function pageId(env) {
  if (env.FB_PAGE_ID && env.FB_PAGE_ID !== 'me') return String(env.FB_PAGE_ID);
  return String((await graph(env, '/me', { fields: 'id' })).id);
}

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!env.SEND_API_KEY || b.key !== env.SEND_API_KEY) return json({ ok: false, error: 'unauthorized' }, 401);
  const state = b.state || {};
  if (!env.FB_PAGE_TOKEN) return json({ ok: false, error: 'no FB_PAGE_TOKEN', state });
  if (!b.dry && !(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_OWNER_CHAT)) return json({ ok: false, error: 'no TELEGRAM_OWNER_CHAT', state }, 500);
  const now = Date.now();
  let posts = [], pid = '', errors = [];
  try {
    pid = await pageId(env);
    const since = String(Math.floor((now - C.WINDOW_DAYS * 864e5) / 1000));
    const got = await Promise.allSettled([
      graph(env, '/' + pid + '/feed', { fields: 'id,message,created_time,permalink_url,' + SUB, since, limit: '20' }),
      graph(env, '/' + pid + '/videos', { fields: 'id,description,title,created_time,permalink_url,' + SUB, since, limit: '20' }),
    ]);
    got.forEach((g, i) => { if (g.status === 'fulfilled') posts = posts.concat(g.value.data || []); else errors.push((i ? 'videos：' : 'feed：') + g.reason.message); });
    if (got.every(g => g.status === 'rejected')) throw new Error(errors.join('；'));
    // 2026-12-12 起短影音改用 Reels 專用上傳（tool/short_post.js）：再讀 /video_reels 當保險，同一支只算一次；讀不到不算錯
    try {
      const reels = await graph(env, '/' + pid + '/video_reels', { fields: 'id,description,title,created_time,permalink_url,' + SUB, limit: '20' });
      const seen = new Set(posts.map(p => p.id));
      posts = posts.concat((reels.data || []).filter(p => !seen.has(p.id) && Date.parse(p.created_time) >= Number(since) * 1000));
    } catch (e) { /* 只是保險 */ }
  } catch (e) { return json({ ok: false, error: String(e.message || e), state: Object.assign({}, state, { err: String(e.message || e).slice(0, 200), errAt: now }) }); }
  const r = C.pickNew(posts, state, pid, now);
  if (b.dry) {
    // suggest：順便請 Gemini 寫建議（看寫得好不好），一樣不私訊
    const would = [];
    for (const c of r.picked) {
      const w = { post: c.post.slice(0, 40), text: c.text.slice(0, 80), at: new Date(c.at).toISOString(), toOurs: c.toOurs };
      if (b.suggest && env.GEMINI_API_KEY) Object.assign(w, await C.suggest({ post: c.post, comment: c.text, toOurs: c.toOurs, key: env.GEMINI_API_KEY }));
      would.push(w);
    }
    return json({ ok: true, dry: true, posts: posts.length, errors, waiting: r.waiting, would });
  }
  const sent = [], failed = [];
  for (const c of r.picked) {
    // Apps Script 最多等 60 秒；超過 35 秒就先停，剩下的下一輪再發（沒送出的不算看過）
    if (Date.now() - now > 35000) break;
    let s = env.GEMINI_API_KEY ? await C.suggest({ post: c.post, comment: c.text, toOurs: c.toOurs, key: env.GEMINI_API_KEY }) : { error: '沒有設定 GEMINI_API_KEY' };
    if (s.error) s = { reply: C.FALLBACK, note: '', error: s.error };
    try { await tg(env, C.cardText(c, s, now), false, C.cardButtons(c.id, c.url, !!s.reply)); sent.push(c.key); }
    catch (e) { failed.push(String(e.message || e).slice(0, 120)); }
  }
  const next = C.nextState(state, r.picked, sent, r.waiting, now);
  if (errors.length) next.err = errors.join('；').slice(0, 200);
  return json({ ok: true, posts: posts.length, sent: sent.length, waiting: r.waiting, failed, errors, state: next });
}

export async function onRequestGet() {
  return new Response('comments tick', { status: 200 });
}
