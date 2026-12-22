// 後台〈早晨日報〉的資料（使用者 2026-12-20：後台分成兩個平台，可以切換；新粉專設定不一樣）
// GET /admin/api/morning 回傳：
//   page        粉專名稱、追蹤人數、按讚數（FB Graph，用早晨日報自己的權杖 MORNING_PAGE_TOKEN；site.yml 從 state/morning_token.enc 解出來）
//   scheduled   排好還沒發的貼文（FB 規劃工具裡的那些）
//   posts       最近發出的 20 篇：心情、留言、分享數
//   settings    data/watch/channels.json 的 settings（tool/watch.js 照這份跑）
//   channels    追蹤的頻道，每個頻道最近 6 支影片和處理狀態（YouTube RSS＋state/watch.json）
//   runs        watch.yml 最近 6 次執行（GitHub，MAIL_DISPATCH_TOKEN）
// repo 是公開的，設定和狀態直接讀 raw.githubusercontent.com，和 Actions 剛推上去的一致，不用等網站部署
import { gh, REPO } from './admin_data.mjs';

const RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/';
const GRAPH = 'https://graph.facebook.com/v21.0/';
const raw = async f => { const r = await fetch(RAW + f + '?t=' + Date.now(), { cf: { cacheTtl: 0 } }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
async function graph(env, path, q) {
  const u = new URL(GRAPH + path);
  Object.entries(Object.assign({ access_token: env.MORNING_PAGE_TOKEN }, q || {})).forEach(([k, v]) => u.searchParams.set(k, v));
  const j = await (await fetch(u)).json();
  if (j.error) throw new Error(j.error.message);
  return j;
}
const head = m => (String(m || '').split('\n').find(l => l.trim()) || '').replace(/^【(.*)】$/, '$1').slice(0, 60);

function feedItems(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const g = re => (m[1].match(re) || [])[1] || '';
    const title = g(/<title>([\s\S]*?)<\/title>/).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const link = g(/<link rel="alternate" href="(.*?)"/);
    return { id: g(/<yt:videoId>(.*?)<\/yt:videoId>/), title, published: g(/<published>(.*?)<\/published>/), short: /\/shorts\//.test(link) || /#shorts/i.test(title) };
  });
}

// 自己排過、時間已經到的貼文（state/watch.json 的 seen：slot＝台北日期、post＝FB 貼文編號），新的在前
async function postsFromState(env, pageId, st) {
  const list = Object.entries(st.seen || {}).filter(([, v]) => v.slot && v.post && Date.parse(v.slot + 'T07:00:00+08:00') <= Date.now())
    .map(([vid, v]) => ({ id: v.post, at: new Date(Date.parse(v.slot + 'T07:00:00+08:00')).toISOString(), url: 'https://www.facebook.com/' + (String(v.post).includes('_') ? v.post : pageId + '_' + v.post),
      head: v.head || v.title || '', message: '', auto: false, reactions: 0, comments: 0, shares: 0, video: vid, channel: v.channel || '' }))
    .sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 20);
  await Promise.all(list.map(p => graph(env, '/' + (p.id.includes('_') ? p.id : pageId + '_' + p.id), { fields: 'created_time,permalink_url,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares' })
    .then(j => Object.assign(p, { at: new Date(String(j.created_time || p.at).replace(/([+-]\d\d)(\d\d)$/, '$1:$2')).toISOString(), url: j.permalink_url || p.url,
      reactions: ((j.reactions || {}).summary || {}).total_count || 0, comments: ((j.comments || {}).summary || {}).total_count || 0, shares: (j.shares || {}).count || 0 }))
    .catch(() => { /* 權杖讀不到單篇也沒關係，至少有標題和時間 */ })));
  return list;
}

