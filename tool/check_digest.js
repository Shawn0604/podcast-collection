// usage: node tool/check_digest.js issues/DATE [--weekly]
// routine 推送前的檢查：sections.json 格式、各區塊則數、連結樣式、重複推薦、來源紀錄。
// 有 ERROR 就 exit 1，routine 不准推。週日本週精選加 --weekly（則數範圍不同，可以沿用本週推薦過的網址）。
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const weekly = process.argv.includes('--weekly');
if (!dir) { console.error('usage: node tool/check_digest.js issues/DATE [--weekly]'); process.exit(2); }

const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);
const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

const KEYS = ['takeaways', 'markets', 'macro', 'tw', 'ai', 'podcasts', 'calendar'];
const ITEMS = ['macro', 'tw', 'ai', 'podcasts'];
// 每區塊的則數範圍（以標題連結計：每則一個 16px 粗體標題）
const RANGE = weekly
  ? { macro: [1, 3], tw: [1, 3], ai: [1, 3], podcasts: [1, 5] }
  : { macro: [1, 4], tw: [1, 4], ai: [1, 4], podcasts: [1, 6] };
const TOTAL = weekly ? [5, 14] : [8, 18];
const BLUE = '#3F8F12'; // 連結色（葉綠）

let j;
try { j = read('sections.json'); } catch (e) { console.log('ERROR sections.json 讀不到或不是合法 JSON：' + e.message); process.exit(1); }

const date = path.basename(dir).slice(0, 10);
if (j.date !== date) err(`date 是 ${j.date}，資料夾是 ${date}`);
if (!/^📬 /.test(j.subject || '')) err('subject 要以「📬 」開頭');
if (weekly && !/本週精選/.test(j.subject || '')) err('週日的 subject 要有「本週精選」');
for (const k of KEYS) if (!j.sections?.[k]?.html) err(`缺少區塊 ${k} 或 html 是空的`);
for (const k of KEYS) if (!j.text?.[k]) warn(`text.${k}（純文字版）是空的`);

const all = KEYS.map(k => j.sections?.[k]?.html || '').join('\n');
for (const bad of ['<script', '<style', '<img', 'example.com', '待確認']) if (all.includes(bad)) err(`內容裡有「${bad}」`);
for (const [, href] of all.matchAll(/<a\s[^>]*href="([^"]*)"/g)) if (!/^https?:\/\//.test(href)) err(`連結不是 http(s)：${href}`);

// 每則：葉綠色標題連結＋葉綠框按鈕，兩者連到同一個網址
const itemUrls = [];
let total = 0;
for (const k of ITEMS) {
  const h = j.sections?.[k]?.html || '';
  const n = (h.match(/<a\s[^>]*font-size:16px[^>]*>/g) || []).length;
  // 新聞類每則一行「對你的影響」，Podcast 每則一行「建議收聽」；舊的「值得點嗎」不再用
  const want = k === 'podcasts' ? '建議收聽：' : '對你的影響：';
  const m2 = (h.match(new RegExp(want, 'g')) || []).length;
  if (m2 !== n) err(`${k} 有 ${n} 則，但「${want}」有 ${m2} 行（每則都要一行）`);
  if (/值得點嗎/.test(h)) err(`${k} 還有「值得點嗎」，已改成「${want}」`);
  total += n;
  const [lo, hi] = RANGE[k];
  if (n < lo || n > hi) err(`${k} 有 ${n} 則，應該 ${lo}–${hi} 則`);
  const buttons = [...h.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*border:1\.5px solid #3F8F12[^>]*>/g)].map(m => m[1]);
  if (buttons.length !== n) err(`${k} 有 ${n} 則，但葉綠框按鈕有 ${buttons.length} 個（每則最後都要有「閱讀原文 →」或「收聽 →」）`);
  const titles = [...h.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*font-size:16px[^>]*>/g)];
  for (const t of titles) if (!t[0].includes(`color:${BLUE}`) || !t[0].includes('underline')) err(`${k} 的標題連結不是葉綠色加底線：${t[1]}`);
  if (titles.length !== n) err(`${k} 有 ${n} 則，但標題連結有 ${titles.length} 個`);
  itemUrls.push(...buttons.map(u => [k, u]));
}
if (total < TOTAL[0] || total > TOTAL[1]) err(`全部 ${total} 則，應該 ${TOTAL[0]}–${TOTAL[1]} 則`);

