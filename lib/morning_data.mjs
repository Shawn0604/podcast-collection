// 〈早晨日報〉的資料：後台〈早晨日報〉各頁與老闆 App 用
// 2026-12-23 起文章放在網站 /supply/，不再發到粉專「早晨日報」（使用者：「排程放在早上五分鐘的網站裡面就好」）；路徑沿用 morning
// GET /admin/api/morning 回傳：
//   site        列表頁網址
//   posts       已經在網站上的文章，新的在前（照網站的 /supply/index.json，不是用時間猜的）
//   scheduled   排好還沒上線的文章，早的在前；message＝全文，late＝時間過了但網站上還沒有
//   settings    data/watch/channels.json 的 settings（tool/watch.js 照這份跑）
//   channels    追蹤的頻道，每個頻道最近 6 支影片和處理狀態（YouTube RSS＋state/watch.json）
//   fb          發到 Facebook 粉專：on、page（main 早上五分鐘、morning 早晨日報）、hour、today（今天那篇）、queue（後面排隊的，附預計日期）、posted（發過的）
//   films       粉專的動畫（settings.fb.film）：now＝排好和發過的、next＝後面要發的（state making／ready）、每支的 yt＝YouTube 影片編號（還沒傳是空的）、todo＝還沒做的文章；filmRun＝film.yml 最近一次
//   stock       notes＝做好等著寫的筆記、old＝還能補的舊片
//   runs        watch.yml 最近 6 次執行（GitHub，MAIL_DISPATCH_TOKEN）
// repo 是公開的，設定和狀態直接讀 raw.githubusercontent.com，和 Actions 剛推上去的一致，不用等網站部署
import { gh, REPO } from './admin_data.mjs';

const RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/';
const SITE = 'https://fiveminute.today';
const raw = async f => { const r = await fetch(RAW + f + '?t=' + Date.now(), { cf: { cacheTtl: 0 } }); if (!r.ok) throw new Error(f + ' ' + r.status); return /\.md$/.test(f) ? r.text() : r.json(); };
const head = m => (String(m || '').split('\n').find(l => l.trim()) || '').replace(/^【(.*)】$/, '$1').slice(0, 60);

function feedItems(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const g = re => (m[1].match(re) || [])[1] || '';
    const title = g(/<title>([\s\S]*?)<\/title>/).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const link = g(/<link rel="alternate" href="(.*?)"/);
    return { id: g(/<yt:videoId>(.*?)<\/yt:videoId>/), title, published: g(/<published>(.*?)<\/published>/), short: /\/shorts\//.test(link) || /#shorts/i.test(title) };
  });
}

