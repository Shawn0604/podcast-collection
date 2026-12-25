// 〈統整〉的〈英文〉：從短聽力挑出最值得聽的 1 分鐘，出三題和 3 個用得到的說法（2026-12-24，12-26 改成 1 分鐘、全英文）
// 使用者 12-25：「我希望是大概1分鐘左右的英文聽力 然後不要有中文翻譯」「就是漸進」→ 同一個開頭，結束有 1 分、1 分半、2 分、3 分幾種，頁面照成績決定聽到哪裡
// 使用者：「我是想要學習聽力」→ 先聽、答題、再一句一句聽；說法聽原句三選一，隔幾天在〈英文〉再考
//   node tool/english_notes.js        整理好的不到兩週份就補，存回 data/english/listen.json 的 one；english.yml 挑完之後跑
//   node tool/english_notes.js ID     只整理片單裡的那一支
//   node tool/english_notes.js accent 整理好但還沒聽過口音的，請 Gemini 聽一遍，一次最多 8 支（12-26 使用者：「可以挑口音不這麼重的嗎 標準一點 我有興趣一點」）；不標準的記在 ac，english.js 就不會排到
// 片單前面那幾支是先整理好的（秒數從英文字幕找），不會再跑
// 為什麼要重聽：AI 會把句子記錯或編出來。每個說法都只切出頁面會播的那 8 秒，請它重新逐字寫一次，對得上才留；題目不給答案請它重新作答，答案一樣才留
// 只存片語和秒數，不存原句：要聽原句就回到影片那一秒
// 整理不出來不影響推薦：頁面就跟以前一樣只有影片
const fs = require('fs');
const path = require('path');
const STATE = path.join(__dirname, '..', 'state/english.json'), LISTEN = path.join(__dirname, '..', 'data/english/listen.json');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 和 tool/english.js 同一組
const CHECK = [MODELS[3], MODELS[2], MODELS[1], MODELS[0]];  // 對答案和重聽先用輕量的：免費額度一個模型一份，主力留給供應鏈分析（tool/watch.js）
const { order, toPick, melDate } = require('./english.js');
const KEEP = 3, ARCHIVE = 200, STOCK = 14;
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

const PROMPT = p => `This is the English video "${p.title}" by ${p.channel}. The listener is an IT engineer from Taiwan living in Melbourne, upper-intermediate English, looking for an IT support job. He trains his listening with ONE short passage a day, everything in English, and the passage gets longer as he improves.

Pick the single best passage of about one minute: a complete little story or idea with real depth, clear speech by one main speaker, understandable without the rest of the video. No intro, no music, no small talk.

The speaker must have a standard, easy accent: General American, or standard British or Australian. If the main speaker has a strong regional or foreign accent, or mumbles, set accent to false.

Return JSON:
{"subs":false,"accent":true,"why":"一句繁體中文，25–45 字，說會聽到什麼，要具體，不要誇飾、不要句號，不要先講出題目的答案","h":"","who":"","from":"mm:ss","to":["mm:ss"],"easy":[{"q":"","o":["",""],"a":0,"at":"mm:ss","say":"","x":""}],"quiz":[{"q":"","o":["","",""],"a":0,"at":"mm:ss","say":"","x":""}],"phrases":[{"en":"","quote":"","at":"mm:ss","df":"","ex":""}]}

- subs: true if the spoken words are shown as subtitles in the picture itself during the passage. Titles, names and slides do not count
- h: a short English title, 3-8 words, must not give away any answer, and who must not either. who: who is speaking and about what, 5-14 English words
- from: where the passage starts, exactly at the beginning of a sentence. to: 1 to 4 end times, each exactly at the end of a sentence, about 60, 90, 120 and 180 seconds after from. Leave out the longer ones if the topic changes. The first must be 45-70 seconds after from
- easy: exactly 4 very easy questions for a beginner, all answered before the first end time. The FIRST asks what the passage is about, the others ask for one word or number that is clearly said. q: 3-9 very simple English words. o: two options of 1-4 words, clearly different from each other. a: index of the right one, mix 0 and 1. The right option must be the exact words said, never yes or no. The answer must not appear in h, who or the video title. at, say and x as in quiz, x under 12 simple words
- quiz: exactly 4 questions answered before the first end time, then 1 more for each longer part, in order of time. The FIRST question asks for the main idea, the others for details. q: 5-14 simple English words. o: three options of 1-8 words, similar length, only one right, cannot be guessed from common sense. a: index of the right one, spread over 0, 1, 2. at: when the answer is said. say: the exact words said there that give the answer, 3-8 words. It is shown after he answers. The listener must be able to hear the answer in the passage: no guessing, no outside knowledge, and the right option reuses the words said. x: one simple English sentence that explains the answer, not a word-for-word quote
- phrases: 8, all said before the first end time. en: 2-6 words, useful at work or in daily life, no names, not too easy. quote: the exact words said, 5-14 words, containing the phrase. at: when it is said. df: the meaning in simple English, 3-10 words. ex: a natural sentence he could say at work, 6-14 words, using the phrase
Everything except why is in English. Only use what is really in the video`;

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
const HAN = /[\u4e00-\u9fff]/, eng = s => String(s || '').trim().length > 0 && !HAN.test(s);
// 先擋掉格式不對的：片語要在原句裡、例句夠長、解釋是英文
function usable(x) {
  const q = words(x.quote), e = words(x.en);
  return e.length >= 2 && e.length <= 7 && q.length >= 4 && q.length <= 15 && secs(x.at) != null && eng(x.df) && words(x.df).length >= 1 && words(x.ex).length >= 5 && eng(x.ex) && ratio(x.en, x.quote) >= 0.75;
}