export async function morningData(env) {
  const out = { ok: true, page: null, scheduled: [], posts: [], settings: null, channels: [], runs: [], errors: [], tokenReady: !!env.MORNING_PAGE_TOKEN, pageId: env.MORNING_PAGE_ID || '' };
  const err = (where, e) => out.errors.push(where + '：' + String(e && e.message || e).slice(0, 160));
  let cfg = { channels: [] }, st = { seen: {}, tries: {} };
  await Promise.all([
    raw('data/watch/channels.json').then(j => cfg = j).catch(e => err('設定', e)),
    raw('state/watch.json').then(j => st = j).catch(e => err('處理紀錄', e)),
  ]);
  out.settings = cfg.settings || null;
  const jobs = [];
  // 追蹤的頻道：最近 6 支，對上處理紀錄
  jobs.push(Promise.all((cfg.channels || []).map(async ch => {
    const c = { key: ch.key, name: ch.name, url: 'https://www.youtube.com/channel/' + ch.channel_id, videos: [] };
    try {
      const xml = await (await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channel_id)).text();
      c.videos = feedItems(xml).slice(0, 6).map(v => {
        const s = st.seen[v.id] || null, tries = (st.tries || {})[v.id] || 0;
        const queued = (cfg.backlog || []).some(b => b.id === v.id);  // 排隊補的舊片
        const old = Date.now() - Date.parse(v.published) > ((cfg.settings || {}).max_age_days || 7) * 864e5;  // 太舊的新片不補（watch.js 的 MAX_AGE_DAYS）
        const state = v.short ? 'short' : s && s.post ? 'scheduled' : s && s.failed ? 'failed' : s && s.skip ? 'skip' : s && s.file ? 'draft' : tries ? 'retry' : queued ? 'backlog' : old ? 'before' : 'waiting';
        return { id: v.id, title: v.title, published: v.published, state, slot: s && s.slot || null, why: s && (s.failed || s.skip) || null, tries };
      });
    } catch (e) { err(ch.name, e); }
    // Cloudflare 上讀 YouTube RSS 有時拿到空的：改列處理紀錄裡這個頻道做過的影片
    if (!c.videos.length) c.videos = Object.entries(st.seen || {}).filter(([, v]) => v.channel === ch.name).map(([vid, v]) => ({ id: vid, title: v.title || '', published: v.at, state: v.post ? 'scheduled' : v.failed ? 'failed' : v.skip ? 'skip' : 'draft', slot: v.slot || null, why: v.failed || v.skip || null, tries: 0 }));
    return c;
  })).then(a => out.channels = a));
  if (env.MORNING_PAGE_TOKEN) {
    const id = env.MORNING_PAGE_ID || 'me';
    jobs.push(graph(env, id, { fields: 'name,followers_count,fan_count,link' }).then(p => out.page = { name: p.name, followers: p.followers_count || 0, fans: p.fan_count || 0, link: p.link || '' }).catch(e => err('粉專資料', e)));
    jobs.push(graph(env, id + '/scheduled_posts', { fields: 'message,scheduled_publish_time,created_time', limit: '30' })
      .then(j => out.scheduled = (j.data || []).map(p => ({ id: p.id, at: new Date(Number(p.scheduled_publish_time) * 1000).toISOString(), head: head(p.message), message: p.message || '' })).sort((a, b) => a.at < b.at ? -1 : 1))
      .catch(e => err('排程', e)));
    jobs.push(graph(env, id + '/published_posts', { fields: 'message,created_time,permalink_url,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares', limit: '20' })
      .then(j => out.posts = (j.data || []).map(p => ({ id: p.id, at: new Date(String(p.created_time || '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')).toISOString(),  // FB 給 +0000，iPhone Safari 讀不懂，統一成 ISO
        url: p.permalink_url || '', head: head(p.message), message: p.message || '', auto: !p.message,
        reactions: ((p.reactions || {}).summary || {}).total_count || 0, comments: ((p.comments || {}).summary || {}).total_count || 0, shares: (p.shares || {}).count || 0 })))
      .catch(async e => {
        // 早晨日報的權杖沒有 pages_read_user_content，FB 擋掉 published_posts（2026-12-22 實測 #10）
        // → 改用 state/watch.json 自己排過的貼文（每天台北 07:00 一篇），再一篇一篇問互動數，問不到就只顯示標題
        out.posts = await postsFromState(env, id, st);
        if (!out.posts.length) err('貼文', e);
      }));
  }
  if (env.MAIL_DISPATCH_TOKEN) {
    jobs.push(gh(env, '/actions/workflows/watch.yml/runs?per_page=6').then(r => r.json())
      .then(j => out.runs = (j.workflow_runs || []).map(x => ({ at: x.created_at, status: x.status, conclusion: x.conclusion, event: x.event, url: x.html_url })))
      .catch(e => err('執行紀錄', e)));
  }
  await Promise.all(jobs);
  return out;
}
