// 值班助理：https://fiveminute.today/health/tick（Cloudflare Pages Function）
// 使用者 2026-11-27：電腦不一定在身邊，要有助理定期檢查後台；發現異常能自己修的就修，不能修的跟我討論（Telegram 私訊）。
//
// 誰呼叫：Apps Script 的 healthTick（每小時一次，帶 SEND_API_KEY 和上次的 state；這裡回傳新的 state，Apps Script 存回指令碼屬性）。
// 判斷標準：和後台「今天」「每日紀錄」同一套（site/admin/rules.js 的 dayItems／judge），讀同一份資料（lib/admin_data.mjs）。
// 發現「失敗」或「部分成功」時：
//   1. 自己修（已知、安全、重來也不會重複的）：每一項每天最多一次，先寫後台紀錄（auto-fix），寫不進去就不修
//      - 寄信：過了期限還有讀者沒收到 → 觸發 mail.yml 補寄那個時段（send_mail.js 只寄今天還沒收到的人）
//      - 社群圖文：Threads／Facebook／Instagram／TG 中文 失敗或過了期限沒有紀錄 → 重發那個平台（各工具會跳過今天已貼過的）
//      - 中文短影音：影片工作失敗、一個平台都沒發出去 → 用最新的稿子重做並發文（short.yml action=post）
//      - 中英文短影音：其他平台都發了、只有 YouTube 失敗或過了期限沒有紀錄 → 同一期再跑一次 post（其他平台會跳過，2026-12-02）
//      - 網站部署失敗（多半是 Cloudflare 暫時故障）→ 從 main 重新部署（每天最多一次）
//   2. 其他的、或自己修了 40 分鐘後還是不行 → 叫醒 Claude 的「值班助理」routine（routine/assistant-prompt.txt）查原因，
//      Telegram 私訊使用者，附上對話連結（在 Claude App 打開就能和它討論）
//   3. 恢復了 → 私訊「已恢復」
//   4. 每天台北 07:00 後第一次檢查：私訊昨天的日報（10 項、寄送、社群、助理做了什麼、訂閱、評分、曝光；順便證明助理還活著）
// 全部正常就不出聲。見 docs/admin.md〈值班助理〉。
//
// 需要的 Pages secrets（site.yml 從 GitHub secrets 寫入）：SEND_API_KEY、MAIL_DISPATCH_TOKEN、TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT、
//   CLAUDE_ASSISTANT_TOKEN（routine 的 API 權杖；沒設就只私訊、不叫 Claude）
// 本機／手動：{ key, dry: true } 只回傳判斷結果和「會做什麼」，不修、不私訊、不叫 Claude；{ key, test: 'dm' } 送一則測試私訊；
//   { key, test: 'report', date? } 現在就私訊一份日報（預設昨天；date＝今天就是到目前為止）
import rules from '../../site/admin/rules.js';
import { app, gh, jobRuns, overviewData } from '../../lib/admin_data.mjs';

const { dayItems, judge, hm, ownerHm, tzAt, SOCIAL } = rules;  // 訊息裡的時間用 ownerHm：墨爾本（台北）
const ROUTINE = 'trig_01GEgQ6qALM1MsurYRZZUJKs';  // Claude 的「值班助理」routine（claude.ai/code/routines）
const ADMIN_URL = 'https://fiveminute.today/admin/';
const H = 3600e3, RETRY_AFTER = 40 * 60e3;
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const prevDay = d => new Date(Date.parse(d + 'T12:00:00Z') - 24 * H).toISOString().slice(0, 10);
const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
const tpHour = now => new Date(now + 8 * H).getUTCHours();

// 社群圖文各平台怎麼重發（.github/workflows 的手動執行；工具本身會跳過今天已貼過的）
const REPOST = {
  threads: ['threads.yml', { action: 'post' }],
  facebook: ['facebook.yml', { action: 'post' }],
  instagram: ['facebook.yml', { action: 'ig-post' }],
  'telegram-zh': ['telegram.yml', { lang: 'zh' }],
};
const platKey = label => (SOCIAL.find(p => p[1] === label) || [])[0];
const late = (x, now) => now >= x.deadline;

