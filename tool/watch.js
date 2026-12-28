#!/usr/bin/env node
// 追蹤頻道的新片整理（使用者 2026-12-20：硅谷101、滢洁投資圈一發片就整理）
// 流程：data/watch/channels.json 的頻道 → YouTube RSS 找新片（跳過 Shorts、太短的）→ Gemini 直接看影片（每 20 分鐘一段做筆記）
//   → 筆記存 notes/watch/raw/日期-影片ID.md，state/watch.json 記成「等查證撰稿」
//   → Claude 雲端排程（routine/supply-prompt.txt）每天早上挑一支：上網查證、寫成短文，用 tool/supply_draft.js 檢查後排到下一個空的早上 07:00（台北）
//   → 這支程式的 tell 把全文私訊到 Telegram（TELEGRAM_OWNER_CHAT）；網頁是 tool/supply_pages.js 部署時做的
// 2026-12-28 起文章不再由 Gemini 照筆記寫（使用者：「我不僅只是整理重點，而是去真的深入研究」）：影片只用來找出該研究的問題，免費的 Gemini 金鑰不能上網搜尋，所以查證和撰稿交給 Claude
// 2026-12-23 起不再發到粉專「早晨日報」（使用者：「不需要有排程的粉絲團了，排程放在早上五分鐘的網站裡面就好」）
// 上線時間、字數這些設定在 data/watch/channels.json 的 settings（後台〈供應鏈分析 › 設定〉讀同一份）
// 用法：
//   node tool/watch.js            找新片，一次最多整理 1 支（省 Gemini 額度，排程每 3 小時一次）
//   node tool/watch.js seed       第一次用：把每個頻道現有的影片都記成看過，之後只整理新的
//   node tool/watch.js video ID   指定一支影片重做（不管看過沒有）
//   node tool/watch.js due        該上線的文章網站上有沒有：有缺就印 deploy=1（watch.yml 接著部署網站）
//   node tool/watch.js tell       剛排好的文章私訊給使用者；筆記放超過 2 天還沒寫成文章也提醒一次
//   DRY=1                          不私訊、不寫檔，只印出筆記
// 需要：GEMINI_API_KEY；私訊另需 TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT（沒設就只存檔）
'use strict';
const fs = require('fs');
const path = require('path');
const supply = require('./supply_pages');
const { ownerHm } = require('../site/admin/rules.js');

const ROOT = path.join(__dirname, '..');
const CH_FILE = path.join(ROOT, 'data/watch/channels.json');
const STATE = path.join(ROOT, 'state/watch.json');
const OUT = path.join(ROOT, 'notes/watch');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 免費版常 503 忙線：一個一個換
const CHUNK = 20 * 60;          // 每段 20 分鐘（低解析度約 11 萬 token）
const MAX_CHUNKS = 6;           // 最多看 2 小時
const TOK_PER_SEC = 92;         // 低解析度每秒影片約 92 token（實測 10 分鐘 5.5 萬）
const SITE = 'https://fiveminute.today';
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const SET = Object.assign({ post_hour: 7, words: [1000, 1500], max_age_days: 7, min_minutes: 3 }, (readJSON(CH_FILE, {}) || {}).settings);
const MIN_LEN = SET.min_minutes * 60;  // 太短當作短片，不整理
const MAX_AGE_DAYS = SET.max_age_days;  // 太舊的不補
const MAX_TRIES = 3;            // 同一支失敗 3 次就放棄並私訊
const DRY = !!process.env.DRY;
const sleep = ms => new Promise(ok => setTimeout(ok, ms));

const unesc = s => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const taipei = t => new Date(new Date(t).getTime() + 8 * 3600e3).toISOString().slice(0, 10);

