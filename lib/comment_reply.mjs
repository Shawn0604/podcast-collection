// Facebook 新留言 → Telegram 附建議回覆，按一下用粉專身分送出（使用者 2026-12-03：有新留言但沒有自動回覆）。見 docs/admin.md〈留言回覆〉。
// 不讓 AI 直接公開回覆：財經內容、讀者多是 55 歲以上，回錯一句代價高；所以 AI 只寫建議，使用者按「✅ 送出」或自己回覆那則訊息才會送出。
// 流程：Apps Script commentTick（每 15 分鐘）→ functions/comments/tick.js 讀粉專最近 7 天的貼文和影片留言 → 這裡挑出「還沒回、還沒通知過」的
//   → Gemini（免費金鑰 GEMINI_API_KEY）寫建議 → Telegram 卡片（✅ 送出／🔄 換一個／🙈 不回／打開留言）→ functions/telegram/webhook.js 處理按鈕。
// 這支只放和平台無關的邏輯（tool/test_comments.mjs 測）；讀 Facebook、送 Telegram 在 functions/comments/tick.js 和 webhook。
// 建議只有一兩句：最快的 flash-lite 先（約 0.6 秒）；2026-12-03 第一次線上試，3.8-flash 先試時 4 則有 2 則逾時
export const MODELS = ['gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];

const H = 3600e3;
export const WINDOW_DAYS = 7;          // 看最近 7 天發的貼文和影片
export const FIRST_LOOKBACK = 24 * H;  // 第一次跑：最近 24 小時的留言
const OVERLAP = 30 * 60e3;             // 留言時間往回多看 30 分鐘（Facebook 偶爾晚一點才讀得到），靠 seen 去重
const SEEN_KEEP = 3 * 24 * H;          // seen 只留 3 天（Apps Script 一個指令碼屬性最多 9KB）
export const MAX_CARDS = 6;            // 一次最多發幾張卡片；其他的下一輪再發
// 「訂閱」由 Meta 商業套件的「留言以傳送訊息」自動私訊（使用者 2026-12-03 設定），這裡不重複通知
export const AUTO_HANDLED = /訂閱/;

const tail = id => String(id || '').split('_').pop();
const flat = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
export const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 粉專貼文、影片（Graph API 的 /feed、/videos，各帶 comments{…, comments{…}}）→ 要通知的留言
// posts：[{ id, message|description|title, created_time, permalink_url, comments: { data: [{ id, message, created_time, from, permalink_url, comments: { data: [...] } }] } }]
// 回傳 { picked: [留言], seen: 新的 seen, since, waiting: 還有幾則下次發 }
export function pickNew(posts, state, pageId, now) {
  state = state || {};
  const since = state.since ? Date.parse(state.since) - OVERLAP : now - FIRST_LOOKBACK;
  const seen = Object.assign({}, state.seen || {});
  const isPage = c => !!(c && c.from && String(c.from.id) === String(pageId));
  const out = [], dup = new Set();
  for (const p of posts || []) {
    const title = flat(p.message || p.description || p.title || '', 300);
    for (const c of ((p.comments && p.comments.data) || [])) {
      const replies = (c.comments && c.comments.data) || [];
      // 我們自己的留言（影片下面的訂閱連結那則）：底下觀眾的回覆，在我們之後沒有再回的才算
      const cands = isPage(c)
        ? replies.filter(r => !isPage(r) && !replies.some(x => isPage(x) && Date.parse(x.created_time) >= Date.parse(r.created_time)))
        : (replies.some(isPage) ? [] : [c]);
      for (const x of cands) {
        const k = tail(x.id), t = Date.parse(x.created_time);
        if (!k || dup.has(k) || seen[k] || !(t >= since)) continue;
        if (!String(x.message || '').trim()) continue;            // 只有貼圖、照片：沒有字可回
        if (AUTO_HANDLED.test(x.message || '')) continue;
        dup.add(k);
        out.push({ id: x.id, key: k, text: flat(x.message, 500), name: (x.from && x.from.name) || '', at: t, url: x.permalink_url || p.permalink_url || '',
          post: title, postUrl: p.permalink_url || '', toOurs: isPage(c) });
      }
    }
  }
  out.sort((a, b) => a.at - b.at);
  const picked = out.slice(0, MAX_CARDS);
  return { picked, waiting: out.length - picked.length, since: new Date(now).toISOString(), seen: pruneSeen(seen, now) };
}
export function pruneSeen(seen, now) {
  const o = {};
  for (const [k, t] of Object.entries(seen || {})) if (now - t < SEEN_KEEP) o[k] = t;
  return o;
}
// 卡片送出去了才記下（送失敗下一輪再試）；有留言還沒發（超過 MAX_CARDS）時 since 不往前，下一輪接著發
export function nextState(state, picked, sentKeys, waiting, now) {
  const seen = pruneSeen(Object.assign({}, (state && state.seen) || {}), now);
  for (const k of sentKeys) seen[k] = now;
  const allSent = picked.every(c => sentKeys.includes(c.key));
  return { since: waiting || !allSent ? ((state && state.since) || new Date(now - FIRST_LOOKBACK).toISOString()) : new Date(now).toISOString(), seen, last: now };
}

// ===== AI 建議 =====
export function replyPrompt() {
  return [
    '你是「早上五分鐘」Facebook 粉專的編輯，粉專每天發財經新聞的白話短影音，觀眾多是台灣 55 歲以上的男性。',
    '請替一則觀眾留言寫一則粉專的公開回覆建議，給粉專主人看過、按一下才會送出。',
    '回覆的寫法：',
    '- 繁體中文，像有禮貌、專業的編輯本人在說話，自然、不客套；不用公文腔（納入、予以、敬請）、網路用語和表情符號',
    '- 15 到 60 個字，一到兩句；先回應對方說的重點',
    '- 問題能從影片說明回答的，簡短回答；答不了的，謝謝對方的建議並說會參考，不要承諾之後一定做',
    '- 不給投資建議、不報明牌、不預測漲跌；影片說明裡沒有的數字不要提，不要編數字',
    '- 比較國家、政治的留言：中立、就事論事，回到數據本身，不站隊、不評論政府',
    '- 不推銷訂閱、不放連結、不稱呼對方名字；句尾不加句號',
    '- 廣告、詐騙、洗版、謾罵：reply 留空，note 寫原因',
    '只回 JSON：{"reply": "建議回覆", "note": "給粉專主人的一句話（對方想要什麼、可不可以當題材），沒有就空字串"}',
  ].join('\n');
}
export function cleanReply(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/^[「"']|[」"']$/g, '').replace(/[。.]+$/, '').trim().slice(0, 200);
}
// opts：{ post, comment, avoid（上一則建議，換一個時用）, key, fetch, models } → { reply, note, model } 或 { error }
export async function suggest(opts) {
  const doFetch = opts.fetch || fetch, list = opts.models || MODELS, start = Date.now();
  const user = '影片說明：' + flat(opts.post, 400) + '\n觀眾留言：' + flat(opts.comment, 500) + (opts.toOurs ? '\n（這則是回覆粉專自己的留言）' : '')
    + (opts.avoid ? '\n上一個建議是「' + flat(opts.avoid, 200) + '」，請換一個不同的說法或角度' : '');
  const errs = [];
  for (let i = 0; i < list.length; i++) {
    const model = list[i];
    if (Date.now() - start > 18000) break;
    if (i && errs.length && /429|503/.test(errs[errs.length - 1])) await new Promise(ok => setTimeout(ok, 1500));  // 忙線、太頻繁：等一下再換
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), i === list.length - 1 ? 8000 : 5000) : null;
    try {
      const r = await doFetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', signal: ac && ac.signal, headers: { 'x-goog-api-key': opts.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: replyPrompt() }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { maxOutputTokens: 600, responseMimeType: 'application/json', temperature: opts.avoid ? 1 : 0.6 } }),
      }).finally(() => timer && clearTimeout(timer));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { errs.push(model + ' ' + r.status); continue; }
      const raw = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      const txt = raw.map(p => p.text || '').join('').trim();
      let o = null;
      try { o = JSON.parse(txt.replace(/^```(json)?|```$/g, '')); } catch (e) { o = { reply: txt, note: '' }; }
      const reply = cleanReply(o.reply), note = flat(o.note, 120);
      if (!reply && !note) { errs.push(model + ' 沒有回答'); continue; }
      return { reply, note, model };
    } catch (e) { errs.push(e.name === 'AbortError' ? model + ' 太久沒回應' : (e.message || String(e))); }
  }
  return { error: errs.join('；') || 'Gemini 沒有回應' };
}
// Gemini 不能用的時候：通用的一句，卡片上說明可以自己改寫
export const FALLBACK = '謝謝你的留言，我們會參考';

