// tool/line_video.js：LINE 每天附前一天最多人看的中文短影音（2026-12-03）
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const LV = require('./line_video');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'line-video-'));
const issues = path.join(tmp, 'issues'), views = path.join(tmp, 'views.json');
fs.mkdirSync(path.join(issues, '2026-12-03', 'b'), { recursive: true });
fs.writeFileSync(path.join(issues, '2026-12-03', 'short.json'), JSON.stringify({ lang: 'zh', title: '中油連 11 週凍漲、已吸收 363.9 億' }));
fs.writeFileSync(path.join(issues, '2026-12-03', 'b', 'short.json'), JSON.stringify({ lang: 'zh', slot: 'b', title: '傍晚那支' }));
const post = (item, date, title, v) => ({ platform: 'facebook', item, date, type: 'video', title, snaps: [{ h: 5, v: Math.round(v / 2) }, { h: 20, v }] });
fs.writeFileSync(views, JSON.stringify({ posts: {
  a: post('a', '2026-12-03', '中油連 11 週凍漲、已吸收 363.9 億', 6000),
  b: post('b', '2026-12-03', '12 月 1 日晚上，荷莫茲海峽兩艘油輪觸雷', 9000),
  c: post('c', '2026-12-04', '傍晚精華 5', 12000),   // 前一天傍晚那支的短版，隔天一大早才發
  d: post('d', '2026-11-30', '12 月 1 日晚上，荷莫茲海峽兩艘油輪觸雷', 99999),  // 太早的不算
  e: Object.assign(post('e', '2026-12-03', '傍晚那支', 50000), { platform: 'threads' }),  // 只看 Facebook
} }));
const B = 'https://shorts.example';
const files = { '/2026-12-03-clips.json': { clips: [{ n: 1, title: '12 月 1 日晚上，荷莫茲海峽兩艘油輪觸雷', file: '2026-12-03-c1.mp4' }] },
  '/2026-12-03-b-clips.json': { clips: [{ n: 1, title: '傍晚精華 5', file: '2026-12-03-b-c1.mp4' }] } };
let missing = new Set();
const fakeFetch = async url => {
  const p = new URL(url).pathname;
  if (files[p]) return { ok: true, status: 200, json: async () => files[p], headers: { get: () => null } };
  if (/\.(mp4|jpg)$/.test(p) && !missing.has(p)) return { ok: false, status: 206, headers: { get: k => k === 'content-range' ? 'bytes 0-0/' + (p.endsWith('.mp4') ? 600000 : 40000) : null } };
  return { ok: false, status: 404, headers: { get: () => null } };
};
const o = { fetch: fakeFetch, base: B, issues, views };

(async () => {
  assert.strictEqual(LV.dayBefore('2026-12-01'), '2026-11-30');
  // 最多人看的是前一天傍晚那支的短版（隔天一大早發的也算進來）
  let p = await LV.pick('2026-12-04', o);
  assert.deepStrictEqual([p.title, p.views, p.video, p.preview], ['傍晚精華 5', 12000, B + '/2026-12-03-b-c1.mp4', B + '/2026-12-03-b-c1.jpg']);
  // 縮圖不在：跳下一支
  missing = new Set(['/2026-12-03-b-c1.jpg']);
  p = await LV.pick('2026-12-04', o);
  assert.strictEqual(p.title, '12 月 1 日晚上，荷莫茲海峽兩艘油輪觸雷');
  // 沒有觀看數：用前一天早上那支主影片
  missing = new Set();
  p = await LV.pick('2026-12-04', Object.assign({}, o, { views: path.join(tmp, 'none.json') }));
  assert.strictEqual(p.video, B + '/2026-12-03.mp4');
  // 什麼都打不開：不附
  missing = new Set(['/2026-12-03.mp4', '/2026-12-03-b.mp4', '/2026-12-03-c1.mp4', '/2026-12-03-b-c1.mp4']);
  assert.strictEqual(await LV.pick('2026-12-04', o), null);
  assert.deepStrictEqual(LV.messages(null), []);
  // 兩個對話框：請轉傳的一句話＋影片（影片訊息一定要有預覽圖）
  const m = LV.messages({ title: 'x', video: B + '/a.mp4', preview: B + '/a.jpg' });
  assert.deepStrictEqual(m.map(x => x.type), ['text', 'video']);
  assert.ok(/轉傳給家人朋友/.test(m[0].text) && !/。$/.test(m[0].text));
  assert.deepStrictEqual(m[1], { type: 'video', originalContentUrl: B + '/a.mp4', previewImageUrl: B + '/a.jpg' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('test_line_video：全部通過');
})().catch(e => { console.error(e); process.exit(1); });
