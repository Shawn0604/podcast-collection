// usage: node tool/check_digest_en.js issues/DATE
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
if (!dir) { console.error('usage: node tool/check_digest_en.js issues/DATE'); process.exit(2); }
const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));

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

for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `不通過：${errors.length} 個 ERROR` : `通過${warns.length ? `（${warns.length} 個 WARN）` : ''}`);
process.exit(errors.length ? 1 : 0);
