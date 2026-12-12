// FB 縮圖（使用者 2026-12-12 核可，學價值股雷達：問題型標題＋一個數字）：用 cover.html 截圖成 JPEG。
// 用法：node tool/explainer/cover.js 稿子.json 輸出資料夾
//   主影片 → 日期[-b]-cover.jpg（稿子的 thumb：[第一行, 問句, 數字那行]；舊稿子沒有 thumb 就用 cover＋cover_num）
//   精華   → 日期[-b]-cN-cover.jpg（讀同資料夾的 日期[-b]-clips.json，標題用那一場的 thumb；舊稿子用那段旁白的前兩句）
// short_post.js 發 Facebook 後把它上傳成影片縮圖；只當縮圖，不放進影片。做不出來不影響影片和發文。
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const c = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'];
  return c.find(p => fs.existsSync(p));
}

const md = d => { const [, m, dd] = String(d).split('-'); return Number(m) + '/' + Number(dd); };
const seedOf = s => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 233280, 7);
const clean = s => String(s || '').replace(/[，。；：、]$/, '').trim();

// 主影片的縮圖資料
function mainData(s) {
  let t = Array.isArray(s.thumb) && s.thumb.length >= 2 ? s.thumb : [(s.cover || [])[0], (s.cover || [])[1], s.cover_num];
  // 舊稿子（沒有 thumb）：cover_num 已經寫在標題裡就不再放一次
  if (!Array.isArray(s.thumb) && t[2] && (String(t[0]) + t[1]).replace(/\s/g, '').includes(String(t[2]).replace(/\s/g, ''))) t = [t[0], t[1], ''];
  const cat = String(s.series || '').split('｜')[0] || '新聞解說';
  return { l1: t[0], l2: t[1], sub: t[2] || '', dir: s.head_dir || s.thumb_dir || '', subdir: s.thumb_dir || '', tag: md(s.date) + (s.slot === 'b' ? ' 傍晚' : '') + '｜' + cat, foot: s.head || '', seed: seedOf(s.date + (s.slot || '')) };
}

// 精華的縮圖資料：那一場的 thumb（兩行短標題）；舊稿子沒有就用那段旁白的前兩句
function clipData(s, c) {
  const sc = (s.scenes || [])[c.scene] || {};
  const ls = Array.isArray(sc.thumb) && sc.thumb.length === 2 ? sc.thumb : (c.lines || []).map(clean).filter(Boolean);
  return { l1: ls[0] || c.title, l2: ls[1] || '', sub: '', dir: sc.thumb_dir || s.head_dir || s.thumb_dir || '', tag: md(s.date) + '｜精華', foot: s.head || '', seed: seedOf(s.date + (s.slot || '') + c.n) };
}

async function main() {
  const [scriptPath, out] = process.argv.slice(2);
  if (!out) throw new Error('用法：node tool/explainer/cover.js 稿子.json 輸出資料夾');
  const s = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
  const base = s.date + (s.slot === 'b' ? '-b' : '');
  const jobs = [[base + '-cover.jpg', mainData(s)]];
  const cj = path.join(out, base + '-clips.json');
  if (fs.existsSync(cj)) for (const c of JSON.parse(fs.readFileSync(cj, 'utf8')).clips || []) jobs.push([base + '-c' + c.n + '-cover.jpg', clipData(s, c)]);
  const browser = await chromium.launch({ executablePath: findChrome(), args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const [name, d] of jobs) {
    await page.goto('file://' + path.resolve(__dirname, 'cover.html').replace(/\\/g, '/'));
    await page.evaluate(x => window.init(x), d);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 88 });
    console.log('縮圖：' + name + '　' + [d.l1, d.l2, d.sub].filter(Boolean).join('／'));
  }
  await browser.close();
}

if (require.main === module) main().catch(e => { console.error('縮圖沒做成（影片照常）：' + e.message); process.exit(1); });
module.exports = { mainData, clipData };