// ===== 讀資料 =====
export async function load(env, origin) {
  const pub = f => fetch(origin + f, { cf: { cacheTtl: 0 } }).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] }));
  const [{ o, latest, en }, jobs, zh, ena] = await Promise.all([overviewData(env, origin), jobRuns(env), pub('/archive.json'), pub('/en/archive.json')]);
  if (!o || !o.ok) throw new Error('Apps Script 沒回應（' + ((o && (o.error || o.msg)) || '讀不到總覽') + '）');
  const ARCH = { zh: new Set((zh.items || []).map(x => x.date)), en: new Set((ena.items || []).map(x => x.date)), enR: new Map((ena.items || []).map(x => [x.date, x.regions || []])) };
  return { OV: { ...o, latest, en }, JOBS: jobs, ARCH };
}

// 一項現在哪裡不對（給人看的一句話）
function what(x, s, now) {
  const T = x.targets || [], ok = T.filter(t => t.s === 'ok').length;
  const bad = T.filter(t => t.s === 'fail' || (t.s === 'miss' && late(x, now)));
  if (x.kind === 'mail') {
    if (x.readers) return (x.readers[1] - x.readers[0]) + ' 位過了 ' + ownerHm(x.deadline) + ' 還沒收到' + (x.errT && x.errT.length ? '（' + x.errT.length + ' 位寄送出錯）' : '');
    return '過了 ' + ownerHm(x.deadline) + ' 還沒有寄送紀錄';
  }
  if (x.kind === 'plat') return (x.why ? x.why + '・' : '') + (bad.length ? bad.map(t => t.label + (t.s === 'fail' ? ' 失敗' + (t.note ? '（' + String(t.note).slice(0, 80) + '）' : '') : ' 沒有紀錄')).join('、') : '') || '工作失敗';
  return s === 'fail' ? '過了 ' + ownerHm(x.deadline) + ' 還沒推上' : ok + '／' + T.length;
}

// ===== 能自己修的：回傳要做的事（或 null）=====
function planFix(x, c, now, today) {
  const jobs = (c.JOBS && c.JOBS.jobs) || {};
  const running = wf => Array.isArray(jobs[wf]) && jobs[wf].some(r => r.status !== 'completed');
  if (x.kind === 'mail' && x.date === today && late(x, now) && !x.waiting) {
    const w = c.OV.waves && c.OV.waves[x.key];
    const left = w ? w.active - w.sent : 0;
    if (!left || running('mail.yml')) return null;
    return { label: '補寄給這 ' + left + ' 位（今天收過的人不會重複收到）', acts: [{ wf: 'mail.yml', inputs: x.key === 'asia' ? { mode: 'live' } : { mode: 'live', wave: x.key } }] };
  }
  if (x.key === 'social' && x.date === today) {
    const ps = (x.targets || []).filter(t => t.s === 'fail' || (t.s === 'miss' && late(x, now))).map(t => platKey(t.label)).filter(k => REPOST[k]);
    if (!ps.length) return null;
    return { label: ps.map(k => SOCIAL.find(p => p[0] === k)[1]).join('、') + ' 重發一次（已貼過的會自動跳過）',
      acts: ps.map(k => ({ wf: REPOST[k][0], inputs: { ...REPOST[k][1], issue: 'issues/' + x.date } })) };
  }
  if ((x.key === 'short' || x.key === 'shortB') && x.jobFail && x.run && x.run.id && !(x.targets || []).some(t => t.s === 'ok')) {
    // 用 main 上最新的稿子重新做一次並發文（不是重跑那一次：重跑會用當時的舊稿，稿子改短後還是失敗；2026-12-02）。傍晚那支（2026-12-03）一樣
    if (running('short.yml')) return null;
    const b = x.key === 'shortB';
    return { label: (b ? '傍晚那支' : '中文') + '短影音用最新的稿子重做一次並發文（已貼過的平台會跳過）', acts: [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + x.date + (b ? '/b' : '') } }] };
  }
  // 只差 YouTube：其他平台都 ok，YouTube 失敗或過了期限沒紀錄 → 同一期再 post 一次（Threads、FB、IG 讀最近貼文、Telegram 查社群紀錄，都會跳過；YouTube 讀最近上傳也會跳過）
  if ((x.key === 'short' || x.key === 'shortEn' || x.key === 'shortB') && x.date === today && !x.na) {
    const T = x.targets || [], yt = T.find(t => t.label === 'YouTube');
    if (yt && (yt.s === 'fail' || (yt.s === 'miss' && late(x, now))) && T.every(t => t === yt || t.s === 'ok')) {
      if (running('short.yml')) return null;
      return { label: ({ short: '中文', shortEn: '英文', shortB: '傍晚那支' })[x.key] + '短影音 YouTube 重發一次（其他平台已貼過會跳過）',
        acts: [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + x.date + ({ short: '', shortEn: '/en', shortB: '/b' })[x.key] } }] };
    }
  }
  return null;
}
export { planFix };  // tool/test_health.mjs 直接測規則

