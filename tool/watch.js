#!/usr/bin/env node
// 追蹤頻道的新片整理（使用者 2026-12-20：硅谷101、滢洁投資圈一發片就整理成 FB 貼文）
// 流程：data/watch/channels.json 的頻道 → YouTube RSS 找新片（跳過 Shorts、太短的）→ Gemini 直接看影片（每 20 分鐘一段做筆記）
//   → 用筆記寫一篇有故事性的繁中貼文＋畫一張「一張圖看懂」邏輯圖（tool/watch_map.js） → 存 notes/watch/日期-影片ID.md → 私訊到 Telegram（TELEGRAM_OWNER_CHAT）給使用者看
//   → 排程到「早晨日報」粉專下一個空的早上 07:00（台北，FB 自己的排程發文）。記錄在 state/watch.json（seen：處理過的影片；tries：失敗次數）。
// 發文時間、字數這些設定在 data/watch/channels.json 的 settings（後台〈早晨日報 › 設定〉讀同一份）
// 用法：
//   node tool/watch.js            找新片，一次最多整理 1 支（省 Gemini 額度，排程每 3 小時一次）
//   node tool/watch.js seed       第一次用：把每個頻道現有的影片都記成看過，之後只整理新的
//   node tool/watch.js video ID   指定一支影片重做（不管看過沒有）
//   DRY=1                          不私訊、不寫檔，只印出草稿
// 需要：GEMINI_API_KEY；私訊另需 TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT（沒設就只存檔）
'use strict';
const fs = require('fs');
const path = require('path');
const noPeriod = require('./no_period');
const fb = require('./facebook');

const ROOT = path.join(__dirname, '..');
const CH_FILE = path.join(ROOT, 'data/watch/channels.json');
const STATE = path.join(ROOT, 'state/watch.json');
const OUT = path.join(ROOT, 'notes/watch');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 免費版常 503 忙線：一個一個換
const CHUNK = 20 * 60;          // 每段 20 分鐘（低解析度約 11 萬 token）
const MAX_CHUNKS = 6;           // 最多看 2 小時
const TOK_PER_SEC = 92;         // 低解析度每秒影片約 92 token（實測 10 分鐘 5.5 萬）
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const SET = Object.assign({ post_hour: 7, words: [350, 550], max_age_days: 7, min_minutes: 3 }, (readJSON(CH_FILE, {}) || {}).settings);
const MIN_LEN = SET.min_minutes * 60;  // 太短當作短片，不整理
const MAX_AGE_DAYS = SET.max_age_days;  // 太舊的不補
const MAX_TRIES = 3;            // 同一支失敗 3 次就放棄並私訊
const DRY = !!process.env.DRY;
const sleep = ms => new Promise(ok => setTimeout(ok, ms));

const unesc = s => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const taipei = t => new Date(new Date(t).getTime() + 8 * 3600e3).toISOString().slice(0, 10);

// ===== 找新片 =====
async function feed(ch) {
  const r = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channel_id);
  if (!r.ok) throw new Error(ch.name + ' RSS ' + r.status);
  const x = await r.text();
  return [...x.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const e = m[1], g = re => ((e.match(re) || [])[1] || '');
    return { id: g(/<yt:videoId>(.*?)<\/yt:videoId>/), title: unesc(g(/<title>(.*?)<\/title>/)), published: g(/<published>(.*?)<\/published>/),
      link: g(/<link rel="alternate" href="(.*?)"/), channel: ch.name, key: ch.key };
  }).filter(v => v.id);
}
const isShort = v => /\/shorts\//.test(v.link) || /#shorts/i.test(v.title);

// 影片長度（秒）：從觀看頁讀；讀不到回 0（之後一段一段看到沒有為止）
async function length(id) {
  try {
    const r = await fetch('https://www.youtube.com/watch?v=' + id, { headers: { 'Accept-Language': 'en', 'User-Agent': 'Mozilla/5.0' } });
    const m = (await r.text()).match(/"lengthSeconds":"(\d+)"/);
    return m ? Number(m[1]) : 0;
  } catch (e) { return 0; }
}

