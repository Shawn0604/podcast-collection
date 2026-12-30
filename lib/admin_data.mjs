// 後台 API（functions/admin/api）和值班助理（functions/health/tick.js）共用的資料讀取：
// Apps Script（帶 SEND_API_KEY）、GitHub Actions（MAIL_DISPATCH_TOKEN）、網站自己的 /latest.json。
// 兩邊讀同一份資料、用同一套規則（site/admin/rules.js）判斷，後台看到的和助理通知的才會一致。
export const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
export const REPO = 'Shawn0604/podcast-collection';

export async function app(env, body) {
  const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: env.SEND_API_KEY, ...body }), redirect: 'follow' });
  return r.json();
}

// 曝光數字（adminReach）：Apps Script 讀整張表要 3–17 秒，數字一天只更新三次 → 存在 Cloudflare 快取（只有數字和影片標題，沒有讀者資料）
// 5 分鐘內直接用；更舊的：後台頁面（wait）等新的讀好才回，讀不到或超過 20 秒才給舊的；助手不等，先用舊的、背景再讀新的
// （2026-12-26 使用者：「首頁一打開就讀最新觀看數」，原本先回舊的，首頁寫著剛更新、數字卻是昨天的。頁面自己會先畫這台裝置上次的，等的時候不是空的）
// ?fresh=1（按「更新於」、等重抓的結果）一定讀新的。_at＝這份是什麼時候讀的
export async function reachData(env, fresh, later, wait) {
  const c = globalThis.caches && caches.default, key = new Request('https://admin-cache.fiveminute.today/reach');
  const pull = async () => {
    const d = await app(env, { api: 'adminReach' });
    if (d && d.ok) { d._at = Date.now(); if (c) await c.put(key, new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } })).catch(() => {}); }
    return d;
  };
  const hit = !fresh && c ? await c.match(key).then(r => r ? r.json() : null).catch(() => null) : null;
  if (!hit || !hit._at) return pull();
  if (Date.now() - hit._at <= 5 * 60e3) return hit;
  const next = pull().catch(() => null); later(next);
  if (!wait) return hit;
  let t; const d = await Promise.race([next, new Promise(r => { t = setTimeout(r, wait); })]); clearTimeout(t);
  return d && d.ok ? d : hit;
}

export const gh = (env, path, init) => fetch((/^https:/.test(path) ? '' : 'https://api.github.com/repos/' + REPO) + path, Object.assign({}, init, {
  headers: { Authorization: 'Bearer ' + env.MAIL_DISPATCH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fiveminute-admin', 'Content-Type': 'application/json' },
}));

const slim = x => ({ id: x.id, event: x.event, status: x.status, conclusion: x.conclusion, created: x.created_at, url: x.html_url, title: x.display_title });

// 寄信 Action 最近 8 次
export async function mailRuns(env) {
  if (!env.MAIL_DISPATCH_TOKEN) return { ok: true, ready: false, runs: [] };
  const r = await gh(env, '/actions/workflows/mail.yml/runs?per_page=8');
  if (!r.ok) return { ok: true, ready: true, error: 'GitHub ' + r.status, runs: [] };
  const j = await r.json();
  return { ok: true, ready: true, runs: (j.workflow_runs || []).map(slim) };
}

// 每個自動工作最近 5 次的結果（後台「每日紀錄」的排程表、值班助理都看這份）
export const JOBS = ['mail.yml', 'short.yml', 'markets.yml', 'data.yml', 'threads.yml', 'reach.yml', 'docs.yml', 'site.yml', 'research.yml', 'approve.yml', 'health.yml', 'plan.yml',
  'clips.yml', 'watch.yml', 'film.yml', 'english.yml', 'boss_mail.yml', 'project.yml'];  // 2026-12-30 補上後來才有的：短片、供應鏈文章和動畫、英文、後台報告、日曆專案
export async function jobRuns(env) {
  if (!env.MAIL_DISPATCH_TOKEN) return { ok: true, ready: false, jobs: {} };
  const jobs = {};
  await Promise.all(JOBS.map(async f => {
    try {
      const r = await gh(env, '/actions/workflows/' + f + '/runs?per_page=5');
      jobs[f] = r.ok ? ((await r.json()).workflow_runs || []).map(slim) : { error: 'GitHub ' + r.status };
    } catch (e) { jobs[f] = { error: 'GitHub 連不上' }; }
  }));
  return { ok: true, ready: true, jobs };
}

// 「今天」要的資料：Apps Script 的總覽＋網站的最新一期（中文、英文）。origin＝網站網址（https://fiveminute.today）
export async function overviewData(env, origin) {
  const pub = f => fetch(origin + f, { cf: { cacheTtl: 0 } }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [o, latest, en] = await Promise.all([app(env, { api: 'adminOverview' }), pub('/latest.json'), pub('/en/latest.json')]);
  return { o, latest: latest ? { date: latest.date, subject: latest.subject, items: latest.items } : null,
    en: en ? { date: en.date, subject: en.subject, regions: en.regions || [] } : null };
}