async function doActs(env, acts) {
  for (const a of acts) {
    const r = a.rerun ? await gh(env, '/actions/runs/' + a.rerun + '/rerun-failed-jobs', { method: 'POST' })
      : await gh(env, '/actions/workflows/' + a.wf + '/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: a.inputs || {} }) });
    if (r.status !== 201 && r.status !== 204) throw new Error('GitHub 拒絕了（' + r.status + '）');
  }
}

// 失敗的 Action：最後幾十行紀錄（給 Claude 查原因，它在 routine 裡讀不到 Actions 的紀錄）
async function logTail(env, runId) {
  try {
    const j = await gh(env, '/actions/runs/' + runId + '/jobs').then(r => r.json());
    const job = (j.jobs || []).find(x => x.conclusion === 'failure') || (j.jobs || [])[0];
    if (!job) return '';
    const t = await gh(env, '/actions/jobs/' + job.id + '/logs').then(r => r.ok ? r.text() : '');
    return t.split('\n').map(l => l.replace(/^\S+Z /, '')).filter(Boolean).slice(-40).join('\n').slice(-3500);
  } catch (e) { return ''; }
}

// 台北晚上 11 點到早上 7 點一律靜音（美洲那一波的問題常在半夜，訊息照送、不響）
export async function tg(env, text, silent, buttons) {
  const h = tpHour(Date.now()), quiet = h >= 23 || h < 7;
  const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_OWNER_CHAT, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !!silent || quiet, ...(buttons ? { reply_markup: buttons } : {}) }),
  });
  if (!r.ok) throw new Error('Telegram ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

// 叫醒 Claude 的值班助理：回傳對話網址（或錯誤）
export async function wakeClaude(env, payload) {
  if (!env.CLAUDE_ASSISTANT_TOKEN || /PLACEHOLDER/.test(ROUTINE)) return { error: '還沒設定 Claude 值班助理的權杖' };
  try {
    const r = await fetch('https://api.anthropic.com/v1/claude_code/routines/' + ROUTINE + '/fire', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.CLAUDE_ASSISTANT_TOKEN, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: JSON.stringify(payload, null, 1).slice(0, 60000) }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: 'Claude ' + r.status + (j.error && j.error.message ? ' ' + j.error.message : '') };
    return { url: j.claude_code_session_url };
  } catch (e) { return { error: 'Claude 連不上' }; }
}

