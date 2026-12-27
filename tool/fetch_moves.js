// usage: node tool/fetch_moves.js [--dry]
// 公司大動作雷達（使用者 2026-12-27：「我要的是你在多進行開發 增加我的粉絲數」），由 data.yml 每天跑（失敗不影響其他資料）。
// 為什麼：FB 帶來最多追蹤的一支是 12/23 景碩「再砸 146.5 億元擴產」（160 位），來源就是 12/21 傍晚的重大訊息；以前要等新聞剛好寫到。
//   只有這一支爆，還不能說這類題材一定會爆，所以一天只佔傍晚 6 支裡的 1 支（routine/prompt.txt 6.6b），README 待驗證看成績。
// 資料：證交所、櫃買中心 OpenAPI（官方、免費、不用金鑰）：每日重大訊息（前一天的）、每月營收。
// 輸出 data/latest/tw-moves.json：moves（最近 5 天金額大的決定，金額換成台幣億元，和國際大廠做的交易在前、再照金額）、revenue（每月 1–14 日，單月 20 億以上、年增 50% 以上）
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), OUT = path.join(root, 'data', 'latest', 'tw-moves.json');
const SRC = {
  news: ['https://openapi.twse.com.tw/v1/opendata/t187ap04_L', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O'],
  rev: ['https://openapi.twse.com.tw/v1/opendata/t187ap05_L', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O'],
};
const DAYS = 5, MIN_YI = 10, TOP = 12, REV_YI = 20, REV_YOY = 50;
const num = x => Number(String(x == null ? '' : x).replace(/,/g, '')) || 0;
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const ad = roc => { const m = String(roc || '').match(/^(\d{3})(\d\d)(\d\d)$/); return m ? (+m[1] + 1911) + '-' + m[2] + '-' + m[3] : ''; };
const dayAdd = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);

// 主旨：要是「公司決定花錢、擴張、合作」的事；理財、融資、例行公告不算
const YES = /資本支出|擴建|建廠|擴廠|擴產|新廠|興建|廠房|土地|不動產|機器設備|設備|購買|訂購|採購|增購|收購|併購|合併|合資|投資|取得.*(股權|股份)|策略|合作|合約|契約|得標|承攬|入股|出售|處分.*(股權|股份|廠)/;
const NO = /存款|存單|債券|公司債|票券|基金|受益憑證|理財|資金貸與|背書|保證|自結|合併財務|合併營收|合併營業|財務報告|更名|面額|說明會|座談|論壇|買回|庫藏|減資|股利|配息|現金增資|增資發行|增資基準|認股|限制員工|董事(?!會)|監察|委員(?!會)|經理人|會計師|發言人|內部稽核|股東(常|臨時)?會|澄清|媒體報導|更正|補充|使用權資產|租賃|注意交易|處置|聯貸|授信|火災|裁罰|訴訟|訴願|都市更新|都更|新建工程|追加工程|土地開發|地號|應收款/;
// 說明是編號的段落：先看標題寫交易金額的那段；沒有才看其他段，而且跳過標題或前面幾個字是資本額、營收這類的數字
const MAIN = /總金額|投資金額|交易金額|契約金額|合約金額|預算金額|價金|取得金額|處分金額/, PAST = /迄目前|累積|累計|實際投資|赴大陸|前已/;
const SKIP = /資本額|淨值|總資產|資產總額|權益|營運資金|限額|營業收入|營業額|營收|市值|持股比例|帳面|損益|利益|損失|鑑價|估價|每股|財務報表/;
// 大家聽過的國際公司：和它們做的交易排前面（景碩 × 輝達就是這一種）
const GLOBAL = /輝達|NVIDIA|戴爾|DELL|ASML|艾司摩爾|應用材料|APPLIED MATERIALS|LAM RESEARCH|科林研發|東京威力|TOKYO ELECTRON|KLA|蘋果|APPLE|微軟|MICROSOFT|GOOGLE|谷歌|AMAZON|亞馬遜|\bMETA\b|OPENAI|特斯拉|TESLA|波音|BOEING|空中巴士|AIRBUS|英特爾|INTEL\b|\bAMD\b|超微|高通|QUALCOMM|博通|BROADCOM|美光|MICRON|三星|SAMSUNG|SK海力士|HYNIX|索尼|SONY|西門子|SIEMENS|立訊|比亞迪|\bBYD\b|惠普|HEWLETT|\bIBM\b|ORACLE|甲骨文|SUPERMICRO|美超微|軟銀|SOFTBANK|豐田|TOYOTA|愛德萬|ADVANTEST|泰瑞達|TERADYNE|杜邦|DUPONT|787|A350/i;
const CUR = [['TWD', /新臺幣|新台幣|台幣|臺幣|NTD?\$?/i], ['USD', /美金|美元|US(D|\$)/i], ['CNY', /人民幣|RMB|CNY/i], ['EUR', /歐元|EUR/i], ['JPY', /日圓|日幣|JPY/i]];
const RATE = { TWD: 1, USD: 32, CNY: 4.5, EUR: 36, JPY: 0.21 };
const UNIT = { 兆: 1e12, 億: 1e8, 百萬: 1e6, 佰萬: 1e6, 萬: 1e4, 仟: 1e3, 千: 1e3 };

const split = text => String(text || '').replace(/\r/g, '').split(/\n(?=\s*\d{1,2}[.、])/);
// 交易對象（「6.交易相對人及其與公司之關係：」後面那一行）；沒有或寫不適用回空字串
function partner(text) {
  const p = split(text).find(x => /^\s*\d{1,2}[.、]\s*(交易|契約|合約)相對人/.test(x)); if (!p) return '';
  const q = p.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '');
  const t = clean(q.slice(q.search(/[:：]/) + 1)).replace(/^(交易)?相對人\s*[:：]\s*/, '').split(/[；;，。]|與(本)?公司之?關係|其與公司| 無/)[0].trim();
  return !t || /不適用|未確定|尚未|另行公告|^無$|^本公司|^N\/A$/.test(t) ? '' : t.replace(/^[A-Z]?交易相對人[:：]\s*/, '').replace(/[)）/]+$/, '').slice(0, 40);
}
// 說明文字裡最大的一筆交易金額（台幣億元）；讀不出來回 0
function amount(text, rate) {
  const R = Object.assign({}, RATE, rate); let best = { yi: 0, raw: '' };
  const parts = split(text).filter(p => !PAST.test(p.split(/[:：]/)[0])), main = parts.filter(p => MAIN.test(p.split(/[:：]/)[0]));
  for (const part of main.length ? main : parts.filter(p => !SKIP.test(p.split(/[:：]/)[0]))) {
    const re = /(新臺幣|新台幣|台幣|臺幣|NTD?\$?|美金|美元|USD?\$?|人民幣|RMB|CNY|歐元|EUR|日圓|日幣|JPY)?[ \n]*(\d[\d,]*(?:\.\d+)?)[ \n]*(兆|億|百萬|佰萬|萬|仟|千)?[ \n]*(元|美元|美金|歐元|日圓|人民幣)?/gi;
    for (const m of part.matchAll(re)) {
      if (!m[1] && !m[4]) continue;  // 沒有幣別也沒有「元」：日期、數量
      const lead = part.slice(Math.max(0, m.index - 14), m.index).split('\n').pop();
      if (/每[股單台具]/.test(lead) || SKIP.test(lead)) continue;
      const cur = (CUR.find(([, r]) => r.test((m[4] && m[4] !== '元' ? m[4] : '') || m[1] || '')) || ['TWD'])[0];
      const yi = num(m[2]) * (UNIT[m[3]] || 1) * R[cur] / 1e8;
      if (yi > best.yi && yi < 5e4) best = { yi, raw: clean(m[0]) };
    }
  }
  return { yi: Math.round(best.yi * 10) / 10, raw: best.raw };
}

