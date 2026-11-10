// LINE 官方帳號的 webhook：https://fiveminute-5hu.pages.dev/line/webhook（Cloudflare Pages Function）
// - 讀者在「你的訂閱」頁按「用 LINE 綁定」，LINE 會帶好訊息「綁定 xxxxxxxx」，送出後這裡收到 → 請 Apps Script 記下 LINE userId
// - 傳「取消」或封鎖官方帳號 → 解除綁定
// 為什麼不直接用 Apps Script 當 webhook：Apps Script 讀不到 X-Line-Signature 標頭，無法確認訊息真的來自 LINE。
// 需要的 Pages secrets（.github/workflows/site.yml 部署時從 GitHub secrets 寫入）：
//   LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN、SEND_API_KEY
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const SITE = 'https://fiveminute-5hu.pages.dev';

async function verify(secret, body, sig) {
  if (!secret || !sig) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const b64 = btoa(String.fromCharCode(...mac));
  if (b64.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < b64.length; i++) diff |= b64.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

async function app(env, body) {
  const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: env.SEND_API_KEY, ...body }), redirect: 'follow' });
  return r.json();
}

async function reply(env, token, text) {
  await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN },
    body: JSON.stringify({ replyToken: token, messages: [{ type: 'text', text }] }),
  });
}

const HELP = '這裡是早上五分鐘。\n要在 LINE 收到每天這一期：到「你的訂閱」頁勾選「LINE 通知」，按「用 LINE 綁定」，把帶出來的訊息送出就好。\n'
  + '還沒訂閱的話先到 ' + SITE + ' 訂閱。\n不想收了傳「取消」。';

async function handle(env, ev) {
  const uid = ev.source && ev.source.userId;
  if (!uid) return;
  if (ev.type === 'unfollow') { await app(env, { api: 'lineUnbind', userId: uid }); return; }
  if (ev.type === 'follow') { await reply(env, ev.replyToken, HELP); return; }
  if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
  const t = ev.message.text.trim();
  const m = t.match(/綁定\s*([0-9a-f]{8})/i);
  if (m) {
    const r = await app(env, { api: 'lineBind', code: m[1].toLowerCase(), userId: uid });
    await reply(env, ev.replyToken, r.msg || (r.ok ? '綁定好了！' : '綁定失敗，請稍後再試。'));
  } else if (/^(取消|取消通知|取消 LINE 通知|停止)$/i.test(t)) {
    const r = await app(env, { api: 'lineUnbind', userId: uid });
    await reply(env, ev.replyToken, r.msg || '已取消。');
  } else {
    await reply(env, ev.replyToken, HELP);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  const body = await request.text();
  if (!(await verify(env.LINE_CHANNEL_SECRET, body, request.headers.get('x-line-signature')))) return new Response('bad signature', { status: 401 });
  let events = [];
  try { events = JSON.parse(body).events || []; } catch (e) { return new Response('bad json', { status: 400 }); }
  // LINE 要求很快回 200，實際處理放到背景
  waitUntil(Promise.all(events.map(ev => handle(env, ev).catch(e => console.error('line event', e)))));
  return new Response('ok');
}

export async function onRequestGet() {
  return new Response('LINE webhook', { status: 200 });
}
