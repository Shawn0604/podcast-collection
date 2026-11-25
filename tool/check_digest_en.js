// usage: node tool/check_digest_en.js issues/DATE                  舊的單一英文版 issues/DATE/en/（中文版的翻譯）
//        node tool/check_digest_en.js issues/DATE --region europe  英文地區版 issues/DATE/en-<asia|europe|americas>/（見 regional()）
// 英文版（issues/DATE/en/）推送前的檢查：拿來和同一天的中文版比，確定英文版是「同一期的翻譯」。
// - 區塊一樣、每個區塊的則數一樣（以標題連結計）；「對你的影響」寫成 What it means for you:、「建議收聽」寫成 Where to start:
// - 連結一模一樣：英文版不能多出中文版沒有的網址（不准自己找來源），也不能漏掉
// - 內文不能留中文（連結文字裡的中文節目、影片原名例外，只提醒）
// - 市場數字表要用 node tool/markets_table.js --en 產生
// - 大小 < 80KB（Gmail 約 102KB 截斷）
// 有 ERROR 就 exit 1，routine 不准推英文版。
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('usage: node tool/check_digest_en.js issues/DATE [--region asia|europe|americas]'); process.exit(2); }
const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const ri = process.argv.indexOf('--region');
if (ri > 0) { regional(process.argv[ri + 1]); }
else {

let zh, en;
try { zh = read(path.join(dir, 'sections.json')); } catch (e) { console.log('ERROR 中文版 sections.json 讀不到：' + e.message); process.exit(1); }
try { en = read(path.join(dir, 'en', 'sections.json')); } catch (e) { console.log('ERROR en/sections.json 讀不到或不是合法 JSON：' + e.message); process.exit(1); }

const KEYS = Object.keys(zh.sections || {});
const ITEM_ZH = /<a\s[^>]*font-size:16px[^>]*>/g, ITEM_EN = /<a\s[^>]*font-size:16px[^>]*>/g;
const CJK = /[㐀-鿿豈-﫿]/;
const hrefs = h => [...String(h || '').matchAll(/<a\s[^>]*href="([^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
const strip = h => String(h || '').replace(/<a\s[^>]*>[\s\S]*?<\/a>/g, ' ').replace(/<[^>]+>/g, ' ');
const anchorText = h => [...String(h || '').matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1].replace(/<[^>]+>/g, ''));
const cjkSample = t => { const i = t.search(CJK); return t.slice(Math.max(0, i - 10), i + 20).replace(/\s+/g, ' ').trim(); };

if (en.date !== zh.date) err(`date 是 ${en.date}，中文版是 ${zh.date}`);
if (!/^📬 /.test(en.subject || '')) err('subject 要以「📬 」開頭');
if (CJK.test(en.subject || '')) err('subject 還有中文：' + en.subject);
for (const k of Object.keys(en.sections || {})) if (!KEYS.includes(k)) err(`英文版多了區塊 ${k}`);

let size = 0;
for (const k of KEYS) {
  const z = zh.sections[k] || {}, e = (en.sections || {})[k];
  if (!e || !e.html) { err(`缺少區塊 ${k} 或 html 是空的`); continue; }
  size += Buffer.byteLength(e.html);
  if (!e.title || CJK.test(e.title)) err(`${k} 的 title 要是英文：${e.title || '（空）'}`);
  const nz = (String(z.html).match(ITEM_ZH) || []).length, ne = (e.html.match(ITEM_EN) || []).length;
  if (nz !== ne) err(`${k}：中文版 ${nz} 則，英文版 ${ne} 則`);
  for (const [zh, en] of [['對你的影響：', 'What it means for you:'], ['建議收聽：', 'Where to start:']]) {
    const a = (z.html.split(zh).length - 1), b = (e.html.split(en).length - 1);
    if (a !== b) err(`${k}：中文版「${zh}」${a} 行，英文版「${en}」${b} 行`);
  }
  if (/值得點嗎|Worth clicking/.test(e.html)) err(`${k} 還留著「值得點嗎／Worth clicking?」，已改成 What it means for you: 或 Where to start:`);
  // 連結：英文版的每個網址都要在中文版同一區塊出現過；中文版有的也不能漏
  const hz = hrefs(z.html), he = hrefs(e.html);
  for (const u of he) if (!hz.includes(u)) err(`${k} 有中文版沒有的連結（不要自己加來源）：${u}`);
  for (const u of hz) if (!he.includes(u)) err(`${k} 漏了中文版的連結：${u}`);
  // 中文不用空格、英文要：句尾或標籤（What it means for you: 等）後面直接接字，看起來會黏在一起
  for (const m of e.html.matchAll(/[.!?%)]<a\s|[?:]<\/b>(?=[A-Za-z])/g)) err(`${k} 有字黏在一起（英文的句子、標籤和後面的字或連結之間要空一格）：…${e.html.slice(Math.max(0, m.index - 30), m.index + 12).replace(/<[^>]+>/g, ' ')}…`);
  const body = strip(e.html);
  if (CJK.test(body)) err(`${k} 的內文還有中文：…${cjkSample(body)}…`);
  for (const t of anchorText(e.html)) if (CJK.test(t) && /→\s*$/.test(t)) err(`${k} 的按鈕／來源連結還有中文：${t}`);
  for (const t of anchorText(e.html)) if (CJK.test(t) && !/→\s*$/.test(t)) warn(`${k} 的連結文字有中文（節目或影片原名可以，但要補英文說明）：${t.slice(0, 40)}`);
  if (!en.text || !en.text[k]) warn(`text.${k}（純文字版）是空的`);
  else if (CJK.test(en.text[k].replace(/https?:\/\/\S+/g, ''))) warn(`text.${k} 還有中文：…${cjkSample(en.text[k])}…`);
}
// 市場數字表：用 markets_table.js --en 產生（英文註腳、綠漲紅跌）
const mk = ((en.sections || {}).markets || {}).html || '';
if (mk && !/green is up/.test(mk)) err('markets 要貼 node tool/markets_table.js --en 的輸出（英文版是綠漲紅跌），不要翻譯中文表');
// 你追的更新：episodes 的 key 要是中文版有的集數，topics 的 key 要一樣
for (const u of Object.keys(en.episodes || {})) {
  if (!(zh.episodes || {})[u]) err(`episodes 有中文版沒有的集數：${u}`);
  if (CJK.test(en.episodes[u])) err(`episodes 的說明還有中文：${en.episodes[u]}`);
}
for (const u of Object.keys(zh.episodes || {})) if (!(en.episodes || {})[u]) warn(`episodes 漏了：${u}`);
const tz = Object.keys(zh.topics || {}).sort().join(), te = Object.keys(en.topics || {}).sort().join();
if (tz !== te) err(`topics 的主題和中文版不同：中文 [${tz}]，英文 [${te}]`);
for (const [k, t] of Object.entries(en.topics || {})) {
  if (CJK.test(strip(t.html))) err(`topics.${k} 的內文還有中文`);
  for (const u of hrefs(t.html)) if (!hrefs(((zh.topics || {})[k] || {}).html).includes(u)) err(`topics.${k} 有中文版沒有的連結：${u}`);
}
// text.takeaways feeds Telegram, the LINE card and social posts (tool/takeaways.js); same format as the Chinese edition
{
  const tt = String((en.text || {}).takeaways || '').split('\n').map(s => s.trim()).filter(Boolean);
  if (tt.filter(l => /^\d\. \S/.test(l)).length !== 3 || tt.some(l => /^3 things/i.test(l) || /Sources?\s*→/i.test(l)))
    err('en text.takeaways 要剛好 3 行「1. Fact. Why it matters. 網址」：不放區塊標題、不寫「Source →」、編號用「1. 」');
}
if (size > 80 * 1024) err(`各區塊 HTML 加起來 ${Math.round(size / 1024)}KB，超過 80KB（Gmail 會截斷）`);

// summary.json
try {
  const s = read(path.join(dir, 'en', 'summary.json'));
  if (s.date !== zh.date) err('en/summary.json 的 date 不對');
  if (!Array.isArray(s.takeaways) || s.takeaways.length !== 3) err('en/summary.json 的 takeaways 要 3 句');
  if (CJK.test(JSON.stringify([s.subject, s.headline, s.takeaways]))) err('en/summary.json 還有中文');
} catch (e) { err('en/summary.json 讀不到：' + e.message); }

}

