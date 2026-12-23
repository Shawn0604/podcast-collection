// 後台右上角的助手（lib/admin_assistant.mjs）：node tool/test_admin_assistant.mjs，假的 Gemini，不連網路
import assert from 'node:assert';
import * as AA from '../lib/admin_assistant.mjs';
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
assert.ok(/標題甲/.test(all) && /2026-12-23 07:00（台北）/.test(all) && /沒有字幕/.test(all) && !/短的/.test(all));
const sys = f.calls[0].systemInstruction.parts[0].text;
assert.ok(/網站後台裡/.test(sys) && /使用者現在看的是「供應鏈分析/.test(sys) && /投遞 20 封/.test(sys));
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
assert.match((await AA.ask({ text: 'a', key: 'k', read, fetch: fake([bad(503, 'busy')]), models: ['m'] })).msg, /忙不過來/);
assert.equal((await AA.ask({ text: '  ', key: 'k' })).ok, false);
assert.equal((await AA.ask({ text: 'a' })).ok, false);
assert.deepEqual(AA.englishView({ picks: [{ id: 'a', zh: '甲' }, { id: 'b', zh: '乙', channel: 'c' }], feedback: { a: -1 } }).title, '乙');
console.log('admin assistant tests passed');
