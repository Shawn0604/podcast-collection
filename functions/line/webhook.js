// LINE 官方帳號的 webhook：https://fiveminute-5hu.pages.dev/line/webhook（Cloudflare Pages Function）
// - 中英文都有：回覆、卡片、選單照讀者的語言（Apps Script 回的 lang）；傳「English」「中文」換語言（Email 也一起換）
// - 加好友（或傳「訂閱」）＝ 用 LINE 訂閱：Apps Script lineFollow 建一筆 LINE 訂閱者，回歡迎訊息＋最新一期卡片
// - 讀者在「你的訂閱」頁按「用 LINE 綁定」，LINE 會帶好訊息「綁定 xxxxxxxx」，送出後這裡收到 → 請 Apps Script 記下 LINE userId
// - 傳「取消」或封鎖官方帳號 → 解除綁定
// - 網站「用 LINE 登入／訂閱」：讀者傳 6 位數號碼 → Apps Script lineLogin 把這個人接到那個網頁（英文網站拿的號碼＝英文）
// 為什麼不直接用 Apps Script 當 webhook：Apps Script 讀不到 X-Line-Signature 標頭，無法確認訊息真的來自 LINE。
// 需要的 Pages secrets（.github/workflows/site.yml 部署時從 GitHub secrets 寫入）：
//   LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN、SEND_API_KEY
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
import { lineCard, SITE } from '../../lib/line_card.mjs';
import { syncMenu } from '../../lib/line_menu.mjs';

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
// 最新一期的卡片（部署時做好的 /latest.json，英文 /en/latest.json）。view＝這個人的閱讀碼：「看全文」連到他自己的版本（和他的 Email 一樣）
async function latestCard(view, lang) {
  const en = lang === 'en';
  try {
    const r = await fetch(SITE + (en ? '/en' : '') + '/latest.json'); if (!r.ok) return null; const s = await r.json();
    return s.date ? lineCard(s, Object.assign({ lang: en ? 'en' : 'zh' }, view ? { url: SITE + (en ? '/en' : '') + '/issues/' + s.date + '/?v=' + view } : {})) : null;
  } catch (e) { return null; }
}

// 回覆的固定文字（中文／英文）
const W = {
  zh: {
    tail: '\n\n可使用下方選單查看今日內容、往期內容或調整設定\n\n若網站上顯示 6 位數號碼，直接傳送到這裡即可讓網站記住你\n\nRead it in English? Send "English".',
    first: '最新一期如下 👇', failSub: '訂閱失敗，請稍後再試，或至 ' + SITE + ' 以 Email 訂閱',
    loginOk: '網站已完成登入', loginFail: '登入失敗，請回網頁重新取得號碼', bindOk: '綁定完成！', bindFail: '綁定失敗，請稍後再試',
    manage: (e, url) => '這是你的訂閱設定頁' + (e ? '（' + e + '）' : '') + '：可選擇接收內容、追蹤 Podcast／YouTube／球隊、切換語言或取消訂閱，LINE 的全文也會依你的選擇編排\n' + url,
    noSub: '找不到你的訂閱，傳送「訂閱」即可開始接收', noIssue: '目前還沒有可閱讀的內容', stopped: '已取消',
    help: '早上五分鐘：週一至週五每天早上，在這裡收到今天要記住的 3 件事（送達時間依你所在地區，可在「我的設定」調整）\n\n'
      + '使用下方選單最方便：\n・今日內容：最新一期重點，可閱讀全文、下載 PDF\n・往期內容：過去每一期\n・分享給朋友：將訂閱連結分享給親友\n・我的設定：選擇接收內容（LINE 與 Email 相同）、切換語言、取消訂閱\n\n'
      + '也可以直接輸入：「最新」「訂閱」「取消」「English」（改為英文版）\n'
      + '在電腦或其他瀏覽器查看設定：點網站右上角「登入」，將畫面上的 6 位數號碼傳送到這裡\n'
      + 'LINE 與 Email 內容相同，皆依「我的設定」編排\n網站：' + SITE,
  },
  en: {
    tail: '\n\nUse the menu below for today\'s issue, past issues or your settings.\n\nIf the website shows a 6-digit code, send it here and the website will recognize you.\n\n想看中文版？請傳送「中文」',
    first: 'Here is the latest issue 👇', failSub: 'Could not subscribe. Please try again later, or subscribe by email at ' + SITE + '/en/.',
    loginOk: 'You are signed in on the website.', loginFail: 'Sign-in failed. Get a new code on the website.', bindOk: 'LINE is linked!', bindFail: 'Could not link. Please try again later.',
    manage: (e, url) => 'Your settings page' + (e ? ' (' + e + ')' : '') + ': choose what you get, follow podcasts, YouTube channels and teams, change language, or unsubscribe. The full issue on LINE follows your picks.\n' + url,
    noSub: 'Could not find your subscription. Send "subscribe" to start.', noIssue: 'No issue yet.', stopped: 'Done.',
    help: 'FiveMinute Daily: every weekday morning, timed to your region, the 3 things to know today arrive here (change the time in My settings).\n\n'
      + 'The menu below is the easiest way:\n・Today: the latest issue, with the full text and a PDF\n・Past issues: every earlier issue\n・Share: send the subscribe link to friends\n・My settings: choose what you get (same as email), change language, unsubscribe\n\n'
      + 'You can also type: "latest", "subscribe", "stop", "中文" (switch to Chinese).\n'
      + 'To see your settings on a computer or another browser: press "Sign in" at the top of the website and send the 6-digit code here.\n'
      + 'Website: ' + SITE + '/en/',
  },
};
const Wl = lang => W[lang === 'en' ? 'en' : 'zh'];

