// 澳幣匯率（2026-12-30 使用者：「包含匯率一起包含在裡面可以嗎 後台就順便把匯率加入到這邊裡面」）
// 早上的後台報告（tool/boss_mail.mjs）、後台〈匯率〉（/admin/api/aud）、助手用同一份，數字才會一樣。測試：node tool/test_aud.mjs
// 以前是雲端排程每天叫 AI 上網查再寄信，14 封裡大多寫「查不到、資料不足」：鉅亨網的價格常常是舊的，歷史均價也常找不到 → 改成直接讀：
//   現在的價格：國泰官網的牌告（有更新時間、有 App 優惠價），讀不到用玉山，再讀不到用台灣銀行最近一天的牌告
//   中國信託：官網擋程式讀取，不硬闖。鉅亨網有，但只有上面的國泰價和國泰官網差 0.02 以內（代表不是舊的）才用
//   歷史：台灣銀行每天的即期賣出價（FinMind，免費），data.yml 每天存成 data/latest/aud-twd.json，信和後台都讀它；沒有就直接問 FinMind，再沒有用 Yahoo 的中間價加半個價差（src 記用了哪個）
// 全部比「即期賣出」＝拿台幣換 1 澳幣要付多少。便宜、普通、偏貴的界線是使用者原本那封信就在用的；只寫便宜或貴，不寫該不該換、不預測
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const DAY = 864e5, ok = v => v > 10 && v < 35, r2 = v => Math.round(v * 100) / 100, tpe = t => new Date(t + 8 * 36e5).toISOString().slice(0, 10);
const text = h => String(h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

export function cathay(html) {
  const t = text(html), m = t.match(/澳大利亞幣\s*AUD(?:(?!即期匯率).){0,120}即期匯率\s*([\d.]+)\s+([\d.]+)(?:\s*數位通路優惠匯率\s*([\d.]+)\s+([\d.]+))?/), d = t.match(/資料時間[^\d]{0,20}(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/);
  if (!m || !ok(+m[2]) || +m[1] >= +m[2]) return null;
  return { id: 'cathay', name: '國泰世華', sell: +m[2], app: ok(+m[4]) ? +m[4] : null, at: d ? Date.UTC(+d[1], d[2] - 1, +d[3], d[4] - 8, +d[5]) : null };
}
export function esun(j) {
  const x = ((j && j.Rates) || []).find(r => r.CCY === 'AUD/TWD'), n = x && Number(x.SBoardRate), a = x && Number(x.SellDecreaseRate), d = x && String(x.UpdateTime).match(/\d{12,}/);
  return ok(n) ? { id: 'esun', name: '玉山', sell: n, app: ok(a) ? a : null, at: d ? +d[0] : null } : null;
}
// 鉅亨網：同一頁的國泰價和官網對得起來，才相信同一頁的中信價
export function ctbc(html, official) {
  const t = text(html), f = n => { const m = t.match(new RegExp(n + '\\s*([\\d.]+)\\s+([\\d.]+)')); return m && ok(+m[2]) ? +m[2] : null; }, c = f('國泰世華'), z = f('中國信託');
  return official && c && z && Math.abs(c - official.sell) <= .02 ? { id: 'ctbc', name: '中國信託', sell: r2(z), app: null, at: official.at } : null;
}
export const BOT = now => 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanExchangeRate&data_id=AUD&start_date=' + tpe(now - 370 * DAY);
export const bot = j => ((j && j.data) || []).filter(x => ok(x.spot_sell)).map(x => [x.date, x.spot_sell]);
export function yahoo(j) {
  const r = j && j.chart && j.chart.result && j.chart.result[0]; if (!r || !r.timestamp) return [];
  return r.timestamp.map((t, i) => [new Date(t * 1e3).toISOString().slice(0, 10), r.indicators.quote[0].close[i]]).filter(x => ok(x[1])).map(x => [x[0], r2(x[1] + .1)]);
}

// banks：讀到的銀行（國泰、中信、玉山）；series：[[日期, 即期賣出]]
export function model(banks, series, now, src = 'bot') {
  const B = banks.filter(Boolean), mine = B.filter(b => b.id !== 'esun'), last = series[series.length - 1];
  const pick = (mine.length ? mine : B).slice().sort((a, b) => a.sell - b.sell)[0] || (last && now - Date.parse(last[0]) < 7 * DAY ? { id: 'bot', name: '台灣銀行', sell: last[1], app: null, at: null, day: last[0] } : null);
  if (!pick) return { ok: false, msg: '匯率現在讀不到，等一下再試' };
  const p = pick.sell, today = tpe(now), S = series.filter(x => x[0] < today && now - Date.parse(x[0]) <= 366 * DAY);
  const per = [30, 90, 365].map(d => { const a = S.filter(x => now - Date.parse(x[0]) <= (d + 1) * DAY).map(x => x[1]); if (a.length < d * .5) return null; const avg = a.reduce((s, v) => s + v, 0) / a.length; return { d, avg: r2(avg), lo: Math.min(...a), hi: Math.max(...a), diff: Math.round((p / avg - 1) * 1e3) / 10 }; }).filter(Boolean);
  const m = per.find(x => x.d === 30), y = per.find(x => x.d === 365), pos = y && y.hi > y.lo ? Math.max(0, Math.min(100, Math.round((p - y.lo) / (y.hi - y.lo) * 100))) : null;
  const low = (m && m.diff <= -1) || (pos != null && pos <= 30), high = (m && m.diff >= 1) || (pos != null && pos >= 80), sig = !m && !y ? '' : low && !high ? 'low' : high && !low ? 'high' : 'mid';
  const vs = (x, n) => x.diff ? '比' + n + '平均' + (x.diff < 0 ? '便宜 ' : '貴 ') + Math.abs(x.diff) + '%' : '和' + n + '平均一樣';
  return { ok: true, src, price: p, bank: pick.name, at: pick.at, day: pick.day || null, sig, label: { low: '相對便宜', mid: '普通', high: '偏貴' }[sig] || '', why: [m && vs(m, ' 30 天'), y && vs(y, '一年')].filter(Boolean).join('，'), pos, per, banks: B.slice().sort((a, b) => a.sell - b.sell), series: S.concat([[today, p]]) };
}

export async function aud(now = Date.now(), F = fetch) {
  const get = (u, o) => F(u, { headers: UA, signal: AbortSignal.timeout(15e3), ...o }).then(r => { if (!r.ok) throw new Error(r.status); return r; }), soft = p => p.catch(() => null);
  const [c, e, z, h] = await Promise.all([
    soft(get('https://www.cathaybk.com.tw/cathaybk/personal/product/deposit/currency-billboard/').then(r => r.text()).then(cathay)),
    soft(get('https://www.esunbank.com/api/client/ExchangeRate/LastRateInfo', { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).then(esun)),
    soft(get('https://forex.cnyes.com/currency/AUD/TWD/bank/current').then(r => r.text())),
    soft(get('https://raw.githubusercontent.com/Shawn0604/podcast-collection/main/data/latest/aud-twd.json').then(r => r.json()).then(j => j.series))]);
  const good = a => Array.isArray(a) && a.length > 100 && now - Date.parse(a[a.length - 1][0]) < 15 * DAY;  // 過年連假會停一個多星期
  if (good(h)) return model([c, z && ctbc(z, c), e], h, now);
  const f = await soft(get(BOT(now)).then(r => r.json()).then(bot)); if (good(f)) return model([c, z && ctbc(z, c), e], f, now);
  const y = await soft(get('https://query1.finance.yahoo.com/v8/finance/chart/AUDTWD=X?range=1y&interval=1d').then(r => r.json()).then(yahoo)) || [];
  return model([c, z && ctbc(z, c), e], y, now, 'yahoo');
}
