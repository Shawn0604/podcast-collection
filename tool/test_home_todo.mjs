// 首頁〈待辦事項〉的重跑、收起來、已自動修好（site/admin/rules.js 的 fixFor／todoBusy／todoFixed、functions/admin/api/home.js）：node tool/test_home_todo.mjs，不連網路
import assert from 'node:assert';
import fs from 'node:fs';
import rules from '../site/admin/rules.js';
import { fix, onRequest } from '../functions/admin/api/home.js';
const { fixFor, planFix, todoBusy, todoFixed } = rules;
const today = '2026-12-25', at = t => Date.parse(today + 'T' + t + ':00+08:00'), now = at('13:00'), min = 60e3;

// 哪些能重跑
const T = (label, s) => ({ label, s }), short = (targets, o) => ({ key: 'short', kind: 'plat', date: today, deadline: at('12:00'), targets, ...o });
const c0 = { OV: { waves: {} }, JOBS: { jobs: { 'short.yml': [{ status: 'completed' }] } } };
let x = short([T('Facebook', 'fail'), T('YouTube', 'ok')]);
assert.equal(planFix(x, c0, now, today), null, '值班助理的規則不變：只差 FB 不自己修');
assert.match(fixFor(x, c0, now, today).label, /再發一次到 Facebook（已貼過的平台會跳過）/);
assert.deepEqual(fixFor(x, c0, now, today).acts, [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + today } }]);
assert.equal(fixFor(x, { ...c0, JOBS: { jobs: { 'short.yml': [{ status: 'in_progress' }] } } }, now, today), null, '正在跑就不給按');
assert.equal(fixFor({ ...x, waiting: true }, c0, now, today), null, '中文版還沒推上，重跑沒用');
assert.equal(fixFor({ ...x, date: '2026-12-24' }, c0, now, today), null, '只跑今天的');
assert.equal(fixFor(short([T('Facebook', 'miss')], { deadline: at('14:00') }), c0, now, today), null, '還沒過時間不算');
assert.equal(fixFor({ key: 'clips', kind: 'plat', date: today, deadline: at('12:00'), targets: [T('YouTube', 'fail')] }, c0, now, today), null, '獨立短片有自己的重試，這裡不能按');
const mail = { key: 'europe', kind: 'mail', date: today, deadline: at('12:00'), targets: [] };
assert.deepEqual(fixFor(mail, { OV: { waves: { europe: { active: 3, sent: 1 } } }, JOBS: { jobs: {} } }, now, today).acts, [{ wf: 'mail.yml', inputs: { mode: 'live', wave: 'europe' } }]);
assert.equal(fixFor(mail, { OV: { waves: { europe: { active: 3, sent: 3 } } }, JOBS: { jobs: {} } }, now, today), null);

// 正在處理：90 分鐘內；自己按的 20 分鐘；恢復了就不算
const k = today + ':social';
assert.equal(todoBusy(k, { [k]: { fix: now - 10 * min, fixLabel: 'a' } }, {}, now).how, 'fix');
assert.equal(todoBusy(k, { [k]: { fix: now - 60 * min, esc: now - 10 * min } }, {}, now).how, 'claude');
assert.equal(todoBusy(k, { [k]: { fix: now - 100 * min } }, {}, now), null, '太久沒好就回到要你處理');
assert.equal(todoBusy(k, { [k]: { fix: now - 10 * min, ok: now } }, {}, now), null);
assert.equal(todoBusy(k, {}, { [k]: now - 5 * min }, now).how, 'sent');
assert.equal(todoBusy(k, {}, { [k]: now - 25 * min }, now), null);
assert.equal(todoBusy(undefined, {}, {}, now), null);

// 已自動修好
const recs = { [k]: { fix: at('10:20'), fixLabel: 'Facebook 重發一次', ok: at('11:20') }, '2026-12-24:shortEn': { esc: at('01:00'), ok: at('02:00') }, [today + ':asia']: { fix: at('10:00') }, [today + ':zh']: { at: 1, ok: at('09:20') },
  'job:site.yml:1': { day: today, fix: at('09:00') }, 'job:data.yml:2': { day: today, esc: at('09:00') }, 'job:reach.yml:3': { day: '2026-12-24', fix: 1 } };
const jobs = { jobs: { 'site.yml': [{ status: 'in_progress' }, { status: 'completed', conclusion: 'success' }], 'data.yml': [{ status: 'completed', conclusion: 'failure' }], 'reach.yml': [{ status: 'completed', conclusion: 'success' }] } };
assert.deepEqual(todoFixed(recs, jobs, today, []).map(f => [f.k, f.by]), [[k, 'fix'], ['job:site.yml:1', 'fix'], ['2026-12-24:shortEn', 'claude']]);
assert.ok(!todoFixed(recs, jobs, today, [k]).some(f => f.k === k), '又壞了就不算修好');
assert.deepEqual(todoFixed({}, null, today, []), []);