// 寫作：中文標題、黑名單用語是 ERROR；長度與重複句型是 WARN（routine 自己看著改）
const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const cjk = t => (t.match(/[一-鿿]/g) || []).length;
const BANNED = ['本報', '本期', '值得注意的是', '此外', '總的來說', '綜上', '意味著', '凸顯', '一塊拼圖', '轉趨', '持續關注', '密切關注', '引發關注', '深度解析', '賦能', '生態系', '依節目說明', '——'];
const text = strip(all);
for (const b of BANNED) if (text.includes(b)) err(`用了不要用的寫法「${b}」：${text.slice(Math.max(0, text.indexOf(b) - 15), text.indexOf(b) + 15)}`);
// Gmail 會把超過約 102KB 的信截斷（後面要按「查看完整郵件」）。各區塊加起來留 20KB 給刊頭、你追的更新與頁尾
if (Buffer.byteLength(all) > 80000) err(`各區塊 HTML 共 ${Math.round(Buffer.byteLength(all) / 1024)}KB，太長了，Gmail 會截斷；刪幾則或縮短`);
// 白話（prompt.txt 3.6）：不看財經新聞的人看不懂的詞。只提醒不擋，因為有括號說明時可以用
const JARGON = [/FOMC/, /\bYoY\b/i, /\bQoQ\b/i, /\bcapex\b/i, /\bguidance\b/i, /\bhawkish\b/i, /\bdovish\b/i, /鷹派/, /鴿派/, /基點/, /\d\s*bp\b/i, /非農/, /殖利率/, /軟著陸/, /\bEPS\b/];
for (const re of JARGON) {
  const m = text.match(re);
  if (m) warn(`不懂財經的人可能看不懂「${m[0]}」，換成白話或加括號說明：${text.slice(Math.max(0, m.index - 15), m.index + 20)}`);
}
let startsWithWant = 0;
for (const k of ITEMS) {
  const h = j.sections?.[k]?.html || '';
  for (const m of h.matchAll(/<a\s[^>]*font-size:16px[^>]*>([\s\S]*?)<\/a>/g)) {
    const t = strip(m[1]);
    if (cjk(t) < (cjk(t) + (t.match(/[A-Za-z]/g) || []).length) * 0.4) err(`${k} 的標題要寫中文，不要放原文標題：${t}`);
    else if (t.length > 26) warn(`${k} 的標題超過 26 字：${t}`);
  }
  for (const m of h.matchAll(/<div style="margin:4px 0">([\s\S]*?)<\/div>/g)) {
    const t = strip(m[1]);
    if (t.length > 90) warn(`${k} 的摘要 ${t.length} 字，太長（建議 70 字內）：${t.slice(0, 30)}…`);
  }
  for (const m of h.matchAll(/(對你的影響|建議收聽)：<\/b>([\s\S]*?)<\/div>/g)) {
    const t = strip(m[2]), max = m[1] === '對你的影響' ? 45 : 35;
    if (t.length > max) warn(`${k} 的「${m[1]}」${t.length} 字，太長（建議 ${max - 10} 字內）：${t.slice(0, 25)}…`);
    if (m[1] === '對你的影響') {
      if (/^如果你/.test(t)) startsWithWant++;
      // 不是投資建議：只寫影響，不叫人買賣
      const adv = t.match(/建議(買進|賣出|加碼|減碼)|(可以|應該|適合|趁機)(買|賣|進場|出場|加碼|減碼|布局)|進場|出場|布局|抄底|停損/);
      if (adv) err(`${k} 的「對你的影響」像買賣建議（「${adv[0]}」），只寫可能的影響：${t}`);
    }
  }
}
if (startsWithWant >= 3) warn(`有 ${startsWithWant} 則「對你的影響」都用「如果你…」開頭，換幾種說法`);

// 同一期不能有兩則用同一個網址
const seen = new Map();
for (const [k, u] of itemUrls) {
  if (seen.has(u)) err(`同一個網址出現兩次（${seen.get(u)}、${k}）：${u}`);
  seen.set(u, k);
}