const pickKey = (r, re) => r[Object.keys(r).find(k => re.test(k.trim()))];
const isGlobal = (w, title) => GLOBAL.test((w || '') + ' ' + (title || ''));
const rank = (a, b) => (b.global ? 1 : 0) - (a.global ? 1 : 0) || b.yi - a.yi;  // 對象是國際大廠的在前，再照金額
function moves(rows, rate) {
  const best = new Map();
  for (const r of rows) {
    const title = clean(pickKey(r, /^主旨$/)), date = ad(r['發言日期']), name = clean(r['公司名稱'] || r.CompanyName), code = clean(r['公司代號'] || r.SecuritiesCompanyCode);
    if (!date || !name || !YES.test(title) || NO.test(title)) continue;
    const a = amount(r['說明'], rate); if (a.yi < MIN_YI) continue;
    const k = date + code, x = { date, code, name, title, yi: a.yi, raw: a.raw, with: partner(r['說明']) };
    x.global = isGlobal(x.with, title);
    if (!best.has(k) || best.get(k).yi < x.yi) best.set(k, x);  // 同一天同一家只留最大的一筆
  }
  return [...best.values()].sort(rank);
}
function revenue(rows, today) {
  if (+today.slice(8) > 14) return [];  // 上個月的營收 10 日前公布完，14 日以後就是舊聞
  const d = new Date(Date.parse(today.slice(0, 8) + '01T12:00:00Z') - 864e5), ym = (d.getUTCFullYear() - 1911) + String(d.getUTCMonth() + 1).padStart(2, '0'), K = '營業收入-';
  return rows.filter(r => String(r['資料年月']) === ym && !/建材營造/.test(r['產業別'])).map(r => ({ code: r['公司代號'], name: r['公司名稱'], industry: r['產業別'], month: ym, yi: Math.round(num(r[K + '當月營收']) / 1e4) / 10, yoy: Math.round(num(r[K + '去年同月增減(%)'])), note: clean(r['備註']).replace(/^-$/, '').slice(0, 120) }))
    .filter(x => x.yi >= REV_YI && x.yoy >= REV_YOY).sort((a, b) => b.yoy - a.yoy).slice(0, TOP);
}
// 這次抓到的和前幾天留下來的合起來（OpenAPI 只給一天）
function merge(old, now, today) {
  const m = new Map(), from = dayAdd(today, -DAYS);
  for (const x of [...(old || []), ...now]) if (x.date >= from) m.set(x.date + x.code, Object.assign({}, x, { global: isGlobal(x.with, x.title) }));  // 名單改過，前幾天留下來的也重算
  return [...m.values()].sort(rank).slice(0, TOP);
}

