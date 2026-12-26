// 〈總部〉同步用的 API（functions/admin/api/boss.js）：node tool/test_boss_state.mjs，不連網路
import assert from 'node:assert';
import { onRequest, clean } from '../functions/admin/api/boss.js';
const hit = async o => (await onRequest({ request: new Request('https://x.test/admin/api/boss', o), env: {}, params: {}, waitUntil() { } })).status;
assert.equal(await hit({}), 405);
assert.equal(await hit({ method: 'POST', body: '{}' }), 400);  // 少了自訂標頭
assert.equal(await hit({ method: 'POST', headers: { 'X-Admin': '1' }, body: '{"ops":[{"t":"seen","k":"abcd12","v":1}]}' }), 403);  // 沒登入
assert.deepEqual(clean([{ t: 'drop', k: 'j0abc123', v: true, x: 'more' }]), [{ t: 'drop', k: 'j0abc123', v: 1 }]);
const note = { x: '=明天試', s: '', d: '2026-12-24', r: 0, n: 20818 };
assert.deepEqual(clean([{ t: 'day', k: '20261224', v: 1 }, { t: 'card', k: 'n202612220', v: '1.20815.20812' }, { t: 'note', k: 'w123', v: { ...note, more: 1 } }, { t: 'note', k: 'w123', v: 0 }]), [{ t: 'day', k: '20261224', v: 1 }, { t: 'card', k: 'n202612220', v: '1.20815.20812' }, { t: 'note', k: 'w123', v: note }, { t: 'note', k: 'w123', v: 0 }]);
for (const v of ['1', 5, { x: '' }]) assert.equal(clean([{ t: 'card', k: 'n202612220', v }]), null);
for (const v of ['字', { ...note, x: 'a'.repeat(301) }, { ...note, d: '12/24' }, { ...note, r: 3 }, { ...note, n: '1' }]) assert.equal(clean([{ t: 'note', k: 'w123', v }]), null);
for (const bad of [null, [], [{ t: 'other', k: 'abcd12' }], [{ t: 'seen', k: '<b>' }], [{ t: 'seen', k: 'a,b,c' }], Array(301).fill({ t: 'seen', k: 'abcd12' })]) assert.equal(clean(bad), null);
console.log('boss state tests passed');
