#!/usr/bin/env node
// 全球市值前 10 大公司的財報數字（網站 /companies/ 用），由 data.yml 每天跑一次。
// 名單、要顯示的拆分方式與白話說明在 content/companies.json；這支只處理 source 為 "sec" 的公司：
//   1. 讀 SEC 的 submissions，找最新一份 10-Q／10-K；跟上次一樣就跳過（不重抓）
//   2. 下載那份申報的 inline XBRL（主文件 .htm），讀出這一期與去年同期的損益、期末資產負債、
//      今年以來的現金流，以及營收依部門／產品／地區的拆分（含各部門營業利益）
//   3. 從 companyfacts 算出最近 8 季的單季營收與淨利（第四季＝全年減前三季）
// 寫到 data/latest/companies.json。抓不到的公司沿用上一次的資料，不影響其他公司；全部失敗才以錯誤結束。
// 台積電、沙烏地阿美不在 SEC 申報季報，數字寫在 content/companies.json 的 manual（每季照官方季報更新）。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'latest', 'companies.json');
const CONTENT = path.join(ROOT, 'content', 'companies.json');
// SEC 要求自動程式帶 User-Agent；改了解析方式就把 VERSION 加一，讓下一次全部重抓
const UA = 'fiveminute-data research-bot';
const VERSION = 2;
const DAY = 864e5;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, asJson) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate' }, signal: AbortSignal.timeout(60000) });
      if (r.status === 404) throw new Error('404 ' + url);
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return asJson ? await r.json() : await r.text();
    } catch (e) {
      if (i === 2 || /^404/.test(e.message)) throw e;
      await sleep(2000 * (i + 1));
    }
  }
}

// ---------- inline XBRL ----------
const days = (s, e) => (Date.parse(e) - Date.parse(s)) / DAY;
function parseIx(h) {
  const ctx = {};
  for (const m of h.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const b = m[2];
    const dims = [...b.matchAll(/<xbrldi:explicitMember[^>]*dimension="([^"]+)"[^>]*>([^<]+)</g)].map(d => d[1] + '=' + d[2].trim()).sort();
    const s = (b.match(/<(?:xbrli:)?startDate>([^<]+)/) || [])[1], e = (b.match(/<(?:xbrli:)?endDate>([^<]+)/) || [])[1];
    const inst = (b.match(/<(?:xbrli:)?instant>([^<]+)/) || [])[1];
    const typed = /typedMember/.test(b);
    ctx[m[1]] = { dims, s: s && s.trim(), e: (e || inst || '').trim(), inst: !!inst, typed };
  }
  // 單位的 id 是公司自己取的（USD、U_USD、usd…），要看定義裡的 measure
  const units = {};
  for (const m of h.matchAll(/<(?:xbrli:)?unit\s[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?unit>/g)) {
    units[m[1]] = /divide/.test(m[2]) ? 'ratio' : ((m[2].match(/<(?:xbrli:)?measure>([^<]+)/) || [])[1] || '').trim().replace(/^iso4217:/, '');
  }
  const facts = [];
  for (const m of h.matchAll(/<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction>/g)) {
    const a = m[1], attr = k => (a.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1];
    const c = ctx[attr('contextRef')];
    if (!c || c.typed) continue;
    const txt = m[2].replace(/<[^>]+>/g, '').trim();
    let v;
    if (/zero|numwords/i.test(attr('format') || '') || /^[—–-]+$/.test(txt)) v = 0;
    else v = Number(txt.replace(/,/g, ''));
    if (!isFinite(v) || attr('xsi:nil') === 'true') continue;
    v = v * Math.pow(10, Number(attr('scale') || 0)) * (attr('sign') === '-' ? -1 : 1);
    facts.push({ name: attr('name'), unit: units[attr('unitRef')] || attr('unitRef') || '', v, ...c });
  }
  const text = {};
  for (const m of h.matchAll(/<ix:nonNumeric\b[^>]*name="(dei:[^"]+)"[^>]*>([\s\S]*?)<\/ix:nonNumeric>/g)) {
    if (!text[m[1]]) text[m[1]] = m[2].replace(/<[^>]+>/g, '').trim();
  }
  return { facts, text };
}