// 不給答案重新作答，答案一樣的才留
async function answer(p, qs, c) {
  const j = JSON.parse(await gemini([clip(p.id, c.s, c.e[c.e.length - 1]), { text: 'Answer these listening questions using only this video. If none or more than one option is right, answer -1.\n' + JSON.stringify(qs.map(q => ({ q: q.q, options: q.o }))) + '\nReturn JSON only: {"a":[index, ...]}' }], true, CHECK));
  const a = (Array.isArray(j) ? j : j.a) || []; return qs.filter((q, i) => Number(a[i]) === q.a);
}
const okQuiz = (q, sec, from, n = 3) => q && words(q.q).length >= n && Array.isArray(q.o) && q.o.length === n && q.o.every(o => words(o).length) && new Set(q.o.map(o => words(o).join(' '))).size === n && Number.isInteger(q.a) && q.a >= 0 && q.a < n && secs(q.at) != null && secs(q.at) < sec && secs(q.at) >= (from || 0) && [q.q, q.x].concat(q.o).every(eng);
// 段落：第一段 45–75 秒，後面的越來越長，都在影片裡
function cut(j, sec) {
  const s = secs(j.from), e = [];
  for (const x of (Array.isArray(j.to) ? j.to : [j.to]).map(secs)) if (x != null && x <= sec && x - s <= 200 && (e.length ? x - e[e.length - 1] >= 15 : x - s >= 42 && x - s <= 78)) e.push(x);
  return s != null && e.length ? { s, e: e.slice(0, 4) } : null;
}
// 題目：第一段 3 題（第一題是大意），每多一段多 1 題；少了就把段落縮回題目夠的長度
function fit(c, quiz) {
  const head = quiz.filter(q => q.t < c.e[0] - 2).slice(0, 3), out = head.slice(), e = [c.e[0]]; if (head.length < 2) return null;
  for (let i = 1; i < c.e.length; i++) { const q = quiz.find(q => q.t >= c.e[i - 1] - 2 && q.t < c.e[i] - 2); if (!q) break; out.push(q); e.push(c.e[i]); }
  return { e, q: out };
}

