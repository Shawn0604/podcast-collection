// LINE 官方帳號的 webhook：https://fiveminute-5hu.pages.dev/line/webhook（Cloudflare Pages Function）
// - 加好友（或傳「訂閱」）＝ 用 LINE 訂閱：Apps Script lineFollow 建一筆 LINE 訂閱者，回歡迎訊息＋最新一期卡片
// - 讀者在「你的訂閱」頁按「用 LINE 綁定」，LINE 會帶好訊息「綁定 xxxxxxxx」，送出後這裡收到 → 請 Apps Script 記下 LINE userId
// - 傳「取消」或封鎖官方帳號 → 解除綁定
// - 網站「用 LINE 登入」：讀者傳 6 位數號碼 → Apps Script lineLogin 把這個人接到那個網頁
// 為什麼不直接用 Apps Script 當 webhook：Apps Script 讀不到 X-Line-Signature 標頭，無法確認訊息真的來自 LINE。
// 需要的 Pages secrets（.github/workflows/site.yml 部署時從 GitHub secrets 寫入）：
//   LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN、SEND_API_KEY
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
import { lineCard, SITE } from '../../lib/line_card.mjs';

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

// 回覆（reply）不算在每月推播額度裡。每則可以是字串或已經組好的訊息
async function reply(env, token, ...msgs) {
  const messages = msgs.filter(Boolean).map(m => typeof m === 'string' ? { type: 'text', text: m } : m).slice(0, 5);
  await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN },
    body: JSON.stringify({ replyToken: token, messages }),
  });
}
// 最新一期的卡片（部署時做好的 /latest.json）。view＝這個人的閱讀碼：「看全文」連到他自己的版本（和他的 Email 一樣）
async function latestCard(view) {
  try {
    const r = await fetch(SITE + '/latest.json'); if (!r.ok) return null; const s = await r.json();
    return s.date ? lineCard(s, view ? { url: SITE + '/issues/' + s.date + '/?v=' + view } : {}) : null;
  } catch (e) { return null; }
}
async function follow(env, ev, uid, call) {
  const r = await (call || (b => app(env, b)))({ api: 'lineFollow', userId: uid });
  if (!r.ok) { await reply(env, ev.replyToken, r.msg || '訂閱失敗，請稍後再試，或到 ' + SITE + ' 用 Email 訂閱。'); return; }
  const tail = '\n\n用下面的選單可以看今天這期、過去各期，或調整設定。\n\n網站上有顯示 6 位數號碼的話，直接傳過來，網站就會認得你。';
  const card = r.already ? null : await latestCard();
  await reply(env, ev.replyToken, r.msg + tail, card ? '先看看最近一期 👇' : null, card);
}

const HELP = '早上五分鐘：週一到週五早上 9 點前，在這裡收到當天要記住的 3 件事。\n\n'
  + '用下面的選單最方便：\n'
  + '・今天這期：最近一期的重點，可以看全文、下載 PDF\n'
  + '・過去各期：以前的每一期\n'
  + '・分享給朋友：把訂閱連結傳給家人朋友\n'
  + '・我的設定：選要看的內容（LINE 和 Email 一樣）、停止訂閱\n\n'
  + '也可以直接打字：「最新」「訂閱」「取消」。\n'
  + '想在電腦或其他瀏覽器看自己的設定：網站右上角按「登入」，把畫面上的 6 位數號碼傳到這裡。\n'
  + 'LINE 和 Email 的內容一樣，都照「我的設定」勾的排。網站：' + SITE;

// LINE 顯示名稱和大頭貼：一起帶給 Apps Script 存起來，網站才能顯示「你是用哪個 LINE 帳號」
async function profileOf(env, uid) {
  try {
    const r = await fetch('https://api.line.me/v2/bot/profile/' + uid, { headers: { Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN } });
    if (!r.ok) return null;
    const p = await r.json();
    return { name: p.displayName || '', pic: p.pictureUrl || '' };
  } catch (e) { return null; }
}

async function handle(env, ev) {
  const uid = ev.source && ev.source.userId;
  if (!uid) return;
  if (ev.type === 'unfollow') { await app(env, { api: 'lineUnbind', userId: uid }); return; }
  // 這次事件裡呼叫 Apps Script 都附上名稱和大頭貼（有變才會寫入）
  const prof = await profileOf(env, uid);
  const call = body => app(env, prof ? { ...body, profile: prof } : body);
  if (ev.type === 'follow') { await follow(env, ev, uid, call); return; }
  if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
  const t = ev.message.text.trim();
  const m = t.match(/綁定\s*([0-9a-f]{8})/i);
  // 網站上「用 LINE 登入」給的 6 位數號碼（「登入 123456」或只打數字都可以）
  const login = t.match(/^(?:登入|登錄|login)?\s*(\d{6})$/i);
  if (login) {
    const r = await call({ api: 'lineLogin', code: login[1], userId: uid });
    await reply(env, ev.replyToken, r.msg || (r.ok ? '網站登入好了。' : '登入失敗，請回網頁重新拿一組號碼。'));
  } else if (m) {
    const r = await call({ api: 'lineBind', code: m[1].toLowerCase(), userId: uid });
    await reply(env, ev.replyToken, r.msg || (r.ok ? '綁定好了！' : '綁定失敗，請稍後再試。'));
  } else if (/^(訂閱|開始|subscribe)$/i.test(t)) {
    await follow(env, ev, uid, call);
  } else if (/^(設定|我的設定|修改|喜好)$/.test(t)) {
    const r = await call({ api: 'lineManage', userId: uid });
    // LINE 和 Email 收到的內容一樣，都照這頁的勾選
    await reply(env, ev.replyToken, r.ok
      ? '這是你的設定頁' + (r.email ? '（' + r.email + '）' : '') + '：可以選要看哪些、追哪些 Podcast／YouTube／球隊，或停止訂閱。LINE 點開的全文會照你勾的排。\n' + r.manage
      : (r.msg || '找不到你的訂閱。'));
  } else if (/^(怎麼用|說明|幫助|help|\?|？)$/i.test(t)) {
    await reply(env, ev.replyToken, HELP);
  } else if (/^(最新|今天|今日|今天這期)$/.test(t)) {
    const me = await call({ api: 'lineManage', userId: uid }).catch(() => ({}));
    const card = await latestCard(me && me.ok ? me.view : '');
    await reply(env, ev.replyToken, card || '還沒有可以看的一期。');
  } else if (/^(取消|取消訂閱|取消通知|取消 LINE 通知|停止)$/i.test(t)) {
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
