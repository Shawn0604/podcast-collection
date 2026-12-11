// 解說影片 v6：把 player.html 一格一格截圖，接上旁白，做成 MP4。
// 用法：node tool/explainer/render.js 稿子.json 工作資料夾 輸出.mp4 [--stills 1,5,12.5]
//   工作資料夾要先有 voice.py 產生的 voice.wav、timing.json。
//   --stills：只截指定秒數的畫面（PNG，存在工作資料夾/stills），給自我檢查用，不做影片。
// 需要 playwright-core、world-atlas、topojson-client、d3-geo（NODE_PATH 指到裝好的 node_modules）與 Chrome（環境變數 CHROME 指定路徑；預設找系統的 Chrome）、ffmpeg（環境變數 FFMPEG 或 PATH）。
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const FPS = Number(process.env.FPS || 30), W = 1080, H = 1920;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const c = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'];
  return c.find(p => fs.existsSync(p));
}

async function main() {
  const [scriptPath, work, outMp4] = process.argv.slice(2);
  if (!outMp4) throw new Error('用法：node tool/explainer/render.js 稿子.json 工作資料夾 輸出.mp4 [--stills 秒,秒]');
  const si = process.argv.indexOf('--stills');
  const stills = si > 0 ? process.argv[si + 1].split(',').map(Number) : null;
  const script = require('./maps').prepare(JSON.parse(fs.readFileSync(scriptPath, 'utf8')));
  const timing = JSON.parse(fs.readFileSync(path.join(work, 'timing.json'), 'utf8'));
  const browser = await chromium.launch({ executablePath: findChrome(), args: ['--hide-scrollbars', '--force-device-scale-factor=1'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(__dirname, 'player.html').replace(/\\/g, '/'));
  await page.evaluate(([s, t]) => window.init(s, t), [script, timing]);
  await page.evaluate(() => document.fonts.ready);
  const fit = await page.evaluate(() => window.__fit || []);
  if (fit.length) console.log('注意：這幾段內容太高，已等比縮小（段, 比例）：', JSON.stringify(fit));

  if (stills) {
    const dir = path.join(work, 'stills'); fs.mkdirSync(dir, { recursive: true });
    for (const t of stills) {
      await page.evaluate(x => window.render(x), t);
      await page.screenshot({ path: path.join(dir, `t${String(t).padStart(5, '0')}.png`) });
    }
    await browser.close();
    console.log('截圖', stills.length, '張 →', dir);
    return;
  }

  const n = Math.ceil(timing.total * FPS);
  const ff = spawn(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-i', path.join(work, 'voice.wav'),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-ac', '2', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', '-shortest', outMp4], { stdio: ['pipe', 'inherit', 'inherit'] });  // -ac 2：立體聲（2026-12-11 單聲道在部分播放器沒聲音）
  const done = new Promise((ok, bad) => ff.on('close', c => c ? bad(new Error('ffmpeg ' + c)) : ok()));
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await page.evaluate(x => window.render(x), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % (FPS * 10) === 0) console.log(`${(i / FPS).toFixed(0)} / ${timing.total.toFixed(0)} 秒（${((Date.now() - t0) / 1000).toFixed(0)}s）`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  console.log('完成', outMp4, timing.total.toFixed(1), '秒');
}
main().catch(e => { console.error(e); process.exit(1); });
