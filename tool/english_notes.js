// 〈統整〉的〈英文〉：替短聽力整理「聽之前先知道」、三題聽力和 4 個用得到的說法（2026-12-24）
// 使用者：「我是想要學習聽力」→ 先聽、答題、再一句一句聽；說法聽原句三選一，隔幾天在〈英文〉再考
//   node tool/english_notes.js        今天和下一支還沒整理的就整理，存回 data/english/listen.json；english.yml 挑完之後跑
//   node tool/english_notes.js ID     只整理片單裡的那一支
// 片單前 20 支是先整理好的（對過英文字幕），不會再跑
// 為什麼要重聽：AI 會把句子記錯或編出來。每個說法都只切出頁面會播的那 8 秒，請它重新逐字寫一次，對得上才留；題目不給答案請它重新作答，答案一樣才留
// 只存片語和秒數，不存原句：要聽原句就回到影片那一秒
// 整理不出來不影響推薦：頁面就跟以前一樣只有影片
const fs = require('fs');
const path = require('path');
const STATE = path.join(__dirname, '..', 'state/english.json'), LISTEN = path.join(__dirname, '..', 'data/english/listen.json');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 和 tool/english.js 同一組
const CHECK = [MODELS[3], MODELS[2], MODELS[1], MODELS[0]];  // 對答案和重聽先用輕量的：免費額度一個模型一份，主力留給供應鏈分析（tool/watch.js）
const KEEP = 4, ARCHIVE = 200;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function gemini(parts, json, models) {
  const key = process.env.GEMINI_API_KEY, errs = [];
  if (!key) throw new Error('沒有 GEMINI_API_KEY');
  for (let round = 0; round < 2; round++) {  // 忙線就直接換下一個模型，全部都忙才等一分鐘再一輪
    if (round) await sleep(65e3);
    for (const model of models || MODELS) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: Object.assign({ thinkingConfig: { thinkingLevel: 'low' }, mediaResolution: 'MEDIA_RESOLUTION_LOW' }, json ? { responseMimeType: 'application/json' } : {}) }), signal: AbortSignal.timeout(150e3),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) { const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim(); if (t) return t; errs.push(model + ' 沒有回答'); continue; }
      errs.push(model + ' ' + r.status + ' ' + String((j.error || {}).message || '').slice(0, 100)); console.log('　' + errs[errs.length - 1]);
    }
  }
  throw new Error(errs.slice(-4).join('；'));
}
const clip = (id, from, to) => ({ fileData: { fileUri: 'https://www.youtube.com/watch?v=' + id }, videoMetadata: { startOffset: Math.max(0, from) + 's', endOffset: to + 's' } });

