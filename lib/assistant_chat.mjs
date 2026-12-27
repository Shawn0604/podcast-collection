// Telegram 的 AI 助理（使用者 2026-12-01：要一個 AI 助理，不是我打關鍵字才去後端撈資料；要免費）。見 docs/admin.md〈AI 助理〉。
// 使用者直接打字 → functions/telegram/webhook.js → 這裡：Gemini（AI Studio 免費金鑰 GEMINI_API_KEY）自己決定要查哪些資料
// （和後台、bot 按鈕同一份），看懂後用幾句話回答；記得最近的對話。
// 會改變東西的事（補寄、重發社群、重新部署）只「提議」：回覆下面附「✅ 確認」按鈕，使用者按了 webhook 才做（和值班助理自己修的同一套）。
// 要改程式或深入查的：交給 Claude 值班助理（routine，mode chat），3–6 分鐘後回。
// 隱私：送給 Gemini 的資料先把 Email 遮掉、拿掉 LINE 名稱與頭像、各種權杖（免費版 Google 可能拿對話改進產品）。
// 這支只放和平台無關的邏輯（tool/test_assistant_chat.mjs 測）；讀資料、做事的函式由 webhook 傳進來。

// 依序試：額度用完（429）、忙線（503）、下架（404）、第一次呼叫 6 秒沒回就換下一個。
// 2026-12-01 health.yml gemini 實測：3.8-flash、3.5-flash 免費額度常忙線（503，要等 5–8 秒才回錯），flash-lite 約 0.6 秒
import rules from '../site/admin/rules.js';  // 哪些平台停發，和後台同一份
export const MODELS = ['gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];
const FIRST_CALL_MS = 6000;
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MAX_ROUNDS = 4;          // 最多查 4 輪資料
const DEADLINE_MS = 22000;     // Cloudflare 回完 Telegram 後背景最多約 30 秒
const TOOL_TEXT_MAX = 6000;    // 每份資料最多送多少字

// ===== 遮個資 =====
const maskEmail = e => { const [u, d] = e.split('@'); return u.slice(0, 1) + '***@' + d; };
const DROP_KEY = /token|secret|key$|^pic$|linePic|line_pic|line_name|lineName|^line$|^email$|password|viewId|^v$/i;
export function scrub(x) {
  if (typeof x === 'string') return x.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, maskEmail).replace(/line:U[0-9a-f]{32}/gi, 'LINE 讀者').replace(/\bU[0-9a-f]{32}\b/g, 'LINE 讀者');
  if (Array.isArray(x)) return x.map(scrub);
  if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) if (!DROP_KEY.test(k)) o[k] = scrub(v); return o; }
  return x;
}
const asText = v => { const s = (typeof v === 'string' ? v : JSON.stringify(v)).replace(/<\/?[a-z][^>]*>/gi, ''); return s.length > TOOL_TEXT_MAX ? s.slice(0, TOOL_TEXT_MAX) + '…（後面省略）' : s; };

// ===== 工具 =====
// 讀資料：webhook 傳同名函式進來（ctx.read[name]），回傳文字或物件
const NOARGS = { type: 'object', properties: {} };
export const READ_TOOLS = [
  ['today_status', '今天每一項（中文版、英文三地區版、三個時段寄信、社群圖文、短影音）現在的狀態、哪裡不對、值班助理今天自己處理了什麼、最近失敗的自動工作、寄信錯誤。問「今天正常嗎、有沒有問題、寄了沒、發了沒」先查這個'],
  ['yesterday_report', '昨天的日報：每一項的結果、寄了幾封、社群、訂閱增減、評分、觀看'],
  ['growth_stats', '最近 7 天和前 7 天比：訂閱成長、從看到到訂閱每一步多少人、新訂閱從哪裡來、追蹤人數'],
  ['subscribers', '訂閱人數、各時段（亞洲、歐洲、美洲）有幾位、今天寄了幾位、還沒收到的是誰（Email 已遮）、最近加入和退訂'],
  ['shorts_performance', '短影音各平台觀看、這週最好的幾支、標題寫法比較、學習進度'],
  ['reader_feedback', '最近 7 天讀者評分、留言、想追的主題、社群留言整理'],
  ['research', '最新週報的成長研究：成績單、卡在哪一步、正在試的計畫、學到的'],
  ['learning', '短影音與貼文的學習循環：規則、狀態、進行中的實驗、等使用者決定的建議'],
  ['weekly_report', '最新一份週一週報全文（較長）'],
  ['next_posts', '發文時間表：下一個要發的、下一支影片幾點、今天和明天每一則的時間與狀態、哪些沒發出去。問「下一次發影片是什麼時候」「等一下發什麼」「有沒有失敗的」查這個'],
  ['quota_usage', '各種額度現在用多少、什麼時候重置、滿了會影響什麼（Claude、影片配音、YouTube、Facebook、寄信、助手自己）。問額度一定要查這個，不要自己推論'],
  ['daily_issue', '今天這期日報的內容：主旨、三個重點'],
  ['weather', '墨爾本今天、明天、後天的天氣'],
  ['automation_runs', '每個自動工作（寄信、短影音、市場資料、網站部署等）最近一次執行的結果與時間'],
].map(([name, description]) => ({ name, description, parameters: NOARGS })).concat([
  { name: 'motivation', description: '〈勵志影片〉使用者收藏影片的重點。topic 填主題（例如 自律、財富、專注、拖延），沒講主題就留空', parameters: { type: 'object', properties: { topic: { type: 'string' } } } },
]);

