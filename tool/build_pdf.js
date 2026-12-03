// 部署網站時執行（.github/workflows/site.yml）：node tool/build_pdf.js _site
// 每一期做一份手機尺寸的 PDF：_site/issues/日期/fiveminute-日期.pdf（方便用 LINE 傳給不用 Email 的家人）。
// 內容和網頁版相同（同一份 sections.json），版面由 tool/pdf_layout.js 另外排：首頁是今日主題、3 件事、市場數字，
// 內頁每則標出來源、發布日與「媒體報導・官方未證實」，同一事件的 Podcast 併在新聞下面（2026-11-14 起）。
// 新版型做不出來的那一期，退回舊做法（把 Email 的版面直接印成 PDF），不會沒有 PDF。
// 用 Chrome 的「列印成 PDF」：GitHub Actions 的 ubuntu 有 google-chrome；本機可以用環境變數 CHROME 指定路徑。
// 中文字型要先裝好（site.yml 裝 fonts-noto-cjk）。某一期做不成就跳過，tool/build_site.js 看到檔案才放下載按鈕。
// 有英文版的那幾期另外做 _site/en/issues/日期/fiveminute-日期-en.pdf。
// 做過的存起來（2026-12-04，GitHub 執行時間快用完）：環境變數 PDF_CACHE 是快取資料夾（site.yml 用 actions/cache 帶到下一次），
// 檔名＝這份 PDF 的 HTML 內容的雜湊；HTML 一樣就直接拿上次的 PDF，不用再開 Chrome。有新做的才寫 PDF_CACHE/.changed，site.yml 看到才存新快取
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { assemble, KEYS } = require('./send_mail');
const EN_ED = require('./en_edition');
const { pdfPage } = require('./pdf_layout');

const OUT = process.argv[2] || '_site';
const FIRST_ISSUE = '2026-11-07'; // 和 tool/build_site.js 一致
const MAX = 60;                    // 只做最近 60 期，部署才不會越來越慢
const CHROME = process.env.CHROME || 'google-chrome';
const ROOT = path.join(__dirname, '..');
const dir = path.join(ROOT, 'issues');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-pdf-'));
const CACHE = process.env.PDF_CACHE ? path.resolve(process.env.PDF_CACHE) : null;
const CACHE_VER = '1';  // 改了 Chrome 參數、字型這類 HTML 看不出來的東西時加 1，舊的 PDF 就不會再被拿來用
if (CACHE) fs.mkdirSync(CACHE, { recursive: true });
const used = new Set();
let made = 0, reused = 0;

const page = (date, html, en) => `<!doctype html><html lang="${en ? 'en' : 'zh-Hant'}"><head><meta charset="utf-8"><title>${en ? 'FiveMinute Daily' : '早上五分鐘'} ${date}</title>
<style>
@page { size: 120mm 213mm; margin: 9mm 8mm; }            /* 手機螢幕的比例，打開不用放大 */
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: #fff; font-family: 'Noto Sans CJK TC', 'Microsoft JhengHei', 'PingFang TC', sans-serif; }
body > div > div, table { break-inside: avoid; }          /* 一則新聞、一張表不要被切成兩頁 */
div[style*="border-bottom:2px"] { break-after: avoid; }   /* 區塊標題跟著下面的內容換頁 */
</style></head><body>${html}</body></html>`;

const dates = fs.readdirSync(dir)
  .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= FIRST_ISSUE && fs.existsSync(path.join(dir, d, 'sections.json')))
  .sort().reverse().slice(0, MAX);

let ok = 0;
const jobs = [];
for (const d of dates) {
  jobs.push({ d, en: false });
  // 英文 PDF 用預設版（美洲版，沒有就舊的 en/，見 tool/en_edition.js）
  const enSub = EN_ED.defaultSub(path.join(dir, d));
  if (enSub) jobs.push({ d, en: true, enSub });
}
for (const { d, en, enSub } of jobs) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dir, d, en ? enSub : '', 'sections.json'), 'utf8'));
    const src = path.join(tmp, d + (en ? '-en' : '') + '.html');
    const side = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); } catch (e) { return null; } };
    let html;
    try { html = pdfPage(j, { lang: en ? 'en' : 'zh', summary: side((en ? enSub + '/' : '') + 'summary.json'), sources: side(en && enSub !== 'en' ? enSub + '/sources.json' : 'sources.json') }); }
    catch (e) { console.log('新版型做不出來，改用 Email 版面：' + d + '（' + e.message + '）'); html = page(d, assemble(j, KEYS, '', { web: true, lang: en ? 'en' : 'zh' }).html, en); }
    fs.writeFileSync(src, html);
    const out = path.join(OUT, en ? 'en' : '', 'issues', d);
    fs.mkdirSync(out, { recursive: true });
    const pdf = path.resolve(out, 'fiveminute-' + d + (en ? '-en' : '') + '.pdf');
    const key = CACHE ? require('crypto').createHash('sha1').update(CACHE_VER + '|' + html).digest('hex') + '.pdf' : '';
    if (key) used.add(key);
    if (key && fs.existsSync(path.join(CACHE, key)) && fs.statSync(path.join(CACHE, key)).size >= 5000) { fs.copyFileSync(path.join(CACHE, key), pdf); ok++; reused++; continue; }
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer',
      '--user-data-dir=' + path.join(tmp, 'profile'), '--virtual-time-budget=8000',
      '--print-to-pdf=' + pdf, 'file://' + (src.startsWith('/') ? '' : '/') + src.replace(/\\/g, '/')],
      { stdio: 'ignore', timeout: 60000 });
    if (!fs.existsSync(pdf) || fs.statSync(pdf).size < 5000) throw new Error('沒有產生 PDF');
    ok++; made++;
    if (key) fs.copyFileSync(pdf, path.join(CACHE, key));
  } catch (e) {
    console.log('PDF 沒做成：' + d + (en ? ' 英文版' : '') + '（' + e.message + '）');
  }
}
// 快取只留這次用到的（舊期數、改過的舊版拿掉，快取才不會一直變大）
if (CACHE) {
  let gone = 0;
  fs.readdirSync(CACHE).filter(f => f.endsWith('.pdf') && !used.has(f)).forEach(f => { fs.unlinkSync(path.join(CACHE, f)); gone++; });
  if (made || gone) fs.writeFileSync(path.join(CACHE, '.changed'), String(made + gone));
}
console.log('PDF：' + ok + '/' + jobs.length + ' 份' + (CACHE ? '（新做 ' + made + '、沿用 ' + reused + '）' : ''));
