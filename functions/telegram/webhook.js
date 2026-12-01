// 值班助理的 Telegram 選單：https://fiveminute.today/telegram/webhook（Cloudflare Pages Function；使用者 2026-11-28）
// 和 bot 的私訊下方固定 8 個按鈕（lib/bot_views.mjs 的 KEYBOARD），也可以打指令（/status、/stats…）：
//   📊 助理狀況（tick.js statusText）　📋 昨天日報（tick.js dailyReport）
//   📈 數據統計　🎬 短影音成效　🔎 研究分析　💬 讀者留言　🧪 學習進度　📅 最新週報（lib/bot_views.mjs）
// 資料：Apps Script（和後台同一份）＋網站部署時整理的 /admin/data/bot.json（tool/admin_bundle.js：週報、研究、學習紀錄、規則；
// /admin 在 Cloudflare Access 後面，這裡用 env.ASSETS 從網站裡面讀）。
// 週報建議下面的「✅ 同意」「❌ 不要」（ap:／rj:＋建議編號）→ 觸發 .github/workflows/approve.yml（見 docs/learning.md〈一鍵同意〉）。
// 值班助理修法的「✅ 合併」「❌ 不要」「↩️ 撤回」（fx:m:／fx:n:／fx:r:）→ 觸發 .github/workflows/fix.yml（tool/fix_branch.js；見 docs/admin.md〈值班助理〉）。
// 直接打字（使用者 2026-12-01：要是智能體，不只是 9 個按鈕）：馬上回一則現在的狀況，同時叫醒 Claude 的值班助理（mode chat，routine/assistant-prompt.txt）
// 去查、能修的直接修，查完把回答推到 notes/assistant/chat-*.txt，health.yml 私訊回來。一天最多 CHAT_LIMIT 次（和寫日報共用 Claude 的用量）。
// 只回 TELEGRAM_OWNER_CHAT（使用者本人）；別人私訊 bot 一律不理。驗證：setWebhook 時帶的 secret_token（lib/tg_secret.mjs）。
// 設定（一次；改了選單也要再跑）：GitHub Actions → health → Run workflow `webhook`。設了 webhook 之後 getUpdates 不能用（chat-id 要先 unhook）。
// Pages secrets：SEND_API_KEY、MAIL_DISPATCH_TOKEN、TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT
import { load, statusText, statusButtons, dailyReport, reportButtons, tg, snapshot, wakeClaude } from '../health/tick.js';
import { app, gh, overviewData } from '../../lib/admin_data.mjs';
import { tgSecret } from '../../lib/tg_secret.mjs';
import * as V from '../../lib/bot_views.mjs';

export const KEYBOARD = V.KEYBOARD;
const H = 3600e3;
const ADMIN = 'https://fiveminute.today/admin/';
const taipeiToday = () => new Date(Date.now() + 8 * H).toISOString().slice(0, 10);
const prevDay = d => new Date(Date.parse(d + 'T12:00:00Z') - 24 * H).toISOString().slice(0, 10);
const api = (env, method, body) => fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + method, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json()).catch(() => ({}));
const adminLink = { inline_keyboard: [[{ text: '📊 打開後台', url: ADMIN }]] };
const CHAT_LIMIT = 30;

// 今天問了幾次（Cloudflare 的快取當計數器；不同機房各算各的，只是防止一直狂按，不用精準）
async function chatCount(add) {
  try {
    const key = new Request('https://fiveminute.today/__chat-count/' + taipeiToday()), cache = caches.default;
    const r = await cache.match(key), n = r ? Number(await r.text()) || 0 : 0;
    if (add) await cache.put(key, new Response(String(n + 1), { headers: { 'Cache-Control': 'max-age=172800' } }));
    return n;
  } catch (e) { return 0; }
}

// 問助理：先拿即時的狀況（和〈今天〉同一套規則），一起交給 Claude；Claude 讀不到 Apps Script、GitHub Actions 的即時資料
async function askAssistant(env, origin, msg) {
  const text = String(msg.text || msg.caption || '').trim().slice(0, 2000);
  if (!text) return tg(env, '我現在只看得懂文字；直接打字問我就好');
  if (await chatCount(false) >= CHAT_LIMIT) return tg(env, '今天已經問了 ' + CHAT_LIMIT + ' 次。為了不吃掉每天寫日報要用的 Claude 額度，今天先到這裡；急的話打開 Claude App 的值班助理對話，或到後台看 ' + ADMIN);
  let snap = null;
  try {
    const [c, mem, reach] = await Promise.all([load(env, origin), memory(env), app(env, { api: 'adminReach' }).catch(() => null)]);
    snap = snapshot(c, Date.now(), mem);
    const NAME = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', site: '網站流量', line: 'LINE', 'telegram-zh': 'TG 中文', 'telegram-en': 'TG 英文' };
    snap.reachIssues = Object.entries((reach && reach.status) || {}).filter(([, s]) => s && s.ok === false).map(([p, s]) => (NAME[p] || p) + '：' + String(s.note || '').slice(0, 200));
  } catch (e) { snap = { error: '讀不到即時資料：' + (e.message || e) }; }
  const woke = await wakeClaude(env, { mode: 'chat', message: text, at: new Date().toISOString(), messageId: msg.message_id, snapshot: snap });
  if (woke.url) await chatCount(true);
  await tg(env, V.chatAck(text, snap && !snap.error ? snap : null, woke));
  return { woke, snapError: snap && snap.error || '' };
}