// ===== Telegram 卡片 =====
// 卡片的文字也是之後按鈕要用的資料（按「送出」時從卡片讀建議回覆），所以格式固定：標記行不要改
const M_SUGGEST = '🤖 建議回覆', M_SKIP = '🤖 建議不回', M_NOTE = '📝 ', M_HINT = '按「✅ 送出」就用粉專身分回覆；想自己寫，直接回覆這則訊息';
const ago = (t, now) => { const m = Math.max(1, Math.round((now - t) / 60e3)); return m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.round(m / 60) + ' 小時前' : Math.round(m / 1440) + ' 天前'; };
// c：pickNew 的一則（或 parseCard 讀回來的）；s：{ reply, note, error }；done：{ text, at } 已送出
export function cardText(c, s, now, done) {
  const head = '💬 <b>Facebook 新留言</b>' + (c.toOurs ? '（回覆粉專的留言）' : '');
  const lines = [head, '影片〈' + esc(flat(c.post, 60) || '（沒有說明）') + '〉', esc(c.name || '一位觀眾') + (c.at ? ' · ' + ago(c.at, now) : ''), '「' + esc(flat(c.text, 500)) + '」', ''];
  if (done) {
    lines.push('✅ 已用粉專回覆' + (done.at ? '（' + new Date(done.at + 8 * H).toISOString().slice(11, 16) + '）' : ''), esc(done.text));
    return lines.join('\n');
  }
  if (done === false) { lines.push('🙈 已略過，不回覆'); return lines.join('\n'); }
  if (s.reply) lines.push(M_SUGGEST, esc(s.reply)); else lines.push(M_SKIP);
  if (s.note) lines.push('', M_NOTE + esc(s.note));
  if (s.error) lines.push('', '（AI 暫時不能用：' + esc(flat(s.error, 60)) + '，上面是通用回覆）');
  lines.push('', M_HINT);
  return lines.join('\n');
}
// 卡片（Telegram 回傳的純文字）→ { post, name, text, reply, note }；讀不懂回 null
export function parseCard(plain) {
  const L = String(plain || '').split('\n');
  if (!/Facebook 新留言/.test(L[0] || '')) return null;
  const post = ((L[1] || '').match(/^影片〈(.*)〉$/) || [])[1] || '';
  const name = String(L[2] || '').replace(/ · .*$/, '');
  const text = ((L[3] || '').match(/^「([\s\S]*)」$/) || [])[1] || '';
  const i = L.indexOf(M_SUGGEST);
  const reply = i >= 0 ? String(L[i + 1] || '').trim() : '';
  const n = L.find(l => l.startsWith(M_NOTE));
  return { post: post === '（沒有說明）' ? '' : post, name: name === '一位觀眾' ? '' : name, text, reply, note: n ? n.slice(M_NOTE.length) : '', toOurs: /回覆粉專的留言/.test(L[0]) };
}
// 按鈕：callback 最多 64 bytes；留言編號是「數字_數字」
export const CB = /^cm:([srx]):(\d{1,30}_\d{1,30})$/;
export function cardButtons(id, url, hasReply) {
  const row1 = hasReply ? [{ text: '✅ 送出', callback_data: 'cm:s:' + id }, { text: '🔄 換一個', callback_data: 'cm:r:' + id }]
    : [{ text: '✍️ 還是寫一則', callback_data: 'cm:r:' + id }];
  const row2 = [{ text: '🙈 不回', callback_data: 'cm:x:' + id }];
  if (url) row2.push({ text: '打開留言', url });
  return { inline_keyboard: [row1, row2] };
}
export const parseButton = data => { const m = String(data || '').match(CB); return m ? { action: { s: 'send', r: 'redo', x: 'skip' }[m[1]], id: m[2] } : null; };
// 訊息上的按鈕 → { id, url }（使用者回覆卡片時，從被回覆的那則找留言編號）
export function fromMarkup(markup) {
  let id = '', url = '';
  for (const row of ((markup && markup.inline_keyboard) || [])) for (const b of row) {
    const p = b.callback_data && parseButton(b.callback_data);
    if (p && !id) id = p.id;
    if (b.url && !url) url = b.url;
  }
  return id ? { id, url } : null;
}
