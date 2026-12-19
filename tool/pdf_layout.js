// PDF 專用版型（tool/build_pdf.js 用）。以前 PDF 只是把 Email 印成手機尺寸；現在從 sections.json 重新排：
//   第 1 頁（首頁）：今日主題、今日重點（三件事）、市場數字（漲跌長條＋每列資料日）。中文版剛好一頁；
//     英文較長時市場表會接到下一頁，所以首頁後面不強制換頁（強制換頁會多出一張幾乎空白的頁）
//   內頁：各區塊。每則＝標題、摘要、「對你的影響」、來源列（類型・來源・發布日・來源等級）；
//         同一事件的 Podcast 併在那則新聞下面當「延伸收聽」，不再另外佔一則（需要 sources.json 的 event）
//   最後：接下來要看（時間軸）、怎麼讀這份日報（事實／報導／推論的寫法）
// 不改內容：文字全部來自 sections.json，這裡只決定怎麼排。解析不出來的區塊照原本的 HTML 放，不會漏。
// 單期網頁（tool/build_site.js）用同一套版面：webIssue() 回傳 <style>＋內容，樣式都限定在 .fmx 裡，不會影響網站其他地方。
// 手機尺寸（120mm × 213mm）不變：這份 PDF 主要是用 LINE 傳給家人，在手機上打開不用放大。
'use strict';
const np = require('./no_period');  // 中文句尾不放句號（使用者 2026-12-19）

