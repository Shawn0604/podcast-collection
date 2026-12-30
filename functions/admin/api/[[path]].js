// 後台 API：https://fiveminute.today/admin/api/…（Cloudflare Pages Function）
// 畫面在 site/admin/index.html。資料來自 Apps Script（帶 SEND_API_KEY；曝光數字也在那裡）、LINE（推播用量）、網站的 /latest.json。
//
// 誰進得來：Cloudflare Access 擋在 /admin 前面（Zero Trust 的 policy 列出放行的 Email）。
// 這裡再自己驗一次 Access 的簽章（Cf-Access-Jwt-Assertion），所以就算 Access 沒設好，這個 API 也不會開放：
// 少了 ACCESS_TEAM／ACCESS_AUD 或簽章不對，一律 403。
// 能做什麼：擁有者＝ADMIN_EMAILS（沒設＝DEFAULT_ADMINS）；其他人看 Apps Script 試算表「管理者」的 role（admin／support／viewer），
// 不在名單上一律 403。每個 API、每個動作都在這裡依 PERMS 擋；檢視者拿到的讀者 Email、LINE 名稱一律遮住（見 docs/admin.md〈後台人員與權限〉）
// Pages secrets（.github/workflows/site.yml 從 GitHub secrets 寫入）：
//   SEND_API_KEY、LINE_CHANNEL_ACCESS_TOKEN、ACCESS_TEAM（xxx.cloudflareaccess.com）、ACCESS_AUD、ADMIN_EMAILS（逗號分隔，可不設）
//   BREVO_API_KEY（可不設）：讀者詳細資料的「每天收到的內容」顯示信有沒有送達（Brevo 的寄送紀錄；只看送達與退信，不看開信）
//   CAREER_KEY（可不設）：老闆 App〈求職〉讀試算表每一筆紀錄的金鑰，和 Apps Script 那邊的 CAREER_KEY 一樣
//   MAIL_DISPATCH_TOKEN（GitHub fine-grained 權杖，只對這個 repo 有 Actions: Read and write；後台的「寄測試信」「補寄」按鈕用。沒設就不能按）
// Apps Script、GitHub 的讀取放在 lib/admin_data.mjs，和值班助理（functions/health/tick.js）共用
import { app, gh, mailRuns, jobRuns, overviewData, reachData, JOBS, REPO } from '../../../lib/admin_data.mjs';
import { aud } from '../../../lib/aud.mjs';
import { quotaLive } from '../../../lib/quota_live.mjs';
import { morningData } from '../../../lib/morning_data.mjs';
import * as AA from '../../../lib/admin_assistant.mjs';
import { parseAction } from '../../../lib/assistant_chat.mjs';
import { readers, runAction, handToClaude, chatCount, CHAT_LIMIT } from '../../telegram/webhook.js';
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
  return String(payload.email || '').toLowerCase() || null;
}

