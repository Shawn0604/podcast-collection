#!/usr/bin/env node
// 節日賀圖：真實照片加字和「5′ 早上五分鐘」，1080×1350，和 2027 元旦那張同一個版型
// 用法：node tool/greeting_image.js 照片.jpg 輸出.jpg --title 新年快樂 [--top 2027] [--x 50] [--y 50] [--brand 早上五分鐘]
//   --x、--y：照片裁切時留哪裡（0–100）。做完一定要打開來看：字壓到臉、下面不夠暗就換 --y 或換照片
// 需要 playwright（或 playwright-core）和 Chrome（環境變數 CHROME 可以指定路徑）；雲端 Claude 的環境都有
'use strict';
const fs = require('fs'), path = require('path');
const pw = () => { for (const n of [process.env.PLAYWRIGHT_CORE, 'playwright-core', 'playwright', path.join(__dirname, 'explainer/node_modules/playwright-core')]) if (n) try { return require(n); } catch (e) { /* 換下一個 */ } throw new Error('找不到 playwright，先在 tool/explainer 跑 npm install'); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const uri = f => 'data:image/' + (/png$/i.test(f) ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64');
function html(photo, o) {
  const n = [...o.title].length, latin = /^[\x00-\x7f]+$/.test(o.title), size = latin ? Math.min(150, Math.round(1700 / n)) : Math.min(180, Math.round(860 / n));
  return `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;overflow:hidden;position:relative;background:#000;color:#fff;text-align:center}
.p{position:absolute;inset:0;background:url(${uri(photo)}) ${o.x}% ${o.y}%/cover}.g{position:absolute;inset:0;background:linear-gradient(to bottom,transparent 52%,rgba(0,0,0,.55) 72%,rgba(0,0,0,.86) 100%)}
.t{position:absolute;left:0;right:0;bottom:38px}.y{font:500 50px 'Noto Serif CJK TC','Noto Serif TC',serif;letter-spacing:.42em;padding-left:.42em}
h1{font:900 ${size}px/1.2 'Noto Serif CJK TC','Noto Serif TC',serif;letter-spacing:.03em;margin:10px 0 26px}
.b{display:flex;gap:16px;align-items:center;justify-content:center;font:500 34px 'Noto Sans CJK TC','Noto Sans TC',sans-serif;letter-spacing:.14em}.b img{width:60px;height:60px;border-radius:12px}</style>
<div class="p"></div><div class="g"></div><div class="t">${o.top ? '<div class="y">' + esc(o.top) + '</div>' : ''}<h1>${esc(o.title)}</h1><div class="b"><img src="${uri(o.icon)}">${esc(o.brand)}</div></div>`;
}
async function main(a) {
  const get = (k, d) => { const i = a.indexOf('--' + k); return i > 0 ? a[i + 1] : d; }, [photo, out] = a, title = get('title');
  if (!photo || !out || !title) throw new Error('用法：node tool/greeting_image.js 照片.jpg 輸出.jpg --title 新年快樂 [--top 2027] [--x 50] [--y 50]');
  const exe = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && fs.existsSync(p));
  const b = await pw().chromium.launch({ executablePath: exe }), p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.setContent(html(photo, { title, top: get('top', ''), x: Number(get('x', 50)), y: Number(get('y', 50)), brand: get('brand', '早上五分鐘'), icon: path.join(__dirname, '../site/icons/android-chrome-192.png') }), { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out, type: 'jpeg', quality: 82 });
  await b.close();
  console.log(out + '（' + Math.round(fs.statSync(out).size / 1024) + ' KB）');
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { html };