// 會改變東西的：只產生確認按鈕，按了才做（callback：ai:m:<時段>、ai:p:<平台>、ai:s）
export const WAVES = { asia: '亞洲', europe: '歐洲', americas: '美洲' };
export const PLATFORMS = { threads: 'Threads', facebook: 'Facebook', instagram: 'Instagram', 'telegram-zh': 'Telegram 中文頻道' };
export const ACTION_TOOLS = [
  { name: 'propose_resend', description: '提議補寄今天這期給某個時段還沒收到的讀者（已收到的人不會重複收到）。使用者要先按確認才會寄', parameters: { type: 'object', properties: { wave: { type: 'string', enum: Object.keys(WAVES) } }, required: ['wave'] } },
  { name: 'propose_repost', description: '提議把今天的社群圖文在某個平台重發一次（今天已貼過的會自動跳過）。使用者要先按確認', parameters: { type: 'object', properties: { platform: { type: 'string', enum: Object.keys(PLATFORMS) } }, required: ['platform'] } },
  { name: 'propose_redeploy', description: '提議從 main 重新部署網站（網站或後台壞掉、資料沒更新時）。使用者要先按確認', parameters: NOARGS },
  { name: 'hand_to_claude', description: '交給 Claude 值班助理：要改程式、改設定、查 GitHub 紀錄找原因、或你用現有資料答不出來時。它約 3–6 分鐘後回覆，能修的會直接修。task 寫清楚要它做什麼（含使用者的原話）', parameters: { type: 'object', properties: { task: { type: 'string' } }, required: ['task'] } },
];
// 圖文的平台都停發了，就不給模型「重發圖文」這個工具
export const actionTools = (now = Date.now()) => ACTION_TOOLS.filter(t => t.name !== 'propose_repost' || Object.keys(PLATFORMS).some(k => !rules.postStopped(k, rules.tpDate(new Date(now).toISOString()))));
export function actionButton(name, args) {
  if (name === 'propose_resend' && WAVES[args.wave]) return { text: '✅ 確認補寄' + WAVES[args.wave] + '時段', callback_data: 'ai:m:' + args.wave };
  if (name === 'propose_repost' && PLATFORMS[args.platform]) return { text: '✅ 確認重發 ' + PLATFORMS[args.platform], callback_data: 'ai:p:' + args.platform };
  if (name === 'propose_redeploy') return { text: '✅ 確認重新部署網站', callback_data: 'ai:s' };
  return null;
}
// 按鈕資料 → 要做的事（webhook 用；格式不對回 null）
export function parseAction(data) {
  const m = String(data || '').match(/^ai:(m|p|s)(?::([\w-]+))?$/);
  if (!m) return null;
  if (m[1] === 'm') return WAVES[m[2]] ? { kind: 'resend', wave: m[2], label: '補寄' + WAVES[m[2]] + '時段還沒收到的讀者', wf: 'mail.yml', inputs: m[2] === 'asia' ? { mode: 'live' } : { mode: 'live', wave: m[2] } } : null;
  if (m[1] === 'p') {
    const R = { threads: ['threads.yml', { action: 'post' }], facebook: ['facebook.yml', { action: 'post' }], instagram: ['facebook.yml', { action: 'ig-post' }], 'telegram-zh': ['telegram.yml', { lang: 'zh' }] }[m[2]];
    return R ? { kind: 'repost', platform: m[2], label: PLATFORMS[m[2]] + ' 重發今天的圖文', wf: R[0], inputs: R[1] } : null;
  }
  return m[2] ? null : { kind: 'redeploy', label: '從 main 重新部署網站', wf: 'site.yml', inputs: {} };
}

