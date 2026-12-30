// 〈總覽〉每天早上的後台報告：node tool/test_boss_mail.mjs（不寄信、不連網路，公司和標題都是假的）
import assert from 'node:assert/strict';
import { NAME, build, numbers, game, todo, MAX_BLOCKS } from './boss_mail.mjs';
const T = '2026-12-29', H = 3600e3, NOW = Date.parse('2026-12-29T06:35:00+11:00'), AT = NOW - 6e5;  // 星期二
const post = (date, title, n, platform = 'facebook', item = title) => ({ date, title, platform, item, type: 'video', views: n, url: 'https://example.com/' + platform + '/' + encodeURIComponent(item) });
const snap = (published, title, snaps, platform = 'facebook') => [platform + '|' + title, { date: published.slice(0, 10), published, platform, title, url: 'https://example.com/', snaps }];
// 數字在 06:25 抓。舊爆款：前一天這時候 40,000，現在 43,000 → 昨天多 3,000；發佈前是 0；快照之間用內插
const hrs = (p, back) => (AT - back * H - Date.parse(p)) / H, P1 = '2026-12-25T08:00:00Z', P2 = '2026-12-27T00:00:00Z';
const db = { posts: Object.fromEntries([snap(P1, '爆紅 <一>', [{ h: hrs(P1, 60), v: 38000 }, { h: hrs(P1, 48), v: 39000 }, { h: hrs(P1, 24), v: 40000 }]), snap(P2, '前天的', [{ h: hrs(P2, 36), v: 100 }, { h: hrs(P2, 12), v: 300 }])]) };
const reach = { today: T, updatedAt: AT, posts: [post('2026-12-28', '昨天甲', 900), post('2026-12-28', '昨天甲', 100, 'youtube'), post('2026-12-28', '昨天乙', 500), post('2026-12-25', '爆紅 <一>', 43000), post('2026-12-27', '前天的', 300), post('2026-12-20', '沒有快照的舊片', 9000)],
  audience: [{ date: '2026-12-29', platform: 'facebook', value: 533 }, { date: '2026-12-28', platform: 'facebook', value: 531 }, { date: '2026-12-27', platform: 'facebook', value: 517 }, { date: '2026-12-28', platform: 'youtube', value: 57 }, { date: '2026-12-27', platform: 'youtube', value: 57 }],
  visits: [{ date: '2026-12-28', value: 90, extra: { views: 120 } }, { date: '2026-12-27', value: 130, extra: { views: 170 } }],
  morning: { posts: [{ date: '2026-12-28', title: '動畫 <甲>', views: 342, url: 'https://example.com/m1' }, { date: '2026-12-27', title: '動畫乙', views: 9, url: 'https://example.com/m2' }, { date: '2026-12-28', title: '', views: 24 }], audience: [{ date: '2026-12-28', value: 12 }, { date: '2026-12-27', value: 3 }] } };
