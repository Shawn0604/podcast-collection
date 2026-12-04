// 留言回覆（2026-12-03）：lib/comment_reply.mjs、functions/comments/tick.js、webhook 的留言卡片按鈕，離線測試（假的 Facebook、Telegram、Gemini、Apps Script）。
// node tool/test_comments.mjs（docs.yml 會跑）
import assert from 'assert';
import * as C from '../lib/comment_reply.mjs';
import * as TICK from '../functions/comments/tick.js';
import * as HOOK from '../functions/telegram/webhook.js';
import { tgSecret } from '../lib/tg_secret.mjs';

const PAGE = '111', now = Math.floor(Date.now() / 1000) * 1000,  // 用現在時間：/comments/tick 用 Date.now()，固定日期過一天就會失敗
      iso = ms => new Date(ms).toISOString().replace('.000Z', '+0000');
const ago = m => iso(now - m * 60e3);
const page = { id: PAGE, name: '早上五分鐘' }, viewer = n => ({ id: 'u' + n, name: '觀眾' + n });
const cm = (id, msg, m, from, replies) => ({ id, message: msg, created_time: ago(m), from, permalink_url: 'https://fb/c/' + id, comments: replies ? { data: replies } : undefined });
function posts() {
  return [
    { id: '111_9', description: '台灣 11 月出口創新高，南韓也大增', created_time: ago(600), permalink_url: 'https://fb/v/9', comments: { data: [
      cm('9_1', '所以南韓比我們台灣強', 22, viewer(1)),
      cm('9_2', '比較想知道同一個月的數字', 420, viewer(2)),
      cm('9_3', '我要訂閱', 30, viewer(3)),                                        // Meta 自動私訊處理
      cm('9_4', '已經回過的', 50, viewer(4), [cm('9_4r', '謝謝', 40, page)]),       // 粉專回過
      cm('9_5', '連結在這裡 https://…', 590, page, [cm('9_6', '點不開', 100, viewer(5)), cm('9_7', '我也是', 10, viewer(6))]), // 我們的留言底下
      cm('9_8', '', 15, viewer(7)),                                                // 只有貼圖
      cm('9_9', '很久以前的', 60 * 30, viewer(8)),                                  // 超過 24 小時（第一次跑）
    ] } },
    // 同一則留言從 /feed 和 /videos 都讀到（編號前綴不同）只算一次
    { id: '111_10', message: '同一支影片的貼文', created_time: ago(600), permalink_url: 'https://fb/p/10', comments: { data: [cm('10_1', '所以南韓比我們台灣強', 22, viewer(1))] } },
  ];
}

// ===== pickNew =====
{
  const r = C.pickNew(posts(), {}, PAGE, now);
  assert.deepStrictEqual(r.picked.map(c => c.key), ['2', '6', '1', '7'], '依時間排序、去掉訂閱／回過／貼圖／太舊／重複');
  assert.strictEqual(r.picked.find(c => c.key === '6').toOurs, true, '我們留言底下的回覆標記 toOurs');
  assert.strictEqual(r.picked[0].post, '台灣 11 月出口創新高，南韓也大增');
  assert.strictEqual(r.waiting, 0);
  // 已經看過的不再挑
  const r2 = C.pickNew(posts(), { since: iso(now - 60e3), seen: { 1: now - 60e3 } }, PAGE, now);
  assert.deepStrictEqual(r2.picked.map(c => c.key), ['7'], 'since 往回 30 分鐘內只有 9_1、9_7，9_1 看過');
}
{
  // since 往回 30 分鐘：9_7（10 分鐘前）、9_1（22 分鐘前）在範圍內
  const r = C.pickNew(posts(), { since: iso(now - 5 * 60e3), seen: { 1: now } }, PAGE, now);
  assert.deepStrictEqual(r.picked.map(c => c.key), ['7']);
}
{
  // 超過 MAX_CARDS：since 不前進，送出的才算看過
  const many = [{ id: '111_20', message: 'x', created_time: ago(100), comments: { data: Array.from({ length: 9 }, (_, i) => cm('20_' + (i + 1), '留言' + i, 90 - i, viewer(i))) } }];
  const r = C.pickNew(many, {}, PAGE, now);
  assert.strictEqual(r.picked.length, C.MAX_CARDS);
  assert.strictEqual(r.waiting, 3);
  const st = C.nextState({}, r.picked, r.picked.slice(0, 5).map(c => c.key), r.waiting, now);
  assert.strictEqual(Object.keys(st.seen).length, 5, '只記送出的');
  assert.ok(Date.parse(st.since) < now - 23 * 3600e3, 'since 沒前進');
  const r2 = C.pickNew(many, st, PAGE, now + 15 * 60e3);
  assert.strictEqual(r2.picked.length, 4, '下一輪接著發剩下的');
  const st2 = C.nextState(st, r2.picked, r2.picked.map(c => c.key), r2.waiting, now + 15 * 60e3);
  assert.strictEqual(st2.since, new Date(now + 15 * 60e3).toISOString(), '全部發完 since 才前進');
  // seen 只留 3 天
  assert.deepStrictEqual(Object.keys(C.pruneSeen({ a: now - 4 * 864e5, b: now - 864e5 }, now)), ['b']);
}