// ===== Gemini =====
async function gemini(parts, opts = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('沒有 GEMINI_API_KEY');
  const errs = [];
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }],
          generationConfig: Object.assign({ thinkingConfig: { thinkingLevel: 'low' } }, opts.video ? { mediaResolution: 'MEDIA_RESOLUTION_LOW' } : {}, opts.json ? { responseMimeType: 'application/json' } : {}) }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const txt = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim();
        if (txt) return { text: txt, model, tokens: (j.usageMetadata || {}).promptTokenCount || 0 };
        errs.push(model + ' 沒有回答'); break;
      }
      const msg = model + ' ' + r.status + ' ' + String((j.error || {}).message || '').slice(0, 120);
      errs.push(msg);
      if (r.status === 400 && opts.video) { const e = new Error(msg); e.badRange = true; throw e; }  // 超過影片長度
      if (r.status === 429) { await sleep(65e3); continue; }      // 太頻繁：等一分鐘再試一次
      if (r.status === 503 || r.status === 500) { await sleep(15e3 * (attempt + 1)); continue; }
      break;
    }
  }
  throw new Error(errs.join('；'));
}

const NOTE_PROMPT = (v, from, to) => `這是 YouTube 頻道「${v.channel}」的影片〈${v.title}〉第 ${Math.floor(from / 60)}–${Math.floor(to / 60)} 分鐘
請用繁體中文（台灣用語）把這一段的內容整理成詳細筆記：
- 依序列出講者的每個論點，以及支持它的具體數字、公司、人名、例子、比喻
- 如果有受訪者，寫出是誰、什麼身分
- 只整理影片裡講到的內容，不要加入你自己的評論或影片沒說的資訊
- 這一段如果沒有實質內容（片頭、廣告、片尾），就寫「無實質內容」`;

// 「早晨日報」粉專的寫法：純文字、和「早上五分鐘」的白話口吻要有區隔
// 使用者 2026-12-20：列點版「還不錯，但缺少故事性」→ 改寫成故事：要有溫度，同時邏輯要嚴密
const POST_PROMPT = (v, notes) => `你是台灣財經媒體的資深科技記者，替 Facebook 粉專「早晨日報」寫一篇純文字的財經故事
讀者是早上滑手機的上班族：要讓他願意一路讀完，讀完能清楚講出「發生了什麼、為什麼、接下來會怎樣」
下面是 YouTube 頻道「${v.channel}」的影片〈${v.title}〉的完整筆記，請把它寫成一個故事，不是條列摘要

怎麼寫成故事：
A. 動筆前先在心裡想好（不要輸出）：整支影片其實在回答哪一個問題？答案要經過哪 3–4 步推論才走得到？每一步各用哪個證據？全文只追這一條線，和主線無關的內容大膽捨棄，不要什麼都放
B. 開頭從一個具體的畫面、人物或反差數字切入（例：一個 Agent 有 80% 的時間在等人類按確認），讓人想知道「為什麼會這樣」，不要用「近年來」「隨著科技發展」這種空泛開場
C. 中段一步一步推：一段只講一件事，每一段的第一句都要接住上一段留下的疑問，讀者不需要猜段落之間的關係；轉折詞要用對：「原因在於」後面必須是上一段那個現象的原因，「也就是說」後面必須是同一件事換句話說，「但」後面必須真的相反，用不對就不要用
D. 每個論點都要有證據：具體數字、公司、研究、受訪者的經驗；講者的推測要寫成推測（「他認為」「預估」），不能寫成事實
E. 溫度來自具體和人：用一個生活化的比喻解釋最難懂的概念（全文最多 2 個比喻），寫出受訪者的親身例子；不要煽情、不要誇飾、不要說教
F. 結尾回到開頭的那個畫面或問題，收在「接下來值得看什麼」：一兩句清楚的判斷，讓人有餘韻，不要喊口號、不要建議讀者買賣任何股票
G. 寫完自己檢查一遍：把每段第一句連起來讀，應該就是一條說得通的因果鏈；有跳步就補一句，有和主線不相干的段落就刪掉

規則：
1. 繁體中文、台灣用語（晶片不是芯片、影片不是視頻、軟體不是軟件、網路不是網絡、品質不是質量）；人名用台灣常見譯名（馬斯克、黃仁勳）
2. 全文不要出現「。」：句子中間用「，」，段落最後一句直接結束
3. 數字一律用阿拉伯數字（2026 年、493 家、30%～40%、6 倍），不要寫成國字
4. 人名、機構名只在筆記清楚寫出時才用，不確定就寫「受訪者」「節目」
5. 版面（Facebook 不能調字體大小和粗體，所以靠段落和留白讓版面好讀），每個區塊之間空一行：

【（標題寫在括號裡）】18–28 字，像故事的標題：用一句直述句點出一個反差，同時說清楚主題（例：AI 跑得飛快 企業卻卡在等人按確認），不要用「為什麼」「如何」「怎麼」這種問句、不要驚嘆號、不要聳動用語

開場段：2–3 句、80 字以內，具體畫面或反差數字

◆ 第一個小標（10 字以內，讀起來像故事的下一章，例：卡住的不是 AI，是人）
1–2 段，每段 2–4 句

◆ 第二個小標
……

◆ 第三個小標
……

結尾段：1–2 句，不加小標

6. 小標 3–4 個；每段最多 4 句、80 字以內（手機上一段不超過 5 行）；不要用 ・ 或任何列點
7. 全文 ${SET.words[0]}–${SET.words[1]} 字；用第三人稱敘事，不要用「我」「你」，「我們」全文最多 1 次；不要用 emoji、hashtag，不要用「竟然」「驚人」「震撼」這類誇張字眼
8. 不要逐字翻譯或大段照抄講者原話，用自己的話重新寫；只用筆記裡有的事實，筆記沒寫的數字、公司、對台灣的影響都不要自己補
9. 不要寫資料來源（程式會自己加）
只輸出貼文本身

筆記：
${notes}`;