// 答案真的講出來了嗎（12-26 使用者：「題目的答案要是真的可以從這一段英頻聽出來的」）：答案那句要在逐字稿裡；簡單題的正解每個字都要在那一句裡，一般題至少一半
const SMALL = new Set('a an the of to in on at it is was be he she they we i you his her their its and that with for'.split(' ')), stem = w => w.replace(/'s$/, '').replace(/(ing|ed|es|s)$/, '');
function told(q, text, need) {
  if (words(q.say).length < 3 || words(q.say).length > 10 || ratio(q.say, text) < 0.8) return false;
  const S = new Set(words(q.say).map(stem)), a = words(q.o[q.a]).filter(w => !SMALL.has(w));
  return a.length > 0 && a.filter(w => S.has(stem(w))).length / a.length >= need;
}

// 口音：另外聽一次，不讓挑段落的那次自己說了算
async function accent(id, c) {
  const j = JSON.parse(await gemini([clip(id, c.s, c.e[0]), { text: `Listen to how the people in this clip speak. The listener is learning English and wants a standard, easy accent.
Return JSON only: {"accent":"the accent of the person who speaks most, 2-6 words","others":"accents of other speakers, or empty","standard":true,"clear":5}
- standard: true only if every person who speaks for more than a few seconds has General American, standard British or standard Australian English. false for any noticeable foreign accent or a strong regional accent
- clear: 1-5, how clearly the words are pronounced. 5 is a news presenter, 3 is normal casual talk, 1 is mumbling` }], true, [MODELS[1], MODELS[2], MODELS[3], MODELS[0]]));
  const x = (Array.isArray(j) ? j[0] : j) || {}, n = Number(x.clear);
  if (typeof x.standard !== 'boolean' || !(n >= 1 && n <= 5)) throw new Error('口音沒有聽出來');
  return { ok: x.standard && n >= 3, a: en([x.accent, x.others].filter(Boolean).join('; '), 90), n };
}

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
  const list = (Array.isArray(j) ? j[0] : j) || {}, c = cut(list, p.sec); if (list.subs === true) throw Object.assign(new Error('畫面上有字幕，練不到聽力'), { skip: 1 }); if (list.accent === false) throw Object.assign(new Error('口音太重'), { skip: 1, ac: { ok: false, a: '', n: 0 } }); if (!c) throw new Error('沒有挑到 1 分鐘的段落');
  if (!eng(list.h) || !eng(list.who)) throw new Error('標題不是英文');
  await sleep(7000);
  const ac = await accent(p.id, c); if (!ac.ok) throw Object.assign(new Error('口音不標準：' + ac.a), { skip: 1, ac });
  const last = c.e[c.e.length - 1], cand = (list.phrases || []).filter(x => usable(x) && secs(x.at) >= c.s && secs(x.at) < c.e[0]), ph = [], seen = {};
  await sleep(7000);
  const shape = q => ({ q: en(q.q, 120), o: q.o.map(o => en(o, 80)), a: q.a, t: Math.max(c.s, secs(q.at) - 2), x: en(q.x, 140).replace(/\.$/, ''), k: en(q.say, 70).replace(/[.,]$/, '') });  // k 影片裡的原話，只留幾個字，答完給他看
  const text = await gemini([clip(p.id, c.s, last), { text: 'Transcribe every word spoken in this clip, verbatim, in English. Output only the transcript.' }], false, CHECK);
  await sleep(7000);
  const ok = (await answer(p, (list.quiz || []).filter(q => okQuiz(q, last, c.s) && told(q, text, 0.5)), c)).map(shape);
  const f = fit(c, ok); if (!f) throw new Error('題目重新作答對不上');
  await sleep(7000);
  // 簡單題（12-26 使用者：「題目有點難 我希望是漸進式的」）：頁面第一階用；對得上的不到兩題就不放，頁面改用一般題
  const ez = (list.easy || []).filter(q => okQuiz(q, f.e[0] - 2, c.s, 2) && told(q, text, 1)), z = ez.length > 1 ? (await answer(p, ez, c).catch(() => [])).map(shape).slice(0, 3) : [];
  await sleep(7000);
  for (const x of cand) {
    if (ph.length >= KEEP) break;
    const k = words(x.en).join(' '); if (seen[k]) continue; seen[k] = 1;
    const t = await verify(p, x);
    if (t != null && t >= c.s && t < f.e[0]) ph.push({ k: 'e' + fnv(k), en: en(x.en, 50), df: en(x.df, 80).replace(/\.$/, ''), t, ex: en(x.ex, 130).replace(/\.$/, '') });
  }
  if (!ph.length) throw new Error('說法重聽對不上');
  console.log(p.zh + '：從 ' + c.s + ' 秒開始，' + f.e.map(e => e - c.s).join('、') + ' 秒，題目 ' + f.q.length + ' 題，說法 ' + ph.length + ' 個');
  return { ac, why: zh(list.why, 80), one: Object.assign({ h: en(list.h, 70), who: en(list.who, 120), s: c.s, e: f.e, q: f.q, ph }, z.length > 1 ? { z } : {}) };
}
// 句子要等真的輪到那天才進複習
function archive(st) {
  const p = (st.picks || [])[0]; if (!p || p.long || !p.one) return;
  const have = new Set((st.phrases || []).map(x => x.k));
  st.phrases = p.one.ph.filter(x => !have.has(x.k)).map(x => Object.assign({ id: p.id, ch: p.channel, d: st.date, c: [p.one.s, p.one.e[0]] }, x)).concat(st.phrases || []).slice(0, ARCHIVE);
}