// 加好友／傳「訂閱」：lang 只有在知道要哪個語言時才給（傳 English、subscribe 的新朋友）
async function follow(env, ev, uid, call, lang) {
  const r = await call(Object.assign({ api: 'lineFollow', userId: uid }, lang ? { lang } : {}));
  const T = Wl(r.lang);
  if (!r.ok) { await reply(env, ev.replyToken, r.msg || T.failSub); return; }
  await syncMenu(env.LINE_CHANNEL_ACCESS_TOKEN, uid, r.lang).catch(() => {});
  const card = r.already ? null : await latestCard('', r.lang);
  await reply(env, ev.replyToken, r.msg + T.tail, card ? T.first : null, card);
}

// LINE 顯示名稱和大頭貼：一起帶給 Apps Script 存起來，網站才能顯示「你是用哪個 LINE 帳號」
async function profileOf(env, uid) {
  try {
    const r = await fetch('https://api.line.me/v2/bot/profile/' + uid, { headers: { Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN } });
    if (!r.ok) return null;
    const p = await r.json();
    return { name: p.displayName || '', pic: p.pictureUrl || '' };
  } catch (e) { return null; }
}

const EN_WORD = /^(english|英文|英文版)$/i, ZH_WORD = /^(中文|chinese|中文版)$/i;
async function handle(env, ev) {
  const uid = ev.source && ev.source.userId;
  if (!uid) return;
  if (ev.type === 'unfollow') { await app(env, { api: 'lineUnbind', userId: uid }); return; }
  // 這次事件裡呼叫 Apps Script 都附上名稱和大頭貼（有變才會寫入）
  const prof = await profileOf(env, uid);
  const call = body => app(env, prof ? { ...body, profile: prof } : body);
  const menu = lang => syncMenu(env.LINE_CHANNEL_ACCESS_TOKEN, uid, lang).catch(() => {});
  if (ev.type === 'follow') { await follow(env, ev, uid, call); return; }
  if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
  const t = ev.message.text.trim();
  // 這個人目前的訂閱和語言（回覆用他的語言）
  const me = await call({ api: 'lineManage', userId: uid }).catch(() => ({}));
  const lang = me && me.lang === 'en' ? 'en' : 'zh', T = Wl(lang);
  const m = t.match(/(?:綁定|link)\s*([0-9a-f]{8})/i);
  // 網站上給的 6 位數號碼（「登入 123456」「login 123456」或只打數字都可以）
  const login = t.match(/^(?:登入|登錄|login)?\s*(\d{6})$/i);
  if (login) {
    const r = await call({ api: 'lineLogin', code: login[1], userId: uid });
    if (r.ok) await menu(r.lang);
    await reply(env, ev.replyToken, r.msg || (r.ok ? Wl(r.lang).loginOk : T.loginFail));
  } else if (m) {
    const r = await call({ api: 'lineBind', code: m[1].toLowerCase(), userId: uid });
    if (r.ok) await menu(r.lang);
    await reply(env, ev.replyToken, r.msg || (r.ok ? Wl(r.lang).bindOk : T.bindFail));
  } else if (EN_WORD.test(t) || ZH_WORD.test(t)) {
    const want = EN_WORD.test(t) ? 'en' : 'zh';
    if (!me || !me.ok) { await follow(env, ev, uid, call, want); return; }
    const r = await call({ api: 'lineSetLang', userId: uid, lang: want });
    if (r.ok) await menu(r.lang);
    const card = r.ok ? await latestCard(me.view, r.lang) : null;
    await reply(env, ev.replyToken, r.msg, card);
  } else if (/^(訂閱|開始|subscribe|start)$/i.test(t)) {
    // 還沒訂閱、打英文的人：訂英文版
    await follow(env, ev, uid, call, me && me.ok ? '' : (/^(subscribe|start)$/i.test(t) ? 'en' : ''));
  } else if (/^(設定|我的設定|修改|喜好|settings?|my settings)$/i.test(t)) {
    // LINE 和 Email 收到的內容一樣，都照這頁的勾選
    await reply(env, ev.replyToken, me && me.ok ? T.manage(me.email, me.manage) : T.noSub);
  } else if (/^(怎麼用|說明|使用說明|幫助|help|how to use|\?|？)$/i.test(t)) {
    await reply(env, ev.replyToken, T.help);
  } else if (/^(最新|今天|今日|今天這期|今日內容|latest|today)$/i.test(t)) {
    const card = await latestCard(me && me.ok ? me.view : '', lang);
    await reply(env, ev.replyToken, card || T.noIssue);
  } else if (/^(取消|取消訂閱|取消通知|取消 LINE 通知|停止|stop|unsubscribe)$/i.test(t)) {
    const r = await app(env, { api: 'lineUnbind', userId: uid });
    await reply(env, ev.replyToken, r.msg || T.stopped);
  } else {
    await reply(env, ev.replyToken, T.help);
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
