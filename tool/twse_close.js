// 今日台股收盤（2026-12-05，使用者同意「題目集中在台股、新聞一出來就發」，學豪享生活的每日收盤 Reel）：
// 傍晚那支中文短影音（routine/prompt.txt 6.6b）在交易日講今天台股收盤，數字全部從臺灣證券交易所官方資料來。
// 用法：node tool/twse_close.js 2026-12-04 [--wait 25] [--out issues/2026-12-04/b/twse.json]
//   --wait 分鐘：平日資料還沒齊（證交所約 14:30 更新完）就每 3 分鐘再抓，最多等這麼久（routine 14:00 那次用，2026-12-05 起）
//   印出今天的重點數字，和可以直接貼進 short.json evidence 的條目（source、date、url、fact）。
//   沒開盤（週末、國定假日、颱風假）或還沒收盤資料：印「今天沒有收盤資料」，exit 2。抓不到（網路）：exit 1。
// 資料（都是證交所網站的 JSON，收盤後約 14:30 齊）：
//   FMTQIK          加權指數收盤、漲跌點數、成交金額（整個月）
//   MI_5MINS_HIST   加權指數開盤、最高、最低（整個月）
//   MI_INDEX MS     漲跌家數（股票：上漲、漲停、下跌、跌停）
//   MI_INDEX IND    各類股指數漲跌百分比（「哪個族群逆勢上漲」用）
//   STOCK_DAY       0050、0056、00878、台積電的收盤價與漲跌（「一張多了／少了多少元」用）
'use strict';
const fs = require('fs'), path = require('path');

const BASE = 'https://www.twse.com.tw';
const STOCKS = [['0050', '元大台灣50'], ['0056', '元大高股息'], ['00878', '國泰永續高股息'], ['2330', '台積電']];
const num = s => Number(String(s).replace(/<[^>]+>/g, '').replace(/[,+\s]/g, '')) || 0;
const roc = date => (Number(date.slice(0, 4)) - 1911) + '/' + date.slice(5, 7) + '/' + date.slice(8, 10);  // 2026-12-04 → 115/12/04
const ymd = date => date.replace(/-/g, '');
const fmt = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const urls = date => ({
  fmtqik: `${BASE}/exchangeReport/FMTQIK?response=json&date=${ymd(date)}`,
  ohlc: `${BASE}/indicesReport/MI_5MINS_HIST?response=json&date=${ymd(date)}`,
  ms: `${BASE}/exchangeReport/MI_INDEX?response=json&date=${ymd(date)}&type=MS`,
  ind: `${BASE}/exchangeReport/MI_INDEX?response=json&date=${ymd(date)}&type=IND`,
  stock: no => `${BASE}/exchangeReport/STOCK_DAY?response=json&date=${ymd(date)}&stockNo=${no}`,
});

// 一列「上漲(漲停)」→ [275, 17]
const pair = s => { const m = String(s).replace(/,/g, '').match(/(\d+)\((\d+)\)/); return m ? [Number(m[1]), Number(m[2])] : [num(s), 0]; };
// 整個月的表裡找今天那一列和前一列
function dayRows(j, date) {
  const rows = (j && j.data) || [], i = rows.findIndex(r => r[0] === roc(date));
  return i < 0 ? null : { today: rows[i], prev: i > 0 ? rows[i - 1] : null };
}

