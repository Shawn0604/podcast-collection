// 首頁〈待辦事項〉的按鈕（2026-12-25，使用者：「首頁待辦加上重跑、收起來，並分開已自動修好的」）：POST /admin/api/home
//   { op: 'fix', key }　　重跑今天的某一項。要做什麼由 site/admin/rules.js 的 fixFor 決定，和值班助理自己修的是同一套（已經寄過、貼過的會跳過），
//                       網頁只送「哪一項」，不能指定要跑什麼；做之前重新看一次現在的狀態，已經好了或正在跑就不動，先寫後台紀錄，寫不進去就不做
//   { op: 'hide', k, on }　收起來、放回（on 是 true／false）。存在 Apps Script 的指令碼屬性 home_hide，跟著 GET /admin/api/health 回來，手機電腦同步
// 身分沿用 [[path]].js 的驗證，不另外寫一份。測試：node tool/test_home_todo.mjs
import { onRequest as main } from './[[path]].js';
import rules from '../../../site/admin/rules.js';
import { app, gh } from '../../../lib/admin_data.mjs';
import { load, doActs } from '../../health/tick.js';
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const no = (msg, status) => json({ ok: false, msg }, status || 409);

export async function fix(env, origin, me, key, now) {
  const c = await load(env, origin), today = c.OV.today;
  const x = rules.dayItems(today, now, c).find(i => i.key === key);
  if (!x) return no('不認得這一項', 400);
  if (!['fail', 'partial'].includes(rules.judge(x, now))) return no('這一項已經好了，不用重跑');
  if (x.kind === 'mail' && !me.perms.includes('mail:live')) return no('你的角色不能補寄', 403);
  const f = rules.fixFor(x, c, now, today);
  if (!f) return no('正在跑，或是這一項不能從這裡重跑');
  for (const wf of [...new Set(f.acts.map(a => a.wf))]) {
    const r = await gh(env, '/actions/workflows/' + wf + '/runs?per_page=3').then(y => y.ok ? y.json() : null).catch(() => null);
    if (!r) return no('GitHub 讀不到，過幾分鐘再按', 502);
    if ((r.workflow_runs || []).some(y => y.status !== 'completed')) return no('正在跑，等它跑完再看');
  }
  const log = await app(env, { api: 'adminLog', who: me.who, act: 'home-fix', note: today + ' ' + x.label + '：' + f.label }).catch(() => null);
  if (!log || !log.ok) return no('後台紀錄寫不進去，為了安全先不做，過幾分鐘再按', 502);
  try { await doActs(env, f.acts); } catch (e) { return no(e.message, 502); }
  return json({ ok: true, msg: '開始重跑了，好了這裡會自動更新' });
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  if (request.method !== 'POST') return no('method not allowed', 405);
  if (request.headers.get('X-Admin') !== '1') return no('bad request', 400);  // 別的網站沒辦法替你送出
  const me = await main({ ...ctx, params: { path: ['me'] }, request: new Request(new URL('/admin/api/me', request.url), { headers: request.headers }) }).then(r => r.json()).catch(() => null);
  if (!me || !me.ok || !me.perms.includes('full')) return no('你的角色不能做這件事', 403);
  const b = await request.json().catch(() => null) || {};
  if (b.op === 'hide') {
    const r = await app(env, { api: 'homeHide', k: String(b.k || ''), on: !!b.on }).catch(() => null);
    return r && r.ok ? json(r) : no('沒存進去，過幾分鐘再按一次', 502);
  }
  if (b.op !== 'fix') return no('不認得的動作', 400);
  if (!env.MAIL_DISPATCH_TOKEN) return no('還沒設定 MAIL_DISPATCH_TOKEN', 400);
  try { return await fix(env, new URL(request.url).origin, me, String(b.key || ''), Date.now()); } catch (e) { return no('讀不到現在的狀態，過幾分鐘再按', 502); }
}
