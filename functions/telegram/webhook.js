// 值班助理的 Telegram 選單：https://fiveminute.today/telegram/webhook（Cloudflare Pages Function；使用者 2026-11-28）
// 和 bot 的私訊下方固定 8 個按鈕（lib/bot_views.mjs 的 KEYBOARD），也可以打指令（/status、/stats…）：
//   📊 助理狀況（tick.js statusText）　📋 昨天日報（tick.js dailyReport）
//   📈 數據統計　🎬 短影音成效　🔎 研究分析　💬 讀者留言　🧪 學習進度　📅 最新週報（lib/bot_views.mjs）
// 資料：Apps Script（和後台同一份）＋網站部署時整理的 /admin/data/bot.json（tool/admin_bundle.js：週報、研究、學習紀錄、規則；
// /admin 在 Cloudflare Access 後面，這裡用 env.ASSETS 從網站裡面讀）。
// 週報建議下面的「✅ 同意」「❌ 不要」（ap:／rj:＋建議編號）→ 觸發 .github/workflows/approve.yml（見 docs/learning.md〈一鍵同意〉）。
// 值班助理修法的「✅ 合併」「❌ 不要」「↩️ 撤回」（fx:m:／fx:n:／fx:r:）→ 觸發 .github/workflows/fix.yml（tool/fix_branch.js；見 docs/admin.md〈值班助理〉）。
// 直接打字（使用者 2026-12-01：要一個 AI 助理，不是打關鍵字才撈資料；要免費）：lib/assistant_chat.mjs 用 Gemini（免費金鑰 GEMINI_API_KEY）
// 自己決定查哪些資料、幾秒內回答，記得最近的對話（Cloudflare 快取，6 小時）；補寄、重發、重新部署只附「✅ 確認」按鈕（ai:…），按了才做。
// 要改程式或深入查的交給 Claude 的值班助理（mode chat，routine/assistant-prompt.txt），查完把回答推到 notes/assistant/chat-*.txt，health.yml 私訊回來；
// 一天最多 CHAT_LIMIT 次（和寫日報共用 Claude 的用量）。Gemini 不能用（額度用完、沒設金鑰）時，整個問題交給 Claude（原本的做法）。
// Facebook 新留言的卡片（functions/comments/tick.js 發的，使用者 2026-12-03）：「✅ 送出」「🔄 換一個」「🙈 不回」（cm:s:／cm:r:／cm:x:＋留言編號）；
// 直接回覆卡片＝用使用者打的字回覆。送出前先寫後台紀錄（fb-reply），粉專已經回過的不再送。
// 日曆專案的卡片（.github/workflows/project.yml 送的，使用者 2026-12-28）：「可以做」「不做」「第 n 張」「重找」「可以送」「要改」「做好了」（pj:…）→ 觸發 project.yml；
// 「要改」等他直接回覆那張卡片，回覆的字就是要改什麼。
// 只回 TELEGRAM_OWNER_CHAT（使用者本人）；別人私訊 bot 一律不理。驗證：setWebhook 時帶的 secret_token（lib/tg_secret.mjs）。
// 設定（一次；改了選單也要再跑）：GitHub Actions → health → Run workflow `webhook`。設了 webhook 之後 getUpdates 不能用（chat-id 要先 unhook）。
// Pages secrets：SEND_API_KEY、MAIL_DISPATCH_TOKEN、TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT、GEMINI_API_KEY（AI 助理）、CLAUDE_ASSISTANT_TOKEN、FB_PAGE_TOKEN＋FB_PAGE_ID（留言回覆）
import { load, statusText, statusButtons, dailyReport, reportButtons, tg, snapshot, wakeClaude } from '../health/tick.js';
import { app, gh, overviewData } from '../../lib/admin_data.mjs';
import { tgSecret } from '../../lib/tg_secret.mjs';
import * as V from '../../lib/bot_views.mjs';
import * as AI from '../../lib/assistant_chat.mjs';
import * as CM from '../../lib/comment_reply.mjs';
import * as PJ from '../../lib/project_cards.mjs';
import { graph, pageId } from '../comments/tick.js';
import * as AD from '../../lib/assistant_data.mjs';
import { quotaLive } from '../../lib/quota_live.mjs';
import { morningData } from '../../lib/morning_data.mjs';