// raw＝五種 JSON（stocks 是 { '0050': json, … }），只做計算、不上網，測試用 tool/test_twse_close.js
function summarize(raw, date) {
  const u = urls(date), src = '臺灣證券交易所';
  const idx = dayRows(raw.fmtqik, date);
  if (!idx) return null;  // 今天沒開盤或還沒資料
  const close = num(idx.today[4]), chg = num(idx.today[5]), prevClose = close - chg;
  const out = { date, index: { close, chg, pct: +(chg / prevClose * 100).toFixed(2), prev_close: +prevClose.toFixed(2), turnover_yi: Math.round(num(idx.today[2]) / 1e8) }, evidence: [], derived: [] };
  out.evidence.push({ source: src, date, url: u.fmtqik, fact: `${date} 加權指數收 ${fmt(close)} 點，${chg >= 0 ? '漲' : '跌'} ${fmt(Math.abs(chg))} 點；成交金額 ${fmt(out.index.turnover_yi, 0)} 億元` });
  // 旁白念整數（「跌 1,080 點」）：四捨五入的版本也寫進 derived，check_short 的數字查證才找得到
  const round = (label, v) => out.derived.push({ value: `${label} ${fmt(Math.round(Math.abs(v)), 0)} 點`, how: `${fmt(Math.abs(v))} 四捨五入` });
  round('收盤約', close); round(chg >= 0 ? '漲約' : '跌約', chg);

  const o = dayRows(raw.ohlc, date);
  if (o) {
    const [open, high, low] = [num(o.today[1]), num(o.today[2]), num(o.today[3])];
    Object.assign(out.index, { open, high, low, max_up: +(high - prevClose).toFixed(2), max_down: +(prevClose - low).toFixed(2) });
    out.evidence.push({ source: src, date, url: u.ohlc, fact: `${date} 加權指數開盤 ${fmt(open)}、最高 ${fmt(high)}、最低 ${fmt(low)}、收盤 ${fmt(close)}` });
    out.derived.push({ value: `盤中最多漲 ${fmt(out.index.max_up)} 點`, how: `最高 ${fmt(high)} − 前一天收盤 ${fmt(prevClose)}` });
    out.derived.push({ value: `盤中最多跌 ${fmt(out.index.max_down)} 點`, how: `前一天收盤 ${fmt(prevClose)} − 最低 ${fmt(low)}` });
    round('盤中最多漲約', out.index.max_up); round('盤中最多跌約', out.index.max_down);
    // 反轉：盤中漲（跌）超過 300 點、最後收跌（漲）——豪享生活 12/2「開盤 1 分鐘漲 1,115 點、收跌 288 點」那種開場
    out.index.reversal = (chg < 0 && out.index.max_up >= 300) ? 'up_then_down' : (chg > 0 && out.index.max_down >= 300) ? 'down_then_up' : null;
  }

  const ms = ((raw.ms && raw.ms.tables) || []).find(t => /漲跌證券數/.test(t.title || ''));
  if (ms) {
    const row = k => (ms.data.find(r => r[0].startsWith(k)) || [])[2];  // 第 3 欄＝股票（第 2 欄整體市場含權證）
    const [up, limitUp] = pair(row('上漲')), [down, limitDown] = pair(row('下跌')), flat = num(row('持平'));
    out.breadth = { up, limit_up: limitUp, down, limit_down: limitDown, flat };
    out.evidence.push({ source: src, date, url: u.ms, fact: `${date} 上市股票上漲 ${up} 檔（漲停 ${limitUp}）、下跌 ${down} 檔（跌停 ${limitDown}）、持平 ${flat} 檔` });
  }

  const ind = ((raw.ind && raw.ind.tables) || []).find(t => /價格指數\(臺灣證券交易所\)/.test(t.title || ''));
  if (ind) {
    const sectors = ind.data.filter(r => /類指數$/.test(r[0])).map(r => ({ name: r[0].replace(/類指數$/, ''), pct: num(r[4]) }));
    sectors.sort((a, b) => b.pct - a.pct);
    out.sectors = { top: sectors.slice(0, 3), bottom: sectors.slice(-3).reverse(), up_count: sectors.filter(s => s.pct > 0).length, total: sectors.length };
    out.evidence.push({ source: src, date, url: u.ind, fact: `${date} 類股指數漲最多：${out.sectors.top.map(s => s.name + ' ' + (s.pct > 0 ? '+' : '') + s.pct + '%').join('、')}；跌最多：${out.sectors.bottom.map(s => s.name + ' ' + s.pct + '%').join('、')}` });
  }

  out.stocks = [];
  for (const [no, name] of STOCKS) {
    const r = dayRows((raw.stocks || {})[no], date);
    if (!r) continue;
    const c = num(r.today[6]), d = num(r.today[7]);
    out.stocks.push({ no, name, close: c, chg: d, per_lot: Math.round(d * 1000) });
    out.evidence.push({ source: src, date, url: u.stock(no), fact: `${date} ${name}（${no}）收 ${fmt(c)} 元，${d >= 0 ? '漲' : '跌'} ${fmt(Math.abs(d))} 元` });
    out.derived.push({ value: `一張${name}${d >= 0 ? '多了' : '少了'} ${fmt(Math.abs(Math.round(d * 1000)), 0)} 元`, how: `${fmt(Math.abs(d))} 元 × 1,000 股` });
  }
  return out;
}

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(url.split('?')[0] + ' HTTP ' + r.status);
  return r.json();
}