// ===== 角色與權限 =====
// 參考 Ghost（Owner／Administrator／Editor…）、Mailchimp（Owner／Admin／Manager／Viewer）、Shopify（店主＋員工權限）：
// 擁有者只有一位、能管理人員；管理員什麼都能做但不能管人員；客服處理單一讀者；檢視者只能看、看不到個人資料
const ROLE_NAME = { owner: '擁有者', admin: '管理員', support: '客服', viewer: '檢視者' };
const PERMS = {
  owner: ['full', 'act:link', 'act:stop', 'act:resume', 'act:delete', 'mail:test', 'mail:live', 'mail:resend', 'team', 'rules'],
  admin: ['full', 'act:link', 'act:stop', 'act:resume', 'act:delete', 'mail:test', 'mail:live', 'mail:resend', 'rules'],
  support: ['full', 'act:link', 'act:stop', 'act:resume', 'mail:resend'],
  viewer: [],
};
const owners = env => String(env.ADMIN_EMAILS || DEFAULT_ADMINS).toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
// 同一個 isolate 裡記 60 秒，不用每個請求都問 Apps Script（改了人員會清掉）
const roleCache = new Map();
async function roleOf(env, email) {
  if (owners(env).includes(email)) return { role: 'owner' };
  const c = roleCache.get(email);
  if (c && Date.now() - c.at < 60e3) return c.v;
  const r = await app(env, { api: 'adminRole', email }).catch(() => null);
  if (!r || !r.ok) return { role: '', error: true };
  const v = { role: PERMS[r.role] ? r.role : '', name: r.name || '' };
  roleCache.set(email, { at: Date.now(), v });
  return v;
}
// 檢視者看到的讀者：Email 只留前兩個字和網域，LINE 名稱只留第一個字，不給大頭貼
const maskEmail = e => { const m = String(e || '').match(/^(.{0,2})[^@]*(@.*)$/); return m ? m[1] + '***' + m[2] : (e ? '***' : ''); };
const maskName = n => n ? Array.from(String(n))[0] + '**' : '';
const maskSub = s => s ? Object.assign({}, s, { email: maskEmail(s.email), lineName: maskName(s.lineName), linePic: '' }) : s;
function maskOut(path, d) {
  if (!d || !d.ok) return d;
  if (path === 'subscribers') d.subscribers = (d.subscribers || []).map(maskSub);
  if (path === 'subscriber') { d.sub = maskSub(d.sub); delete d.brevo; }
  if (path === 'feedback') ['ratings', 'wishes'].forEach(k => d[k] = (d[k] || []).map(x => Object.assign({}, x, { name: x.name && x.name.includes('@') ? maskEmail(x.name) : maskName(x.name) })));
  if (path === 'overview' && d.waves) Object.keys(d.waves).forEach(w => d.waves[w].unsent = (d.waves[w].unsent || []).map(x => Object.assign({}, x, { name: String(x.name).includes('@') ? maskEmail(x.name) : maskName(x.name) })));
  return d;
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
// 只看每天的日報（主旨以 📬 開頭；登入信不算）；同一封信的事件用 messageId 串起來，日期＝寄出時的台北日期。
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
// （mailRuns、jobRuns 在 lib/admin_data.mjs：寄信 Action 最近幾次、每個自動工作最近幾次的結果）
const ISSUE_RE = /^(issues\/\d{4}-\d{2}-\d{2}|test\/[A-Za-z0-9._-]{1,60})$/;
const taipeiToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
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

// 「曝光」的「現在重新抓」：觸發 .github/workflows/reach.yml（同一個 MAIL_DISPATCH_TOKEN；只讀各平台的數字、寫曝光紀錄，不寄信不發文）。
// 已經在跑就不再觸發；回傳觸發時間，畫面拿它判斷新的數字寫進去了沒
async function dispatchReach(env) {
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN，見 docs/admin.md。' }, 400);
  const last = await gh(env, '/actions/workflows/reach.yml/runs?per_page=1').then(r => r.ok ? r.json() : null).catch(() => null);
  const run = last && (last.workflow_runs || [])[0];
  if (run && run.status !== 'completed') return json({ ok: true, running: true, msg: '已經在抓了，約 1–2 分鐘。' });
  const r = await gh(env, '/actions/workflows/reach.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。權杖可能過期或權限不對。' }, 502);
  return json({ ok: true, msg: '開始抓各平台的數字，約 1–2 分鐘，好了會自動換上。' });
}