export const KEYBOARD = V.KEYBOARD;
const H = 3600e3;
const ADMIN = 'https://fiveminute.today/admin/';
const taipeiToday = () => new Date(Date.now() + 8 * H).toISOString().slice(0, 10);
const prevDay = d => new Date(Date.parse(d + 'T12:00:00Z') - 24 * H).toISOString().slice(0, 10);
const api = (env, method, body) => fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + method, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json()).catch(() => ({}));
const adminLink = { inline_keyboard: [[{ text: '📊 打開後台', url: ADMIN }]] };
export const CHAT_LIMIT = 30;

// 今天問了幾次（Cloudflare 的快取當計數器；不同機房各算各的，只是防止一直狂按，不用精準）
export async function chatCount(add, name = '__chat-count') {
  try {
    const key = new Request('https://fiveminute.today/' + name + '/' + taipeiToday()), cache = caches.default;
    const r = await cache.match(key), n = r ? Number(await r.text()) || 0 : 0;
    if (add) await cache.put(key, new Response(String(n + 1), { headers: { 'Cache-Control': 'max-age=172800' } }));
    return n;
  } catch (e) { return 0; }
}

// 最近的對話（Cloudflare 快取當記憶；6 小時沒聊就忘，換機房也可能忘，只是讓「那個」「剛剛」接得上）
const HIST_KEY = new Request('https://fiveminute.today/__ai-history');
async function history(add) {
  try {
    const cache = caches.default, r = await cache.match(HIST_KEY);
    let h = r ? await r.json() : [];
    if (!add) return h;
    h = h.concat(add).slice(-12);
    await cache.put(HIST_KEY, new Response(JSON.stringify(h), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=21600' } }));
    return h;
  } catch (e) { return []; }
}

// AI 助理要的資料：和按鈕、後台同一份，用到才讀（同一次問題只讀一次）
export function readers(env, origin) {
  const once = f => { let p; return () => (p = p || f()); };
  const C = once(() => load(env, origin)), MEM = once(() => memory(env)), BOT = once(() => botData(env, origin));
  const REACH = once(() => app(env, { api: 'adminReach' }).catch(() => null)), FB = once(() => app(env, { api: 'adminFeedback' }).catch(() => null));
  const now = Date.now(), mel = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Melbourne' }).format(new Date(now));  // 近 7 天照墨爾本的日期算，和〈總覽〉的數字一樣
  const pub = p => env.ASSETS ? env.ASSETS.fetch(new Request(origin + p)).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
  const counts = async () => ({ ask: [await chatCount(false, '__ask-count'), 80], claude: [await chatCount(false), CHAT_LIMIT] });
  return {
    next_posts: async () => { const [c, reach, m] = await Promise.all([C(), REACH(), morningData(env).catch(() => null)]); return AD.planView(c.OV, reach, m, now); },
    quota_usage: async () => { const [bot, live] = await Promise.all([BOT(), counts().then(n => quotaLive(env, n)).catch(() => null)]); return AD.quotaView(bot.quota, live, now); },
    daily_issue: async () => AD.issueView(await pub('/latest.json')),
    motivation: async a => AD.motivationView(await pub('/admin/boss/motivation.json'), a && a.topic, now),
    weather: AD.weather,
    today_status: async () => { const [c, mem, bot, latest] = await Promise.all([C(), MEM(), BOT(), pub('/latest.json')]); return { notice: V.notices(bot, latest, c.OV.today), summary: statusText(c, now, mem, {}), detail: snapshot(c, now, mem) }; },
    yesterday_report: async () => { const [c, mem, reach] = await Promise.all([C(), MEM(), REACH()]); return dailyReport(c, prevDay(c.OV.today), now, mem, reach); },
    growth_stats: async () => { const [c, reach] = await Promise.all([C(), REACH()]); return V.stats(c.OV, reach, mel); },
    subscribers: async () => { const o = (await C()).OV; const out = { active: o.active, new7: o.new7, left7: o.left7, waves: o.waves };
      for (const k of Object.keys(o)) if (/join|leave|recent|unsub|lang|source/i.test(k)) out[k] = o[k]; return out; },
    shorts_performance: async () => { const [reach, bot] = await Promise.all([REACH(), BOT()]); return V.shorts(reach, bot, mel); },
    reader_feedback: async () => { const [fb, bot] = await Promise.all([FB(), BOT()]); return V.readers(fb, bot, taipeiToday()); },
    research: async () => V.research(await BOT()),
    learning: async () => V.learning(await BOT()),
    weekly_report: async () => V.weekly(await BOT()),
    automation_runs: async () => Object.entries(((await C()).JOBS || {}).jobs || {}).map(([wf, l]) => { const r = Array.isArray(l) ? l[0] : null;
      return r ? { workflow: wf, status: r.status, conclusion: r.conclusion, at: r.created, title: r.title } : { workflow: wf, status: '沒有紀錄' }; }),
  };
}

// 交給 Claude 值班助理（查完把回答私訊到 Telegram）。回傳 { url }、{ error } 或 { limit: true }；後台的助手也用
export async function handToClaude(env, origin, { task, original, recent, messageId }) {
  if (await chatCount(false) >= CHAT_LIMIT) return { limit: CHAT_LIMIT };
  let snap = null;
  try { const [c, mem] = await Promise.all([load(env, origin), memory(env)]); snap = snapshot(c, Date.now(), mem); } catch (e) { snap = { error: '讀不到即時資料：' + (e.message || e) }; }
  const woke = await wakeClaude(env, { mode: 'chat', message: task, original, recent, at: new Date().toISOString(), messageId, snapshot: snap });
  if (woke.url) await chatCount(true);
  return woke;
}

// 直接打字：Gemini 先回答（幾秒）；要改程式或深入查的才交給 Claude
async function aiChat(env, origin, msg) {
  const text = String(msg.text || msg.caption || '').trim().slice(0, 2000);
  if (!text) return tg(env, '我現在只看得懂文字；直接打字問我就好');
  if (!env.GEMINI_API_KEY) return askAssistant(env, origin, msg);
  const hist = await history();
  const r = await AI.answer({ text, history: hist, key: env.GEMINI_API_KEY, read: readers(env, origin) });
  if (r.error) {
    // Gemini 不能用（額度用完、忙線）：照原本的做法交給 Claude
    const out = await askAssistant(env, origin, msg, '（Gemini 暫時不能用：' + r.error.slice(0, 80) + '，改請 Claude 查）');
    return Object.assign({ via: 'claude', geminiError: r.error }, out || {});
  }
  const kb = r.buttons.length ? { inline_keyboard: r.buttons.map(b => [b]) } : null;
  let reply = r.text || (r.buttons.length ? '按下面的按鈕就會開始' : '');
  let woke = null;
  if (r.claudeTask) {
    woke = await handToClaude(env, origin, { task: r.claudeTask, original: text, recent: hist.slice(-6), messageId: msg.message_id });
    if (woke.limit) reply += '\n\n今天已經請 Claude 查了 ' + CHAT_LIMIT + ' 次，為了不吃掉寫日報的額度，這件明天再交給它，或打開 Claude App 的值班助理對話';
    else {
      if (woke.url) reply += '\n\n🤔 已交給 Claude 處理，約 3–6 分鐘在這裡回你\n過程 👉 <a href="' + V.esc(woke.url) + '">打開對話</a>';
      else reply += '\n\n⚠️ 現在叫不醒 Claude（' + V.esc(woke.error || '不知道原因') + '），過幾分鐘再說一次';
    }
  }
  // Gemini 的回答要跳脫 HTML；後面加的連結是自己寫的
  const cut = reply.indexOf('\n\n🤔'), cut2 = reply.indexOf('\n\n⚠️'), at = [cut, cut2].filter(i => i >= 0).sort((a, b) => a - b)[0];
  const html = at === undefined ? V.esc(reply) : V.esc(reply.slice(0, at)) + reply.slice(at);
  await tg(env, html, false, kb);
  await history([{ role: 'user', text }, { role: 'model', text: r.text || '' }]);
  return { via: 'gemini', model: r.model, used: r.used, buttons: r.buttons.map(b => b.callback_data), claude: !!(woke && woke.url), text: r.text };
}

// 做 AI 助理提議、使用者確認過的事：先寫後台紀錄（和值班助理自己修一樣），再觸發 GitHub Action。後台的助手也用
export async function runAction(env, a, where) {
  const log = await app(env, { api: 'adminLog', who: 'AI 助理', act: 'chat-action', note: taipeiToday() + ' ' + a.label + '（使用者在' + where + '按確認）' }).catch(() => null);
  if (!log || log.ok === false) return { ok: false, log: false };
  const r = env.MAIL_DISPATCH_TOKEN ? await gh(env, '/actions/workflows/' + a.wf + '/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: a.inputs }) }) : null;
  return { ok: !!r && r.status === 204, log: true, status: r ? r.status : '沒有權杖' };
}

// 按了 AI 助理提議的「✅ 確認」
async function aiAction(env, cb) {
  const a = AI.parseAction(cb.data);
  await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: a ? '收到，開始處理' : '看不懂這個按鈕' });
  if (!a) return;
  await api(env, 'editMessageReplyMarkup', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [[{ text: '⏳ 已按確認：' + a.label, callback_data: 'noop' }]] } });
  const r = await runAction(env, a, ' Telegram ');
  if (!r.log) return tg(env, '⚠️ 後台紀錄寫不進去，為了安全先不做：' + V.esc(a.label) + '；過幾分鐘再問我一次');
  if (!r.ok) return tg(env, '⚠️ 沒送出去（GitHub ' + r.status + '）：' + V.esc(a.label) + '；過幾分鐘再按一次', false, { inline_keyboard: [[{ text: '✅ 再試一次', callback_data: cb.data }]] });
  await history([{ role: 'model', text: '使用者按了確認，已開始：' + a.label }]);
  return tg(env, '▶️ 已開始：' + V.esc(a.label) + '\n約 2–5 分鐘完成；做完沒有成功的話，每小時的檢查會再告訴你');
}

