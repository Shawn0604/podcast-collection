// 網站 API 轉送：https://fiveminute.today/api（Cloudflare Pages Function；2026-12-14）
// 大陸連不到 script.google.com，訂閱框、設定頁、登入原本都直接呼叫 Apps Script，大陸讀者按了沒反應。
// 網站（site/index.html 的 api()）改成先呼叫同網域的 /api，這裡原封不動轉給 Apps Script，回應也原封不動傳回。
// 不加任何金鑰：能做的事和直接呼叫 Apps Script 完全一樣（要 SEND_API_KEY 的動作，讀者本來就做不到）。
// 這裡連不上時，網站會再直接試一次 Apps Script（大陸以外的讀者不受影響）。
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
export const MAX_BODY = 64 * 1024;

const json = (o, status) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request }) {
  const body = await request.text();
  if (body.length > MAX_BODY) return json({ ok: false, msg: 'too large' }, 413);
  try { JSON.parse(body); } catch (e) { return json({ ok: false, msg: 'bad json' }, 400); }
  let r;
  try {
    r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
  } catch (e) {
    return json({ ok: false, msg: 'upstream' }, 502);
  }
  const text = await r.text();
  try { JSON.parse(text); } catch (e) { return json({ ok: false, msg: 'upstream' }, 502); }
  return new Response(text, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export async function onRequestGet() {
  return new Response('api', { status: 200 });
}
