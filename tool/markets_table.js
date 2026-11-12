#!/usr/bin/env node
// 市場數字表：直接從 FRED（失敗就用 data/latest 快照）產生 markets 區塊的 HTML，
// 每列附漲跌箭頭與幅度，讀者一眼看出漲還是跌。routine 只要把輸出貼進 sections.json。
//   node tool/markets_table.js            平日版：比前一日、比一年前
//   node tool/markets_table.js --week     週日版：比一週前、比一年前
//   node tool/markets_table.js --json     同時輸出各列數字（除錯用）
const fs = require('fs');
const path = require('path');
const { fred } = require('./data');

const ROWS = [
  { id: 'SP500', name: 'S&amp;P 500', fmt: v => v.toLocaleString('en-US', { maximumFractionDigits: 0 }) },
  { id: 'NASDAQCOM', name: 'Nasdaq', fmt: v => v.toLocaleString('en-US', { maximumFractionDigits: 0 }) },
  { id: 'DGS10', name: '美國 10 年公債利率', fmt: v => v.toFixed(2) + '%', pts: true },
  { id: 'VIXCLS', name: 'VIX 恐慌指數', fmt: v => v.toFixed(1) },
  { id: 'DCOILBRENTEU', name: '布蘭特油價（美元）', fmt: v => v.toFixed(1) },
  { id: 'DEXTAUS', name: '美元兌台幣', fmt: v => v.toFixed(2) },
  { id: 'DEXUSAL', name: '澳幣兌美元', fmt: v => v.toFixed(4) },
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

const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const near = (arr, d) => arr.reduce((b, x) => Math.abs(Date.parse(x[0]) - Date.parse(d)) < Math.abs(Date.parse(b[0]) - Date.parse(d)) ? x : b);
const md = d => d.slice(5, 7) + '/' + d.slice(8, 10);

// 箭頭＋幅度：利率寫百分點差，其他寫百分比
function change(now, then, pts) {
  if (then == null || !isFinite(then) || then === 0) return '<td style="color:' + FLAT + '">—</td>';
  const diff = pts ? now - then : (now / then - 1) * 100;
  const shown = Math.abs(diff).toFixed(pts ? 2 : 1);
  if (Number(shown) === 0) return '<td style="color:' + FLAT + ';white-space:nowrap">— 持平</td>';
  const up = diff > 0;
  return '<td style="color:' + (up ? UP : DOWN) + ';white-space:nowrap">' + (up ? '▲' : '▼') + shown + (pts ? '' : '%') + '</td>';
}

async function build(o = {}) {
  const rows = [];
  for (const r of ROWS) {
    const j = await load(r.id);
    const daily = (j.recent && j.recent.length ? j.recent : j.series).filter(x => x[1] != null && isFinite(x[1]));
    const last = daily[daily.length - 1];
    const base = o.week ? near(daily.slice(0, -1), addDays(last[0], -7)) : daily[daily.length - 2];
    const ya = j.stats && j.stats.year_ago ? j.stats.year_ago : null;
    const yaVal = ya && j.stats.latest && j.stats.latest.date === last[0] ? ya.value : (near(daily, addDays(last[0], -365)) || [])[1];
    rows.push({ ...r, date: last[0], value: last[1], base: base && base[1], base_date: base && base[0], year_ago: yaVal });
  }
  const th = 'style="padding:4px 0 4px 8px;font-weight:400"';
  let h = '<table style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px">'
    + '<tr style="color:' + SUB + ';text-align:right"><td style="text-align:left;padding:4px 0">指標</td>'
    + '<td ' + th + '>最新</td><td ' + th + '>' + (o.week ? '比一週前' : '比前一日') + '</td><td ' + th + '>比一年前</td></tr>';
  for (const r of rows) {
    h += '<tr style="text-align:right;border-top:1px solid ' + LINE + '">'
      + '<td style="text-align:left;padding:5px 0">' + r.name + '</td>'
      + '<td style="padding-left:8px"><b>' + r.fmt(r.value) + '</b></td>'
      + change(r.value, r.base, r.pts).replace('<td style="', '<td style="padding-left:8px;')
      + change(r.value, r.year_ago, r.pts).replace('<td style="', '<td style="padding-left:8px;') + '</tr>';
  }
  h += '</table>';
  // 註腳：依資料日分組，讓讀者知道哪些數字是哪一天
  const groups = [];
  for (const r of rows) {
    const g = groups.find(x => x.date === r.date);
    const n = r.name.replace(/（.*?）/, '').replace('&amp;', '&');
    g ? g.names.push(n) : groups.push({ date: r.date, names: [n] });
  }
  const dates = groups.length === 1 ? '全部是 ' + md(groups[0].date) + ' 收盤' : groups.map(g => g.names.join('、') + ' ' + md(g.date)).join('；');
  h += '<div style="font-size:11px;color:' + SUB + ';line-height:1.6">'
    + '<span style="color:' + UP + '">▲ 紅色是漲</span>、<span style="color:' + DOWN + '">▼ 綠色是跌</span>，只表示方向、不代表好壞。'
    + '利率的漲跌是百分點（4.86% → 4.88% 寫 ▲0.02）；美元兌台幣上升＝台幣變弱。<br>'
    + '資料：<a href="https://fred.stlouisfed.org/" style="color:' + SUB + '">FRED</a> 收盤值，常晚 1–2 個交易日。資料日：' + dates.replace(/&/g, '&amp;') + '。</div>';
  return { html: h, rows };
}

module.exports = { build };

if (require.main === module) {
  const args = process.argv.slice(2);
  build({ week: args.includes('--week') }).then(({ html, rows }) => {
    if (args.includes('--json')) console.error(JSON.stringify(rows.map(({ fmt, ...r }) => r), null, 1));
    console.log(html);
  }).catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
