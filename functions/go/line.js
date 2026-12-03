// 加 LINE 好友的短連結：https://fiveminute.today/go/line?src=facebook_comment&v=2026-12-03（Cloudflare Pages Function；2026-12-03）
// 使用者：觀眾多是長輩，從 FB 影片到訂閱要走 5 步。FB 留言的連結改成這個：點了直接打開 LINE 的加好友畫面（加好友就完成訂閱，
// functions/line/webhook.js），中間先記一次「點了加 LINE」（Apps Script evLog，事件 go_line、頁面 go、來源 src），後台〈研究〉看得到。
// v：哪一支影片（日期，傍晚那支多 b），只給 tool/short_post.js 判斷這則留言貼過沒，不記
// 讀不到 LINE 帳號（/line.json）就退回首頁的訂閱框
import { logEvent, SRC_RE } from '../ev.js';

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const src = String(url.searchParams.get('src') || 'direct').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30) || 'direct';
  logEvent(env, waitUntil, 'go_line', 'go', SRC_RE.test(src) ? src : 'direct');
  let id = '';
  try {
    const r = await env.ASSETS.fetch(new URL('/line.json', url.origin));
    if (r.ok) id = String((await r.json()).basicId || '').replace(/^@/, '');
  } catch (e) { /* 退回首頁 */ }
  const to = /^[0-9a-z_.-]{3,20}$/i.test(id) ? 'https://line.me/R/ti/p/' + encodeURIComponent('@' + id) : url.origin + '/?src=' + encodeURIComponent(src);
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } });
}
