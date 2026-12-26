// 〈總部〉自己按過的選擇（2026-12-24）：POST /admin/api/boss { ops: [{ t, k, v }] }，t＝seen 勵志讀過、drop 求職放掉、ask 追過了、day 三分鐘做完的日子（v 是 1 或 0）
// card 考過的卡片（v＝第幾關.下次哪天.上次哪天）、note 自己寫的一句話（v＝{ x, s, d, r, n }），v 給 0 就是刪掉；格式說明在 site/admin/boss/learn.js
// 存在求職試算表那支 Apps Script（擁有者自己的，不進公開 repo），讀的時候跟著 GET /admin/api/career 的 app 一起回來
// 為什麼獨立一檔：和早上五分鐘的後台分開，這裡壞了不影響那邊。身分沿用 [[path]].js 的驗證，不另外寫一份；只有擁有者能用
import { onRequest as main } from './[[path]].js';
const URL_ = 'https://script.google.com/macros/s/AKfycbxadTra9KiIcIa5WcOpEsWAzgMIsV6HiVU4rqSgnqJZfCDOo_dziT952w0jbNX17_RWCg/exec';
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const val = o => {
  if (!o || !/^[0-9a-z]{4,12}$/.test(o.k)) return null;
  if (['seen', 'drop', 'ask', 'day'].includes(o.t)) return o.v ? 1 : 0;
  if (!['card', 'note'].includes(o.t)) return null;
  if (!o.v) return 0;
  if (o.t === 'card') return /^\d\.\d{5}\.\d{5}$/.test(o.v) ? o.v : null;
  const { x, s, d, r, n } = o.v;
  return typeof x === 'string' && x.trim() && x.length <= 300 && String(s || '').length <= 80 && /^\d{4}-\d\d-\d\d$/.test(d) && [0, 1, 2].includes(r) && Number.isInteger(n) && n > 0 && n < 1e5 ? { x, s: String(s || ''), d, r, n } : null;
};
export const clean = a => { if (!Array.isArray(a) || !a.length || a.length > 300) return null; const out = a.map(o => { const v = val(o); return v === null ? null : { t: o.t, k: o.k, v }; }); return out.includes(null) ? null : out; };
export async function onRequest(ctx) {
  const { request, env } = ctx;
  if (request.method !== 'POST') return json({ ok: false, msg: 'method not allowed' }, 405);
  if (request.headers.get('X-Admin') !== '1') return json({ ok: false, msg: 'bad request' }, 400);  // 別的網站沒辦法替你送出
  const me = await main({ ...ctx, params: { path: ['me'] }, request: new Request(new URL('/admin/api/me', request.url), { headers: request.headers }) }).then(r => r.json()).catch(() => null);
  if (!me || !me.ok || me.role !== 'owner') return json({ ok: false, msg: '沒有權限。' }, 403);
  const ops = clean(((await request.json().catch(() => null)) || {}).ops);
  if (!ops) return json({ ok: false, msg: 'bad ops' }, 400);
  if (!env.CAREER_KEY) return json({ ok: false, msg: '還沒設定' }, 503);
  const d = await fetch(URL_, { method: 'POST', body: JSON.stringify({ key: env.CAREER_KEY, ops }), redirect: 'follow' }).then(r => r.json()).catch(() => null);
  return d && d.ok ? json({ ok: true }) : json({ ok: false, msg: '沒存進去，下次打開會再試' }, 502);
}