// ===== 英文地區版（使用者 2026-11-25）=====
// 每一版自己選題、自己找英文來源，所以不比對中文版；改查寫法（使用者：字不要太多、要有溫度）：
// - 開頭問候（takeaways 第一段以 Good morning 開頭）；全信 350 字以內（不含市場表，超過 420 是 ERROR）
// - 三件事每件 25 字以內；每則新聞有 What it means for you:、Podcast 有 Where to start:
// - 句子平均 18 字以內、單句 30 字以上提醒；一句兩個以上數字提醒
// - 禁用 AI／新聞腔：In short、Simply put、Here's the thing、It's not X, it's Y、notably、amid、破折號、surge／plummet／soar
// - 不能有中文；市場表要是 tool/markets_world.js（或備援 markets_table.js --en）的輸出；text.takeaways 3 行；summary.json、sources.json
function regional(region) {
  const REG = ['asia', 'europe', 'americas'];
  if (REG.indexOf(region) < 0) { console.log('ERROR --region 要是 asia、europe 或 americas'); process.exit(2); }
  const sub = path.join(dir, 'en-' + region);
  let en;
  try { en = read(path.join(sub, 'sections.json')); } catch (e) { console.log('ERROR ' + sub + '/sections.json 讀不到或不是合法 JSON：' + e.message); process.exit(1); }
  const CJK = /[㐀-鿿豈-﫿]/;
  const strip = h => String(h || '').replace(/<a\s[^>]*>[\s\S]*?<\/a>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  const words = t => String(t).replace(/https?:\/\/\S+/g, ' ').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w));
  // 算句子用的純文字：拿掉每則上面的小字（類型｜來源｜長度）、區塊小標、編號、標籤，每個 div 當成一段
  const prose = h => strip(String(h || '').replace(/<div style="font-size:12px[^"]*">[\s\S]*?<\/div>/g, ' ').replace(/<div style="font-size:13px;font-weight:700[^"]*">[\s\S]*?<\/div>/g, ' ')
    .replace(/<b>\d<\/b>/g, ' ').replace(/<b[^>]*>(What it means for you|Where to start):<\/b>/g, ' ').replace(/<\/div>/g, '\n'));
  const sentences = t => String(t).split('\n').map(x => x.replace(/[ \t\r]+/g, ' ')).join('\n').split(/(?<=[.!?])\s+(?=[A-Z"'(])|\n/).map(x => x.trim()).filter(x => words(x).length >= 3);
  // 數字：不算時間（8:30 AM）、日期（Nov 25、2026、Q3）
  const nums = t => (String(t).replace(/\b\d{1,2}(:\d\d)?\s?(AM|PM)\b/gi, '').replace(/\b(Q[1-4]|20\d\d)\b/g, '').replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.? \d{1,2}\b/g, '').match(/\d[\d,.]*%?/g) || []).length;
  const ITEM = /<a\s[^>]*font-size:16px[^>]*>/g;
  const folderDate = path.basename(path.resolve(dir));
  if (/^\d{4}-\d{2}-\d{2}$/.test(folderDate) && en.date !== folderDate) err(`date 是 ${en.date}，資料夾是 ${folderDate}`);
  if (!/^📬 /.test(en.subject || '')) err('subject 要以「📬 」開頭');
  if (CJK.test(en.subject || '')) err('subject 還有中文：' + en.subject);
  const S = en.sections || {};
  for (const k of ['takeaways', 'markets']) if (!S[k] || !S[k].html) err(`缺少區塊 ${k}`);
  const CORE = ['takeaways', 'markets', 'macro', 'tw', 'ai', 'podcasts', 'calendar'];
  for (const k of Object.keys(S)) if (CORE.indexOf(k) < 0) err(`多了不認得的區塊 ${k}（key 要和中文版一樣：${CORE.join('、')}）`);
  const tk = (S.takeaways || {}).html || '';
  if (!/^\s*Good morning\b/i.test(strip(tk))) err('takeaways 要以一句問候開頭（Good morning. 加一句今天大概怎麼了）');
  const BAN = [[/\bIn short\b/i, 'In short'], [/\bSimply put\b/i, 'Simply put'], [/\bHere's the thing\b/i, "Here's the thing"], [/\bIt's not [^.]{1,40}, it's\b/i, "It's not X, it's Y"], [/\bnotably\b/i, 'notably'], [/\bamid\b/i, 'amid'], [/—/, '破折號'], [/\b(surge[sd]?|plummet(s|ed)?|soar(s|ed)?|skyrocket(s|ed)?)\b/i, '誇張字（surge／plummet／soar，改用 rise、fall、jump）']];
  let size = 0, total = 0, allSent = [];
  for (const k of Object.keys(S)) {
    const h = S[k].html || '';
    size += Buffer.byteLength(h);
    if (!S[k].title || CJK.test(S[k].title)) err(`${k} 的 title 要是英文：${S[k].title || '（空）'}`);
    const body = strip(h);
    if (CJK.test(body)) err(`${k} 的內文還有中文`);
    for (const t of [...h.matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1])) if (CJK.test(t)) err(`${k} 的連結文字有中文：${t.replace(/<[^>]+>/g, '').slice(0, 40)}`);
    if (k === 'markets') {
      if (!/Source: Yahoo Finance|green is up/i.test(h)) err('markets 要貼 node tool/markets_world.js --region ' + region + ' 的輸出（失敗才用 markets_table.js --en），不要自己寫表');
      continue;
    }
    const titles = [...h.matchAll(/<a\s[^>]*font-size:16px[^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s*→\s*$/, ''));
    total += words(body).length + titles.reduce((n, t) => n + words(t).length, 0);
    allSent = allSent.concat(sentences(prose(h)).map(x => [k, x]));
    for (const t of titles) if (words(t).length > 10) warn(`${k} 的標題超過 10 個字：${t}`);
    const n = (h.match(ITEM) || []).length;
    if (k === 'podcasts') { if (n && (h.split('Where to start:').length - 1) !== n) err(`podcasts 每集要有一行 Where to start:（${n} 集）`); }
    else if (['macro', 'tw', 'ai'].indexOf(k) >= 0 && n && (h.split('What it means for you:').length - 1) !== n) err(`${k} 每則要有一行 What it means for you:（${n} 則）`);
    for (const m of h.matchAll(/[.!?%)]<a\s|[?:]<\/b>(?=[A-Za-z])/g)) err(`${k} 有字黏在一起（句子、標籤和後面的字或連結之間要空一格）：…${h.slice(Math.max(0, m.index - 30), m.index + 12).replace(/<[^>]+>/g, ' ')}…`);
    for (const [re, name] of BAN) if (re.test(body + ' ' + titles.join(' '))) err(`${k} 用了「${name}」：…${((body + ' ' + titles.join(' ')).match(re) || [''])[0]}…`);
  }
  // 三件事每件 25 字以內（<b>1</b> 後面到連結前）
  for (const m of tk.matchAll(/<b>\d<\/b>([\s\S]*?)(<a\s|<\/div>)/g)) {
    const t = strip(m[1]).trim(), n = words(t).length;
    if (n > 35) err(`三件事有一件 ${n} 個字（上限 25）：${t.slice(0, 60)}…`);
    else if (n > 25) warn(`三件事有一件 ${n} 個字（上限 25）：${t.slice(0, 60)}…`);
  }
  if (total > 420) err(`全信 ${total} 個字（不含市場表），上限 350：刪掉最不重要的一則，或把句子縮短`);
  else if (total > 350) warn(`全信 ${total} 個字（不含市場表），目標 350 以內`);
  if (allSent.length) {
    const avg = allSent.reduce((n, [, x]) => n + words(x).length, 0) / allSent.length;
    if (avg > 18) warn(`句子平均 ${avg.toFixed(1)} 個字，目標 15 左右：把長句拆成兩句`);
  }
  for (const [k, x] of allSent) {
    if (words(x).length > 30) warn(`${k} 有一句 ${words(x).length} 個字：${x.slice(0, 70)}…`);
    if (nums(x) > 1) warn(`${k} 一句有 ${nums(x)} 個數字（一句最多一個）：${x.slice(0, 70)}…`);
  }
  {
    const tt = String((en.text || {}).takeaways || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (tt.filter(l => /^\d\. \S/.test(l)).length !== 3 || tt.some(l => /^3 things/i.test(l) || /Sources?\s*→/i.test(l) || /^Good morning/i.test(l)))
      err('text.takeaways 要剛好 3 行「1. Fact. Why it matters. 網址」：不放問候和區塊標題、不寫「Source →」、編號用「1. 」');
  }
  if (size > 80 * 1024) err(`各區塊 HTML 加起來 ${Math.round(size / 1024)}KB，超過 80KB（Gmail 會截斷）`);
  try {
    const sm = read(path.join(sub, 'summary.json'));
    if (sm.date !== en.date) err('summary.json 的 date 不對');
    if (!Array.isArray(sm.takeaways) || sm.takeaways.length !== 3) err('summary.json 的 takeaways 要 3 句');
    if (CJK.test(JSON.stringify([sm.subject, sm.headline, sm.takeaways]))) err('summary.json 還有中文');
  } catch (e) { err('summary.json 讀不到：' + e.message); }
  // 每則新聞、Podcast 的連結都要記在 sources.json（查證紀錄，同中文版第 5 節）
  try {
    const src = read(path.join(sub, 'sources.json'));
    const urls = (src.items || []).map(x => x.url);
    for (const k of ['macro', 'tw', 'ai', 'podcasts']) {
      for (const m of String((S[k] || {}).html || '').matchAll(/<a\s[^>]*href="([^"]*)"[^>]*font-size:16px/g)) {
        const u = m[1].replace(/&amp;/g, '&');
        if (urls.indexOf(u) < 0) err(`${k} 的 ${u} 沒有記在 sources.json`);
      }
    }
    for (const x of src.items || []) if (['macro', 'tw', 'ai'].indexOf(x.section) >= 0 && (!x.event || !x.published || !x.tier || !x.why)) err(`sources.json 的 ${x.url} 缺 event、published、tier 或 why`);
  } catch (e) { err('sources.json 讀不到：' + e.message); }
  console.log(region + ' 版：全信 ' + total + ' 個字（不含市場表）');
}

for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `不通過：${errors.length} 個 ERROR` : `通過${warns.length ? `（${warns.length} 個 WARN）` : ''}`);
process.exit(errors.length ? 1 : 0);
