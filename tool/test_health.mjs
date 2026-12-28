// 值班助理（functions/health/tick.js）的情境測試：假的 Apps Script／GitHub／Telegram／Claude，不連網路。node tool/test_health.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import assert from 'assert';
import { pathToFileURL, fileURLToPath } from 'url';
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(os.tmpdir(), 'fiveminute_tick_test.mjs');
let src = fs.readFileSync(path.join(REPO, 'functions/health/tick.js'), 'utf8')
  .replace("'../../site/admin/rules.js'", JSON.stringify(pathToFileURL(path.join(REPO, 'site/admin/rules.js')).href))
  .replace("'../../lib/admin_data.mjs'", JSON.stringify(pathToFileURL(path.join(REPO, 'lib/admin_data.mjs')).href))
  .replace(/const ROUTINE = 'trig_[A-Za-z0-9]+'/, "const ROUTINE = 'trig_TEST'");
fs.writeFileSync(tmp, src);
const T = await import(pathToFileURL(tmp).href + '?' + Date.now());

const today = '2026-11-27', yest = '2026-11-26';
const at = (hhmm, d) => Date.parse((d || today) + 'T' + hhmm + ':00+08:00');
let W, calls, social, latestEn, runsSite, shortRuns, mailRunning;
const P = st => ({ status: st, time: '08:30', note: st === 'failed' ? 'token expired' : '' });
function reset() {
  W = { asia: { active: 3, sent: 3, late: 0, unsent: [] }, europe: { active: 0, sent: 0, late: 0, unsent: [] }, americas: { active: 1, sent: 0, late: 0, unsent: [{ name: 'r@x', id: 'a' }] } };
  social = { 'telegram-zh': P('posted'), threads: P('posted'), facebook: P('posted'), instagram: P('posted'), 'threads-video': P('posted'), 'facebook-video': P('posted'), 'instagram-reels': P('posted'), 'telegram-zh-video': P('posted') };
  latestEn = ['asia', 'europe'];
  runsSite = [{ id: 1, status: 'completed', conclusion: 'success', created_at: new Date(at('08:50')).toISOString(), html_url: 'u', display_title: 'deploy' }];
  shortRuns = []; mailRunning = false;
}
const yesterdaySocial = Object.fromEntries(['telegram-zh', 'threads', 'facebook', 'instagram', 'threads-video', 'facebook-video', 'instagram-reels', 'telegram-zh-video', 'telegram-en', 'threads-video-en', 'facebook-video-en', 'instagram-reels-en', 'telegram-en-video'].map(k => [k, P('posted')]));
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const body = init.body ? JSON.parse(init.body) : null;
  const res = (o, status = 200) => ({ ok: status < 300, status, json: async () => o, text: async () => typeof o === 'string' ? o : JSON.stringify(o) });
  calls.push({ url, body, method: init.method || 'GET' });
  if (url.includes('script.google.com')) {
    if (body.api === 'adminOverview') return res({ ok: true, today, waves: W, active: 15, new7: 11, left7: 0, days: [{ date: yest, joined: 2, left: 1 }], ratings: [{ date: yest, up: 3, down: 0, comments: 1 }],
      runs: [{ date: today, mode: 'live', sent: 3, line: 0, errors: '' }, { date: yest, mode: 'live', sent: 3, line: 0 }, { date: yest, mode: 'live-americas', sent: 1, line: 0 }],
      social: { days: [{ date: today, p: social }, { date: yest, p: yesterdaySocial }] } });
    if (body.api === 'adminLog') return res({ ok: true });
    if (body.api === 'adminReach') return res({ ok: true, posts: [{ date: yest, views: 1200 }, { date: yest, views: 34 }, { date: today, views: 9 }], visits: [{ date: yest, platform: 'site', value: 87 }] });
  }
  if (url.endsWith('/latest.json') && !url.includes('/en/')) return res({ date: today, subject: 's', items: 4 });
  if (url.endsWith('/en/latest.json')) return res({ date: today, subject: 's', regions: latestEn });
  if (url.endsWith('/en/archive.json')) return res({ items: [{ date: yest, regions: ['asia', 'europe', 'americas'] }] });
  if (url.endsWith('/archive.json')) return res({ items: [{ date: yest }] });
  if (url.includes('api.github.com')) {
    if (/\/dispatches$/.test(url) || /rerun-failed-jobs$/.test(url)) return res('', 204);
    const wf = (url.match(/workflows\/([\w.]+)\/runs/) || [])[1];
    if (wf === 'site.yml') return res({ workflow_runs: runsSite });
    if (wf === 'short.yml') return res({ workflow_runs: shortRuns });
    if (wf === 'mail.yml') return res({ workflow_runs: mailRunning ? [{ id: 9, status: 'in_progress', created_at: new Date().toISOString() }] : [] });
    if (/\/jobs$/.test(url)) return res({ jobs: [{ id: 5, conclusion: 'failure' }] });
    if (/\/logs$/.test(url)) return res('2026-11-27T01:00:00Z line1\n2026-11-27T01:00:01Z Error: boom');
    if (wf) return res({ workflow_runs: [] });
  }
  if (url.includes('api.anthropic.com')) return res({ type: 'routine_fire', claude_code_session_url: 'https://claude.ai/code/session_x' });
  if (url.includes('api.telegram.org')) return res({ ok: true });
  throw new Error('unexpected fetch ' + url);
};
const env = { SEND_API_KEY: 'k', MAIL_DISPATCH_TOKEN: 'g', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_OWNER_CHAT: '1', CLAUDE_ASSISTANT_TOKEN: 'c' };
const O = 'https://fiveminute.today';
const go = async (state, now, dry) => { calls = []; return T.run(env, O, state, { now, dry }); };
const posts = re => calls.filter(c => c.method === 'POST' && re.test(c.url));
const base = { sum: yest, proj: today };

