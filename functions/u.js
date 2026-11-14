// 一鍵退訂：https://fiveminute.today/u?t=token（Cloudflare Pages Function）
// 信件標頭 List-Unsubscribe-Post: One-Click：Gmail、Apple Mail 的「取消訂閱」按鈕會直接 POST 到這裡，不開任何頁面。
// 有人直接點開（GET）：轉到設定頁，讓他自己按「取消訂閱」（避免信箱的連結掃描器誤觸退訂）。
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const TOKEN = /^[0-9a-f]{32}$/;

export async function onRequestPost({ request }) {
  const t = new URL(request.url).searchParams.get('t') || '';
  if (!TOKEN.test(t)) return new Response('bad token', { status: 400 });
  const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ api: 'unsubscribe', token: t }), redirect: 'follow' });
  return new Response(r.ok ? 'unsubscribed' : 'error', { status: r.ok ? 200 : 502 });
}

export async function onRequestGet({ request }) {
  const t = new URL(request.url).searchParams.get('t') || '';
  return Response.redirect('https://fiveminute.today/' + (TOKEN.test(t) ? '?t=' + t : ''), 302);
}
