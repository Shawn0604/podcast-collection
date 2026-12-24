// 後台搜尋檢查：node tool/test_admin_find.js（2026-12-25）
// 每一頁都搜得到而且名字和選單一樣、影片合併成一支、權限（不是擁有者看不到〈統整〉的東西）、打的字和讀者名單不會送出去或存起來
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const at = p => path.join(__dirname, '..', 'site', 'admin', p), html = fs.readFileSync(at('index.html'), 'utf8'), src = fs.readFileSync(at('find.js'), 'utf8');
const F = require(at('find.js')), learn = fs.existsSync(at('boss/learn.js')) ? require(at('boss/learn.js')) : null;
const grab = (name, end) => { const a = html.indexOf('const ' + name + ' = '); assert.ok(a > 0, '找不到 ' + name); return html.slice(a + name.length + 9, html.indexOf(end, a) + end.length - 1); };
const names = eval('(' + grab('PAGE_NAME', '};') + ')'), morning = eval(grab('NAV_MORNING', ']]]];')).flatMap(g => g[2]).flatMap(e => e[1]);
const mine = F.PAGES.filter(p => p[0] === 'five' || p[0] === 'morning');
assert.deepEqual(mine.map(p => p[1]).sort(), Object.keys(names).sort(), '後台多了或少了頁面，find.js 的 PAGES 要跟著改');
mine.forEach(p => { assert.equal(p[2], names[p[1]], p[1] + ' 的名字和選單不一樣'); assert.equal(p[0], morning.includes(p[1]) ? 'morning' : 'five', p[1] + ' 放錯平台'); });
// 統整、求職、聽力、勵志的選單在 boss/index.html 的 SECT
if (fs.existsSync(at('boss/index.html'))) { const b = fs.readFileSync(at('boss/index.html'), 'utf8'), i = b.indexOf('const SECT = {'), S = b.slice(i, b.indexOf('};', i));
  const theirs = [...S.matchAll(/\['([a-z\/]*)', '([^']+)', I\./g)].map(m => m[1] + ' ' + m[2]).sort(); assert.deepEqual(F.PAGES.filter(p => !mine.includes(p)).map(p => p[1] + ' ' + p[2]).sort(), theirs, '和〈統整〉那邊的選單對不上'); }

const D = { owner: true, reach: { posts: [
    { type: 'video', title: '台積電漲價', date: '2026-12-24', platform: 'facebook', views: 100 }, { type: 'video', title: '台積電漲價', date: '2026-12-23', platform: 'youtube', views: 20 }, { type: 'post', title: '台積電圖文', date: '2026-12-24', platform: 'threads', views: 5 }] },
  morning: { posts: [{ head: '台積電的一天', slot: '2026-12-20', live: true, lead: '' }], scheduled: [{ head: '台積電下一步', slot: '2099-01-02', live: false }] },
  subs: [{ id: 'x1', email: 'reader@example.com', lineName: '小明', status: 'active', channel: 'both', created: '2026-12-01' }],
  learn: { news: [{ d: '2026-12-24', s: '台積電創新高', h: '', t: ['台股跟著漲'], u: '' }], supply: [{ d: '2026-12-20', t: '台積電的一天', l: '', u: '/supply/2026-12-20/', p: [] }], terms: [], topics: [], firms: [], eng: [] },
  mo: [{ id: '123456', t: '自律', p: ['台積電工程師的早上'] }], S: { note: { abcd12: { x: '台積電筆記', s: '', d: '2026-12-24', r: 0, n: 1 } } }, en: [] };
const go = (q, d) => Object.fromEntries(F.search(q, d || D, learn).map(x => [x.g, x.l]));
let r = go('臺積電');
assert.equal(r['影片'].length, 1); assert.ok(r['影片'][0].s.includes('120 次') && r['影片'][0].s.startsWith('12/23')); assert.deepEqual(r['影片'][0].open, ['video', '台積電漲價']);
if (learn) { r = go('台積電'); assert.deepEqual(r['文章'].map(x => x.t).sort(), ['台積電下一步', '台積電創新高', '台積電的一天'].sort(), '同一篇只出現一次'); assert.equal(r['勵志'][0].open[1], '123456'); assert.equal(r['你寫的'].length, 1); }
assert.equal(go('下一步')['文章'][0].u, '/admin/#mqueue', '還沒上線的不能連到打不開的網頁');
assert.equal(go('12/23')['影片'].length, 1, '日期也找得到'); assert.equal(go('權限')['頁面'][0].t, '管理者');
r = go('小明'); assert.deepEqual(r['讀者'][0].open, ['sub', 'x1']); assert.ok(!JSON.stringify([r['讀者'][0].u, r['讀者'][0].open]).includes('@'), '網址和編號不能有 Email');
r = go('台積電', Object.assign({}, D, { owner: false })); ['勵志', '英文', '你寫的'].forEach(g => assert.ok(!r[g], '不是擁有者不該看到 ' + g)); assert.ok(!(go('首頁', Object.assign({}, D, { owner: false }))['頁面']).some(p => p.u.includes('/boss/')));
assert.deepEqual(F.search('  ', D, learn), []); assert.deepEqual(F.search('絕對沒有這個', D, learn), []); assert.deepEqual(F.search('台積電', { owner: true }, null).map(x => x.g), [], '資料還沒讀到也不能壞');
assert.ok(!/localStorage\.setItem/.test(src), '搜尋不能把東西存進這台裝置'); assert.ok(!/POST/.test(src), '搜尋的字不能送出去');
console.log('admin find tests passed');
