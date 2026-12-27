// functions/video/[file].js：iPhone 播影片要的分段回應（206）
import assert from 'node:assert';
import { onRequest, parseRange } from '../functions/video/[file].js';
const data = new Uint8Array(1000).map((_, i) => i % 251);
let hits = [];
globalThis.fetch = async u => { hits.push(String(u)); return /12-26\.mp4$/.test(u) ? new Response(data, { headers: { 'content-type': 'video/mp4' } }) : new Response('<p>找不到', { headers: { 'content-type': 'text/html' } }); };
const get = (file, range, method) => onRequest({ request: new Request('https://fiveminute.today/video/' + file, { method: method || 'GET', headers: range ? { Range: range } : {} }), params: { file } });
const bytes = async r => new Uint8Array(await r.arrayBuffer());
let r = await get('2026-12-26.mp4', 'bytes=0-1');  // iPhone 第一個一定是這個
assert.deepStrictEqual([r.status, r.headers.get('content-range'), r.headers.get('content-length')], [206, 'bytes 0-1/1000', '2']);
assert.deepStrictEqual([...await bytes(r)], [0, 1]);
r = await get('2026-12-26.mp4', 'bytes=990-');
assert.deepStrictEqual([r.status, r.headers.get('content-range')], [206, 'bytes 990-999/1000']);
assert.deepStrictEqual([...await bytes(r)], [...data.slice(990)]);
r = await get('2026-12-26.mp4');
assert.deepStrictEqual([r.status, r.headers.get('accept-ranges'), (await bytes(r)).length], [200, 'bytes', 1000]);
r = await get('2026-12-26.mp4', 'bytes=0-1', 'HEAD');
assert.deepStrictEqual([r.status, (await bytes(r)).length], [206, 0]);
assert.strictEqual((await get('2026-12-26.mp4', 'bytes=1000-')).status, 416);
assert.deepStrictEqual([parseRange('bytes=-10', 1000), parseRange('bytes=5-99999', 1000), parseRange('bytes=0-1,5-6', 1000), parseRange('', 1000)], [[990, 999], [5, 999], null, null]);
assert.strictEqual((await get('2026-12-01.mp4', 'bytes=0-1')).status, 404, '過期的影片拿到的是網頁，要回 404');
hits = [];
for (const f of ['x.mp4', '../a.mp4', '2026-12-26.jpg', '2026-12-26-c1.mp4']) assert.strictEqual((await get(encodeURIComponent(f))).status, 404);
assert.strictEqual(hits.length, 0, '不是我們的檔名就不去抓');
assert.strictEqual((await get('2026-12-26.mp4', '', 'POST')).status, 405);
console.log('test_video_range：全部通過');
