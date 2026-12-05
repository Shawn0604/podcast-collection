#!/usr/bin/env node
// 每週重算出片邏輯（使用者 2026-12-05：「每週真的去執行，依據大家的喜好有所調整，而不是在唬爛」）
// 只看「同類」（使用者同一天：長的 Reels 就算熱度很高也不算同類，我們也學不來）：
//   research/shorts-watchlist.json 標 peer: true 的頻道（中文、台灣財經、靠畫面和配音講，不是真人主講、新聞台或談話節目片段），而且影片 ≤ 90 秒
// 1. 同類頻道的 Shorts 頁往前翻（一頁約 48 支），新影片記進 data/research/shorts-archive.json（只存同類）
// 2. YouTube 官方 API（videos.list，一次 50 支、1 單位；用 YOUTUBE_* secrets）補發片日 p、長度 d、精確觀看 v；
//    沒有授權（本機）才退回播放器資料一支一支抓，YouTube 一要求確認不是機器人就停，不硬闖
// 3. 只用「發片 7–35 天」的同類影片：觀看大致穩了、是最近的喜好、觀看是這次的新數字
// 4. 每支用「觀看 ÷ 該頻道中位數」（一個頻道最多 60 支），多變數迴歸＋bootstrap 90% 區間，重算 research/logic-rules.json 每一條規則的倍數，和同類基準比
// 5. 我們自己的 FB 短影音（data/learning/table.json，發了 72 小時以上）用同樣的特徵分組，看每千人觸及帶來的追蹤是不是同一個方向
// 6. 找正在變熱的題材（topics）
// 7. 每週只出題、每天的 A/B 決定（使用者 2026-12-05：「改成只排實驗」）：
//    同類連兩週變了、我們自己的 FB 也相反（兩邊同意）→ soften／revise，週報 routine 直接改；
//    兩邊不一致的規則、連兩週變熱的題材 → experiment：照 research/logic-rules.json 的 test／topic_test 排進 research/experiments.json 最前面
//    （一週最多一條規則、一個題材；比完 4 週內不再排），tool/experiments.js 每晚接著開始、決定、套用；
//    排隊中的題材退燒就拿掉，採用過的題材同類連兩週不熱就從 short-logic.md〈自動實驗採用的做法〉拿掉
// 8. 寫 data/research/logic-check.json：每條 verdict（成立／不明顯／減弱／反轉／改變／樣本不足）與 action（keep／watch／wait／experiment／soften／revise），
//    queued（這週排的實驗），警訊（追蹤率連兩週掉三成、該重抽 FB 樣本、上週該改沒改）
// 週一週報 routine 照 routine/logic-check-prompt.txt 讀它：只有 soften／revise 改 routine/short-logic.md，記在〈修改紀錄〉
//   node tool/logic_check.js                         更新存檔、重算、寫檔
//   node tool/logic_check.js --dry                   只印結果，不寫檔
//   node tool/logic_check.js --baseline-days 90           同類基準：發片 7–90 天的同類影片（往前翻到 25 頁），寫回 research/logic-rules.json，再照常重算
//   node tool/logic_check.js --baseline <yt_shorts.json>   改用 2026-12-04 研究樣本的同類部分當基準（只有約 140 支，區間很寬，備用）
//   node tool/logic_check.js --seed <檔案> <YYYY-MM-DD>     把舊快照或研究樣本補進存檔（一次性）
//   --shorts <檔案>  改讀別的快照（本機測試用，不動 data/research/shorts.json）；--no-fetch  不補發片日和長度
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const P = {
  shorts: path.join(root, 'data', 'research', 'shorts.json'),
  archive: path.join(root, 'data', 'research', 'shorts-archive.json'),
  out: path.join(root, 'data', 'research', 'logic-check.json'),
  rules: path.join(root, 'research', 'logic-rules.json'),
  table: path.join(root, 'data', 'learning', 'table.json'),
  logic: path.join(root, 'routine', 'short-logic.md'),
  watchlist: path.join(root, 'research', 'shorts-watchlist.json'),
  exps: process.env.EXP_FILE || path.join(root, 'research', 'experiments.json'),
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MIN_AGE = 7, MAX_AGE = 35, MIN_PER_CH = 8, MAX_PER_CH = 60, MIN_N = 200, MIN_WITH = 20, KEEP_DAYS = 120, BOOT = 300;
const CHANGE_ACTIONS = ['soften', 'revise'];   // 週報 routine 直接改的（其他的排進 A/B 實驗）

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const taipeiDate = iso => new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
const median = a => { const s = a.slice().sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const quant = (s, q) => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
const r2 = x => Math.round(x * 100) / 100;
const clean = t => String(t || '').replace(/#\S+/g, '').trim();
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 特徵：標題 → true/false
function compile(defs) {
  const out = {};
  for (const [k, v] of Object.entries(defs)) {
    if (v.len_max) { out[k] = t => clean(t).length <= v.len_max; continue; }
    const re = new RegExp(v.re, v.flags || '');
    out[k] = v.not ? t => !re.test(clean(t)) : t => re.test(clean(t));
  }
  return out;
}

// 1. 存檔：每支第一次看到的日期 f、最後一次看到 s、最新觀看 v、發片日 p、長度 d（秒）
function updateArchive(arch, snap, date, keep = () => true) {
  arch = arch && arch.videos ? arch : { note: 'tool/logic_check.js 累積的同類頻道 Shorts（只存同類，其他頻道看 data/research/shorts.json）：h＝頻道、l＝語言、t＝標題、f＝第一次看到的日期（台北）、s＝最後一次看到、v＝最新觀看、p＝發片日（台北）、d＝長度秒數；超過 ' + KEEP_DAYS + ' 天沒再看到就刪', videos: {} };
  const older = arch.updated && date < arch.updated;
  for (const ch of (snap.channels || []).filter(keep)) for (const s of ch.shorts || []) {
    if (s.views == null || !s.id) continue;
    const a = arch.videos[s.id];
    if (!a) arch.videos[s.id] = { h: decodeURIComponent(ch.handle), l: ch.lang || '', t: s.title, f: date, s: date, v: s.views };
    else if (!older) { a.s = date; a.v = s.views; a.t = s.title; if (date < a.f) a.f = date; }
    else if (date < a.f) a.f = date;
  }
  for (const [id, a] of Object.entries(arch.videos)) if (days(date, a.s || a.f) > KEEP_DAYS) delete arch.videos[id];
  if (!older) arch.updated = date;
  return arch;
}

// 補發片日和長度：YouTube 播放器資料（youtubei/v1/player，一支約 7KB、0.15 秒；Shorts 頁本身不給這兩個）
async function videoInfo(id) {
  const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ videoId: id, context: { client: { clientName: 'WEB', clientVersion: '2.20241201.00.00', hl: 'zh-TW' } } }),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const st = (j.playabilityStatus || {}).status;
  if (st === 'LOGIN_REQUIRED') { const e = new Error('YouTube 要求確認不是機器人'); e.botCheck = true; throw e; }
  const vd = j.videoDetails || {};
  const d = +vd.lengthSeconds || null;
  const pub = ((j.microformat || {}).playerMicroformatRenderer || {}).publishDate;
  if (!d || !pub) throw new Error('沒有長度或發片日（' + (st || '?') + '）');
  return { d, p: taipeiDate(pub) };
}
// 新影片補發片日、長度：一支一支慢慢抓（間隔 0.4 秒）；YouTube 一要求確認不是機器人就停，不硬闖，下週再補
// 存檔裡同一頻道的順序是 Shorts 頁的順序（新到舊）：抓到比 cutoff 天還舊的，這個頻道後面還沒補的就是更舊的，直接刪掉不抓（date 給了才這樣做）
async function enrich(arch, want, { limit = 600, get = videoInfo, gap = 400, date = null, cutoff = MAX_AGE } = {}) {
  const ids = Object.entries(arch.videos).filter(([id, a]) => (a.p == null || a.d == null) && !(a.fail >= 3) && want(a)).map(([id]) => id).slice(0, limit);
  let ok = 0, bad = 0, botCheck = false, dropped = 0;
  const tooOld = new Set();
  for (const id of ids) {
    const a = arch.videos[id];
    if (!a) continue;
    if (tooOld.has(a.h)) { delete arch.videos[id]; dropped++; continue; }
    try { Object.assign(a, await get(id)); delete a.fail; ok++; if (date && days(date, a.p) > cutoff) tooOld.add(a.h); }
    catch (e) { if (e.botCheck) { botCheck = true; break; } bad++; a.fail = (a.fail || 0) + 1; }   // 失敗 3 次（下架、私人）就不再抓
    if (gap) await new Promise(r => setTimeout(r, gap));
  }
  return { tried: ids.length, ok, bad, botCheck, dropped };
}

// 官方 API：沒有發片日的、發片 7–maxAge 天的（更新觀看）一起查，一次 50 支；查不到的（下架、私人）刪掉
async function enrichApi(arch, want, date, maxAge, yt, tok) {
  const ids = Object.entries(arch.videos).filter(([id, a]) => want(a) && (!a.p || !a.d || (days(date, a.p) >= MIN_AGE && days(date, a.p) <= maxAge))).map(([id]) => id);
  let ok = 0, gone = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50), got = await yt.videos(tok, batch);
    for (const id of batch) {
      const x = got[id];
      if (!x || !x.published || !x.len) { delete arch.videos[id]; gone++; continue; }
      Object.assign(arch.videos[id], { p: taipeiDate(x.published), d: x.len, v: x.views, s: date }); delete arch.videos[id].fail; ok++;
    }
  }
  return { tried: ids.length, ok, gone, calls: Math.ceil(ids.length / 50) };
}

