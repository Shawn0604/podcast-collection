// 〈總部〉每天早上的後台報告：node tool/test_boss_mail.mjs（不寄信、不連網路，公司和標題都是假的）
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build, views, game, todo, MAX_BLOCKS } from './boss_mail.mjs';
const R = createRequire(import.meta.url)('../site/admin/rules.js'), T = '2026-12-29', H = 3600e3;  // 星期二
const post = (date, title, n, platform = 'facebook', x) => Object.assign({ date, title, platform, type: 'video', views: n, url: 'https://example.com/' + n }, x);
const reach = { today: T, posts: [post('2026-12-28', '昨天甲', 900), post('2026-12-28', '昨天甲', 100, 'youtube'), post('2026-12-28', '昨天乙', 500), post('2026-12-25', '爆紅 <一>', 60000, 'facebook', { fb: { follows: 210 } }), post('2026-12-24', '爆紅二', 30000), post('2026-12-23', '普通', 6000), post('2026-12-20', '上週', 20000)],
  audience: [{ date: '2026-12-28', platform: 'facebook', value: 500 }, { date: '2026-12-21', platform: 'facebook', value: 210 }] };
// 數字和首頁同一份計算；同一支在好幾個平台的加在一起
let v = views(reach, T); const W = R.weekViews(reach);
assert.equal(v.now, W.now); assert.equal(v.vs, R.vsPrev(W.now, W.prev)); assert.equal(v.y, 1500); assert.deepEqual([v.best.t, v.best.v], ['昨天甲', 1000]); assert.deepEqual(v.top.map(x => x.v), [60000, 30000]); assert.deepEqual(v.fans, { n: 500, up: 290 });
assert.ok(!v.days.some(x => x.d === T));  // 今天還沒發，不畫一根空的
assert.equal(views(null, T), null); assert.equal(views({ posts: [] }, T), null);
// 昨天晚上之後沒再抓過數字：不講昨天
assert.equal(views({ ...reach, updatedAt: Date.parse('2026-12-28T12:00:00+08:00') }, T).y, 0); assert.equal(views({ ...reach, updatedAt: Date.parse('2026-12-29T01:10:00+08:00') }, T).y, 1500);
// 76 人：06:30 前打完的算今天，之後的算明天，每一場只出現一次
const ev = (at, us, op, done = true, ab = 'LAL') => ({ date: at, competitions: [{ status: { type: { completed: done } }, competitors: [{ team: { abbreviation: ab, displayName: 'Other' }, score: { value: op } }, { team: { abbreviation: 'PHI' }, score: { value: us }, record: [{ displayValue: '20-11' }] }] }] });
const nba = { events: [ev('2026-12-28T00:00Z', 126, 104), ev('2026-12-30T03:00Z', 0, 0, false)] };
assert.deepEqual(game(nba, T), { t: '76 人 126:104 贏湖人', s: '本季 20 勝 11 敗' }); assert.equal(game(nba, '2026-12-28'), null); assert.equal(game(nba, '2026-12-30'), null); assert.equal(game(null, T), null);
assert.match(game({ events: [ev('2026-12-28T00:00Z', 90, 99, true, 'XXX')] }, T).t, /輸Other/);
for (const h of [0, 3, 9, 15, 19, 21, 23]) { const g = { events: [ev(new Date(Date.parse('2026-12-28T00:00Z') + h * H).toISOString(), 100, 90)] }; assert.equal(['2026-12-28', T, '2026-12-30'].filter(d => game(g, d)).length, 1); }
// 要處理的：沒有就是空的；拒絕信不算回覆
const S = { card: {}, note: {}, seen: [], day: [] }, row = (date, status) => ({ date, status, company: 'Example Pty Ltd', title: 'IT Support' });
assert.deepEqual(todo([row('2026-12-26', '未回覆')], null, S, T, 6), []); assert.deepEqual(todo(null, null, S, '2026-12-26', 6), []);  // 讀不到求職就不猜
assert.equal(todo([row('2026-12-27', '未錄取')], null, S, T, 6).length, 0); assert.equal(todo([row('2026-12-27', '面試')], null, S, T, 6)[0].rep, 1);
assert.match(todo([], null, S, '2026-12-26', 6)[0].t, /投履歷日/); assert.match(todo([], null, S, '2026-12-27', 6)[0].t, /還沒投/);
const run = (...c) => ({ jobs: { 'reach.yml': c.map(x => x ? { status: 'completed', conclusion: x } : { status: 'in_progress' }) } });
assert.equal(todo([], run('failure', 'success'), S, T, 6).length, 1); assert.equal(todo([], run('success', 'failure'), S, T, 6).length, 0); assert.equal(todo([], run(null, 'failure'), S, T, 6).length, 0); assert.equal(todo([], { jobs: { 'reach.yml': { error: 'x' } } }, S, T, 6).length, 0);
// 整封信
const L = { supply: [{ d: '2026-12-28', u: '/supply/2026-12-28/', k: { one: '一句結論', num: { n: '24%', t: '跌幅' }, who: { n: '某人', t: '不放' } } }] }, picks = [{ id: 'abc', zh: '英文標題', why: '介紹', seg: 1 }];
const all = { L, picks, reach, nba, today: T, rows: [row('2026-12-26', '未回覆')], app: {} };
let m = build(all); assert.equal(m.subject, '昨天 1,500 次觀看｜76 人 126:104 贏湖人'); assert.ok(m.blocks <= MAX_BLOCKS);
assert.ok(m.html.includes('爆紅 &lt;一&gt;') && !m.html.includes('爆紅 <一>')); assert.match(m.html, /帶來 210 個追蹤/); assert.match(m.html, /% 來自兩支/); assert.ok(!m.html.includes('某人'));
assert.ok(!/undefined|NaN|null|。|一切正常/.test(m.html + m.text + m.subject));
const at = t => m.html.indexOf(t); assert.ok(at('今天的英文') < at('近 7 天觀看') && at('近 7 天觀看') < at('一句結論') && at('一句結論') < at('本季 20 勝'));
assert.equal(build({ ...all, nba: null }).subject, '昨天 1,500 次觀看｜一句結論'); assert.equal(build({ ...all, rows: [row('2026-12-27', '面試')] }).subject, '有 1 家公司回覆你');
assert.match(build({ ...all, reach: { ...reach, posts: [post('2026-12-28', '紅了', 25000)] } }).html, /昨天有一支衝到 25k 次觀看/);
assert.ok(!build({ ...all, today: '2026-12-30' }).html.includes('一句結論'));  // 舊的那一件不連著講
for (const k of ['L', 'picks', 'reach', 'nba', 'rows', 'app']) { const x = build({ ...all, [k]: null }); assert.ok(x.subject && x.blocks && !/undefined|NaN/.test(x.html + x.text)); }  // 哪一份讀不到都寄得出去
assert.equal(build({ today: '2026-12-30' }).blocks, 0);
console.log('後台報告測試通過');