// takeaways 至少 3 個連結；calendar 至少 2 項連結
// 市場數字表：由 tool/markets_table.js 產生，要有漲跌欄、箭頭與紅漲綠跌說明（docs/quality.md 第 5 條）
{
  const mk = j.sections?.markets?.html || '';
  const col = weekly ? '比一週前' : '比前一日';
  if (mk && (!mk.includes(col) || !mk.includes('比一年前'))) err(`markets 表要有「${col}」與「比一年前」欄：執行 DATA_OFFLINE=1 node tool/markets_table.js${weekly ? ' --week' : ''}，輸出原封不動放進去`);
  if (mk && !/[▲▼]|持平/.test(mk)) err('markets 表沒有 ▲▼ 漲跌箭頭');
  if (mk && !mk.includes('紅色是漲')) err('markets 表下缺少「紅色是漲、綠色是跌」說明');
}
if ((j.sections?.takeaways?.html.match(/<a\s/g) || []).length < 3) err('takeaways 要有 3 件事，每件都附「來源 →」');
if ((j.sections?.calendar?.html.match(/<a\s/g) || []).length < 2) err('calendar 至少要有 2 項，每項附行事曆連結');
for (const k of ['takeaways', 'calendar']) {
  for (const [tag] of (j.sections?.[k]?.html || '').matchAll(/<a\s[^>]*>/g)) if (!tag.includes(BLUE)) err(`${k} 的連結不是葉綠色：${tag}`);
}

// 讀者追蹤的項目（第 5.5 節）：episodes 是 { url: 一句話 }，topics 的 key 要在 site/menu.json 裡
const menuKeys = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site', 'menu.json'), 'utf8')).groups.flatMap(g => g.items.map(i => i.key)));
if (j.episodes && typeof j.episodes !== 'object') err('episodes 要是物件 { 集數 url: 一句話 }');
for (const [u, t] of Object.entries(j.episodes || {})) {
  if (!/^https?:\/\//.test(u)) err(`episodes 的 key 要是集數網址：${u}`);
  if (typeof t !== 'string' || t.length > 60) err(`episodes 的說明要是 60 字內的一句話：${u}`);
}
for (const [k, v] of Object.entries(j.topics || {})) {
  if (!k.startsWith('topic:') || !menuKeys.has(k)) err(`topics 的 key 不在 site/menu.json：${k}`);
  if (!v || !v.html) { err(`topics.${k} 沒有 html（沒有內容就不要放這個 key）`); continue; }
  for (const [tag] of v.html.matchAll(/<a\s[^>]*>/g)) if (!tag.includes(BLUE) && !/border:1\.5px solid #3F8F12|border:1px solid #3F8F12/.test(tag)) err(`topics.${k} 的連結不是葉綠色：${tag}`);
}

// 平日：不能推薦前 3 天已推薦過的網址（舊期沒有 sections.json，也看 sources.json）。
// 只是網站首頁的網址（有些 Podcast 單集沒有自己的頁面，只能連節目首頁）不算重複。
if (!weekly) {
  const issues = path.dirname(path.resolve(dir));
  const prev = fs.readdirSync(issues).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < date).sort().slice(-3);
  const isHome = u => { try { return new URL(u).pathname.replace(/\/+$/, '') === ''; } catch { return false; } };
  for (const d of prev) {
    const old = ['sections.json', 'sources.json'].map(f => path.join(issues, d, f)).filter(fs.existsSync).map(f => fs.readFileSync(f, 'utf8')).join('\n');
    for (const [k, u] of itemUrls) if (!isHome(u) && old.includes(u)) err(`${k} 的網址 ${d} 已經推薦過：${u}`);
  }
}

// 每則的網址都要記在 sources.json
try {
  const src = read('sources.json');
  const urls = new Set((src.items || []).map(i => i.url));
  for (const [k, u] of itemUrls) if (!urls.has(u)) err(`${k} 的網址沒有記在 sources.json：${u}`);
} catch (e) { err('sources.json 讀不到或不是合法 JSON'); }

for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `不通過：${errors.length} 個 ERROR` : `通過（${total} 則${warns.length ? `，${warns.length} 個 WARN` : ''}）`);
process.exit(errors.length ? 1 : 0);