// 同類頻道的觀看：翻 Shorts 頁（一頁約 48 支、一次請求就有觀看），一週發幾十支的頻道只看第一頁會漏。
// 翻到這頁看得到發片日的影片全都超過 maxAge 天、或沒有下一頁就停；每支記這次的觀看 v、s＝這次
const BROWSE = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const { views: parseViews } = require('./fetch_shorts.js');
function lockups(obj) {
  const vids = []; let token = null;
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.shortsLockupViewModel) {
      const v = o.shortsLockupViewModel, cmd = v.onTap && v.onTap.innertubeCommand, id = cmd && cmd.reelWatchEndpoint && cmd.reelWatchEndpoint.videoId;
      const om = v.overlayMetadata || {}, title = om.primaryText && om.primaryText.content;
      const vt = (om.secondaryText && om.secondaryText.content) || '';
      if (id && title) vids.push({ id, title, views: parseViews(vt.replace(/^觀看次數：/, '')) });
      return;
    }
    // 下一頁＝影片格子（richGridRenderer）最後那一項；頁面後面還有別的 continuation（篩選鈕、其他區塊），只取第一個
    if (o.continuationItemRenderer) { const t = (((o.continuationItemRenderer.continuationEndpoint || {}).continuationCommand) || {}).token; if (t && !token) token = t; return; }
    for (const k in o) walk(o[k]);
  })(obj);
  return { vids, token };
}
async function backfill(arch, handle, date, { maxPages = 8, maxAge = MAX_AGE } = {}) {
  const html = await (await fetch('https://www.youtube.com/' + handle + '/shorts', { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW' }, signal: AbortSignal.timeout(30000) })).text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('沒有 ytInitialData');
  let page = lockups(JSON.parse(m[1])), added = 0, seen = 0, pages = 1;
  for (;;) {
    for (const v of page.vids) {
      if (v.views == null) continue;
      const a = arch.videos[v.id];
      if (!a) { arch.videos[v.id] = { h: decodeURIComponent(handle), l: 'zh', t: v.title, f: date, s: date, v: v.views }; added++; }
      else { a.s = date; a.v = v.views; }
      seen++;
    }
    const dated = page.vids.map(v => arch.videos[v.id]).filter(a => a && a.p);
    const allOld = dated.length && dated.every(a => days(date, a.p) > maxAge);
    if (!page.token || allOld || pages >= maxPages) break;
    await new Promise(r => setTimeout(r, 800));
    const r = await fetch(BROWSE, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ continuation: page.token, context: { client: { clientName: 'WEB', clientVersion: '2.20241201.00.00', hl: 'zh-TW' } } }) });
    if (!r.ok) break;
    page = lockups(await r.json()); pages++;
  }
  return { added, seen, pages };
}

