// tool/line_video.js：LINE 每天附前一天最多人看的中文短影音（2026-12-03）
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const LV = require('./line_video');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'line-video-'));
const issues = path.join(tmp, 'issues'), views = path.join(tmp, 'views.json');
fs.mkdirSync(path.join(issues, '2026-12-03', 'b'), { recursive: true });
const AM = '中油連 11 週凍漲、已吸收 363.9 億', PM = '傍晚那支，數字很多的標題';
fs.writeFileSync(path.join(issues, '2026-12-03', 'short.json'), JSON.stringify({ lang: 'zh', title: AM, head: '中油連 11 週凍漲', head_hl: '還撐多久？' }));
fs.writeFileSync(path.join(issues, '2026-12-03', 'b', 'short.json'), JSON.stringify({ lang: 'zh', slot: 'b', title: PM }));
const post = (item, date, title, v, platform) => ({ platform: platform || 'facebook', item, date, type: 'video', title, snaps: [{ h: 5, v: Math.round(v / 2) }, { h: 20, v }] });
fs.writeFileSync(views, JSON.stringify({ posts: {
  a: post('a', '2026-12-03', AM, 6000),
  b: post('b', '2026-12-04', PM, 9000),   // 傍晚那支隔天一大早才發的也算
  c: post('c', '2026-12-03', '短版：荷莫茲海峽兩艘油輪觸雷', 99999),  // 短版不選
  d: post('d', '2026-11-30', AM, 99999),  // 太早的不算
  e: post('BqPWm6XZyME', '2026-12-03', AM, 50000, 'youtube'),  // 觀看數只看 Facebook，YouTube 只拿來當分享連結
} }));
const B = 'https://shorts.example', V = 'https://video.example';
let missing = new Set(), noRange = false;
const fakeFetch = async url => {
  const p = new URL(url).pathname;
  if (noRange && p.endsWith('.mp4')) return { ok: true, status: 200, headers: { get: k => k === 'content-length' ? '600000' : null } };
  if (/\.(mp4|jpg)$/.test(p) && !missing.has(p)) return { ok: false, status: 206, headers: { get: k => k === 'content-range' ? 'bytes 0-0/' + (p.endsWith('.mp4') ? 600000 : 40000) : null } };
  return { ok: false, status: 404, headers: { get: () => null } };
};
const o = { fetch: fakeFetch, base: B, videoBase: V, issues, views };

(async () => {
  assert.strictEqual(LV.dayBefore('2026-12-01'), '2026-11-30');
  // 傍晚那支比較多人看；沒有 head 就用 title，沒有 YouTube 連結就分享文字頁
  let p = await LV.pick('2026-12-04', o);
  assert.deepStrictEqual([p.title, p.views, p.video, p.preview, p.share], [PM, 9000, V + '/2026-12-03-b.mp4', B + '/2026-12-03-b.jpg', 'https://fiveminute.today/v/2026-12-03/b/']);
  // 縮圖不在：換另一支；標題用畫面上那一句，分享 YouTube
  missing = new Set(['/2026-12-03-b.jpg']);
  p = await LV.pick('2026-12-04', o);
  assert.deepStrictEqual([p.title, p.views, p.share], ['中油連 11 週凍漲，還撐多久？', 6000, 'https://www.youtube.com/shorts/BqPWm6XZyME']);
  // 沒有觀看數：用前一天早上那支，而且不說「最多人觀看」
  missing = new Set();
  p = await LV.pick('2026-12-04', Object.assign({}, o, { views: path.join(tmp, 'none.json') }));
  assert.strictEqual(p.video, V + '/2026-12-03.mp4');
  assert.ok(!/最多人/.test(JSON.stringify(LV.messages(p))));
  // 主機不能分段給（回 200 整個檔案）：iPhone 播不了，不附
  noRange = true;
  assert.strictEqual(await LV.pick('2026-12-04', o), null);
  noRange = false;
  // 什麼都打不開：不附
  missing = new Set(['/2026-12-03.mp4', '/2026-12-03-b.mp4']);
  assert.strictEqual(await LV.pick('2026-12-04', o), null);
  assert.deepStrictEqual(LV.messages(null), []);
  // 一張影片卡：LINE 規定 Flex 的影片要放 hero、大小 kilo／mega／giga、要有 altContent，比例和影片一樣
  const m = LV.messages({ title: 'x & y？', views: 10, video: B + '/a.mp4', preview: B + '/a.jpg', page: B + '/v/', share: 'https://www.youtube.com/shorts/BqPWm6XZyME' });
  assert.strictEqual(m.length, 1);
  const c = m[0].contents, h = c.hero, btn = c.footer.contents[0].action;
  assert.deepStrictEqual([m[0].type, m[0].altText, c.size], ['flex', '昨日最多人觀看｜x & y？', 'kilo']);
  assert.deepStrictEqual([h.type, h.url, h.previewUrl, h.aspectRatio, h.altContent.type, h.altContent.aspectRatio], ['video', B + '/a.mp4', B + '/a.jpg', '9:16', 'image', '9:16']);
  assert.ok(new URL(btn.uri).searchParams.get('text').startsWith('x & y？\nhttps://www.youtube.com/shorts/BqPWm6XZyME\n'));
  assert.ok(btn.uri.length <= 1000 && btn.altUri.desktop.length <= 1000, 'LINE 的網址上限 1000 字');
  assert.ok(!/\p{Extended_Pictographic}|。/u.test(JSON.stringify(m)), '沒有 emoji、沒有句號');
  // 當期卡片：一件拆成事實（粗體）和影響（灰字）
  const { splitFact } = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'lib', 'line_card.mjs')).href);
  assert.deepStrictEqual(splitFact('日本央行 1/21–22 開會；日圓如果轉強，換日圓的成本可能變高。'), ['日本央行 1/21–22 開會', '日圓如果轉強，換日圓的成本可能變高']);
  assert.deepStrictEqual(splitFact('Nvidia jumped in U.S. Trading rules may change soon'), ['Nvidia jumped in U.S. Trading rules may change soon', '']);
  assert.deepStrictEqual(splitFact('Leaders picked de Cos to run the ECB. Markets read it as steady.'), ['Leaders picked de Cos to run the ECB', 'Markets read it as steady.']);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('test_line_video：全部通過');
})().catch(e => { console.error(e); process.exit(1); });