// 1. 10:30 全部正常：不出聲、不動手
reset();
let r = await go({ ...base }, at('10:30'));
assert.deepStrictEqual(r.out.messages, [], 'all fine = silent: ' + JSON.stringify(r.out.messages));
assert.strictEqual(posts(/github|anthropic/).length, 0);
console.log('1 ok: all fine is silent');

// 2. 亞洲 2 位過了 09:45 還沒收到 → 先記後台紀錄，再補寄（mode live，沒有 wave）
reset(); W.asia = { active: 3, sent: 1, late: 0, unsent: [{ name: 'a', id: '1' }, { name: 'b', id: '2' }] };
r = await go({ ...base }, at('10:00'));
const d = posts(/mail\.yml\/dispatches/);
assert.strictEqual(d.length, 1); assert.deepStrictEqual(d[0].body.inputs, { mode: 'live' });
assert.ok(calls.findIndex(c => c.body && c.body.api === 'adminLog') < calls.findIndex(c => /dispatches/.test(c.url)), 'log before dispatch');
assert.ok(/🔧/.test(r.out.messages[0].text) && /這 2 位/.test(r.out.messages[0].text), r.out.messages[0].text);
let st = r.st;
// 20 分鐘後還沒好：不重複動作、不重複通知
r = await go(st, at('10:20'));
assert.strictEqual(r.out.messages.length, 0); assert.strictEqual(posts(/dispatches|anthropic/).length, 0);
// 45 分鐘後還沒好：叫 Claude，私訊附對話連結
r = await go(r.st, at('10:45'));
assert.strictEqual(posts(/anthropic/).length, 1);
const fired = JSON.parse(posts(/anthropic/)[0].body.text);
assert.strictEqual(fired.problems[0].item, 'asia'); assert.ok(/補寄/.test(fired.problems[0].tried));
assert.ok(/🔍 發現異常，助理正在處理/.test(r.out.messages[0].text) && /session_x/.test(r.out.messages[0].text) && /試過/.test(r.out.messages[0].text), r.out.messages[0].text);
assert.ok(r.out.messages[0].silent, '交給 Claude 時不響，處理完的回報才響（使用者 2026-12-01）');
assert.strictEqual(posts(/dispatches/).length, 0, 'no second auto-fix');
// 收到了 → 已恢復
W.asia = { active: 3, sent: 3, late: 0, unsent: [] };
r = await go(r.st, at('11:30'));
assert.ok(/✅/.test(r.out.messages[0].text), JSON.stringify(r.out.messages));
r = await go(r.st, at('12:30'));
assert.strictEqual(r.out.messages.length, 0, 'recovered only once');
console.log('2 ok: mail auto-fix → escalate → recovered');

