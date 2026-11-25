// 英文版在哪個資料夾（使用者 2026-11-25：英文分亞洲、歐洲、美洲三個地區版）。
// - 地區版：issues/日期/en-asia、en-europe、en-americas（各自以當地為主，見 docs/english.md）
// - 舊的單一英文版：issues/日期/en（中文版的翻譯）。沒有地區版的日子照舊用
// 網站、PDF、分享圖用「預設版」：美洲版 → 舊的 en → 歐洲版 → 亞洲版（一天之中亞洲版最早寫好，美洲版最晚）。
// 每個地區版另外有自己的網頁 /en/issues/日期/<地區>/；/en/issues/日期/ 顯示預設版，並依瀏覽者的時區轉到他那一區（site/index.html）。
'use strict';
const fs = require('fs');
const path = require('path');

const REGIONS = ['asia', 'europe', 'americas'];
const DEFAULT_ORDER = ['en-americas', 'en', 'en-europe', 'en-asia'];
const has = (issueDir, sub) => fs.existsSync(path.join(issueDir, sub, 'sections.json'));

// 這一期有哪些地區版（照 REGIONS 的順序）
const regionsOf = issueDir => REGIONS.filter(r => has(issueDir, 'en-' + r));
// 預設版的資料夾名稱（en-americas、en…），沒有英文版回 ''
const defaultSub = issueDir => DEFAULT_ORDER.find(s => has(issueDir, s)) || '';
// 某個地區版的網頁路徑；舊的 en/ 沒有地區，就是 /en/issues/日期/
const regionPath = (date, region) => '/en/issues/' + date + '/' + (region ? region + '/' : '');

module.exports = { REGIONS, DEFAULT_ORDER, regionsOf, defaultSub, regionPath };