// ===== 每天的日報（昨天）=====
// 一則訊息看完昨天：每一項的結果、寄了多少、社群發了沒、訂閱、曝光、讀者評分、助理做了什麼。
// 版面（使用者 2026-11-27：報告要美觀）：每一區一個圖示＋粗體標題，狀態用顏色圓點（和後台的綠、黃、紅一致），有問題的放在引用框裡，最下面兩個按鈕
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const DOT = { ok: '🟢', partial: '🟡', fail: '🔴', running: '🔵', pending: '⚪', na: '⚪', none: '⚪' };
const num = n => Number(n || 0).toLocaleString('en-US');
export function dailyReport(c, date, now, st, reach) {
  const o = c.OV, items = dayItems(date, now, c).map(x => ({ x, s: judge(x, now) }));
  const n = k => items.filter(y => y.s === k).length, bad = items.filter(y => y.s === 'fail' || y.s === 'partial');
  const counted = items.filter(y => y.s !== 'na' && y.s !== 'none').length;
  const by = g => items.filter(y => y.x.group === g);
  const off = y => y.s === 'na' || y.s === 'none';
  const plat = y => { const T = y.x.targets || []; return T.filter(t => t.s === 'ok').length + '/' + T.length; };
  const L = [];
  L.push('📋 <b>早上五分鐘・日報</b>');
  L.push('<i>' + md(date) + '（' + WD[new Date(date + 'T12:00:00Z').getUTCDay()] + '）</i>');
  L.push('');
  if (bad.length) {
    L.push((n('fail') ? '🔴' : '🟡') + ' <b>' + [n('fail') ? n('fail') + ' 項失敗' : '', n('partial') ? n('partial') + ' 項部分成功' : ''].filter(Boolean).join('、') + '</b>・共 ' + counted + ' 項');
    L.push('<blockquote>' + bad.map(y => DOT[y.s] + ' ' + esc(y.x.label) + '：' + esc(what(y.x, y.s, now))).join('\n') + '</blockquote>');
  } else L.push('🟢 <b>全部順利</b>・' + counted + ' 項都成功');
  L.push('');
  L.push('📰 <b>今天這期</b>');
  L.push(by('content').map(y => DOT[y.s] + ' ' + esc(y.x.node.replace(/版$/, ''))).join('　'));
  L.push('');
  L.push('✉️ <b>寄給讀者</b>');
  by('mail').forEach(y => {
    const r = y.x.run || {};
    L.push(DOT[y.s] + ' ' + esc(y.x.node) + '　' + (off(y) ? esc(y.x.short || '沒有讀者') : 'Email ' + (r.sent || 0) + (r.line ? '・LINE ' + r.line : '')));
  });
  L.push('');
  L.push('📣 <b>貼到社群</b>');
  const soc = by('social').map(y => DOT[y.s] + ' ' + esc(y.x.node) + (off(y) ? '' : ' ' + plat(y)));
  for (let i = 0; i < soc.length; i += 2) L.push(soc.slice(i, i + 2).join('　'));
  L.push('');
  // 訂閱
  const d = (o.days || []).find(x => x.date === date) || {};
  L.push('👥 <b>訂閱</b>　<b>' + num(o.active) + '</b> 位');
  L.push('昨天 +' + (d.joined || 0) + ' / −' + (d.left || 0) + '・近 7 天 +' + (o.new7 || 0) + ' / −' + (o.left7 || 0));
  // 曝光：昨天發的貼文到目前的觀看次數、網站造訪（每天 23:30 抓，之後還會再增加）
  if (reach && reach.ok) {
    const views = (reach.posts || []).filter(p => p.date === date).reduce((a, p) => a + (p.views || 0), 0);
    const visits = (reach.visits || []).filter(v => v.date === date).reduce((a, v) => a + (v.value || 0), 0);
    if (views || visits) { L.push(''); L.push('👀 <b>曝光</b>'); L.push([views ? '貼文觀看 <b>' + num(views) + '</b>' : '', visits ? '網站造訪 <b>' + num(visits) + '</b>' : ''].filter(Boolean).join('・')); }
  }
  const rt = (o.ratings || []).find(x => x.date === date);
  if (rt && (rt.up || rt.down)) { L.push(''); L.push('⭐ <b>讀者評分</b>　👍 ' + rt.up + '・👎 ' + rt.down + (rt.comments ? '・留言 ' + rt.comments : '')); }
  // 助理昨天做了什麼（記憶裡昨天的紀錄）
  const mine = Object.keys(st.items || {}).filter(k => k.indexOf(date + ':') === 0 || (k.indexOf('job:') === 0 && st.items[k].day === date)).map(k => st.items[k]);
  const fixed = mine.filter(r => r.fix).length, handed = mine.filter(r => r.esc).length;
  L.push('');
  L.push('🤖 <b>值班助理</b>　' + (fixed || handed ? [fixed ? '自己處理 ' + fixed + ' 件' : '', handed ? '交給 Claude ' + handed + ' 件' : ''].filter(Boolean).join('・') : '沒有需要處理的'));
  return L.join('\n');
}
// ===== Telegram「📊 助理狀況」按鈕的回覆（functions/telegram/webhook.js 呼叫；使用者 2026-11-28）=====
// 現在這一刻：今天每一項的狀態（和後台同一套規則）、有問題的是哪幾項、下一步、助理最後一次檢查是什麼時候、今天做了什麼、下一份週報
const HOURLY_LATE = 2.5 * H;  // 超過 2.5 小時沒檢查＝每小時的檢查可能停了
// extra（webhook 帶）：{ proposals: 等你決定的建議數, reachIssues: [抓不到曝光數字的平台與原因] }
// 給 Telegram 對話（functions/telegram/webhook.js 的 chat）用：現在每一項的狀態、今天助理做過什麼、最近失敗的自動工作。
// 雲端的 Claude 讀不到 Apps Script 和 GitHub Actions 的即時資料，所以問問題時把這份一起交給它
export function snapshot(c, now, st) {
  st = st && typeof st === 'object' ? st : {};
  const o = c.OV, today = o.today, items = dayItems(today, now, c).map(x => ({ x, s: judge(x, now) }));
  const count = {}; items.forEach(y => { count[y.s] = (count[y.s] || 0) + 1; });
  const bad = items.filter(y => y.s === 'fail' || y.s === 'partial').map(y => ({ item: y.x.key, label: y.x.label, state: y.s, what: what(y.x, y.s, now).replace(/<[^>]+>/g, ''),
    window: y.x.start ? ownerHm(y.x.start) + '–' + ownerHm(y.x.deadline) : '', targets: (y.x.targets || []).filter(t => t.s !== 'ok').map(t => t.label || t.key || '').filter(Boolean).slice(0, 12),
    run: y.x.run && y.x.run.url ? { url: y.x.run.url, conclusion: y.x.run.conclusion } : null }));
  const waiting = items.filter(y => y.s === 'running' || y.s === 'pending').map(y => y.x.label + (y.x.deadline ? '（' + ownerHm(y.x.deadline) + ' 前）' : ''));
  const done = Object.entries(st.items || {}).filter(([k, r]) => r && (k.startsWith(today) || r.day === today))
    .map(([k, r]) => ({ item: k, fixed: r.fixLabel || '', handedToClaude: !!r.esc, recovered: !!r.ok }));
  const jobs = Object.entries((c.JOBS && c.JOBS.jobs) || {}).map(([wf, l]) => [wf, Array.isArray(l) ? l.find(r => r.status === 'completed') : null])
    .filter(([, r]) => r && r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'skipped').map(([wf, r]) => ({ workflow: wf, conclusion: r.conclusion, at: r.created, url: r.url, title: r.title }));
  return { now: new Date(now).toISOString(), today, count, problems: bad, waiting, assistantToday: done, lastCheck: st.last ? new Date(st.last).toISOString() : null,
    paused: !!st.paused, subscribers: { active: o.active, new7: o.new7, left7: o.left7 }, failedJobs: jobs,
    runErrors: (o.runs || []).filter(r => r.date === today && r.errors).map(r => ({ mode: r.mode, errors: String(r.errors).slice(0, 800) })) };
}

