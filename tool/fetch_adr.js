// usage: node tool/fetch_adr.js
// 台積電 ADR 溢價：由 data.yml 每天跑（失敗不影響其他資料），寫 data/latest/adr-tsm.json，
// tool/seo_pages.js 在部署時做成 /tsmc-adr/ 頁面（英文 /en/tsmc-adr/）。
//
// 溢價 =（ADR 美元收盤 ÷（台股收盤 × 5 ÷ 美元兌新台幣））− 1；1 股 ADR = 5 股台積電普通股。
// 資料來源：
// - 台股 2330 收盤：臺灣證券交易所（官方，www.twse.com.tw STOCK_DAY），抓本月與前兩個月
// - ADR（紐約證交所 TSM）收盤：Yahoo Finance 日線；抓不到改用 Nasdaq 日線
// - 美元兌新台幣：Yahoo Finance（TWD=X）日線
// 同一天三個數字都有才算一筆（台灣或美國休市的日子沒有）。
// 美股還沒收盤（紐約 16:20 前）的當日不算；最近 7 天每次重抓都覆寫（匯率日線收盤後會微調）。
// 數字超出合理範圍就丟掉那一筆，寧可少一筆，不放錯的數字。
'use strict';
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'data', 'latest', 'adr-tsm.json');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' };
const RATIO = 5, KEEP = 500;

const get = async url => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' HTTP ' + r.status);
  return r.json();
};
const num = s => Number(String(s).replace(/[$,\s]/g, ''));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 臺灣證交所：日期是民國年（115/11/20）
async function twse() {
  const now = new Date(Date.now() + 8 * 3600e3), out = {};
  for (let k = 2; k >= 0; k--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1));
    const ym = d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + '01';
    const j = await get('https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=' + ym + '&stockNo=2330');
    if (j.stat !== 'OK') { if (k === 0) continue; throw new Error('TWSE ' + ym + ' ' + j.stat); }
    const iD = j.fields.indexOf('日期'), iC = j.fields.indexOf('收盤價');
    for (const row of j.data || []) {
      const [y, m, day] = row[iD].split('/').map(Number), c = num(row[iC]);
      if (c > 0) out[(y + 1911) + '-' + String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0')] = c;
    }
    await sleep(1500); // 證交所有頻率限制
  }
  return out;
}

// Yahoo Finance 日線：用交易所時區換成日期
async function yahoo(sym) {
  const j = await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=3mo&interval=1d');
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r) throw new Error('Yahoo ' + sym + ' 沒有資料');
  const off = r.meta.gmtoffset || 0, close = r.indicators.quote[0].close, out = {};
  r.timestamp.forEach((t, i) => { if (close[i] > 0) out[new Date((t + off) * 1000).toISOString().slice(0, 10)] = close[i]; });
  return out;
}
async function nasdaq() {
  const from = new Date(Date.now() - 95 * 864e5).toISOString().slice(0, 10);
  const j = await get('https://api.nasdaq.com/api/quote/TSM/historical?assetclass=stocks&fromdate=' + from + '&limit=100');
  const out = {};
  for (const row of (j.data && j.data.tradesTable && j.data.tradesTable.rows) || []) {
    const [m, d, y] = row.date.split('/');
    out[y + '-' + m + '-' + d] = num(row.close);
  }
  if (!Object.keys(out).length) throw new Error('Nasdaq TSM 沒有資料');
  return out;
}

// 紐約現在的日期與時間（處理夏令時間：用 Intl）
function nyNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: p.year + '-' + p.month + '-' + p.day, mins: Number(p.hour) % 24 * 60 + Number(p.minute) };
}

(async () => {
  const errors = [];
  let old = { series: [] };
  try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* 第一次跑 */ }

  const tw = await twse();
  let adr, adrSrc = 'Yahoo Finance';
  try { adr = await yahoo('TSM'); } catch (e) { errors.push(e.message); adr = await nasdaq(); adrSrc = 'Nasdaq'; }
  const fx = await yahoo('TWD=X');

  const ny = nyNow();
  if (ny.mins < 16 * 60 + 20) delete adr[ny.date]; // 美股當天還沒收盤

  const fresh = [];
  for (const d of Object.keys(tw).sort()) {
    const p = tw[d], a = adr[d], f = fx[d];
    if (!(a && f)) continue;
    const prem = a / (p * RATIO / f) - 1;
    const ok = a > 10 && a < 5000 && p > 100 && p < 20000 && f > 20 && f < 50 && prem > -0.5 && prem < 1;
    if (!ok) { errors.push('超出合理範圍，略過 ' + d); continue; }
    fresh.push([d, Math.round(prem * 10000) / 100, Math.round(a * 100) / 100, p, Math.round(f * 1000) / 1000]);
  }
  if (fresh.length < 5) throw new Error('只湊到 ' + fresh.length + ' 筆，不更新');

  // 合併：舊資料保留，新抓到的日子覆寫（最近幾天的匯率會微調）
  const map = new Map(old.series.map(r => [r[0], r]));
  fresh.forEach(r => map.set(r[0], r));
  const series = [...map.values()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-KEEP);

  const j = {
    fetched_at: new Date().toISOString(),
    name: '台積電 ADR 溢價', ratio: RATIO,
    columns: ['日期', '溢價（%）', 'ADR 收盤（美元）', '台股收盤（新台幣）', '美元兌新台幣'],
    sources: {
      tw: { name: '臺灣證券交易所', url: 'https://www.twse.com.tw/zh/trading/historical/stock-day.html' },
      adr: { name: adrSrc, url: adrSrc === 'Nasdaq' ? 'https://www.nasdaq.com/market-activity/stocks/tsm/historical' : 'https://finance.yahoo.com/quote/TSM/history/' },
      fx: { name: 'Yahoo Finance', url: 'https://finance.yahoo.com/quote/TWD%3DX/history/' },
    },
    errors, series,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(j));
  const last = series[series.length - 1];
  console.log('台積電 ADR 溢價：' + series.length + ' 筆，最新 ' + last[0] + ' ' + last[1] + '%（ADR ' + last[2] + '、台股 ' + last[3] + '、匯率 ' + last[4] + '）' + (errors.length ? '；注意：' + errors.join('；') : ''));
})().catch(e => { console.error('台積電 ADR 溢價抓取失敗：' + e.message); process.exit(1); });
