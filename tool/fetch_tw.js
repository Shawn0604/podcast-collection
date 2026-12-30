// usage: node tool/fetch_tw.js
// 給海外讀者的兩個長青頁用的資料，由 data.yml 每天跑（失敗不影響其他資料）：
// - data/latest/fx-twd.json：新台幣匯率（Yahoo Finance 日線）。美元兌新台幣存近 2 年，
//   其他幣別（歐元、日圓、澳幣、加幣、英鎊、港幣、新加坡幣；人民幣 Yahoo 的日線幾乎沒有資料，不放）存最近一筆與前一日、一年前 → 網站 /usd-twd/
// - data/latest/twse-holidays.json：臺灣證券交易所的市場開休市日期（官方，今年與明年，中英文）→ 網站 /twse-holidays/
// - data/latest/aud-twd.json：台灣銀行每天的澳幣即期賣出價，最近一年多（FinMind）→ 後台〈匯率〉和早上的後台報告（lib/aud.mjs）。
//   先存一份的原因：Cloudflare 連 FinMind 讀不到，兩邊各自抓會用到不同來源、數字對不起來（2026-12-30 上線當天發現）
// 各自獨立：一份抓不到，其他照常更新；抓不到的那份保留上一次的檔案。
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'latest');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' };
const get = async url => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' HTTP ' + r.status);
  return r.json();
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const save = (name, j) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, name), JSON.stringify(Object.assign({ fetched_at: new Date().toISOString() }, j))); };

// Yahoo Finance 日線 → [[日期, 收盤]]（外匯的時區是倫敦，日期就是那一天）
async function yahoo(sym, range) {
  const j = await get('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=' + range + '&interval=1d');
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.timestamp) throw new Error('Yahoo ' + sym + ' 沒有資料');
  const off = r.meta.gmtoffset || 0, close = r.indicators.quote[0].close, m = new Map();
  r.timestamp.forEach((t, i) => { if (close[i] > 0) m.set(new Date((t + off) * 1000).toISOString().slice(0, 10), close[i]); });
  return [...m.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1);
}

// 幣別：code、Yahoo 代號（都是「1 單位外幣＝多少新台幣」）、合理範圍（超出就不放）
const CUR = [
  ['USD', 'TWD=X', 20, 50], ['EUR', 'EURTWD=X', 20, 60], ['JPY', 'JPYTWD=X', 0.1, 0.5],
  ['AUD', 'AUDTWD=X', 10, 35], ['CAD', 'CADTWD=X', 12, 40], ['GBP', 'GBPTWD=X', 25, 70], ['HKD', 'HKDTWD=X', 2, 8], ['SGD', 'SGDTWD=X', 15, 40],
];

async function fx() {
  const errors = [], others = [];
  let usd = null;
  for (const [code, sym, lo, hi] of CUR) {
    try {
      const s = (await yahoo(sym, code === 'USD' ? '2y' : '1y')).filter(r => r[1] > lo && r[1] < hi);
      if (s.length < 30) throw new Error(code + ' 只有 ' + s.length + ' 筆');
      const last = s[s.length - 1], prev = s[s.length - 2];
      // 一年前：找 365 天前或更早的最後一筆
      const yago = s.filter(r => (Date.parse(last[0]) - Date.parse(r[0])) / 864e5 >= 365).pop() || null;
      const dp = code === 'JPY' ? 4 : 3, round = v => Math.round(v * 10 ** dp) / 10 ** dp;
      const row = { code, date: last[0], rate: round(last[1]), prev: round(prev[1]), prev_date: prev[0], year_ago: yago ? round(yago[1]) : null, year_ago_date: yago ? yago[0] : null };
      if (code === 'USD') usd = Object.assign(row, { series: s.map(r => [r[0], round(r[1])]) });
      else others.push(row);
    } catch (e) { errors.push(e.message); }
    await sleep(400);
  }
  if (!usd) throw new Error('美元兌新台幣抓不到：' + errors.join('；'));
  save('fx-twd.json', { name: '新台幣匯率', unit: '1 單位外幣兌新台幣', source: { name: 'Yahoo Finance', url: 'https://finance.yahoo.com/quote/TWD%3DX/history/' }, usd, others, errors });
  console.log('新台幣匯率：美元 ' + usd.series.length + ' 筆，最新 ' + usd.date + ' ' + usd.rate + '；其他 ' + others.length + ' 種' + (errors.length ? '；注意：' + errors.join('；') : ''));
}

// 證交所：中文版有「開始交易日」「最後交易日」這類交易日，英文版只有休市日；用日期合併
async function holidays() {
  const now = new Date(Date.now() + 8 * 3600e3), y0 = now.getUTCFullYear(), years = {};
  for (const y of [y0, y0 + 1]) {
    const zh = await get('https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?response=json&date=' + y + '0101');
    await sleep(1500);
    if (zh.stat !== 'ok' || !String(zh.date).startsWith(String(y))) { if (y > y0) continue; throw new Error('證交所 ' + y + ' 年沒有資料'); }
    const en = await get('https://www.twse.com.tw/rwd/en/holidaySchedule/holidaySchedule?response=json&date=' + y + '0101');
    await sleep(1500);
    const enBy = {};
    if (en.stat === 'ok' && String(en.date).startsWith(String(y))) for (const r of en.data || []) enBy[r[0]] = r[1];
    const days = (zh.data || []).map(r => ({ date: r[0], name: String(r[1]).trim(), note: String(r[2] || '').replace(/\s+/g, ' ').trim(), en: enBy[r[0]] || '' }))
      .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date));
    if (days.length < 5) throw new Error('證交所 ' + y + ' 年只有 ' + days.length + ' 筆');
    years[y] = days;
  }
  save('twse-holidays.json', { name: '台股開休市日期', source: { name: '臺灣證券交易所', name_en: 'Taiwan Stock Exchange', url: 'https://www.twse.com.tw/zh/trading/holiday.html', url_en: 'https://www.twse.com.tw/en/trading/holiday.html' }, years });
  console.log('台股開休市日期：' + Object.keys(years).map(y => y + ' 年 ' + years[y].length + ' 筆').join('、'));
}

async function audHistory() {
  const { bot, BOT } = await import('../lib/aud.mjs'), series = bot(await get(BOT(Date.now())));
  if (series.length < 200) throw new Error('只有 ' + series.length + ' 筆');
  save('aud-twd.json', { name: '台灣銀行澳幣即期賣出價', unit: '1 澳幣兌新台幣', source: { name: 'FinMind', url: 'https://finmindtrade.com/' }, series });
  console.log('澳幣歷史：' + series.length + ' 筆，最新 ' + series[series.length - 1].join(' '));
}

(async () => {
  let failed = 0;
  for (const [name, fn] of [['匯率', fx], ['休市日', holidays], ['澳幣歷史', audHistory]]) {
    try { await fn(); } catch (e) { failed++; console.error(name + '抓取失敗：' + e.message); }
  }
  if (failed) process.exit(1);
})();
