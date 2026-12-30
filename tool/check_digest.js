// usage: node tool/check_digest.js issues/DATE [--weekly]
// routine 推送前的檢查：sections.json 格式、各區塊則數、連結樣式、重複推薦、來源紀錄。
// 有 ERROR 就 exit 1，routine 不准推。週日本週精選加 --weekly（則數範圍不同，可以沿用本週推薦過的網址）。
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
const weekly = process.argv.includes('--weekly');
if (!dir) { console.error('usage: node tool/check_digest.js issues/DATE [--weekly]'); process.exit(2); }

const errors = [], warns = [];
const LOW_SRC = /\/\/([^/]*\.)?(babypips\.com|fxstreet\.com|forexlive\.com|cmoney\.tw)\/|\/\/([^/]*\.)?pocket\.tw\/school\//i;  // 不能當來源的網站（quality.md #53）
const err = m => errors.push(m), warn = m => warns.push(m);
const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

const KEYS = ['takeaways', 'markets', 'macro', 'tw', 'ai', 'podcasts', 'calendar'];
const ITEMS = ['macro', 'tw', 'ai', 'podcasts'];
// 每區塊的則數範圍（以標題連結計：每則一個 16px 粗體標題）
const RANGE = weekly
  ? { macro: [0, 3], tw: [0, 3], ai: [0, 3], podcasts: [0, 5] }
  : { macro: [0, 3], tw: [0, 3], ai: [0, 3], podcasts: [0, 3] };
// 沒有則數下限的目標：寧願少發一則（docs/quality.md 第 25 條）。下限 1 只是防止整封信是空的
const TOTAL = weekly ? [1, 14] : [1, 12];
const EMPTY_LINE = /沒有夠重要的新消息/;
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
// 中文句尾不放句號（使用者 2026-12-19）：發信時 no_period 會拿掉，這裡提醒 routine 從寫的時候就不放
{ const ends = Object.values(j.sections || {}).map(v => String((v && v.html) || '')).join('').match(/。/g) || [];
  if (ends.length) warn(`有 ${ends.length} 個句號：中文不用「。」，句尾不加標點、中間分句用「，」或「；」（使用者 2026-12-19）`); }
