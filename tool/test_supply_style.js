// 供應鏈分析圖文的規範（research/supply-style.json，後台〈製作方式〉）和程式、圖檔要對得起來。node tool/test_supply_style.js（docs.yml 會跑）
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), P = require('./supply_pages'), A = require('./supply_art');
const raw = JSON.parse(fs.readFileSync(path.join(root, 'research/supply-style.json'), 'utf8')), s = P.style(root), words = JSON.stringify(s);
// 每一條都要講得出是哪裡來的（使用者 2026-12-27：沒驗證的不要寫成規則）；踩過的錯要寫出是什麼錯
[...s.write, ...s.draw, ...s.places].forEach(x => assert.ok(s.by[x.by], '沒寫依據：' + (x.r || x.t)));
[...s.write, ...s.draw].filter(x => x.by === 'err').forEach(x => assert.ok(x.why, '踩過的錯要寫原因：' + x.r));
assert.ok(!words.includes('。') && !/\{\w+\}/.test(words), '有句號，或有沒換掉的 {}');
// 配色、尺寸跟畫圖程式一樣
assert.deepStrictEqual(raw.color.map(c => c[1]).sort(), Object.keys(A.COLOR).sort());
const size = k => A.SIZE[k].join(' × '), place = t => s.places.find(p => p.t === t).size;
assert.ok(place('網站').includes(size('web')) && place('網站').includes(size('cover')) && place('YouTube 圖文貼文').includes(size('social')));
const fm = /W = (\d+), H = (\d+)/.exec(fs.readFileSync(path.join(root, 'tool/film.js'), 'utf8'));  // 粉專發動畫（2026-12-30）
assert.ok(place('Facebook').includes(fm[1] + ' × ' + fm[2]));
// 規範列的版型就是程式有的版型，順序和示範圖一樣，題目類型用的圖都存在
const demo = A.load(A.DEMO), kinds = demo.map(p => p.kind);
assert.deepStrictEqual(s.charts.map(c => c.kind), kinds);
assert.deepStrictEqual(kinds.slice().sort(), Object.keys(A.KINDS).sort());
s.types.forEach(x => x.pics.forEach(k => assert.ok(A.KINDS[k], x.t + ' 用了沒有的版型：' + k)));
kinds.forEach((k, i) => assert.ok(fs.existsSync(path.join(root, 'notes/watch/pics', A.DEMO, 'social', (i + 1) + '.jpg')), k + ' 沒有示範圖'));
// 每一篇有圖的文章：檢查得過，文章用到的圖和畫的一樣多，字不會太小（32 是正方形底下的出處）
fs.readdirSync(path.join(root, 'notes/watch/pics')).forEach(id => {
  assert.deepStrictEqual(A.problems(id), [], id);
  const pages = A.load(id), art = P.articles(root, 0, true).find(a => a.id === id);
  if (art) assert.deepStrictEqual(art.blocks.filter(b => b.img).map(b => b.img), pages.map((p, i) => p.skip || !i ? '' : (i + 1) + '.webp').filter(Boolean), id);
  pages.filter(p => !p.skip).forEach((p, i) => [A.web(p), A.social(p)].forEach(v => [...v.replace(/<text transform[^>]*>/g, '').matchAll(/font-size="(\d+)/g)].forEach(m => assert.ok(+m[1] >= A.TYPE.min || +m[1] === 32, id + ' ' + (i + 1) + ' 字太小：' + m[1]))));
});
// 查證版的每一篇、範本都沒有句號（使用者 2026-12-28：「句號的問題還是有」）
P.articles(root, 0, true).filter(a => a.meta.style === 'research').forEach(a => assert.ok(![a.title, ...a.blocks.map(b => b.p || '')].join('').includes('。'), a.id + ' 有句號'));
for (const n of [3, 4]) assert.ok(!fs.readFileSync(path.join(root, 'routine/supply-example-' + n + '.md'), 'utf8').includes('。'), '範本有句號');
// 排程沒有人看著，該擋的要真的擋得下來
const bad = (o, re) => assert.ok(A.problems('QHU1URoa2JQ', [A.load(A.DEMO)[0], require('./supply_kinds')(A.KIT).page(Object.assign({ kind: 'row', title: ['測試'], items: [{ prop: 'dc', name: '名稱' }], src: '來源' }, o))]).some(x => re.test(x)), String(re));
bad({ title: ['用了 98765 度電'] }, /找不到：98765/); bad({ src: '' }, /沒有出處/); bad({ title: ['字'.repeat(40), '字'.repeat(40)] }, /字太多/); bad({ title: ['結束。'] }, /句號/);
bad({ items: [{ prop: 'dc', name: '這個名稱實在太長了放不下' }, { prop: 'dc', name: '這個名稱實在太長了放不下' }, { prop: 'dc', name: '短' }] }, /疊在一起|超出邊界/); bad({ title: ['這一行標題寫得太長了會超出畫面的邊界'] }, /超出邊界/); assert.ok(/壓到圖/.test(A.problems(A.DEMO, [require('./supply_kinds')(A.KIT).page({ kind: 'cover', title: ['一行', '第二行寫得太長會壓到圖'], main: 'dc', src: '示範' })]).join())); assert.ok(A.help().includes('gate') && A.help().includes('timeline'));
assert.throws(() => A.web(require('./supply_kinds')(A.KIT).page({ kind: 'row', title: ['x'], items: [{ prop: 'xx' }] })), /沒有這個道具/);
assert.throws(() => require('./supply_kinds')(A.KIT).page({ kind: 'xx' }), /沒有這個版型/);
console.log('供應鏈分析圖文規範測試通過');
