// 部署網站時執行（.github/workflows/site.yml）：node tool/build_site.js _site
// - 每一期做成靜態網頁 _site/issues/日期/index.html：一點就開、Google 收錄得到、分享時有自己的標題和摘要。
//   內容和信件相同（用 tool/send_mail.js 的 assemble，只放 core 區塊），外框是 site/index.html；頁面下方有上一期／下一期。
//   _site/issues/日期/og.png（tool/og_image.py 先做好）存在時，當作分享預覽圖。
//   _site/issues/日期/fiveminute-日期.pdf（tool/build_pdf.js 先做好）存在時，頁面上放「下載 PDF」。
// - _site/issues/日期/issue.json：首頁的 ?issue=日期 舊網址用來判斷有沒有靜態頁，有就轉過去。
// - 名詞解釋 /learn/ 與節目頁 /podcasts/（中英文）：tool/seo_pages.js 做內容，這裡套上外框、寫進 sitemap.xml。
// - _site/latest.json（首頁「今天這期」）、_site/archive.json（過去各期）、_site/sitemap.xml、_site/news-sitemap.xml（Google 新聞，最近 2 天）、_site/robots.txt。
'use strict';
const fs = require('fs');
const path = require('path');
const { assemble, KEYS } = require('./send_mail');
const { webIssue, WEB_CLASSES } = require('./pdf_layout');
const buildSeoPages = require('./seo_pages');
const buildShortPages = require('./short_pages');
const EN_ED = require('./en_edition');
// 單期網頁的內容：和 PDF 同一套版面（今日主題、3 件事、市場數字、每則的來源標示）。做不出來就退回 Email 的版面
const issueHtml = (d, j, s, lang) => {
  try {
    const sf = path.join(ROOT, 'issues', d, 'sources.json');
    return webIssue(j, { lang, summary: s, sources: fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null });
  } catch (e) { console.log('新版面做不出來，改用 Email 版面：' + d + '（' + e.message + '）'); return assemble(j, KEYS, '', { web: true, lang }).html; }
};
// summary.json 的 headline 會出現在首頁預覽、分享預覽和搜尋結果：內部備註或沒查證的說法不能放上去
const UNVERIFIED = /(還沒|尚未|未經|未能|無法)(查證|證實|確認)|未證實|unverified|not (yet )?(been )?(verified|confirmed)|could(n't| not) (verify|confirm)/i;
const publicHeadline = h => (h && !UNVERIFIED.test(h) && String(h).length <= 90 ? h : '');
// 首頁「最新一期」只需要這幾個欄位；summary.json 的 notes、dropped 是內部紀錄，不放到網站上
// 則數自己數（和單期頁、信件一樣只算新聞與 Podcast），不用 summary.json 的 items：routine 有時把 3 件事和行事曆也算進去
const countItems = j => ['macro', 'tw', 'ai', 'podcasts'].reduce((n, k) => n + ((((j.sections || {})[k] || {}).html || '').match(/<a\s[^>]*font-size:16px[^>]*>/g) || []).length, 0);
const publicSummary = (s, j) => ({ date: s.date, subject: s.subject, headline: publicHeadline(s.headline), takeaways: s.takeaways || [], items: countItems(j) });

const OUT = process.argv[2] || '_site';
const SITE = 'https://fiveminute.today';
const FIRST_ISSUE = '2026-11-07'; // 和 apps-script/Code.gs 的 FIRST_ISSUE 一致
const ROOT = path.join(__dirname, '..');
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c'); // 放進 <script> 裡也安全

const tpl = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
// 樣式撞名檢查：單期版面（tool/pdf_layout.js，放在 .paper 裡）和網站外框用到同一個 class 名稱時，外框的樣式會套到內文上。
// 2026-11-16 就是 .cal（往期內容的日期方塊）套到「接下來要看」的每一列，整段文字疊在一起。撞名就停止部署
{
  const selectors = ((tpl.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^{}]*\}/g, '{}').split(/[{},]/).map(x => x.trim());
  const clash = WEB_CLASSES.filter(c => selectors.some(x => x.indexOf('.' + c) === 0 && !/[\w-]/.test(x.charAt(c.length + 1))));
  if (clash.length) throw new Error('site/index.html 的樣式和單期版面（tool/pdf_layout.js）撞名：' + clash.map(c => '.' + c).join('、') + '，請把網站這邊的 class 改名');
}
const dir = path.join(ROOT, 'issues');
const issues = fs.readdirSync(dir)
  .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= FIRST_ISSUE && fs.existsSync(path.join(dir, d, 'sections.json')))
  .sort().reverse() // 新的在前
  .map(d => {
    const j = JSON.parse(fs.readFileSync(path.join(dir, d, 'sections.json'), 'utf8'));
    const sf = path.join(dir, d, 'summary.json');
    const s = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : {};
    const title = String(j.subject || d).replace(/^📬\s*/, '');
    return { date: d, j, s, title, desc: publicHeadline(s.headline) || (s.takeaways || []).join(' ') || title };
  });