const itemUrls = [];
let total = 0;
for (const k of ITEMS) {
  const h = j.sections?.[k]?.html || '';
  const n = (h.match(/<a\s[^>]*font-size:16px[^>]*>/g) || []).length;
  // 新聞類每則一行「對你的影響」，Podcast 每則一行「建議收聽」；舊的「值得點嗎」不再用
  const want = k === 'podcasts' ? '建議收聽：' : '對你的影響：';
  const m2 = (h.match(new RegExp(want, 'g')) || []).length;
  if (m2 !== n) err(`${k} 有 ${n} 則，但「${want}」有 ${m2} 行（每則都要一行）`);
  // 接下來看（2026-12-19 起，C 版）：新聞類每則最多一行、25 字內；沒寫只提醒
  if (k !== 'podcasts' && n) {
    const nx = [...h.matchAll(/接下來看：<\/b>([\s\S]*?)<\/div>/g)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
    if (nx.length > n) err(`${k} 有 ${n} 則，但「接下來看：」有 ${nx.length} 行（每則最多一行）`);
    else if (nx.length < n) warn(`${k} 有 ${n - nx.length} 則沒有「接下來看：」：推得出下一個日期或數據就寫上（信件 C 版會顯示）`);
    for (const t of nx) if (t.length > 30) warn(`${k} 的「接下來看」${t.length} 字，太長（25 字內）：${t}`);
  }
  if (/值得點嗎/.test(h)) err(`${k} 還有「值得點嗎」，已改成「${want}」`);
  total += n;
  const [lo, hi] = RANGE[k];
  if (n < lo || n > hi) err(`${k} 有 ${n} 則，應該 ${lo}–${hi} 則（只留最重要的）`);
  if (n === 0 && h && !EMPTY_LINE.test(h)) err(`${k} 沒有任何一則：真的沒有夠重要的內容，就只寫「今天這個主題沒有夠重要的新消息」那一行`);
  if (n > 0 && EMPTY_LINE.test(h)) err(`${k} 有 ${n} 則，卻又寫了「沒有夠重要的新消息」`);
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
    // 標題不要下過頭的結論（docs/quality.md 第 30 條）：還在調查、只是報導的事，標題不寫成定論
    const over = t.match(/確定|證實|坐實|完蛋|崩盤|暴跌|暴漲|狂飆|慘|末日|醜聞|下台|垮台/);
    if (over) warn(`${k} 的標題用了「${over[0]}」：官方已經證實才這樣寫，還在調查或只是報導就改成中性的說法（調查、風波、據報）：${t}`);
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

// 五分鐘讀得完（docs/quality.md 第 30 條）：市場表以外的文字約 2,000 字以內
{
  const n = strip(['takeaways', 'macro', 'tw', 'ai', 'podcasts', 'calendar'].map(k => j.sections?.[k]?.html || '').join(' ')).length;
  if (n > 2100) warn(`全信文字 ${n} 字，五分鐘讀不完（約 2,000 字內）：刪掉最不重要的一則，不要每則都縮一點`);
}

// 沒查證到的說法不寫進信裡（prompt.txt 第 4 節）：連「還沒查證」也不寫，整則拿掉
{
  const m = text.match(/(尚未|還沒|未經|未能|無法)(查證|證實|確認)|未證實|謠傳|網傳|小道消息/);
  if (m) err(`信裡有沒查證到的說法（「${m[0]}」）：查不到一手來源或原始報導就整則不放：${text.slice(Math.max(0, m.index - 25), m.index + 15)}`);
}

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
// 整體觀察（prompt.txt 第 3.4 節）：社群圖卡上的一句話。沒寫圖卡照樣做得出來（少一塊），所以只提醒
{
  const ob = String(j.observation || '').trim();
  if (!ob) warn('sections.json 沒有 observation（整體觀察）：社群圖卡會少這一塊');
  else {
    if ([...ob].length > 66) warn(`整體觀察 ${[...ob].length} 字，太長（60 字內）`);
    if (/。$/.test(ob)) warn('整體觀察結尾不加句號');
    if (/買進|賣出|加碼|減碼|逢低|進場|出場/.test(ob)) err('整體觀察不能給買賣建議：' + ob);
  }
}
// 3 件事（prompt.txt 第 3.4 節）：不是挑三則新聞。每件是「事實＋所以呢」，三件不同的事，前幾天講過的不重講
const bigrams = t => { const c = t.replace(/[^一-鿿A-Za-z0-9]/g, ''); const s = new Set(); for (let i = 0; i < c.length - 1; i++) s.add(c.slice(i, i + 2)); return s; };
const overlap = (a, b) => { const A = bigrams(a), B = bigrams(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };
{
  const tk = [...(j.sections?.takeaways?.html || '').matchAll(/<div style="margin:4px 0"><b>\d<\/b>([\s\S]*?)<\/div>/g)].map(m => strip(m[1].replace(/<a\s[\s\S]*?<\/a>/g, '')));
  if (tk.length !== 3) err(`takeaways 要剛好 3 件（目前 ${tk.length} 件）`);
  // 純文字版是 Threads、Facebook、Instagram、Telegram、LINE 卡片、社群圖卡的來源（tool/takeaways.js）
  // 2026-11-19 寫成「今日重點\n1　…來源 →」，圖卡沒做成、貼文第 1 件變成標題
  const tt = String(j.text?.takeaways || '').split('\n').map(s => s.trim()).filter(Boolean);
  if (tt.filter(l => /^\d\. \S/.test(l)).length !== 3 || tt.some(l => /^(今日重點|本週重點)$/.test(l) || /來源\s*→/.test(l)))
    err('text.takeaways 要剛好 3 行「1. 事實；說明。 網址」：不放區塊標題、不寫「來源 →」、編號用「1. 」（半形句點＋空白）');
  for (const t of tk) {
    if (t.length > 58) warn(`3 件事這一件 ${t.length} 字，太長（50 字內）：${t.slice(0, 25)}…`);
    // 「所以呢」：太短或只有一個子句的，多半只講了事實
    if (t.length < 24 || !/[，；：]/.test(t)) warn(`3 件事這一件只有事實，沒有「所以呢」（為什麼重要、可能的影響）：${t}`);
  }
  // summary.json 的 headline 會放上網站首頁、分享預覽和 PDF 首頁：不能有內部備註或沒查證的說法
  try {
    const hl = String(read('summary.json').headline || '');
    if (/(尚未|還沒|未經|未能|無法)(查證|證實|確認)|未證實|謠傳|網傳/.test(hl)) err('summary.json 的 headline 有沒查證到的說法：這一句會放上網站首頁，備註寫在 notes');
    else if (hl.length > 60) warn(`summary.json 的 headline ${hl.length} 字，太長（40 字內）：這一句會放上網站首頁`);
    // 頭條對照（2026-12-19 起）：日經亞洲、中央社兩家的頭條（node tool/headlines.js），記在 leads（路透、FT、華爾街日報首頁打不開，2026-12-28 起不開）
    if (date >= '2026-12-20' && !weekly) {
      const leads = read('summary.json').leads;
      const got = Array.isArray(leads) ? leads.filter(x => x && Array.isArray(x.top) && x.top.length) : [];
      if (got.length < 2) warn(`summary.json 的 leads 只有 ${got.length} 家：要對照日經亞洲、中央社兩家的頭條（node tool/headlines.js，抓不到就寫「打不開」），確定沒漏掉大家都在報的事`);
    }
  } catch (e) {}
  let ev = null;
  try { ev = read('summary.json').takeaway_events; } catch (e) {}
  if (!Array.isArray(ev) || ev.length !== 3 || ev.some(e => !e)) err('summary.json 要有 takeaway_events：依序寫 3 件事各自的事件名');
  else {
    const u = new Set(ev).size;
    if (u === 1) err(`3 件事都是同一個事件（${ev[0]}）：要是三件不同的事，同一個事件最多佔兩件`);
    else if (u === 2) warn(`3 件事有兩件是同一個事件（${ev.join('、')}）：確定第二件講的是不同層次（例如接下來哪天有答案），不是另一個數字`);
  }
  if (!weekly) {
    const issuesDir = path.dirname(path.resolve(dir));
    for (const d of fs.readdirSync(issuesDir).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < date).sort().slice(-3)) {
      let old = [];
      try { old = JSON.parse(fs.readFileSync(path.join(issuesDir, d, 'summary.json'), 'utf8')).takeaways || []; } catch (e) {}
      for (const t of tk) for (const o of old) if (overlap(t, o) > 0.6) warn(`3 件事和 ${d} 的幾乎一樣，沒有新進展就不要重講：${t.slice(0, 25)}…`);
    }
  }
}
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
  // 篩選與查證紀錄（prompt.txt 第 2、4 節）。週日沿用平日的則，不重查
  if (!weekly) {
    const byUrl = new Map((src.items || []).map(i => [i.url, i]));
    const events = new Map();
    const day = s => Date.parse(s + 'T00:00:00Z');
    for (const [k, u] of itemUrls) {
      const it = byUrl.get(u); if (!it) continue;
      const pod = k === 'podcasts';
      const name = `${k}「${String(it.title || '').slice(0, 14)}」`;
      if (!it.event) err(`${name} 在 sources.json 沒有 event（事件短名）`);
      if (!it.why || String(it.why).length < 6) err(`${name} 在 sources.json 沒有 why（為什麼值得佔讀者的時間）；寫不出來就不該放這則`);
      if (it.event) {
        const key = (pod ? 'p|' : 'n|') + it.event;
        if (events.has(key)) err(`同一個事件「${it.event}」放了兩${pod ? '集 Podcast' : '則新聞'}（${events.get(key)}、${name}）：只留最好的一${pod ? '集' : '則'}`);
        events.set(key, name);
      }
      if (pod) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(it.published || '')) err(`${name} 在 sources.json 沒有 published（原文發布日 YYYY-MM-DD）`);
      else {
        const age = Math.round((day(date) - day(it.published)) / 86400000);
        const max = new Date(day(date)).getUTCDay() === 1 ? 4 : 2; // 台北早上看的是前一天（美國時間再早一天）；週一可以回溯到上週五
        if (age < 0) err(`${name} 的 published（${it.published}）比今天還晚`);
        else if (/新聞|官方/.test(it.type || '') && age > max) err(`${name} 是 ${age} 天前（${it.published}）的${it.type}，太舊了：只放過去 24 小時的事，或改找這件事的新進展`);
        else if (age > 7) warn(`${name} 是 ${age} 天前發布的，確定到今天還成立嗎`);
      }
      // 不能當來源的網站（使用者 2026-12-19：有水準的國際財經）：散戶教學站、券商投顧的教學或行銷文
      if (LOW_SRC.test(String(it.url || ''))) err(`${name} 的來源（${String(it.url).replace(/^https?:\/\//, '').split('/')[0]}）是散戶教學或券商行銷網站，不能當來源：改找一手（官方、公司）或原始報導（路透、彭博、FT、華爾街日報、日經、中央社等）`);
      if (!['一手', '原始報導', '轉述'].includes(it.tier)) err(`${name} 在 sources.json 的 tier 要是「一手」「原始報導」或「轉述」`);
      else if (it.tier === '轉述') {
        // 轉述來源：那一則的內文要寫「據 X 報導」，而且沒有第二個來源就不能當 3 件事的來源
        const h = j.sections[k].html, at = h.indexOf(u), end = h.indexOf('<div style="margin:12px 0 20px">', at);
        if (!/據[^，。]{1,14}(報導|指出|的說法)|據報/.test(strip(h.slice(at, end < 0 ? undefined : end)))) err(`${name} 的來源是轉述，摘要要寫「據 X 報導」（X 是原始媒體）`);
        if ((j.sections?.takeaways?.html || '').includes(u) && !it.confirm) err(`${name} 只有轉述來源，不能放進 3 件事：找到原始報導或官方文件（記在 confirm），或換一件事`);
      }
    }
  }
} catch (e) { err('sources.json 讀不到或不是合法 JSON'); }

for (const w of warns) console.log('WARN  ' + w);
for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `不通過：${errors.length} 個 ERROR` : `通過（${total} 則${warns.length ? `，${warns.length} 個 WARN` : ''}）`);
process.exit(errors.length ? 1 : 0);
