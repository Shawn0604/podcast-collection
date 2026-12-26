#!/usr/bin/env node
// 值班助理的 Telegram 私訊（.github/workflows/health.yml 呼叫）。見 docs/admin.md〈值班助理〉。
//   ACTION=forward FILES="notes/assistant/a.txt ..."  把 Claude 值班助理寫的回報私訊給使用者（notes/weekly/ 是週一週報；notes/research/ 是 11/27 第一份研究員週報）
//   ACTION=chat-id   列出最近私訊過 bot 的人（第一次設定：使用者先在 Telegram 對 bot 按「開始」，再跑這個找 chat id）
//   ACTION=test      送一則測試私訊給 TELEGRAM_OWNER_CHAT
//   ACTION=dry       請 https://fiveminute.today/health/tick 用現在的資料判斷一次（dry：不修、不私訊、不叫 Claude），印出結果。要 SEND_API_KEY
//   ACTION=comments  請 /comments/tick 看現在會通知哪些 Facebook 留言（dry：不私訊、不改記憶）。要 SEND_API_KEY
//   ACTION=voice FILES=_shorts/日期-tts.json  短影音旁白的數字重配後還是念錯、或沒辦法核對時私訊（short.yml；tool/voice_check.py），都對就不吵
//   ACTION=report    請 /health/tick 現在私訊一份昨天的日報。要 SEND_API_KEY
//   ACTION=webhook   設定選單：setWebhook 到 functions/telegram/webhook.js（驗證碼由 SEND_API_KEY 算）、送出 9 個按鈕（lib/bot_views.mjs；改了選單要再跑）；
//                    不登記指令清單（左下「選單」鍵跳出的清單和按鈕重複、會擋畫面，使用者 2026-11-28），打 /status 這類指令照樣可以用
//   ACTION=ask QUESTION=今天有問題嗎？  替使用者問助理一句話（送一則假的使用者訊息到 webhook；和在 Telegram 打字一樣，要 SEND_API_KEY）
//   ACTION=unhook    拿掉 webhook（chat-id 要用 getUpdates 時；之後再跑一次 webhook）
//   ACTION=avatar AVATAR=a-check  把 assets/assistant-avatar/<AVATAR>.jpg 設成 bot 的頭像（setMyProfilePhoto；頻道自己的頭像不受影響）
// 環境變數：TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT（chat-id 不需要）
'use strict';
const fs = require('fs');
const env = process.env, token = env.TELEGRAM_BOT_TOKEN, chat = env.TELEGRAM_OWNER_CHAT;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const api = (m, body) => fetch('https://api.telegram.org/bot' + token + '/' + m, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
// Telegram 一則最多 4096 字；回報本來就要求 15 行內，超過就截斷並說明
const clip = (s, n) => s.length > n ? s.slice(0, n) + '\n…（太長，完整內容在 repo 的 notes/assistant）' : s;
// 在空行處切成每則不超過 n 字（Telegram 一則最多 4096 字）；一段本身太長才硬切
const chunks = (s, n) => { const out = []; let cur = ''; for (const p of s.split(/\n\n/)) { const add = (cur ? '\n\n' : '') + p; if ((cur + add).length > n && cur) { out.push(cur); cur = p; } else cur += add; } if (cur) out.push(cur); return out.flatMap(x => x.length > n ? x.match(new RegExp('[^]{1,' + n + '}', 'g')) : [x]); };
// 台北晚上 11 點到早上 7 點靜音（美洲那一波的問題常在半夜）
const quiet = () => { const h = new Date(Date.now() + 8 * 3600e3).getUTCHours(); return h >= 23 || h < 7; };

async function send(text) {
  const r = await api('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: quiet() });
  if (!r.ok) throw new Error('Telegram：' + (r.description || JSON.stringify(r)));
}

async function main() {
  const action = env.ACTION || 'forward';
  if (action === 'voice') {
    const f = String(env.FILES || '').trim(), v = (fs.existsSync(f) && JSON.parse(fs.readFileSync(f, 'utf8')).voice) || {};
    const left = (v.scenes || []).filter(x => (x.left || []).length);
    if (!left.length && !v.skipped) { console.log('旁白數字都對' + ((v.scenes || []).length ? '（重配過 ' + v.scenes.length + ' 場）' : '') + '，不用私訊'); return; }
    await send('🔊 <b>短影音旁白的數字請聽一下</b>　' + esc(f.replace(/^.*\//, '').replace(/-tts\.json$/, '')) + '\n'
      + left.map(x => '• 可能念錯 <b>' + esc(x.left.join('、')) + '</b>（重配 ' + x.tries + ' 次' + (x.quota ? '，額度用完或服務出錯' : '') + '）\n稿子：' + esc(x.text) + '\n聽到：' + esc(x.heard)).join('\n')
      + (v.skipped ? '• 這支沒有核對到：' + esc(v.skipped) : '') + '\n影片照常發');
    console.log('已私訊旁白數字');
    return;
  }
  if (action === 'report') {
    const r = await fetch('https://fiveminute.today/health/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: env.SEND_API_KEY, test: 'report' }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error('health/tick ' + r.status + ' ' + (j.error || ''));
    console.log('已私訊日報：\n' + j.text.replace(/<[^>]+>/g, ''));
    return;
  }
  if (action === 'gemini') {
    // AI 助理用的 Gemini：列出能產生文字的模型，試問一題，印出花多久、用了多少 token
    const key = env.GEMINI_API_KEY;
    if (!key) throw new Error('沒有 GEMINI_API_KEY');
    const H = { 'x-goog-api-key': key, 'Content-Type': 'application/json' };
    const list = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: H }).then(r => r.json());
    const models = (list.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', ''));
    console.log('能產生文字的模型（' + models.length + '）：\n  ' + models.join('\n  '));
    let mine = [];
    try { mine = (await import('../lib/assistant_chat.mjs')).MODELS || []; } catch (e) { /* 還沒有助理 */ }
    const tryList = mine.length ? mine : models.filter(x => /flash/.test(x) && !/tts|image|live|audio|embedding/.test(x)).slice(0, 4);
    for (const m of tryList) {
      const t = Date.now();
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: H, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: '用一句繁體中文說你是誰' }] }] }) });
      const j = await r.json().catch(() => ({}));
      const text = r.ok ? (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('').trim() : '';
      console.log(m + '：HTTP ' + r.status + '，' + (Date.now() - t) + ' ms，' + (r.ok ? text + '（token ' + JSON.stringify(j.usageMetadata || {}) + '）' : JSON.stringify(j.error || j).slice(0, 400)));
    }
    return;
  }
  if (action === 'comments') {
    // 留言回覆（functions/comments/tick.js）：只看現在會通知哪些留言，不私訊、不改記憶（不印留言者的名字）
    const r = await fetch('https://fiveminute.today/comments/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: env.SEND_API_KEY, dry: true, suggest: true }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error('comments/tick ' + r.status + ' ' + (j.error || ''));
    console.log('讀到 ' + j.posts + ' 則貼文／影片' + (j.errors.length ? '（' + j.errors.join('；') + '）' : '') + '；第一次跑會通知 ' + j.would.length + ' 則' + (j.waiting ? '，另外 ' + j.waiting + ' 則下一輪' : ''));
    j.would.forEach(c => console.log('  ' + c.at + '　〈' + c.post + '〉　「' + c.text + '」' + (c.toOurs ? '（回覆粉專的留言）' : '')
      + '\n    → 建議：' + (c.error ? '（Gemini 不能用：' + c.error + '）' : (c.reply || '不回') + (c.note ? '　📝 ' + c.note : '') + '　[' + c.model + ']')));
    return;
  }
  if (action === 'dry') {
    const r = await fetch('https://fiveminute.today/health/tick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: env.SEND_API_KEY, dry: true }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error('health/tick ' + r.status + ' ' + (j.error || ''));
    console.log('有問題的項目：' + (j.problems.length ? '' : '沒有'));
    j.problems.forEach(p => console.log('  ' + p.state + '　' + p.line.replace(/<[^>]+>/g, '')));
    j.fixed.forEach(f => console.log('會自己修：' + f.key + '　' + f.fix));
    j.escalated.forEach(k => console.log('會交給 Claude：' + k));
    j.messages.forEach(m => console.log('會私訊' + (m.silent ? '（靜音）' : '') + '：\n' + m.text.replace(/<[^>]+>/g, '')));
    return;
  }
  if (!token) throw new Error('沒有 TELEGRAM_BOT_TOKEN');
  if (action === 'webhook') {
    const { tgSecret } = await import('../lib/tg_secret.mjs');
    if (!env.SEND_API_KEY) throw new Error('沒有 SEND_API_KEY');
    const w = await api('setWebhook', { url: 'https://fiveminute.today/telegram/webhook', secret_token: await tgSecret(env.SEND_API_KEY), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
    if (!w.ok) throw new Error('setWebhook：' + w.description);
    const V = await import('../lib/bot_views.mjs');  // 選單、指令只在 lib/bot_views.mjs 定義
    // 拿掉指令清單和左下的「選單」鍵（和下面的按鈕重複）
    const c = await api('deleteMyCommands', { scope: { type: 'chat', chat_id: chat } });
    if (!c.ok) throw new Error('deleteMyCommands：' + c.description);
    await api('setChatMenuButton', { chat_id: chat, menu_button: { type: 'default' } });
    const m = await api('sendMessage', { chat_id: chat, text: V.help(), parse_mode: 'HTML', reply_markup: V.KEYBOARD });
    if (!m.ok) throw new Error('sendMessage：' + m.description);
    console.log('webhook、指令、按鈕都設好了');
    // 自我測試：假裝使用者按了「📈 數據統計」，網站應該回 200，使用者會收到一則數據統計；再看 Telegram 有沒有記到錯誤
    const t = await fetch('https://fiveminute.today/telegram/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': await tgSecret(env.SEND_API_KEY) },
      body: JSON.stringify({ update_id: 0, message: { message_id: 0, chat: { id: Number(chat), type: 'private' }, text: '📈 數據統計' } }) });
    console.log('自我測試：網站回 ' + t.status + (t.status === 200 ? '（使用者會收到一則數據統計）' : ''));
    const info = await api('getWebhookInfo', {});
    console.log('webhook：' + (info.result && info.result.url) + (info.result && info.result.last_error_message ? '；Telegram 記到的錯誤：' + info.result.last_error_message : '；沒有錯誤'));
    if (t.status !== 200) throw new Error('自我測試失敗：' + t.status);
    return;
  }
  if (action === 'ask') {
    const { tgSecret } = await import('../lib/tg_secret.mjs');
    if (!env.SEND_API_KEY) throw new Error('沒有 SEND_API_KEY');
    const q = String(env.QUESTION || '今天有問題嗎？').slice(0, 500);
    const t = await fetch('https://fiveminute.today/telegram/webhook?sync=1', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': await tgSecret(env.SEND_API_KEY) },
      body: JSON.stringify({ update_id: 0, message: { message_id: 0, chat: { id: Number(chat), type: 'private' }, text: q } }) });
    console.log('問助理「' + q + '」：網站回 ' + t.status + '\n' + (await t.text()).slice(0, 1500));
    if (t.status !== 200) throw new Error('webhook ' + t.status);
    return;
  }
  if (action === 'unhook') { const r = await api('deleteWebhook', {}); console.log(r.ok ? '已拿掉 webhook（記得之後再跑 webhook）' : r.description); return; }
  if (action === 'chat-id') {
    const r = await api('getUpdates', { allowed_updates: ['message'] });
    if (!r.ok && /webhook/i.test(r.description || '')) throw new Error('bot 已經設了 webhook（助理狀況按鈕），getUpdates 不能用：先跑 unhook，找完 chat id 再跑 webhook');
    if (!r.ok) throw new Error('getUpdates：' + r.description);
    const seen = new Map();
    for (const u of r.result || []) {
      const m = u.message;
      if (m && m.chat && m.chat.type === 'private') seen.set(m.chat.id, (m.chat.first_name || '') + (m.chat.username ? ' @' + m.chat.username : '') + '：' + String(m.text || '').slice(0, 30));
    }
    if (!seen.size) console.log('最近沒有人私訊 bot。請先在 Telegram 搜尋 bot、按「開始」（或傳任何訊息），再跑一次。');
    for (const [id, who] of seen) console.log('chat id ' + id + '　' + who);
    return;
  }
  if (action === 'avatar') {
    const name = String(env.AVATAR || '');
    const file = 'assets/assistant-avatar/' + name + '.jpg';
    if (!/^[a-z-]+$/.test(name) || !fs.existsSync(file)) throw new Error('沒有這個頭像：' + file);
    const form = new FormData();
    form.append('photo', JSON.stringify({ type: 'static', photo: 'attach://avatar' }));
    form.append('avatar', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), name + '.jpg');
    const r = await fetch('https://api.telegram.org/bot' + token + '/setMyProfilePhoto', { method: 'POST', body: form }).then(x => x.json());
    if (!r.ok) throw new Error('setMyProfilePhoto：' + (r.description || JSON.stringify(r)));
    console.log('bot 頭像已換成 ' + file);
    return;
  }
  if (!chat) throw new Error('沒有 TELEGRAM_OWNER_CHAT（先跑 action=chat-id 找到 id，設成 repo secret）');
  if (action === 'test') { await send('👋 值班助理的 Telegram 私訊接好了'); console.log('已送出測試私訊'); return; }
  const files = String(env.FILES || '').split(/\s+/).filter(f => /^notes\/(assistant|research|weekly|imitation)\/[^/]+\.txt$/.test(f) && fs.existsSync(f));
  if (!files.length) { console.log('沒有新的回報'); return; }
  for (const f of files) {
    // notes/weekly/ 是週一週報、notes/research/growth-* 是每天的成長迭代（2026-12-04）、notes/research/exp-* 是自動實驗開始和決定（2026-12-05，tool/experiments.js）、notes/research/ 其他是研究員週報，其他是值班助理的回報；超過一則的長度就在空行處切成幾則
    const head = /^notes\/weekly\//.test(f) ? '📅 <b>週一週報</b>' : /^notes\/research\/growth-/.test(f) ? '🔁 <b>成長迭代</b>' : /^notes\/research\/exp-/.test(f) ? '🧪 <b>自動實驗</b>' : /^notes\/research\/traffic-/.test(f) ? '📉 <b>流量警示</b>' : /^notes\/research\/viral-/.test(f) ? '🔥 <b>爆量提醒</b>' : /^notes\/research\//.test(f) ? '🔎 <b>短影音研究員週報</b>'
      : /^notes\/imitation\//.test(f) ? '🎯 <b>每週模仿檢討</b>' : '🤖 <b>值班助理回報</b>';
    const parts = chunks(esc(fs.readFileSync(f, 'utf8').trim()), 3600);
    for (let i = 0; i < parts.length; i++) await send(head + (parts.length > 1 ? '（' + (i + 1) + '/' + parts.length + '）' : '') + '\n' + parts[i]);
    console.log('已私訊 ' + f);
    // 週一週報：附上這週的建議（data/learning/proposals.json 裡同一天、還沒處理的），每條一則、帶「✅ 同意」「❌ 不要」
    const m = f.match(/^notes\/weekly\/(\d{4}-\d{2}-\d{2})\.txt$/);
    if (m && fs.existsSync('data/learning/proposals.json')) {
      const V = await import('../lib/bot_views.mjs');
      const ps = (JSON.parse(fs.readFileSync('data/learning/proposals.json', 'utf8')).proposals || []).filter(p => p.status === 'pending' && String(p.id).startsWith(m[1] + '-') && V.PROPOSAL_ID.test(p.id));
      for (let i = 0; i < ps.length; i++) {
        const r = await api('sendMessage', { chat_id: chat, text: V.proposalText(ps[i], ps.length > 1 ? i + 1 : 0), parse_mode: 'HTML', reply_markup: V.proposalButtons(ps[i]), disable_notification: quiet() });
        if (!r.ok) throw new Error('Telegram：' + r.description);
      }
      if (ps.length) console.log('附上 ' + ps.length + ' 條建議');
    }
  }
}

main().catch(e => { console.error(e.message); process.exit(1); });
