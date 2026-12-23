// 〈統整〉的〈英文〉：替今天這段整理「聽之前先知道」和 5 句用得到的說法（2026-12-24）
// 使用者：「其他東西都不能再更好了嗎」→ 原本只給一個 YouTube 連結，聽完什麼都沒留下；現在句子會進〈三分鐘〉隔幾天考
//   node tool/english_notes.js        替 state/english.json 的第一支整理（整理過就跳過），english.yml 挑完之後跑
// 為什麼要重聽：AI 聽長片會把句子記錯或編出來。每一句都再切出前後幾十秒請它重新逐字寫一次，兩次對得上才留，對不上就丟掉
// 整理不出來不影響推薦：頁面就跟以前一樣只有影片
const fs = require('fs');
const path = require('path');
const STATE = path.join(__dirname, '..', 'state/english.json');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 和 tool/english.js 同一組
const KEEP = 5, MAX_SEG = 40 * 60, ARCHIVE = 150;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function gemini(parts, json) {
  const key = process.env.GEMINI_API_KEY, errs = [];
  if (!key) throw new Error('沒有 GEMINI_API_KEY');
  for (const model of MODELS) {
    for (let i = 0; i < 2; i++) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: Object.assign({ thinkingConfig: { thinkingLevel: 'low' }, mediaResolution: 'MEDIA_RESOLUTION_LOW' }, json ? { responseMimeType: 'application/json' } : {}) }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) { const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim(); if (t) return t; errs.push(model + ' 沒有回答'); break; }
      errs.push(model + ' ' + r.status + ' ' + String((j.error || {}).message || '').slice(0, 100));
      if (r.status === 429) { await sleep(65e3); continue; }
      if (r.status >= 500) { await sleep(15e3); continue; }
      break;
    }
  }
  throw new Error(errs.join('；'));
}
const clip = (id, from, to) => ({ fileData: { fileUri: 'https://www.youtube.com/watch?v=' + id }, videoMetadata: { startOffset: Math.max(0, from) + 's', endOffset: to + 's' } });

const PROMPT = p => `這是英文節目 ${p.channel}〈${p.title}〉的其中一段。聽眾是台灣人，住墨爾本，做過 IT 工程師，英文中上，正在找 IT 支援的工作，明年讀資訊碩士。請幫他聽得懂、也留下用得到的英文

輸出 JSON：
{"who":"這段在講話的人是誰、什麼身分，20–40 字","before":["三件聽之前先知道會更好懂的背景，每條 20–45 字"],"hear":["這段真的講到的三個重點，照出現順序，每條 20–45 字，要有具體的人、數字或轉折"],"phrases":[{"en":"","quote":"","at":"mm:ss","zh":"","ex":"","exzh":""}]}

phrases 給 9 個，挑選原則：
- en：2–6 個字的片語或說法，工作、面試、日常對話都用得到；不要專有名詞、不要太簡單（例如 a lot of）、不要罕見俚語、不要粗話
- quote：講者說出這個片語的原句，逐字照抄，5–14 個字，太長就截取包含片語的那一小段；一定要真的有講，不確定就不要放
- at：那一句出現的時間，從這段影片的開頭算起
- zh：這個片語的意思，4–14 字
- ex：一句他在面試或 IT 支援工作會說的完整英文，用到同一個片語，8–16 個字，自然的口語
- exzh：ex 的中文
中文一律繁體（台灣用語）、白話、不要句號。只寫影片裡有的，不要編`;