async function main() {
  const st = JSON.parse(fs.readFileSync(STATE, 'utf8')), f = JSON.parse(fs.readFileSync(LISTEN, 'utf8')), only = process.argv[2];
  if (/^accent /.test(only || '')) {  // accent 影片ID 開始秒 結束秒：只聽、不存，用來確認這道檢查擋得住口音重的
    await Promise.all(only.split(',').map(async v => { const [id, a, b] = v.replace('accent', '').trim().split(/\s+/); console.log('試聽 ' + id + ' ' + JSON.stringify(await accent(id, { s: Number(a), e: [Number(b)] }).catch(e => e.message.slice(0, 200)))); }));
    return;
  }
  if (only === 'accent') {
    for (const t of f.talks.filter(t => t.one && !t.ac).slice(0, 8)) {
      const ac = await accent(t.id, t.one).catch(e => { console.log('::warning::' + t.id + ' 口音沒聽到：' + e.message.slice(0, 200)); return null; });
      if (ac) { t.ac = ac; console.log((ac.ok ? 'OK ' : 'XX ') + t.id + ' ' + ac.n + ' ' + ac.a + '｜' + t.zh); }
      fs.writeFileSync(LISTEN, JSON.stringify(f, null, 1) + '\n'); await sleep(5000);
    }
    return;
  }
  // 整理好、還沒聽的維持兩週份就好，一次最多補 2 支；同一支失敗 3 次就跳過
  const next = order(f.talks, st, melDate()), stock = next.filter(t => t.one).length;
  const todo = only ? f.talks.filter(t => t.id === only) : stock >= STOCK ? [] : next.filter(t => !t.one && (t.miss || 0) < 3).slice(0, 2);
  for (const t of todo) {
    const r = await notes(t).catch(e => { console.log('::warning::' + t.id + ' 沒有整理出來：' + e.message.slice(0, 300)); if (e.skip) t.miss = 2; if (e.ac) t.ac = e.ac; return null; });
    if (r) { t.one = r.one; t.ac = r.ac; if (!t.why) t.why = r.why; delete t.miss; } else t.miss = (t.miss || 0) + 1;
    const i = (st.picks || []).findIndex(p => p.id === t.id && !p.long); if (r && i >= 0) st.picks[i] = toPick(t);
    fs.writeFileSync(LISTEN, JSON.stringify(f, null, 1) + '\n');
  }
  if (!todo.length) console.log('整理好的還有 ' + stock + ' 支');
  archive(st);
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
}
module.exports = { gemini, CHECK, notes, ratio, usable, okQuiz, told, cut, fit, archive, secs, words, zh };
if (require.main === module) main().catch(e => { console.log('::warning::英文沒有整理出來：' + e.message.slice(0, 300)); });
