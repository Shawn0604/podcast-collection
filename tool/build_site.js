// 部署網站時執行（.github/workflows/site.yml）：node tool/build_site.js _site
// - 每一期做成靜態網頁 _site/issues/日期/index.html：一點就開、Google 收錄得到、分享時有自己的標題和摘要。
//   內容和信件相同（用 tool/send_mail.js 的 assemble，只放 core 區塊），外框是 site/index.html；頁面下方有上一期／下一期。
//   _site/issues/日期/og.png（tool/og_image.py 先做好）存在時，當作分享預覽圖。
//   _site/issues/日期/fiveminute-日期.pdf（tool/build_pdf.js 先做好）存在時，頁面上放「下載 PDF」。
// - _site/issues/日期/issue.json：首頁的 ?issue=日期 舊網址用來判斷有沒有靜態頁，有就轉過去。
// - _site/latest.json（首頁「今天這期」）、_site/archive.json（過去各期）、_site/sitemap.xml、_site/robots.txt。
'use strict';
const fs = require('fs');
const path = require('path');
const { assemble, KEYS } = require('./send_mail');

const OUT = process.argv[2] || '_site';
const SITE = 'https://fiveminute-5hu.pages.dev';
const FIRST_ISSUE = '2026-11-07'; // 和 apps-script/Code.gs 的 FIRST_ISSUE 一致
const ROOT = path.join(__dirname, '..');
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c'); // 放進 <script> 裡也安全

const tpl = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
const dir = path.join(ROOT, 'issues');
const issues = fs.readdirSync(dir)
  .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= FIRST_ISSUE && fs.existsSync(path.join(dir, d, 'sections.json')))
  .sort().reverse() // 新的在前
  .map(d => {
    const j = JSON.parse(fs.readFileSync(path.join(dir, d, 'sections.json'), 'utf8'));
    const sf = path.join(dir, d, 'summary.json');
    const s = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : {};
    const title = String(j.subject || d).replace(/^📬\s*/, '');
    return { date: d, j, s, title, desc: s.headline || (s.takeaways || []).join(' ') || title };
  });

const meta = (page, re, tag) => page.replace(re, () => tag);
issues.forEach((it, i) => {
  const d = it.date, url = SITE + '/issues/' + d + '/';
  const html = assemble(it.j, KEYS, '', { web: true }).html;
  const near = x => x ? { date: x.date, title: x.title } : null;
  const pdf = fs.existsSync(path.join(OUT, 'issues', d, 'fiveminute-' + d + '.pdf')) ? '/issues/' + d + '/fiveminute-' + d + '.pdf' : '';
  const data = { date: d, title: it.title, html, newer: near(issues[i - 1]), older: near(issues[i + 1]), pdf };
  const og = fs.existsSync(path.join(OUT, 'issues', d, 'og.png')) ? url + 'og.png' : SITE + '/icons/social-green-1024.png';

  let page = tpl;
  page = meta(page, /<title>[^<]*<\/title>/, '<title>' + esc(it.title) + '｜早上五分鐘</title>\n<link rel="canonical" href="' + url + '">\n<meta property="og:url" content="' + url + '">');
  page = meta(page, /<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(it.desc) + '">');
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

const latest = issues.find(x => x.s.date);
if (latest) fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify(latest.s));
fs.writeFileSync(path.join(OUT, 'archive.json'), JSON.stringify({ ok: true, items: issues.map(x => ({ date: x.date, title: x.title })) }));
const urls = ['/', '/about', '/privacy'].concat(issues.map(x => '/issues/' + x.date + '/'));
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map(u => '  <url><loc>' + SITE + u + '</loc></url>').join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ' + SITE + '/sitemap.xml\n');
console.log('做好 ' + issues.length + ' 期：' + issues.map(x => x.date).join(', '));