// ===== Facebook 留言卡片 =====
const editCard = (env, messageId, text, markup) => api(env, 'editMessageText', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: messageId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: markup || { inline_keyboard: [] } });
const openOnly = url => url ? { inline_keyboard: [[{ text: '打開留言', url }]] } : { inline_keyboard: [] };
// 用粉專身分回覆一則留言：粉專已經回過就不送；先寫後台紀錄，寫不進去就不送（和其他會改東西的按鈕一樣）
async function sendComment(env, id, text, card, messageId, url) {
  text = CM.cleanReply(text);
  if (!text) return tg(env, '這則沒有可以送出的回覆；按「🔄 換一個」或直接回覆卡片打你想說的');
  if (!env.FB_PAGE_TOKEN) return tg(env, '⚠️ 網站還沒有粉專權杖（FB_PAGE_TOKEN），沒辦法回覆；重新部署網站（site.yml）後再按一次');
  try {
    const pid = await pageId(env);
    const prev = await graph(env, '/' + id + '/comments', { fields: 'from', limit: '50' });
    if ((prev.data || []).some(c => c.from && String(c.from.id) === pid)) {
      await editCard(env, messageId, CM.cardText(card, {}, Date.now(), { text: '（粉專已經回過這則，這次沒有再送）' }), openOnly(url));
      return { skipped: 'already replied' };
    }
  } catch (e) { return tg(env, '⚠️ 讀不到這則留言（' + V.esc(e.message || e) + '），可能已經被刪掉；沒有送出'); }
  const log = await app(env, { api: 'adminLog', who: 'Telegram', act: 'fb-reply', note: '回覆 Facebook 留言 ' + id + '：' + text.slice(0, 120) }).catch(() => null);
  if (!log || log.ok === false) return tg(env, '⚠️ 後台紀錄寫不進去，為了安全先不送；過幾分鐘再按一次');
  try { await graph(env, '/' + id + '/comments', { message: text }, 'POST'); }
  catch (e) { return tg(env, '⚠️ 沒送出去：' + V.esc(e.message || e) + '\n卡片上的按鈕還在，過幾分鐘再按一次'); }
  await editCard(env, messageId, CM.cardText(card, {}, Date.now(), { text, at: Date.now() }), openOnly(url));
  return { sent: true, text };
}
async function commentButton(env, cb) {
  const b = CM.parseButton(cb.data), m = cb.message || {}, card = CM.parseCard(m.text), where = CM.fromMarkup(m.reply_markup) || {};
  if (!b || !card) return api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '看不懂這張卡片' });
  if (b.action === 'skip') {
    await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '好，這則不回' });
    return editCard(env, m.message_id, CM.cardText(card, {}, Date.now(), false), openOnly(where.url));
  }
  if (b.action === 'redo') {
    await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '換一個寫法…' });
    const s = env.GEMINI_API_KEY ? await CM.suggest({ post: card.post, comment: card.text, toOurs: card.toOurs, avoid: card.reply, key: env.GEMINI_API_KEY }) : { error: '沒有設定 GEMINI_API_KEY' };
    if (s.error) return tg(env, '⚠️ AI 現在寫不出來（' + V.esc(s.error) + '）；可以直接回覆卡片，打你想說的');
    // 換一個：一定要有一則可以送的（上一次建議不回、使用者還是要回）
    const next = s.reply ? s : Object.assign({}, s, { reply: CM.FALLBACK });
    return editCard(env, m.message_id, CM.cardText(card, next, Date.now()), CM.cardButtons(b.id, where.url, true));
  }
  await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '送出中…' });
  return sendComment(env, b.id, card.reply, card, m.message_id, where.url);
}
// 直接回覆卡片：用使用者打的字回覆那則留言
async function commentTyped(env, msg, where) {
  const card = CM.parseCard(msg.reply_to_message.text);
  if (!card) return tg(env, '看不懂這張卡片；按卡片上的按鈕，或到 Facebook 回覆');
  return sendComment(env, where.id, msg.text || '', card, msg.reply_to_message.message_id, where.url);
}

