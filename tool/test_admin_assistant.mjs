// 後台右上角的助手（lib/admin_assistant.mjs）：node tool/test_admin_assistant.mjs，假的 Gemini，不連網路
import assert from 'node:assert';
import * as AA from '../lib/admin_assistant.mjs';
import { askItem } from '../lib/quota_live.mjs';
const ok = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }) });
const fake = script => { const calls = []; const f = async (u, i) => { calls.push(JSON.parse(i.body)); return script.shift(); }; f.calls = calls; return f; };
const career = { ok: true, week: 10, total: 32, daily: { '2026-12-23': 2 }, rows: [{ company: '某某公司', title: 'IT Support', status: '已投遞' }, { company: '乙公司', title: 'Help Desk', status: '未錄取' }, { company: '丙', title: 'x', status: '已投遞' }] };
const read = { job_stats: async () => AA.jobView(career), supply_status: async () => AA.supplyView({ total: 1, posts: [{ head: '標題甲', lead: '開頭', channel: '頻道', at: '2026-12-22T23:00:00.000Z' }], scheduled: [], channels: [{ name: '頻道', videos: [{ title: '影片乙', published: '2026-12-20T00:00:00Z', state: 'failed', why: '沒有字幕' }, { title: '短的', state: 'short' }] }] }) };

// 查求職、供應鏈，公司和職位不會送出去；問題裡的 Email 也遮掉
let f = fake([ok([{ functionCall: { name: 'job_stats', args: {} } }, { functionCall: { name: 'supply_status', args: {} } }]), ok([{ text: '**求職還差 10 封**。' }])]);
let r = await AA.ask({ text: 'reader@example.com 是誰', history: [{ role: 'user', text: '早' }, { role: 'model', text: '早安' }, { role: 'x' }], view: 'morning', key: 'k', read, fetch: f, models: ['m'] });
assert.deepEqual([r.ok, r.text, r.used], [true, '求職還差 10 封', ['求職', '供應鏈分析']]);
const all = JSON.stringify(f.calls);
assert.ok(!/某某公司|IT Support|reader@/.test(all), '個資不送出去');
assert.ok(/標題甲/.test(all) && /墨爾本 2026-12-23 10:00（台北 2026-12-23 07:00）/.test(all) && /沒有字幕/.test(all) && !/短的/.test(all));
const sys = f.calls[0].systemInstruction.parts[0].text;
assert.ok(/網站後台裡/.test(sys) && /使用者現在看的是「供應鏈分析/.test(sys) && /看有沒有回覆/.test(sys));
assert.ok(f.calls[0].tools[0].functionDeclarations.some(t => t.name === 'supply_status'));
assert.deepEqual(AA.jobView(career).byStatus, { 已投遞: 2, 未錄取: 1 });

// 會改變東西的：只回按鈕，不會自己做；交給 Claude 也要按
f = fake([ok([{ functionCall: { name: 'propose_redeploy', args: {} } }, { functionCall: { name: 'hand_to_claude', args: { task: '改標題' } } }]), ok([{ text: '按下面的按鈕' }])]);
r = await AA.ask({ text: '重新部署', key: 'k', read, fetch: f, models: ['m'] });
assert.deepEqual([r.buttons, r.claude], [[{ text: '確認重新部署網站', act: 'ai:s' }], '改標題']);
assert.ok(/按了才會開始/.test(JSON.stringify(f.calls[1])));