async function main() {
  const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; fiveminute-data/1.0)', Accept: 'application/json' }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(new URL(u).host + ' HTTP ' + r.status); const j = await r.json(); if (!Array.isArray(j)) throw new Error(new URL(u).host + ' 格式不對'); return j; };
  const errors = [], all = async us => (await Promise.all(us.map(u => get(u).catch(e => { errors.push(e.message); return []; })))).flat();
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };
  const old = read(OUT), fx = read(path.join(root, 'data', 'latest', 'fx-twd.json')), rate = {};
  if (fx.usd) rate.USD = fx.usd.rate; for (const o of fx.others || []) if (RATE[o.code]) rate[o.code] = o.rate;
  const [news, rev] = [await all(SRC.news), await all(SRC.rev)];
  if (!news.length && !rev.length) throw new Error('兩邊都抓不到：' + errors.join('；'));
  const j = { fetched_at: new Date().toISOString(), source: '公開資訊觀測站（證交所、櫃買中心 OpenAPI）', moves: merge(old.moves, moves(news, rate), today), revenue: revenue(rev, today), errors };
  console.log('公司大動作 ' + j.moves.length + ' 件、營收大增 ' + j.revenue.length + ' 家（重大訊息 ' + news.length + ' 則）' + (errors.length ? '；注意：' + errors.join('；') : ''));
  j.moves.forEach(x => console.log('  ' + x.date.slice(5) + ' ' + x.name + ' ' + x.yi + ' 億' + (x.with ? '（對象：' + x.with + '）' : '') + '｜' + x.title));
  if (!process.argv.includes('--dry')) fs.writeFileSync(OUT, JSON.stringify(j, null, 1) + '\n');
}
if (require.main === module) main().catch(e => { console.error('公司大動作抓取失敗：' + e.message); process.exit(1); });
module.exports = { amount, partner, moves, revenue, merge, YES, NO, MIN_YI };