// ===== 日曆專案的卡片 =====
const sendProject = async (env, inputs) => {
  const r = env.MAIL_DISPATCH_TOKEN ? await gh(env, '/actions/workflows/project.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }) }) : null;
  return r && r.status === 204 ? '' : 'GitHub ' + (r ? r.status : '沒有權杖');
};
async function projectButton(env, cb) {
  const b = PJ.parse(cb.data), m = cb.message || {};
  if (!b) return api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '看不懂這個按鈕' });
  // 要改：按鈕留著，還沒說要改什麼之前他還是可以按可以送
  if (b.action === 'edit') { await api(env, 'answerCallbackQuery', { callback_query_id: cb.id }); return api(env, 'sendMessage', { chat_id: env.TELEGRAM_OWNER_CHAT, text: '直接回覆上面那張卡片，說要改什麼就好', reply_parameters: { message_id: m.message_id } }); }
  await api(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: '收到' });
  const mark = markup => api(env, 'editMessageReplyMarkup', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: m.message_id, reply_markup: markup });
  await mark({ inline_keyboard: [[{ text: PJ.pressed(b), callback_data: 'noop' }]] });
  const bad = await sendProject(env, { id: b.id, action: b.action, n: b.n ? String(b.n) : '' });
  if (!bad) return { project: b };
  await mark(m.reply_markup);
  return tg(env, '⚠️ 沒送出去（' + bad + '），過幾分鐘再按一次');
}
async function projectTyped(env, msg, id) {
  const note = String(msg.text || '').trim().slice(0, 500), bad = await sendProject(env, { id, action: 'edit', note });
  if (bad) return tg(env, '⚠️ 沒送出去（' + bad + '），過幾分鐘再回覆一次');
  await api(env, 'editMessageReplyMarkup', { chat_id: env.TELEGRAM_OWNER_CHAT, message_id: msg.reply_to_message.message_id, reply_markup: { inline_keyboard: [[{ text: '✏️ 正在改', callback_data: 'noop' }]] } });
  return { project: { id, action: 'edit' } };
}