// ===== 對句子 =====
const words = s => String(s || '').toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
// 原句有多少比例照順序出現在逐字稿裡（找最像的一段，不是整篇）
function ratio(quote, text) {
  const q = words(quote), t = words(text); let best = 0;
  if (!q.length) return 0;
  for (let i = 0; i < Math.max(1, t.length - q.length + 1); i++) {
    const w = t.slice(i, i + q.length + 2), d = Array(w.length + 1).fill(0);
    for (const x of q) { let up = 0; for (let k = 1; k <= w.length; k++) { const o = d[k]; d[k] = x === w[k - 1] ? up + 1 : Math.max(d[k], d[k - 1]); up = o; } }
    best = Math.max(best, d[w.length] / q.length);
  }
  return best;
}
const secs = s => { const m = String(s || '').split(':').map(Number); return m.length < 2 || m.some(isNaN) ? null : m.reduce((a, b) => a * 60 + b, 0); };
const zh = (s, n) => String(s || '').replace(/\s+/g, ' ').replace(/。(?=.)/g, '，').replace(/[。，]$/, '').trim().slice(0, n);
const en = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const fnv = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36).padStart(7, '0'); };
// 先擋掉格式不對的：片語要在原句裡、例句要用到、長度合理
function usable(x) {
  const q = words(x.quote), e = words(x.en);
  return e.length >= 2 && e.length <= 7 && q.length >= 4 && q.length <= 15 && secs(x.at) != null && /[\u4e00-\u9fff]/.test(x.zh || '') && words(x.ex).length >= 5 && /[\u4e00-\u9fff]/.test(x.exzh || '') && ratio(x.en, x.quote) >= 0.75;
}

async function verify(p, x, end) {
  const s = secs(x.at), tries = [p.start + s].concat(s >= p.start && p.start ? [s] : []).filter(t => t < end + 30);  // 有時候會回整支影片的時間
  for (const t of tries) {
    const text = await gemini([clip(p.id, t - 15, t + 25), { text: 'Transcribe every word spoken in this clip, verbatim, in English. Output only the transcript.' }]).catch(() => '');
    await sleep(7000);
    if (ratio(x.quote, text) >= 0.85 && ratio(x.en, text) >= 0.99) return t;
  }
  return null;
}

async function notes(p) {
  const end = p.start + Math.min(MAX_SEG, (p.seg || 30) * 60), j = JSON.parse(await gemini([clip(p.id, p.start, end), { text: PROMPT(p) }], true));
  const list = (Array.isArray(j) ? j[0] : j) || {}, cand = (list.phrases || []).filter(usable), ph = [], seen = {};
  await sleep(7000);
  for (const x of cand) {
    if (ph.length >= KEEP) break;
    const k = words(x.en).join(' '); if (seen[k]) continue; seen[k] = 1;
    const t = await verify(p, x, end);
    if (t != null) ph.push({ k: 'e' + fnv(k), en: en(x.en, 50), q: en(x.quote, 110), t, zh: zh(x.zh, 24), ex: en(x.ex, 130), exzh: zh(x.exzh, 60) });
  }
  console.log('片語 ' + (list.phrases || []).length + ' 個，格式對 ' + cand.length + ' 個，重聽對得上 ' + ph.length + ' 個');
  const pts = a => (Array.isArray(a) ? a : []).map(s => zh(s, 80)).filter(Boolean).slice(0, 3);
  return { who: zh(list.who, 70), before: pts(list.before), hear: pts(list.hear), ph };
}

async function main() {
  const st = JSON.parse(fs.readFileSync(STATE, 'utf8')), p = (st.picks || [])[0];
  if (!p) return console.log('今天沒有推薦，不用整理');
  if (p.notes) return console.log('整理過了');
  p.notes = await notes(p);
  if (!p.notes.hear.length && !p.notes.ph.length) throw new Error('沒有整理出東西');
  const have = new Set((st.phrases || []).map(x => x.k));
  st.phrases = p.notes.ph.filter(x => !have.has(x.k)).map(x => Object.assign({ id: p.id, ch: p.channel, d: st.date }, x)).concat(st.phrases || []).slice(0, ARCHIVE);  // 〈三分鐘〉考的句子
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
}
module.exports = { ratio, usable, secs, words, zh };
if (require.main === module) main().catch(e => { console.log('::warning::英文重點沒有整理出來：' + e.message.slice(0, 300)); });
