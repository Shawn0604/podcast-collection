// 後台選單檢查：node tool/test_admin_nav.js（2026-12-25，之前有 8 頁只能打網址才到得了，沒有人發現）
// 每一頁都要在選單的某一項裡、只出現一次，而且有名字；選單最多 8 項
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'admin', 'index.html'), 'utf8');
const grab = (name, end) => { const a = html.indexOf('const ' + name + ' = '); assert.ok(a > 0, '找不到 ' + name); return html.slice(a + name.length + 9, html.indexOf(end, a) + end.length - 1); };
const five = eval(grab('NAV_FIVE', ']]]];')), morning = eval(grab('NAV_MORNING', ']]]];')), names = eval('(' + grab('PAGE_NAME', '};') + ')');
const tabs = [...grab('TABS', '};').matchAll(/([a-z]+)\s*:/g)].map(m => m[1]);
const pages = [...five, ...morning].flatMap(g => g[2]).flatMap(e => e[1]);
assert.deepEqual(pages.slice().sort(), tabs.slice().sort(), '選單裡的頁面和 TABS 對不上（有頁面點不到，或重複）');
tabs.forEach(t => assert.ok(names[t], t + ' 沒有名字'));
assert.ok(five.flatMap(g => g[2]).length <= 8, '選單超過 8 項');
console.log('admin nav tests passed');