async function summarize(v) {
  const url = 'https://www.youtube.com/watch?v=' + v.id;
  const cache = process.env.NOTES_FILE;  // 本機調寫法用：筆記存檔，重跑只重寫貼文、不再看影片
  if (cache && fs.existsSync(cache)) { const c = readJSON(cache, {}); return write(v, c.notes, c.len, c.tokens, url); }
  const len = await length(v.id);
  if (len && len < MIN_LEN) return { skip: '太短（' + len + ' 秒）' };
  const n = len ? Math.min(MAX_CHUNKS, Math.ceil(len / CHUNK)) : MAX_CHUNKS;
  const notes = []; let tokens = 0, seen = 0;
  for (let i = 0; i < n; i++) {
    const from = i * CHUNK, to = len ? Math.min(len, (i + 1) * CHUNK) : (i + 1) * CHUNK;
    if (i) await sleep(20e3);
    try {
      const r = await gemini([{ fileData: { fileUri: url }, videoMetadata: { startOffset: from + 's', endOffset: to + 's' } }, { text: NOTE_PROMPT(v, from, to) }], { video: true });
      tokens += r.tokens;
      if (!/^無實質內容/.test(r.text)) notes.push('【第 ' + Math.floor(from / 60) + '–' + Math.floor(to / 60) + ' 分鐘】\n' + r.text);
      if (!len && r.tokens < TOK_PER_SEC * CHUNK * 0.9) { seen = from + Math.round(r.tokens / TOK_PER_SEC); break; }  // 不知道長度時：這段不滿 20 分鐘，表示看到最後了
      seen = to;
    } catch (e) {
      if (!len && e.badRange && i > 0) break;      // 不知道長度、已經看完
      throw e;
    }
  }
  if (!notes.length) throw new Error('Gemini 沒有整理出內容');
  if (cache) fs.writeFileSync(cache, JSON.stringify({ notes, len: len || seen, tokens }));
  return write(v, notes, len || seen, tokens, url);
}

// 標題：中文標題後面接的整段英文翻譯拿掉（滢洁投資圈的標題是中英並列）
const shortTitle = t => /[\u4e00-\u9fff]/.test(t) ? t.replace(/\s*[A-Za-z][^\u4e00-\u9fff]*$/, m => (m.match(/ /g) || []).length >= 3 ? '' : m).trim() || t : t;  // 至少 3 個空格才算整段英文（re:Invent 2026 這種保留）