const PROMPT = p => `這是英文影片 ${p.channel}〈${p.title}〉。聽眾是台灣人，住墨爾本，做過 IT 工程師，英文中上，正在找 IT 支援的工作，明年讀資訊碩士。請幫他聽得懂、也留下用得到的英文

輸出 JSON：
{"why":"一句話說他為什麼會想聽，25–45 字，要具體講會聽到什麼，不要誇飾，不要寫能學到什麼","who":"在講話的人是誰、什麼身分，15–35 字","before":["三件聽之前先知道會更好懂的背景，每條 20–45 字"],"hear":["這段真的講到的三個重點，照出現順序，每條 20–45 字，要有具體的人、數字或轉折"],"quiz":[{"q":"","o":["","",""],"a":0,"at":"mm:ss","x":""}],"phrases":[{"en":"","quote":"","at":"mm:ss","zh":"","ex":"","exzh":""}]}

quiz 給 4 題聽力理解題，照出現順序：
- q 和 o：簡單的英文，題目 6–14 個字，三個選項各 2–10 個字、長短差不多，只有一個對；要聽懂內容才答得出來，不能靠常識猜到，也不要直接照抄講者的句子
- a：正確選項的編號，從 0 開始，四題要分散；at：答案出現的時間；x：一句中文說明，10–25 字

phrases 給 8 個，挑選原則：
- en：2–6 個字的片語或說法，工作、面試、日常對話都用得到；不要專有名詞、不要太簡單（例如 a lot of）、不要罕見俚語、不要粗話
- quote：講者說出這個片語的原句，逐字照抄，5–14 個字，太長就截取包含片語的那一小段；一定要真的有講，不確定就不要放
- at：那一句出現的時間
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

// 不給答案重新作答，答案一樣的才留
async function answer(p, qs) {
  const j = JSON.parse(await gemini([clip(p.id, 0, p.sec), { text: 'Answer these listening questions using only this video. If none or more than one option is right, answer -1.\n' + JSON.stringify(qs.map(q => ({ q: q.q, options: q.o }))) + '\nReturn JSON only: {"a":[index, ...]}' }], true, CHECK));
  const a = (Array.isArray(j) ? j : j.a) || []; return qs.filter((q, i) => Number(a[i]) === q.a);
}
const okQuiz = (q, sec) => q && words(q.q).length >= 4 && Array.isArray(q.o) && q.o.length === 3 && q.o.every(o => words(o).length) && new Set(q.o.map(o => words(o).join(' '))).size === 3 && [0, 1, 2].includes(q.a) && secs(q.at) != null && secs(q.at) < sec && /[\u4e00-\u9fff]/.test(q.x || '');

// 頁面只播這一秒的前 3 秒到後 5 秒，再問「他說了哪一個」，所以只聽這 8 秒，片語真的在裡面才留；時間抓偏了就前後挪 5 秒再聽
async function verify(p, x) {
  const at = secs(x.at);
  for (const t of [at, at + 5, at - 5].filter(t => t >= 0 && t < p.sec)) {
    const text = await gemini([clip(p.id, t - 3, t + 5), { text: 'Transcribe every word spoken in this clip, verbatim, in English. Output only the transcript.' }], false, CHECK).catch(() => '');
    await sleep(7000);
    if (ratio(x.en, text) >= 0.99 && ratio(x.quote, text) >= 0.6) return t;
  }
  return null;
}

async function notes(p) {
  const j = JSON.parse(await gemini([clip(p.id, 0, p.sec), { text: PROMPT(p) }], true));
  const list = (Array.isArray(j) ? j[0] : j) || {}, cand = (list.phrases || []).filter(usable), ph = [], seen = {};
  await sleep(7000);
  const quiz = (await answer(p, (list.quiz || []).filter(q => okQuiz(q, p.sec)))).slice(0, 3).map(q => ({ q: en(q.q, 120), o: q.o.map(o => en(o, 80)), a: q.a, t: Math.max(0, secs(q.at) - 2), x: zh(q.x, 50) }));
  quiz.sort((x, y) => x.t - y.t);
  if (quiz.length < 2) throw new Error(p.id + ' 題目重新作答對不上');
  await sleep(7000);
  for (const x of cand) {
    if (ph.length >= KEEP) break;
    const k = words(x.en).join(' '); if (seen[k]) continue; seen[k] = 1;
    const t = await verify(p, x);
    if (t != null) ph.push({ k: 'e' + fnv(k), en: en(x.en, 50), t, zh: zh(x.zh, 24), ex: en(x.ex, 130), exzh: zh(x.exzh, 60) });
  }
  console.log(p.zh + '：題目 ' + quiz.length + ' 題，片語 ' + (list.phrases || []).length + ' 個，格式對 ' + cand.length + ' 個，重聽對得上 ' + ph.length + ' 個');
  const pts = a => (Array.isArray(a) ? a : []).map(s => zh(s, 80)).filter(Boolean).slice(0, 3);
  return { why: zh(list.why, 80), notes: { who: zh(list.who, 70), before: pts(list.before), quiz, ph, hear: pts(list.hear) } };
}
// 句子要等真的輪到那天才進複習
function archive(st) {
  const p = (st.picks || [])[0]; if (!p || p.long || !p.notes) return;
  const have = new Set((st.phrases || []).map(x => x.k));
  st.phrases = p.notes.ph.filter(x => !have.has(x.k)).map(x => Object.assign({ id: p.id, ch: p.channel, d: st.date }, x)).concat(st.phrases || []).slice(0, ARCHIVE);
}

async function main() {
  const st = JSON.parse(fs.readFileSync(STATE, 'utf8')), f = JSON.parse(fs.readFileSync(LISTEN, 'utf8')), only = process.argv[2];
  const todo = (only ? [only] : (st.picks || []).filter(p => !p.long).slice(0, 2).map(p => p.id)).map(id => f.talks.find(t => t.id === id)).filter(t => t && !t.notes);
  for (const t of todo) {
    const r = await notes(t).catch(e => { console.log('::warning::' + t.id + ' 沒有整理出來：' + e.message.slice(0, 300)); return null; });
    if (!r) continue;
    t.notes = r.notes; if (!t.why) t.why = r.why;
    const p = (st.picks || []).find(p => p.id === t.id); if (p) { p.notes = t.notes; p.why = p.why || t.why; }
    fs.writeFileSync(LISTEN, JSON.stringify(f, null, 1) + '\n');
  }
  if (!todo.length) console.log('都整理過了');
  archive(st);
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
}
module.exports = { gemini, CHECK, notes, ratio, usable, okQuiz, archive, secs, words, zh };
if (require.main === module) main().catch(e => { console.log('::warning::英文沒有整理出來：' + e.message.slice(0, 300)); });