const meta = (page, re, tag) => page.replace(re, () => tag);
// 搜尋結果上的標題（<title>）：搜尋的人會打「台股」「日期」，所以放完整日期和主題詞；分享預覽（og:title）維持信件主旨
// 中文：2026/11/21 台股財經早報：台股跌 2,393 點…｜早上五分鐘（週日：一週財經回顧）
// 英文：Taiwan Market Brief, Nov 21, 2026: Taiwan stocks drop…｜FiveMinute Daily（週日：Taiwan Markets Week in Review）；地區版是 Asia／Europe／US Market Brief
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const bareTitle = t => String(t).replace(/^(本週精選\s*)?\d+\/\d+｜/, '').replace(/^(Week in review|[A-Z][a-z]{2} \d{1,2})\s*\|\s*/, '');
const seoTitle = (it, en) => {
  const [y, m, d] = it.date.split('-').map(Number), week = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
  // 英文地區版依地區（使用者 2026-11-25）；舊的單一英文版照舊是 Taiwan
  const place = { asia: 'Asia', europe: 'Europe', americas: 'US' }[it.region] || 'Taiwan';
  return en ? (week ? place + ' Markets Week in Review, ' : place + ' Market Brief, ') + MON3[m - 1] + ' ' + d + ', ' + y + ': ' + bareTitle(it.title) + ' | FiveMinute Daily'
    : y + '/' + m + '/' + d + ' ' + (week ? '一週財經回顧' : '台股財經早報') + '：' + bareTitle(it.title) + '｜早上五分鐘';
};
issues.forEach((it, i) => {
  const d = it.date, url = SITE + '/issues/' + d + '/';
  const html = issueHtml(d, it.j, it.s, 'zh');
  const near = x => x ? { date: x.date, title: x.title } : null;
  const pdf = fs.existsSync(path.join(OUT, 'issues', d, 'fiveminute-' + d + '.pdf')) ? '/issues/' + d + '/fiveminute-' + d + '.pdf' : '';
  // en：這一期有英文版（右上角的語言切換直接連到那一期的英文版）
  const hasEn = !!EN_ED.defaultSub(path.join(dir, d));
  const data = { date: d, title: it.title, seoTitle: seoTitle(it), html, newer: near(issues[i - 1]), older: near(issues[i + 1]), pdf, en: hasEn };
  const og = fs.existsSync(path.join(OUT, 'issues', d, 'og.png')) ? url + 'og.png' : SITE + '/icons/social-green-1024.png';

  let page = tpl;
  page = meta(page, /<title>[^<]*<\/title>/, '<title>' + esc(seoTitle(it)) + '</title>\n<link rel="canonical" href="' + url + '">\n<meta property="og:url" content="' + url + '">');
  page = meta(page, /<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(it.desc) + '">');
  page = meta(page, /<link rel="alternate" hreflang="zh-Hant" href="[^"]*">\n<link rel="alternate" hreflang="en" href="[^"]*">/, hasEn
    ? '<link rel="alternate" hreflang="zh-Hant" href="' + url + '">\n<link rel="alternate" hreflang="en" href="' + SITE + '/en/issues/' + d + '/">' : '');
  page = meta(page, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(it.title) + '">');
  page = meta(page, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(it.desc) + '">');
  page = meta(page, /<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="article">');
  page = meta(page, /<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + og + '">');
  // 結構化資料：讓 Google 知道這是一篇有日期、標題、圖片的文章
  const ld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', inLanguage: 'zh-Hant',
    headline: it.title, description: it.desc, image: [og], url, mainEntityOfPage: url,
    datePublished: d + 'T08:40:00+08:00',
    author: { '@type': 'Organization', name: '早上五分鐘', url: SITE + '/' },
    publisher: { '@type': 'Organization', name: '早上五分鐘', logo: { '@type': 'ImageObject', url: SITE + '/icons/android-chrome-512.png' } },
  };
  page = page.replace('</head>', () => '<script type="application/ld+json">' + json(ld) + '</script>\n</head>');
  // 畫面先放好內容（沒跑 JS 也看得到），JS 載入後用同樣的資料重畫一次並綁上按鈕
  page = meta(page, /<main class="wrap" id="view">[\s\S]*?<\/main>/, '<main class="wrap" id="view"><div class="narrow" style="padding-top:28px"><div class="glass reader"><div class="paper">' + html + '</div></div></div></main>');
  page = page.replace('<script>\nconst APP', () => '<script>window.__ISSUE = ' + json(data) + ';</script>\n<script>\nconst APP');
  if (!page.includes('window.__ISSUE') || !page.includes('og:url')) throw new Error('index.html 的版型變了，build_site.js 找不到要替換的地方');
  fs.mkdirSync(path.join(OUT, 'issues', d), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'issues', d, 'index.html'), page);
  fs.writeFileSync(path.join(OUT, 'issues', d, 'issue.json'), JSON.stringify({ date: d, title: it.title }));
});

