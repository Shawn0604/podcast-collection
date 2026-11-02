// usage:
//   node data.js fred <SERIES_ID> [--from YYYY-MM-DD] [--freq d|m|q|a] [--yoy]
//   node data.js sec <TICKER|CIK> <us-gaap tag> [--from YYYY]
//   node data.js list                       列出 data/latest/ 已有的快照
// 抓官方歷史資料，印出 JSON：來源網址、單位、序列，以及歷史比較用的統計
// （最新值、前值、一年前、5／10 年平均、10 年區間百分位）。
// v6 每日報告的「歷史比較」數字與圖表資料一律從這裡或官方原始表格來，不要憑記憶填。
//
// 雲端排程的沙箱擋 FRED 與 SEC：GitHub Actions 每天台北 07:30 先用 tool/fetch_data.js
// 把 tool/data-series.json 列的系列抓好，存在 data/latest/。這支程式連線失敗時會自動改讀快照，
// 輸出裡的 snapshot 欄位會寫明快照抓取時間。快照沒有的系列，就照 prompt.txt 第 2 節的後備做法。
// 要讓 fetch 走 HTTPS_PROXY，用 NODE_USE_ENV_PROXY=1 執行（Node 22.18 起）。FRED 不需要金鑰；SEC 需要 User-Agent（含聯絡信箱），由 SEC_UA 環境變數覆寫。
const fs = require('fs'), path = require('path');
const UA = process.env.SEC_UA || 'podcast-collection research shawn901011@gmail.com';
const SNAP = path.join(__dirname, '..', 'data', 'latest');

// DATA_OFFLINE=1：不連線，直接讀快照（雲端沙箱已知連不到時省時間）
const get = async (url, json) => {
  if (process.env.DATA_OFFLINE) throw new Error('DATA_OFFLINE=1，不連線');
  let r;
  try { r = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : '*/*' }, signal: AbortSignal.timeout(30000) }); }
  catch (e) { throw new Error(`連不上 ${new URL(url).host}（${e.cause?.code || e.name}：${e.cause?.message || e.message}）`); }
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return json ? r.json() : r.text();
};
const r2 = x => Math.round(x * 100) / 100;
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const addYears = (d, n) => { const t = new Date(d); t.setUTCFullYear(t.getUTCFullYear() + n); return t.toISOString().slice(0, 10); };

// 歷史比較：以最後一筆為「最新」，在序列裡找一年前最接近的那筆
function stats(series) {
  if (!series.length) return null;
  const last = series[series.length - 1], prev = series[series.length - 2];
  const near = d => series.reduce((b, x) => Math.abs(new Date(x[0]) - new Date(d)) < Math.abs(new Date(b[0]) - new Date(d)) ? x : b);
  const yAgo = near(addYears(last[0], -1));
  const win = n => series.filter(x => x[0] > addYears(last[0], -n)).map(x => x[1]);
  const w10 = win(10), below = w10.filter(v => v < last[1]).length;
  return {
    latest: { date: last[0], value: last[1] },
    prior: prev ? { date: prev[0], value: prev[1] } : null,
    year_ago: { date: yAgo[0], value: yAgo[1], change: r2(last[1] - yAgo[1]), pct: yAgo[1] ? r2((last[1] / yAgo[1] - 1) * 100) : null },
    avg_5y: r2(avg(win(5))), avg_10y: r2(avg(w10)),
    range_10y: [Math.min(...w10), Math.max(...w10)],
    percentile_10y: Math.round(below / Math.max(1, w10.length - 1) * 100),
  };
}

function resample(series, freq) {
  if (!freq || freq === 'd') return series;
  const key = d => freq === 'a' ? d.slice(0, 4) : freq === 'm' ? d.slice(0, 7) : d.slice(0, 4) + 'Q' + Math.ceil(+d.slice(5, 7) / 3);
  const g = new Map();
  for (const [d, v] of series) { const k = key(d); if (!g.has(k)) g.set(k, []); g.get(k).push([d, v]); }
  // 期末值（例如月底收盤），日期用該期最後一筆的日期
  return [...g.values()].map(xs => xs[xs.length - 1]);
}

// FRED。stats 一律用原始頻率算（日資料就用日資料），series 才依 freq 重新取樣
async function fred(id, o = {}) {
  const url = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + encodeURIComponent(id);
  const rows = (await get(url)).trim().split(/\r?\n/).slice(1).map(l => l.split(','));
  let s = rows.filter(r => r[1] !== '' && r[1] !== '.' && !isNaN(+r[1])).map(r => [r[0], +r[1]]);
  if (o.yoy) s = s.map(([d, v]) => { const p = s.find(x => x[0] === addYears(d, -1)); return p ? [d, r2((v / p[1] - 1) * 100)] : null; }).filter(Boolean);
  const st = stats(s);
  let out = resample(s, o.freq);
  if (o.from) out = out.filter(x => x[0] >= o.from);
  return { source: 'FRED, Federal Reserve Bank of St. Louis', series_id: id, page: 'https://fred.stlouisfed.org/series/' + id, url, transform: o.yoy ? '年增率 %' : '原始值', freq: o.freq || '原始頻率', stats_basis: '原始頻率', series: out, stats: st };
}