export function statusText(c, now, st, extra) {
  st = st && typeof st === 'object' ? st : {};
  extra = extra || {};
  const o = c.OV, today = o.today, items = dayItems(today, now, c).map(x => ({ x, s: judge(x, now) }));
  const n = k => items.filter(y => y.s === k).length, bad = items.filter(y => y.s === 'fail' || y.s === 'partial');
  const left = n('running') + n('pending');
  const L = [];
  const tp = new Date(now + 8 * H);
  L.push('📊 <b>助理狀況</b>・' + md(today) + '（' + WD[new Date(today + 'T12:00:00Z').getUTCDay()] + '）' + String(tp.getUTCHours()).padStart(2, '0') + ':' + String(tp.getUTCMinutes()).padStart(2, '0'));
  L.push('');
  // 需要你做的事：放最上面，沒有就不顯示
  const todo = [];
  if (extra.proposals) todo.push('有 ' + extra.proposals + ' 條建議等你決定（按「🧪 學習」）');
  (extra.reachIssues || []).forEach(x => todo.push(esc(x)));
  if (todo.length) { L.push('🙋 <b>需要你做的事</b>'); todo.forEach(t => L.push('• ' + t)); L.push(''); }
  if (bad.length) {
    L.push((n('fail') ? '🔴' : '🟡') + ' <b>' + [n('fail') ? n('fail') + ' 項失敗' : '', n('partial') ? n('partial') + ' 項部分成功' : ''].filter(Boolean).join('、') + '</b>' + (left ? '・還有 ' + left + ' 項沒做完' : ''));
    L.push('<blockquote>' + bad.map(y => DOT[y.s] + ' ' + esc(y.x.label) + '：' + esc(what(y.x, y.s, now))).join('\n') + '</blockquote>');
  } else L.push('🟢 <b>' + (left ? '目前都正常，還有 ' + left + ' 項沒做完' : '今天的工作都做完了') + '</b>');
  const next = items.filter(y => y.s === 'running' || y.s === 'pending').sort((a, b) => a.x.start - b.x.start)[0];
  if (next) L.push((next.s === 'running' ? '正在進行：' : '下一步：' + ownerHm(next.x.start) + ' ') + esc(next.x.label) + (next.s === 'running' ? '（' + ownerHm(next.x.deadline) + ' 前）' : ''));
  L.push('');
  L.push('📰 ' + items.filter(y => y.x.group === 'content').map(y => DOT[y.s] + ' ' + esc(y.x.node.replace(/版$/, ''))).join('　'));
  L.push('✉️ ' + items.filter(y => y.x.group === 'mail').map(y => DOT[y.s] + ' ' + esc(y.x.node)).join('　'));
  L.push('📣 ' + items.filter(y => y.x.group === 'social').map(y => DOT[y.s] + ' ' + esc(y.x.node)).join('　'));
  L.push('');
  // 值班助理自己：最後一次檢查、今天做了什麼
  const last = Number(st.last) || 0;
  L.push('🤖 <b>值班助理</b>');
  L.push(last ? (now - last > HOURLY_LATE ? '⚠️ 最後一次檢查是 ' + ownerHm(last) + '，超過 2 小時沒檢查（每小時的檢查可能停了）' : '最後一次檢查：' + ownerHm(last) + '（每小時一次）') : '還沒有檢查紀錄');
  const mine = Object.keys(st.items || {}).filter(k => k.indexOf(today + ':') === 0 || (k.indexOf('job:') === 0 && st.items[k].day === today)).map(k => st.items[k]);
  const fixed = mine.filter(r => r.fix).length, handed = mine.filter(r => r.esc).length;
  L.push('今天：' + (fixed || handed ? [fixed ? '自己處理 ' + fixed + ' 件' : '', handed ? '交給 Claude ' + handed + ' 件' : ''].filter(Boolean).join('・') : '還沒有需要處理的'));
  // 下一份週一週報（週一台北 10:00）
  const wd = new Date(today + 'T12:00:00Z').getUTCDay(), before10 = tp.getUTCHours() < 10;
  const add = wd === 1 && before10 ? 0 : (8 - wd) % 7 || 7;
  const mon = new Date(Date.parse(today + 'T12:00:00Z') + add * 864e5).toISOString().slice(0, 10);
  L.push('📅 下一份週一週報：' + md(mon) + '（一）' + ownerHm(tzAt(mon, 10, 0, 'Asia/Taipei')));
  return L.join('\n');
}
export const statusButtons = date => ({ inline_keyboard: [[{ text: '🔄 重新整理', callback_data: 'status' }, { text: '📋 昨天日報', callback_data: 'report' }], [{ text: '📊 打開後台', url: ADMIN_URL }]] });