// ===== 英文版：/en/、/en/issues/（過去各期）、/en/issues/日期/ =====
// 和中文網站是同一份 site/index.html（外觀、流程一樣）。這裡只把 <html lang>、<head>、刊頭換成英文；
// 頁面裡的字由 index.html 依網址（/en/）自己換。英文信的「Read on the web」帶 ?v=閱讀碼：顯示這個人的版本。
const swap = (page, a, b) => { if (!page.includes(a)) throw new Error('index.html 的版型變了，英文版找不到：' + a.slice(0, 60)); return page.split(a).join(b); };
const GLOBE = (tpl.match(/<a class="lang"[^>]*>(<svg[\s\S]*?<\/svg>)EN<\/a>/) || [])[1] || '';
let enTpl = tpl;
enTpl = swap(enTpl, '<html lang="zh-Hant">', '<html lang="en">');
enTpl = meta(enTpl, /<title>[^<]*<\/title>/, '<title>FiveMinute Daily | Markets, chips and AI from Taipei, in five minutes</title>');
enTpl = meta(enTpl, /<meta name="description" content="[^"]*">/, '<meta name="description" content="A free daily email in three regional editions (Asia, Europe, the Americas): markets, rates, chips and AI in plain English, with what each story means for you.">');
enTpl = meta(enTpl, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="FiveMinute Daily">');
enTpl = meta(enTpl, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="A free daily email in three regional editions: markets, rates, chips and AI in plain English.">');
enTpl = swap(enTpl, '<a class="logo" href="/"><img src="/icons/favicon.svg" alt="">早上五分鐘</a>', '<a class="logo" href="/en/"><img src="/icons/favicon.svg" alt="">FiveMinute Daily</a>');
enTpl = swap(enTpl, '<a class="tab hide-s" href="/#how">訂閱方式</a>', '<a class="tab hide-s" href="/en/#how">How it works</a>');
enTpl = swap(enTpl, '<a class="tab" href="/?archive" id="navarch">往期內容</a>', '<a class="tab" href="/en/issues/" id="navarch">Past issues</a>');
enTpl = swap(enTpl, '<a class="tab" href="/videos/" id="navvid">影片</a>', '<a class="tab" href="/en/videos/" id="navvid">Videos</a>');
enTpl = swap(enTpl, '<a class="tab" href="/supply/" id="navsup">供應鏈分析</a>\n    ', '');  // 供應鏈分析只有中文
enTpl = swap(enTpl, '<a class="tab" href="/companies/" id="navco">看懂公司</a>', '<a class="tab" href="/en/companies/" id="navco">Companies</a>');
enTpl = swap(enTpl, '<a class="tab hide-s" href="/?me" id="navme">登入</a>', '<a class="tab hide-s" href="/en/?me" id="navme">Sign in</a>');
enTpl = meta(enTpl, /<a class="lang"[^>]*>[\s\S]*?EN<\/a>/, '<a class="lang" href="/" id="navlang" hreflang="zh-Hant" lang="zh-Hant" title="中文版" aria-label="中文版">' + GLOBE + '中文</a>');
enTpl = swap(enTpl, '<a class="btn primary small" href="/#start" id="navcta">免費訂閱</a>', '<a class="btn primary small" href="/en/#start" id="navcta">Subscribe</a>');
enTpl = meta(enTpl, /<div class="langhint" id="langhint"[\s\S]*?<\/div><\/div>/, '<div class="langhint" id="langhint" hidden lang="zh-Hant"><div><span>習慣看中文？有中文版 <a href="/" id="langhintgo">早上五分鐘</a>，以台灣為主</span><button type="button" id="langhintx" aria-label="關閉">×</button></div></div>');
enTpl = swap(enTpl, '請開啟 JavaScript 以完成訂閱', 'Please turn on JavaScript to subscribe.');
enTpl = swap(enTpl, '<link rel="alternate" type="application/rss+xml" title="早上五分鐘" href="https://fiveminute.today/rss.xml">', '<link rel="alternate" type="application/rss+xml" title="FiveMinute Daily" href="https://fiveminute.today/en/rss.xml">');
if (/[一-鿿]/.test(((enTpl.match(/<header class="nav">[\s\S]*?<\/header>/) || [''])[0]).replace(/>中文<|title="中文版"|aria-label="中文版"/g, ''))) throw new Error('英文版的刊頭還有中文');

// 名詞解釋、節目頁這類一般頁面：內容直接寫進 <main>（index.html 的 renderPage 只補上訂閱框與頁尾），window.__PAGE 帶另一種語言的網址
const pageBody = (p, o) => {
  p = meta(p, /<main class="wrap" id="view">[\s\S]*?<\/main>/, '<main class="wrap" id="view"><div class="narrow" id="pg">' + o.html + '</div></main>');
  p = p.replace('<script>\nconst APP', () => '<script>window.__PAGE = ' + json(o.page) + ';</script>\n<script>\nconst APP');
  if (!p.includes('window.__PAGE') || !p.includes('id="pg"')) throw new Error('index.html 的版型變了，build_site.js 放不進一般頁面');
  return p;
};
// 英文版：預設版（美洲版，沒有就舊的 en/、歐洲、亞洲版，見 tool/en_edition.js）放 /en/issues/日期/；
// 每個地區版另外放 /en/issues/日期/<地區>/，頁面帶 regions（各地區版的網址），index.html 依瀏覽者的時區轉到他那一區
const enRead = (d, sub) => {
  const j = JSON.parse(fs.readFileSync(path.join(dir, d, sub, 'sections.json'), 'utf8'));
  const sf = path.join(dir, d, sub, 'summary.json');
  const s = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : {};
  const title = String(j.subject || d).replace(/^📬\s*/, '');
  return { j, s, title, desc: s.headline || (s.takeaways || []).join(' ') || title };
};
const enIssues = issues.filter(x => EN_ED.defaultSub(path.join(dir, x.date))).map(x => {
  const sub = EN_ED.defaultSub(path.join(dir, x.date));
  const regions = EN_ED.regionsOf(path.join(dir, x.date));
  return Object.assign({ date: x.date, sub, region: sub.indexOf('en-') === 0 ? sub.slice(3) : '', regions }, enRead(x.date, sub));
});
const enPage = (o) => {
  let p = enTpl;
  if (o.title) p = meta(p, /<title>[^<]*<\/title>/, '<title>' + esc(o.title) + '</title>');
  p = p.replace('</title>', () => '</title>\n<link rel="canonical" href="' + o.url + '">\n<meta property="og:url" content="' + o.url + '">');
  if (o.desc) p = meta(p, /<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(o.desc) + '">');
  if (o.ogTitle) p = meta(p, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(o.ogTitle) + '">');
  if (o.desc) p = meta(p, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(o.desc) + '">');
  if (o.og) p = meta(p, /<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + o.og + '">');
  p = meta(p, /<link rel="alternate" hreflang="zh-Hant" href="[^"]*">\n<link rel="alternate" hreflang="en" href="[^"]*">/,
    o.zhUrl ? '<link rel="alternate" hreflang="zh-Hant" href="' + o.zhUrl + '">\n<link rel="alternate" hreflang="en" href="' + o.url + '">' : '');
  if (o.ld) {
    p = meta(p, /<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="article">');
    p = p.replace('</head>', () => '<script type="application/ld+json">' + json(o.ld) + '</script>\n</head>');
  }
  if (o.page) p = pageBody(p, o);
  else if (o.html) p = meta(p, /<main class="wrap" id="view">[\s\S]*?<\/main>/, '<main class="wrap" id="view"><div class="narrow" style="padding-top:28px"><div class="glass reader"><div class="paper">' + o.html + '</div></div></div></main>');
  if (o.data) p = p.replace('<script>\nconst APP', () => '<script>window.__ISSUE = ' + json(o.data) + ';</script>\n<script>\nconst APP');
  return p;
};
fs.mkdirSync(path.join(OUT, 'en', 'issues'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'en', 'index.html'), enPage({ url: SITE + '/en/', zhUrl: SITE + '/' }));
fs.writeFileSync(path.join(OUT, 'en', 'issues', 'index.html'), enPage({ title: 'Past issues | FiveMinute Daily', url: SITE + '/en/issues/', zhUrl: SITE + '/?archive' }));
// regions：那一天有哪幾個英文地區版（後台「今天」的英文版方塊看這個）
fs.writeFileSync(path.join(OUT, 'en', 'archive.json'), JSON.stringify({ ok: true, items: enIssues.map(x => ({ date: x.date, title: x.title, regions: x.regions })) }));
if (enIssues.length) fs.writeFileSync(path.join(OUT, 'en', 'latest.json'), JSON.stringify(Object.assign(publicSummary(Object.assign({ date: enIssues[0].date, subject: enIssues[0].j.subject }, enIssues[0].s), enIssues[0].j), { regions: enIssues[0].regions })));
enIssues.forEach((it, i) => {
  const d = it.date, url = SITE + '/en/issues/' + d + '/';
  const html = issueHtml(d, it.j, it.s, 'en');
  const near = x => x ? { date: x.date, title: x.title } : null;
  const pdf = fs.existsSync(path.join(OUT, 'en', 'issues', d, 'fiveminute-' + d + '-en.pdf')) ? '/en/issues/' + d + '/fiveminute-' + d + '-en.pdf' : '';
  const og = fs.existsSync(path.join(OUT, 'en', 'issues', d, 'og.png')) ? url + 'og.png' : SITE + '/icons/social-green-1024.png';
  const ld = { '@context': 'https://schema.org', '@type': 'NewsArticle', inLanguage: 'en', headline: it.title, description: it.desc, image: [og], url, mainEntityOfPage: url,
    datePublished: d + 'T09:20:00+08:00',
    author: { '@type': 'Organization', name: 'FiveMinute Daily', url: SITE + '/en/' },
    publisher: { '@type': 'Organization', name: 'FiveMinute Daily', logo: { '@type': 'ImageObject', url: SITE + '/icons/android-chrome-512.png' } } };
  const regions = {};
  for (const r of it.regions) regions[r] = EN_ED.regionPath(d, r);
  const data = { date: d, title: it.title, seoTitle: seoTitle(it, true), html, newer: near(enIssues[i - 1]), older: near(enIssues[i + 1]), pdf, zh: true,
    regions: it.regions.length ? regions : null, region: it.region, home: true };
  fs.mkdirSync(path.join(OUT, 'en', 'issues', d), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'en', 'issues', d, 'index.html'),
    enPage({ title: seoTitle(it, true), ogTitle: it.title, desc: it.desc, url, zhUrl: SITE + '/issues/' + d + '/', og, ld, html, data }));
  fs.writeFileSync(path.join(OUT, 'en', 'issues', d, 'issue.json'), JSON.stringify({ date: d, title: it.title }));
  // 地區版：每一版自己的網頁 /en/issues/日期/<地區>/（信裡「Read on the web」連這裡）
  for (const r of it.regions) {
    const e = Object.assign({ date: d, region: r }, enRead(d, 'en-' + r)), ru = SITE + EN_ED.regionPath(d, r);
    const rld = Object.assign({}, ld, { headline: e.title, description: e.desc, url: ru, mainEntityOfPage: ru });
    const rdata = Object.assign({}, data, { title: e.title, seoTitle: seoTitle(e, true), html: issueHtml(d, e.j, e.s, 'en'), region: r, home: false });
    fs.mkdirSync(path.join(OUT, 'en', 'issues', d, r), { recursive: true });
    fs.writeFileSync(path.join(OUT, 'en', 'issues', d, r, 'index.html'),
      enPage({ title: seoTitle(e, true), ogTitle: e.title, desc: e.desc, url: ru, zhUrl: SITE + '/issues/' + d + '/', og, ld: rld, html: rdata.html, data: rdata }));
  }
});

const latest = issues.find(x => x.s.date);
if (latest) fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify(publicSummary(latest.s, latest.j)));

// 首頁、關於、隱私權：各自一個檔案，寫明正式網址（canonical）。
// 有了 404.html，Cloudflare Pages 對不存在的網址才會回 404（以前一律回首頁、狀態碼 200，搜尋引擎會收錄到空頁）；
// 所以 /about、/privacy 也要有自己的檔案，不能再靠「不認得的網址都送首頁」。
const canon = (page, u) => page.replace('</title>', () => '</title>\n<link rel="canonical" href="' + SITE + u + '">\n<meta property="og:url" content="' + SITE + u + '">');
const titled = (page, t) => meta(page, /<title>[^<]*<\/title>/, '<title>' + esc(t) + '</title>');
for (const [slug, t] of [['about', '關於早上五分鐘'], ['privacy', '隱私權｜早上五分鐘'], ['method', '我們怎麼挑新聞、怎麼查證｜早上五分鐘']]) {
  fs.mkdirSync(path.join(OUT, slug), { recursive: true });
  fs.writeFileSync(path.join(OUT, slug, 'index.html'), canon(titled(tpl, t), '/' + slug + '/'));
}
fs.writeFileSync(path.join(OUT, '404.html'), titled(tpl, '找不到頁面｜早上五分鐘')
  .replace('</title>', () => '</title>\n<meta name="robots" content="noindex">')
  .replace('<script>\nconst APP', () => '<script>window.__NOTFOUND = true;</script>\n<script>\nconst APP'));
if (!fs.readFileSync(path.join(OUT, '404.html'), 'utf8').includes('__NOTFOUND')) throw new Error('index.html 的版型變了，404.html 沒有放進 __NOTFOUND');
// 英文的 404：Cloudflare Pages 對 /en/ 底下不存在的網址會先找 /en/404.html，沒有才用 /404.html（中文外框）
fs.writeFileSync(path.join(OUT, 'en', '404.html'), meta(enTpl, /<title>[^<]*<\/title>/, '<title>Page not found | FiveMinute Daily</title>')
  .replace('</title>', () => '</title>\n<meta name="robots" content="noindex">')
  .replace('<script>\nconst APP', () => '<script>window.__NOTFOUND = true;</script>\n<script>\nconst APP'));
fs.writeFileSync(path.join(OUT, 'index.html'), canon(tpl, '/'));
fs.writeFileSync(path.join(OUT, 'archive.json'), JSON.stringify({ ok: true, items: issues.map(x => ({ date: x.date, title: x.title })) }));
// 名詞解釋、節目頁（中文）：和英文版 enPage 同樣的做法
const zhPage = o => {
  let p = canon(titled(tpl, o.title), o.url.slice(SITE.length));
  p = meta(p, /<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(o.desc) + '">');
  p = meta(p, /<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="' + esc(o.title.replace(/｜早上五分鐘$/, '')) + '">');
  p = meta(p, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="' + esc(o.desc) + '">');
  p = meta(p, /<meta property="og:type" content="[^"]*">/, '<meta property="og:type" content="article">');
  if (o.og) p = meta(p, /<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + o.og + '">');
  p = meta(p, /<link rel="alternate" hreflang="zh-Hant" href="[^"]*">\n<link rel="alternate" hreflang="en" href="[^"]*">/,
    o.enUrl ? '<link rel="alternate" hreflang="zh-Hant" href="' + o.url + '">\n<link rel="alternate" hreflang="en" href="' + o.enUrl + '">' : '');
  p = p.replace('</head>', () => '<script type="application/ld+json">' + json(o.ld) + '</script>\n</head>');
  return pageBody(p, o);
};
const seo = buildSeoPages({ OUT, ROOT, SITE, issues, enIssues, unverified: UNVERIFIED, zhPage,
  enPage: o => enPage(Object.assign({}, o, { ogTitle: o.title.replace(/ \| FiveMinute Daily$/, '') })) });
// 短影音落地頁 /v/日期/、/en/v/日期/（tool/short_pages.js）：noindex，不進 sitemap
const shortPages = buildShortPages({ OUT, ROOT, SITE, zhPage,
  enPage: o => enPage(Object.assign({}, o, { ogTitle: o.title.replace(/ \| FiveMinute Daily$/, '') })) });
const urls = ['/', '/about/', '/method/', '/privacy/'].concat(issues.map(x => '/issues/' + x.date + '/')).concat(seo.zh)
  .concat(['/en/'])
  .concat(enIssues.length ? ['/en/issues/'].concat(enIssues.map(x => '/en/issues/' + x.date + '/')) : []).concat(seo.en);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map(u => '  <url><loc>' + SITE + u + '</loc></url>').join('\n') + '\n</urlset>\n');
// Google 新聞用的 news-sitemap.xml：只放最近 2 天出刊的期數（Google 的規定，較舊的會被忽略），中英文各一筆。
// Google 新聞不用申請，符合條件的網站會自動被考慮收錄；這份清單讓它更快發現新的一期
const twToday = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const recent = d => (Date.parse(twToday) - Date.parse(d)) / 864e5 < 2;
const xml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const newsItem = (u, name, lang, date, time, title) => '  <url><loc>' + SITE + u + '</loc><news:news><news:publication><news:name>' + name + '</news:name><news:language>' + lang
  + '</news:language></news:publication><news:publication_date>' + date + 'T' + time + '+08:00</news:publication_date><news:title>' + xml(title) + '</news:title></news:news></url>';
const news = issues.filter(x => recent(x.date)).map(x => newsItem('/issues/' + x.date + '/', '早上五分鐘', 'zh-tw', x.date, '08:40:00', x.title))
  .concat(enIssues.filter(x => recent(x.date)).map(x => newsItem('/en/issues/' + x.date + '/', 'FiveMinute Daily', 'en', x.date, '09:20:00', x.title)));
fs.writeFileSync(path.join(OUT, 'news-sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n'
  + news.join('\n') + (news.length ? '\n' : '') + '</urlset>\n');
// RSS 訂閱源：/rss.xml（中文）、/en/rss.xml（英文，每天一則，連到 /en/issues/日期/，讀者打開時依時區看到他那一區）。
// 讓 Feedly、Inoreader 這類閱讀器找得到、訂得到；每則放今日主題和今日重點，全文連回網站（帶 ?src=rss，後台看得出訂閱來源）。
// 每個網頁的 <head> 都有 <link rel="alternate" type="application/rss+xml">，閱讀器輸入網址就能自動找到
const RSS_N = 30;
const rssTime = (d, hm) => new Date(d + 'T' + hm + ':00+08:00').toUTCString();
const rssItem = (x, u, hm, readMore, lang) => {
  const head = publicHeadline(x.s.headline);
  const body = (head ? '<p><b>' + esc(head) + '</b></p>' : '')
    + ((x.s.takeaways || []).length ? '<ol>' + x.s.takeaways.map(t => '<li>' + esc(t) + '</li>').join('') + '</ol>' : '')
    + '<p><a href="' + SITE + u + '?src=rss">' + readMore + '</a></p>';
  return '  <item>\n    <title>' + xml(x.title) + '</title>\n    <link>' + SITE + u + '?src=rss</link>\n    <guid isPermaLink="true">' + SITE + u + '</guid>\n'
    + '    <pubDate>' + rssTime(x.date, hm) + '</pubDate>\n    <description>' + xml(body) + '</description>\n  </item>';
};
const rssFeed = (o, items) => '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n'
  + '  <title>' + xml(o.title) + '</title>\n  <link>' + SITE + o.home + '</link>\n  <description>' + xml(o.desc) + '</description>\n  <language>' + o.lang + '</language>\n'
  + '  <atom:link href="' + SITE + o.self + '" rel="self" type="application/rss+xml"/>\n'
  + '  <image><url>' + SITE + '/icons/android-chrome-192.png</url><title>' + xml(o.title) + '</title><link>' + SITE + o.home + '</link></image>\n'
  + (items.length ? '  <lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>\n' : '')
  + items.join('\n') + (items.length ? '\n' : '') + '</channel>\n</rss>\n';
// 英文預設版是哪一區，就用那一區大約寫完的時間（台北）：亞洲 09:20、歐洲 15:30、美洲 18:30
const EN_HM = { asia: '09:20', europe: '15:30', americas: '18:30' };
fs.writeFileSync(path.join(OUT, 'rss.xml'), rssFeed({ title: '早上五分鐘', home: '/', self: '/rss.xml', lang: 'zh-TW',
  desc: '每天早上五分鐘，看懂昨晚的市場、利率、半導體與 AI，以及對你的影響' },
  issues.filter(x => x.s.date).slice(0, RSS_N).map(x => rssItem(x, '/issues/' + x.date + '/', '08:40', '閱讀全文 →', 'zh'))));
fs.writeFileSync(path.join(OUT, 'en', 'rss.xml'), rssFeed({ title: 'FiveMinute Daily', home: '/en/', self: '/en/rss.xml', lang: 'en',
  desc: 'A free daily brief in three regional editions: markets, rates, chips and AI in plain English, with what each story means for you.' },
  enIssues.slice(0, RSS_N).map(x => rssItem(x, '/en/issues/' + x.date + '/', EN_HM[x.region] || '09:20', 'Read the full issue →', 'en'))));
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ' + SITE + '/sitemap.xml\nSitemap: ' + SITE + '/news-sitemap.xml\n');
console.log('名詞解釋與節目頁：中文 ' + seo.zh.length + ' 頁、英文 ' + seo.en.length + ' 頁');
console.log('短影音落地頁：中文 ' + shortPages.zh.length + ' 頁、英文 ' + shortPages.en.length + ' 頁');
console.log('做好 ' + issues.length + ' 期：' + issues.map(x => x.date).join(', ') + '；英文版 ' + enIssues.length + ' 期');