// 同類：watchlist 標 peer: true 的頻道、≤ max_seconds 秒
function peerSet(watchlist, cfg) {
  return { handles: new Set(((watchlist && watchlist.channels) || []).filter(c => c.peer).map(c => decodeURIComponent(c.handle))), max: (cfg.peer && cfg.peer.max_seconds) || 90 };
}
const isPeer = (a, peer) => a.l === 'zh' && peer.handles.has(a.h);

// 2. 這週的樣本：同類、發片 7–35 天、這次還抓得到
function sampleFromArchive(arch, date, peer, minAge = MIN_AGE, maxAge = MAX_AGE) {
  const by = {};
  for (const [id, a] of Object.entries(arch.videos || {})) {
    if (!isPeer(a, peer) || a.s !== date || !a.v || !a.p || !a.d || a.d > peer.max) continue;
    const age = days(date, a.p);
    if (age < minAge || age > maxAge) continue;
    (by[a.h] = by[a.h] || []).push({ id, ch: a.h, title: a.t, views: a.v, d: a.d });
  }
  return normalize(by);
}
// 每支用「觀看 ÷ 該頻道中位數」；一個頻道最多取 MAX_PER_CH 支（固定的亂數順序），避免發片量大的頻道（亞洲錢劇場一週上百支）主導結論
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function normalize(by) {
  const rows = [];
  for (const vs of Object.values(by)) {
    if (vs.length < MIN_PER_CH) continue;
    const m = median(vs.map(v => v.views));
    if (!(m > 0)) continue;
    const pick = vs.length > MAX_PER_CH ? vs.slice().sort((a, b) => hash(a.id) - hash(b.id)).slice(0, MAX_PER_CH) : vs;
    for (const v of pick) if (v.views > 0) rows.push(Object.assign(v, { ratio: v.views / m }));
  }
  return rows;
}
// 基準：2026-12-04 研究的 yt_shorts.json（每個頻道最新約 48 支）裡的同類，觀看用研究當天的；發片日、長度從存檔拿；發片未滿 3 天的不算
function sampleFromStudy(list, arch, peer) {
  const by = {};
  for (const ch of list) {
    const h = decodeURIComponent(ch.url.replace(/^\//, ''));
    if (!peer.handles.has(h)) continue;
    by[h] = (ch.shorts || []).filter(s => { const a = arch.videos[s.id]; return s.views && a && a.d && a.p && a.d <= peer.max && days('2026-12-04', a.p) >= 3; })
      .map(s => ({ id: s.id, ch: h, title: s.title, views: s.views, d: arch.videos[s.id].d }));
  }
  return normalize(by);
}

// 3. 多變數迴歸（log2 倍數）＋bootstrap
function ols(X, y) {
  const p = X[0].length, A = Array.from({ length: p }, () => new Float64Array(p + 1));
  for (let i = 0; i < X.length; i++) { const x = X[i]; for (let j = 0; j < p; j++) { if (!x[j]) continue; for (let k = 0; k < p; k++) A[j][k] += x[j] * x[k]; A[j][p] += x[j] * y[i]; } }
  for (let j = 0; j < p; j++) A[j][j] += 1e-6 * X.length;
  for (let c = 0; c < p; c++) {
    let m = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
    [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < p; r++) { if (r === c || !A[r][c]) continue; const f = A[r][c] / A[c][c]; for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, j) => row[p] / row[j]);
}
function analyze(rows, cfg, feats) {
  for (const r of rows) { r.lr = Math.log2(r.ratio); r.f = {}; for (const [n, fn] of Object.entries(feats)) r.f[n] = fn(r.title) ? 1 : 0; }
  const names = [...new Set([...cfg.rules.map(r => r.feature), ...cfg.controls])];
  const count = n => rows.reduce((s, r) => s + r.f[n], 0);
  const use = names.filter(n => count(n) >= 15 && rows.length - count(n) >= 15);
  const eff = {};
  if (!use.length || rows.length < 60) return eff;
  const X = rows.map(r => [1, ...use.map(n => r.f[n])]), y = rows.map(r => r.lr);
  const b = ols(X, y), rand = rng(1), boots = use.map(() => []);
  for (let i = 0; i < BOOT; i++) {
    const idx = rows.map(() => Math.floor(rand() * rows.length));
    const bb = ols(idx.map(j => X[j]), idx.map(j => y[j]));
    use.forEach((n, k) => boots[k].push(bb[k + 1]));
  }
  const sorted = rows.slice().sort((a, c) => c.ratio - a.ratio);
  const top = sorted.slice(0, Math.ceil(rows.length * 0.2)), bottom = sorted.slice(Math.floor(rows.length * 0.5));
  const pct = (g, n) => Math.round(g.reduce((s, r) => s + r.f[n], 0) / g.length * 100);
  use.forEach((n, k) => {
    const s = boots[k].sort((p, q) => p - q);
    eff[n] = { x: r2(2 ** b[k + 1]), lo: r2(2 ** quant(s, 0.05)), hi: r2(2 ** quant(s, 0.95)), n: count(n), top: pct(top, n), bottom: pct(bottom, n) };
  });
  return eff;
}
// 題材：有和沒有的中位數倍數差（單變數）＋bootstrap
function uni(rows, test) {
  const a = rows.filter(r => test(r.title)), b = rows.filter(r => !test(r.title));
  if (a.length < MIN_WITH || b.length < MIN_WITH) return null;
  const al = a.map(r => r.lr), bl = b.map(r => r.lr), rand = rng(7), d = [];
  for (let i = 0; i < BOOT; i++) d.push(median(al.map(() => al[Math.floor(rand() * al.length)])) - median(bl.map(() => bl[Math.floor(rand() * bl.length)])));
  d.sort((p, q) => p - q);
  const ex = a.slice().sort((p, q) => q.ratio - p.ratio).slice(0, 3).map(r => ({ title: clean(r.title).slice(0, 60), ch: r.ch, ratio: r2(r.ratio) }));
  return { x: r2(2 ** (median(al) - median(bl))), lo: r2(2 ** quant(d, 0.05)), hi: r2(2 ** quant(d, 0.95)), n: a.length, channels: new Set(a.map(r => r.ch)).size, examples: ex };
}

// 4. 判斷
function verdict(rule, e) {
  if (!e || e.n < MIN_WITH) return '樣本不足';
  const base = rule.baseline && rule.baseline.x;
  if (rule.expect === 'none') return (e.lo <= 1 && e.hi >= 1) || (e.x >= 0.87 && e.x <= 1.15) ? '成立' : '改變';
  const up = rule.expect === 'up';
  if (up ? e.lo > 1 : e.hi < 1) return '成立';
  if (up ? e.hi < 1 : e.lo > 1) return '反轉';
  // 區間跨過 1：基準本身就跨過 1＝YouTube 標題一直看不出來（這條靠 FB 和我們自己的資料），照實寫「不明顯」
  if (rule.baseline && rule.baseline.lo <= 1 && rule.baseline.hi >= 1) return '不明顯';
  // 基準還在區間裡＝只是這週樣本小、區間寬，不算變；基準在區間外＝效果明顯變小
  if (base && base >= e.lo && base <= e.hi) return '成立';
  return '減弱';
}
function oursFor(rule, ours) {
  const o = ours && ours.features[rule.feature];
  if (!o || rule.expect === 'none') return 'n/a';
  if (o.with.n < 8 || o.without.n < 8 || o.with.per1k == null || o.without.per1k == null) return '樣本不足';
  const r = o.with.per1k / Math.max(o.without.per1k, 0.01);
  const helps = r >= 1.2, hurts = r <= 1 / 1.2;
  if (rule.expect === 'up') return helps ? '同方向' : hurts ? '相反' : '沒差';
  return hurts ? '同方向' : helps ? '相反' : '沒差';
}
const BAD = ['減弱', '反轉', '改變'];
// 每週只出題、每天的 A/B 決定（使用者 2026-12-05：「改成只排實驗」）：
// 同類連兩週變了、我們自己的 FB 也相反（兩邊指向同一邊）才直接改（soften／revise）；
// 兩邊不一致（同類變了但我們的資料沒跟著變，或同類沒變但我們的資料相反）→ experiment，排進 research/experiments.json，由每天的 A/B 決定
function action(v, streak, ours) {
  if (v === '樣本不足') return ours === '相反' ? 'experiment' : 'wait';
  if (!BAD.includes(v)) return ours === '相反' ? 'experiment' : 'keep';
  if (streak < 2) return ours === '相反' ? 'experiment' : 'watch';
  if (ours === '相反') return v === '減弱' ? 'soften' : 'revise';
  if (ours === '同方向' && v === '減弱') return 'keep';   // 同類只是變小、我們自己的資料照樣成立
  return 'experiment';
}

// ---- 排進自動實驗（tool/experiments.js 每晚接著開始、決定、套用）----
const RETEST_DAYS = 28;   // 同一條規則、同一個題材，比完 4 週內不再排
// 我們自己的 A/B 有答案之後（使用者 2026-12-05：「B 比 A 好，但如果去看同類頻道發現 A 比 B 好，你怎麼去調整」）：
// 證據排名：我們自己的 A/B（同一天一 A 一 B、隨機分組）＞ 我們 FB 的前後比 ＞ 同類頻道（YouTube、一般觀眾，只是相關）。
// 同類和我們的 A/B 一致、或同類沒有明確方向 → 照我們的；相反 → 先照我們的、每週記下來；連兩週相反、而且我們的結果已經 4 週以上 → 排「重新驗證」
// （同樣兩組再測一次：環境可能變了，例如觀眾膩了），重新驗證說了算；有我們自己的 A/B 的規則，同類再怎麼變都不直接改
const ownResult = (items, id) => items.filter(e => e.source_rule === id && e.kind !== 'observe' && e.status === 'decided' && e.result && (e.result.winner === 'A' || e.result.winner === 'B'))
  .map(e => ({ id: e.id, decided: e.result.decided, winner: e.flip ? (e.result.winner === 'A' ? 'B' : 'A') : e.result.winner })).sort((a, b) => a.decided < b.decided ? 1 : -1)[0] || null;
// 同類支持哪一組：test.holds＝規則成立時是哪一組（台灣關成立＝A 照原本；有名人成立＝B 名人當主角）；同類連兩週變了就是另一組
const favOf = (rule, r) => { const h = rule.test && rule.test.holds; if (!h) return null;
  if (r.verdict === '成立') return h;
  if (BAD.includes(r.verdict) && r.streak >= 2) return h === 'A' ? 'B' : 'A';
  return null; };
const plusD = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const mdOf = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
// 重新驗證：現在的做法當 A。現在是 B（B 贏過）就把兩組對調、B＝改回原本，改回原本贏了才拿掉那一條（flip）
function retestOf(rule, own, items, r, date, cfg) {
  const e = makeTest(rule.test, { name: rule.name, x: r.now ? r.now.x : '' }, { source_rule: rule.id, retest_of: own.id }, cfg, items, date);
  e.title = '重新驗證：' + e.title;
  e.why = '每週重算 ' + date + '：同類「' + rule.name + '」' + r.verdict + '，連 ' + r.conflict + ' 週和我們自己的 A/B（' + own.id + '，' + own.decided + ' ' + own.winner + ' 比較好）相反；可能環境變了，同樣兩組再測一次，結果一樣就照舊';
  if (own.winner === 'B') {
    const arms = { A: '現在的做法：' + e.arms.B, B: '改回原本：' + e.arms.A }, ins = e.instruction_a, insA = e.instruction;
    Object.assign(e, { arms, instruction: ins, instruction_a: insA, apply: { B: [{ logic_remove: own.id }] }, flip: true });
    if (e.verify) e.verify = Object.assign({}, e.verify, { not: !e.verify.not });
  }
  return e;
}
const fill = (o, vars) => typeof o === 'string' ? o.replace(/\{(name|x|id|date)\}/g, (m, k) => vars[k] != null ? String(vars[k]) : m)
  : Array.isArray(o) ? o.map(x => fill(x, vars)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(v, vars)])) : o;