const TAGS = {
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax'],
  cost: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization'],
  rnd: ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
  op: ['OperatingIncomeLoss'],
  pretax: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  tax: ['IncomeTaxExpenseBenefit'],
  net: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'],
  assets: ['Assets'],
  liabilities: ['Liabilities'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  liabEq: ['LiabilitiesAndStockholdersEquity'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets'],
};
const near = (a, b, tol) => Math.abs(Date.parse(a) - Date.parse(b)) <= tol * DAY;

// 一份申報 → 這一期的數字
function extract(ix, reportDate, form) {
  const F = ix.facts.filter(f => /^us-gaap:/.test(f.name) && f.unit.toUpperCase() === 'USD');
  const local = f => f.name.split(':')[1];
  const want = form === '10-K' ? 365 : 91;
  // 這一期：結束日＝申報期末（±3 天），長度最接近一季或一年
  const durs = F.filter(f => !f.inst && !f.dims.length && near(f.e, reportDate, 3)).map(f => days(f.s, f.e));
  const curLen = durs.filter(d => Math.abs(d - want) < 20)[0];
  if (!curLen) throw new Error('找不到 ' + reportDate + ' 這一期的期間');
  const curF = F.find(f => !f.inst && !f.dims.length && near(f.e, reportDate, 3) && Math.abs(days(f.s, f.e) - curLen) < 3);
  const period = { start: curF.s, end: curF.e, days: Math.round(curLen) };
  const isCur = f => !f.inst && near(f.e, period.end, 3) && Math.abs(days(f.s, f.e) - curLen) < 10;
  const isPrev = f => !f.inst && near(f.e, new Date(Date.parse(period.end) - 364 * DAY).toISOString().slice(0, 10), 10) && Math.abs(days(f.s, f.e) - curLen) < 10;
  const pick = (key, test) => {
    for (const t of TAGS[key]) {
      const f = F.find(x => local(x) === t && !x.dims.length && test(x));
      if (f) return { v: f.v, tag: t };
    }
    return null;
  };
  const block = test => {
    const o = {}, tags = {};
    for (const k of ['revenue', 'cost', 'rnd', 'op', 'pretax', 'tax', 'net']) { const r = pick(k, test); if (r) { o[k] = r.v; tags[k] = r.tag; } }
    return { o, tags };
  };
  const cur = block(isCur), prev = block(isPrev);
  if (cur.o.revenue == null || cur.o.net == null) throw new Error('這一期缺營收或淨利');
  // 期末資產負債
  const atEnd = f => f.inst && near(f.e, period.end, 3);
  const bs = { date: period.end };
  for (const k of ['assets', 'liabilities', 'equity', 'liabEq', 'cash']) { const r = pick(k, atEnd); if (r) bs[k] = r.v; }
  if (bs.liabilities == null && bs.liabEq != null && bs.equity != null) bs.liabilities = bs.liabEq - bs.equity;
  delete bs.liabEq;
  // 今年以來的現金流（最長的那段）
  const cfF = F.filter(f => !f.inst && !f.dims.length && near(f.e, period.end, 3) && TAGS.ocf.includes(local(f))).sort((a, b) => days(b.s, b.e) - days(a.s, a.e))[0];
  let cf = null;
  if (cfF) {
    cf = { start: cfF.s, end: cfF.e, ocf: cfF.v };
    const isCf = f => !f.inst && f.s === cfF.s && near(f.e, cfF.e, 1);
    const cx = pick('capex', isCf);
    if (cx) cf.capex = cx.v;
  }
  // 營收、營業利益的拆分：這一期、一到兩個維度（例如 部門、產品、部門×產品、地區）
  const dims = {};
  // 「營運部門合計」這個維度只是標明是部門數字，去掉後跟單一維度的數字合併
  const SEG = 'srt:ConsolidationItemsAxis=us-gaap:OperatingSegmentsMember';
  for (const f0 of F) {
    const f = f0.dims.includes(SEG) && f0.dims.length > 1 ? Object.assign({}, f0, { dims: f0.dims.filter(d => d !== SEG) }) : f0;
    if (!isCur(f) || !f.dims.length || f.dims.length > 2) continue;
    const k = local(f);
    const kind = TAGS.revenue.includes(k) ? (k === cur.tags.revenue ? 'rev' : 'rev2') : k === 'OperatingIncomeLoss' ? 'op' : null;
    if (!kind) continue;
    const key = f.dims.join('|');
    dims[key] = dims[key] || {};
    if (dims[key][kind] == null) dims[key][kind] = f.v;
  }
  // 公司如果在拆分表用了另一個營收標籤，補上
  for (const d of Object.values(dims)) { if (d.rev == null && d.rev2 != null) d.rev = d.rev2; delete d.rev2; }
  return { period, is: cur.o, is_prev: prev.o, revTag: cur.tags.revenue, netTag: cur.tags.net, bs, cf, dims };
}

// companyfacts → 最近 8 季的單季數字 [[期末, 營收, 淨利]]
function quarters(cf, revTag, netTag) {
  const series = tags => {
    const g = cf.facts['us-gaap'] || {};
    // 同一期有多個標籤時以選定的標籤為準（排在最後蓋過去）
    const list = tags.slice().reverse().flatMap((t, i) => (((g[t] || {}).units || {}).USD || []).map(f => Object.assign({ rank: i }, f)))
      .filter(f => f.start && /^10-[QK]/.test(f.form || ''));
    const q = {}, fy = [];
    for (const f of list.sort((a, b) => a.rank - b.rank || (a.filed < b.filed ? -1 : 1))) {
      const d = days(f.start, f.end);
      if (d > 80 && d < 100) q[f.end] = { s: f.start, v: f.val };
      else if (d > 350 && d < 380) fy.push(f);
    }
    for (const f of fy) {
      if (Object.keys(q).some(e => near(e, f.end, 3))) continue;
      const inside = Object.entries(q).filter(([e, x]) => Date.parse(x.s) >= Date.parse(f.start) - 3 * DAY && Date.parse(e) < Date.parse(f.end) - 20 * DAY);
      if (inside.length === 3) q[f.end] = { s: null, v: f.val - inside.reduce((a, [, x]) => a + x.v, 0) };
    }
    return q;
  };
  const order = (first, all) => [first].concat(all.filter(t => t !== first));
  const r = series(order(revTag, TAGS.revenue)), n = series(order(netTag, TAGS.net));
  // 只留最後一段連續的季度（中間缺一季就從缺口之後開始），最多 8 季
  const ends = Object.keys(r).sort();
  let k = ends.length - 1;
  while (k > 0 && days(ends[k - 1], ends[k]) < 100 && ends.length - k < 8) k--;
  return ends.slice(k).map(e => [e, r[e].v, n[e] ? n[e].v : null]);
}

async function main() {
  const content = JSON.parse(fs.readFileSync(CONTENT, 'utf8'));
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')).companies || {}; } catch (e) { prev = {}; }
  const out = {};
  let ok = 0, fail = 0;
  for (const c of content.companies.filter(x => x.source === 'sec')) {
    const cik = String(c.cik).padStart(10, '0');
    try {
      const sub = await get('https://data.sec.gov/submissions/CIK' + cik + '.json', true);
      const r = sub.filings.recent;
      const i = r.form.findIndex(f => f === '10-Q' || f === '10-K');
      if (i < 0) throw new Error('沒有 10-Q／10-K');
      const acc = r.accessionNumber[i], form = r.form[i], reportDate = r.reportDate[i];
      const old = prev[c.slug];
      if (old && old.acc === acc && old.v === VERSION) { out[c.slug] = old; ok++; console.log(c.slug, 'unchanged', form, reportDate); continue; }
      const dir = 'https://www.sec.gov/Archives/edgar/data/' + Number(c.cik) + '/' + acc.replace(/-/g, '');
      await sleep(300);
      const ix = parseIx(await get(dir + '/' + r.primaryDocument[i]));
      const x = extract(ix, reportDate, form);
      await sleep(300);
      const facts = await get('https://data.sec.gov/api/xbrl/companyfacts/CIK' + cik + '.json', true);
      out[c.slug] = { v: VERSION, acc, form, filed: r.filingDate[i], url: dir + '/' + acc + '-index.htm', doc: dir + '/' + r.primaryDocument[i],
        fy: ix.text['dei:DocumentFiscalYearFocus'] || '', fp: ix.text['dei:DocumentFiscalPeriodFocus'] || '', cur: 'USD',
        period: x.period, is: x.is, is_prev: x.is_prev, bs: x.bs, cf: x.cf, dims: x.dims, quarters: quarters(facts, x.revTag, x.netTag) };
      // 設定的拆分項目在這份申報裡找不到，印出來提醒更新 content/companies.json
      for (const view of c.views || []) {
        const miss = view.members.filter(m => !(out[c.slug].dims[m[0]] || {}).rev && !(out[c.slug].dims[m[0]] || {}).op);
        if (miss.length) console.log('::warning::' + c.slug + ' 的「' + view.title.zh + '」有項目這期找不到：' + miss.map(m => m[0]).join(', '));
      }
      ok++;
      console.log(c.slug, 'updated', form, reportDate, 'revenue', (x.is.revenue / 1e9).toFixed(2) + 'B');
    } catch (e) {
      fail++;
      console.log('::warning::' + c.slug + ' 抓取失敗：' + e.message);
      if (prev[c.slug]) out[c.slug] = prev[c.slug];
    }
    await sleep(300);
  }
  if (!ok) { console.error('全部公司都抓不到'); process.exit(1); }
  const json = { _說明: '由 tool/fetch_companies.js 產生，請勿手改；名單與說明在 content/companies.json',
    source: { name: 'SEC EDGAR', url: 'https://www.sec.gov/edgar/search/' }, companies: out };
  // 只在數字有變時才更新 fetched（避免每天都產生一個 commit）
  const same = JSON.stringify(prev) === JSON.stringify(out);
  let fetched = new Date().toISOString().slice(0, 10);
  if (same) { try { fetched = JSON.parse(fs.readFileSync(OUT, 'utf8')).fetched || fetched; } catch (e) { /* 沒有舊檔 */ } }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(Object.assign({ fetched }, json), null, 1) + '\n');
  console.log('companies:', ok, 'ok,', fail, 'failed');
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { parseIx, extract, quarters };
