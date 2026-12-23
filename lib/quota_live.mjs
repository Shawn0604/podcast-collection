// 後台〈設定 › 額度〉的即時用量（使用者 2026-12-19：「應該是當前圖示化那些用了多少額度…要有百分比，多少以後不建議繼續用」）
// 每打開一次頁面就查一次：GitHub 今天跑幾次、Facebook API 用量 %、YouTube 今天上傳幾支、Gemini 語音這一輪用幾次、今天寄幾封信
// 回傳 { at, items: { key: { used, limit, unit, pct, warn, note, err } } }；查不到的寫 err，不擋其他項目
import { app, gh } from './admin_data.mjs';

const SHORTS = 'https://fiveminute-shorts.pages.dev';
export const TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];
const tp = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString();  // 台北時間字串
const pct = (u, l) => l ? Math.round(u / l * 100) : null;

// 語音額度台北下午 4 點重置：這一輪從最近一次 16:00 算起
function ttsWindow(now = Date.now()) {
  const d = tp(now).slice(0, 10), start = Date.parse(d + 'T16:00:00+08:00');
  return now >= start ? start : start - 86400e3;
}

async function tts() {
  const start = ttsWindow(), days = [tp(start).slice(0, 10), tp(start + 86400e3).slice(0, 10)];
  const files = [];
  for (const d of days) for (const s of ['', '-b']) files.push(d + s);
  const got = await Promise.all(files.map(f => fetch(SHORTS + '/' + f + '-tts.json', { cf: { cacheTtl: 0 } }).then(r => r.ok ? r.json() : null).catch(() => null)));
  const per = {}; TTS_MODELS.forEach(m => per[m] = 0);
  let videos = 0; const exhausted = new Set();
  got.forEach(j => {
    if (!j || Date.parse(j.at) < start) return;
    videos++;
    Object.entries(j.calls || {}).forEach(([m, n]) => { per[m] = (per[m] || 0) + n; });
    (j.exhausted || []).forEach(m => exhausted.add(m));
  });
  exhausted.forEach(m => { per[m] = Math.max(per[m] || 0, 10); });  // 被 Google 擋過＝這一輪用完
  const used = Object.values(per).reduce((a, b) => a + b, 0);
  return { used, limit: TTS_MODELS.length * 10, unit: '次', videos, since: tp(start).slice(5, 16).replace('T', ' '),
    models: TTS_MODELS.map(m => ({ m, used: per[m], limit: 10 })) };
}

async function github(env) {
  const d = tp().slice(0, 10);
  const r = await gh(env, '/actions/runs?per_page=1&created=' + encodeURIComponent('>=' + d + 'T00:00:00+08:00'));
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  return { used: j.total_count, limit: null, unit: '次' };
}

// Facebook 回應標頭 X-App-Usage／X-Business-Use-Case-Usage：call_count、total_time、total_cputime 都是百分比，到 100 會被擋
async function facebook(env) {
  if (!env.FB_PAGE_TOKEN || !env.FB_PAGE_ID) return { err: '沒有 Facebook 金鑰' };
  const r = await fetch('https://graph.facebook.com/v21.0/' + env.FB_PAGE_ID + '?fields=id&access_token=' + env.FB_PAGE_TOKEN);
  let max = 0;
  const take = o => { if (o && typeof o === 'object') ['call_count', 'total_time', 'total_cputime'].forEach(k => { if (typeof o[k] === 'number') max = Math.max(max, o[k]); }); };
  try { take(JSON.parse(r.headers.get('x-app-usage') || '{}')); } catch (e) { /* 沒有 */ }
  try { take(JSON.parse(r.headers.get('x-page-usage') || '{}')); } catch (e) { /* 沒有 */ }
  try { Object.values(JSON.parse(r.headers.get('x-business-use-case-usage') || '{}')).flat().forEach(take); } catch (e) { /* 沒有 */ }
  return { used: max, limit: 100, unit: '%' };
}

// 助手今天問了幾題（Cloudflare 快取計數，不同機房各算各的，所以是大約）：counts＝{ ask: [用了, 上限], claude: [用了, 上限] }
export const askItem = c => ({ used: c.ask[0], limit: c.ask[1], unit: '題', rows: [{ name: '交給 Claude', used: c.claude[0], limit: c.claude[1], unit: '次' }] });
export async function quotaLive(env, counts) {
  const safe = p => p.catch(e => ({ err: String(e.message || e).slice(0, 120) }));
  const [t, g, f, o] = await Promise.all([safe(tts()), safe(github(env)), safe(facebook(env)), safe(app(env, { api: 'adminOverview' }))]);
  const items = { tts: t, actions: g, facebook: f };
  if (counts) items.ask = askItem(counts);
  // YouTube 一天的額度照太平洋時間午夜重置：數這之後上傳成功的
  if (o && !o.err && o.ok !== false) {
    const la = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
    const laMid = Date.now() - ((la.getHours() * 60 + la.getMinutes()) * 60 + la.getSeconds()) * 1000;
    const ev = (o.social && o.social.events) || [];
    const ok = e => !/fail|skip/.test(e.status);
    items.youtube = { used: ev.filter(e => /^youtube/.test(e.platform) && ok(e) && Date.parse(e.at) >= laMid).length, limit: 10, unit: '支' };
    const today = tp().slice(0, 10);
    items.fbPosts = { used: ev.filter(e => /^facebook/.test(e.platform) && ok(e) && tp(Date.parse(e.at)).slice(0, 10) === today).length };
    const ch = o.byChannel || {};
    items.gmail = { used: (ch.email || 0) + (ch.both || 0), limit: 500, unit: '封' };
  } else { items.youtube = { err: '讀不到發文紀錄' }; items.gmail = { err: '讀不到訂閱者' }; }
  Object.values(items).forEach(x => { if (x && x.limit) x.pct = pct(x.used, x.limit); });
  return { at: new Date().toISOString(), items };
}