function nextId(items) { return 'E' + (Math.max(0, ...items.map(e => +((/^E(\d+)$/.exec(e.id) || [])[1] || 0))) + 1); }
// verify.feature：用 research/logic-rules.json 的特徵（B 組要「有」這個特徵；not: true＝B 組要「沒有」）
function verifyOf(v, cfg) {
  if (!v || !v.feature) return v || null;
  const f = cfg.features[v.feature];
  return Object.assign({ field: v.field || 'title', re: f.re }, f.flags ? { flags: f.flags } : {}, !!f.not !== !!v.not ? { not: true } : {});
}
function testOf(items, key, val, date) {
  const hit = items.filter(e => e[key] === val && (e.status === 'queued' || e.status === 'running' || (e.status === 'decided' && e.result && days(date, e.result.decided) < RETEST_DAYS)));
  return hit.length ? { id: hit[0].id, status: hit[0].status, decided: hit[0].result ? hit[0].result.decided : null } : null;
}
function makeTest(tpl, vars, extra, cfg, items, date) {
  const id = nextId(items), t = fill(tpl, Object.assign({ id, date }, vars));
  return Object.assign({ id, title: t.title, kind: 'writing', unit: 'main', arms: t.arms, arm_by: { type: 'tag' }, verify: verifyOf(t.verify, cfg),
    design: 'pair', pattern: 2, metric: t.metric || 'views24', also: t.also || [], min_n: 5, max_n: 12,
    instruction: t.instruction, instruction_a: t.instruction_a, apply: t.apply || {}, status: 'queued', days: {}, source: 'weekly', queued: date }, extra);
}
// 新的放在排隊最前面（題材會退燒、同類的證據是新的），一週最多一條規則、一個題材
function enqueue(items, e) {
  const i = items.findIndex(x => x.status === 'queued');
  if (i < 0) items.push(e); else items.splice(i, 0, e);
}
// 出片邏輯〈自動實驗採用的做法〉裡某個實驗加的那一行拿掉
function dropLogicLine(md, id) {
  const H = '## 自動實驗採用的做法', i = md.indexOf(H);
  if (i < 0) return md;
  const j = md.indexOf('\n## ', i + H.length), end = j < 0 ? md.length : j;
  const body = md.slice(i, end).split('\n').filter(l => !(l.startsWith('- ') && l.includes('自動實驗 ' + id + '：'))).join('\n');
  return md.slice(0, i) + body + md.slice(end);
}

