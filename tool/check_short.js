// 檢查每日短影音稿 issues/日期/short.json（routine 推之前跑；short.yml 產生影片前也會再跑一次）。
// 用法：node tool/check_short.js issues/2026-11-18
// 擋下來（exit 1）：格式錯、太長太短、出現 AI 套路句、畫面或旁白裡的數字在最近 7 天的日報找不到（也沒寫在 derived 說明怎麼算的）。
// 格式與寫稿規則見 docs/shorts.md，範例 routine/short-example.json。
'use strict';
const fs = require('fs');
const path = require('path');

const TYPES = ['hook', 'chart', 'bignumber', 'cards', 'chain', 'takeaway', 'cta'];
const STRIP = /[\s，。；：、？！,.%「」]/g;
// AI 套路句（docs/shorts.md「寫稿原則」）：只檢查旁白
const BANNED = [
  [/不是[^，。；？]{1,14}[，,]?\s*(而)?是/, '「不是 X，而是 Y」對比句'],
  [/問題(就)?出在[^，。]{0,10}[：:]/, '「問題出在……：」先下標題再冒號'],
  [/簡單(來)?說|總(而言)?之|值得注意的是|有[兩三]件事/, '套路轉折詞'],
  [/——|—/, '破折號'],
];
const LIMITS = { scenes: [5, 8], chars: [150, 195], line: 26 };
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
  s = String(s).replace(/\d{4}-\d{2}(-\d{2})?/g, ' ').replace(/\d{1,2}\/\d{1,2}/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ');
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
  const folder = path.basename(path.resolve(dir));
  if (j.date !== folder) errors.push('date 是 ' + j.date + '，但資料夾是 ' + folder);
  if (!j.title || String(j.title).length > 40) errors.push('title 要有，40 字以內（貼文標題用）');
  const sc = Array.isArray(j.scenes) ? j.scenes : [];
  if (sc.length < LIMITS.scenes[0] || sc.length > LIMITS.scenes[1]) errors.push('scenes 要 ' + LIMITS.scenes.join('–') + ' 場，現在 ' + sc.length);
  if (sc.length && sc[0].type !== 'hook') errors.push('第一場要是 hook');
  if (sc.length && sc[sc.length - 1].type !== 'cta') errors.push('最後一場要是 cta');
  let chars = 0;
  sc.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 場（' + s.type + '）';
    if (!TYPES.includes(s.type)) errors.push(at + '：type 只能是 ' + TYPES.join('、'));
    const lines = Array.isArray(s.lines) ? s.lines : [];
    if (lines.length < 1 || lines.length > 3) errors.push(at + '：lines 要 1–3 句');
    lines.forEach(l => {
      const n = String(l).replace(STRIP, '').length;
      chars += n;
      if (n > LIMITS.line) errors.push(at + '：這句太長（' + n + ' 字，上限 ' + LIMITS.line + '）：' + l);
      for (const [re, why] of BANNED) if (re.test(l)) errors.push(at + '：' + why + '：' + l);
    });
    if (s.type !== 'cta' && !String(s.source || '').trim()) errors.push(at + '：要寫 source（畫面下方的資料出處）');
    // 出現時機 at 不能超過句數
    const ats = [s.at, ...(s.chips || []), ...(s.points || []), ...(s.cards || []), ...(s.nodes || []), ...(s.bars || []), s.badge, s.total, s.card]
      .map(x => x && typeof x === 'object' ? x.at : x).filter(x => x != null);
    if (ats.some(a => !Number.isInteger(Number(a)) || Number(a) < 0 || Number(a) >= lines.length)) errors.push(at + '：at（第幾句出現）要是 0 到 ' + (lines.length - 1));
    if (FIT[s.type]) FIT[s.type](s).filter(Boolean).forEach(m => errors.push(at + '：畫面放不下：' + m));
    if (s.type === 'chart' && (!Array.isArray(s.points) || s.points.length < 2 || s.points.some(p => !Number.isFinite(Number(p.value))))) errors.push(at + '：chart 要有 2 個以上 points，value 是數字');
    if (s.type === 'bignumber' && !s.value) errors.push(at + '：bignumber 要有 value');
    if (s.type === 'cards' && !(s.cards || []).length) errors.push(at + '：cards 要有卡片');
    if (s.type === 'chain' && (s.nodes || []).length < 2) errors.push(at + '：chain 要 2 個以上 nodes');
  });
  if (chars < LIMITS.chars[0] || chars > LIMITS.chars[1]) errors.push('旁白總共 ' + chars + ' 字，要 ' + LIMITS.chars.join('–') + ' 字（Leda 約 40–51 秒）');

  // 數字查證：畫面與旁白的每個數字，都要在最近 7 天的日報（sections、summary、sources）出現過，或寫在 derived 說明怎麼算的
  const issues = path.dirname(path.resolve(dir));
  const days = fs.readdirSync(issues).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= folder).sort().slice(-7);
  let corpus = '';
  for (const d of days) for (const f of ['sections.json', 'summary.json', 'sources.json']) {
    const p = path.join(issues, d, f);
    if (fs.existsSync(p)) corpus += fs.readFileSync(p, 'utf8') + '\n';
  }
  const known = new Set(numbersIn(corpus));
  for (const d of j.derived || []) {
    if (!d || !d.value || !String(d.how || '').trim()) { errors.push('derived 每一項要有 value 和 how（怎麼算出來的）'); continue; }
    numbersIn(d.value).forEach(v => known.add(v));
    if (!numbersIn(d.value).length) known.add(String(d.value));
  }
  const SKIP = new Set(['lines_source', 'source', 'tag', 'kicker', 'label', 'at', 'type', 'theme', 'date', 'how', 'derived']);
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
  return { errors, warns, chars };
}

module.exports = { check, numbersIn };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('用法：node tool/check_short.js issues/日期'); process.exit(2); }
  const r = check(dir);
  r.warns.forEach(w => console.log('注意：' + w));
  if (r.errors.length) { console.error('short.json 沒通過（' + r.errors.length + ' 項）：\n- ' + r.errors.join('\n- ')); process.exit(1); }
  console.log('short.json 通過檢查（旁白 ' + r.chars + ' 字）');
}
