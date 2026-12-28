// 日曆專案從提案走到報結果（使用者 2026-12-28：不用打開 Claude）：假的日期一天一天走，看傳了什麼、叫了誰、什麼時候才會送。node tool/test_project.mjs（docs.yml 會跑），不連網路
import fs from 'fs';
import os from 'os';
import path from 'path';
import assert from 'assert';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import * as C from '../lib/project_cards.mjs';
import * as V from '../lib/bot_views.mjs';
import * as HOOK from '../functions/telegram/webhook.js';
import { tgSecret } from '../lib/tg_secret.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), need = createRequire(import.meta.url);
const { act, advance, ACTIONS, ANSWER } = need('./project_action'), { source } = need('./photos');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-')); ['research', 'content'].forEach(d => fs.mkdirSync(path.join(T, d)));
const pf = path.join(T, 'research/projects.json'), gf = path.join(T, 'content/greetings.json');
const get = () => JSON.parse(fs.readFileSync(pf, 'utf8')).projects, P = id => get().find(x => x.id === id), set = f => { const J = { projects: get() }; f(J.projects); fs.writeFileSync(pf, JSON.stringify(J, null, 1)); };
const live = k => JSON.parse(fs.readFileSync(gf, 'utf8'))[k].live, at = (d, h) => Date.parse(d + 'T' + (h || '09:30') + ':00+11:00');
const day = (d, early) => advance(at(d), T, early).todo, says = l => l.map(x => x.do + (x.id ? ':' + x.id : '') + (x.again ? '!' : '') + (x.tasks ? ':' + x.tasks.map(t => t.id + '/' + t.step) : ''));
const press = (d, id, a, o) => { const r = act(id, a, at(d), T, o); return Object.assign(r, { next: says(day(d, r.changed && ANSWER.includes(a) ? id : '')) }); };

const fresh = () => {
  fs.writeFileSync(gf, '{\n "2027-01-01": {\n  "live": true\n },\n "2027-02-06": {\n  "live": false\n }\n}\n');
  fs.writeFileSync(pf, JSON.stringify({ projects: [
    { id: 'ny', status: 'on', name: '元旦祝福', from: '2026-12-31', to: '2027-01-01', why: 'w', greeting: '2027-01-01', until: '2026-12-31T20:00:00+11:00', end: '2027-01-01T19:00:00+11:00', events: [], steps: [{ t: '送出', date: '2027-01-01' }, { t: '看結果', date: '2027-01-02', run: 'result' }] },
    { id: 'cny', status: 'idea', name: '春節祝福', from: '2027-02-05', to: '2027-02-06', why: '最重要的節日', events: [], steps: [{ t: '看元旦的結果', date: '2027-01-02', after: 'ny' }, { t: '找照片', date: '2027-01-25', run: 'claude' }, { t: '選一張', date: '2027-01-28', you: true },
      { t: '加字', date: '2027-01-29', run: 'claude' }, { t: '看測試信', date: '2027-01-30', you: true }, { t: '送出', date: '2027-02-06' }, { t: '看結果', date: '2027-02-07', run: 'result' }] }] }, null, 1));
};
const imgs = [1, 2, 3].map(n => ({ img: '/greetings/pick/' + n + '.jpg', url: 'u' + n })), send = { kind: 'send', greeting: '2027-02-06', img: '/g.jpg', until: '2027-02-05T20:00:00+11:00', end: '2027-02-06T19:00:00+11:00', events: [{ at: '2027-02-06T00:00:00+11:00', name: 'x' }] };

