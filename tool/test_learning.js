// 學習紀錄（tool/learning.js）的測試：假的快照、假的短影音，不連網路。node tool/test_learning.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-'));
process.env.LEARNING_DIR = path.join(tmp, 'learning');
process.env.ISSUES_DIR = path.join(tmp, 'issues');
process.env.LEARNING_BASELINE = '2026-11-01';  // 假資料是 11/20 的
const L = require('./learning');
const H = 3600e3, pub = Date.parse('2026-11-20T08:30:00+08:00');

// 內插：15 小時 100、39 小時 340 → 24 小時 190；沒有後一筆就是 null；中間空超過 48 小時不算
assert.strictEqual(L.at([{ h: 15, v: 100 }, { h: 39, v: 340 }], 24), 190);
assert.strictEqual(L.at([{ h: 15, v: 100 }], 24), null);
assert.strictEqual(L.at([{ h: 30, v: 100 }], 24), null);
assert.strictEqual(L.at([{ h: 10, v: 100 }, { h: 70, v: 400 }], 24), null);
assert.strictEqual(L.at([{ h: 24, v: 77 }], 24), 77);

// 特徵
const f = L.features({ title: '黃仁勳：中國不是敵人，輝達少了 40% 市場', style: 'v4', scenes: [{ lines: ['第一句', '第二句'] }, { lines: ['第三句'] }] }, 'zh');
assert.deepStrictEqual([f.question, f.digits, f.quote, f.scenes, f.hook], [false, true, true, 2, '第一句']);
assert.strictEqual(L.features({ title: 'Why did Nvidia fall?' }, 'en').question, true);

// 快照：每天抓一次，記發出後第幾小時；6 小時內重抓不重複記
const rowsFile = path.join(tmp, 'rows.json');
const snap = (hours, views) => {
  fs.writeFileSync(rowsFile, JSON.stringify({ fetched_at: new Date(pub + hours * H).toISOString(), rows: [
    { kind: 'post', platform: 'facebook', item: '111', date: '2026-11-20', published: new Date(pub).toISOString(), type: 'video', title: '黃仁勳：中國不是敵人', url: 'https://fb/1', value: views, extra: { metric: 'post_media_view', avg_s: 20, len_s: 80, pct: 25, plays: views, ret: [100, 60, 40], reach: Math.round(views * 0.6), follows: Math.round(views / 500) } },
    { kind: 'post', platform: 'facebook', item: '222', date: '2026-11-20', published: new Date(pub).toISOString(), type: 'post', title: '早上五分鐘 11/20', url: 'https://fb/2', value: Math.round(views / 50) },
    { kind: 'post', platform: 'threads', item: '333', date: '2026-11-20', published: '', type: 'video', title: 'Nvidia: China is not our enemy', url: 'https://th/3', value: views / 10 },
  ] }));
  return L.snapshot(rowsFile, pub + hours * H);
};
assert.strictEqual(snap(15, 1000), 3);
assert.strictEqual(snap(18, 1100), 0, '6 小時內不重複記');
assert.strictEqual(snap(39, 3400), 3);
snap(63, 5000); snap(87, 6000);
const db = JSON.parse(fs.readFileSync(path.join(process.env.LEARNING_DIR, 'views.json'), 'utf8'));
assert.deepStrictEqual(db.posts['facebook|111'].snaps.map(s => s.h), [15, 39, 63, 87]);
assert.strictEqual(db.posts['threads|333'].snaps[0].h, 15, '沒有發出時間就當台北 08:30');

// 表：24 小時、3 天觀看，對上當天的短影音和標籤
fs.mkdirSync(path.join(process.env.ISSUES_DIR, '2026-11-20', 'en'), { recursive: true });
fs.writeFileSync(path.join(process.env.ISSUES_DIR, '2026-11-20', 'short.json'), JSON.stringify({ title: '黃仁勳：中國不是敵人', scenes: [{ lines: ['開場'] }] }));
fs.writeFileSync(path.join(process.env.ISSUES_DIR, '2026-11-20', 'en', 'short.json'), JSON.stringify({ lang: 'en', title: 'Nvidia: China is not our enemy', scenes: [] }));
fs.writeFileSync(path.join(process.env.LEARNING_DIR, 'labels.json'), JSON.stringify({ '2026-11-20|zh': { title_type: '人名原話', named: true } }));
const cov = L.table(pub + 90 * H);
const t = JSON.parse(fs.readFileSync(path.join(process.env.LEARNING_DIR, 'table.json'), 'utf8'));
const fb = t.rows.find(r => r.platform === 'facebook' && r.type === 'video');
assert.strictEqual(fb.views_24h, 1000 + Math.round((3400 - 1000) * 9 / 24));
assert.strictEqual(fb.views_72h, 5000 + Math.round((6000 - 5000) * 9 / 24));
assert.strictEqual(fb.short, '2026-11-20'); assert.strictEqual(fb.labels.title_type, '人名原話'); assert.strictEqual(fb.features.hook, '開場');
const th = t.rows.find(r => r.platform === 'threads');
assert.strictEqual(th.lang, 'en'); assert.strictEqual(th.short, 'en/2026-11-20');
assert.deepStrictEqual(cov, { posts: 3, with_24h: 3, with_72h: 3, videos: 2, videos_with_short: 2, videos_labeled: 1, baseline_from: '2026-11-01', shorts_with_24h: 2, shorts_with_24h_all: 2 });
const g = t.compare.find(c => c.platform === 'facebook' && c.lang === 'zh' && c.feature === 'title_type');
assert.deepStrictEqual(g.values['人名原話'], { n: 1, median_24h: fb.views_24h, n_pct: 1, median_pct: 25, n_per1k: 1, median_per1k: 3.3 });
// 每千人追蹤（2026-12-03）：最新一次的看到的人 3,600、新追蹤 12 → 3.3；最近 7 天合計；看到的人太少不算
assert.deepStrictEqual(fb.fb, { reach: 3600, follows: 12, per1k: 3.3 });
assert.deepStrictEqual(t.follow_rate['7d|zh|all'], { n: 1, reach: 3600, follows: 12, per1k: 3.3 });
assert.deepStrictEqual(t.follow_rate['7d|zh|main'], t.follow_rate['7d|zh|all']);
assert.strictEqual(t.follow_rate['7d|zh|clip'], undefined, '沒有精華就不列');
assert.deepStrictEqual([fb.watch.avg_s, fb.watch.pct, fb.watch.ret], [20, 25, [100, 60, 40]], '留存（含曲線）跟著貼文進表');
assert.ok(t.image_posts_median_24h.facebook > 0);