// 我們自己的 FB 短影音（主影片＋精華，標題＝第一句）
function oursData(table, feats, cfg) {
  const rows = (table && table.rows || []).filter(r => r.platform === 'facebook' && r.lang === 'zh' && r.type === 'video' && r.fb && r.fb.reach != null && r.age_h >= 72);
  const grp = g => { const reach = g.reduce((s, r) => s + r.fb.reach, 0), follows = g.reduce((s, r) => s + (r.fb.follows || 0), 0); return { n: g.length, reach, follows, per1k: reach ? r2(follows / reach * 1000) : null, median_reach: median(g.map(r => r.fb.reach)) }; };
  const features = {};
  for (const name of new Set([...cfg.rules.map(r => r.feature), ...(cfg.ours_extra || [])])) {
    const fn = feats[name];
    features[name] = { with: grp(rows.filter(r => fn(r.title))), without: grp(rows.filter(r => !fn(r.title))) };
  }
  const fr = table && table.follow_rate && table.follow_rate['7d|zh|all'];
  return { n: rows.length, per1k_7d: fr ? fr.per1k : null, features, extra: Object.fromEntries((cfg.ours_extra || []).map(n => [n, features[n]])) };
}

// short-logic.md〈修改紀錄〉裡的日期
function logDates(md) {
  const i = md.indexOf('## 修改紀錄');
  if (i < 0) return [];
  return [...md.slice(i).matchAll(/^- (\d{4}-\d{2}-\d{2})/gm)].map(m => m[1]);
}

