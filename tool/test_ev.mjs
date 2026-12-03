// 訂閱每一步的端點（2026-12-03）：functions/ev.js、functions/go/line.js 的離線測試，不連網路。node tool/test_ev.mjs（docs.yml 會跑）
import assert from 'assert';
import * as EV from '../functions/ev.js';
import * as GO from '../functions/go/line.js';

const sent = [];
globalThis.fetch = async (u, o) => { sent.push([u, JSON.parse(o.body)]); return { ok: true }; };
const waits = [];
const ctx = (body, env) => ({ request: new Request('https://fiveminute.today/ev', { method: 'POST', body }), env: env || { SEND_API_KEY: 'k' }, waitUntil: p => waits.push(p) });

// /ev：格式對才轉給 Apps Script evLog，回 204；不對回 400、什麼都不送
let r = await EV.onRequestPost(ctx(JSON.stringify({ e: 'box', p: 'v', s: 'facebook_comment' })));
await Promise.all(waits);
assert.strictEqual(r.status, 204);
assert.deepStrictEqual(sent.pop()[1], { key: 'k', api: 'evLog', e: 'box', p: 'v', s: 'facebook_comment' });
for (const bad of ['{', JSON.stringify({ e: 'hack', p: 'v', s: 'x' }), JSON.stringify({ e: 'ok', p: 'admin', s: 'x' }), JSON.stringify({ e: 'ok', p: 'home', s: 'a b' })]) {
  r = await EV.onRequestPost(ctx(bad));
  assert.strictEqual(r.status, 400, bad);
}
assert.strictEqual(sent.length, 0, 'bad events are not forwarded');
r = await EV.onRequestPost(ctx(JSON.stringify({ e: 'ok', p: 'home' }), {}));
assert.strictEqual(r.status, 204, 'no key: still 204, nothing sent');
assert.strictEqual(sent.length, 0);

// /go/line：記一次 go_line，再 302 到 LINE 加好友；讀不到 /line.json 就回首頁
const go = async (url, assets) => GO.onRequestGet({ request: new Request(url), env: { SEND_API_KEY: 'k', ASSETS: { fetch: assets } }, waitUntil: p => waits.push(p) });
r = await go('https://fiveminute.today/go/line?src=facebook_comment&v=2026-12-03b', async () => new Response(JSON.stringify({ basicId: '@208hbnot' })));
await Promise.all(waits);
assert.strictEqual(r.status, 302);
assert.strictEqual(r.headers.get('Location'), 'https://line.me/R/ti/p/%40208hbnot');
assert.deepStrictEqual(sent.pop()[1], { key: 'k', api: 'evLog', e: 'go_line', p: 'go', s: 'facebook_comment' });
r = await go('https://fiveminute.today/go/line?src=Bad%20Src!', async () => new Response('nope', { status: 404 }));
assert.strictEqual(r.headers.get('Location'), 'https://fiveminute.today/?src=badsrc');
assert.strictEqual(sent.pop()[1].s, 'badsrc');
console.log('test_ev：全部通過');
