// 招財貓頭像（使用者 2026-12-24：「telegram 也幫我變成跟助手一樣的貓咪頭像」）：直接拿後台助手的那隻（site/admin/bar.js 的 buddy），貓改了重跑一次就一樣
// 用法：node assets/assistant-avatar/cat.js（需要 playwright）→ cat.jpg，再到 GitHub Actions → health → avatar 選 cat
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const bar = fs.readFileSync(path.join(__dirname, '../../site/admin/bar.js'), 'utf8');
const src = bar.match(/let fkN = 0;\s*const buddy = [\s\S]*?<\/svg>'; \};/);
if (!src) throw new Error('bar.js 找不到 buddy');
const svg = new Function(src[0] + ' return buddy(640);')();
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 640, height: 640 } });
  // .fk-o＝查資料時張開的眼睛，頭像用平常笑著的樣子
  await p.setContent('<style>body{margin:0;background:#fff}svg{display:block}.fk-o{display:none}</style>' + svg);
  await p.screenshot({ path: path.join(__dirname, 'cat.jpg'), type: 'jpeg', quality: 92 });
  await b.close();
})();