// 值班助理的記憶（Apps Script 指令碼屬性 health_state：最後一次檢查、今天處理過的）
const memory = env => app(env, { api: 'healthState' }).then(r => (r && r.ok && r.state) || {}).catch(() => ({}));
// 網站部署時整理的資料（週報、研究、學習紀錄、規則）
async function botData(env, origin) {
  try {
    const r = env.ASSETS ? await env.ASSETS.fetch(new Request(origin + '/admin/data/bot.json')) : null;
    return r && r.ok ? await r.json() : {};
  } catch (e) { return {}; }
}
// 長的（週報全文）在空行處切成幾則
const chunks = (s, n) => { const out = []; let cur = ''; for (const p of s.split(/\n\n/)) { const add = (cur ? '\n\n' : '') + p; if ((cur + add).length > n && cur) { out.push(cur); cur = p; } else cur += add; } if (cur) out.push(cur); return out; };

async function reply(env, origin, what, edit) {
  try {
    if (what === 'status' || what === 'report') {
      const c = await load(env, origin);
      if (what === 'report') {
        const date = prevDay(c.OV.today);
        const reach = await app(env, { api: 'adminReach' }).catch(() => null);
        return tg(env, dailyReport(c, date, Date.now(), await memory(env), reach), false, reportButtons(date));
      }
      // 需要你做的事：等你決定的建議（bot.json）、曝光數字抓不到的平台（多半是權杖過期，要使用者重新授權）
      const [mem, bot, reach] = await Promise.all([memory(env), botData(env, origin), app(env, { api: 'adminReach' }).catch(() => null)]);
      const NAME = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', site: '網站流量', line: 'LINE', 'telegram-zh': 'TG 中文', 'telegram-en': 'TG 英文' };
      const reachIssues = Object.entries((reach && reach.status) || {}).filter(([, s]) => s && s.ok === false)
        .map(([p, s]) => (NAME[p] || p) + ' 的曝光數字抓不到' + (/token|權杖|OAuth|expired|session/i.test(s.note || '') ? '（權杖可能過期，要重新授權）' : '') );
      const text = statusText(c, Date.now(), mem, { proposals: ((bot && bot.proposals) || []).length, reachIssues });
      // 按「🔄 重新整理」：改寫原來那則，不另外再發一則
      if (edit) {
        const r = await api(env, 'editMessageText', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: edit, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: statusButtons(c.OV.today) });
        if (r.ok || /not modified/.test(r.description || '')) return;
      }
      return tg(env, text, false, statusButtons(c.OV.today));
    }
    const today = taipeiToday();
    if (what === 'stats') {
      const [{ o }, reach] = await Promise.all([overviewData(env, origin), app(env, { api: 'adminReach' }).catch(() => null)]);
      if (!o || !o.ok) throw new Error('Apps Script 沒回應');
      return tg(env, V.stats(o, reach, o.today || today), false, adminLink);
    }
    if (what === 'shorts') {
      const [reach, bot] = await Promise.all([app(env, { api: 'adminReach' }).catch(() => null), botData(env, origin)]);
      return tg(env, V.shorts(reach, bot, today), false, adminLink);
    }
    if (what === 'readers') {
      const [fb, bot] = await Promise.all([app(env, { api: 'adminFeedback' }).catch(() => null), botData(env, origin)]);
      return tg(env, V.readers(fb, bot, today), false, adminLink);
    }
    const bot = await botData(env, origin);
    if (what === 'research') return tg(env, V.research(bot));
    if (what === 'learning') {
      await tg(env, V.learning(bot));
      // 等你決定的建議：各一則，帶「✅ 同意」「❌ 不要」
      const ps = ((bot && bot.proposals) || []).filter(p => V.PROPOSAL_ID.test(p.id));
      for (let i = 0; i < ps.length; i++) await tg(env, V.proposalText(ps[i], ps.length > 1 ? i + 1 : 0), false, V.proposalButtons(ps[i]));
      return;
    }
    if (what === 'weekly') { for (const part of chunks(V.weekly(bot), 3600)) await tg(env, part); return; }
    return api(env, 'sendMessage', { chat_id: env.TELEGRAM_OWNER_CHAT, text: V.help(), parse_mode: 'HTML', reply_markup: V.KEYBOARD });
  } catch (e) {
    return tg(env, '⚠️ 現在讀不到資料：' + V.esc(e.message || e) + '\n過幾分鐘再按一次；一直不行就到後台看 ' + ADMIN);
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
  const what = V.route(msg ? msg.text : (cb && cb.data));
  const work = (async () => {
    // 週報建議下面的「✅ 同意」「❌ 不要」：拿掉按鈕、觸發 approve.yml（tool/approve_rule.js 只改那一條，改好私訊結果）
    if (what === 'decision' && cb) {
      const d = V.decision(cb.data);
      await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: d.decision === 'approve' ? '收到，約 1 分鐘改好' : '收到，維持現狀' });
      await api(env, 'editMessageReplyMarkup', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [[{ text: d.decision === 'approve' ? '✅ 已按同意，處理中…' : '❌ 已按不要', callback_data: 'noop' }]] } });
      const r = env.MAIL_DISPATCH_TOKEN ? await gh(env, '/actions/workflows/approve.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { id: d.id, decision: d.decision } }) }) : null;
      if (!r || r.status !== 204) return tg(env, '⚠️ 沒送出去（GitHub ' + (r ? r.status : '沒有權杖') + '），規則沒有變；過幾分鐘再按一次');
      return;
    }
    // 值班助理修法的按鈕：拿掉按鈕、觸發 fix.yml（合併、放棄或撤回，做完私訊結果）
    if (what === 'fix' && cb) {
      const f = V.fixButton(cb.data);
      const LABEL = { merge: ['收到，約 1 分鐘合併上線', '✅ 已按合併，處理中…'], reject: ['收到，放棄這個修法', '❌ 已按不要'], revert: ['收到，約 1 分鐘撤回', '↩️ 已按撤回，處理中…'] }[f.action];
      await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: LABEL[0] });
      await api(env, 'editMessageReplyMarkup', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [[{ text: LABEL[1], callback_data: 'noop' }]] } });
      const inputs = { action: f.action, branch: f.branch || '', sha: f.sha || '' };
      const r = env.MAIL_DISPATCH_TOKEN ? await gh(env, '/actions/workflows/fix.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }) }) : null;
      if (!r || r.status !== 204) return tg(env, '⚠️ 沒送出去（GitHub ' + (r ? r.status : '沒有權杖') + '），main 沒有變；過幾分鐘再按一次', false, f.action === 'revert' ? { inline_keyboard: [[{ text: '↩️ 撤回', callback_data: 'fx:r:' + f.sha }]] } : { inline_keyboard: [[{ text: '✅ 合併', callback_data: 'fx:m:' + f.branch.slice(10) }, { text: '❌ 不要', callback_data: 'fx:n:' + f.branch.slice(10) }]] });
      return;
    }
    if (cb && cb.data === 'noop') return api(env, 'answerCallbackQuery', { callback_query_id: cb.id });
    if (what === 'chat' && msg) { await api(env, 'sendChatAction', { chat_id: env.TELEGRAM_OWNER_CHAT, action: 'typing' }); return askAssistant(env, origin, msg).catch(e => tg(env, '⚠️ 沒送出去：' + V.esc(e.message || e))); }
    if (cb) await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '讀取中…' });
    else await api(env, 'sendChatAction', { chat_id: env.TELEGRAM_OWNER_CHAT, action: 'typing' });
    return reply(env, origin, what, what === 'status' && cb && cb.message && cb.message.message_id);
  })();
  // health.yml ask 測試用（?sync=1）：等做完再回，回應裡看得到有沒有叫醒 Claude、哪一步出錯（一樣要 secret token）
  if (new URL(request.url).searchParams.get('sync') === '1') {
    try { const r = await work; return new Response(JSON.stringify({ ok: true, what, result: r && typeof r === 'object' && !(r instanceof Response) ? r : null }), { headers: { 'Content-Type': 'application/json' } }); }
    catch (e) { return new Response(JSON.stringify({ ok: false, what, error: String(e && e.message || e) }), { status: 500, headers: { 'Content-Type': 'application/json' } }); }
  }
  // 先回 200 給 Telegram（不然它會重送），工作在背景做完
  if (waitUntil) waitUntil(work); else await work;
  return new Response('ok');
}

export async function onRequestGet() {
  return new Response('telegram webhook', { status: 200 });
}
