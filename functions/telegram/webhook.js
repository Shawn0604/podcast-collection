// 值班助理的 Telegram 按鈕：https://fiveminute.today/telegram/webhook（Cloudflare Pages Function；使用者 2026-11-28）
// 使用者在和 bot 的私訊按「📊 助理狀況」（聊天室下方固定的按鈕）、輸入 /status，或按訊息下的「🔄 重新整理」→ 回覆現在的狀況：
// 今天每一項的狀態（和後台同一套規則）、有問題的、下一步、值班助理最後一次檢查的時間、今天做了什麼、下一份週報。
// 「📋 昨天日報」／ /report → 昨天的日報。其他訊息 → 說明有哪些按鈕。
// 只回 TELEGRAM_OWNER_CHAT（使用者本人）；別人私訊 bot 一律不理。
// 驗證：setWebhook 時帶的 secret_token（lib/tg_secret.mjs，由 SEND_API_KEY 算出），對不上回 403。
// 設定（一次）：GitHub Actions → health → Run workflow `webhook`（tool/health_notify.js 會 setWebhook、setMyCommands、送出按鈕）。
// 注意：設了 webhook 之後 getUpdates 不能用（health.yml 的 chat-id 要先刪 webhook，見 docs/admin.md〈值班助理〉）。
// Pages secrets：SEND_API_KEY、MAIL_DISPATCH_TOKEN、TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT
import { load, statusText, statusButtons, dailyReport, reportButtons, tg } from '../health/tick.js';
import { app } from '../../lib/admin_data.mjs';
import { tgSecret } from '../../lib/tg_secret.mjs';

export const KEYBOARD = { keyboard: [[{ text: '📊 助理狀況' }, { text: '📋 昨天日報' }]], resize_keyboard: true, is_persistent: true };
const H = 3600e3;
const prevDay = d => new Date(Date.parse(d + 'T12:00:00Z') - 24 * H).toISOString().slice(0, 10);
const api = (env, method, body) => fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + method, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json()).catch(() => ({}));

// 值班助理的記憶（Apps Script 指令碼屬性 health_state：最後一次檢查、今天處理過的）
const memory = env => app(env, { api: 'healthState' }).then(r => (r && r.ok && r.state) || {}).catch(() => ({}));

async function reply(env, origin, what, edit) {
  try {
    const c = await load(env, origin);
    if (what === 'report') {
      const date = prevDay(c.OV.today);
      const reach = await app(env, { api: 'adminReach' }).catch(() => null);
      return tg(env, dailyReport(c, date, Date.now(), await memory(env), reach), false, reportButtons(date));
    }
    const text = statusText(c, Date.now(), await memory(env));
    // 按「🔄 重新整理」：改寫原來那則，不另外再發一則
    if (edit) {
      const r = await api(env, 'editMessageText', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: edit, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: statusButtons(c.OV.today) });
      if (r.ok || /not modified/.test(r.description || '')) return;
    }
    return tg(env, text, false, statusButtons(c.OV.today));
  } catch (e) {
    return tg(env, '⚠️ 現在讀不到後台資料：' + String(e.message || e).replace(/[<>&]/g, '') + '\n過幾分鐘再按一次；一直不行就到後台看 https://fiveminute.today/admin/');
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.SEND_API_KEY || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_OWNER_CHAT) return new Response('not configured', { status: 500 });
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await tgSecret(env.SEND_API_KEY)) return new Response('forbidden', { status: 403 });
  let u = {};
  try { u = await request.json(); } catch (e) { return new Response('ok'); }
  const msg = u.message, cb = u.callback_query;
  const chat = String((msg && msg.chat && msg.chat.id) || (cb && cb.message && cb.message.chat && cb.message.chat.id) || '');
  if (chat !== String(env.TELEGRAM_OWNER_CHAT)) return new Response('ok');  // 只理使用者本人
  const origin = new URL(request.url).origin;
  const text = msg ? String(msg.text || '').trim() : String((cb && cb.data) || '');
  const work = (async () => {
    if (cb) await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: cb.data === 'report' ? '讀昨天的日報…' : '更新中…' });
    if (/助理狀況|^\/status\b|^status$|^\/start\b/.test(text)) return reply(env, origin, 'status', cb && cb.message && cb.message.message_id);
    if (/日報|^\/report\b|^report$/.test(text)) return reply(env, origin, 'report');
    return api(env, 'sendMessage', { chat_id: env.TELEGRAM_OWNER_CHAT, text: '按下面的「📊 助理狀況」看現在的情況，「📋 昨天日報」看昨天的總結。\n有異常時我會主動通知你；要討論修法，請到通知裡的 Claude 對話連結。', reply_markup: KEYBOARD });
  })();
  // 先回 200 給 Telegram（不然它會重送），工作在背景做完
  if (waitUntil) waitUntil(work); else await work;
  return new Response('ok');
}

export async function onRequestGet() {
  return new Response('telegram webhook', { status: 200 });
}
