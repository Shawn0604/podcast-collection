#!/usr/bin/env node
// 市場數字表：直接從 FRED（失敗就用 data/latest 快照）產生 markets 區塊的 HTML，
// 每列附漲跌箭頭與幅度，讀者一眼看出漲還是跌。routine 只要把輸出貼進 sections.json。
//   node tool/markets_table.js            平日版：比前一日、比一年前
//   node tool/markets_table.js --week     週日版：比一週前、比一年前
//   node tool/markets_table.js --json     同時輸出各列數字（除錯用）
//   node tool/markets_table.js --en       英文版（英文日報用；可和 --week 一起用）。英文讀者的習慣是綠漲紅跌
//   node tool/markets_table.js --yahoo    改用 Yahoo Finance 當天的數字（同樣 7 列）。雲端排程連不到 Yahoo，所以 routine 照舊用 FRED；
//                                         推上 main 後 GitHub Action（tool/refresh_markets.js）和寄信前會換成這個（使用者 2026-11-25：FRED 常晚好幾天）
const fs = require('fs');
const path = require('path');
const { fred } = require('./data');

const ROWS = [
  { id: 'SP500', y: '^GSPC', name: 'S&amp;P 500', en: 'S&amp;P 500', fmt: v => v.toLocaleString('en-US', { maximumFractionDigits: 0 }) },
  { id: 'NASDAQCOM', y: '^IXIC', name: 'Nasdaq', en: 'Nasdaq', fmt: v => v.toLocaleString('en-US', { maximumFractionDigits: 0 }) },
  { id: 'DGS10', y: '^TNX', name: '美國 10 年公債利率', en: 'US 10-year Treasury yield', fmt: v => v.toFixed(2) + '%', pts: true },
  { id: 'VIXCLS', y: '^VIX', name: 'VIX 恐慌指數', en: 'VIX (fear gauge)', fmt: v => v.toFixed(1) },
  { id: 'DCOILBRENTEU', y: 'BZ=F', name: '布蘭特油價（美元）', en: 'Brent oil (US$)', fmt: v => v.toFixed(1) },
  { id: 'DEXTAUS', y: 'TWD=X', name: '美元兌台幣', en: 'US$ in Taiwan dollars (NT$)', fmt: v => v.toFixed(2) },
  { id: 'DEXUSAL', y: 'AUDUSD=X', name: '澳幣兌美元', en: 'Australian dollar in US$', fmt: v => v.toFixed(4) },
];
// 台灣習慣：紅漲綠跌。色碼刻意避開 send_mail.js neutral() 會改色的那幾個。
const UP = '#C8102E', DOWN = '#0B7A3E', FLAT = '#66605C', SUB = '#666666', LINE = '#E5E5E5';
const SNAP = path.join(__dirname, '..', 'data', 'latest');