// SEC XBRL：現金流量表多是「年初至今」累計，這裡拆成單季，再算曆年合計與近 12 個月（TTM）
let tickers;
async function sec(who, tag, o = {}) {
  let cik = who;
  if (!/^\d+$/.test(who)) {
    tickers = tickers || await get('https://www.sec.gov/files/company_tickers.json', true);
    const hit = Object.values(tickers).find(x => x.ticker.toUpperCase() === who.toUpperCase());
    if (!hit) throw new Error('找不到 ticker ' + who);
    cik = String(hit.cik_str);
  }
  cik = cik.padStart(10, '0');
  const url = `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${tag}.json`;
  const j = await get(url, true);
  const unit = Object.keys(j.units)[0];
  const facts = j.units[unit].filter(x => x.start && /^10-[KQ]/.test(x.form));
  // 同一期間取最新申報的值（會反映重編）
  const byPeriod = new Map();
  for (const x of facts) { const k = x.start + '|' + x.end; const p = byPeriod.get(k); if (!p || x.filed > p.filed) byPeriod.set(k, x); }
  const P = [...byPeriod.values()];
  const months = x => Math.round((new Date(x.end) - new Date(x.start)) / 2.63e9);
  const quarters = new Map();
  for (const x of P) {
    const m = months(x);
    if (m === 3) quarters.set(x.end, { end: x.end, val: x.val, accn: x.accn });
    else if (m === 6 || m === 9 || m === 12) {
      // 同一起點、少 3 個月的累計值
      const prev = P.find(y => y.start === x.start && months(y) === m - 3);
      if (prev && !quarters.has(x.end)) quarters.set(x.end, { end: x.end, val: x.val - prev.val, accn: x.accn });
    }
  }
  const q = [...quarters.values()].sort((a, b) => a.end < b.end ? -1 : 1);
  const qs = q.filter(x => !o.from || x.end >= o.from);
  const cal = new Map();
  for (const x of q) { const y = x.end.slice(0, 4); if (!cal.has(y)) cal.set(y, []); cal.get(y).push(x.val); }
  const calendar = [...cal].filter(([y, v]) => v.length === 4 && (!o.from || y >= String(o.from).slice(0, 4))).map(([y, v]) => [y, v.reduce((s, z) => s + z, 0)]);
  const last4 = q.slice(-4), yAgo4 = q.slice(-8, -4);
  const sum = xs => xs.reduce((s, z) => s + z.val, 0);
  const accn = q.length ? q[q.length - 1].accn : null;
  return {
    source: 'SEC EDGAR XBRL（公司 10-K／10-Q 申報）', entity: j.entityName, ticker: /^\d+$/.test(who) ? null : who.toUpperCase(), cik, tag, label: j.label, unit, url,
    latest_filing: accn,
    filing_page: accn ? `https://www.sec.gov/Archives/edgar/data/${+cik}/${accn.replace(/-/g, '')}/` : null,
    note: '單季值由年初至今累計相減推得；曆年合計只列四季齊全的年度；會計年度非曆年的公司已依季末日期重新對齊曆年',
    quarterly: qs.map(x => [x.end, x.val]), calendar_year: calendar,
    ttm: last4.length === 4 ? { end: last4[3].end, value: sum(last4) } : null,
    ttm_year_ago: yAgo4.length === 4 ? { end: yAgo4[3].end, value: sum(yAgo4) } : null,
  };
}

const snapKey = (kind, a, b, o = {}) => kind === 'fred' ? `fred-${a}${o.yoy ? '-yoy' : ''}` : `sec-${String(a).toUpperCase()}-${b}`;

// 讀 GitHub Actions 存的快照，並依呼叫參數裁切
function fromSnapshot(kind, a, b, o, why) {
  const f = path.join(SNAP, snapKey(kind, a, b, o) + '.json');
  if (!fs.existsSync(f)) return null;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (kind === 'fred') { j.series = resample(j.series, o.freq); if (o.from) j.series = j.series.filter(x => x[0] >= o.from); j.freq = o.freq || j.freq; }
  if (kind === 'sec' && o.from) { j.quarterly = j.quarterly.filter(x => x[0] >= o.from); j.calendar_year = j.calendar_year.filter(x => x[0] >= String(o.from).slice(0, 4)); }
  j.snapshot = { file: path.relative(path.join(__dirname, '..'), f).replace(/\\/g, '/'), fetched_at: j.fetched_at, reason: why };
  return j;
}

module.exports = { fred, sec, stats, resample, snapKey };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = k => { const i = args.indexOf('--' + k); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
  const pos = args.filter((a, i) => !a.startsWith('--') && !['--from', '--freq'].includes(args[i - 1]));
  const [kind, a, b] = pos;
  const o = { from: opt('from'), freq: opt('freq'), yoy: !!opt('yoy') };
  (async () => {
    if (kind === 'list') {
      const idx = path.join(SNAP, 'index.json');
      console.log(fs.existsSync(idx) ? fs.readFileSync(idx, 'utf8') : '還沒有快照（data/latest/index.json）');
      return;
    }
    if (!((kind === 'fred' && a) || (kind === 'sec' && a && b))) {
      console.error('usage: node data.js fred <ID> [--from YYYY-MM-DD] [--freq d|m|q|a] [--yoy] | node data.js sec <TICKER|CIK> <tag> [--from YYYY] | node data.js list');
      process.exit(2);
    }
    let out;
    try { out = kind === 'fred' ? await fred(a, o) : await sec(a, b, o); }
    catch (e) {
      out = fromSnapshot(kind, a, b, o, e.message);
      if (!out) throw new Error(e.message + '；data/latest/ 也沒有 ' + snapKey(kind, a, b, o) + ' 的快照（node tool/data.js list 看有哪些）');
      console.error('NOTE 即時抓取失敗，改用快照 ' + out.snapshot.file + '（抓取時間 ' + out.fetched_at + '）：' + e.message);
    }
    console.log(JSON.stringify(out, null, 1));
  })().catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
