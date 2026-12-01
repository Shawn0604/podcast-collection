// 檢查每日短影音稿 issues/日期/short.json（routine 推之前跑；short.yml 產生影片前也會再跑一次）。
// 用法：node tool/check_short.js issues/2026-11-18（中文）、node tool/check_short.js issues/2026-11-18/en（英文版，"lang": "en"）；--no-repeat＝不檢查撞題（short.yml 複查用）
// 擋下來（exit 1）：格式錯、太長太短、出現 AI 套路句、畫面或旁白裡的數字在最近 7 天的日報找不到（也沒寫在 derived 說明怎麼算的）、
// 和當天的中文版或前兩天的短影音撞題（見 repeats）。
// 格式與寫稿規則見 docs/shorts.md，範例 routine/short-example.json。
'use strict';
const fs = require('fs');
const path = require('path');

const TYPES = ['hook', 'chart', 'bignumber', 'cards', 'chain', 'takeaway', 'cta'];
// v4 版型（"style": "v4"，使用者 2026-11-27）：多了 grid、flow、quote、say，結尾是 question（故事的問題＋固定的道別句），不用 cta
const TYPES4 = ['hook', 'chart', 'bignumber', 'cards', 'chain', 'grid', 'flow', 'quote', 'say', 'question'];
const BYE = { zh: '想每天收到，連結在貼文下方，明天見。', en: 'The free signup link is below. See you tomorrow.' };
// 成長計畫的寫稿實驗（G-2026-11-28-6，playbook 測試中時）可以用的另一句；實驗結束後採用就換掉 BYE、不採用就拿掉
const BYE_ALT = { zh: ['連結在下方，加 LINE 每天早上收到，明天見。'], en: [] };
const STRIP = /[\s，。；：、？！,.%「」]/g;
// AI 套路句（docs/shorts.md「寫稿原則」）：只檢查旁白
const BANNED = [
  [/不是[^，。；？]{1,14}[，,]?\s*(而)?是/, '「不是 X，而是 Y」對比句'],
  [/問題(就)?出在[^，。]{0,10}[：:]/, '「問題出在……：」先下標題再冒號'],
  [/簡單(來)?說|總(而言)?之|值得注意的是|有[兩三]件事/, '套路轉折詞'],
  [/——|—/, '破折號'],
];
const LIMITS = { scenes: [5, 8], chars: [140, 172], line: 24 };  // 2026-11-28：字幕放大、旁白放慢，一句短一點、總字數少一點，影片才不會超過 55 秒；2026-11-30：184 字做出 60.3 秒、超過 58 秒上限，上限改 172（2026-11-30 那支沒補發）
// 英文版：算字數（words）。Kokoro af_heart 每秒約 2.9 字，140 字約 48 秒（加上場間停頓約 52 秒）
// 旁白會被念出來（字幕也是同一句）：寫成要念的字。2026-12-01 樣片把「11/23」念成「11 斜線 23」，使用者：誰會這樣說
const SPEAK = [
  [/\d\s*\/\s*\d/, '會念成「斜線」（日期寫「11 月 23 日」，分數寫「三分之一」）'],
  [/[~～→＋＝=＆]|(?<![A-Za-z])&(?![A-Za-z])|(?<![\w%])\+(?=\d)/, '會念出符號（寫成要念的字：到、加、等於、漲）'],
];
const SPEAK_EN = [
  [/\b\d{1,2}\/\d{1,2}\b/, 'read aloud as "slash" (write "November 23")'],
  [/[~→=]|(?<![A-Za-z])&(?![A-Za-z])/, 'symbol read aloud (write the word)'],
];
const LIMITS_EN = { words: [100, 140], line: 20 };
const BANNED_EN = [
  [/\bit'?s not (just )?[^,.;?]{1,30}[,;]\s*(it'?s|but)\b/i, '"It\'s not X, it\'s Y" contrast'],
  [/\b(in short|in a nutshell|simply put|to sum up|let'?s dive|here'?s the thing|two things|three things|it'?s worth noting)\b/i, 'stock AI phrase'],
  [/—| - /, 'dash'],
];
// 第二句 2026-11-27 起改成「連結在貼文下方」（Facebook、Threads 的說明文字和 Facebook 留言都有訂閱連結）；之前寫好的稿子用舊句子也照樣通過
const CTA_EN = ['FiveMinute Daily. One story, made simple, every morning.', "The free signup link is below. See you tomorrow."];
const CTA_EN_OLD = ['FiveMinute Daily. One story, made simple, every morning.', "The link's in the bio. See you tomorrow."];
// 英文版畫面上限（字元數；大標題太寬會自動縮字）。2026-11-23 英文樣板都在範圍內
const clen = s => String(s || '').replace(/\*/g, '').length;
const FIT_EN = {
  hook: s => [(String(s.title || '').split('\n').length > 3) && 'title max 3 lines (\\n)', String(s.title || '').split('\n').some(l => clen(l) > 20) && 'title lines max 20 characters', (s.chips || []).length > 2 && 'chips max 2'],
  chart: s => [(s.points || []).length > 4 && 'points max 4', (s.points || []).some(p => clen(p.label) > 12) && 'point label max 12 characters', s.total && clen(s.kicker) + clen(s.total.label) + clen(s.total.value) > 36 && 'kicker + total max 36 characters', s.badge && clen(s.badge.text) > 18 && 'badge text max 18 characters'],
  bignumber: s => [clen(s.value) + clen(s.unit) > 11 && 'value + unit max 11 characters', (s.bars || []).length > 3 && 'bars max 3', (s.bars || []).some(b => !(Number(b.value) >= 0)) && 'bar value must be a number 0 or more'],
  cards: s => [(s.cards || []).length > 2 && 'cards max 2', (s.cards || []).some(c => clen(c.title) > 30) && 'card title max 30 characters', (s.cards || []).some(c => clen(c.sub) > 50) && 'card sub max 50 characters'],
  chain: s => [(s.nodes || []).length > 3 && 'nodes max 3', (s.nodes || []).some(n => clen(n.title) > 18) && 'node title max 18 characters', (s.nodes || []).some(n => clen(n.link) > 28 || clen(n.sub) > 28) && 'node link/sub max 28 characters'],
  takeaway: s => [(s.points || []).length > 2 && 'points max 2', (s.points || []).some(p => clen(p.title) > 18 || clen(p.sub) > 34) && 'point title max 18, sub max 34 characters', ((s.card || {}).bullets || []).length > 2 && 'bullets max 2', ((s.card || {}).bullets || []).some(b => clen(b) > 50) && 'bullet max 50 characters'],
};
// v4 畫面上限（2026-11-27 樣片 1080×1920 實測；中文字數／英文字元數）
const lines2 = (s, n, max, L) => String(s || '').split('\n').length > n || String(s || '').split('\n').some(l => L(l) > max);
const fit4 = (L, m) => ({
  hook: s => [lines2(s.title, 2, 9 * m, L) && 'title 最多 2 行、每行 ' + 9 * m + ' 字', (s.chips || []).length > 2 && 'chips 最多 2 個',
    (s.chips || []).some(c => L(c.label) > 6 * m || L(c.text) > 6 * m || L(c.sub) > 10 * m) && 'chip 的 label、text ' + 6 * m + ' 字內，sub ' + 10 * m + ' 字內'],
  grid: s => [!(Number(s.count) >= 2 && Number(s.count) <= 12) && 'count 要 2–12', L(s.title) > 12 * m && 'title ' + 12 * m + ' 字內', L(s.note) > 14 * m && 'note ' + 14 * m + ' 字內',
    L(s.mark) > 2 * m && 'mark ' + 2 * m + ' 字內', (s.labels || []).some(x => L(x) > 4 * m) && 'labels 每個 ' + 4 * m + ' 字內'],
  flow: s => [!(s.center && s.from && s.to) && '要有 center、from、to', [s.center, s.from, s.to].some(x => x && (L(x.title) > 7 * m || L(x.sub) > 10 * m)) && 'title ' + 7 * m + ' 字內、sub ' + 10 * m + ' 字內',
    [s.from, s.to].some(x => x && L(x.label) > 6 * m) && 'label ' + 6 * m + ' 字內'],
  quote: s => [!s.hl && '要有 hl（標亮的那句）', L(s.title) > 12 * m && 'title ' + 12 * m + ' 字內', L(s.from) > 30 * m && 'from ' + 30 * m + ' 字內', L(s.hl) > 30 * m && 'hl ' + 30 * m + ' 字內', L(s.note) > 18 * m && 'note ' + 18 * m + ' 字內'],
  say: s => [!s.title && '要有 title', lines2(s.title, 2, 12 * m, L) && 'title 最多 2 行、每行 ' + 12 * m + ' 字', L(s.sub) > 30 * m && 'sub ' + 30 * m + ' 字內',
    (s.points || []).length > 2 && 'points 最多 2 個', (s.points || []).some(p => L(p.label) > 4 * m || L(p.text) > 8 * m) && 'point 的 label ' + 4 * m + '、text ' + 8 * m + ' 字內'],
  question: s => [!s.question && '要有 question', lines2(s.question, 2, 11 * m, L) && 'question 最多 2 行、每行 ' + 11 * m + ' 字'],
});
// v5（使用者 2026-12-01：一支講一件事、每場一張真實照片，見 docs/shorts.md「v5 版型」）
const TYPES5 = ['photo'];
const LIMITS5 = { chars: [120, 160] };  // 約 40–50 秒
const BYE5 = '想每天收到，加 LINE 好友，明天見。';
const fit5 = s => [
  !(s.image && (s.image.q || s.image.wiki || s.image.file)) && '要寫 image（q 搜尋關鍵字、wiki 英文維基條目或 file 檔名，英文）',
  s.image && [s.image.q, s.image.wiki, ...(s.image.alt || [])].some(x => x && /[　-〿㐀-鿿＀-￯]/.test(x)) && 'image 的關鍵字要用英文',
  !s.question && !String(s.label || '').trim() && '要寫 label（照片左下角：這是誰、哪裡，例如「黃仁勳｜輝達執行長」）',
  len(s.label) > 22 && 'label 22 字內',
  s.stat && (len(s.stat.text) > 6 || len(s.stat.sub) > 14) && 'stat 的 text 6 字內、sub 14 字內',
  s.question && lines2(s.question, 2, 11, len) && 'question 最多 2 行、每行 11 字',
];
const words = s => (String(s).match(/[A-Za-z0-9$%][A-Za-z0-9$%'’.,:–-]*/g) || []).length;
// 畫面放得下的上限（2026-11-21 壓力測試：超過會壓到字幕或擠成一團）。範例 routine/short-example.json 都在範圍內
const len = s => String(s || '').replace(/[*\s]/g, '').length;
const FIT = {
  hook: s => [(String(s.title || '').split('\n').length > 3) && 'title 最多 3 行（用 \\n 換行）', String(s.title || '').split('\n').some(l => len(l) > 9) && 'title 每行 9 字內', (s.chips || []).length > 2 && 'chips 最多 2 個'],
  chart: s => [(s.points || []).length > 4 && 'points 最多 4 個', (s.points || []).some(p => len(p.label) > 8) && 'points 的 label 8 字內', s.total && len(s.kicker) + len(s.total.label) + len(s.total.value) > 20 && 'kicker 加 total 太長（合計 20 字內），會疊在一起', s.badge && len(s.badge.text) > 10 && 'badge 的 text 10 字內'],
  bignumber: s => [len(s.value) + len(s.unit) > 11 && 'value 加 unit 11 字內', (s.bars || []).length > 3 && 'bars 最多 3 條', (s.bars || []).some(b => !(Number(b.value) >= 0)) && 'bars 的 value 要是 0 以上的數字'],
  cards: s => [(s.cards || []).length > 2 && 'cards 最多 2 張', (s.cards || []).some(c => len(c.title) > 13) && '卡片 title 13 字內', (s.cards || []).some(c => len(c.sub) > 26) && '卡片 sub 26 字內'],
  chain: s => [(s.nodes || []).length > 3 && 'nodes 最多 3 個', (s.nodes || []).some(n => len(n.title) > 8) && 'node 的 title 8 字內', (s.nodes || []).some(n => len(n.link) > 14 || len(n.sub) > 14) && 'node 的 link、sub 14 字內'],
  takeaway: s => [(s.points || []).length > 2 && 'points 最多 2 個', (s.points || []).some(p => len(p.title) > 10 || len(p.sub) > 18) && 'point 的 title 10 字內、sub 18 字內', ((s.card || {}).bullets || []).length > 2 && 'card 的 bullets 最多 2 條', ((s.card || {}).bullets || []).some(b => len(b) > 18) && 'bullet 18 字內'],
};

function numbersIn(s) {
  // 數字（含千分位、小數、%）；不算日期（11/16、2026-11-18）、年份、12 以下的整數（「第 2 季」「3 件事」這類）
  // 英文日期（Nov 25、Dec 8–9）也不算
  s = String(s).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? \d{1,2}(\s*[–-]\s*\d{1,2})?\b/g, ' ')
    .replace(/\d{4}-\d{2}(-\d{2})?/g, ' ').replace(/\d{1,2}\/\d{1,2}/g, ' ').replace(/\d{1,2}\s*月\s*\d{1,2}\s*[日號]?/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ');
  const out = [];
  for (const m of s.matchAll(/\d[\d,]*(\.\d+)?\s*%?/g)) {
    const raw = m[0].replace(/\s/g, '');
    const pct = raw.endsWith('%');
    const v = raw.replace(/[,%]/g, '');
    if (!pct && /^\d+$/.test(v) && (Number(v) <= 12 || (/^(19|20)\d\d$/.test(v) && !raw.includes(',')))) continue;
    out.push(v + (pct ? '%' : ''));
  }
  return out;
}

function check(dir, opts) {
  opts = opts || {};
  const errors = [], warns = [];
  const file = path.join(dir, 'short.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return { errors: ['讀不到或不是合法 JSON：' + file + '（' + e.message + '）'], warns }; }
  const en = j.lang === 'en';
  const inEn = path.basename(path.resolve(dir)) === 'en';
  if (en !== inEn) errors.push(en ? '"lang": "en" 的稿子要放在 issues/日期/en/short.json' : 'issues/日期/en/short.json 要寫 "lang": "en"');
  const folder = path.basename(inEn ? path.dirname(path.resolve(dir)) : path.resolve(dir));
  if (j.date !== folder) errors.push('date 是 ' + j.date + '，但資料夾是 ' + folder);
  if (en ? (!j.title || String(j.title).length > 90) : (!j.title || String(j.title).length > 40)) errors.push(en ? 'title is required, max 90 characters (post title)' : 'title 要有，40 字以內（貼文標題用）');
  if (en) (function cjk(x, key) {
    if (x == null) return;
    if (typeof x === 'object') return Object.keys(x).forEach(k => cjk(x[k], k));
    if (/[　-〿㐀-鿿＀-￯]/.test(String(x))) errors.push('英文版不能有中文字或全形標點（' + key + '）：' + String(x).slice(0, 40));
  })(j, 'short.json');
  const sc = Array.isArray(j.scenes) ? j.scenes : [];
  if (sc.length < LIMITS.scenes[0] || sc.length > LIMITS.scenes[1]) errors.push('scenes 要 ' + LIMITS.scenes.join('–') + ' 場，現在 ' + sc.length);
  const v5 = j.style === 'v5';
  const v4 = j.style === 'v4' || v5;  // v5 沿用 v4 的 topic、問句結尾
  if (j.style && !v4) errors.push('style 只能是 "v4" 或 "v5"（不寫＝舊版）');
  if (v5 && en) errors.push('v5 is Chinese only for now; use "style": "v4" for the English short');
  if (v4 && (!j.topic || len(j.topic) > (en ? 34 : 18))) errors.push(en ? 'topic is required for v4, max 34 characters (the fixed bar at the top)' : 'v4 要寫 topic（畫面上方固定的主題列），18 字內');
  if (sc.length && !v5 && sc[0].type !== 'hook') errors.push('第一場要是 hook');
  const last = sc[sc.length - 1] || {};
  if (sc.length && v5 && !last.question) errors.push('v5 的最後一場要寫 question（故事的問題）');
  else if (sc.length && !v5 && last.type !== (v4 ? 'question' : 'cta')) errors.push(v4 ? 'v4 的最後一場要是 question' : '最後一場要是 cta');
  let chars = 0;
  if (v4 && sc.length && ![BYE[en ? 'en' : 'zh'], ...BYE_ALT[en ? 'en' : 'zh'], ...(v5 ? [BYE5] : [])].includes((last.lines || []).slice(-1)[0])) errors.push((en ? 'last line of the question scene must be exactly: ' : 'question 的最後一句固定是：') + (v5 ? BYE5 : BYE[en ? 'en' : 'zh']));
  if (!v4 && en && sc.length && ![CTA_EN, CTA_EN_OLD].some(c => JSON.stringify(sc[sc.length - 1].lines) === JSON.stringify(c))) errors.push('cta lines must be exactly: ' + CTA_EN.join(' / '));
  sc.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 場（' + s.type + '）';
    const T = v5 ? TYPES5 : v4 ? TYPES4 : TYPES;
    if (!T.includes(s.type)) errors.push(at + '：type 只能是 ' + T.join('、'));
    const lines = Array.isArray(s.lines) ? s.lines : [];
    if (lines.length < 1 || lines.length > 3) errors.push(at + '：lines 要 1–3 句');
    lines.forEach(l => {
      if (en) {
        const w = words(l);
        chars += w;
        if (w > LIMITS_EN.line) errors.push(at + ': line too long (' + w + ' words, max ' + LIMITS_EN.line + '): ' + l);
        for (const [re, why] of BANNED_EN) if (re.test(l)) errors.push(at + ': ' + why + ': ' + l);
        for (const [re, why] of SPEAK_EN) if (re.test(l)) errors.push(at + ': narration ' + why + ': ' + l);
        return;
      }
      const n = String(l).replace(STRIP, '').length;
      chars += n;
      if (n > LIMITS.line) errors.push(at + '：這句太長（' + n + ' 字，上限 ' + LIMITS.line + '）：' + l);
      for (const [re, why] of BANNED) if (re.test(l)) errors.push(at + '：' + why + '：' + l);
      for (const [re, why] of SPEAK) if (re.test(l)) errors.push(at + '：旁白' + why + '：' + l);
    });
    if (s.type !== 'cta' && s.type !== 'question' && !s.question && !String(s.source || '').trim()) errors.push(at + '：要寫 source（畫面下方的資料出處）');
    // 出現時機 at 不能超過句數
    const ats = [s.at, ...(s.chips || []), ...(s.points || []), ...(s.cards || []), ...(s.nodes || []), ...(s.bars || []), s.badge, s.total, s.card, s.from, s.to, s.note_at, s.stat]
      .map(x => x && typeof x === 'object' ? x.at : x).filter(x => x != null);
    if (ats.some(a => !Number.isInteger(Number(a)) || Number(a) < 0 || Number(a) >= lines.length)) errors.push(at + '：at（第幾句出現）要是 0 到 ' + (lines.length - 1));
    const fit = Object.assign({}, en ? FIT_EN : FIT, v4 ? fit4(en ? clen : len, en ? 2.2 : 1) : {});
    if (fit[s.type]) fit[s.type](s).filter(Boolean).forEach(m => errors.push(at + '：畫面放不下：' + m));
    if (v5) fit5(s).filter(Boolean).forEach(m => errors.push(at + '：' + m));
    if (s.type === 'chart' && (!Array.isArray(s.points) || s.points.length < 2 || s.points.some(p => !Number.isFinite(Number(p.value))))) errors.push(at + '：chart 要有 2 個以上 points，value 是數字');
    if (s.type === 'bignumber' && !s.value) errors.push(at + '：bignumber 要有 value');
    if (s.type === 'cards' && !(s.cards || []).length) errors.push(at + '：cards 要有卡片');
    if (s.type === 'chain' && (s.nodes || []).length < 2) errors.push(at + '：chain 要 2 個以上 nodes');
  });
  if (en) { if (chars < LIMITS_EN.words[0] || chars > LIMITS_EN.words[1]) errors.push('narration is ' + chars + ' words, needs ' + LIMITS_EN.words.join('–') + ' (af_heart about 40–52 seconds)'); }
  else if (v5 && (chars < LIMITS5.chars[0] || chars > LIMITS5.chars[1])) errors.push('旁白總共 ' + chars + ' 字，v5 要 ' + LIMITS5.chars.join('–') + ' 字（約 40–50 秒）');
  else if (!v5 && (chars < LIMITS.chars[0] || chars > LIMITS.chars[1])) errors.push('旁白總共 ' + chars + ' 字，要 ' + LIMITS.chars.join('–') + ' 字（放慢後的 Leda 約 46–57 秒）');

  // 數字查證：畫面與旁白的每個數字，都要在最近 7 天的日報（sections、summary、sources；英文版也查 en/ 底下的）出現過，或寫在 derived 說明怎麼算的
  const issues = path.dirname(inEn ? path.dirname(path.resolve(dir)) : path.resolve(dir));
  const days = fs.readdirSync(issues).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= folder).sort().slice(-7);
  let corpus = '';
  // 英文地區版（en-asia／en-europe／en-americas，2026-11-25 起；英文短影音從美洲版挑故事）也算
  for (const d of days) for (const f of ['sections.json', 'summary.json', 'sources.json', 'en/sections.json', 'en/summary.json']
    .concat(...['asia', 'europe', 'americas'].map(r => ['en-' + r + '/sections.json', 'en-' + r + '/summary.json', 'en-' + r + '/sources.json']))) {
    const p = path.join(issues, d, f);
    if (fs.existsSync(p)) corpus += fs.readFileSync(p, 'utf8') + '\n';
  }
  const known = new Set(numbersIn(corpus));
  for (const d of j.derived || []) {
    if (!d || !d.value || !String(d.how || '').trim()) { errors.push('derived 每一項要有 value 和 how（怎麼算出來的）'); continue; }
    numbersIn(d.value).forEach(v => known.add(v));
    if (!numbersIn(d.value).length) known.add(String(d.value));
  }
  const SKIP = new Set(['lines_source', 'source', 'tag', 'kicker', 'label', 'at', 'type', 'theme', 'date', 'how', 'derived', 'image']);
  const seen = new Set();
  (function walk(x, key) {
    if (x == null || SKIP.has(key)) return;
    if (Array.isArray(x)) return x.forEach(v => walk(v, key));
    if (typeof x === 'object') return Object.keys(x).forEach(k => walk(x[k], k));
    for (const v of numbersIn(String(x))) {
      const bare = v.replace('%', '');
      if (known.has(v) || (!v.endsWith('%') && known.has(bare))) continue;
      if (!seen.has(v)) { seen.add(v); errors.push('數字 ' + v + ' 在最近 7 天的日報找不到，也沒有寫在 derived（出現在 ' + key + '）'); }
    }
  })(j.scenes, 'scenes');
  if (j.title) for (const v of numbersIn(j.title)) if (!known.has(v) && !known.has(v.replace('%', ''))) errors.push('標題的數字 ' + v + ' 查不到來源，也沒有寫在 derived');
  postText(j, en, known).forEach(([lvl, m]) => (lvl === 'warn' ? warns : errors).push(m));
  // 撞題只在寫稿時擋（routine）；short.yml 產生影片前的複查帶 --no-repeat，已經推上來的稿子照樣做成影片、照樣發（無論如何都要發文）
  if (!opts.noRepeat) repeats(j, issues, folder, en).forEach(m => errors.push(m));
  return { errors, warns, chars, en };
}

// 貼文說明文字（使用者 2026-11-27，學「晶思 Chip Think」：說明文字是一篇小短文，有日期、來源，最後問觀眾一句；不放連結）
// caption：中文 150–320 字、英文 50–110 words；最後一句是問句；不能有網址；每行結尾不加句號（品質準則第 22 條）；套路句和數字查證同旁白
// tags：2–4 個主題標籤（不含 #，品牌標籤 #早上五分鐘／#FiveMinuteDaily 由 short_post.js 自動加）
// 沒寫 caption 只提醒（舊稿子、補發照樣過，發文改用舊格式）；寫了但不合規就擋
// 標題：用兩個具體事實的反差寫成陳述句，「……為什麼……？」只提醒
function postText(j, en, known) {
  const out = [], c = j.caption;
  const t = String(j.title || '');
  if (en ? /^why\b/i.test(t) || /\bwhy\b.*\?$/i.test(t) : /為什麼.*？$/.test(t)) out.push(['warn', en ? 'title: prefer two concrete facts with a twist as a statement over a "Why …?" question (docs/shorts.md)' : '標題：建議寫成兩個具體事實的反差（陳述句），少用「……為什麼……？」（docs/shorts.md）']);
  if (c == null || c === '') { out.push(['warn', en ? 'no caption: the post uses the old format (title only; docs/shorts.md)' : '沒有 caption：貼文會改用舊格式（刊頭＋標題），見 docs/shorts.md「選題、標題、貼文說明文字」']); return out; }
  const s = String(c).trim(), err = m => out.push(['err', m]);
  if (en) {
    const w = words(s);
    if (w < 50 || w > 110) err('caption is ' + w + ' words, needs 50–110');
    if (!/\?\s*$/.test(s)) err('caption must end with a question to the viewer');
    for (const [re, why] of BANNED_EN) if (re.test(s)) err('caption: ' + why);
  } else {
    const n = s.replace(STRIP, '').length;
    if (n < 150 || n > 320) err('caption 是 ' + n + ' 字，要 150–320 字');
    if (!/[？?]\s*$/.test(s)) err('caption 最後一句要問觀眾（以「？」結尾）');
    if (/。\s*(\n|$)/.test(s)) err('caption 每行結尾不加句號（品質準則第 22 條）');
    for (const [re, why] of BANNED) if (re.test(s)) err('caption：' + why);
  }
  if (/https?:\/\/|www\.|\.today\b|\.com\b/i.test(s)) err(en ? 'caption must not contain links (the signup link goes in the Facebook comment)' : 'caption 不能放連結（訂閱連結放在 Facebook 留言）');
  if (/#/.test(s)) err(en ? 'caption: put hashtags in "tags", not in the text' : 'caption 裡不要寫 #標籤，放在 tags');
  for (const v of numbersIn(s)) if (!known.has(v) && !known.has(v.replace('%', ''))) err((en ? 'caption number ' : 'caption 的數字 ') + v + (en ? ' not found in the last 7 days of issues or derived' : ' 在最近 7 天的日報找不到，也沒有寫在 derived'));
  const tags = j.tags;
  if (!Array.isArray(tags) || tags.length < 2 || tags.length > 4 || tags.some(x => !/^[^\s#]{1,20}$/.test(String(x)))) err(en ? 'tags: 2–4 hashtags without "#" or spaces' : 'tags 要 2–4 個標籤（不含 #、不能有空白）');
  return out;
}

// 撞題（使用者 2026-11-27）：同一個粉專最近已經有一支講同一件事的影片，Facebook 幾乎不推送（11/23 中文版和同一天的英文版同一個故事：3 次觀看；
// 11/25 重講 11/24 的大漲：2 次）。用數字判斷是不是同一件事（100 以上的數字或百分比，日期、年份不算）：
// - 英文版對當天的中文版：開場的主要數字出現在中文版，或兩支共用 3 個以上數字 → 同一個故事，要從美洲版另挑一件
//   （11/20–11/27 實測：同一個故事共用 3–11 個，不同故事 0 個）
// - 中英文對前兩天任何一支（中英文都算）：標題或開場大標題的主要數字一樣 → 前幾天講過，沒有新進展就換一件。
//   隔天接著講後續（11/26 跌 1,927 點回顧前一天的大漲）會共用不少數字但表現正常，所以只比開場；其他交給寫稿規則（routine 6.6、6.7）
const big = v => v.endsWith('%') || Number(v) >= 100;
const headNums = s => [...new Set(numbersIn([s.title, ((s.scenes || [])[0] || {}).title].join(' ')).filter(big))];
const bodyNums = s => new Set(numbersIn(JSON.stringify((s.scenes || []).filter(x => x.type !== 'cta').map(x => Object.assign({}, x, { source: '', kicker: '' }))) + ' ' + s.title).filter(big));
function repeats(j, issues, folder, en) {
  const out = [], mine = headNums(j), mineAll = [...bodyNums(j)];
  const read = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
  for (let k = 0; k <= 2; k++) {
    const d = new Date(Date.parse(folder + 'T00:00:00Z') - k * 864e5).toISOString().slice(0, 10);
    for (const lang of ['zh', 'en']) {
      if (k === 0 && !(en && lang === 'zh')) continue; // 同一天只比英文版對中文版（中文版早上先寫，那時還沒有英文版）
      const o = read(path.join(issues, d, lang === 'en' ? 'en' : '', 'short.json'));
      if (!o || !Array.isArray(o.scenes)) continue;
      let same;
      if (k === 0) {
        const theirs = bodyNums(o), shared = mineAll.filter(v => theirs.has(v));
        same = mine.some(v => theirs.has(v)) || shared.length >= 3 ? shared : [];
      } else {
        const theirs = new Set(headNums(o));
        same = mine.filter(v => theirs.has(v));
      }
      if (!same.length) continue;
      out.push(k === 0
        ? 'same story as today\'s Chinese short (both use ' + same.join(', ') + '). Facebook barely shows a second video on the same story; pick another of the Americas edition\'s three things'
        : (en ? 'same headline number as the ' + d + ' ' + (lang === 'en' ? 'English' : 'Chinese') + ' short (' + same.join(', ') + '). Facebook barely shows repeats; pick another story, or lead with what is new'
          : '和 ' + d + ' 的' + (lang === 'en' ? '英文' : '中文') + '短影音開場是同一個數字（' + same.join('、') + '），Facebook 幾乎不推送重複的題目：沒有新進展就換一件；有新進展就用新的數字開場'));
    }
  }
  return out;
}

module.exports = { check, numbersIn };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('用法：node tool/check_short.js issues/日期'); process.exit(2); }
  const r = check(dir, { noRepeat: process.argv.includes('--no-repeat') });
  r.warns.forEach(w => console.log('注意：' + w));
  if (r.errors.length) { console.error('short.json 沒通過（' + r.errors.length + ' 項）：\n- ' + r.errors.join('\n- ')); process.exit(1); }
  console.log('short.json 通過檢查（旁白 ' + r.chars + (r.en ? ' words' : ' 字') + '）');
}
