// 後台 API：https://fiveminute.today/admin/api/…（Cloudflare Pages Function）
// 畫面在 site/admin/index.html。資料來自 Apps Script（帶 SEND_API_KEY）、LINE（推播用量）、網站的 /latest.json。
//
// 誰進得來：Cloudflare Access 擋在 /admin 前面，只放 ADMIN_EMAILS 裡的 Google 帳號。
// 這裡再自己驗一次 Access 的簽章（Cf-Access-Jwt-Assertion），所以就算 Access 沒設好，這個 API 也不會開放：
// 少了 ACCESS_TEAM／ACCESS_AUD 或簽章不對，一律 403。
// Pages secrets（.github/workflows/site.yml 從 GitHub secrets 寫入）：
//   SEND_API_KEY、LINE_CHANNEL_ACCESS_TOKEN、ACCESS_TEAM（xxx.cloudflareaccess.com）、ACCESS_AUD、ADMIN_EMAILS（逗號分隔，可不設）
//   BREVO_API_KEY（可不設）：讀者詳細資料的「每天收到的內容」顯示信有沒有送達（Brevo 的寄送紀錄；只看送達與退信，不看開信）
//   MAIL_DISPATCH_TOKEN（GitHub fine-grained 權杖，只對這個 repo 有 Actions: Read and write；後台的「寄測試信」「補寄」按鈕用。沒設就不能按）
const APP = 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const DEFAULT_ADMINS = 'shawn901011@gmail.com';

const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
let certCache = { at: 0, keys: [] };
async function accessEmail(request, env) {
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion') || '';
  const team = String(env.ACCESS_TEAM || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!jwt || !team || !env.ACCESS_AUD) return null;
  const [h, p, sig] = jwt.split('.');
  if (!h || !p || !sig) return null;
  let header, payload;
  try { header = JSON.parse(new TextDecoder().decode(b64u(h))); payload = JSON.parse(new TextDecoder().decode(b64u(p))); } catch (e) { return null; }
  if (Date.now() - certCache.at > 3600e3) {
    const r = await fetch('https://' + team + '/cdn-cgi/access/certs');
    if (!r.ok) return null;
    certCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  }
  const jwk = certCache.keys.find(k => k.kid === header.kid);
  if (!jwk || header.alg !== 'RS256') return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(h + '.' + p));
  if (!ok) return null;
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD) || !payload.exp || payload.exp * 1000 < Date.now() || payload.iss !== 'https://' + team) return null;
  const email = String(payload.email || '').toLowerCase();
  const allow = String(env.ADMIN_EMAILS || DEFAULT_ADMINS).toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
  return allow.includes(email) ? email : null;
}