async function fetchAll(date) {
  const u = urls(date), sleep = ms => new Promise(r => setTimeout(r, ms));
  const raw = { stocks: {} };
  // 證交所會擋太密的請求：一個一個抓、中間停 0.6 秒
  for (const [k, url] of [['fmtqik', u.fmtqik], ['ohlc', u.ohlc], ['ms', u.ms], ['ind', u.ind]]) { raw[k] = await getJson(url); await sleep(600); }
  for (const [no] of STOCKS) { try { raw.stocks[no] = await getJson(u.stock(no)); } catch (e) { console.error('跳過 ' + no + '：' + e.message); } await sleep(600); }
  return raw;
}

function report(s) {
  const i = s.index, sign = n => (n >= 0 ? '+' : '') + fmt(n);
  const L = [`${s.date} 加權指數 ${fmt(i.close)}（${sign(i.chg)} 點，${sign(i.pct)}%）`];
  if (i.high) L.push(`盤中最高 ${fmt(i.high)}（最多漲 ${fmt(i.max_up)}）、最低 ${fmt(i.low)}（最多跌 ${fmt(i.max_down)}）${i.reversal ? '　← 盤中反轉，適合當開場' : ''}`);
  if (s.breadth) L.push(`上漲 ${s.breadth.up} 檔（漲停 ${s.breadth.limit_up}）、下跌 ${s.breadth.down} 檔（跌停 ${s.breadth.limit_down}）`);
  if (s.sectors) L.push(`類股漲最多：${s.sectors.top.map(x => x.name + ' ' + sign(x.pct) + '%').join('、')}；${s.sectors.up_count}/${s.sectors.total} 類上漲`);
  for (const x of s.stocks) L.push(`${x.name} ${fmt(x.close)}（${sign(x.chg)}），一張 ${x.per_lot >= 0 ? '多' : '少'} ${fmt(Math.abs(x.per_lot), 0)} 元`);
  return L.join('\n');
}

async function main() {
  const args = process.argv.slice(2), date = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a)), oi = args.indexOf('--out');
  if (!date) { console.error('用法：node tool/twse_close.js YYYY-MM-DD [--out 檔案]'); process.exit(1); }
  const wi = args.indexOf('--wait'), waitMin = wi >= 0 ? Number(args[wi + 1]) || 0 : 0;
  let raw;
  try { raw = await fetchAll(date); } catch (e) { console.error('抓不到證交所資料：' + e.message); process.exit(1); }
  let s = summarize(raw, date);
  // 齊了＝有收盤、有漲跌家數、有個股；週末不等
  const full = x => x && x.breadth && x.stocks.length > 0, weekday = ![0, 6].includes(new Date(date + 'T12:00:00Z').getUTCDay()), t0 = Date.now();
  while (!full(s) && weekday && Date.now() - t0 < waitMin * 60e3) {
    console.log(date + ' 證交所資料還沒齊（' + (s ? '有收盤、缺漲跌家數或個股' : '還沒有收盤') + '），3 分鐘後再抓');
    await new Promise(r => setTimeout(r, 180e3));
    try { raw = await fetchAll(date); s = summarize(raw, date) || s; } catch (e) { console.error('這次沒抓到：' + e.message); }
  }
  if (!s) { console.log(date + ' 今天沒有收盤資料（沒開盤，或證交所還沒更新）'); process.exit(2); }
  console.log(report(s));
  console.log('\nevidence（可以直接貼進 short.json）：\n' + JSON.stringify(s.evidence, null, 1));
  console.log('\nderived：\n' + JSON.stringify(s.derived, null, 1));
  if (oi >= 0 && args[oi + 1]) { fs.mkdirSync(path.dirname(args[oi + 1]), { recursive: true }); fs.writeFileSync(args[oi + 1], JSON.stringify(s, null, 1)); console.log('\n已寫入 ' + args[oi + 1]); }
}

module.exports = { summarize, urls, roc };
if (require.main === module) main();