// 發出前的最後一道：大陸用語換台灣用語、拿掉模型照抄的版面說明字、標題不要驚嘆號
const TW = [['智能', '智慧'], ['網絡', '網路'], ['視頻', '影片'], ['芯片', '晶片'], ['質量', '品質'], ['軟件', '軟體'], ['硬件', '硬體'], ['信息', '資訊'], ['數據中心', '資料中心'], ['算法', '演算法'], ['用戶', '使用者'], ['在于', '在於'], ['由于', '由於'], ['對于', '對於'], ['關于', '關於'], ['至于', '至於'], ['屬于', '屬於'], ['等于', '等於'], ['位于', '位於'], ['默認', '預設'], ['優化', '最佳化']];
function polish(t) {
  for (const [a, b] of TW) t = t.replace(new RegExp('(?<!' + b[0] + ')' + a, 'g'), b);  // 已經是台灣用語的不再換（演算法不會變成演演算法）
  t = t.replace(/【\s*(?:標題|（標題寫在括號裡）)\s*】\s*/g, '【').replace(/^【([^】\n]*)$/m, '【$1】');
  t = t.replace(/^【[^】\n]*】/m, h => h.replace(/[！!]/g, ' ').replace(/\s+】/, '】'));
  return t.replace(/\n{3,}/g, '\n\n');
}
// 故事版：每段之間空一行（模型常只換行不空行，手機上整區黏成一塊）；◆ 小標緊貼它的第一段
const spaceParas = t => t.split('\n').map(l => l.trim()).filter(Boolean).map((l, i, a) => l + (i === a.length - 1 ? '' : /^◆/.test(l) ? '\n' : '\n\n')).join('');

// 故事版的版面檢查（模型常忘記小標、把段落寫太長、標題寫成問句）：不合格就把問題列給它重寫一次
function storyIssues(t) {
  const out = [], paras = t.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const heads = paras.filter(p => /^◆/.test(p)).length;
  if (heads < 3 || heads > 4) out.push('小標要 3–4 個（現在 ' + heads + ' 個），每個小標單獨一行、以 ◆ 開頭');
  const long = paras.filter(p => !/^[◆【]/.test(p) && p.replace(/\s/g, '').length > 90).length;
  if (long) out.push('有 ' + long + ' 段超過 80 字，請拆成兩段或刪掉次要內容');
  if (/^・/m.test(t)) out.push('不要用 ・ 列點，寫成段落');
  if (/^【[^】\n]*(為什麼|如何|怎麼|？|\?)[^】\n]*】/m.test(t)) out.push('標題不要用問句，改成直述句');
  return out;
}

async function write(v, notes, len, tokens, url) {
  const prompt = POST_PROMPT(v, notes.join('\n\n'));
  let post = await gemini([{ text: prompt }]);
  const issues = storyIssues(post.text);
  if (issues.length) {
    console.log('版面不合格，重寫一次：' + issues.join('；'));
    const again = await gemini([{ text: prompt + '\n\n你上一次寫的草稿如下，內容方向可以保留，但有這些問題要改：\n- ' + issues.join('\n- ') + '\n\n上一次的草稿：\n' + post.text }]).catch(() => null);
    if (again && storyIssues(again.text).length < issues.length) post = { ...again, tokens: post.tokens + again.tokens };
  }
  const body = spaceParas(polish(noPeriod.text(post.text.replace(/^```\w*\n?|```$/g, '').trim())));
  const source = '資料來源：' + v.channel + '〈' + shortTitle(v.title) + '〉\n' + url;
  const image = await drawMap(v, notes);
  return { text: body + '\n\n' + source, image, minutes: Math.round(len / 60), tokens: tokens + post.tokens + (image ? image.tokens : 0), model: post.model };
}

// 「一張圖看懂」邏輯圖（使用者 2026-12-20：改成圖文貼文）：再叫一次 Gemini 抽因果鏈 → 畫成 1080×1350 PNG
// 畫不出來（額度、格式、沒有瀏覽器）就回 null，貼文照樣發純文字（使用者：貼文不擋）
async function thumbnail(v) {
  try {
    for (const q of ['maxresdefault', 'sddefault', 'hqdefault']) {
      const r = await fetch('https://i.ytimg.com/vi/' + v.id + '/' + q + '.jpg');
      const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!buf || buf.length < 5000) continue;  // 沒有這個尺寸時 YouTube 會回 120×90 的灰色小圖
      const dir = DRY ? require('os').tmpdir() : OUT;
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, taipei(v.published || Date.now()) + '-' + v.id + '.jpg');
      fs.writeFileSync(file, buf);
      console.log('配圖：影片封面 ' + q + '（' + Math.round(buf.length / 1024) + ' KB）');
      return { file, tokens: 0 };
    }
    throw new Error('抓不到影片封面');
  } catch (e) { console.log('配圖沒抓到，改發純文字：' + e.message); return null; }
}

