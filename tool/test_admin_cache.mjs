// 後台曝光數字的快取（lib/admin_data.mjs reachData）：node tool/test_admin_cache.mjs，不連網路
import assert from 'node:assert';
import { reachData } from '../lib/admin_data.mjs';
let calls = 0, reply = { ok: true, posts: [1] };
const box = new Map();
globalThis.fetch = async () => { calls++; return { json: async () => ({ ...reply, n: calls }) }; };
globalThis.caches = { default: { match: async k => box.has(k.url) ? new Response(box.get(k.url)) : undefined, put: async (k, r) => { box.set(k.url, await r.text()); } } };
const later = [], get = fresh => reachData({ SEND_API_KEY: 'k' }, fresh, p => later.push(p));
const age = min => { const [k, v] = [...box][0], d = JSON.parse(v); d._at -= min * 60e3; box.set(k, JSON.stringify(d)); };
assert.equal((await get()).n, 1);
assert.equal((await get()).n, 1, '5 分鐘內用存好的');
assert.ok(calls === 1 && !later.length);
age(6);
const old = await get();
assert.ok(old.n === 1 && old._at < Date.now() - 5 * 60e3, '舊的先回，附上是什麼時候讀的');
await Promise.all(later);
assert.equal((await get()).n, 2, '背景換成新的');
assert.equal((await get(true)).n, 3, 'fresh 一定讀新的');
assert.equal((await get()).n, 3, 'fresh 讀到的也存起來');
// 後台頁面：超過 5 分鐘就等新的，不給舊的；讀不到、太慢才給舊的，附上舊的時間
const page = (ms = 1000) => reachData({ SEND_API_KEY: 'k' }, false, p => later.push(p), ms);
assert.equal((await page()).n, 3, '5 分鐘內不用重讀');
age(6); assert.equal((await page()).n, 4, '一打開就是新的');
age(6); { const f = globalThis.fetch; globalThis.fetch = async () => { throw new Error('連不上'); }; const d = await page(); assert.ok(d.n === 4 && d._at < Date.now() - 5 * 60e3, '連不上給舊的'); globalThis.fetch = () => new Promise(() => {}); assert.equal((await page(20)).n, 4, '太慢給舊的'); globalThis.fetch = f; }
assert.equal((await get(true)).n, 5);
reply = { ok: false, msg: '壞了' };
age(6); assert.equal((await page()).n, 5, '回錯誤也給舊的');
assert.equal((await get(true)).ok, false);
assert.equal((await get()).n, 5, '讀失敗不蓋掉好的');
globalThis.caches = undefined; reply = { ok: true };
assert.ok((await get()).ok, '沒有快取也能用');
console.log('admin cache tests passed');