// 提案只傳一次，三天沒回答再提醒一次，就不再吵
fresh();
assert.deepStrictEqual(says(day('2026-12-28')), ['idea:cny']); assert.deepStrictEqual(day('2026-12-29'), []); assert.deepStrictEqual(says(day('2026-12-31')), ['idea:cny!']);
// 元旦送完的隔天報結果，附上春節要不要做；不會提早報
let r = day('2027-01-02'); assert.deepStrictEqual(says(r), ['result:ny']); assert.strictEqual(r[0].next, 'cny'); assert.deepStrictEqual(day('2027-01-03'), []); assert.ok(P('ny').steps.every(s => s.done));
// 按可以做：1/25 才叫 Claude，隔天沒做完再叫一次，再隔天說卡住了
r = press('2027-01-03', 'cny', 'ok'); assert.ok(r.changed && /1\/25 開始：找照片/.test(r.msg)); assert.deepStrictEqual(r.next, []); assert.ok(!press('2027-01-03', 'cny', 'ok').changed, '按兩次不會重來');
assert.deepStrictEqual(day('2027-01-24'), []); assert.deepStrictEqual(says(day('2027-01-25')), ['wake:cny/1']); assert.deepStrictEqual(day('2027-01-25'), [], '同一天不重複叫');
assert.deepStrictEqual(says(day('2027-01-26')), ['wake:cny/1']); assert.deepStrictEqual(says(day('2027-01-27')), ['stuck:cny']); assert.deepStrictEqual(day('2027-01-28'), []);
// Claude 找好照片推上來：馬上傳卡片，不用等 1/28
const found = d => set(p => { p[1].steps[1].done = d; p[1].steps[2].ask = { kind: 'pick', imgs }; });
found('2027-01-28'); assert.deepStrictEqual(says(day('2027-01-28')), ['ask:cny']);
assert.ok(!press('2027-01-28', 'cny', 'pick', { n: 4 }).changed && !press('2027-01-28', 'cny', 'go').changed && !press('2027-01-28', 'cny', 'did').changed, '沒有的那一張、別種卡片的按鈕不收');
r = press('2027-01-28', 'cny', 'redo'); assert.deepStrictEqual(r.next, ['wake:cny/1'], '重找馬上開始'); assert.deepStrictEqual([P('cny').steps[1].rejected, P('cny').steps[1].redo, P('cny').steps[2].ask], [['u1', 'u2', 'u3'], 1, undefined]);
found('2027-01-28'); assert.deepStrictEqual(says(day('2027-01-28')), ['ask:cny']); r = press('2027-01-28', 'cny', 'pick', { n: 2 }); assert.strictEqual(P('cny').steps[2].picked, 2); assert.deepStrictEqual(r.next, ['wake:cny/3'], '選好馬上做下一步');
// 成品：沒按可以送就絕對不會送；要改帶著他說的話重做
const made = d => set(p => { p[1].steps[3].done = d; p[1].steps[4].ask = send; });
made('2027-01-28'); assert.deepStrictEqual(says(day('2027-01-28')), ['ask:cny']); assert.strictEqual(live('2027-02-06'), false); assert.ok(!P('cny').greeting);
assert.ok(!press('2027-01-28', 'cny', 'edit', { note: ' ' }).changed); r = press('2027-01-28', 'cny', 'edit', { note: '字小一點' }); assert.deepStrictEqual(r.next, ['wake:cny/3']); assert.strictEqual(P('cny').steps[3].note, '字小一點');
made('2027-01-29'); day('2027-01-29'); assert.deepStrictEqual(says(day('2027-01-31')), ['ask:cny!']); assert.deepStrictEqual(says(day('2027-02-04')), ['ask:cny!'], '最後一天前再提醒一次'); assert.deepStrictEqual(day('2027-02-04'), []);
const keep = [pf, gf].map(f => fs.readFileSync(f, 'utf8'));
assert.ok(!act('cny', 'go', at('2027-02-05', '20:30'), T).changed, '過了時間不能送'); assert.strictEqual(live('2027-02-06'), false);
r = press('2027-02-04', 'cny', 'go'); assert.ok(r.changed); assert.deepStrictEqual([live('2027-02-06'), live('2027-01-01'), P('cny').greeting, P('cny').end], [true, true, '2027-02-06', send.end]); assert.ok(!press('2027-02-04', 'cny', 'no').changed, '排好的要用取消');
assert.deepStrictEqual(day('2027-02-06'), []); assert.deepStrictEqual(says(day('2027-02-07')), ['result:cny']);
// 一直沒按：時間過了也不會送
[pf, gf].forEach((f, i) => fs.writeFileSync(f, keep[i])); day('2027-02-06'); day('2027-02-08'); assert.strictEqual(live('2027-02-06'), false);
// 元旦取消了就不報結果，春節照走；中途不做就停
fresh(); act('ny', 'cancel', at('2026-12-30'), T); act('cny', 'ok', at('2026-12-30'), T); assert.deepStrictEqual(day('2027-01-02'), []); assert.deepStrictEqual(says(day('2027-01-25')), ['wake:cny/1']); assert.ok(press('2027-01-25', 'cny', 'no').changed); assert.deepStrictEqual(day('2027-01-27'), []);
fs.rmSync(T, { recursive: true });