// arch 要先 updateArchive、enrich 過（main 做；測試直接給）
function run({ arch, cfg, peer, table, md, prev, date, snapshotAt, fetchNote = null, minAge = MIN_AGE, exps = null }) {
  const feats = compile(cfg.features);
  const rows = sampleFromArchive(arch, date, peer, minAge);
  const enough = rows.length >= MIN_N;
  const eff = enough ? analyze(rows, cfg, feats) : {};
  if (!enough) for (const r of rows) r.lr = Math.log2(r.ratio);
  const ours = oursData(table, feats, cfg);
  // 5 天內的舊紀錄算同一週（重跑、補跑時取代，不會變成「連兩週」）
  const history = ((prev && prev.history) || []).filter(h => days(date, h.date) >= 5);
  const last = history[0];
  const streakOf = (id, v) => { let s = BAD.includes(v) ? 1 : 0; if (!s) return 0; for (const h of history) { if (BAD.includes((h.verdicts || {})[id])) s++; else break; } return s; };
  const rules = cfg.rules.map(rule => {
    const e = eff[rule.feature] || null;
    const v = enough ? verdict(rule, e) : '樣本不足';
    const o = oursFor(rule, ours);
    const streak = streakOf(rule.id, v);
    const ex = enough ? rows.filter(r => r.f[rule.feature]).sort((a, b) => b.ratio - a.ratio).slice(0, 3).map(r => ({ title: clean(r.title).slice(0, 60), ch: r.ch, ratio: r2(r.ratio) })) : [];
    return { id: rule.id, section: rule.section, name: rule.name, expect: rule.expect, baseline: rule.baseline, now: e, verdict: v, streak, ours: o, ours_detail: ours.features[rule.feature], action: action(v, streak, o), examples: ex };
  });
  // 題材
  const ruleFeat = new Set(cfg.rules.map(r => r.feature));
  const topics = [];
  if (enough) for (const [name, re] of Object.entries(cfg.topics || {})) {
    const u = uni(rows, (rx => t => rx.test(clean(t)))(new RegExp(re, 'i')));
    if (u) topics.push(Object.assign({ name }, u));
  }
  topics.sort((a, b) => b.lo - a.lo);
  const hot = topics.filter(t => t.lo > 1.2 && t.channels >= 3);
  const lastHot = new Set((last && last.hot) || []);
  // 排實驗：兩邊不一致的規則、連兩週變熱的題材（exps＝research/experiments.json；沒給就只判斷、不排）
  const items = exps ? (exps.items = exps.items || []) : [];
  const queued = [], dropped = [], expired = [];
  const hotNames = new Set(hot.map(t => t.name));
  for (const r of rules) {
    const rule = cfg.rules.find(x => x.id === r.id);
    const active = testOf(items, 'source_rule', r.id, date);
    const own = ownResult(items, r.id);
    if (own) {
      const fav = favOf(rule, r), conflict = !!fav && fav !== own.winner;
      let run = 0; if (conflict) { run = 1; for (const h of history) { if ((h.conflicts || {})[r.id]) run++; else break; } }
      r.conflict = run;
      r.own = { id: own.id, winner: own.winner, decided: own.decided, fav, conflict: run };
      if (!conflict) { r.action = 'keep'; r.note = fav ? '和我們自己的 A/B（' + own.id + '）一致' : '我們自己的 A/B（' + own.id + '）已經有答案，以它為準'; }
      else if (run < 2 || days(date, own.decided) < RETEST_DAYS) { r.action = 'keep'; r.note = '同類和我們自己的 A/B（' + own.id + '）相反，先以我們的為準' + (run < 2 ? '；下週還相反就重新驗證' : '；' + mdOf(plusD(own.decided, RETEST_DAYS)) + ' 之後還相反就重新驗證'); }
      else {
        r.action = 'retest';
        if (active) { r.test = active; continue; }
        if (!rule.test || !exps || queued.some(q => q.source_rule)) { r.note = '同類連 ' + run + ' 週和我們自己的 A/B（' + own.id + '）相反，要重新驗證，一週只排一個，下週再排'; continue; }
        const e = retestOf(rule, own, items, r, date, cfg);
        enqueue(items, e); queued.push(e); r.test = { id: e.id, status: 'queued', decided: null };
        continue;
      }
    }
    if ((r.action === 'revise' || r.action === 'soften') && active && active.status !== 'decided') { r.action = 'experiment'; r.note = '兩邊都同意，但 ' + active.id + ' 正在比，以 A/B 結果為準'; }
    if (r.action !== 'experiment') continue;
    if (!rule.test) { r.action = 'watch'; r.note = rule.no_test || '沒有實驗做法'; continue; }
    r.test = active;
    if (active || !exps || queued.some(q => q.source_rule)) continue;
    const d = r.ours_detail, oursTxt = d && d.with.n ? '我們自己的 FB ' + r.ours + '（有 ' + d.with.n + ' 支、每千人觸及 ' + d.with.per1k + ' 位追蹤；沒有 ' + d.without.n + ' 支、' + d.without.per1k + ' 位）' : '我們自己的 FB ' + r.ours;
    const e = makeTest(rule.test, { name: rule.name, x: r.now ? r.now.x : '' }, { source_rule: r.id,
      why: '每週重算 ' + date + '：同類「' + rule.name + '」基準 ' + fmt(rule.baseline) + ' → 這週 ' + fmt(r.now) + '，' + r.verdict + (r.streak > 1 ? '（連 ' + r.streak + ' 週）' : '') + '；' + oursTxt + '。兩邊沒有指向同一邊，用 A/B 決定' }, cfg, items, date);
    enqueue(items, e); queued.push(e); r.test = { id: e.id, status: 'queued', decided: null };
  }
  const topicTests = [];
  for (const t of hot.filter(t => lastHot.has(t.name))) {
    const active = testOf(items, 'source_topic', t.name, date);
    let id = active ? active.id : null;
    if (!active && exps && cfg.topic_test && !queued.some(q => q.source_topic)) {
      const ex = (t.examples || [])[0];
      const e = makeTest(cfg.topic_test, { name: t.name, x: t.x }, { source_topic: t.name,
        why: '每週重算 ' + date + '：同類有「' + t.name + '」的影片連兩週明顯比較好，這週 ' + fmt(t) + '，' + t.n + ' 支、' + t.channels + ' 個頻道' + (ex ? '（例：' + ex.title + ' ×' + ex.ratio + '）' : '') }, cfg, items, date);
      e.verify = { field: 'title', re: cfg.topics[t.name], flags: 'i' };
      enqueue(items, e); queued.push(e); id = e.id;
    }
    topicTests.push({ name: t.name, x: t.x, lo: t.lo, hi: t.hi, n: t.n, channels: t.channels, test: id ? { id, status: active ? active.status : 'queued' } : null });
  }
  if (enough) for (const e of items) {
    if (e.source !== 'weekly' || !e.source_topic || hotNames.has(e.source_topic)) continue;
    // 還沒開始就退燒：拿掉；採用過的題材同類連兩週不熱：從出片邏輯拿掉（main 改 short-logic.md）
    if (e.status === 'queued') { e.status = 'dropped'; e.result = { decided: date, winner: 'none', text: '「' + e.title + '」還沒開始，同類這週已經不熱，拿掉' }; dropped.push({ id: e.id, name: e.source_topic }); }
    else if (e.status === 'decided' && e.result && e.result.winner === 'B' && !e.expired && !lastHot.has(e.source_topic)) { e.expired = date; expired.push({ id: e.id, name: e.source_topic }); }
  }
  // 警訊
  const loggedAfter = d => logDates(md).some(x => x >= d);
  const lastChanges = last ? Object.entries(last.actions || {}).filter(([, a]) => CHANGE_ACTIONS.includes(a)).map(([id, a]) => id + ' ' + a) : [];
  const per1kHist = [ours.per1k_7d, ...history.map(h => h.per1k)].filter(x => x != null);
  let followDrop = false;
  if (per1kHist.length >= 6) { const base = per1kHist.slice(2, 6).reduce((s, x) => s + x, 0) / 4; followDrop = base > 0 && per1kHist[0] < base * 0.7 && per1kHist[1] < base * 0.7; }
  const triggers = {
    follow_drop: followDrop,
    fb_sample_due: days(date, cfg.fb_sample.last) >= cfg.fb_sample.every_days || rules.some(r => r.action === 'revise'),
    fb_sample_last: cfg.fb_sample.last,
    unapplied: last && lastChanges.length && !loggedAfter(last.date) ? lastChanges : [],
  };
  const chs = new Set(rows.map(r => r.ch));
  const actions = Object.fromEntries(rules.map(r => [r.id, r.action]));
  for (const t of topicTests) actions['topic:' + t.name] = 'experiment';
  const entry = { date, n: rows.length, verdicts: Object.fromEntries(rules.map(r => [r.id, r.verdict])), actions, hot: hot.map(t => t.name), per1k: ours.per1k_7d,
    conflicts: Object.fromEntries(rules.filter(r => r.conflict).map(r => [r.id, r.conflict])) };
  const out = {
    checked_at: new Date().toISOString(), date, snapshot_at: snapshotAt || null, fetch_note: fetchNote,
    sample: { n: rows.length, channels: chs.size, peer_channels: peer.handles.size, max_seconds: peer.max, min_age: minAge, max_age: MAX_AGE, enough, min_n: MIN_N, archive: Object.keys(arch.videos).length },
    rules, hot: hot.slice(0, 8), cooling: topics.filter(t => lastHot.has(t.name) && t.lo <= 1).map(t => t.name),
    topic_tests: topicTests, ours: { n: ours.n, per1k_7d: ours.per1k_7d, extra: ours.extra }, triggers,
    todo: Object.entries(actions).filter(([, a]) => CHANGE_ACTIONS.includes(a)).map(([id, a]) => id + ' ' + a),
    queued: queued.map(e => ({ id: e.id, title: e.title, rule: e.source_rule || null, topic: e.source_topic || null, retest_of: e.retest_of || null, why: e.why })),
    dropped, expired,
    history: [entry, ...history].slice(0, 26),
  };
  out.summary = summarize(out);
  return { out, arch };
}