const over = { active: 28, new7: 2, left7: 0 }, N = x => numbers({ reach, db, over, today: T, now: NOW, ...x });
let v = N(); assert.equal(v.views, 1500 + 3000 + 100); assert.deepEqual(v.top.map(x => [x.t, x.v]), [['爆紅 <一>', 3000], ['昨天甲', 1000], ['昨天乙', 500]]);  // 沒有快照的舊片不猜；同一支在兩個平台加在一起
assert.equal(v.prev, 1000 + 200); assert.deepEqual([v.fb, v.yt, v.mfan], [{ n: 533, up: 14 }, { n: 57, up: 0 }, { n: 12, up: 9 }]); assert.deepEqual([v.site, v.site0, v.film.v, v.subs.n, v.subs.up], [120, 170, 342, 28, 2]);
{ const r = { ...reach, morning: { ...reach.morning, yt: { posts: [{ date: '2026-12-29', title: '動畫 <甲>', item: 'yy', views: 58 }], audience: [{ date: '2026-12-28', value: 5 }, { date: '2026-12-27', value: 1 }] } } }, w = N({ reach: r }); assert.deepEqual([w.film.v, w.film.fb, w.film.yt], [400, 342, 58]); assert.deepEqual([w.film.v, w.myt, v.myt], [400, { n: 5, up: 4 }, null]); }  // 早晨日報的 YouTube 頻道
assert.equal(numbers({ reach: null, now: NOW, today: T }), null); assert.equal(N({ reach: { posts: [] } }), null);
v = N({ now: NOW + 12 * H }); assert.equal(v.views, null); assert.deepEqual(v.top, []); assert.equal(v.fb.n, 533);  // 數字太舊：不講昨天的觀看，追蹤照樣有
v = N({ reach: { ...reach, audience: [{ date: '2026-12-28', platform: 'facebook', value: 531 }, { date: '2026-12-20', platform: 'facebook', value: 400 }], visits: [], morning: undefined }, over: null });
assert.deepEqual(v.fb, { n: 531, up: null }); assert.deepEqual([v.yt, v.site, v.film, v.mfan, v.subs], [null, null, null, null, null]);  // 中間好幾天沒抓到，不能說成昨天多的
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
const picks = [{ id: 'abc', zh: '英文標題', why: '介紹', seg: 1 }], all = { picks, reach, db, over, nba, today: T, now: NOW, rows: [row('2026-12-26', '未回覆')], app: {} };
let m = build(all); assert.equal(m.subject, '4,600 次觀看，追蹤 +23'); assert.equal(m.blocks, 4); assert.ok(m.html.includes('動畫 &lt;甲&gt;') && !m.html.includes('動畫 <甲>') && /早晨日報 342 次觀看，最多人看/.test(m.html));
assert.ok(m.html.includes('爆紅 &lt;一&gt;') && !m.html.includes('爆紅 <一>')); assert.match(m.html, /前天 1,200/); assert.match(m.html, /12\/25 發的/); assert.match(m.html, /墨爾本 06:25/);
assert.ok(!/undefined|NaN|null|。|供應鏈分析|一切正常/.test(m.html + m.text + m.subject));
const order = (h, ...t) => t.map(x => h.indexOf(x)).every((x, i, a) => x >= 0 && (!i || x > a[i - 1]));
assert.ok(order(m.html, '早上五分鐘</p>', '4,600</p>', '日報讀者', '昨天最多人看的', '早晨日報</p>', '342</p>', '昨晚那支動畫', 'Facebook 追蹤', '前幾支到現在', '動畫乙', '本季 20 勝', '今天的英文'));
assert.equal(NAME, '昨天的成績'); assert.ok(!/後台/.test(m.html + m.text + m.subject));  // 使用者 2026-12-30：「後台 這個詞讓我很不想點進去」
// 封面：三支都有才排一排；少一張或讀不到就一行一支，不出現破圖
assert.ok(!/oardefault/.test(m.html)); { const r = { ...reach, posts: reach.posts.map(p => ({ ...p, thumb: p.platform === 'facebook' ? 'https://scontent.fbcdn.net/' + encodeURIComponent(p.item) + '.jpg' : '' })) }, w = build({ ...all, reach: r }); assert.equal((w.html.match(/<img src="https:\/\/(i\.ytimg\.com\/vi\/[^"]*oardefault|scontent)/g) || []).length, 3); assert.ok(!/oardefault|fbcdn/.test(build({ ...all, reach: r, noimg: true }).html)); }
assert.equal(build({ ...all, db: { posts: {} } }).subject, '1,500 次觀看，追蹤 +23');
// 早晨日報的封面：讀得到就放，讀不到只有那一塊沒圖
{ const r = { ...reach, morning: { ...reach.morning, posts: [{ ...reach.morning.posts[0], thumb: 'https://scontent.fbcdn.net/m.jpg' }] } }; assert.ok(/fbcdn\.net\/m\.jpg/.test(build({ ...all, reach: r }).html)); const w = build({ ...all, reach: r, noimg: ['https://scontent.fbcdn.net/m.jpg'] }).html; assert.ok(!/m\.jpg/.test(w) && /342<\/p>/.test(w)); }
// 澳幣匯率和 76 人並排，合起來一塊；讀不到就不出現
const fx = { ok: true, price: 21.55, bank: '國泰世華', sig: 'low', label: '相對便宜', why: '比 30 天平均便宜 0.6%' };
{ const w = build({ ...all, fx: { ...fx, pos: 21, per: [{ d: 365, lo: 21.11, hi: 23.16 }] } }); assert.ok(order(w.html, 'width:21%', '21.11', '23.16', '一年最低到最高')); }
assert.ok(!/澳幣/.test(m.html)); m = build({ ...all, fx }); assert.equal(m.subject, '4,600 次觀看，追蹤 +23｜澳幣 21.55 便宜'); assert.equal(m.blocks, 4); assert.ok(order(m.html, '昨天最多人看的', '早晨日報</p>', '澳幣</p>', '21.55', '相對便宜', '76 人</p>', '126:104 贏湖人', '今天的英文')); assert.ok(m.text.includes('澳幣 21.55，相對便宜'));
assert.equal(build({ ...all, fx: { ...fx, sig: 'mid', label: '普通' } }).subject, '4,600 次觀看，追蹤 +23｜澳幣 21.55'); m = build({ fx, today: T, now: NOW }); assert.equal(m.subject, '澳幣 21.55 便宜'); assert.equal(m.blocks, 1); assert.ok(!/undefined|NaN/.test(m.html + m.text)); assert.equal(build({ fx: { ok: false }, today: T, now: NOW }).blocks, 0);
m = build({ ...all, rows: [row('2026-12-27', '面試')], nba: null }); assert.equal(m.subject, '有 1 家公司回覆你｜4,600 次觀看，追蹤 +23'); assert.ok(order(m.html, '打開信箱', '4,600</p>'));  // 有公司回覆排第一
assert.equal(build({ ...all, rows: [row('2026-12-27', '面試')], jobs: run('failure') }).blocks, MAX_BLOCKS);  // 全部都有也不超過
assert.match(build({ ...all, reach: { ...reach, morning: { posts: [], audience: [{ date: T, value: 0 }] } } }).html, /還沒有動畫的成績/);
assert.match(build({ ...all, reach: { ...reach, morning: { posts: [reach.morning.posts[1]], audience: [] } } }).html, /昨天沒有發動畫/);
for (const k of ['picks', 'reach', 'db', 'over', 'nba', 'rows', 'app']) { const x = build({ ...all, [k]: null }); assert.ok(x.subject && x.blocks && !/undefined|NaN|Invalid/.test(x.html + x.text + x.subject), k); }  // 哪一份讀不到都寄得出去
assert.equal(build({ today: '2026-12-30' }).blocks, 0);
console.log('早上的信測試通過');
