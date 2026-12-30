// Telegram AI 助理（lib/assistant_chat.mjs）的測試：假的 Gemini，不連網路。node tool/test_assistant_chat.mjs
import assert from 'assert';
import * as AI from '../lib/assistant_chat.mjs';

// ===== 遮個資 =====
const s = AI.scrub({ email: 'jlhslr62@gmail.com', label: '寄給 tuya.ielts@yahoo.com.tw 失敗', line_name: '王小明', linePic: 'https://x', token: 'abc', n: 3, list: ['line:U0123456789abcdef0123456789abcdef', 'ok'] });
assert.deepStrictEqual(s, { label: '寄給 t***@yahoo.com.tw 失敗', n: 3, list: ['LINE 讀者', 'ok'] });
// Markdown 轉純文字、句尾不加句號
assert.strictEqual(AI.tidy('**結論**：都正常。\n* 亞洲 15 位\n- 歐洲 1 位。\n\n\n# 下一步'), '結論：都正常\n・亞洲 15 位\n・歐洲 1 位\n\n下一步');
// 時差由程式算：夏令時間快 3 小時、冬天快 2 小時，寫錯的改掉、寫對的不動
const SUM = Date.parse('2026-12-23T13:32:00Z'), WIN = Date.parse('2026-07-01T02:00:00Z');
assert.strictEqual(AI.fixTimes('今天 04:00（台北 07:00）上線', SUM), '今天 10:00（台北 07:00）上線');
assert.strictEqual(AI.fixTimes('11:25（台北 08:25）、00:30（台北 前一天 21:30）', SUM), '11:25（台北 08:25）、00:30（台北 前一天 21:30）');
{ const N = Date.parse('2026-12-24T14:25:00Z'), D = s => AI.fixDays(s, N);  // 星期幾重算；沒寫星期的不動，跨年取近的
  const same = ['12/24（四）', '12/25 一封', '3/4（一半）', '12/25 週一到週五', '1/2 的影片'];
  assert.deepStrictEqual(same.map(D), same);
  assert.deepStrictEqual(['12/25（四）的還沒開始', '12 月 25 日 星期四', '1/2 (日)', '12/25 週四'].map(D), ['12/25（五）的還沒開始', '12 月 25 日 星期五', '1/2 (六)', '12/25 週五']); }
assert.strictEqual(AI.fixTimes('10:00 (台北 07:00)，共 3 篇', WIN), '09:00 (台北 07:00)，共 3 篇');
assert.ok(/快 3 小時（台北 07:00＝墨爾本 10:00）/.test(AI.systemPrompt(SUM)) && /快 2 小時/.test(AI.systemPrompt(WIN)));
// 確認按鈕
assert.deepStrictEqual(AI.actionButton('propose_resend', { wave: 'europe' }), { text: '✅ 確認補寄歐洲時段', callback_data: 'ai:m:europe' });
assert.strictEqual(AI.actionButton('propose_resend', { wave: 'mars' }), null);
assert.deepStrictEqual(AI.parseAction('ai:m:asia').inputs, { mode: 'live' });
assert.deepStrictEqual(AI.parseAction('ai:m:americas').inputs, { mode: 'live', wave: 'americas' });
assert.deepStrictEqual([AI.parseAction('ai:p:facebook').wf, AI.parseAction('ai:p:instagram'), AI.parseAction('ai:p:threads')], ['facebook.yml', null, null], '停發的平台不能重發');
assert.strictEqual(AI.parseAction('ai:s').wf, 'site.yml');
for (const bad of ['ai:m:mars', 'ai:p:tiktok', 'ai:s:x', 'ai:x', 'fx:m:a', '']) assert.strictEqual(AI.parseAction(bad), null, bad);
// 圖文全部停發（2026-12-28 起）後，不再提供重發圖文
const hasRepost = t => AI.actionTools(Date.parse(t)).some(x => x.name === 'propose_repost');
assert.deepStrictEqual([hasRepost('2026-12-27T04:00:00Z'), hasRepost('2026-12-28T04:00:00Z')], [true, false]);
// 所有按鈕資料都在 Telegram 的 64 位元組內
for (const w of Object.keys(AI.WAVES)) assert.ok(Buffer.byteLength(AI.actionButton('propose_resend', { wave: w }).callback_data) <= 64);
// 說話方式寫進系統提示
assert.ok(/句尾不加句號/.test(AI.systemPrompt(Date.parse('2026-12-01T10:00:00Z'))) && /台北時間 2026-12-01 18:00/.test(AI.systemPrompt(Date.parse('2026-12-01T10:00:00Z'))));

// ===== 假的 Gemini =====
const reply = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }) });
const fail = (status, message) => ({ ok: false, status, json: async () => ({ error: { message } }) });
function fakeGemini(script) {
  const calls = [];
  const f = async (url, init) => { const body = JSON.parse(init.body); calls.push({ model: url.match(/models\/([^:]+)/)[1], body }); const next = script.shift(); return typeof next === 'function' ? next(body, init) : next; };
  f.calls = calls;
  return f;
}
const readLog = [];
const read = {
  today_status: async () => { readLog.push('today_status'); return { summary: '<b>🟡 留意</b> 英文亞洲版沒推上', detail: { problems: [{ label: '英文亞洲版', targets: ['casey.wong.my@gmail.com'] }] } }; },
  subscribers: async () => { readLog.push('subscribers'); return { active: 15, waves: { asia: { active: 13, sent: 12 } } }; },
  growth_stats: async () => { throw new Error('Apps Script 沒回應'); },
};