function fmt(e) { return e ? '×' + e.x + '（' + e.lo + '–' + e.hi + '）' : '—'; }
function summarize(o) {
  const L = [];
  const what = '同類（' + o.sample.peer_channels + ' 個同類頻道、' + o.sample.max_seconds + ' 秒內、發片 ' + o.sample.min_age + '–' + o.sample.max_age + ' 天）';
  if (!o.sample.enough) L.push(what + '只有 ' + o.sample.n + ' 支，不到 ' + o.sample.min_n + ' 支，這週不判斷，只記錄');
  else L.push(what + ' ' + o.sample.n + ' 支，來自 ' + o.sample.channels + ' 個頻道；' + ['成立', '不明顯', '減弱', '反轉', '改變', '樣本不足'].map(v => [v, o.rules.filter(r => r.verdict === v).length]).filter(([, n]) => n).map(([v, n]) => v + ' ' + n + ' 條').join('、'));
  const ACT = { keep: '不用改', watch: '先看下週', wait: '樣本不夠、不改', soften: '兩邊都同意，直接降成加分', revise: '兩邊都同意，直接改寫' };
  const testTxt = t => !t ? '要排 A/B，一週只排一個，下週再排' : t.status === 'queued' ? 'A/B 待測試（' + t.id + '）' : t.status === 'running' ? 'A/B 正在比（' + t.id + '）' : t.id + ' ' + t.decided + ' 比過，4 週內不再排';
  for (const r of o.rules) L.push(r.name + '：基準 ' + fmt(r.baseline) + ' → 這週 ' + fmt(r.now) + '，' + r.verdict + (r.streak > 1 ? '（連 ' + r.streak + ' 週）' : '') + '；我們自己 ' + r.ours + ' → ' + (r.action === 'experiment' ? testTxt(r.test) : r.action === 'retest' ? '重新驗證' + (r.test ? '：' + testTxt(r.test) : '') : ACT[r.action] || r.action) + (r.note ? '（' + r.note + '）' : ''));
  const LABEL = { date_open: '第一句用日期、來源開頭', num_big: '有大數字' };
  for (const [k, g] of Object.entries(o.ours.extra || {})) if (g) L.push('我們自己的 FB（' + (LABEL[k] || k) + '）：有 ' + g.with.n + ' 支、每千人觸及 ' + g.with.per1k + ' 位追蹤；沒有 ' + g.without.n + ' 支、' + g.without.per1k + ' 位');
  if (o.hot.length) L.push('正在變熱：' + o.hot.slice(0, 5).map(t => t.name + ' ' + fmt(t) + '，' + t.channels + ' 個頻道').join('；'));
  if (o.cooling.length) L.push('上週熱、這週不熱：' + o.cooling.join('、'));
  for (const t of o.topic_tests) L.push('連兩週變熱：' + t.name + ' ' + fmt(t) + ' → ' + testTxt(t.test));
  for (const d of o.dropped) L.push('待測試的 ' + d.id + '（' + d.name + '）同類這週不熱了，拿掉');
  for (const d of o.expired) L.push(d.id + ' 採用的題材「' + d.name + '」同類連兩週不熱，從出片邏輯拿掉');
  if (o.triggers.follow_drop) L.push('警訊：每千人觸及的追蹤連兩週比前 4 週平均少三成以上');
  if (o.triggers.fb_sample_due) L.push('該重抽 FB 同類樣本（上次 ' + o.triggers.fb_sample_last + '）：要使用者在內建瀏覽器登入 FB，開一個 Claude 對話做');
  if (o.triggers.unapplied.length) L.push('警訊：上週該改的沒改，也沒寫原因：' + o.triggers.unapplied.join('、'));
  if (o.fetch_note) L.push(o.fetch_note);
  const end = [];
  if (o.todo.length) end.push('這週直接改（同類和我們自己的資料都同意）：' + o.todo.join('、'));
  if (o.queued.length) end.push('放進待測試：' + o.queued.map(e => e.id + '「' + e.title + '」').join('、'));
  L.push(end.length ? end.join('；') : '這週規則不用改，也沒有新的實驗要排');
  return L;
}