// 失敗的說法、空白、沒金鑰
const bad = (status, message) => ({ ok: false, status, json: async () => ({ error: { message } }) });
assert.match((await AA.ask({ text: 'a', key: 'k', read, fetch: fake([bad(429, 'quota')]), models: ['m'] })).msg, /額度用完/);
assert.match((await AA.ask({ text: 'a', key: 'k', read, fetch: fake([bad(503, 'busy'), bad(503, 'busy')]), models: ['m'], wait: 0 })).msg, /忙不過來/);
// 忙線自己再試一次
assert.equal((await AA.ask({ text: 'a', key: 'k', read, fetch: fake([bad(503, 'busy'), ok([{ text: '好了' }])]), models: ['m'], wait: 0 })).text, '好了');
assert.equal((await AA.ask({ text: '  ', key: 'k' })).ok, false);
assert.equal((await AA.ask({ text: 'a' })).ok, false);
assert.deepEqual(AA.englishView({ picks: [{ id: 'a', zh: '甲' }, { id: 'b', zh: '乙', channel: 'c' }], feedback: { a: -1 } }).title, '乙');
// 答完的下一步：跟著查了什麼變、問過的不再放、有失敗的才提補發、每一份資料都有
{ const n = AA.nextSteps(['today_status'], '12/24 都發出去了', ['下一支影片幾點發']); assert.deepEqual([n.next, n.go], [['昨天的成績怎麼樣', '這週哪條線落後，先做哪個', '這週數據和上週比怎麼樣'], [{ t: '今天的流程', u: '/admin/#today' }]]);
  assert.equal(AA.nextSteps(['today_status'], 'Facebook 沒發出去', []).next[0], '失敗的可以補發嗎'); assert.ok(!AA.nextSteps(['today_status'], '沒有失敗的工作', []).next.includes('失敗的可以補發嗎'));
  assert.equal(AA.nextSteps(['shorts_performance'], 'x', ['哪個平台的觀看最多', '目前在測什麼，有結果了嗎', '這週數據和上週比怎麼樣']).next.length, 3);
  assert.equal(AA.plain('目前各項工作執行順利，今天沒有需要你處理的事情'), '今天沒有需要你處理的事情'); assert.equal(AA.plain('各項工作都有紀錄，2 項失敗'), '各項工作都有紀錄，2 項失敗');
  { const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), v = AA.jobView({ rows: [{ date: day(20), company: '甲', title: 'x', status: '已投遞' }, { date: day(3), company: '乙', title: 'y', status: '已投遞' }] }); assert.ok(v.longestWaitDays >= 19 && v.longestWaitDays <= 21); }
  assert.equal(AA.nextSteps([], '早安', []).next.length, 3); assert.deepEqual(Object.keys(AA.TOOL_NAME).filter(k => !AA.NEXT[k]), []);
  const { PAGES } = await import('../site/admin/find.js').then(m => m.default || m), ok = new Set(PAGES.map(p => (p[0] === 'five' || p[0] === 'morning' ? '/admin/#' : '/admin/boss/#') + p[1]).concat('/admin/boss/'));
  assert.deepEqual(Object.values(AA.NEXT).map(x => x[1]).filter(u => u && !ok.has(u)), [], '連到的頁面要真的有');
  assert.equal(AA.plain('昨天修了 1 件，目前一切正常\n・01:25（台北 22:25） ，沒有要你處理的'), '昨天修了 1 件\n・01:25（台北 22:25），沒有要你處理的'); }
// 每週目標：墨爾本剛過午夜時照墨爾本的日子算（台北還是前一天）
const g = AA.goalsView({ today: '2026-12-24', posts: [{ date: '2026-12-17', views: 5000 }, { date: '2026-12-18', views: 100 }, { date: '2026-12-23', views: 200 }] }, { posts: [{ at: '2026-12-22T23:00:00.000Z' }, { at: '2026-12-16T23:00:00.000Z' }] }, { week: 10 }, Date.parse('2026-12-23T13:26:00Z'));
assert.deepEqual(g.lines.map(l => [l.name, l.done, l.left]), [['早上五分鐘觀看', 300, 19700], ['供應鏈分析', 1, 6]]);
assert.equal(g.job, undefined);  // 沒有明細就不猜
const jv = AA.jobView({ rows: Array.from({ length: 12 }, (_, i) => ({ date: '2026-12-20', company: '秘密公司' + i, title: i ? 'Business Analyst' : 'IT Technician', status: i === 11 ? '面試' : '已投遞' })), app: { drop: [] } });
assert.deepEqual([jv.total, jv.replied, jv.waiting], [12, 1, 11]); assert.ok(!/秘密公司|Analyst/.test(JSON.stringify(jv)), '公司和職位不送出去');
{ const c = { rows: Array.from({ length: 12 }, (_, i) => ({ date: '2026-12-20', company: '秘密公司' + i, title: i ? 'Business Analyst' : 'IT Technician', status: '已投遞' })) }, v = AA.jobView(c), w = AA.goalsView(null, null, c);  // 沒有回覆時的建議也不能帶
  assert.ok(v.adviceThisWeek.why.length && !/秘密公司|Analyst|Technician/.test(JSON.stringify([v, w])), '公司和職位不送出去'); }
assert.equal(g.lines[0].previous7days, 5000);
// 墨爾本過了午夜、台北還沒過：講清楚那份是昨天的
const tv = AA.todayView({ summary: 'x' }, Date.parse('2026-12-23T13:58:00Z'));
assert.equal(tv.date, '12/23'); assert.match(tv.note, /12\/24 還沒開始/); assert.equal(tv.summary, 'x');
assert.equal(AA.todayView({}, Date.parse('2026-12-23T23:00:00Z')).note, '這是今天 12/24 的進度');
// 額度頁：今天問了幾題
assert.deepEqual(askItem({ ask: [3, 80], claude: [1, 30] }), { used: 3, limit: 80, unit: '題', rows: [{ name: '交給 Claude', used: 1, limit: 30, unit: '次' }] });
console.log('admin assistant tests passed');