const C = { ink: '#1F1B18', sub: '#6B625C', line: '#E6D9CE', claret: '#990F3D', salmon: '#FFF1E5', soft: '#F7F3EF' };
const T = {
  zh: {
    name: '早上五分鐘', theme: '今日主題', themeWeek: '本週主題', meta: (n, m) => n + ' 則・約 ' + m + ' 分鐘',
    date: (d, wd) => Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8, 10)) + ' 日　週' + wd,
    src: '來源', asof: '資料日', stale: '較舊', also: '同一件事，延伸收聽', listen: '收聽', read: '閱讀原文',
    report: '媒體報導・官方未證實', unver: '內含未經查證的說法', unverRe: /(還沒|尚未|未經|未能|無法)(查證|證實)|未證實/, primary: '一手來源', relay: '轉述', pub: '發布',
    how: '怎麼讀這份日報',
    howBody: '直接寫的句子是已經發生、查證過的事實。寫「據 X 報導」的是媒體報導，官方還沒有證實。寫「可能」「X 認為」的是推論。市場數字的來源寫在表格下方，每列標了資料日。',
    disclaimer: '資訊整理，不是買賣建議；摘要依各來源內容撰寫，細節以原文為準。', foot: d => '早上五分鐘　' + d,
    impact: /^(對你的影響|值得點嗎|建議收聽)[：:]?\s*$/, reportRe: /據[^，。；]{1,14}(報導|指出|的說法)|據報|傳出/,
  },
  en: {
    name: 'FiveMinute Daily', theme: "Today's story", themeWeek: 'This week', meta: (n, m) => n + ' items · about ' + m + ' min',
    date: d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    src: 'Source', asof: 'as of', stale: 'older', also: 'Same story, go deeper', listen: 'Listen', read: 'Read original',
    report: 'Media report · not officially confirmed', unver: 'Contains an unverified claim', unverRe: /(unverified|not (yet )?(been )?(verified|confirmed)|could(n't| not) (verify|confirm))/i, primary: 'Primary source', relay: 'Secondhand', pub: 'published',
    how: 'How to read this brief',
    howBody: 'Plain statements are verified facts. "X reports" marks a media report not yet officially confirmed. "May", "could" and "X expects" mark inference. The market table shows its source underneath; each row shows its data date.',
    disclaimer: 'For information only, not investment advice. Summaries follow each source; see the original for details.', foot: d => 'FiveMinute Daily　' + d,
    impact: /^(What it means for you|Worth clicking|Where to start)[:?]?\s*$/, reportRe: /\b(reports?|reported(ly)?|according to)\b/i,
  },
};

const NEXT_RE = /^(接下來看|What's next|Next)$/i;
const strip = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const host = u => { try { return new URL(u.replace(/&amp;/g, '&')).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- 解析 routine 寫的區塊 HTML（格式由 tool/check_digest.js 保證） ----------
function parseItems(html) {
  return String(html || '').split('<div style="margin:12px 0 20px">').slice(1).map(b => {
    const meta = (b.match(/<div style="font-size:12px;color:#666666">([\s\S]*?)<\/div>/) || [])[1];
    const a = b.match(/<a\s[^>]*href="([^"]+)"[^>]*font-size:16px[^>]*>([\s\S]*?)<\/a>/);
    const sum = (b.match(/<div style="margin:4px 0">([\s\S]*?)<\/div>/) || [])[1];
    // 標籤行：第一個是「對你的影響」或「建議收聽」；2026-12-19 起新聞可以多一行「接下來看」（C 版）
    const tips = [...b.matchAll(/<b style="color:#3F8F12">([\s\S]*?)<\/b>([\s\S]*?)<\/div>/g)].map(m => ({ label: strip(m[1]).replace(/[：:?]\s*$/, ''), text: strip(m[2]) }));
    const nx = tips.find(t => NEXT_RE.test(t.label)), tip = tips.find(t => !NEXT_RE.test(t.label));
    if (!a) return null;
    return { meta: strip(meta).split('｜').map(s => s.trim()).filter(Boolean), url: a[1], title: strip(a[2]), sum: strip(sum), label: tip ? tip.label : '', tip: tip ? tip.text : '', next: nx ? nx.text : '', nextLabel: nx ? nx.label : '' };
  });
}
function parseTakeaways(html) {
  const out = { items: [], notes: [] };
  for (const m of String(html || '').matchAll(/<div style="margin:4px 0">([\s\S]*?)<\/div>/g)) {
    const n = m[1].match(/^<b>(\d)<\/b>/), a = m[1].match(/<a\s[^>]*href="([^"]+)"/);
    if (n) out.items.push({ n: n[1], text: strip(m[1].replace(/^<b>\d<\/b>/, '').replace(/<a\s[\s\S]*?<\/a>/g, '')), url: a ? a[1] : '' });
    else out.notes.push(m[1]);
  }
  return out;
}
function parseCalendar(html) {
  return [...String(html || '').matchAll(/<div style="margin:6px 0">\s*<b>([\s\S]*?)<\/b>([\s\S]*?)<\/div>/g)].map(m => {
    const a = m[2].match(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    return { when: strip(m[1]), text: strip(m[2].replace(/<a\s[\s\S]*?<\/a>/g, '')), url: a ? a[1] : '', link: a ? strip(a[2]).replace(/\s*→\s*$/, '') : '' };
  });
}
function parseMarkets(html) {
  const table = (String(html || '').match(/<table[\s\S]*?<\/table>/) || [])[0];
  if (!table) return null;
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(r => [...r[1].matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(c => ({ text: strip(c[2]), color: (c[1].match(/color:(#[0-9A-Fa-f]{6})/) || [])[1] || '' })));
  if (rows.length < 2 || rows[0].length < 3) return null;
  const rest = String(html).slice(String(html).indexOf(table) + table.length);
  const notes = [...rest.matchAll(/<div[^>]*>([\s\S]*?)<\/div>/g)].map(m => m[1]);
  // 每列的資料日：註腳「資料日：A、B 11/11；C 11/10。」
  const dates = {};
  const dm = strip(notes[0] || '').replace(/&amp;/g, '&').match(/(?:資料日：|Data dates:\s*)([\s\S]*)$/);
  if (dm) for (const part of dm[1].replace(/[。.]\s*$/, '').split(/[；;]\s*/)) {
    const m = part.match(/^([\s\S]*?)\s*(\d{1,2}\/\d{1,2}|[A-Z][a-z]{2} \d{1,2})$/);
    if (m) for (const name of m[1].split(/、|,\s+(?=[A-Z])/)) dates[name.trim()] = m[2];
  }
  const legend = (notes[0] || '').split(/<br\s*\/?>/)[0];
  // 資料來源照表格自己的註腳寫（2026-11-25 起推上 main 後換成 Yahoo Finance，之前是 FRED），不寫死
  const src = strip(notes[0] || '');
  const source = /Yahoo/i.test(src) ? 'Yahoo Finance' : /FRED/.test(src) ? 'FRED' : '';
  return { head: rows[0].map(c => c.text), rows: rows.slice(1), dates, legend, source, extra: notes.slice(1) };
}

// ---------- 排版 ----------
const CSS = `
@page { size: 120mm 213mm; margin: 10mm 9mm 13mm; @bottom-left { content: "FOOT"; font: 7pt 'Noto Sans CJK TC','Microsoft JhengHei',sans-serif; color: ${C.sub}; } @bottom-right { content: counter(page) " / " counter(pages); font: 7pt 'Noto Sans CJK TC','Microsoft JhengHei',sans-serif; color: ${C.sub}; } }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: #fff; color: ${C.ink}; font: 9.6pt/1.62 'Noto Sans CJK TC','Microsoft JhengHei','PingFang TC',sans-serif; }
a { color: inherit; text-decoration: none; }
.mast { display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5pt solid ${C.ink}; padding-bottom: 6pt; }
.mast img { width: 20pt; height: 20pt; border-radius: 5pt; vertical-align: middle; margin-right: 6pt; }
.mast b { font-size: 12pt; letter-spacing: .5pt; vertical-align: middle; }
.mast span { font-size: 8pt; color: ${C.sub}; }
.kick { font-size: 7.5pt; font-weight: 700; letter-spacing: 1.5pt; color: ${C.claret}; margin-top: 10pt; }
h1 { font-size: 19pt; line-height: 1.3; font-weight: 800; margin: 3pt 0 4pt; letter-spacing: .2pt; }
.deck { font-size: 9pt; color: ${C.sub}; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.metaL { font-size: 7.5pt; color: ${C.sub}; margin-top: 5pt; }
.take { background: ${C.salmon}; border-radius: 6pt; padding: 8pt 10pt 3pt; margin-top: 9pt; break-inside: avoid; }
.take .h { font-size: 8.5pt; font-weight: 700; margin-bottom: 5pt; }
.take .t { display: flex; gap: 8pt; margin-bottom: 6pt; }
.take .n { font-size: 17pt; line-height: 1; font-weight: 800; color: ${C.claret}; min-width: 11pt; }
.take .x { font-size: 9.8pt; line-height: 1.55; font-weight: 500; }
.take .s, .lnk { font-size: 7.5pt; color: ${C.claret}; white-space: nowrap; }
.take .note { font-size: 8pt; color: ${C.sub}; margin-bottom: 6pt; }
.sec { display: flex; align-items: baseline; gap: 6pt; border-bottom: 1pt solid ${C.ink}; padding-bottom: 3pt; margin: 15pt 0 2pt; break-after: avoid; }
.sec i { font-style: normal; font-size: 7.5pt; font-weight: 700; color: ${C.claret}; letter-spacing: 1pt; }
.sec b { font-size: 10.5pt; }
.mk { width: 100%; border-collapse: collapse; font-size: 8.4pt; margin-top: 2pt; }
.mk td { padding: 3.2pt 0 3.2pt 5pt; text-align: right; border-top: .5pt solid ${C.line}; white-space: nowrap; vertical-align: middle; }
.mk tr:first-child td { border-top: 0; color: ${C.sub}; font-size: 7.5pt; padding-top: 2pt; }
.mk td:first-child { text-align: left; padding-left: 0; white-space: normal; line-height: 1.25; }
.mk td.d { font-size: 6.8pt; color: ${C.sub}; line-height: 1.15; }
.mk td.d.old { color: ${C.claret}; font-weight: 700; }
.bar { position: relative; width: 34pt; height: 7pt; display: inline-block; vertical-align: middle; }
.bar:before { content: ''; position: absolute; left: 50%; top: -1.5pt; bottom: -1.5pt; border-left: .5pt solid ${C.sub}; }
.bar u { position: absolute; top: 0; bottom: 0; border-radius: 1pt; }
.fine { font-size: 6.8pt; color: ${C.sub}; line-height: 1.5; margin-top: 3pt; }
.fine a { color: inherit !important; text-decoration: underline; }
.item { padding: 9pt 0 10pt; border-bottom: .5pt solid ${C.line}; break-inside: avoid; }
.item:last-child { border-bottom: 0; }
.m { font-size: 7.4pt; color: ${C.sub}; }
.m .ty { color: ${C.claret}; font-weight: 700; letter-spacing: .5pt; }
.badge { display: inline-block; font-size: 6.6pt; line-height: 1.5; padding: 0 4pt; border-radius: 2pt; margin-left: 4pt; white-space: nowrap; }
.badge.r { border: .5pt solid ${C.claret}; color: ${C.claret}; }
.badge.p { background: ${C.ink}; color: #fff; }
.ti { display: block; font-size: 12pt; line-height: 1.4; font-weight: 700; margin: 2pt 0 3pt; }
.su { font-size: 9.6pt; }
.tip { border-left: 2pt solid ${C.claret}; padding: 1pt 0 1pt 7pt; margin: 6pt 0 4pt; font-size: 8.8pt; line-height: 1.55; }
.tip b { color: ${C.claret}; }
.also { background: ${C.soft}; border-radius: 4pt; padding: 6pt 8pt; margin-top: 7pt; font-size: 8.4pt; line-height: 1.5; }
.also .k { font-size: 6.8pt; font-weight: 700; letter-spacing: .8pt; color: ${C.claret}; }
.also a.t2 { font-weight: 700; display: block; }
.none { color: ${C.sub}; font-size: 9pt; padding: 7pt 0 2pt; }
.cal { display: flex; gap: 9pt; padding: 7pt 0; border-bottom: .5pt solid ${C.line}; break-inside: avoid; font-size: 9.2pt; line-height: 1.55; }
.cal .w { min-width: 46pt; font-weight: 800; font-size: 8.6pt; color: ${C.claret}; }
.how { background: ${C.soft}; border-radius: 6pt; padding: 8pt 10pt; margin-top: 14pt; font-size: 7.8pt; line-height: 1.6; color: ${C.sub}; break-inside: avoid; }
.how b { color: ${C.ink}; display: block; font-size: 8pt; margin-bottom: 2pt; }
.raw { font-size: 9.4pt; }
`;

// 樣式分兩段：紙張設定（只有 PDF 用）和內容樣式（PDF、網頁共用，全部加上 .fmx 前綴）
const CSS_LINES = CSS.trim().split('\n');
const PAGE_CSS = CSS_LINES.filter(l => /^(@page|html |body )/.test(l)).join('\n');
const BASE_CSS = ".fmx { color: " + C.ink + "; font: 9.6pt/1.62 'Noto Sans CJK TC','Noto Sans TC','Microsoft JhengHei','PingFang TC',sans-serif; text-align: left; }";
const BODY_CSS = BASE_CSS + '\n' + CSS_LINES.filter(l => !/^(@page|html |body )/.test(l)).map(l => {
  const i = l.indexOf('{');
  return i < 0 ? l : l.slice(0, i).split(',').map(s => '.fmx ' + s.trim()).join(', ') + ' ' + l.slice(i);
}).join('\n');
// 網頁用 px：PDF 的 pt 是照紙張算的，直接放到螢幕上字會太小
const toPx = css => css
  .replace(/font-size:\s*([\d.]+)pt/g, (m, n) => 'font-size: ' + Math.max(11.5, Number(n) * 1.5).toFixed(1) + 'px')
  .replace(/([\d.]+)pt/g, (m, n) => (Number(n) * 1.5).toFixed(1).replace(/\.0$/, '') + 'px');

function marketsBlock(mk, L, issueDate) {
  // 漲跌長條只畫百分比的列（利率是百分點，尺度不同，不混在一起比）
  const val = c => { const m = c.text.match(/([▲▼])\s*([\d.]+)(%?)/); return m ? { v: Number(m[2]) * (m[1] === '▲' ? 1 : -1), pct: m[3] === '%' } : null; };
  const max = Math.max(1, ...mk.rows.map(r => val(r[2])).filter(x => x && x.pct).map(x => Math.abs(x.v)));
  const lag = d => { // 資料日比這一期早幾天
    const m = d && (d.match(/^(\d{1,2})\/(\d{1,2})$/) || null);
    const t = m ? Date.UTC(Number(issueDate.slice(0, 4)), Number(m[1]) - 1, Number(m[2])) : Date.parse(d + ' ' + issueDate.slice(0, 4) + ' UTC');
    return isFinite(t) ? Math.round((Date.parse(issueDate + 'T00:00:00Z') - t) / 864e5) : 0;
  };
  const bar = c => {
    const x = val(c);
    if (!x || !x.pct) return '<span class="bar"></span>';
    const w = Math.max(4, Math.sqrt(Math.abs(x.v) / max) * 50);
    return '<span class="bar"><u style="background:' + c.color + ';width:' + w.toFixed(1) + '%;' + (x.v >= 0 ? 'left:50%' : 'right:50%') + '"></u></span>';
  };
  const head = '<tr><td>' + mk.head[0] + '</td><td>' + mk.head[1] + '</td><td></td><td>' + mk.head[2] + '</td><td>' + (mk.head[3] || '') + '</td><td>' + L.asof + '</td></tr>';
  const body = mk.rows.map(r => {
    const nm = r[0].text.replace(/&amp;/g, '&');
    const d = mk.dates[nm] || mk.dates[Object.keys(mk.dates).find(k => nm.startsWith(k) || k.startsWith(nm))] || '';
    const old = d && lag(d) > 4;
    return '<tr><td>' + r[0].text + '</td><td><b>' + r[1].text + '</b></td><td>' + bar(r[2])
      + '</td><td style="color:' + r[2].color + '">' + r[2].text + '</td><td style="color:' + (r[3] ? r[3].color : '') + '">' + (r[3] ? r[3].text : '') + '</td>'
      + '<td class="d' + (old ? ' old' : '') + '">' + d + (old ? '<br>' + L.stale : '') + '</td></tr>';
  }).join('');
  return '<table class="mk">' + head + body + '</table><div class="fine">' + mk.legend + (mk.source ? '　' + mk.source : '') + '</div>' + mk.extra.map(x => '<div class="fine">' + x + '</div>').join('');
}

// j：sections.json；opts：{ lang, summary（summary.json）, sources（sources.json）, base（網站網址，放 logo 用） }
function render(j, opts) {
  opts = opts || {};
  const lang = opts.lang === 'en' ? 'en' : 'zh', L = T[lang];
  const S = j.sections || {}, src = new Map(((opts.sources || {}).items || []).map(i => [i.url, i]));
  const weekly = new Date(j.date + 'T00:00:00Z').getUTCDay() === 0;
  const wd = '日一二三四五六'[new Date(j.date + 'T00:00:00Z').getUTCDay()];
  const KEYS = ['macro', 'tw', 'ai', 'podcasts'];
  const parsed = {};
  for (const k of KEYS) parsed[k] = S[k] ? parseItems(S[k].html) : [];

  // 同一事件的 Podcast 併到那則新聞下面（最多一集），Podcast 區塊就不再重複放
  const ev = u => (src.get(u.replace(/&amp;/g, '&')) || src.get(u) || {}).event || '';
  const attached = new Map(), used = new Set();
  if (parsed.podcasts.every(Boolean)) for (const k of ['macro', 'tw', 'ai']) for (const it of parsed[k]) {
    if (!it || !ev(it.url)) continue;
    const p = parsed.podcasts.find(p => !used.has(p.url) && ev(p.url) === ev(it.url));
    if (p) { attached.set(it.url, p); used.add(p.url); }
  }

  const badge = it => {
    const s = src.get(it.url.replace(/&amp;/g, '&')) || {};
    if (L.unverRe.test(it.sum)) return '<span class="badge r">' + L.unver + '</span>';
    if (s.tier === '一手') return '<span class="badge p">' + L.primary + '</span>';
    if (s.tier === '轉述' || L.reportRe.test(it.sum) || L.reportRe.test(it.title)) return '<span class="badge r">' + L.report + '</span>';
    return '';
  };
  const metaLine = it => {
    const s = src.get(it.url.replace(/&amp;/g, '&')) || {};
    const pub = s.published && s.section !== 'podcasts' ? (lang === 'en' ? L.pub + ' ' + s.published.slice(5) : s.published.slice(5).replace('-', '/') + ' ' + L.pub) : '';
    const [ty, ...rest] = it.meta;
    return '<div class="m"><span class="ty">' + (ty || '') + '</span>　' + rest.concat(pub ? [pub] : []).join('・') + '</div>';
  };
  const also = p => '<div class="also"><div class="k">' + L.also + '</div><a class="t2" href="' + p.url + '">' + p.title + '</a>'
    + '<span class="m">' + p.meta.slice(1).join('・') + '</span>' + (p.tip ? '<div>' + p.tip + '</div>' : '') + '</div>';
  const item = (it, pod) => '<div class="item">' + metaLine(it)
    + '<a class="ti" href="' + it.url + '">' + it.title + badge(it) + '</a>'
    + '<div class="su">' + it.sum + '</div>'
    + (it.tip ? '<div class="tip"><b>' + it.label + '</b>　' + it.tip + (it.next ? '<br><b>' + it.nextLabel + '</b>　' + it.next : '') + '</div>' : '')
    + '<a class="lnk" href="' + it.url + '">' + (pod ? L.listen : L.read) + ' ↗　' + host(it.url) + '</a>'
    + (attached.has(it.url) ? also(attached.get(it.url)) : '') + '</div>';

  let no = 0;
  const sec = k => '<div class="sec" data-t="' + esc(S[k].title || k) + '"><i>' + String(++no).padStart(2, '0') + '</i><b>' + esc(S[k].title || k) + '</b></div>';
  const block = k => {
    if (!S[k] || !S[k].html) return '';
    const its = parsed[k].filter(it => it && !(k === 'podcasts' && used.has(it.url)));
    if (parsed[k].length && parsed[k].every(Boolean)) return its.length ? sec(k) + its.map(it => item(it, k === 'podcasts')).join('') : '';
    if (strip(S[k].html).length < 40) return sec(k) + '<div class="none">' + strip(S[k].html) + '</div>'; // 「今天這個主題沒有夠重要的新消息」
    return sec(k) + '<div class="raw">' + S[k].html + '</div>'; // 解析不出來：照原樣放
  };

  const tk = parseTakeaways((S.takeaways || {}).html);
  const mk = parseMarkets((S.markets || {}).html);
  const cal = parseCalendar((S.calendar || {}).html);
  const sum = opts.summary || {};
  const headline = String(j.subject || '').replace(/^📬\s*/, '').replace(/^[^｜|]*[｜|]\s*/, '') || L.name;
  const count = KEYS.reduce((n, k) => n + parsed[k].filter(Boolean).length, 0);
  const chars = strip(KEYS.concat(['takeaways', 'calendar']).map(k => (S[k] || {}).html || '').join(' ')).length;
  const minutes = Math.max(1, Math.ceil(chars / (lang === 'en' ? 1100 : 420)));
  const base = opts.base || 'https://fiveminute.today';

  const cover = '<div class="cover">'
    + '<div class="mast"><div><img src="' + base + '/icons/android-chrome-192.png" alt=""><b>' + L.name + '</b></div><span>' + L.date(j.date, wd) + '</span></div>'
    + '<div class="kick">' + (weekly ? L.themeWeek : L.theme) + '</div><h1>' + headline + '</h1>'
    + (sum.headline && sum.headline !== headline && !L.unverRe.test(sum.headline) ? '<div class="deck">' + esc(sum.headline) + '</div>' : '')
    + '<div class="metaL">' + L.meta(count, minutes) + '</div>'
    + (tk.items.length ? '<div class="take"><div class="h">' + esc(String((S.takeaways || {}).title || '').replace('今天要記住的 3 件事', '今日重點').replace('本週要記住的 3 件事', '本週重點')) + '</div>'
      + tk.items.map(t => '<div class="t"><div class="n">' + t.n + '</div><div class="x">' + t.text + (t.url ? '　<a class="s" href="' + t.url + '">' + L.src + ' ↗ ' + host(t.url) + '</a>' : '') + '</div></div>').join('')
      + tk.notes.map(n => '<div class="note">' + n + '</div>').join('') + '</div>' : '<div class="raw">' + ((S.takeaways || {}).html || '') + '</div>')
    + (S.markets ? '<div class="sec" data-t="' + esc(S.markets.title || '') + '" style="margin-top:11pt"><i>' + (lang === 'en' ? 'DATA' : '數字') + '</i><b>' + esc(S.markets.title || '') + '</b></div>' + (mk ? marketsBlock(mk, L, j.date) : '<div class="raw">' + S.markets.html + '</div>') : '')
    + '</div>';

  const blocks = KEYS.map(block).join('');
  const calBlock = !S.calendar ? '' : '<div style="break-inside:avoid">' + sec('calendar') + (cal.length
    ? cal.map(c => '<div class="cal"><div class="w">' + c.when + '</div><div>' + c.text + (c.url ? '　<a class="lnk" href="' + c.url + '">' + c.link + ' ↗</a>' : '') + '</div></div>').join('')
    : '<div class="raw">' + S.calendar.html + '</div>');

  // 行事曆和最後的說明框綁在一起換頁，最後一頁才不會只剩一個說明框
  const body = cover + blocks + calBlock
    + '<div class="how"><b>' + L.how + '</b>' + L.howBody + '<br>' + L.disclaimer + '</div>' + (S.calendar ? '</div>' : '');
  return { body: '<div class="fmx">' + body + '</div>', L, lang };
}

function pdfPage(j, opts) {
  const r = render(j, opts); r.body = np.html(r.body);
  return '<!doctype html><html lang="' + (r.lang === 'en' ? 'en' : 'zh-Hant') + '"><head><meta charset="utf-8"><title>' + r.L.name + ' ' + j.date + '</title><style>'
    + PAGE_CSS.replace('FOOT', r.L.foot(j.date)) + '\n' + BODY_CSS + '</style></head><body>' + r.body + '</body></html>';
}
// 單期網頁：放進網站的白色紙卡（.paper）裡
function webIssue(j, opts) {
  return '<style>' + toPx(BODY_CSS) + '\n.fmx h1 { font-size: 26px; }\n.fmx h1, .fmx .ti { text-wrap: balance; }\n.fmx .bar { width: 44px; }\n.fmx .cal .w { flex: 0 0 auto; max-width: 104px; }\n@media (max-width:360px) { .fmx .cal .lnk { white-space: normal; } }\n@media (max-width:520px) { .fmx .mk { font-size: 12.5px; } .fmx .mk td:nth-child(3) { display: none; } .fmx .mk td { padding-left: 4px; } }</style>' + np.html(render(j, opts).body);
}

// 單期版面用到的 class 名稱：tool/build_site.js 用來檢查網站外框（site/index.html）有沒有同名的樣式
const WEB_CLASSES = [...new Set((BODY_CSS.match(/\.[a-zA-Z][\w-]*/g) || []).map(c => c.slice(1)))].filter(c => c !== 'fmx');

module.exports = { WEB_CLASSES, pdfPage, webIssue, parseItems, parseTakeaways, parseCalendar, parseMarkets };