// 3. Threads、Instagram 失敗 → 各自重發；TG 英文不在中文時段
reset(); social.threads = P('failed'); delete social.instagram;
r = await go({ ...base }, at('10:15'));
const rp = posts(/dispatches/).map(c => [c.url.match(/workflows\/([\w.]+)/)[1], c.body.inputs]);
assert.deepStrictEqual(rp, [['threads.yml', { action: 'post', issue: 'issues/' + today }], ['facebook.yml', { action: 'ig-post', issue: 'issues/' + today }]], JSON.stringify(rp));
console.log('3 ok: social repost per platform');

// 4. 英文美洲版過了期限沒推上 → 直接交給 Claude（不能自己修）
reset();
r = await go({ ...base }, at('20:30'));
assert.ok(r.out.escalated.includes(today + ':en-americas'), JSON.stringify(r.out));
assert.strictEqual(posts(/dispatches/).length, 0);
assert.strictEqual(r.out.messages.length, 1);
// 同一個問題下一小時不再通知
r = await go(r.st, at('21:30'));
assert.ok(!r.out.escalated.includes(today + ':en-americas'));
console.log('4 ok: missing edition escalates once');

// 5. 網站部署失敗 → 重新部署一次；又失敗（新的一次）→ 交給 Claude
reset(); runsSite = [{ id: 2, status: 'completed', conclusion: 'failure', created_at: new Date(at('09:50')).toISOString(), html_url: 'u2', display_title: 'deploy' }];
r = await go({ ...base }, at('10:30'));
assert.strictEqual(posts(/site\.yml\/dispatches/).length, 1);
runsSite = [{ id: 3, status: 'completed', conclusion: 'failure', created_at: new Date(at('10:40')).toISOString(), html_url: 'u3', display_title: 'deploy' }];
r = await go(r.st, at('11:30'));
assert.strictEqual(posts(/site\.yml\/dispatches/).length, 0, 'site redeploy once a day');
assert.ok(r.out.escalated.includes('job:site.yml'));
assert.ok(/Error: boom/.test(JSON.parse(posts(/anthropic/)[0].body.text).problems[0].log), 'log tail passed to Claude');
console.log('5 ok: site redeploy once, then escalate with log');

// 6. 中文短影音的工作失敗、一個平台都沒發 → 用最新的稿子重做並發文（不重跑舊的那一次）
reset(); ['threads-video', 'facebook-video', 'instagram-reels', 'telegram-zh-video'].forEach(k => delete social[k]);
shortRuns = [{ id: 77, event: 'push', status: 'completed', conclusion: 'failure', created_at: new Date(at('08:35')).toISOString(), html_url: 'u', display_title: 'short 2026-11-27' }];
r = await go({ ...base }, at('09:10'));
assert.strictEqual(posts(/runs\/77\/rerun-failed-jobs/).length, 0, 'no rerun of the old commit');
const sp = posts(/short\.yml\/dispatches/);
assert.strictEqual(sp.length, 1, JSON.stringify(r.out));
assert.deepStrictEqual(sp[0].body.inputs, { action: 'post', issue: 'issues/2026-11-27' });
console.log('6 ok: short video rebuilt from latest script');

// 7. 寄信 Action 還在跑：不補寄，等下一次
reset(); W.asia = { active: 3, sent: 2, late: 0, unsent: [{ name: 'a', id: '1' }] }; mailRunning = true;
r = await go({ ...base }, at('10:00'));
assert.strictEqual(posts(/mail\.yml\/dispatches/).length, 0);
console.log('7 ok: no resend while mail is running');

// 8. dry：只回報，不動手、不叫 Claude
reset(); W.asia = { active: 3, sent: 1, late: 0, unsent: [{ name: 'a', id: '1' }] }; latestEn = ['asia'];
r = await go({ ...base }, at('20:30'), true);
assert.strictEqual(posts(/dispatches|anthropic|adminLog/).length, 0);
assert.strictEqual(calls.filter(c => c.body && c.body.api === 'adminLog').length, 0);
assert.ok(r.out.fixed.length && r.out.escalated.length, JSON.stringify(r.out));
console.log('8 ok: dry run does nothing');

