// usage: node tool/fetch_follow.js   （在 fetch_media.js 之後跑，.github/workflows/data.yml）
// 依 site/menu.json 抓讀者「追蹤」項目的新東西，存到 data/latest/follow.json，寄信時（tool/send_mail.js）組成「你追的更新」：
//   - Podcast：從 data/latest/media.json 取各節目的集數
//   - YouTube：讀頻道的「影片」頁（舊的 RSS 已經 404；單支影片頁在 GitHub 上會被要求登入，所以只有標題與連結）
//   - NBA：ESPN 公開 API，每隊的前一場比分、戰績、下一場
// 「新」的判斷：state/follow_seen.json 記每個影片／集數第一次被看到的台北日期。第一次跑（沒有這個檔）全部記成 seed，不算新。
// 有 SEND_API_KEY 時順便讀訂閱者勾了哪些項目（只存人數，不存 email），routine 只為有人追的主題找新聞。
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const OUT = path.join(root, 'data', 'latest', 'follow.json');
const SEEN = path.join(root, 'state', 'follow_seen.json');
const APP_URL = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const KEEP_DAYS = 7;      // follow.json 只留最近幾天第一次看到的
const SEEN_DAYS = 120;    // follow_seen.json 保留多久

const taipeiDate = (t = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(t);
const today = taipeiDate();
const daysAgo = n => taipeiDate(new Date(Date.now() - n * 864e5));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const menu = JSON.parse(fs.readFileSync(path.join(root, 'site', 'menu.json'), 'utf8'));
const group = id => (menu.groups.find(g => g.id === id) || { items: [] }).items;

const seedRun = !fs.existsSync(SEEN);
const seen = seedRun ? {} : JSON.parse(fs.readFileSync(SEEN, 'utf8'));
// 第一次看到就記今天（第一次跑記 seed）；回傳第一次看到的日期
const mark = id => (seen[id] = seen[id] || (seedRun ? 'seed' : today));
const fresh = d => d !== 'seed' && d >= daysAgo(KEEP_DAYS);

async function get(url, json) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-TW,zh;q=0.9' }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return json ? await res.json() : await res.text();
    } catch (e) { if (i) throw e; await sleep(2000); }
  }
}

// ===== Podcast：從 media.json =====
function podcasts(result) {
  const media = JSON.parse(fs.readFileSync(path.join(root, 'data', 'latest', 'media.json'), 'utf8'));
  for (const it of group('podcast')) {
    const show = media.podcasts.find(p => p.source === it.source);
    if (!show) { result.failed.push({ key: it.key, error: 'media.json 沒有這個節目（名稱要和 routine/sources.md 一樣）' }); continue; }
    const eps = show.items.map(e => ({ id: 'pod|' + it.key + '|' + e.title, title: e.title, url: e.url, minutes: e.minutes, published: e.published }))
      .map(e => Object.assign(e, { first_seen: mark(e.id) }))
      .filter(e => fresh(e.first_seen));
    if (eps.length) result.podcasts[it.key] = eps;
  }
}

// ===== YouTube：頻道的「影片」頁 =====
function lockups(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('頁面裡沒有 ytInitialData（可能被擋）');
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.lockupViewModel) {
      const l = o.lockupViewModel, md = l.metadata && l.metadata.lockupMetadataViewModel;
      if (l.contentId && md) {
        const rows = (JSON.stringify(md.metadata || {}).match(/"content":"([^"]+)"/g) || []).map(s => s.slice(11, -1));
        out.push({ id: l.contentId, title: md.title.content, views: rows.find(r => /萬|次|觀看|views/.test(r) || /^[\d.,]+$/.test(r)) || '', ago: rows.find(r => /前|ago/.test(r)) || '' });
      }
      return;
    }
    for (const k in o) walk(o[k]);
  })(JSON.parse(m[1]));
  return out;
}

async function youtube(result) {
  for (const it of group('youtube')) {
    try {
      const vids = lockups(await get('https://www.youtube.com/' + it.handle + '/videos')).slice(0, 8);
      if (!vids.length) throw new Error('沒有讀到影片');
      const news = vids.map(v => ({ id: 'yt|' + v.id, title: v.title, url: 'https://www.youtube.com/watch?v=' + v.id, views: v.views, ago: v.ago }))
        .map(v => Object.assign(v, { first_seen: mark(v.id) }))
        .filter(v => fresh(v.first_seen));
      if (news.length) result.youtube[it.key] = news;
    } catch (e) { result.failed.push({ key: it.key, error: e.message }); }
    await sleep(1500);
  }
}

// ===== NBA：ESPN =====
async function nba(result) {
  for (const it of group('nba')) {
    try {
      const j = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/' + it.espn + '/schedule', true);
      const game = e => {
        const c = e.competitions[0];
        const me = c.competitors.find(x => x.team.abbreviation.toLowerCase() === it.espn);
        const op = c.competitors.find(x => x !== me);
        const score = x => x.score && (x.score.displayValue || x.score);
        return { date: e.date, home: me.homeAway === 'home', opp: op.team.abbreviation.toLowerCase(), opp_name: op.team.displayName, us: score(me), them: score(op), win: !!me.winner };
      };
      const done = j.events.filter(e => e.competitions[0].status.type.completed);
      const next = j.events.find(e => !e.competitions[0].status.type.completed);
      result.nba[it.key] = {
        record: j.team.recordSummary || '',
        standing: j.team.standingSummary || '',
        last: done.length ? game(done[done.length - 1]) : null,
        next: next ? game(next) : null,
      };
    } catch (e) { result.failed.push({ key: it.key, error: e.message }); }
    await sleep(300);
  }
}

// ===== 有人追的項目（人數） =====
async function active(result) {
  if (!process.env.SEND_API_KEY) return;
  try {
    const res = await fetch(APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: process.env.SEND_API_KEY, api: 'subscribers' }) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error);
    for (const s of j.subscribers) for (const k of s.keys || []) result.active[k] = (result.active[k] || 0) + 1;
  } catch (e) { result.failed.push({ key: 'active', error: e.message }); }
}

(async () => {
  const result = { fetched_at: new Date().toISOString(), date: today, seed_run: seedRun, active: {}, podcasts: {}, youtube: {}, nba: {}, failed: [] };
  try { podcasts(result); } catch (e) { result.failed.push({ key: 'podcast', error: e.message }); }
  await youtube(result);
  await nba(result);
  await active(result);

  // follow_seen.json 只留最近 SEEN_DAYS 天（seed 的留著，免得舊影片又變成新的）
  const cut = daysAgo(SEEN_DAYS);
  for (const k of Object.keys(seen)) if (seen[k] !== 'seed' && seen[k] < cut) delete seen[k];
  fs.mkdirSync(path.dirname(SEEN), { recursive: true });
  fs.writeFileSync(SEEN, JSON.stringify(seen, null, 1));
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));

  const n = o => Object.values(o).reduce((a, x) => a + x.length, 0);
  console.log(`follow.json：Podcast ${n(result.podcasts)} 集、YouTube ${n(result.youtube)} 支（最近 ${KEEP_DAYS} 天第一次看到）、NBA ${Object.keys(result.nba).length} 隊、有人追的項目 ${Object.keys(result.active).length} 個${seedRun ? '（第一次跑：現有的全部記成 seed）' : ''}`);
  for (const f of result.failed) console.log('  失敗', f.key, f.error);
})();
