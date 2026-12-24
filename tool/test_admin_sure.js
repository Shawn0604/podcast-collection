// 後台確認和復原檢查：node tool/test_admin_sure.js（2026-12-25）
// 倒數完才送、復原就完全沒送、同一件事不會送兩次、離開頁面馬上送；三格都不能再用瀏覽器的 confirm() 或自己直接送出去；不連網路
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const at = p => path.join(__dirname, '..', 'site', 'admin', p), { holder, WAIT } = require(at('sure.js'));
// 假的計時器：t 是現在幾毫秒，go(ms) 往前走
let t = 0, id = 0; const T = new Map(), set = (f, ms) => { T.set(++id, [t + ms, f]); return id; }, clear = i => T.delete(i);
const go = ms => { t += ms; [...T].filter(([, x]) => x[0] <= t).forEach(([i, x]) => { T.delete(i); x[1](); }); };
(async () => {
  const H = holder(set, clear); let n = 0; const run = () => { n++; return { ok: true }; };
  let p = H.hold('a', WAIT, run); go(WAIT - 1); assert.equal(n, 0, '時間還沒到不能送'); assert.ok(H.has('a'));
  assert.equal(await H.hold('a', WAIT, run), null, '同一件事不能排兩次');
  go(1); assert.deepEqual(await p, { ok: true }); assert.equal(n, 1); assert.ok(!H.has('a'));
  p = H.hold('b', WAIT, run); assert.ok(H.undo('b')); assert.equal(await p, null); go(WAIT * 2); assert.equal(n, 1, '復原之後不能再送'); assert.equal(H.undo('b'), false, '已經復原的不能再復原');
  const two = [H.hold('c', WAIT, run), H.hold('d', WAIT, run)]; H.all(); await Promise.all(two); assert.equal(n, 3, '離開頁面要把等著的都送出'); go(WAIT * 2); assert.equal(n, 3, '送過的不能再送一次');
  p = H.hold('e', WAIT, () => { throw new Error('x'); }); go(WAIT); await assert.rejects(p); assert.ok(!H.has('e'), '出錯也要能再按一次');

  const files = ['index.html', 'bar.js', 'boss/index.html'].filter(f => fs.existsSync(at(f))), posts = { 'index.html': [], 'bar.js': ['assistant'], 'boss/index.html': ['boss'] };  // 可以直接送的：問助手、記自己讀過哪些
  files.forEach(f => {
    const s = fs.readFileSync(at(f), 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    assert.ok(!/(^|[^\w.])(window\.)?(confirm|prompt)\(/m.test(s), f + ' 用了瀏覽器的 confirm／prompt，改用 FMSure');
    const got = [...s.matchAll(/fetch\('\/admin\/api\/(\w+)'[^\n]{0,80}method: *'POST'/g)].map(m => m[1]); assert.equal((s.match(/method: *'POST'/g) || []).length, got.length, f + ' 有沒認出來的直接送出');
    assert.deepEqual(got, posts[f], f + ' 會改資料的要走 FMSure.go 或 FMSure.did');
  });
  files.filter(f => f.endsWith('.html')).forEach(f => assert.ok(fs.readFileSync(at(f), 'utf8').includes('/admin/sure.js'), f + ' 沒有載入 sure.js'));
  console.log('admin sure tests passed');
})().catch(e => { console.error(e); process.exit(1); });