// 9. 早上 7 點後第一次：昨天的日報（有通知），一天一次
reset();
r = await go({ items: { [yest + ':social']: { at: 1, fix: 1, ok: 1 }, [yest + ':shortEn']: { at: 1, esc: 1, ok: 1 } } }, at('07:20'));
assert.strictEqual(r.out.messages.length, 1);
const rep = r.out.messages[0].text.replace(/<[^>]+>/g, '');
assert.ok(!r.out.messages[0].silent, 'report rings');
for (const re of [/早上五分鐘・日報\n11\/26（四）/, /🟢 全部順利・10 項都成功/, /🟢 中文　🟢 英文亞洲　🟢 英文歐洲　🟢 英文美洲/, /寄給讀者　Email 共 4 封\n/, /🟢 亞洲　Email 3 封\n/, /🟢 美洲　Email 1 封/, /⚪ 歐洲　沒有寄送紀錄/,
  /🟢 圖文 4\/4　🟢 中文短影音 4\/4/, /自己處理 1 件・交給 Claude 1 件/, /訂閱　15 位\n昨天 \+2 \/ −1・近 7 天 \+11 \/ −0/, /👍 3・👎 0・留言 1/, /貼文觀看 1,234・網站造訪 87/]) assert.ok(re.test(rep), re + '\n' + rep);
assert.deepStrictEqual(r.out.messages[0].buttons.inline_keyboard[0].map(b => b.url), ['https://fiveminute.today/admin/', 'https://fiveminute.today/issues/' + yest + '/']);
r = await go(r.st, at('08:20'));
assert.strictEqual(r.out.messages.filter(m => /日報/.test(m.text)).length, 0);
// 有問題的一天：列出哪幾項
reset();
const bad = T.dailyReport({ OV: { today, waves: W, runs: [], social: { days: [] }, days: [], active: 15 }, JOBS: { jobs: {} }, ARCH: { zh: new Set([yest]), en: new Set([yest]), enR: new Map([[yest, ['asia', 'europe']]]) } }, yest, at('07:20'), {}, null);
assert.ok(/🔴 <b>\d+ 項失敗/.test(bad) && /<blockquote>[^]*🔴 英文美洲版：[^]*<\/blockquote>/.test(bad) && !/曝光/.test(bad), bad);
console.log('9 ok: daily report once, lists problems');

// 10. 讀不到資料：連續第 3 次才通知
reset();
const realFetch = globalThis.fetch; globalThis.fetch = async u => { if (String(u).includes('script.google')) return { ok: true, json: async () => ({ ok: false, error: 'boom' }) }; return realFetch(u); };
let s = { ...base };
for (let i = 1; i <= 4; i++) { r = await go(s, at('10:00')); s = r.st; assert.strictEqual(r.out.messages.length, i === 3 ? 1 : 0, 'err round ' + i); }
globalThis.fetch = realFetch;
console.log('10 ok: data outage notifies on 3rd failure');

// 11. state 不會一直長大
reset();
r = await go({ ...base, items: { '2026-11-20:asia': { at: 1 }, 'job:docs.yml:1': { at: 1, day: '2026-11-20' } }, days: { 'site:2026-11-20': 1 } }, at('10:30'));
assert.deepStrictEqual(Object.keys(r.st.items), []); assert.deepStrictEqual(Object.keys(r.st.days), []);
assert.ok(JSON.stringify(r.st).length < 9000);
console.log('11 ok: old state pruned');

// 12. Telegram「助理狀況」：今天的狀態、下一步、最後一次檢查、今天做了什麼、下一份週報
reset();
assert.strictEqual(r.st.last, at('10:30'), 'tick 記下最後一次檢查的時間');
calls = [];
let c12 = await T.load(env, O);
let s12 = T.statusText(c12, at('10:30'), { last: at('10:05'), items: { [today + ':social']: { at: 1, fix: 1 } } }).replace(/<[^>]+>/g, '');
for (const re of [/助理狀況・11\/27（五）10:30/, /🟢 目前都正常，還有 \d+ 項沒做完/, /下一步：/, /最後一次檢查：13:05（台北 10:05）（每小時一次）/, /下一步：\d\d:\d\d（台北 \d\d:\d\d） /, /今天：自己處理 1 件/, /下一份週一週報：11\/30（一）13:00（台北 10:00）/])
  assert.ok(re.test(s12), re + '\n' + s12);