// ===== 找新片 =====
// RSS 讀不到就改問 YouTube 官方 API（2026-12-28 RSS 整個下午都回 503）：用發影片那組授權，只讀公開的上傳清單，每次 1 單位、免費
let ytTok;
async function apiFeed(ch) {
  const yt = require('./youtube.js'), auth = yt.loadAuth(process.env);
  if (!auth) throw new Error('沒有 YOUTUBE_* 可以用');
  ytTok = ytTok || await yt.accessToken(auth);
  return (await yt.uploads(ytTok, 'UU' + ch.channel_id.slice(2), 15)).map(v => Object.assign(v, { link: 'https://www.youtube.com/watch?v=' + v.id, channel: ch.name, key: ch.key }));
}
async function feed(ch) {
  try { return await rss(ch); } catch (e) {
    try { const l = await apiFeed(ch); console.log(e.message + '，改用官方 API 讀到 ' + l.length + ' 支'); return l; }
    catch (e2) { throw new Error(e.message + '，官方 API 也讀不到：' + e2.message); }
  }
}
async function rss(ch) {
  let r;
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise(k => setTimeout(k, 3000));
    r = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channel_id);
    if (r.ok || r.status < 500) break;
  }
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
- 如果有受訪者，寫出是誰、什麼身分、親身遇到什麼事（時間、地點、做了什麼、結果怎樣）
- 具體的場景寫下來（看到什麼、發生在哪裡）
- 最後另起一行「還沒回答的問題：」，列出這一段讓人想追問、但影片沒有講清楚或沒有給出處的 1–3 件事
- 只整理影片裡講到的內容，不要加入你自己的評論或影片沒說的資訊
- 這一段如果沒有實質內容（片頭、廣告、片尾），就寫「無實質內容」`;

async function summarize(v) {
  const url = 'https://www.youtube.com/watch?v=' + v.id;
  const len = await length(v.id);
  if (len && len < MIN_LEN) return { skip: '太短（' + len + ' 秒）' };
  const n = len ? Math.min(MAX_CHUNKS, Math.ceil(len / CHUNK)) : MAX_CHUNKS;
  const notes = []; let tokens = 0, seen = 0, model = '';
  for (let i = 0; i < n; i++) {
    const from = i * CHUNK, to = len ? Math.min(len, (i + 1) * CHUNK) : (i + 1) * CHUNK;
    if (i) await sleep(20e3);
    try {
      const r = await gemini([{ fileData: { fileUri: url }, videoMetadata: { startOffset: from + 's', endOffset: to + 's' } }, { text: NOTE_PROMPT(v, from, to) }], { video: true });
      tokens += r.tokens; model = r.model;
      if (!/^無實質內容/.test(r.text)) notes.push('【第 ' + Math.floor(from / 60) + '–' + Math.floor(to / 60) + ' 分鐘】\n' + r.text);
      if (!len && r.tokens < TOK_PER_SEC * CHUNK * 0.9) { seen = from + Math.round(r.tokens / TOK_PER_SEC); break; }  // 不知道長度時：這段不滿 20 分鐘，表示看到最後了
      seen = to;
    } catch (e) {
      if (!len && e.badRange && i > 0) break;      // 不知道長度、已經看完
      throw e;
    }
  }
  if (!notes.length) throw new Error('Gemini 沒有整理出內容');
  const image = await drawMap(v, notes);
  return { notes, image, minutes: Math.round((len || seen) / 60), tokens: tokens + (image ? image.tokens : 0), model };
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
  } catch (e) { console.log('配圖沒抓到，文章頁改用 YouTube 的縮圖：' + e.message); return null; }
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
  } catch (e) { console.log('邏輯圖沒畫成：' + e.message); return null; }
}

// ===== 排到網站〈供應鏈分析〉=====
// 每天早上 07:00（台北）最多一篇：找下一個還沒排的早上（至少 20 分鐘後）。時間到了之後，下一次部署網站就會出現：
// watch.yml 台北 07:05 和每 3 小時跑一次 due，網站上還沒有就觸發部署；每天 08:15 左右日報部署也會一起帶上（保底）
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
// 該上線的文章，網站上有沒有（比 /supply/index.json 的上線日和內容指紋；重寫過的也算缺）
async function due(now = Date.now()) {
  const want = supply.articles(ROOT, now);
  const r = await fetch(SITE + '/supply/index.json?t=' + now).catch(() => null);
  const live = r && r.ok ? ((await r.json().catch(() => ({}))).items || []) : [];
  return want.filter(a => !live.some(x => x.slot === a.slot && x.v === a.v));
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

async function handle(v, st) {
  console.log('整理：' + v.channel + '〈' + v.title + '〉' + v.id);
  const prev = st.seen[v.id];  // 重做的這支排過了 → 留在原本那天，網址不變
  try {
    const r = await summarize(v);
    if (r.skip) { console.log('跳過：' + r.skip); if (!(prev && prev.file)) st.seen[v.id] = { at: new Date().toISOString(), skip: r.skip }; return; }
    const date = taipei(v.published || Date.now());
    const text = r.notes.join('\n\n');
    console.log('\n' + text + '\n\n（影片約 ' + r.minutes + ' 分鐘，Gemini 讀了 ' + r.tokens + ' token，' + r.model + '）');
    if (DRY) return;
    const file = path.join(OUT, 'raw', date + '-' + v.id + '.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '<!-- ' + JSON.stringify({ channel: v.channel, title: v.title, id: v.id, published: v.published, minutes: r.minutes, model: r.model }) + ' -->\n' + text + '\n');
    // 重做的：原本那篇和上線日先留著，新稿寫好才換掉
    st.seen[v.id] = Object.assign({}, prev && prev.file ? prev : {}, { at: new Date().toISOString(), channel: v.channel, title: v.title, notes: path.relative(ROOT, file).replace(/\\/g, '/'), todo: true });
    if (r.image) st.seen[v.id].pic = path.relative(ROOT, r.image.file).replace(/\\/g, '/');
    delete st.tries[v.id];
  } catch (e) {
    console.log('失敗：' + e.message);
    if (DRY) return;
    st.tries[v.id] = (st.tries[v.id] || 0) + 1;
    if (st.tries[v.id] >= MAX_TRIES) {
      if (!(prev && prev.file)) st.seen[v.id] = { at: new Date().toISOString(), failed: e.message.slice(0, 200) };
      delete st.tries[v.id];
      await dm('⚠️ 新片整理失敗 ' + MAX_TRIES + ' 次，先跳過\n' + v.channel + '〈' + v.title + '〉\nhttps://www.youtube.com/watch?v=' + v.id + '\n原因：' + e.message.slice(0, 300)).catch(() => {});
    }
    process.exitCode = 1;
  }
}

// 剛排好的文章私訊全文；筆記放太久沒人寫（雲端排程停了或一直失敗）提醒一次
async function tell(st, now = Date.now(), send = dm) {
  if (send === dm && (DRY || !process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_OWNER_CHAT)) return;  // 本機沒有金鑰：留給 watch.yml 送，不要記成送過了
  for (const [id, x] of Object.entries(st.seen)) {
    if (x.told === false && x.file && x.slot) {
      const md = fs.readFileSync(path.join(ROOT, x.file), 'utf8').replace(/\r\n/g, '\n'), t = supply.slotTime(x.slot, SLOT_HOUR);
      let off = []; try { off = JSON.parse(fs.readFileSync(path.join(ROOT, 'notes/watch/pics', id, 'draw.json'), 'utf8')).filter(p => p.skip); } catch (e) { /* 沒有配圖 */ }
      await send('🗞 供應鏈分析' + (t <= now ? '已改寫，幾分鐘後網站更新' : '已排好：' + x.slot.slice(5).replace('-', '/') + ' ' + ownerHm(t) + ' 在網站上線') + (off.length ? '\n（有 ' + off.length + ' 張圖沒通過檢查，先拿掉了）' : '') + '\n' + SITE + '/supply/' + x.slot + '/\n\n' + supply.noPics(md.replace(/^<!--.*-->\n/, '')))
        .then(() => { x.told = true; }).catch(e => console.log('私訊失敗，下次再試：' + e.message));  // 私訊不通不影響上線
    }
    if (x.todo && !x.warned && now - Date.parse(x.at) > (x.old ? 6 : 2) * 864e5) {  // 舊片的筆記是庫存，本來就會放幾天
      await send('⚠️ 供應鏈分析有一篇筆記放了 ' + (x.old ? 6 : 2) + ' 天還沒寫成文章，雲端排程「供應鏈研究」可能停了\n' + (x.channel || '') + '〈' + shortTitle(x.title || id) + '〉')
        .then(() => { x.warned = true; }).catch(e => console.log('私訊失敗，下次再試：' + e.message));
    }
  }
}

// state/watch.json 有兩邊會改（這支程式、雲端排程的 supply_draft.js）：git 照行合併會衝突，改成一支影片一個欄位合併
// 2026-12-28 第一次試跑就撞到，筆記沒存進去。.gitattributes 指定用這個，watch.yml 和 supply-prompt.txt 先跑 git config 打開
function mergeState(base, a, b) {
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y), isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const o = base[k], x = a[k], y = b[k], v = same(x, y) || same(y, o) ? x : same(x, o) ? y : isObj(x) && isObj(y) ? mergeState(isObj(o) ? o : {}, x, y) : y;  // 兩邊都改同一格：用後來的
    if (v !== undefined) out[k] = v;
  }
  return out;
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'merge') {  // git 呼叫：merge 共同祖先 對方（結果寫回這裡） 我方
    const [o, a, b] = process.argv.slice(3), J = f => JSON.parse(fs.readFileSync(f, 'utf8') || '{}');
    fs.writeFileSync(a, JSON.stringify(mergeState(J(o), J(a), J(b)), null, 1) + '\n'); return;
  }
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
    for (const ch of channels) v = v || (await feed(ch).catch(e => { console.log(e.message + '，用上次記的資料'); return []; })).find(x => x.id === arg);
    const old = st.seen[arg] && st.seen[arg].file && fs.existsSync(path.join(ROOT, st.seen[arg].file)) ? supply.parse(fs.readFileSync(path.join(ROOT, st.seen[arg].file), 'utf8').replace(/\r\n/g, '\n')).meta : null;  // RSS 只有最近 15 支，更早的用上次記的標題
    await handle(v || (old && old.id ? old : { id: arg, title: arg, channel: 'YouTube', published: new Date().toISOString() }), st);
    save(); return;
  }
  if (cmd === 'tell') { await tell(st); save(); return; }
  if (cmd === 'due') {
    const miss = await due();
    miss.forEach(a => console.error('網站上還沒有：' + a.slot + ' ' + a.title));
    console.log('deploy=' + (miss.length ? 1 : 0)); return;
  }
  const now = Date.now(), fresh = [];
  for (const ch of channels) {
    try {
      for (const v of await feed(ch)) {
        if (st.seen[v.id] || now - new Date(v.published).getTime() > MAX_AGE_DAYS * 864e5) continue;
        if (isShort(v)) { st.seen[v.id] = { at: new Date().toISOString(), skip: 'Shorts' }; continue; }
        fresh.push(v);
      }
    } catch (e) { console.log(e.message); process.exitCode = 1; }  // 兩個來源都讀不到：讓這次變紅，不然新片進不來也沒人知道
  }
  fresh.sort((a, b) => a.published.localeCompare(b.published));  // 先整理比較早發的
  console.log('新片 ' + fresh.length + ' 支' + (fresh.length > 1 ? '，這次整理 1 支，其他下次' : ''));
  if (fresh.length) await handle(fresh[0], st);
  else await backlog(channels, st);
  await tell(st);
  save();
}

// 補舊片（使用者 2026-12-20：「如果沒事，可以分析滢洁投資圈之前的」）：channels.json 的 backlog 照順序，一次一支。
// 使用者 2026-12-28：「現在是一天一篇，這樣會不會哪一天沒東西」→ 兩個頻道一星期只有 2 支左右的新片，所以先做好 STOCK 份筆記放著，撰稿那邊每天都有得寫
// 只在這次沒有新片、台北 backlog_after_hour 點到隔天清晨 5 點才補，新片永遠優先、也不和白天的 Gemini 用量搶
const STOCK = 2, LOW = 7;
const backlogLeft = st => (readJSON(CH_FILE, {}).backlog || []).concat(st.backlog || []).filter(b => { const s = st.seen[b.id]; return !(s && (s.file || s.todo || s.failed || s.skip)); });
async function backlog(channels, st, now = Date.now(), o = {}) {
  const run = o.handle || handle, ready = Object.values(st.seen).filter(x => x.todo).length, tpHour = new Date(now + 8 * 3600e3).getUTCHours();
  if (tpHour >= 5 && tpHour < (SET.backlog_after_hour || 18)) { console.log('舊片還有 ' + backlogLeft(st).length + ' 支，晚上再補'); return; }
  if (backlogLeft(st).length < LOW) await (o.refill || refill)(channels, st).catch(e => console.log('找不到更多舊片：' + e.message));
  const list = backlogLeft(st);
  if (ready >= STOCK) { console.log('已經有 ' + ready + ' 份筆記等著寫，舊片還有 ' + list.length + ' 支'); return; }
  if (!list.length) return;
  const b = list[0], ch = channels.find(c => c.key === b.channel);
  const v = ch && (await feed(ch).catch(() => [])).find(x => x.id === b.id);
  console.log('補舊片（還有 ' + list.length + ' 支）');
  await run(v || { id: b.id, title: b.title || b.id, channel: ch ? ch.name : 'YouTube', published: b.published || new Date(now).toISOString() }, st);
  if ((st.seen[b.id] || {}).todo) st.seen[b.id].old = true;  // 撰稿時新片排前面
}
// 舊片快用完：從每個頻道最近 200 支上傳裡，請 Gemini 照標題挑跟產業、科技、財經有關的，接在後面
async function refill(channels, st) {
  const yt = require('./youtube.js'), auth = yt.loadAuth(process.env); if (!auth) throw new Error('沒有 YOUTUBE_* 可以用');
  ytTok = ytTok || await yt.accessToken(auth);
  const have = new Set((readJSON(CH_FILE, {}).backlog || []).concat(st.backlog || []).map(b => b.id).concat(Object.keys(st.seen))), all = [];
  for (const ch of channels) for (const v of await yt.uploads(ytTok, 'UU' + ch.channel_id.slice(2), 200)) if (!have.has(v.id) && !isShort({ title: v.title, link: '' })) all.push({ channel: ch.key, id: v.id, title: v.title, published: v.published });
  if (!all.length) throw new Error('兩個頻道都沒有還沒寫過的影片');
  const r = await gemini([{ text: '下面是 YouTube 影片清單，每行是「編號｜日期｜標題」。挑出最多 20 支適合延伸成供應鏈、科技、產業或財經研究短文的，內容現在還不過時的優先。不要信託、稅務、保險、活動預告、拜年。只回 JSON 陣列，裡面是編號，最適合的放前面\n' + all.map((v, i) => i + '｜' + String(v.published).slice(0, 10) + '｜' + v.title).join('\n') }], { json: true });
  const pick = [...new Set([].concat(JSON.parse(r.text)))].map(i => all[i]).filter(Boolean).slice(0, 20);
  st.backlog = (st.backlog || []).filter(b => !st.seen[b.id]).concat(pick);
  console.log('舊片快用完，多找了 ' + pick.length + ' 支');
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { feed, dm, backlog, backlogLeft, refill, SET, SLOT_HOUR, nextSlot, gemini, polish, shortTitle, handle, due, tell, mergeState };
