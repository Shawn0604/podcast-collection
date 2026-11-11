// 後台 API：https://fiveminute-5hu.pages.dev/admin/api/…（Cloudflare Pages Function）
// 畫面在 site/admin/index.html。資料來自 Apps Script（帶 SEND_API_KEY）、LINE（推播用量）、網站的 /latest.json。
//
// 誰進得來：Cloudflare Access 擋在 /admin 前面，只放 ADMIN_EMAILS 裡的 Google 帳號。
// 這裡再自己驗一次 Access 的簽章（Cf-Access-Jwt-Assertion），所以就算 Access 沒設好，這個 API 也不會開放：
// 少了 ACCESS_TEAM／ACCESS_AUD 或簽章不對，一律 403。
// Pages secrets（.github/workflows/site.yml 從 GitHub secrets 寫入）：
//   SEND_API_KEY、LINE_CHANNEL_ACCESS_TOKEN、ACCESS_TEAM（xxx.cloudflareaccess.com）、ACCESS_AUD、ADMIN_EMAILS（逗號分隔，可不設）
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
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env, params }) {
  const who = await accessEmail(request, env).catch(() => null);
  if (!who) return json({ ok: false, msg: '沒有權限。' }, 403);
  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);
  if (request.method === 'GET') {
    if (path === 'overview') {
      const [o, quota, latest] = await Promise.all([
        app(env, { api: 'adminOverview' }),
        lineQuota(env),
        fetch(url.origin + '/latest.json', { cf: { cacheTtl: 0 } }).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      return json({ ...o, who, lineQuota: quota, latest: latest ? { date: latest.date, subject: latest.subject, items: latest.items } : null });
    }
    if (path === 'subscribers') return json(await app(env, { api: 'adminList' }));
    if (path === 'subscriber') return json(await app(env, { api: 'adminDetail', id: url.searchParams.get('id') || '' }));
    return json({ ok: false, msg: 'not found' }, 404);
  }
  if (request.method === 'POST' && path === 'action') {
    // 自訂標頭：別的網站沒辦法替你送出（瀏覽器會先問，這裡不允許跨站）
    if (request.headers.get('X-Admin') !== '1') return json({ ok: false, msg: 'bad request' }, 400);
    let b = {};
    try { b = await request.json(); } catch (e) { return json({ ok: false, msg: 'bad json' }, 400); }
    if (!['link', 'stop', 'resume', 'delete'].includes(b.act)) return json({ ok: false, msg: '不認得的動作。' }, 400);
    return json(await app(env, { api: 'adminAction', id: String(b.id || ''), act: b.act, who }));
  }
  return json({ ok: false, msg: 'method not allowed' }, 405);
}