// 日報下面的按鈕：打開後台、看那一期
export const reportButtons = date => ({ inline_keyboard: [[{ text: '📊 打開後台', url: ADMIN_URL }, { text: '📰 看這一期', url: 'https://fiveminute.today/issues/' + date + '/' }]] });

// ===== 主流程 =====
export async function run(env, origin, state, opt) {
  const now = opt.now || Date.now(), dry = !!opt.dry;
  const st = { items: {}, days: {}, err: 0, ...(state && typeof state === 'object' ? state : {}) };
  const out = { fixed: [], escalated: [], recovered: [], messages: [], problems: [] };
  const say = (text, silent, buttons) => out.messages.push({ text, silent: !!silent, buttons });

  let c;
  try { c = await load(env, origin); } catch (e) {
    st.err = (st.err || 0) + 1;
    if (st.err === 3) say('⚠️ 值班助理連續 3 次讀不到後台資料：' + esc(e.message) + '\n後台 👉 ' + ADMIN_URL);
    return { st, out, error: e.message };
  }
  st.err = 0;
  st.last = now;  // 最後一次檢查的時間（Telegram「助理狀況」按鈕顯示，太久沒檢查就提醒）
  const today = c.OV.today, yest = prevDay(today);
  // 今天的每一項，加上昨天期限在 12 小時內的（英文短影音的期限是台北隔天 01:00）
  const items = dayItems(yest, now, c).filter(x => x.deadline > now - 12 * H).concat(dayItems(today, now, c));
  const escal = [];

  for (const x of items) {
    const s = judge(x, now), k = x.date + ':' + x.key, prev = st.items[k];
    const bad = s === 'fail' || s === 'partial';
    if (!bad) {
      if (prev && !prev.ok && (s === 'ok' || s === 'na')) { prev.ok = now; out.recovered.push(k); say('✅ 已恢復：' + esc(x.label) + (x.date !== today ? '（' + md(x.date) + '）' : '')); }
      continue;
    }
    const line = esc(x.label) + (x.date !== today ? '（' + md(x.date) + '）' : '') + '：' + esc(what(x, s, now));
    out.problems.push({ key: k, state: s, line });
    if (prev && !prev.ok) {
      // 修過了還沒好 → 交給 Claude
      if (prev.fix && !prev.esc && now - prev.fix >= RETRY_AFTER) { prev.esc = now; escal.push({ x, s, line, tried: prev.fixLabel }); }
      continue;
    }
    const fix = prev && prev.fix ? null : planFix(x, c, now, today);  // 同一項一天只自己修一次
    const rec = st.items[k] = prev && prev.fix ? { at: now, fix: prev.fix, fixLabel: prev.fixLabel } : { at: now };
    if (fix) {
      if (!dry) {
        const log = await app(env, { api: 'adminLog', who: '值班助理', act: 'auto-fix', note: x.date + ' ' + x.label + '：' + fix.label }).catch(() => null);
        if (!log || !log.ok) { rec.esc = now; escal.push({ x, s, line, tried: '（後台紀錄寫不進去，沒有自己修）' }); continue; }
        try { await doActs(env, fix.acts); } catch (e) { rec.esc = now; escal.push({ x, s, line, tried: fix.label + ' → ' + e.message }); continue; }
      }
      rec.fix = now; rec.fixLabel = fix.label;
      out.fixed.push({ key: k, fix: fix.label, acts: fix.acts });
      say('🔧 自己處理了\n• ' + line + '\n→ ' + esc(fix.label) + '\n約 40 分鐘後確認，沒好會再告訴你');
    } else { rec.esc = now; escal.push({ x, s, line }); }
  }

  // 其他自動工作（不在上面 10 項裡的）：最近一次失敗
  const jobs = (c.JOBS && c.JOBS.jobs) || {};
  for (const wf of ['site.yml', 'docs.yml', 'markets.yml', 'data.yml', 'threads.yml', 'reach.yml', 'research.yml']) {
    const l = Array.isArray(jobs[wf]) ? jobs[wf] : [];
    const r = l[0];
    if (!r || r.status !== 'completed' || ['success', 'skipped', 'cancelled'].includes(r.conclusion) || Date.parse(r.created) < now - 24 * H) continue;
    const k = 'job:' + wf + ':' + r.id;
    if (st.items[k]) continue;
    const rec = st.items[k] = { at: now, day: today };
    const line = esc(wf) + ' 失敗（' + esc(r.title || '') + '）';
    out.problems.push({ key: k, state: 'fail', line });
    const siteDay = 'site:' + today;
    if (wf === 'site.yml' && !st.days[siteDay]) {
      if (!dry) {
        const log = await app(env, { api: 'adminLog', who: '值班助理', act: 'auto-fix', note: '網站部署失敗，從 main 重新部署' }).catch(() => null);
        try { if (!log || !log.ok) throw new Error('後台紀錄寫不進去'); await doActs(env, [{ wf: 'site.yml' }]); }
        catch (e) { rec.esc = now; escal.push({ job: wf, run: r, line, tried: '重新部署 → ' + e.message }); continue; }
      }
      st.days[siteDay] = now; rec.fix = now;
      out.fixed.push({ key: k, fix: '重新部署網站' });
      say('🔧 自己處理了\n• 網站部署失敗（多半是 Cloudflare 暫時故障）\n→ 從 main 重新部署一次');
      continue;
    }
    rec.esc = now; escal.push({ job: wf, run: r, line });
  }

  // 交給 Claude：一次叫一個，所有問題一起給
  if (escal.length) {
    const lines = escal.map(e => '• ' + e.line + (e.tried ? '\n  （試過：' + esc(e.tried) + '）' : ''));
    let woke = { error: 'dry run' };
    if (!dry) {
      const problems = await Promise.all(escal.map(async e => {
        const x = e.x || {}, runInfo = x.run || e.run;
        return { item: e.job || x.key, label: e.job || x.label, date: x.date || today, state: e.s || 'fail', summary: e.line.replace(/<[^>]+>/g, ''),
          window: x.start ? hm(x.start) + '–' + hm(x.deadline) + '（台北）' : '', targets: (x.targets || []).filter(t => t.s !== 'ok'), why: x.why || '',
          tried: e.tried || '', run: runInfo ? { url: runInfo.url, title: runInfo.title, conclusion: runInfo.conclusion } : null,
          log: runInfo && runInfo.id && runInfo.conclusion && runInfo.conclusion !== 'success' ? await logTail(env, runInfo.id) : '' };
      }));
      woke = await wakeClaude(env, { now: new Date(now).toISOString(), today, admin: ADMIN_URL, problems,
        runErrors: (c.OV.runs || []).filter(r => r.date === today && r.errors).map(r => ({ mode: r.mode, errors: String(r.errors).slice(0, 1500) })) });
    }
    out.escalated = escal.map(e => (e.x ? e.x.date + ':' + e.x.key : 'job:' + e.job));
    // 使用者 2026-12-01：最好它自己解完再跟我說 → 交給 Claude 時只安靜地說一聲（不響），處理完的結果才響；叫不醒 Claude 才大聲說
    if (woke.url) say('🔍 發現異常，助理正在處理\n' + lines.join('\n') + '\n\n處理完會再告訴你結果：修好了，或需要你做什麼\n過程 👉 <a href="' + esc(woke.url) + '">打開對話</a>', true);
    else say('⚠️ 需要看一下\n' + lines.join('\n') + '\n\n（沒叫醒 Claude 助理：' + esc(woke.error) + '）\n後台 👉 ' + ADMIN_URL);
  }

  // 每天早上 7 點後第一次檢查：昨天的日報（使用者 2026-11-27：助理要每天傳報告）。也讓你知道助理還在
  if (tpHour(now) >= 7 && st.sum !== yest) {
    st.sum = yest;
    const reach = opt.reach !== undefined ? opt.reach : await app(env, { api: 'adminReach' }).catch(() => null);
    say(dailyReport(c, yest, now, st, reach), false, reportButtons(yest));
  }

  // 只留昨天以後的紀錄（Apps Script 指令碼屬性一個值最多 9KB）
  Object.keys(st.items).forEach(k => { const d = k.slice(0, 10), it = st.items[k]; if ((/^\d{4}/.test(d) ? d : it.day || '') < yest) delete st.items[k]; });
  Object.keys(st.days).forEach(k => { if (k.slice(-10) < yest) delete st.days[k]; });
  return { st, out };
}

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!env.SEND_API_KEY || b.key !== env.SEND_API_KEY) return json({ ok: false, error: 'unauthorized' }, 401);
  const tgReady = !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_OWNER_CHAT);
  if (b.test === 'dm') {
    if (!tgReady) return json({ ok: false, error: 'no TELEGRAM_OWNER_CHAT' }, 500);
    await tg(env, '👋 值班助理已接上。之後有異常會在這裡通知你，全部正常就不打擾。\n後台 👉 ' + ADMIN_URL);
    return json({ ok: true });
  }
  if (b.test === 'report') {
    if (!tgReady) return json({ ok: false, error: 'no TELEGRAM_OWNER_CHAT' }, 500);
    const c = await load(env, new URL(request.url).origin);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : prevDay(c.OV.today);
    const reach = await app(env, { api: 'adminReach' }).catch(() => null);
    const text = dailyReport(c, date, Date.now(), b.state || {}, reach);
    await tg(env, text, false, reportButtons(date));
    return json({ ok: true, text });
  }
  if (!b.dry && !tgReady) return json({ ok: false, error: 'no TELEGRAM_OWNER_CHAT（沒辦法通知，就不自己動手）' }, 500);
  const { st, out, error } = await run(env, new URL(request.url).origin, b.state, { dry: !!b.dry });
  const sent = [];
  if (!b.dry) for (const m of out.messages) { try { await tg(env, m.text, m.silent, m.buttons); sent.push(true); } catch (e) { sent.push(e.message); } }
  return json({ ok: !error, error, state: st, ...out, sent });
}

export async function onRequestGet() {
  return new Response('health tick', { status: 200 });
}
