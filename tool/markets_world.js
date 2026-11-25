#!/usr/bin/env node
// 英文地區版的市場表（使用者 2026-11-25：英文版分亞洲、歐洲、美洲三版，各自以當地為主）。
// 數字直接抓 Yahoo Finance 日線（和 tool/fetch_adr.js 同一個來源），當天就有收盤，不像 FRED 會晚好幾天。
// routine 寫哪一版就跑哪一版，把輸出原封不動放進那一版 sections.json 的 markets.html。
//   node tool/markets_world.js --region asia|europe|americas
//   加 --week：週日版，比一週前（預設比前一個交易日）
//   加 --json：另外在 stderr 印出各列數字（除錯用）
// 每版 8 列，依市場分組；組名寫出那一組是「今天收盤」「昨天收盤」還是「盤中」。英文讀者的習慣：綠漲紅跌。
// 某一列抓不到就不放那一列；一半以上抓不到就整個失敗（routine 改用 markets_table.js --en）。
'use strict';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' };
const UP = '#0B7A3E', DOWN = '#C8102E', FLAT = '#66605C', SUB = '#666666', LINE = '#E5E5E5', HEAD = '#444444';

// kind：idx 指數（整數）、fx 匯率（小數）、rate 利率（%，漲跌寫百分點）、usd 美元價格（一位小數）
const S = {
  taiwan: { label: 'Taiwan', sym: '^TWII', kind: 'idx', mkt: 'Asia' },
  japan: { label: 'Japan', sym: '^N225', kind: 'idx', mkt: 'Asia' },
  korea: { label: 'Korea', sym: '^KS11', kind: 'idx', mkt: 'Asia' },
  china: { label: 'China', sym: '000001.SS', kind: 'idx', mkt: 'Asia' },
  hk: { label: 'Hong Kong', sym: '^HSI', kind: 'idx', mkt: 'Asia' },
  sp500: { label: 'S&amp;P 500', sym: '^GSPC', kind: 'idx', mkt: 'US' },
  nasdaq: { label: 'Nasdaq', sym: '^IXIC', kind: 'idx', mkt: 'US' },
  dow: { label: 'Dow', sym: '^DJI', kind: 'idx', mkt: 'US' },
  uk: { label: 'UK', sym: '^FTSE', kind: 'idx', mkt: 'Europe' },
  germany: { label: 'Germany', sym: '^GDAXI', kind: 'idx', mkt: 'Europe' },
  france: { label: 'France', sym: '^FCHI', kind: 'idx', mkt: 'Europe' },
  yen: { label: 'US$ in yen', sym: 'JPY=X', kind: 'fx', digits: 2, mkt: 'Also' },
  euro: { label: 'Euro in US$', sym: 'EURUSD=X', kind: 'fx', digits: 4, mkt: 'Also' },
  us10y: { label: 'US 10-year rate', sym: '^TNX', kind: 'rate', mkt: 'Also' },
  brent: { label: 'Oil (Brent, US$)', sym: 'BZ=F', kind: 'usd', mkt: 'Also' },
};
// 每版 8 列：當地市場放最前面
const REGIONS = {
  asia: ['taiwan', 'japan', 'korea', 'china', 'hk', 'sp500', 'nasdaq', 'yen'],
  europe: ['uk', 'germany', 'france', 'sp500', 'japan', 'taiwan', 'euro', 'brent'],
  americas: ['sp500', 'nasdaq', 'dow', 'germany', 'uk', 'japan', 'us10y', 'brent'],
};
// 表下時間用讀者當地的時區
const LOCAL = { asia: ['Asia/Taipei', 'Taipei'], europe: ['Europe/London', 'London'], americas: ['America/New_York', 'ET'] };

const get = async url => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' HTTP ' + r.status);
  return r.json();
};

// 日線：[{date, close}]，日期用交易所當地時區；最後一筆可能是今天盤中（open＝true）
async function series(sym, week) {
  const j = await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=' + (week ? '1mo' : '10d') + '&interval=1d');
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.timestamp) throw new Error('Yahoo ' + sym + ' 沒有資料');
  const off = r.meta.gmtoffset || 0, close = r.indicators.quote[0].close;
  const out = [];
  r.timestamp.forEach((t, i) => { if (close[i] > 0) out.push({ date: new Date((t + off) * 1000).toISOString().slice(0, 10), close: close[i] }); });
  // 同一天重複（盤中那一筆）只留最後一筆
  const days = [];
  for (const x of out) { if (days.length && days[days.length - 1].date === x.date) days[days.length - 1] = x; else days.push(x); }
  const p = r.meta.currentTradingPeriod && r.meta.currentTradingPeriod.regular;
  const now = Date.now() / 1000;
  const open = !!(p && now >= p.start && now < p.end);
  if (open && r.meta.regularMarketPrice > 0 && days.length) days[days.length - 1].close = r.meta.regularMarketPrice;
  return { days, open, tz: r.meta.exchangeTimezoneName };
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wdOf = d => WD[new Date(d + 'T12:00:00Z').getUTCDay()];