async function load(id) {
  if (process.env.DATA_OFFLINE !== '1') { try { return await fred(id); } catch (e) { /* 改用快照 */ } }
  const f = path.join(SNAP, 'fred-' + id + '.json');
  if (!fs.existsSync(f)) throw new Error('沒有 ' + id + ' 的資料（data/latest/fred-' + id + '.json 也不存在）');
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

// Yahoo Finance 日線（兩年，算得出比一年前）：日期用交易所當地時區；同一天只留最後一筆（盤中那一筆是當下價格）
async function yahoo(sym) {
  const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=2y&interval=1d',
    { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('Yahoo ' + sym + ' HTTP ' + r.status);
  const res = (await r.json()).chart.result[0], off = res.meta.gmtoffset || 0, close = res.indicators.quote[0].close, series = [];
  res.timestamp.forEach((t, i) => {
    if (!(close[i] > 0)) return;
    const d = new Date((t + off) * 1000).toISOString().slice(0, 10);
    if (series.length && series[series.length - 1][0] === d) series[series.length - 1][1] = close[i]; else series.push([d, close[i]]);
  });
  if (series.length < 3) throw new Error('Yahoo ' + sym + ' 沒有資料');
  // 還在交易中：最後一筆是盤中價格，表下註明「盤中」，不寫成收盤
  const p = res.meta.currentTradingPeriod && res.meta.currentTradingPeriod.regular, now = Date.now() / 1000;
  return { series, stats: null, live: !!(p && now >= p.start && now < p.end) };
}

const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const near = (arr, d) => arr.reduce((b, x) => Math.abs(Date.parse(x[0]) - Date.parse(d)) < Math.abs(Date.parse(b[0]) - Date.parse(d)) ? x : b);
const md = d => d.slice(5, 7) + '/' + d.slice(8, 10);

// 箭頭＋幅度：利率寫百分點差，其他寫百分比
function change(now, then, pts, en) {
  if (then == null || !isFinite(then) || then === 0) return '<td style="color:' + FLAT + '">—</td>';
  const diff = pts ? now - then : (now / then - 1) * 100;
  const shown = Math.abs(diff).toFixed(pts ? 2 : 1);
  if (Number(shown) === 0) return '<td style="color:' + FLAT + ';white-space:nowrap">— 持平</td>';
  const up = diff > 0;
  const c = en ? (up ? DOWN : UP) : (up ? UP : DOWN); // 英文：綠漲紅跌
  return '<td style="color:' + c + ';white-space:nowrap">' + (up ? '▲' : '▼') + shown + (pts ? '' : '%') + '</td>';
}

async function build(o = {}) {
  const rows = [];
  for (const r of ROWS) {
    const j = o.yahoo ? await yahoo(r.y) : await load(r.id);
    const daily = (j.recent && j.recent.length ? j.recent : j.series).filter(x => x[1] != null && isFinite(x[1]));
    const last = daily[daily.length - 1];
    const base = o.week ? near(daily.slice(0, -1), addDays(last[0], -7)) : daily[daily.length - 2];
    const ya = j.stats && j.stats.year_ago ? j.stats.year_ago : null;
    const yaVal = ya && j.stats.latest && j.stats.latest.date === last[0] ? ya.value : (near(daily, addDays(last[0], -365)) || [])[1];
    rows.push({ ...r, date: last[0], live: !!j.live, value: last[1], base: base && base[1], base_date: base && base[0], year_ago: yaVal });
  }
  const th = 'style="padding:4px 0 4px 8px;font-weight:400;white-space:nowrap"';
  const L = o.en
    ? { ind: 'Indicator', last: 'Latest', prev: o.week ? '1 week' : '1 day', ya: '1 year' }
    : { ind: '指標', last: '最新', prev: o.week ? '比一週前' : '比前一日', ya: '比一年前' };
  let h = '<table style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px">'
    + '<tr style="color:' + SUB + ';text-align:right"><td style="text-align:left;padding:4px 0">' + L.ind + '</td>'
    + '<td ' + th + '>' + L.last + '</td><td ' + th + '>' + L.prev + '</td><td ' + th + '>' + L.ya + '</td></tr>';
  for (const r of rows) {
    h += '<tr style="text-align:right;border-top:1px solid ' + LINE + '">'
      + '<td style="text-align:left;padding:5px 0">' + (o.en ? r.en : r.name) + '</td>'
      + '<td style="padding-left:8px;white-space:nowrap"><b>' + r.fmt(r.value) + '</b></td>'
      + change(r.value, r.base, r.pts, o.en).replace('<td style="', '<td style="padding-left:8px;')
      + change(r.value, r.year_ago, r.pts, o.en).replace('<td style="', '<td style="padding-left:8px;') + '</tr>';
  }
  h += '</table>';
  // 註腳：依資料日分組，讓讀者知道哪些數字是哪一天
  const groups = [];
  for (const r of rows) {
    const g = groups.find(x => x.date === r.date && x.live === r.live);
    const n = (o.en ? r.en : r.name).replace(/（.*?）/, '').replace('&amp;', '&');
    g ? g.names.push(n) : groups.push({ date: r.date, live: r.live, names: [n] });
  }
  if (o.en) {
    const mdEn = d => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10));
    const datesEn = groups.length === 1 && !groups[0].live ? 'all closing values for ' + mdEn(groups[0].date) : groups.map(g => g.names.join(', ') + ' ' + mdEn(g.date) + (g.live ? ' (still trading)' : '')).join('; ');
    h += '<div style="font-size:11px;color:' + SUB + ';line-height:1.6">'
      + '<span style="color:' + DOWN + '">▲ green is up</span>, <span style="color:' + UP + '">▼ red is down</span>. Direction only, not good or bad. '
      + 'Yield changes are in percentage points (4.86% → 4.88% is ▲0.02). A higher US$ in NT$ means a weaker Taiwan dollar.<br>'
      + (o.yahoo ? 'Source: Yahoo Finance, latest close or current price. Data dates: ' : 'Source: <a href="https://fred.stlouisfed.org/" style="color:' + SUB + '">FRED</a> closing values, often 1–2 trading days behind. Data dates: ') + datesEn.replace(/&/g, '&amp;') + '.</div>';
    return { html: h, rows };
  }
  const dates = groups.length === 1 && !groups[0].live ? '全部是 ' + md(groups[0].date) + ' 收盤' : groups.map(g => g.names.join('、') + ' ' + md(g.date) + (g.live ? ' 盤中' : '')).join('；');
  h += '<div style="font-size:11px;color:' + SUB + ';line-height:1.6">'
    + '<span style="color:' + UP + '">▲ 紅色是漲</span>、<span style="color:' + DOWN + '">▼ 綠色是跌</span>，只表示方向、不代表好壞。'
    + '利率的漲跌是百分點（4.86% → 4.88% 寫 ▲0.02）；美元兌台幣上升＝台幣變弱。<br>'
    + (o.yahoo ? '資料：Yahoo Finance 最新收盤或當下價格。資料日：' : '資料：<a href="https://fred.stlouisfed.org/" style="color:' + SUB + '">FRED</a> 收盤值，常晚 1–2 個交易日。資料日：') + dates.replace(/&/g, '&amp;') + '。</div>';
  return { html: h, rows };
}

module.exports = { build };

if (require.main === module) {
  const args = process.argv.slice(2);
  build({ week: args.includes('--week'), en: args.includes('--en'), yahoo: args.includes('--yahoo') }).then(({ html, rows }) => {
    if (args.includes('--json')) console.error(JSON.stringify(rows.map(({ fmt, ...r }) => r), null, 1));
    console.log(html);
  }).catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