async function app(env, body) {
  const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key: env.SEND_API_KEY, ...body }), redirect: 'follow' });
  return r.json();
}
async function lineQuota(env) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN) return null;
  const h = { Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN };
  try {
    const [q, c] = await Promise.all([
      fetch('https://api.line.me/v2/bot/message/quota', { headers: h }).then(r => r.json()),
      fetch('https://api.line.me/v2/bot/message/quota/consumption', { headers: h }).then(r => r.json()),
    ]);
    return { limit: q.type === 'limited' ? q.value : null, used: c.totalUsage || 0 };
  } catch (e) { return null; }
}
// Brevo 的寄送紀錄：這個 Email 最近 60 天每天的日報有沒有送達、有沒有退信。
// 只看每天的日報（主旨以 📬 開頭；確認信、登入信不算）；同一封信的事件用 messageId 串起來，日期＝寄出時的台北日期。
// 不回傳開信、點擊（隱私權頁沒有寫要看個人的開信紀錄）
const BAD = ['hardBounces', 'softBounces', 'blocked', 'invalid', 'spam', 'error', 'bounces'];
async function brevoDelivery(env, email) {
  if (!env.BREVO_API_KEY || !email) return null;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/statistics/events?limit=500&days=60&sort=desc&email=' + encodeURIComponent(email),
      { headers: { 'api-key': env.BREVO_API_KEY, accept: 'application/json' } });
    if (!r.ok) return { error: 'Brevo ' + r.status };
    const j = await r.json(), msgs = {};
    for (const e of j.events || []) {
      if (!/^📬/.test(String(e.subject || ''))) continue;
      const m = msgs[e.messageId || e.date] = msgs[e.messageId || e.date] || { ev: new Set(), first: e.date };
      m.ev.add(e.event);
      if (Date.parse(e.date) < Date.parse(m.first)) m.first = e.date;
    }
    const byDate = {};
    for (const m of Object.values(msgs)) {
      const d = new Date(Date.parse(m.first) + 8 * 3600e3).toISOString().slice(0, 10), x = byDate[d] = byDate[d] || {};
      if (m.ev.has('delivered')) x.delivered = true;
      const bad = BAD.filter(k => m.ev.has(k));
      if (bad.length) x.problem = bad.join(', ');
      if (m.ev.has('deferred') && !x.delivered) x.deferred = true;
    }
    return { byDate };
  } catch (e) { return { error: 'Brevo 連不上' }; }
}
// ===== 寄信按鈕：觸發 .github/workflows/mail.yml（workflow_dispatch）=====
const REPO = 'Shawn0604/podcast-collection';
const ISSUE_RE = /^(issues\/\d{4}-\d{2}-\d{2}|test\/[A-Za-z0-9._-]{1,60})$/;
const taipeiToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const gh = (env, path, init) => fetch('https://api.github.com/repos/' + REPO + path, Object.assign({}, init, {
  headers: { Authorization: 'Bearer ' + env.MAIL_DISPATCH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fiveminute-admin' },
}));
async function mailRuns(env) {
  if (!env.MAIL_DISPATCH_TOKEN) return { ok: true, ready: false, runs: [] };
  const r = await gh(env, '/actions/workflows/mail.yml/runs?per_page=8');
  if (!r.ok) return { ok: true, ready: true, error: 'GitHub ' + r.status, runs: [] };
  const j = await r.json();
  return { ok: true, ready: true, runs: (j.workflow_runs || []).map(x => ({ id: x.id, event: x.event, status: x.status, conclusion: x.conclusion, created: x.created_at, url: x.html_url, title: x.display_title })) };
}
// 後台「今天」的排程卡：每個自動工作最近幾次的結果（同一個權杖，只讀 Actions）
const JOBS = ['mail.yml', 'short.yml', 'data.yml', 'threads.yml', 'docs.yml', 'site.yml'];
async function jobRuns(env) {
  if (!env.MAIL_DISPATCH_TOKEN) return { ok: true, ready: false, jobs: {} };
  const jobs = {};
  await Promise.all(JOBS.map(async f => {
    try {
      const r = await gh(env, '/actions/workflows/' + f + '/runs?per_page=5');
      jobs[f] = r.ok ? ((await r.json()).workflow_runs || []).map(x => ({ id: x.id, event: x.event, status: x.status, conclusion: x.conclusion, created: x.created_at, url: x.html_url, title: x.display_title }))
        : { error: 'GitHub ' + r.status };
    } catch (e) { jobs[f] = { error: 'GitHub 連不上' }; }
  }));
  return { ok: true, ready: true, jobs };
}
// b = { mode: 'test' | 'live', issue?, confirm? }
// test：只寄給 ADMIN，可以選任何一期。live：只能寄今天這期（send_mail.js 也會擋），只寄給今天還沒收到的人，要輸入「補寄」
async function dispatchMail(env, who, b) {
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN，見 docs/admin.md。' }, 400);
  if (b.mode === 'resend') return resendOne(env, who, b);
  const mode = b.mode === 'live' ? 'live' : b.mode === 'test' ? 'test' : '';
  if (!mode) return json({ ok: false, msg: '不認得的模式。' }, 400);
  const issue = String(b.issue || '');
  if (issue && !ISSUE_RE.test(issue)) return json({ ok: false, msg: '期數格式不對。' }, 400);
  if (mode === 'live') {
    if (b.confirm !== '補寄') return json({ ok: false, msg: '正式寄送要輸入「補寄」確認。' }, 400);
    if (issue && issue !== 'issues/' + taipeiToday()) return json({ ok: false, msg: '正式寄送只能寄今天這期。' }, 400);
  }
  const note = (mode === 'live' ? '補寄 ' : '測試信 ') + (issue || 'issues/' + taipeiToday());
  // 先寫後台紀錄；寫不進去就不觸發（正式寄送一定要留紀錄）
  const log = await app(env, { api: 'adminLog', who, act: 'mail-' + mode, note }).catch(() => null);
  if (!log || !log.ok) return json({ ok: false, msg: '後台紀錄寫不進去，沒有寄。' }, 502);
  const r = await gh(env, '/actions/workflows/mail.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { mode, issue: mode === 'live' ? '' : issue } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。權杖可能過期或權限不對。' }, 502);
  return json({ ok: true, msg: mode === 'live' ? '已開始補寄，約 1–3 分鐘。' : '測試信已排上，約 1–2 分鐘寄到。' });
}

