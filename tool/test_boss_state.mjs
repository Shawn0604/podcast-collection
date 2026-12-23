// 〈統整〉同步用的 API（functions/admin/api/boss.js）：node tool/test_boss_state.mjs，不連網路
import assert from 'node:assert';
import { onRequest, clean } from '../functions/admin/api/boss.js';
const hit = async o => (await onRequest({ request: new Request('https://x.test/admin/api/boss', o), env: {}, params: {}, waitUntil() { } })).status;
assert.equal(await hit({}), 405);
assert.equal(await hit({ method: 'POST', body: '{}' }), 400);  // 少了自訂標頭
assert.equal(await hit({ method: 'POST', headers: { 'X-Admin': '1' }, body: '{"ops":[{"t":"seen","k":"abcd12","v":1}]}' }), 403);  // 沒登入
assert.deepEqual(clean([{ t: 'drop', k: 'j0abc123', v: true, x: 'more' }]), [{ t: 'drop', k: 'j0abc123', v: 1 }]);
for (const bad of [null, [], [{ t: 'other', k: 'abcd12' }], [{ t: 'seen', k: '<b>' }], [{ t: 'seen', k: 'a,b,c' }], Array(301).fill({ t: 'seen', k: 'abcd12' })]) assert.equal(clean(bad), null);
console.log('boss state tests passed');