// ===== 卡片 =====
{
  const c = C.pickNew(posts(), {}, PAGE, now).picked.find(x => x.key === '2');
  const html = C.cardText(c, { reply: '謝謝建議，和去年同月比確實更能看出趨勢，之後會參考', note: '想看年增率' }, now);
  assert.ok(html.includes('觀眾2 · 7 小時前'));
  assert.ok(!/。$/m.test(html.split('\n').find(l => l.startsWith('謝謝'))), '建議沒有句號');
  const plain = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const back = C.parseCard(plain);
  assert.strictEqual(back.reply, '謝謝建議，和去年同月比確實更能看出趨勢，之後會參考');
  assert.strictEqual(back.text, '比較想知道同一個月的數字');
  assert.strictEqual(back.name, '觀眾2');
  assert.strictEqual(back.note, '想看年增率');
  assert.ok(back.post.startsWith('台灣 11 月出口'));
  // 建議不回（廣告）：只有「還是寫一則」和「不回」
  const skipKb = C.cardButtons('9_2', 'https://fb/c/9_2', false);
  assert.deepStrictEqual(skipKb.inline_keyboard[0].map(b => b.callback_data), ['cm:r:9_2']);
  assert.strictEqual(C.parseCard(C.cardText(c, { reply: '', note: '廣告' }, now).replace(/<[^>]+>/g, '')).reply, '');
  // 按鈕資料
  const kb = C.cardButtons('122100_999888', 'https://fb/c/x', true);
  for (const row of kb.inline_keyboard) for (const b of row) if (b.callback_data) assert.ok(Buffer.byteLength(b.callback_data) <= 64);
  assert.deepStrictEqual(C.parseButton('cm:s:122100_999888'), { action: 'send', id: '122100_999888' });
  assert.strictEqual(C.parseButton('cm:s:abc'), null);
  assert.deepStrictEqual(C.fromMarkup(kb), { id: '122100_999888', url: 'https://fb/c/x' });
  assert.strictEqual(C.fromMarkup({ inline_keyboard: [[{ text: '打開留言', url: 'u' }]] }), null, '處理完的卡片（只剩連結）不算');
  // 名字、留言有 HTML 字元也不會壞
  const odd = Object.assign({}, c, { name: 'A<b>', text: '1 < 2 & 3' });
  const p2 = C.parseCard(C.cardText(odd, { reply: 'ok' }, now).replace(/<\/?b>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  assert.strictEqual(p2.text, '1 < 2 & 3');
  assert.strictEqual(C.cleanReply('「謝謝你的留言。」'), '謝謝你的留言');
}

// ===== 假的外部服務 =====
let calls = [], gemini = { reply: '台灣和南韓這個月都成長，各有強項，數字可以看影片後半段', note: '' }, fbPrev = [], fbFail = false, logOk = true, tgFail = false;
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const body = init.body;
  calls.push({ url, method: init.method || 'GET', body: typeof body === 'string' ? body : body instanceof URLSearchParams ? body.toString() : '' });
  if (url.includes('generativelanguage')) return gemini === 'down' ? J({ error: { message: 'busy' } }, 503) : J({ candidates: [{ content: { parts: [{ text: JSON.stringify(gemini) }] } }] });
  if (url.includes('graph.facebook.com')) {
    if (fbFail) return J({ error: { message: 'Session has expired' } }, 400);
    if (/\/111\/feed/.test(url)) return J({ data: posts().slice(1) });
    if (/\/111\/videos/.test(url)) return J({ data: posts().slice(0, 1) });
    if (/\/me\?/.test(url)) return J({ id: PAGE });
    if (/\/\d+_\d+\/comments/.test(url)) return init.method === 'POST' ? J({ id: 'new_1' }) : J({ data: fbPrev });
    return J({ error: { message: 'unknown ' + url } }, 404);
  }
  if (url.includes('api.telegram.org')) return tgFail && url.endsWith('/sendMessage') ? J({ ok: false }, 500) : J({ ok: true, result: { message_id: 77 } });
  if (url.includes('script.google.com')) { const b = JSON.parse(body); return J(b.api === 'adminLog' ? { ok: logOk } : { ok: true }); }
  throw new Error('unexpected fetch ' + url);
};
const env = { SEND_API_KEY: 'k', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_OWNER_CHAT: '42', GEMINI_API_KEY: 'g', FB_PAGE_TOKEN: 'fb', FB_PAGE_ID: PAGE };
const tick = async (b, e) => (await TICK.onRequestPost({ request: new Request('https://x/comments/tick', { method: 'POST', body: JSON.stringify(b) }), env: e || env })).json();
const sends = () => calls.filter(c => c.url.endsWith('/sendMessage')).map(c => JSON.parse(c.body));

// ===== /comments/tick =====
{
  assert.strictEqual((await tick({ key: 'bad' })).error, 'unauthorized');
  assert.strictEqual((await tick({ key: 'k' }, Object.assign({}, env, { FB_PAGE_TOKEN: '' }))).error, 'no FB_PAGE_TOKEN');
  calls = [];
  const d = await tick({ key: 'k', dry: true });
  assert.strictEqual(d.would.length, 4);
  assert.strictEqual(sends().length, 0, 'dry 不私訊');
  assert.ok(!JSON.stringify(d).includes('觀眾'), 'dry 不回傳留言者名字');
  const ds = await tick({ key: 'k', dry: true, suggest: true });
  assert.ok(ds.would[0].reply && sends().length === 0, 'dry＋suggest 附建議、不私訊');

  calls = [];
  const r = await tick({ key: 'k', state: {} });
  assert.ok(r.ok);
  assert.strictEqual(r.sent, 4);
  const s = sends();
  assert.strictEqual(s.length, 4);
  assert.ok(s[0].text.includes('Facebook 新留言') && s[0].reply_markup.inline_keyboard[0][0].callback_data.startsWith('cm:s:'));
  assert.ok(s.some(m => m.text.includes('台灣和南韓這個月都成長')), 'Gemini 的建議放進卡片');
  const gem = calls.filter(c => c.url.includes('generativelanguage')).map(c => c.body).join('');
  assert.ok(!gem.includes('觀眾1'), '不把留言者名字送給 Gemini');
  assert.strictEqual(Object.keys(r.state.seen).length, 4);

  calls = [];
  const again = await tick({ key: 'k', state: r.state });
  assert.strictEqual(again.sent, 0, '同一批不會再通知');

  // Gemini 掛了：用通用回覆，照樣發
  calls = []; gemini = 'down';
  const g = await tick({ key: 'k', state: {} });
  assert.strictEqual(g.sent, 4);
  assert.ok(sends()[0].text.includes(C.FALLBACK) && sends()[0].text.includes('AI 暫時不能用'));
  gemini = { reply: '台灣和南韓這個月都成長，各有強項，數字可以看影片後半段', note: '' };

  // Telegram 送失敗：不記看過，下一輪再試
  tgFail = true;
  const f = await tick({ key: 'k', state: {} });
  assert.strictEqual(f.sent, 0);
  assert.deepStrictEqual(f.state.seen, {});
  tgFail = false;

  // Facebook 權杖壞了：回報錯誤，state 保留
  fbFail = true;
  const e = await tick({ key: 'k', state: { seen: { x: now } } });
  assert.strictEqual(e.ok, false);
  assert.ok(/expired/.test(e.error) && e.state.seen.x);
  fbFail = false;
}

// ===== webhook：卡片按鈕、直接回覆 =====
const secret = await tgSecret('k');
const hook = async update => HOOK.onRequestPost({ request: new Request('https://fiveminute.today/telegram/webhook', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret }, body: JSON.stringify(update) }), env });
const card0 = { name: '觀眾1', text: '所以南韓比我們台灣強', post: '台灣 11 月出口創新高', at: now - 22 * 60e3 };
const cardMsg = (reply, id) => ({ message_id: 55, chat: { id: 42 }, text: C.cardText(card0, { reply }, Date.now()).replace(/<[^>]+>/g, ''), reply_markup: C.cardButtons(id || '9_1', 'https://fb/c/9_1', !!reply) });
const cbq = (data, msg) => ({ callback_query: { id: 'q', data, message: msg, from: { id: 42 } } });
const posted = () => calls.filter(c => c.url.includes('graph.facebook.com') && c.method === 'POST');
const edits = () => calls.filter(c => c.url.endsWith('/editMessageText')).map(c => JSON.parse(c.body));
{
  // ✅ 送出
  calls = []; fbPrev = [];
  await hook(cbq('cm:s:9_1', cardMsg('兩國這個月都成長，各有強項')));
  assert.strictEqual(posted().length, 1);
  assert.ok(posted()[0].url.includes('/9_1/comments') && decodeURIComponent(posted()[0].body.replace(/\+/g, ' ')).includes('message=兩國這個月都成長，各有強項'));
  const logs = calls.filter(c => c.url.includes('script.google.com')).map(c => JSON.parse(c.body));
  assert.ok(logs.some(l => l.api === 'adminLog' && l.act === 'fb-reply'), '先寫後台紀錄');
  assert.ok(calls.findIndex(c => c.url.includes('script.google.com')) < calls.findIndex(c => c.method === 'POST' && c.url.includes('graph.facebook.com')), '紀錄在送出之前');
  const ed = edits()[0];
  assert.ok(ed.text.includes('✅ 已用粉專回覆') && ed.reply_markup.inline_keyboard[0][0].url, '卡片改成已回覆，只留「打開留言」');

  // 粉專已經回過：不送
  calls = []; fbPrev = [{ from: { id: PAGE } }];
  await hook(cbq('cm:s:9_1', cardMsg('兩國這個月都成長')));
  assert.strictEqual(posted().length, 0);
  assert.ok(edits()[0].text.includes('粉專已經回過這則'));
  fbPrev = [];

  // 後台紀錄寫不進去：不送
  calls = []; logOk = false;
  await hook(cbq('cm:s:9_1', cardMsg('兩國這個月都成長')));
  assert.strictEqual(posted().length, 0);
  assert.ok(sends()[0].text.includes('後台紀錄寫不進去'));
  logOk = true;

  // 🔄 換一個：帶上一個建議請 Gemini 換說法，卡片改寫、不送出
  calls = []; gemini = { reply: '謝謝留言，兩國各有優勢，影片裡有比較的數字', note: '' };
  await hook(cbq('cm:r:9_1', cardMsg('兩國這個月都成長')));
  assert.strictEqual(posted().length, 0);
  assert.ok(calls.find(c => c.url.includes('generativelanguage')).body.includes('上一個建議是「兩國這個月都成長」'));
  assert.ok(edits()[0].text.includes('謝謝留言，兩國各有優勢') && edits()[0].reply_markup.inline_keyboard[0][0].callback_data === 'cm:s:9_1');

  // 🙈 不回
  calls = [];
  await hook(cbq('cm:x:9_1', cardMsg('兩國這個月都成長')));
  assert.strictEqual(posted().length, 0);
  assert.ok(edits()[0].text.includes('已略過'));

  // 直接回覆卡片：用使用者打的字
  calls = [];
  await hook({ message: { message_id: 60, chat: { id: 42 }, text: '謝謝你的看法，兩國產業結構不太一樣', reply_to_message: cardMsg('兩國這個月都成長') } });
  assert.strictEqual(posted().length, 1);
  assert.ok(decodeURIComponent(posted()[0].body.replace(/\+/g, ' ')).includes('message=謝謝你的看法，兩國產業結構不太一樣'));
  assert.ok(!calls.some(c => c.url.includes('generativelanguage')), '不是問 AI');

  // 別人按：不理
  calls = [];
  await hook({ callback_query: { id: 'q', data: 'cm:s:9_1', message: Object.assign(cardMsg('x'), { chat: { id: 999 } }) } });
  assert.strictEqual(calls.length, 0);
}
console.log('test_comments：全部通過');