// 後台 API：先寫紀錄才做；已經好了、正在跑、紀錄寫不進去都不做
let calls, W, busy, logOk;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const body = init.body ? JSON.parse(init.body) : null; calls.push({ url, body });
  const res = (o, status = 200) => ({ ok: status < 300, status, json: async () => o, text: async () => '' });
  if (url.includes('script.google.com')) return res(body.api === 'adminLog' ? { ok: logOk } : body.api === 'homeHide' ? { ok: true, hide: { [body.k]: today } } : { ok: true, today, waves: W, runs: [], days: [], social: { days: [] } });
  if (/\/latest\.json$/.test(url)) return res({ date: today, subject: 's', items: 4, regions: ['asia'] });
  if (/archive\.json$/.test(url)) return res({ items: [] });
  if (/\/dispatches$/.test(url)) return res('', 204);
  if (/\/runs\?/.test(url)) return res({ workflow_runs: busy && url.includes('mail.yml') ? [{ id: 1, status: 'in_progress', created_at: new Date(now).toISOString() }] : [] });
  throw new Error('unexpected ' + url);
};
const env = { SEND_API_KEY: 'k', MAIL_DISPATCH_TOKEN: 'g' }, me = { ok: true, who: 'a@example.com', role: 'owner', perms: ['full', 'mail:live'] };
const go = async (key, m) => { calls = []; const r = await fix(env, 'https://x.test', m || me, key, now); return { s: r.status, ...(await r.json()), sent: calls.filter(c => /dispatches$/.test(c.url)), log: calls.findIndex(c => c.body && c.body.api === 'adminLog') }; };
const reset = () => { W = { asia: { active: 3, sent: 1, unsent: [] }, europe: { active: 0, sent: 0 }, americas: { active: 0, sent: 0 } }; busy = false; logOk = true; };
reset(); let r = await go('asia');
assert.ok(r.ok && r.sent.length === 1 && r.log >= 0 && r.log < calls.findIndex(c => /dispatches$/.test(c.url)));
assert.deepEqual(r.sent[0].body.inputs, { mode: 'live' });
assert.equal((await go('asia', { ...me, perms: ['full'] })).s, 403, '沒有補寄權限');
W.asia.sent = 3; r = await go('asia'); assert.ok(!r.ok && !r.sent.length && /已經好了/.test(r.msg));
reset(); busy = true; r = await go('asia'); assert.ok(!r.ok && !r.sent.length && /正在跑/.test(r.msg));
reset(); logOk = false; r = await go('asia'); assert.ok(!r.ok && !r.sent.length && /紀錄寫不進去/.test(r.msg));
reset(); r = await go('site.yml'); assert.equal(r.s, 400); assert.ok(!r.sent.length);
// 沒登入、跨站的請求
const req = h => onRequest({ request: new Request('https://x.test/admin/api/home', { method: 'POST', headers: h, body: '{"op":"fix","key":"asia"}' }), env, params: {} });
calls = []; assert.equal((await req({})).status, 400); assert.equal((await req({ 'X-Admin': '1' })).status, 403); assert.ok(!calls.some(c => /dispatches/.test(c.url)));
// 目標進度（2026-12-25）：數字是 12/24 的真實走勢，中間缺 12/20–12/23
const fb = [['11-26', 35], ['11-29', 36], ['12-03', 119], ['12-16', 201], ['12-17', 202], ['12-19', 206], ['12-24', 454]].map(([d, value]) => ({ date: '2026-' + d, value }));
// 同一個數字每一格都要一樣（2026-12-25）：照資料的 today（台北日期）切，不看現在是墨爾本哪一天
{ const w = rules.weekViews({ today: '2026-12-24', posts: [['2026-12-10', 1], ['2026-12-11', 10], ['2026-12-17', 20], ['2026-12-18', 100], ['2026-12-24', 200], ['2026-12-25', 999]].map(([date, views]) => ({ date, views })) });
  assert.deepEqual([w.now, w.prev, w.days.length, w.days[13].d, w.days[7].d], [300, 30, 14, '2026-12-24', '2026-12-18']);
  assert.deepEqual([[300, 30], [120, 100], [80, 100], [100, 100], [5, 0]].map(a => rules.vsPrev(...a)), ['是前 7 天的 10 倍', '比前 7 天多 20%', '比前 7 天少 20%', '和前 7 天一樣', '']);
  // 供應鏈：墨爾本日期，00:30（墨爾本）時含今天往回 7 天
  assert.equal(rules.weekPosts([{ at: '2026-12-18T12:30:00Z' }, { at: '2026-12-18T13:30:00Z' }, { at: '2026-12-23T23:00:00Z' }, { at: '2026-12-25T23:00:00Z' }], Date.parse('2026-12-24T13:30:00Z')), 2);
  const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  ['site/admin/index.html', 'site/admin/boss/index.html', 'lib/admin_assistant.mjs'].forEach(f => { const s = read(f); assert.ok(/weekViews\(/.test(s) && /weekPosts\(/.test(s), f + ' 的最近 7 天要用 rules.js 的算法'); }); }
let g = rules.goalPace(fb, 5000);
assert.deepEqual([g.now, g.done, g.week.rate, g.week.left, g.week.eta], [454, false, 36, 127, '2027-04-30']);
assert.deepEqual([g.month.rate, g.month.eta], [(454 - 35) / 28, '2027-10-24']);
assert.equal(rules.goalPace([], 5000), null);
g = rules.goalPace([fb[6]], 5000); assert.deepEqual([g.week, g.month], [null, null], '只有一天，不估');
g = rules.goalPace([{ date: '2026-12-10', value: 460 }, fb[6]], 5000); assert.ok(g.week.rate < 0 && g.week.eta === '', '變少就沒有日期');
g = rules.goalPace([{ date: '2026-12-17', value: 453 }, fb[6]], 5000); assert.ok(g.week.rate > 0 && g.week.eta === '', '兩年以上不寫日期');
g = rules.goalPace([...fb, { date: '2026-12-25', value: 5001 }], 5000); assert.ok(g.done && g.pct === 100);
console.log('home todo tests passed');