// 〈助理〉分頁的「✅ 同意」「❌ 不要」：和 Telegram 同一條路，觸發 .github/workflows/approve.yml（tool/approve_rule.js 只改那一條規則，改好私訊結果）
async function dispatchRule(env, b) {
  const id = String(b.id || ''), decision = b.decision === 'approve' ? 'approve' : b.decision === 'reject' ? 'reject' : '';
  if (!/^\d{4}-\d{2}-\d{2}-\d{1,2}$/.test(id) || !decision) return json({ ok: false, msg: '格式不對。' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN。' }, 400);
  const r = await gh(env, '/actions/workflows/approve.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { id, decision } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。' }, 502);
  return json({ ok: true, msg: decision === 'approve' ? '已送出，約 3 分鐘改好，Telegram 會通知結果' : '已記下，維持現狀' });
}

// 〈研究員〉的「開始執行」「不做」「我做完了」：觸發 .github/workflows/plan.yml（tool/plan_action.js；程式類會叫醒雲端的 Claude，見 docs/growth-system.md）
async function dispatchPlan(env, b) {
  const id = String(b.id || ''), action = ['start', 'drop', 'done'].includes(b.action) ? b.action : '';
  if (!/^G-\d{4}-\d{2}-\d{2}-\d{1,2}$/.test(id) || !action) return json({ ok: false, msg: '格式不對。' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN。' }, 400);
  const r = await gh(env, '/actions/workflows/plan.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { id, action } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。' }, 502);
  return json({ ok: true, msg: action === 'start' ? '開始執行了，約 3 分鐘這一頁會更新，Telegram 會通知下一步' : action === 'drop' ? '收到，約 3 分鐘這一頁會更新（寫稿實驗會改回原本的規則）' : '收到，開始看效果' });
}

// 〈總覽 › 日曆〉專案的按鈕：觸發 .github/workflows/project.yml（tool/project_action.js），只有擁有者能按。pick 要帶 n（第幾張），edit 要帶 note（要改什麼）
async function dispatchProject(env, b) {
  const id = String(b.id || ''), action = ['ok', 'no', 'cancel', 'resume', 'pick', 'redo', 'go', 'edit', 'did'].includes(b.action) ? b.action : '';
  const n = action === 'pick' ? String(b.n || '') : '', note = action === 'edit' ? String(b.note || '').trim().slice(0, 500) : '';
  if (!/^[a-z0-9-]{1,40}$/.test(id) || !action || (action === 'pick' && !/^[1-9]$/.test(n)) || (action === 'edit' && !note)) return json({ ok: false, msg: '格式不對。' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN。' }, 400);
  const r = await gh(env, '/actions/workflows/project.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { id, action, n, note } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。' }, 502);
  return json({ ok: true, msg: '收到，存好會用 Telegram 告訴你' });
}

// 老闆 App〈待決定〉的「重跑」（2026-12-22）：只重跑那一個排程最近一次失敗的工作（GitHub 的 rerun-failed-jobs），不改程式、不改設定。
// 老闆 App〈英文〉：推薦清單直接讀 GitHub 上的 state/english.json（english.yml 每天更新）
// 澳幣匯率：10 分鐘內用同一份，不要每次打開都去問銀行；讀不到新的就用上一份，畫面上有寫是幾點的價格
async function audData(later) {
  const C = globalThis.caches && caches.default, key = new Request('https://admin-cache.fiveminute.today/aud'), hit = C ? await C.match(key).then(r => r ? r.json() : null).catch(() => null) : null;
  if (hit && Date.now() - hit.read < 600e3) return hit;
  const d = await aud().catch(() => null);
  if (!d || !d.ok) return hit || d || { ok: false, msg: '匯率現在讀不到，等一下再試' };
  d.read = Date.now();
  if (C) later(C.put(key, new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } })).catch(() => {}));
  return d;
}
async function englishData() {
  const r = await fetch('https://raw.githubusercontent.com/' + REPO + '/main/state/english.json?t=' + Date.now(), { cf: { cacheTtl: 0 } }).catch(() => null);
  if (!r || !r.ok) return { ok: true, picks: [], feedback: {}, msg: '還沒有推薦，第一次會在 english.yml 跑完後出現' };
  const j = await r.json().catch(() => ({}));
  return { ok: true, updated: j.updated || '', date: j.date || '', picks: j.picks || [], feedback: j.feedback || {} };
}
// 「喜歡／不對味」：觸發 english.yml 記下來（不對味的是今天這段就重挑，約 1–2 分鐘）
async function englishFeedback(env, b) {
  const id = String(b.id || ''), v = Number(b.v);
  if (!/^[\w-]{6,20}$/.test(id) || ![1, -1, 0].includes(v)) return json({ ok: false, msg: '不認得的影片或回饋。' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN，見 docs/admin.md。' }, 400);
  const r = await gh(env, '/actions/workflows/english.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { fb: id + ':' + v } }) });
  if (r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。權杖可能過期或權限不對。' }, 502);
  return json({ ok: true, msg: v < 0 ? '記下了，約 1–2 分鐘換一支' : '記下了' });
}

// 只接受 JOBS 裡的排程；文件檢查、核准、計畫這三個重跑沒有意義，不接受
// 會發文或寫紀錄的那幾個也不接受：GitHub 的「重跑」用當時的舊檔案，可能重複發；它們一天本來就會自己再跑好幾次
const NO_RERUN = ['docs.yml', 'approve.yml', 'plan.yml', 'clips.yml', 'watch.yml', 'film.yml', 'english.yml', 'boss_mail.yml', 'project.yml'];
async function rerunJob(env, b) {
  const wf = String(b.wf || '');
  if (!JOBS.includes(wf) || NO_RERUN.includes(wf)) return json({ ok: false, msg: '這個排程不能從這裡重跑。' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, msg: '還沒設定 MAIL_DISPATCH_TOKEN。' }, 400);
  const l = await gh(env, '/actions/workflows/' + wf + '/runs?per_page=5');
  if (!l.ok) return json({ ok: false, msg: 'GitHub 讀不到（' + l.status + '）。' }, 502);
  const runs = (await l.json()).workflow_runs || [];
  const last = runs.find(x => x.status === 'completed');
  if (runs[0] && runs[0].status !== 'completed') return json({ ok: false, msg: '正在跑，等它跑完再看。' }, 409);
  if (!last || last.conclusion !== 'failure') return json({ ok: false, msg: '最近一次沒有失敗，不用重跑。' }, 409);
  const r = await gh(env, '/actions/runs/' + last.id + '/rerun-failed-jobs', { method: 'POST' });
  if (r.status !== 201 && r.status !== 204) return json({ ok: false, msg: 'GitHub 拒絕了（' + r.status + '）。' }, 502);
  return json({ ok: true, msg: '開始重跑了，幾分鐘後這裡會更新' });
}

// 老闆 App〈求職〉（2026-12-22）：讀「求職投遞紀錄」試算表的 Apps Script。帶 CAREER_KEY 才會多回傳每一筆投遞紀錄（公司、職位、狀態），
// 沒設 CAREER_KEY 就只有數字。試算表不在這個 repo，程式在 Apps Script 那邊（擁有者自己的）
const CAREER_URL = 'https://script.google.com/macros/s/AKfycbxadTra9KiIcIa5WcOpEsWAzgMIsV6HiVU4rqSgnqJZfCDOo_dziT952w0jbNX17_RWCg/exec';
async function careerData(env) {
  const r = await fetch(CAREER_URL + (env.CAREER_KEY ? '?key=' + encodeURIComponent(env.CAREER_KEY) : ''), { redirect: 'follow' });
  if (!r.ok) return { ok: false, msg: '求職試算表讀不到（' + r.status + '）' };
  const d = await r.json().catch(() => null);
  return d || { ok: false, msg: '求職試算表回傳的不是資料' };
}

// 右上角的助手：{ text, history, view } 問一題；{ act } 按了確認按鈕；{ claude, text } 交給 Claude
async function assistant(env, origin, b, waitUntil) {
  if (b.act) {
    const a = parseAction(b.act);
    if (!a) return { ok: false, msg: '不認得的動作' };
    const r = await runAction(env, a, '後台');
    return r.ok ? { ok: true, msg: '已開始：' + a.label + '，約 2–5 分鐘完成' } : { ok: false, msg: r.log ? '沒送出去（GitHub ' + r.status + '），過幾分鐘再按一次' : '後台紀錄寫不進去，為了安全先不做，過幾分鐘再試' };
  }
  if (b.claude) {
    const r = await handToClaude(env, origin, { task: String(b.claude).slice(0, 2000), original: String(b.text || '').slice(0, 1000), recent: [] });
    return r.url ? { ok: true, msg: '已交給 Claude，約 3–6 分鐘後在 Telegram 回你', url: r.url } : { ok: false, msg: r.limit ? '今天已經請 Claude 查了 ' + r.limit + ' 次，明天再交給它' : '現在叫不醒 Claude，過幾分鐘再按一次' };
  }
  if (await chatCount(false, '__ask-count') >= AA.DAY_LIMIT) return { ok: false, msg: '今天問了 ' + AA.DAY_LIMIT + ' 次，為了留額度給影片整理，明天再問' };
  const none = () => null;
  const base = readers(env, origin), read = Object.assign({}, base, {
    today_status: async () => AA.todayView(await base.today_status()),
    goals_progress: async () => AA.goalsView(...await Promise.all([reachData(env, false, p => waitUntil(p)).catch(none), morningData(env).catch(none), careerData(env).catch(none)])),
    supply_status: async () => AA.supplyView(await morningData(env)), job_stats: async () => AA.jobView(await careerData(env)), english_pick: async () => AA.englishView(await englishData()), aud_rate: async () => AA.audView(await audData(p => waitUntil(p))) });
  const r = await AA.ask({ text: b.text, history: b.history, view: b.view, key: env.GEMINI_API_KEY, read });
  if (r.ok) await chatCount(true, '__ask-count');
  return r;
}

const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env, params, waitUntil }) {
  const who = await accessEmail(request, env).catch(() => null);
  if (!who) return json({ ok: false, msg: '沒有權限。' }, 403);
  const path = [].concat(params.path || []).join('/');
  const url = new URL(request.url);
  const me = await roleOf(env, who);
  if (!me.role) return json({ ok: false, msg: me.error ? '暫時查不到你的權限（Apps Script 沒回應），請稍後再試。' : who + ' 不在後台人員名單上。請擁有者在後台「管理者」把你加進來。' }, 403);
  const perms = PERMS[me.role], can = k => perms.includes(k), full = can('full');
  if (request.method === 'GET') {
    if (path === 'me') return json({ ok: true, who, role: me.role, name: me.name || '', perms });
    if (path === 'team') return json(await app(env, { api: 'adminTeam', who }));
    if (path === 'overview') {
      const [{ o, latest, en }, quota] = await Promise.all([overviewData(env, url.origin), lineQuota(env)]);
      return json({ ...maskOut(full ? '' : path, o), who, role: me.role, perms, lineQuota: quota, latest, en });
    }
    if (path === 'subscribers') { const d = await app(env, { api: 'adminList' }); return json(full ? d : maskOut(path, d)); }
    if (path === 'subscriber') {
      const d = await app(env, { api: 'adminDetail', id: url.searchParams.get('id') || '' });
      if (!full) return json(maskOut(path, d));
      if (d && d.ok && d.sub && d.sub.email) d.brevo = await brevoDelivery(env, d.sub.email);
      return json(d);
    }
    if (path === 'feedback') { const d = await app(env, { api: 'adminFeedback' }); return json(full ? d : maskOut(path, d)); }
    if (path === 'menu') return json(await app(env, { api: 'adminMenu' }));
    if (path === 'reach') return json(await reachData(env, url.searchParams.get('fresh') === '1', p => waitUntil(p), 20e3));  // 曝光：只有數字，沒有讀者資料，檢視者也能看
    if (path === 'funnel') return json(await app(env, { api: 'adminFunnel' }));  // 訂閱每一步的匿名次數（2026-12-03）：沒有讀者資料
    if (path === 'runs') return json(await mailRuns(env));
    if (path === 'jobs') return json(await jobRuns(env));
    if (path === 'quota') return json(await quotaLive(env, { ask: [await chatCount(false, '__ask-count'), AA.DAY_LIMIT], claude: [await chatCount(false), CHAT_LIMIT] }));  // 〈設定 › 額度〉即時用量（2026-12-19）：只有數字，沒有讀者資料
    if (path === 'morning') return json(await morningData(env));  // 〈早晨日報〉：網站 /supply/ 的文章、排程、追蹤頻道；沒有讀者資料
    if (path === 'health') return json(await app(env, { api: 'healthState' }));
    if (path === 'english') return json(await englishData());  // 老闆 App〈英文〉每日推薦（state/english.json，tool/english.js 產生）；公開 YouTube 影片，沒有讀者資料
    if (path === 'aud') return json(await audData(p => waitUntil(p)));  // 〈匯率〉澳幣（lib/aud.mjs）：銀行公開的牌告，沒有讀者資料
    if (path === 'career') return me.role === 'owner' ? json(await careerData(env)) : json({ ok: false, msg: '只有擁有者看得到求職紀錄。' }, 403);  // 老闆 App〈求職〉  // 值班助理的記憶（〈助理〉分頁）；沒有讀者資料
    return json({ ok: false, msg: 'not found' }, 404);
  }
  if (request.method === 'POST' && (path === 'action' || path === 'mail' || path === 'team' || path === 'reach' || path === 'rules' || path === 'plan' || path === 'project' || path === 'rerun' || path === 'english' || path === 'assistant')) {
    // 自訂標頭：別的網站沒辦法替你送出（瀏覽器會先問，這裡不允許跨站）
    if (request.headers.get('X-Admin') !== '1') return json({ ok: false, msg: 'bad request' }, 400);
    let b = {};
    try { b = await request.json(); } catch (e) { return json({ ok: false, msg: 'bad json' }, 400); }
    const deny = () => json({ ok: false, msg: '你的角色（' + ROLE_NAME[me.role] + '）不能做這件事。' }, 403);
    if (path === 'team') {
      if (b.op !== 'notify' && !can('team')) return deny();
      if (b.op === 'notify' && b.notify && !full) return deny();
      const r = await app(env, { api: 'adminTeamSave', who, op: String(b.op || ''), email: String(b.email || ''), role: String(b.role || ''), name: String(b.name || ''), notify: !!b.notify });
      roleCache.clear();
      return json(r);
    }
    if (path === 'reach') return full ? dispatchReach(env) : deny();
    if (path === 'rules') return can('rules') ? dispatchRule(env, b) : deny();
    if (path === 'plan') return can('rules') ? dispatchPlan(env, b) : deny();
    if (path === 'project') return me.role === 'owner' ? dispatchProject(env, b) : deny();
    if (path === 'rerun') return full ? rerunJob(env, b) : deny();
    if (path === 'english') return full ? englishFeedback(env, b) : deny();
    if (path === 'assistant') return me.role === 'owner' ? json(await assistant(env, url.origin, b, waitUntil)) : deny();  // 看得到求職數字，只給擁有者
    if (path === 'mail') return can('mail:' + (b.mode === 'live' ? 'live' : b.mode === 'resend' ? 'resend' : 'test')) ? dispatchMail(env, who, b) : deny();
    if (!['link', 'stop', 'resume', 'delete'].includes(b.act)) return json({ ok: false, msg: '不認得的動作。' }, 400);
    if (!can('act:' + b.act)) return deny();
    return json(await app(env, { api: 'adminAction', id: String(b.id || ''), act: b.act, who }));
  }
  return json({ ok: false, msg: 'method not allowed' }, 405);
}