export async function morningData(env, now = Date.now()) {
  const out = { ok: true, site: SITE + '/supply/', scheduled: [], posts: [], settings: null, channels: [], runs: [], errors: [] };
  const err = (where, e) => out.errors.push(where + '：' + String(e && e.message || e).slice(0, 160));
  let cfg = { channels: [] }, st = { seen: {}, tries: {} }, live = null;
  await Promise.all([
    raw('data/watch/channels.json').then(j => cfg = j).catch(e => err('設定', e)),
    raw('state/watch.json').then(j => st = j).catch(e => err('處理紀錄', e)),
    fetch(SITE + '/supply/index.json?t=' + now, { cf: { cacheTtl: 0 } }).then(async r => { if (!r.ok) throw new Error('HTTP ' + r.status); live = (await r.json()).items || []; }).catch(e => err('網站上的文章', e)),
  ]);
  out.settings = cfg.settings || null;
  const jobs = [];
  const hour = String((cfg.settings || {}).post_hour || 7).padStart(2, '0'), slotAt = d => Date.parse(d + 'T' + hour + ':00:00+08:00');
  // 讀不到網站的清單時，時間到了的先當作上線（errors 會寫讀不到）
  const isLive = (id, s) => live ? live.some(x => x.id === id && x.slot === s.slot) : slotAt(s.slot) <= now;
  const items = Object.entries(st.seen || {}).filter(([, v]) => v.slot && v.file).map(([id, v]) => ({ id, slot: v.slot, at: new Date(slotAt(v.slot)).toISOString(), url: SITE + '/supply/' + v.slot + '/',
    head: head(v.head || v.title), channel: v.channel || '', file: v.file, live: isLive(id, v) })).sort((a, b) => a.at < b.at ? 1 : -1);
  // 封面、開頭、幾分鐘讀完：網站清單裡有就用（後台照網站的版面顯示）
  const site = Object.fromEntries((live || []).map(x => [x.id, x]));
  out.posts = items.filter(x => x.live).slice(0, 30).map(x => { const w = site[x.id] || {}; return { ...x, pic: w.pic || 'https://i.ytimg.com/vi/' + x.id + '/hqdefault.jpg', lead: w.lead || '', mins: w.mins || 0, refs: w.refs || 0 }; });
  out.total = items.filter(x => x.live).length;
  out.scheduled = items.filter(x => !x.live).reverse().map(x => ({ ...x, late: slotAt(x.slot) <= now }));
  // Facebook：每天一篇（tool/supply_fb.js 的 queue 同一個順序）；refs＝查證版才發
  const F = (cfg.settings || {}).fb, todayTp = new Date(now + 8 * 3600e3), dayOf = n => new Date(+todayTp + n * 864e5).toISOString().slice(0, 10);
  if (F) {
    const fbAt = d => new Date(Date.parse(d + 'T' + String(F.hour).padStart(2, '0') + ':00:00+08:00')).toISOString();
    const row = x => { const f = st.seen[x.id].fb || {}; return { id: x.id, slot: x.slot, head: x.head, at: f.at || null, day: f.day || null, post: f.post || '', page: f.page || 'main', yt: (st.seen[x.id].yt || {}).id || '', state: f.off ? 'off' : f.live || (f.at && Date.parse(f.at) <= now) ? 'posted' : 'set' }; };
    const done = items.filter(x => st.seen[x.id].fb).map(row).sort((a, b) => a.at < b.at ? 1 : -1), cur = done.find(x => x.day === dayOf(0)) || null;
    const rank = x => { const i = (F.first || []).indexOf(x.id); return i >= 0 ? i : 99 + (F.last || []).indexOf(x.id); }, from = cur || todayTp.getUTCHours() >= 21 ? 1 : 0;
    let wait = items.filter(x => x.live && (site[x.id] || {}).refs && !st.seen[x.id].fb && !st.seen[x.id].todo).sort((a, b) => rank(a) - rank(b) || a.slot.localeCompare(b.slot));
    // 2026-12-30 起粉專只發動畫（F.film）：做好的（有 ready.json）才算排隊；films＝每一支動畫，state：posted 發了、set 排好、off 不發、ready 做好排隊、making 配音輸出中
    if (F.film) {
      const text = f => fetch(RAW + f + '?t=' + now, { cf: { cacheTtl: 0 } }).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.text(); });
      let ids = [];
      try { ids = (await (env.MAIL_DISPATCH_TOKEN ? gh(env, '/contents/notes/watch/film?ref=main') : fetch('https://api.github.com/repos/' + REPO + '/contents/notes/watch/film?ref=main', { headers: { 'User-Agent': 'fiveminute-admin' } })).then(r => r.json())).filter(x => x.type === 'dir').map(x => x.name); } catch (e) { err('動畫清單', e); }
      const all = (await Promise.all(items.filter(x => ids.includes(x.id)).map(async x => {
        const d = 'notes/watch/film/' + x.id + '/', [post, rd] = await Promise.all([text(d + 'post.txt').catch(() => ''), raw(d + 'ready.json').catch(() => null)]), f = st.seen[x.id].fb && row(x), file = n => rd ? 'https://github.com/' + REPO + '/releases/download/' + rd.tag + '/' + n : null;
        return { id: x.id, slot: x.slot, head: post.split('\n')[0].trim() || x.head, text: post.split('\n').slice(1).join('\n').trim(), article: x.head, video: file('video.mp4'), pic: file('thumb.jpg'), at: f ? f.at : null, day: f ? f.day : null, post: f ? f.post : '', yt: (st.seen[x.id].yt || {}).id || '', state: f ? f.state : rd ? 'ready' : 'making' };
      })));
      const by = Object.fromEntries(all.map(x => [x.id, x])), t = x => by[x.id] ? { ...x, head: by[x.id].head } : x, plan = wait.filter(x => by[x.id]);
      // 照發的順序排預計日期；文章還沒上線的，最早跟文章同一天
      const next = all.filter(x => !x.day).sort((a, b) => rank(a) - rank(b) || a.slot.localeCompare(b.slot)); let n = from; next.forEach(x => { while (dayOf(n) < x.slot) n++; x.at = fbAt(dayOf(n++)); });
      out.films = { now: all.filter(x => x.day).sort((a, b) => a.at < b.at ? 1 : -1), next, todo: wait.filter(x => !by[x.id]).slice(0, 3).map(x => x.head) };
      wait = plan.filter(x => by[x.id].state === 'ready').map(x => ({ ...t(x), at: by[x.id].at })); done.forEach(x => { if (by[x.id]) x.head = by[x.id].head; });
    }
    out.fb = { on: !!F.on, film: !!F.film, page: F.page || 'main', hour: F.hour, today: cur, queue: wait.map((x, i) => ({ id: x.id, slot: x.slot, head: x.head, at: F.film ? x.at : fbAt(dayOf(from + i)) })), posted: done.filter(x => x.state === 'posted').slice(0, 30) };
  }
  out.stock = { notes: Object.values(st.seen || {}).filter(x => x.todo).length, old: (cfg.backlog || []).concat(st.backlog || []).filter(b => { const s = st.seen[b.id]; return !(s && (s.file || s.todo || s.failed || s.skip)); }).length };
  jobs.push(...out.scheduled.slice(0, 5).map(x => raw(x.file).then(t => { x.message = t.replace(/^<!--.*-->\r?\n/, '').trim(); }).catch(() => { /* 全文讀不到就只顯示標題 */ })));
  // 追蹤的頻道：最近 6 支，對上處理紀錄
  jobs.push(Promise.all((cfg.channels || []).map(async ch => {
    const c = { key: ch.key, name: ch.name, url: 'https://www.youtube.com/channel/' + ch.channel_id, videos: [] };
    try {
      const xml = await (await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channel_id)).text();
      c.videos = feedItems(xml).slice(0, 6).map(v => {
        const s = st.seen[v.id] || null, tries = (st.tries || {})[v.id] || 0;
        const queued = (cfg.backlog || []).concat(st.backlog || []).some(b => b.id === v.id);  // 排隊補的舊片
        const old = Date.now() - Date.parse(v.published) > ((cfg.settings || {}).max_age_days || 7) * 864e5;  // 太舊的新片不補（watch.js 的 MAX_AGE_DAYS）
        const state = v.short ? 'short' : s && s.slot ? (isLive(v.id, s) ? 'published' : 'scheduled') : s && s.failed ? 'failed' : s && s.skip ? 'skip' : s && s.todo ? 'writing' : s && s.file ? 'draft' : tries ? 'retry' : queued ? 'backlog' : old ? 'before' : 'waiting';
        return { id: v.id, title: v.title, published: v.published, state, slot: s && s.slot || null, why: s && (s.failed || s.skip) || null, tries };
      });
    } catch (e) { err(ch.name, e); }
    // Cloudflare 上讀 YouTube RSS 有時拿到空的：改列處理紀錄裡這個頻道做過的影片
    if (!c.videos.length) c.videos = Object.entries(st.seen || {}).filter(([, v]) => v.channel === ch.name).map(([vid, v]) => ({ id: vid, title: v.title || '', published: v.at, state: v.slot ? (isLive(vid, v) ? 'published' : 'scheduled') : v.todo ? 'writing' : v.failed ? 'failed' : v.skip ? 'skip' : 'draft', slot: v.slot || null, why: v.failed || v.skip || null, tries: 0 }));
    return c;
  })).then(a => out.channels = a));
  if (env.MAIL_DISPATCH_TOKEN) {
    jobs.push(gh(env, '/actions/workflows/film.yml/runs?per_page=1').then(r => r.json()).then(j => { const x = (j.workflow_runs || [])[0]; if (x) out.filmRun = { at: x.created_at, status: x.status, conclusion: x.conclusion, url: x.html_url }; }).catch(e => err('動畫輸出', e)));
    jobs.push(gh(env, '/actions/workflows/watch.yml/runs?per_page=6').then(r => r.json())
      .then(j => out.runs = (j.workflow_runs || []).map(x => ({ at: x.created_at, status: x.status, conclusion: x.conclusion, event: x.event, url: x.html_url })))
      .catch(e => err('執行紀錄', e)));
  }
  await Promise.all(jobs);
  return out;
}
