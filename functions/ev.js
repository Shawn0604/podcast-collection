// 訂閱每一步的匿名計數：https://fiveminute.today/ev（Cloudflare Pages Function；2026-12-03，成長計畫 G-2026-11-30-1）
// 網站（site/index.html 的 ev()）用 navigator.sendBeacon 送 {e, p, s}：e＝哪一步、p＝哪種頁面、s＝來源（?src= 的類別）。
// 這裡只檢查格式，再用 SEND_API_KEY 轉給 Apps Script evLog（每天每種組合一列、只記次數；不記 Email、不記是誰）。
// 回 204，不讓讀者等 Apps Script
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
export const EVENTS = ['box', 'line', 'email', 'google', 'tg', 'ok', 'fb'];
export const PAGES = ['home', 'issue', 'v', 'learn', 'podcast', 'company', 'tool', 'other', 'en'];
export const SRC_RE = /^[a-z0-9_.-]{1,30}$/;

export function logEvent(env, waitUntil, e, p, s) {
  if (!env.SEND_API_KEY) return;
  waitUntil(fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: env.SEND_API_KEY, api: 'evLog', e, p, s }), redirect: 'follow' }).catch(() => {}));
}

export async function onRequestPost({ request, env, waitUntil }) {
  let b = {};
  try { b = JSON.parse(await request.text()); } catch (e) { return new Response('bad json', { status: 400 }); }
  const e = String(b.e || ''), p = String(b.p || ''), s = String(b.s || 'direct').toLowerCase().slice(0, 30);
  if (!EVENTS.includes(e) || !PAGES.includes(p) || !SRC_RE.test(s)) return new Response('bad event', { status: 400 });
  logEvent(env, waitUntil, e, p, s);
  return new Response(null, { status: 204 });
}

export async function onRequestGet() {
  return new Response('ev', { status: 200 });
}