// 問助理（交給 Claude）：先拿即時的狀況（和〈今天〉同一套規則），一起交給 Claude；Claude 讀不到 Apps Script、GitHub Actions 的即時資料
async function askAssistant(env, origin, msg, note) {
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
  await tg(env, (note ? V.esc(note) + '\n' : '') + V.chatAck(text, snap && !snap.error ? snap : null, woke));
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
  // 回覆 Facebook 留言卡片（被回覆的那則訊息上有 cm: 按鈕）：不是問 AI，是要用這段字回覆留言
  const typedFor = msg && msg.text && msg.reply_to_message ? CM.fromMarkup(msg.reply_to_message.reply_markup) : null;
  const editFor = !typedFor && msg && msg.text && msg.reply_to_message ? PJ.fromMarkup(msg.reply_to_message.reply_markup) : null;
  const work = (async () => {
    if (editFor) return projectTyped(env, msg, editFor);
    if (what === 'project' && cb) return projectButton(env, cb);
    if (typedFor) return commentTyped(env, msg, typedFor);
    if (what === 'comment' && cb) return commentButton(env, cb);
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
    if (what === 'aiact' && cb) return aiAction(env, cb);
    if (what === 'chat' && msg) { await api(env, 'sendChatAction', { chat_id: env.TELEGRAM_OWNER_CHAT, action: 'typing' }); return aiChat(env, origin, msg).catch(e => tg(env, '⚠️ 沒送出去：' + V.esc(e.message || e))); }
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