s12 = T.statusText(c12, at('14:00'), { last: at('10:05') }).replace(/<[^>]+>/g, '');
assert.ok(/⚠️ 最後一次檢查是 13:05（台北 10:05），超過 2 小時沒檢查/.test(s12), s12);
latestEn = ['asia'];
c12 = await T.load(env, O);
s12 = T.statusText(c12, at('20:30'), {});
assert.ok(/🔴 <b>2 項失敗/.test(s12) && /🔴 英文歐洲版：/.test(s12) && /<blockquote>🔴 英文歐洲版：[^<]*🔴 英文美洲版：/.test(s12) && /還沒有檢查紀錄/.test(s12), s12);
// 需要你做的事：放最上面；沒有就不顯示
assert.ok(!/需要你做的事/.test(s12));
s12 = T.statusText(c12, at('20:30'), {}, { proposals: 2, reachIssues: ['Threads 的曝光數字抓不到（權杖可能過期，要重新授權）'] });
assert.ok(/📊 <b>助理狀況<\/b>[^\n]*\n\n🙋 <b>需要你做的事<\/b>\n• 有 2 條建議等你決定（按「🧪 學習」）\n• Threads 的曝光數字抓不到（權杖可能過期，要重新授權）\n\n🔴/.test(s12), s12);
assert.deepStrictEqual(T.statusButtons(today).inline_keyboard[0].map(b => b.callback_data), ['status', 'report']);
// Telegram 對話（使用者 2026-12-01）交給 Claude 的快照：今天哪幾項不對、助理做過什麼
const sn = T.snapshot(c12, at('20:30'), { last: at('10:05'), items: { [today + ':social']: { at: 1, fix: 1, fixLabel: 'Threads 重發一次' } } });
assert.strictEqual(sn.today, today);
assert.ok(sn.problems.length && sn.problems.every(x => x.label && typeof x.what === 'string' && !/<[^>]+>/.test(x.what)), JSON.stringify(sn.problems));
assert.deepStrictEqual(sn.assistantToday[0], { item: today + ':social', fixed: 'Threads 重發一次', handedToClaude: false, recovered: false });
assert.ok(JSON.stringify(sn).length < 30000, '快照要小，一起放進叫醒 Claude 的訊息');
console.log('12 ok: telegram status text');
// 13. 短影音只差 YouTube（2026-12-02 起）：同一期再 post 一次；其他平台也有問題就不自己修；英文版帶 /en
{
  const now = Date.parse('2026-12-03T12:00:00+08:00'), C = { JOBS: { jobs: { 'short.yml': [] } } };
  const item = (key, yt, others) => ({ key, kind: 'plat', date: '2026-12-03', deadline: Date.parse('2026-12-03T11:30:00+08:00'),
    targets: [{ label: 'Threads', s: others }, { label: 'Facebook', s: 'ok' }, { label: 'YouTube', s: yt }] });
  assert.deepStrictEqual(T.planFix(item('short', 'fail', 'ok'), C, now, '2026-12-03').acts, [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/2026-12-03' } }]);
  assert.deepStrictEqual(T.planFix(item('shortEn', 'miss', 'ok'), C, now, '2026-12-03').acts, [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/2026-12-03/en' } }]);
  assert.deepStrictEqual(T.planFix(item('shortB', 'fail', 'ok'), C, now, '2026-12-03').acts, [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/2026-12-03/b' } }], 'evening video (2026-12-03) reposts its own folder');
  assert.strictEqual(T.planFix(item('short', 'fail', 'fail'), C, now, '2026-12-03'), null, 'other platforms broken too → not a YouTube-only fix');
  assert.strictEqual(T.planFix(item('short', 'miss', 'ok'), C, Date.parse('2026-12-03T10:00:00+08:00'), '2026-12-03'), null, 'before the deadline a missing YouTube is just waiting');
  assert.strictEqual(T.planFix(item('short', 'fail', 'ok'), { JOBS: { jobs: { 'short.yml': [{ status: 'in_progress' }] } } }, now, '2026-12-03'), null, 'not while short.yml is running');
  console.log('13 ok: YouTube-only short repost');
}
{
  // 14. 日曆專案（2026-12-28）：墨爾本早上 9 點後看一次，一天一次；dry 不動手
  reset(); const tick = () => posts(/project\.yml\/dispatches/), st = { sum: yest, proj: yest };
  await go({ ...st }, at('05:50')); assert.strictEqual(tick().length, 0, 'before 09:00 Melbourne');
  let x = await go({ ...st }, at('10:30')); assert.deepStrictEqual(tick().map(c => c.body), [{ ref: 'main', inputs: { action: 'tick' } }]); assert.strictEqual(x.st.proj, today);
  await go(x.st, at('11:30')); assert.strictEqual(tick().length, 0, 'once a day');
  await go({ ...st }, at('10:30'), true); assert.strictEqual(tick().length, 0, 'dry');
  console.log('14 ok: daily project check');
}
fs.unlinkSync(tmp);
console.log('all tick tests passed');