async function main() {
  const argv = process.argv, dry = argv.includes('--dry'), arg = k => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : null; };
  const cfg = readJSON(P.rules), peer = peerSet(readJSON(P.watchlist), cfg);
  let arch = readJSON(P.archive);
  const save = () => { if (!dry) fs.writeFileSync(P.archive, JSON.stringify(arch) + '\n'); };
  // 一次性：把舊的快照（shorts.json 格式）或 2026-12-04 研究的 yt_shorts.json 補進存檔，first_seen 用給的日期
  if (arg('--seed')) {
    const d = readJSON(arg('--seed')), date = argv[argv.indexOf('--seed') + 2];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('用法：--seed <檔案> <YYYY-MM-DD>');
    const snap = Array.isArray(d) ? { channels: d.map(c => ({ handle: c.url.replace(/^\//, ''), lang: 'zh', shorts: c.shorts })) } : d;
    arch = updateArchive(arch, snap, date, ch => peer.handles.has(decodeURIComponent(ch.handle)));
    if (!argv.includes('--no-fetch')) console.log('補發片日和長度', JSON.stringify(await enrich(arch, a => a.l === 'zh')));
    console.log('存檔 ' + Object.keys(arch.videos).length + ' 支');
    return save();
  }
  if (arg('--baseline')) {
    const rows = sampleFromStudy(readJSON(arg('--baseline')), arch, peer);
    const eff = analyze(rows, cfg, compile(cfg.features));
    for (const r of cfg.rules) { const e = eff[r.feature]; r.baseline = e ? { x: e.x, lo: e.lo, hi: e.hi, n: e.n, top: e.top, bottom: e.bottom, N: rows.length, date: '2026-12-04' } : null; console.log(r.name, fmt(e), e ? 'n=' + e.n + ' 最紅 ' + e.top + '% 最冷 ' + e.bottom + '%' : ''); }
    console.log('同類 ' + rows.length + ' 支，' + new Set(rows.map(r => r.ch)).size + ' 個頻道');
    if (!dry) fs.writeFileSync(P.rules, JSON.stringify(cfg, null, 1) + '\n');
    return;
  }
  const snap = readJSON(arg('--shorts') || P.shorts);
  if (!snap || !snap.fetched_at) throw new Error('讀不到 data/research/shorts.json');
  const date = taipeiDate(snap.fetched_at), baseDays = arg('--baseline-days') ? +arg('--baseline-days') : 0;
  let fetchNote = null;
  arch = updateArchive(arch, snap, date, ch => ch.lang === 'zh' && peer.handles.has(decodeURIComponent(ch.handle)));
  for (const [id, a] of Object.entries(arch.videos)) if (!isPeer(a, peer)) delete arch.videos[id];   // 不再是同類的頻道（watchlist 拿掉 peer）就不存
  if (!argv.includes('--no-fetch')) {
    for (const h of peer.handles) {
      try { const b = await backfill(arch, h, date, { maxPages: baseDays ? 25 : 10, maxAge: baseDays || MAX_AGE }); console.log('同類 ' + h + '：翻 ' + b.pages + ' 頁、看到 ' + b.seen + ' 支（新的 ' + b.added + ' 支）'); }
      catch (e) { console.log('同類 ' + h + ' 抓不到：' + e.message); }
    }
    const yt = require('./youtube.js'), auth = yt.loadAuth(process.env), maxAge = baseDays || MAX_AGE;
    if (auth) {
      const e = await enrichApi(arch, a => isPeer(a, peer), date, maxAge, yt, await yt.accessToken(auth));
      console.log('官方 API 查發片日、長度、觀看：' + e.tried + ' 支（' + e.calls + ' 次請求），成功 ' + e.ok + (e.gone ? '，下架或私人 ' + e.gone : ''));
    } else {
      const e = await enrich(arch, a => isPeer(a, peer), { date, cutoff: maxAge });
      console.log('沒有 YouTube 授權，改用播放器資料補發片日和長度：' + e.tried + ' 支，成功 ' + e.ok + (e.bad ? '，失敗 ' + e.bad : '') + (e.dropped ? '，太舊不抓 ' + e.dropped : '') + (e.botCheck ? '（YouTube 要求確認不是機器人，先停）' : ''));
      fetchNote = e.botCheck ? '這次補發片日時被 YouTube 擋下，還有 ' + (e.tried - e.ok - e.bad - e.dropped) + ' 支沒補，下次再補' : null;
    }
    for (const [id, a] of Object.entries(arch.videos)) if (a.p && days(date, a.p) > KEEP_DAYS) delete arch.videos[id];   // 發片超過 120 天的不留
  }
  // 同類基準：發片 7–N 天的同類影片（2026-12-05 第一次建立；規則改過時 routine 會改寫那一條的 baseline）
  if (baseDays) {
    const rows = sampleFromArchive(arch, date, peer, MIN_AGE, baseDays);
    const eff = analyze(rows, cfg, compile(cfg.features));
    for (const r of cfg.rules) { const e = eff[r.feature]; r.baseline = e ? { x: e.x, lo: e.lo, hi: e.hi, n: e.n, top: e.top, bottom: e.bottom, N: rows.length, date, window: MIN_AGE + '–' + baseDays + ' 天' } : null; console.log('基準 ' + r.name, fmt(e), e ? 'n=' + e.n + ' 最紅 ' + e.top + '% 最冷 ' + e.bottom + '%' : ''); }
    console.log('同類基準 ' + rows.length + ' 支，' + new Set(rows.map(r => r.ch)).size + ' 個頻道');
    if (!dry) fs.writeFileSync(P.rules, JSON.stringify(cfg, null, 1) + '\n');
  }
  const md = fs.existsSync(P.logic) ? fs.readFileSync(P.logic, 'utf8').replace(/\r\n/g, '\n') : '';
  // 2026-12-05 起不排 A/B（待測試只放每週模仿檢討從成長最快的同類學來的改動，使用者同意）：只判斷規則、寫報告。
  // 要恢復排實驗設 LOGIC_QUEUE_AB=on（tool/experiments.js 的 AB_SOURCES 也要加 weekly，不然會被拿掉）
  const exps = process.env.LOGIC_QUEUE_AB === 'on' ? readJSON(P.exps, { items: [] }) : null;
  const { out } = run({ arch, cfg, peer, table: readJSON(P.table), md, prev: readJSON(P.out), date, snapshotAt: snap.fetched_at, fetchNote, exps });
  console.log(out.summary.join('\n'));
  if (dry) return;
  save();
  fs.writeFileSync(P.out, JSON.stringify(out, null, 1) + '\n');
  if (exps && (out.queued.length || out.dropped.length || out.expired.length)) fs.writeFileSync(P.exps, JSON.stringify(exps, null, 1) + '\n');
  if (out.expired.length && md) {
    let s = md;
    for (const d of out.expired) s = dropLogicLine(s, d.id);
    s = s.replace(/\n*$/, '\n') + out.expired.map(d => '- ' + date + ' 每週重算：題材「' + d.name + '」同類連兩週不熱，拿掉自動實驗 ' + d.id + ' 加的那一條\n').join('');
    fs.writeFileSync(P.logic, s);
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { updateArchive, sampleFromArchive, enrich, enrichApi, backfill, lockups, peerSet, ols, analyze, verdict, action, oursFor, logDates, run, compile, verifyOf, dropLogicLine, nextId, ownResult, favOf };