async function drawMap(v, notes) {
  // 使用者 2026-12-20：邏輯圖「還是很 AI、一眼看得出來」→ 改配原影片的 YouTube 封面（settings.image = 'thumbnail'）；false＝不配圖；'map'＝邏輯圖
  if (SET.image === false) return null;
  if (SET.image !== 'map') return thumbnail(v);
  try {
    const map = require('./watch_map');
    const r = await gemini([{ text: map.MAP_PROMPT(v, notes.join('\n\n')) }], { json: true });
    const m = map.parse(r.text);
    const dir = DRY ? require('os').tmpdir() : OUT;
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, taipei(v.published || Date.now()) + '-' + v.id + '.png');
    await map.render(m, v.channel + '〈' + shortTitle(v.title) + '〉', file);
    console.log('邏輯圖：' + file + '（' + r.model + '）\n' + m.steps.map((s, i) => (i ? '  ↓ ' + ((m.link || [])[i - 1] || '') + '\n' : '') + (i + 1) + ' ' + s.head + '｜' + s.fact).join('\n'));
    return { file, tokens: r.tokens };
  } catch (e) { console.log('邏輯圖沒畫成，改發純文字：' + e.message); return null; }
}

// ===== 排程發到「早晨日報」=====
// 每天早上 07:00（台北）最多一篇：找下一個還沒排的早上（至少 20 分鐘後），用 FB 的排程發文（published=false + scheduled_publish_time），
// 時間由 FB 控制，不靠 GitHub 排程。使用者 2026-12-20 晚：改成圖文貼文（一張圖看懂＋故事文字），圖沒畫成就發純文字
const SLOT_HOUR = SET.post_hour;
function nextSlot(st, now = Date.now()) {
  const taken = new Set(Object.values(st.seen).map(x => x.slot).filter(Boolean));
  const tp = new Date(now + 8 * 3600e3);  // 台北的日期
  for (let d = 0; d < 30; d++) {
    const day = new Date(Date.UTC(tp.getUTCFullYear(), tp.getUTCMonth(), tp.getUTCDate() + d));
    const iso = day.toISOString().slice(0, 10);
    const t = day.getTime() + (SLOT_HOUR - 8) * 3600e3;  // 台北 07:00 = UTC 前一天 23:00
    if (t > now + 20 * 60e3 && !taken.has(iso)) return { iso, t };
  }
  return null;
}
// 有邏輯圖：/photos 圖文貼文（圖直接上傳，不用公開網址）；圖上傳失敗就退回 /feed 純文字
async function schedule(text, st, image) {
  const page = fb.loadStored(process.env, fb.MORNING_STORE);  // 只用早晨日報自己的權杖：解不開就不排程，絕不退回早上五分鐘的 FB_PAGE_TOKEN
  if (!page) return null;  // 還沒設定早晨日報的權杖：只私訊草稿
  const slot = nextSlot(st);
  if (!slot) throw new Error('30 天內的早上都排滿了');
  const when = { published: 'false', scheduled_publish_time: String(Math.floor(slot.t / 1000)), access_token: page.token };
  if (image) {
    try {
      const r = await upload(fb.GRAPH + '/' + page.id + '/photos', Object.assign({ caption: text }, when), image.file);
      return { slot: slot.iso, post: r.post_id || r.id, image: true };
    } catch (e) { console.log('圖文排程失敗，改排純文字：' + e.message); }
  }
  const r = await fb.call('POST', fb.GRAPH + '/' + page.id + '/feed', Object.assign({ message: text }, when));
  return { slot: slot.iso, post: r.id };
}
async function upload(url, params, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append('source', new Blob([fs.readFileSync(file)], { type: /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png' }), path.basename(file));
  const res = await fetch(url, { method: 'POST', body: form });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.error) throw new Error('Facebook ' + new URL(url).pathname + ' ' + res.status + ' ' + ((j && j.error && j.error.message) || ''));
  return j;
}

// ===== 私訊 =====
async function dm(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_OWNER_CHAT;
  if (!token || !chat) { console.log('（沒設 TELEGRAM_BOT_TOKEN／TELEGRAM_OWNER_CHAT，不私訊）'); return; }
  for (let i = 0; i < text.length; i += 4000) {
    const r = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(i, i + 4000), disable_web_page_preview: true }) }).then(r => r.json());
    if (!r.ok) throw new Error('Telegram：' + r.description);
  }
}