// 卡片：每顆按鈕都認得、放得下（Telegram 上限 64 位元組）、動作有人收
const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'research/projects.json'), 'utf8')).projects, p = { ...real.find(x => x.steps.some(s => s.you)), id: 'a'.repeat(40) }, you = p.steps.find(s => s.you);
const cards = [C.idea(p), C.idea(p, true), C.ask(p, { ...you, ask: { kind: 'pick', imgs } }), C.ask(p, { ...you, ask: send }), C.ask(p, { t: '做一件事' }), C.result(p, { mail: 3, line: 0, posts: [{ platform: 'facebook', views: 1200 }, { platform: 'threads', views: null }] }, { ...p, status: 'idea' }), C.result(p, { mail: 0, line: 0, posts: [] }, { ...p, status: 'on' })];
for (const c of cards) for (const b of c.buttons.inline_keyboard.flat()) { const x = C.parse(b.callback_data); assert.ok(x && Buffer.byteLength(b.callback_data) <= 64 && V.route(b.callback_data) === 'project' && ACTIONS.includes(x.action) && C.pressed(x), b.callback_data); }
assert.ok(cards.every(c => !/。|undefined|null/.test(c.text)), '不加句號、沒有空的'); assert.strictEqual(C.fromMarkup(cards[3].buttons), p.id); assert.strictEqual(C.fromMarkup(cards[2].buttons), null); assert.match(cards[6].text, /沒有寄送紀錄/);
assert.strictEqual(C.parse('pj:pick:a'), null); assert.strictEqual(C.parse('pj:ok:a:1'), null); assert.notStrictEqual(V.route('ap:2026-12-07-1'), 'project');
assert.match(source('https://images.unsplash.com/photo-1?w=9'), /w=2400/); for (const u of ['https://evil.com/a.jpg', 'http://images.unsplash.com/a', 'https://images.unsplash.com.evil.com/a']) assert.throws(() => source(u));

// Telegram：按了觸發 project.yml、按鈕換成已按；沒送出去要講、按鈕放回來；要改先問，回覆卡片才送；別人按的不理
const env = { SEND_API_KEY: 'k', MAIL_DISPATCH_TOKEN: 'g', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_OWNER_CHAT: '1' }; let calls, status = 204;
globalThis.fetch = async (url, o) => { calls.push({ url: String(url), body: o && o.body ? JSON.parse(o.body) : null }); const gh = /api\.github\.com/.test(url); return { ok: !gh || status < 300, status: gh ? status : 200, json: async () => ({ ok: true }), text: async () => '' }; };
const hook = async u => { calls = []; await HOOK.onRequestPost({ request: new Request('https://fiveminute.today/telegram/webhook', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': await tgSecret('k') }, body: JSON.stringify(u) }), env }); return calls; };
const click = (data, kb, chat) => hook({ callback_query: { id: 'q', data, message: { message_id: 7, chat: { id: chat || 1 }, reply_markup: kb } } }), sent = () => calls.filter(c => /project\.yml\/dispatches/.test(c.url)).map(c => c.body.inputs), edits = () => calls.filter(c => /editMessageReplyMarkup/.test(c.url)).map(c => c.body.reply_markup);
await click('pj:pick:cny:2', cards[2].buttons); assert.deepStrictEqual(sent(), [{ id: 'cny', action: 'pick', n: '2' }]); assert.strictEqual(edits()[0].inline_keyboard[0][0].callback_data, 'noop');
status = 500; await click('pj:go:cny', cards[3].buttons); assert.deepStrictEqual(edits()[1], cards[3].buttons); assert.ok(calls.some(c => /sendMessage/.test(c.url) && /沒送出去/.test(c.body.text))); status = 204;
await click('pj:edit:cny', cards[3].buttons); assert.deepStrictEqual([sent().length, edits().length], [0, 0]); assert.ok(calls.some(c => /直接回覆/.test((c.body || {}).text)));
await hook({ message: { message_id: 9, chat: { id: 1 }, text: '字小一點', reply_to_message: { message_id: 7, reply_markup: C.ask(p, { ...you, ask: send }).buttons } } }); assert.deepStrictEqual(sent(), [{ id: p.id, action: 'edit', note: '字小一點' }]);
await click('pj:go:cny', cards[3].buttons, 2); assert.strictEqual(calls.length, 0, '別人按的不理');
console.log('日曆專案測試通過：提案 → 選照片 → 可以送 → 報結果，沒按就不送');