// 1. 自己決定查兩份資料（同一輪），再回答；資料送出前已遮 Email；歷史對話一起帶
let g = fakeGemini([
  reply([{ functionCall: { name: 'today_status', args: {} }, thoughtSignature: 'sig1' }, { functionCall: { name: 'subscribers', args: {} } }]),
  reply([{ text: '**結論**：英文亞洲版今天沒推上。\n* 亞洲還有 1 位沒收到。' }]),
]);
let r = await AI.answer({ text: '今天正常嗎', history: [{ role: 'user', text: '早' }, { role: 'model', text: '早安' }], key: 'k', fetch: g, read, now: Date.parse('2026-12-01T02:00:00Z') });
assert.strictEqual(r.text, '結論：英文亞洲版今天沒推上\n・亞洲還有 1 位沒收到');
assert.deepStrictEqual(r.used, ['today_status', 'subscribers']);
assert.strictEqual(r.model, AI.MODELS[0]);
assert.deepStrictEqual(r.buttons, []);
const second = g.calls[1].body;
assert.strictEqual(second.contents[0].parts[0].text, '早');            // 歷史在前
assert.strictEqual(second.contents[3].parts[0].thoughtSignature, 'sig1');  // 模型那輪原樣放回
const sent = JSON.stringify(second.contents[4]);
assert.ok(/c\*\*\*@gmail\.com/.test(sent) && !/casey\.wong/.test(sent), sent);  // 遮過
assert.ok(!/<b>/.test(sent));                                              // HTML 拿掉
assert.ok(g.calls[0].body.tools[0].functionDeclarations.some(t => t.name === 'propose_resend'));

// 2. 提議補寄：回覆下面放確認按鈕，不會自己做
g = fakeGemini([
  reply([{ functionCall: { name: 'propose_resend', args: { wave: 'europe' } } }]),
  reply([{ text: '歐洲時段還有 1 位沒收到，按下面的按鈕就會補寄' }]),
]);
r = await AI.answer({ text: '幫我補寄歐洲', key: 'k', fetch: g, read });
assert.deepStrictEqual(r.buttons, [{ text: '✅ 確認補寄歐洲時段', callback_data: 'ai:m:europe' }]);
assert.ok(/使用者按了才會做/.test(JSON.stringify(g.calls[1].body.contents.at(-1))));

// 3. 交給 Claude
g = fakeGemini([reply([{ functionCall: { name: 'hand_to_claude', args: { task: '把短影音字幕放大到 72px（使用者原話：字幕再大一點）' } } }]), reply([{ text: '這要改程式，我交給 Claude' }])]);
r = await AI.answer({ text: '字幕再大一點', key: 'k', fetch: g, read });
assert.ok(/72px/.test(r.claudeTask) && /交給 Claude/.test(r.text));

// 4. 第一個模型額度用完 → 換下一個；讀資料失敗時告訴模型讀不到，不會整個失敗
g = fakeGemini([fail(429, 'quota'), reply([{ functionCall: { name: 'growth_stats', args: {} } }]), reply([{ text: '訂閱數字現在讀不到，晚點再問我' }])]);
r = await AI.answer({ text: '這週訂閱怎樣', key: 'k', fetch: g, read });
assert.strictEqual(r.model, AI.MODELS[1]);
assert.ok(/讀不到：Apps Script 沒回應/.test(JSON.stringify(g.calls[2].body.contents.at(-1))));

// 4b. 第一個模型忙線、一直不回（免費額度常見）→ 第一次呼叫等 firstCallMs 就換下一個
const hang = (body, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
g = fakeGemini([hang, reply([{ text: '都正常' }])]);
const t0 = Date.now();
r = await AI.answer({ text: '正常嗎', key: 'k', fetch: g, read, firstCallMs: 50 });
assert.ok(r.text === '都正常' && r.model === AI.MODELS[1] && Date.now() - t0 < 2000, JSON.stringify(r));

// 5. 全部模型都不能用 → 回錯誤（webhook 改交給 Claude）
g = fakeGemini([fail(429, 'q'), fail(503, 'busy'), fail(404, 'gone')]);
r = await AI.answer({ text: '在嗎', key: 'k', fetch: g, read });
assert.ok(r.error && /404/.test(r.error) && !r.text);
// 金鑰錯（400）不換模型，直接回錯
g = fakeGemini([fail(400, 'API key not valid')]);
r = await AI.answer({ text: '在嗎', key: 'bad', fetch: g, read });
assert.ok(/400/.test(r.error) && g.calls.length === 1);

// 6. 不支援的動作、空白回答
g = fakeGemini([reply([{ functionCall: { name: 'propose_resend', args: { wave: 'moon' } } }]), reply([{ text: '沒有這個時段' }])]);
r = await AI.answer({ text: '補寄月球', key: 'k', fetch: g, read });
assert.deepStrictEqual(r.buttons, []);
g = fakeGemini([reply([{ text: '' }]), reply([{ text: '好的' }])]);
r = await AI.answer({ text: '嗨', key: 'k', fetch: g, read });
assert.strictEqual(r.text, '好的');

console.log('通過（遮個資、純文字、確認按鈕、查資料、提議動作、交給 Claude、換模型、失敗處理）');
