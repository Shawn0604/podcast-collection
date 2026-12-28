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
assert.ok(place('網站').includes(size('web')) && place('網站').includes(size('cover')) && place('Facebook').includes(size('social')));
// 範本那篇：每一種圖都有，文章用到的圖和正方形的數量一樣，YouTube 一篇最多 10 張
const ID = s.sample.id, dir = path.join(root, 'notes/watch/pics', ID), pages = require(path.join(dir, 'draw.js'))(A.KIT);
const art = P.articles(root, 0, true).find(a => a.id === ID), used = art.blocks.filter(b => b.img).map(b => b.img);
assert.deepStrictEqual(used, pages.slice(1).map((p, i) => (i + 2) + '.webp'));
assert.deepStrictEqual(s.charts.map(c => c.n), pages.map((p, i) => i + 1));
assert.ok(pages.length <= 10 && place('Facebook').includes('一篇放 ' + pages.length + ' 張') && art.slot === s.sample.slot);
pages.forEach((p, i) => { assert.ok(p.src && p.title.length <= 2, (i + 1) + ' 缺出處或標題太多行'); assert.ok(fs.existsSync(path.join(dir, 'social', (i + 1) + '.jpg'))); });
// 字不能比規定的小（32 是正方形底下的出處）
pages.forEach((p, i) => [A.web(p), A.social(p)].forEach(v => [...v.replace(/<text transform[^>]*>/g, '').matchAll(/font-size="(\d+)/g)].forEach(m => assert.ok(+m[1] >= A.TYPE.min || +m[1] === 32, (i + 1) + ' 字太小：' + m[1]))));
console.log('供應鏈分析圖文規範測試通過');