// b = { mode: 'resend', id: 閱讀碼, confirm: '重寄' }：今天這期只寄給這一位（Email 和他綁的 LINE），今天收過也再寄一次。
// 真的信：要輸入「重寄」；Apps Script 先確認他是有效訂閱者並寫後台紀錄（mail-resend，target＝閱讀碼），寫不進去就不寄
async function resendOne(env, who, b) {
  const id = String(b.id || '');
  if (!/^[0-9a-f]{16}$/.test(id)) return json({ ok: false, msg: '讀者代號不對。' }, 400);
  if (b.confirm !== '重寄') return json({ ok: false, msg: '要輸入「重寄」確認。' }, 400);
  const log = await app(env, { api: 'adminLog', who, act: 'mail-resend', id, note: '重寄 issues/' + taipeiToday() + ' 給 ' + id }).catch(() => null);
  if (!log || !log.ok) return json({ ok: false, msg: (log && log.msg) || '後台紀錄寫不進去，沒有寄。' }, 502);
  const r = await gh(env, '/actions/workflows/mail.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { mode: 'live', issue: '', only: id } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。權杖可能過期或權限不對。' }, 502);
  return json({ ok: true, msg: '已開始重寄，約 1–3 分鐘。' });
}

const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env, params }) {
  const who = await accessEmail(request, env).catch(() => null);
  if (!who) return json({ ok: false, msg: '沒有權限。' }, 403);
  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);
  if (request.method === 'GET') {
    if (path === 'overview') {
      const pub = f => fetch(url.origin + f, { cf: { cacheTtl: 0 } }).then(r => r.ok ? r.json() : null).catch(() => null);
      const [o, quota, latest, en] = await Promise.all([app(env, { api: 'adminOverview' }), lineQuota(env), pub('/latest.json'), pub('/en/latest.json')]);
      return json({ ...o, who, lineQuota: quota, latest: latest ? { date: latest.date, subject: latest.subject, items: latest.items } : null,
        en: en ? { date: en.date, subject: en.subject } : null });
    }
    if (path === 'subscribers') return json(await app(env, { api: 'adminList' }));
    if (path === 'subscriber') {
      const d = await app(env, { api: 'adminDetail', id: url.searchParams.get('id') || '' });
      if (d && d.ok && d.sub && d.sub.email) d.brevo = await brevoDelivery(env, d.sub.email);
      return json(d);
    }
    if (path === 'feedback') return json(await app(env, { api: 'adminFeedback' }));
    if (path === 'menu') return json(await app(env, { api: 'adminMenu' }));
    if (path === 'runs') return json(await mailRuns(env));
    if (path === 'jobs') return json(await jobRuns(env));
    return json({ ok: false, msg: 'not found' }, 404);
  }
  if (request.method === 'POST' && (path === 'action' || path === 'mail')) {
    // 自訂標頭：別的網站沒辦法替你送出（瀏覽器會先問，這裡不允許跨站）
    if (request.headers.get('X-Admin') !== '1') return json({ ok: false, msg: 'bad request' }, 400);
    let b = {};
    try { b = await request.json(); } catch (e) { return json({ ok: false, msg: 'bad json' }, 400); }
    if (path === 'mail') return dispatchMail(env, who, b);
    if (!['link', 'stop', 'resume', 'delete'].includes(b.act)) return json({ ok: false, msg: '不認得的動作。' }, 400);
    return json(await app(env, { api: 'adminAction', id: String(b.id || ''), act: b.act, who }));
  }
  return json({ ok: false, msg: 'method not allowed' }, 405);
}