// 追蹤人數（2026-12-04）：一天一筆、同一天蓋過去、不算進快照筆數；比前一天、比 7 天前
const aud = (date, value, at) => { fs.writeFileSync(rowsFile, JSON.stringify({ fetched_at: new Date(at).toISOString(), rows: [{ kind: 'audience', platform: 'facebook', item: date, date, value }] })); return L.snapshot(rowsFile, at); };
assert.strictEqual(aud('2026-11-20', 30, pub), 0);
aud('2026-11-26', 35, pub + 6 * 864e5); aud('2026-11-27', 38, pub + 7 * 864e5); aud('2026-11-27', 40, pub + 7 * 864e5 + H);
L.table(pub + 8 * 864e5);
const fo = JSON.parse(fs.readFileSync(path.join(process.env.LEARNING_DIR, 'table.json'), 'utf8')).followers.facebook;
assert.deepStrictEqual([fo.latest, fo.date, fo.d1, fo.d7, fo.d28], [40, '2026-11-27', 5, 10, null]);
assert.deepStrictEqual(fo.series, [['2026-11-20', 30], ['2026-11-26', 35], ['2026-11-27', 40]]);

// 前幾小時紀錄（2026-12-27）：讚、留言、分享、看完率；平台沒給的不寫成 0；24 小時後只更新 last；沒有發出時間的不記；不動 views.json
const EF = path.join(process.env.LEARNING_DIR, 'early.json'), readE = () => JSON.parse(fs.readFileSync(EF, 'utf8')).posts;
const vBefore = fs.readFileSync(path.join(process.env.LEARNING_DIR, 'views.json'), 'utf8');
const earlyAt = (hours, value, extra) => {
  fs.writeFileSync(rowsFile, JSON.stringify({ fetched_at: new Date(pub + hours * H).toISOString(), rows: [
    { kind: 'post', platform: 'facebook', item: '1', date: '2026-11-20', published: new Date(pub).toISOString(), type: 'video', title: '南韓出口', url: 'https://fb/1', value, extra },
    { kind: 'post', platform: 'youtube', item: 'y', date: '2026-11-20', published: new Date(pub).toISOString(), type: 'video', title: '南韓出口', url: 'https://yt/y', value: 5, extra: { likes: 1, comments: 0 } },
    { kind: 'post', platform: 'threads', item: '3', date: '2026-11-20', published: '', type: 'video', title: '沒有時間', value: 5 },
    { kind: 'post', platform: 'facebook', item: '2', date: '2026-11-20', published: new Date(pub).toISOString(), type: 'post', title: '圖文', value: 5 }] }));
  return L.early(rowsFile);
};
assert.strictEqual(earlyAt(2, 220, { pct: 61, reach: 180, follows: 0, likes: 3, cm: 0, sh: 1, len_s: 13, clip: 2 }), 2);
assert.strictEqual(earlyAt(2.2, 230, {}), 0, '半小時內重抓不多記一筆');
assert.strictEqual(earlyAt(10, 9000, { pct: 68 }), 2);
assert.strictEqual(earlyAt(40, 48000, { pct: 92, reach: 30000, likes: 200, cm: 4, sh: 15 }), 0);
const e1 = readE()['facebook|1'];
assert.deepStrictEqual(e1.early, [{ h: 2, v: 220, pct: 61, reach: 180, follows: 0, likes: 3, comments: 0, shares: 1 }, { h: 10, v: 9000, pct: 68 }], '沒抓到讚的那次不能寫成 0');
assert.deepStrictEqual([e1.last.h, e1.last.v, e1.last.shares, e1.len, e1.clip], [40, 48000, 15, 13, 2]);
assert.deepStrictEqual(Object.keys(readE()).sort(), ['facebook|1', 'youtube|y']);
assert.strictEqual(fs.readFileSync(path.join(process.env.LEARNING_DIR, 'views.json'), 'utf8'), vBefore);
fs.writeFileSync(EF, '{壞掉'); assert.throws(() => earlyAt(41, 1, {}), /不覆蓋/); assert.strictEqual(fs.readFileSync(EF, 'utf8'), '{壞掉', '壞檔不能被清空');

// 太舊的（60 天前）會清掉
fs.writeFileSync(rowsFile, JSON.stringify({ fetched_at: new Date(pub + 70 * 864e5).toISOString(), rows: [] }));
L.snapshot(rowsFile, pub + 70 * 864e5);
const old = JSON.parse(fs.readFileSync(path.join(process.env.LEARNING_DIR, 'views.json'), 'utf8'));
assert.deepStrictEqual(Object.keys(old.posts), []);
assert.deepStrictEqual(old.audience.facebook, {}, '追蹤人數也只留 60 天');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('all learning tests passed');