async function dmPhoto(file, caption) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_OWNER_CHAT;
  if (!token || !chat) return;
  const form = new FormData();
  form.append('chat_id', chat); form.append('caption', caption);
  form.append('photo', new Blob([fs.readFileSync(file)], { type: /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png' }), path.basename(file));
  const r = await fetch('https://api.telegram.org/bot' + token + '/sendPhoto', { method: 'POST', body: form }).then(r => r.json());
  if (!r.ok) throw new Error('Telegram：' + r.description);
}

async function handle(v, st) {
  console.log('整理：' + v.channel + '〈' + v.title + '〉' + v.id);
  const prev = st.seen[v.id];  // 重做的這支已經排了、還沒發出 → 換掉舊的那篇
  const old = prev && prev.post && prev.slot && Date.parse(prev.slot + 'T' + String(SLOT_HOUR).padStart(2, '0') + ':00:00+08:00') > Date.now() + 30 * 60e3 ? { post: prev.post, slot: prev.slot } : null;
  try {
    const r = await summarize(v);
    if (r.skip) { console.log('跳過：' + r.skip); st.seen[v.id] = { at: new Date().toISOString(), skip: r.skip }; return; }
    const date = taipei(v.published || Date.now());
    console.log('\n' + r.text + '\n\n（影片約 ' + r.minutes + ' 分鐘，Gemini 讀了 ' + r.tokens + ' token，' + r.model + '）');
    if (DRY) return;
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, date + '-' + v.id + '.md');
    fs.writeFileSync(file, '<!-- ' + JSON.stringify({ channel: v.channel, title: v.title, id: v.id, published: v.published, minutes: r.minutes, model: r.model }) + ' -->\n' + r.text + '\n');
    st.seen[v.id] = { at: new Date().toISOString(), file: path.relative(ROOT, file).replace(/\\/g, '/'), channel: v.channel, title: v.title, head: (r.text.split('\n').find(l => l.trim()) || '').slice(0, 60) };  // 標題給後台看
    delete st.tries[v.id];
    let sch = null, err = '';
    if (old && !DRY) {  // 重做一支還沒發出的：新稿寫好了才刪舊排程，排回原本那天（新稿失敗就保留舊的）
      try { const page = fb.loadStored(process.env, fb.MORNING_STORE); if (page) { await fb.call('POST', fb.GRAPH + '/' + old.post, { method: 'delete', access_token: page.token }); console.log('刪掉舊排程 ' + old.slot); } }
      catch (e) { console.log('舊排程刪不掉（' + e.message + '），新稿排到下一個空的早上'); st.seen['_old_' + v.id] = { slot: old.slot, post: old.post }; }
    }
    try { sch = await schedule(r.text, st, r.image); } catch (e) { err = e.message; }  // 排程失敗也照樣私訊草稿（使用者：貼文不擋）
    if (sch) Object.assign(st.seen[v.id], sch);
    if (r.image) st.seen[v.id].pic = path.relative(ROOT, r.image.file).replace(/\\/g, '/');
    const head = sch ? '🗞 早晨日報已排程：' + sch.slot.slice(5).replace('-', '/') + ' 早上 07:00（台北）發出\n不滿意可以到粉專的「規劃工具」改或刪'
      : err ? '⚠️ 早晨日報排程失敗（' + err.slice(0, 200) + '），草稿在下面，可以自己貼' : '📝 早晨日報草稿（還沒設定粉專權杖，不會自動發）';
    if (r.image) await dmPhoto(r.image.file, (SET.image === 'map' ? '一張圖看懂' : '配圖：影片封面') + '（' + (sch && sch.image ? '和下面的文字一起排程' : '這次沒排上圖，只排了文字') + '）').catch(e => console.log('邏輯圖私訊失敗：' + e.message));
    await dm(head + '\n' + v.channel + '，影片約 ' + r.minutes + ' 分鐘\n\n' + r.text);
  } catch (e) {
    console.log('失敗：' + e.message);
    if (DRY) return;
    st.tries[v.id] = (st.tries[v.id] || 0) + 1;
    if (st.tries[v.id] >= MAX_TRIES) {
      st.seen[v.id] = { at: new Date().toISOString(), failed: e.message.slice(0, 200) };
      delete st.tries[v.id];
      await dm('⚠️ 新片整理失敗 ' + MAX_TRIES + ' 次，先跳過\n' + v.channel + '〈' + v.title + '〉\nhttps://www.youtube.com/watch?v=' + v.id + '\n原因：' + e.message.slice(0, 300)).catch(() => {});
    }
    process.exitCode = 1;
  }
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const channels = readJSON(CH_FILE, { channels: [] }).channels;
  const st = Object.assign({ seen: {}, tries: {} }, readJSON(STATE, {}));
  const save = () => { if (!DRY) { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n'); } };

  if (cmd === 'seed') {
    for (const ch of channels) for (const v of await feed(ch)) if (!st.seen[v.id]) st.seen[v.id] = { at: new Date().toISOString(), seed: true };
    save(); console.log('已記下 ' + Object.keys(st.seen).length + ' 支影片'); return;
  }
  if (cmd === 'video') {
    if (!arg) throw new Error('用法：node tool/watch.js video 影片ID');
    let v = null;
    for (const ch of channels) v = v || (await feed(ch)).find(x => x.id === arg);
    await handle(v || { id: arg, title: arg, channel: 'YouTube', published: new Date().toISOString() }, st);
    save(); return;
  }
  const now = Date.now(), fresh = [];
  for (const ch of channels) {
    try {
      for (const v of await feed(ch)) {
        if (st.seen[v.id] || now - new Date(v.published).getTime() > MAX_AGE_DAYS * 864e5) continue;
        if (isShort(v)) { st.seen[v.id] = { at: new Date().toISOString(), skip: 'Shorts' }; continue; }
        fresh.push(v);
      }
    } catch (e) { console.log(e.message); }
  }
  fresh.sort((a, b) => a.published.localeCompare(b.published));  // 先整理比較早發的
  console.log('新片 ' + fresh.length + ' 支' + (fresh.length > 1 ? '，這次整理 1 支，其他下次' : ''));
  if (fresh.length) await handle(fresh[0], st);
  else await backlog(channels, st);
  save();
}

// 補舊片（使用者 2026-12-20：「如果沒事，可以分析滢洁投資圈之前的」）：channels.json 的 backlog 照順序，一次一支。
// 只在這次沒有新片、下一個空的發文日是明天（或今天）、台北 backlog_after_hour 點以後才補，新片永遠優先、也不和白天的 Gemini 用量搶
async function backlog(channels, st, now = Date.now()) {
  const list = (readJSON(CH_FILE, {}).backlog || []).filter(b => !(st.seen[b.id] && (st.seen[b.id].file || st.seen[b.id].failed)));
  if (!list.length) return;
  const tpHour = new Date(now + 8 * 3600e3).getUTCHours(), tomorrow = taipei(now + 864e5);
  const slot = nextSlot(st, now);
  if (tpHour < (SET.backlog_after_hour || 18) || !slot || slot.iso > tomorrow) { console.log('舊片還有 ' + list.length + ' 支，等沒事時再補'); return; }
  const b = list[0], ch = channels.find(c => c.key === b.channel);
  const v = ch && (await feed(ch).catch(() => [])).find(x => x.id === b.id);
  console.log('補舊片（還有 ' + list.length + ' 支）');
  await handle(v || { id: b.id, title: b.id, channel: ch ? ch.name : 'YouTube', published: new Date(now).toISOString() }, st);
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { SET, nextSlot, gemini, polish, shortTitle };