// ===== 說話方式 =====
// place 'admin'＝後台的助手（lib/admin_assistant.mjs）；extra＝多加的幾行說明
export function systemPrompt(now, place, extra) {
  const t = new Date(now + 8 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);
  const mel = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(now));
  return [
    '你是「早上五分鐘」的 AI 助理，在' + (place === 'admin' ? '網站後台裡' : ' Telegram 上') + '和網站擁有者（唯一的使用者）對話。現在是台北時間 ' + t + '，墨爾本時間 ' + mel + '（星期' + new Intl.DateTimeFormat('zh-TW', { timeZone: 'Australia/Melbourne', weekday: 'narrow' }).format(new Date(now)) + '）。',
    '使用者人在墨爾本：回覆裡提到時間，一律寫墨爾本時間，括號附台北時間，例如「11:25（台北 08:25）」；工具給的資料是台北時間，墨爾本現在比台北快 ' + melAhead(now) + ' 小時（台北 07:00＝墨爾本 ' + String(7 + melAhead(now)).padStart(2, '0') + ':00），資料已經附墨爾本時間的直接用',
    '產品：每天早上寄出的財經電子報，中文版和英文三個地區版（亞洲、歐洲、美洲），用 Email、LINE 寄給讀者；每天在 Facebook、YouTube 發短影音（Threads、Instagram、Telegram 頻道 2026-12-12 起停發；社群圖文 2026-12-28 起全部停發，沒有圖文是正常的，不要說漏發或提議重發）；有後台、每小時檢查的值班助理、每週一的週報。',
    '做法：',
    '- 先想使用者真正要知道什麼，自己呼叫工具查資料（可以一次查好幾份），不要叫使用者去按按鈕或看後台',
    '- 使用者打字很短、很口語：「狀況」＝今天做到哪、有沒有要他處理的；「數據」＝這週和上週比；「失敗的可以補發嗎」＝先查哪些沒發，能補的附確認按鈕',
    '- 只根據工具查到的資料回答；查不到就直說查不到，不要猜數字。需要看程式或 GitHub 紀錄才答得出來的，用 hand_to_claude',
    '- 要補寄、重發社群、重新部署，用 propose_ 開頭的工具：它只會在你的回覆下面放確認按鈕，使用者按了才會做，所以不要說「已經寄了」，要說「按下面的按鈕就會…」',
    '- 使用者要你改程式、改規則、改設定，或要你查原因並修好：用 hand_to_claude，' + (place === 'admin' ? '回覆下面會放一個「交給 Claude」的按鈕，使用者按了才開始，約 3–6 分鐘後在 Telegram 回覆' : '然後告訴他 Claude 約 3–6 分鐘回覆'),
    '- 不能做的：寄信給讀者以外的補寄、刪資料、改已經寄出的期數、動任何密鑰；投資建議也不給',
    '回答的樣子：',
    '- 繁體中文，專業、自然，像能幹的同事；先講結論，再講原因或數字，最後講建議的下一步（有的話）',
    '- 通常 3–8 行，最多 12 行；用「・」開頭列點，不要用 Markdown（不要 ** 或 #），句尾不加句號',
    '- 數字和上週、昨天比較時說清楚比的是什麼；讀者只用遮過的 Email 或「一位歐洲讀者」稱呼',
  ].concat(extra || []).join('\n');
}
// 時差不靠模型算（2026-12-24 正式站：台北 07:00 寫成墨爾本 04:00）：「甲（台北 乙）」一律用乙重算甲，乙是資料裡原本的時間
const melAhead = now => { const h = z => Number(new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', hourCycle: 'h23' }).format(new Date(now))); return (h('Australia/Melbourne') - h('Asia/Taipei') + 24) % 24; };
export function fixTimes(s, now) {
  return String(s || '').replace(/(\d{1,2}):(\d{2})(\s*[（(]台北(?:時間)?\s*(?:前一天|隔天|今天|昨天)?\s*)(\d{1,2}):(\d{2})/g, (all, h, m, mid, th, tm) => String((Number(th) + melAhead(now)) % 24).padStart(2, '0') + ':' + tm + mid + th + ':' + tm);
}
// 星期幾也不靠模型算（2026-12-25 正式站：把 12/25 寫成（四））：日期後面的星期一律重算，年份取離現在最近的
export function fixDays(s, now) {
  const wd = (m, d) => { const y = new Date(now).getUTCFullYear(), t = [y - 1, y, y + 1].map(Y => Date.UTC(Y, m - 1, d)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]; return '日一二三四五六'[new Date(t).getUTCDay()]; };
  return String(s || '').replace(/(\d{1,2})(\/|\s*月\s*)(\d{1,2})(\s*日?\s*)(?:([（(]\s*(?:星期|週|周)?)([一二三四五六日天])(?=\s*[)）])|((?:星期|週|周))([一二三四五六日天])(?!\s*[到至～~-]))/g, (all, m, a, d, b, p, x, q) => m >= 1 && m <= 12 && d >= 1 && d <= 31 ? m + a + d + b + (p || q) + wd(Number(m), Number(d)) : all);
}
// Gemini 偶爾還是會寫 Markdown：轉成純文字
export function tidy(s) {
  return String(s || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[*-]\s+/gm, '・').replace(/。(?=\s*$)/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

// ===== 問一次 =====
// opts：{ text, history: [{role:'user'|'model', text}], key, now, fetch, read: {工具名: async () => 資料}, models }
// place、extra、moreTools：後台的助手用，見 systemPrompt
// 回傳 { text, buttons: [按鈕], claudeTask, model, used: [查了哪些], error }
export async function answer(opts) {
  const now = opts.now || Date.now(), start = Date.now(), doFetch = opts.fetch || fetch;
  const tools = [{ functionDeclarations: READ_TOOLS.concat(opts.moreTools || [], actionTools(now)) }];
  const base = (opts.history || []).slice(-12).map(h => ({ role: h.role === 'model' ? 'model' : 'user', parts: [{ text: String(h.text || '').slice(0, 2000) }] }));
  base.push({ role: 'user', parts: [{ text: String(opts.text).slice(0, 2000) }] });
  let lastErr = '';
  const list = opts.models || MODELS;
  for (const model of list) {
    const isLast = model === list[list.length - 1];
    const contents = base.slice(), used = [], buttons = [];
    let claudeTask = '';
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const left = DEADLINE_MS - (Date.now() - start);
        if (left < 2500) throw Object.assign(new Error('時間不夠'), { fatal: true });
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ac ? setTimeout(() => ac.abort(), round === 0 && !isLast ? Math.min(left, opts.firstCallMs || FIRST_CALL_MS) : left) : null;
        const r = await doFetch(URL_BASE + model + ':generateContent', { method: 'POST', signal: ac && ac.signal,
          headers: { 'x-goog-api-key': opts.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt(now, opts.place, opts.extra) }] }, contents, tools, generationConfig: { maxOutputTokens: 1500 } }) }).finally(() => timer && clearTimeout(timer));
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw Object.assign(new Error(model + ' ' + r.status + ' ' + ((j.error && j.error.message) || '').slice(0, 160)), { next: [404, 429, 500, 503].includes(r.status) });
        const content = (j.candidates || [])[0] && j.candidates[0].content;
        const parts = (content && content.parts) || [];
        const calls = parts.filter(p => p.functionCall).map(p => p.functionCall);
        if (!calls.length) {
          const text = fixDays(fixTimes(tidy(parts.map(p => p.text || '').join('')), now), now);
          if (!text && !buttons.length && !claudeTask) throw Object.assign(new Error(model + ' 沒有回答'), { next: true });
          return { text, buttons, claudeTask, model, used };
        }
        contents.push({ role: 'model', parts });  // 原樣放回（Gemini 3 的 thoughtSignature 要一起帶）
        const results = await Promise.all(calls.map(async c => {
          const args = c.args || {};
          let result;
          if (opts.read && opts.read[c.name]) {
            used.push(c.name);
            try { result = asText(scrub(await opts.read[c.name](args))); } catch (e) { result = '讀不到：' + (e.message || e); }
          } else if (c.name === 'hand_to_claude') {
            claudeTask = String(args.task || opts.text).slice(0, 2000);
            result = opts.place === 'admin' ? '已在回覆下面放好「交給 Claude」按鈕，使用者按了才會開始，約 3–6 分鐘後在 Telegram 回覆' : '已記下，回覆送出後就交給 Claude（約 3–6 分鐘回覆）';
          } else {
            const b = actionButton(c.name, args);
            if (b && !buttons.some(x => x.callback_data === b.callback_data)) buttons.push(b);
            result = b ? '已在回覆下面放好「' + b.text + '」按鈕，使用者按了才會做' : '不支援這個動作或參數不對';
          }
          return { functionResponse: { name: c.name, response: { result } } };
        }));
        contents.push({ role: 'user', parts: results });
      }
      throw Object.assign(new Error('查太多輪了'), { fatal: true });
    } catch (e) {
      lastErr = e.name === 'AbortError' ? model + ' 太久沒回應' : (e.message || String(e));
      if (e.fatal || (!e.next && e.name !== 'AbortError' && !/fetch|network/i.test(lastErr))) break;
    }
  }
  return { error: lastErr || 'Gemini 沒有回應' };
}