function fmt(k, v) {
  if (k.kind === 'rate') return v.toFixed(2) + '%';
  if (k.kind === 'fx') return v.toFixed(k.digits || 2);
  if (k.kind === 'usd') return v.toFixed(1);
  return Math.round(v).toLocaleString('en-US');
}
function change(k, now, then) {
  if (!(then > 0)) return '<td style="padding-left:8px;color:' + FLAT + ';white-space:nowrap">—</td>';
  const pts = k.kind === 'rate', diff = pts ? now - then : (now / then - 1) * 100;
  const shown = Math.abs(diff).toFixed(pts ? 2 : 1);
  if (Number(shown) === 0) return '<td style="padding-left:8px;color:' + FLAT + ';white-space:nowrap">— flat</td>';
  return '<td style="padding-left:8px;color:' + (diff > 0 ? UP : DOWN) + ';white-space:nowrap">' + (diff > 0 ? '▲' : '▼') + shown + (pts ? '' : '%') + '</td>';
}

async function build(o) {
  const region = o.region;
  if (!REGIONS[region]) throw new Error('--region 要是 asia、europe 或 americas');
  const rows = [], errors = [];
  await Promise.all(REGIONS[region].map(async (id, i) => {
    const k = S[id];
    try {
      const s = await series(k.sym, o.week);
      const last = s.days[s.days.length - 1];
      let base;
      if (o.week) {
        const target = Date.parse(last.date) - 7 * 864e5;
        base = s.days.slice(0, -1).reduce((b, x) => !b || Math.abs(Date.parse(x.date) - target) < Math.abs(Date.parse(b.date) - target) ? x : b, null);
      } else base = s.days[s.days.length - 2];
      rows[i] = Object.assign({ id }, k, { value: last.close, date: last.date, base: base && base.close, base_date: base && base.date, open: s.open });
    } catch (e) { errors.push(k.sym + '：' + e.message); }
  }));
  const ok = rows.filter(Boolean);
  if (ok.length < Math.ceil(REGIONS[region].length / 2)) throw new Error('抓不到市場數字（' + errors.join('；') + '）');

  // 分組：同一個市場連在一起；組名寫「Wed close」或「so far today」
  const groups = [];
  for (const r of ok) {
    const g = groups[groups.length - 1];
    if (g && g.mkt === r.mkt) g.rows.push(r); else groups.push({ mkt: r.mkt, rows: [r] });
  }
  const when = g => {
    if (g.mkt === 'Also') return '';
    if (g.rows.some(r => r.open)) return ' · so far today';
    const d = g.rows[0].date;
    return ' · ' + (o.week ? 'week to ' + wdOf(d) : wdOf(d) + ' close');
  };
  let h = '<table style="width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px">';
  for (const g of groups) {
    h += '<tr><td colspan="3" style="text-align:left;padding:10px 0 2px;font-size:12px;font-weight:700;color:' + HEAD + '">' + g.mkt + when(g) + '</td></tr>';
    for (const r of g.rows) {
      h += '<tr style="text-align:right;border-top:1px solid ' + LINE + '"><td style="text-align:left;padding:5px 0">' + r.label + '</td>'
        + '<td style="padding-left:8px;white-space:nowrap"><b>' + fmt(r, r.value) + '</b></td>' + change(r, r.value, r.base) + '</tr>';
    }
  }
  const [tz, tzName] = LOCAL[region];
  const t = new Date();
  const at = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(t);
  h += '</table><div style="font-size:11px;color:' + SUB + ';line-height:1.6">Green is up, red is down' + (o.week ? ', compared with a week earlier' : '')
    + '. Rates change in percentage points. Source: Yahoo Finance, as of ' + at + ' ' + tzName + '.</div>';
  return { html: h, rows: ok, errors };
}

module.exports = { build, REGIONS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--region');
  build({ region: i >= 0 ? args[i + 1] : '', week: args.includes('--week') }).then(({ html, rows, errors }) => {
    if (args.includes('--json')) console.error(JSON.stringify(rows, null, 1));
    if (errors.length) console.error('WARN 這幾列抓不到，沒放：' + errors.join('；'));
    console.log(html);
  }).catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
