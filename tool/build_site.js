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
  // en：這一期有英文版（右上角的語言切換直接連到那一期的英文版）
  const hasEn = fs.existsSync(path.join(dir, d, 'en', 'sections.json'));
  const data = { date: d, title: it.title, html, newer: near(issues[i - 1]), older: near(issues[i + 1]), pdf, en: hasEn };
  const og = fs.existsSync(path.join(OUT, 'issues', d, 'og.png')) ? url + 'og.png' : SITE + '/icons/social-green-1024.png';

  let page = tpl;
  page = meta(page, /<title>[^<]*<\/title>/, '<title>' + esc(it.title) + '｜早上五分鐘</title>\n<link rel="canonical" href="' + url + '">\n<meta property="og:url" content="' + url + '">');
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

// ===== 英文版：/en/issues/日期/（有 issues/日期/en/sections.json 的那幾期）與 /en/issues/（列表）=====
// 外框是 tool/en-page.html（全英文，和中文網站同樣的品牌色）。讀者從 Telegram 頻道、英文信的「Read on the web」來。
// 英文信的連結帶 ?v=閱讀碼：頁面載入後向 Apps Script 拿這個人的版本（和他的 Email 一樣），拿不到就留共用版。
const EN_TPL = fs.readFileSync(path.join(__dirname, 'en-page.html'), 'utf8');
const TG = String(process.env.TG_CHANNEL || '').replace(/^@/, '');
const APP = (fs.readFileSync(path.join(OUT, 'index.html'), 'utf8').match(/const APP = '([^']+)'/) || [])[1] || '';
const enIssues = issues.filter(x => fs.existsSync(path.join(dir, x.date, 'en', 'sections.json'))).map(x => {
  const j = JSON.parse(fs.readFileSync(path.join(dir, x.date, 'en', 'sections.json'), 'utf8'));
  const sf = path.join(dir, x.date, 'en', 'summary.json');
  const s = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : {};
  const title = String(j.subject || x.date).replace(/^📬\s*/, '');
  return { date: x.date, j, s, title, desc: s.headline || (s.takeaways || []).join(' ') || title };
});
const enPage = (o) => {
  let p = EN_TPL;
  const rep = { TITLE: esc(o.title), OG_TITLE: esc(o.ogTitle || o.title), DESC: esc(o.desc), URL: o.url, ZH_URL: o.zhUrl, OG_IMAGE: o.og || SITE + '/icons/social-green-1024.png',
    LD: o.ld ? '<script type="application/ld+json">' + json(o.ld) + '</script>' : '', TG: esc(TG), MAIN: o.main, SCRIPT: o.script || '' };
  p = p.replace(/<!--[\s\S]*?-->\n/, '');
  for (const k of Object.keys(rep)) p = p.split('{{' + k + '}}').join(rep[k]);
  return p;
};
// 每期最下面：用 Email 訂閱（照自己勾的，/en/），或加入 Telegram 頻道（大家同一份）
const JOIN = '<div class="join"><h2>Get it every weekday morning</h2><p>Free, in your inbox by about 9:30 AM Taipei time, with only the sections you pick.' + (TG ? ' Or follow along on Telegram.' : '') + '</p>'
  + '<a href="/en/">Subscribe by email</a>' + (TG ? ' <a class="alt" href="https://t.me/' + esc(TG) + '" target="_blank" rel="noopener">Join on Telegram</a>' : '') + '</div>';
const enShort = t => String(t).replace(/^[A-Z][a-z]{2} \d{1,2}\s*\|\s*/, '');
enIssues.forEach((it, i) => {
  const d = it.date, url = SITE + '/en/issues/' + d + '/';
  const html = assemble(it.j, KEYS, '', { web: true, lang: 'en' }).html;
  const pdf = fs.existsSync(path.join(OUT, 'en', 'issues', d, 'fiveminute-' + d + '-en.pdf')) ? '/en/issues/' + d + '/fiveminute-' + d + '-en.pdf' : '';
  const og = fs.existsSync(path.join(OUT, 'en', 'issues', d, 'og.png')) ? url + 'og.png' : '';
  const newer = enIssues[i - 1], older = enIssues[i + 1];
  const card = (x, label, cls) => x ? '<a class="' + cls + '" href="/en/issues/' + x.date + '/"><small>' + label + '</small><span>' + esc(enShort(x.title)) + '</span></a>' : '<span></span>';
  const main = '<p class="note" id="mine" hidden>This is your version, with the sections you picked, same as your email.</p>'
    + '<div class="paper">' + html + '</div>'
    + '<div class="tools">' + (pdf ? '<a href="' + pdf + '" download>Download PDF</a>' : '') + '<a href="/en/issues/">Past issues</a><a href="/issues/' + d + '/" hreflang="zh-Hant">中文版</a></div>'
    + '<div class="pager">' + card(older, '← Older', 'prev') + card(newer, 'Newer →', 'next') + '</div>'
    + JOIN;
  // 英文信「Read on the web」帶 ?v=：換成這個人的版本
  const script = APP ? '<script>(function(){var v=new URLSearchParams(location.search).get("v");if(!/^[0-9a-f]{16}$/.test(v||""))return;'
    + 'fetch(' + JSON.stringify(APP) + ',{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({api:"myIssue",v:v,d:' + JSON.stringify(d) + '})})'
    + '.then(function(r){return r.json()}).then(function(r){if(r&&r.ok&&r.html){document.querySelector(".paper").innerHTML=r.html;document.getElementById("mine").hidden=false;}}).catch(function(){});})();</script>' : '';
  const ld = { '@context': 'https://schema.org', '@type': 'NewsArticle', inLanguage: 'en', headline: it.title, description: it.desc, url, mainEntityOfPage: url,
    datePublished: d + 'T09:20:00+08:00', image: [og || SITE + '/icons/social-green-1024.png'],
    author: { '@type': 'Organization', name: 'FiveMinute Daily', url: SITE + '/en/issues/' },
    publisher: { '@type': 'Organization', name: 'FiveMinute Daily', logo: { '@type': 'ImageObject', url: SITE + '/icons/android-chrome-512.png' } } };
  fs.mkdirSync(path.join(OUT, 'en', 'issues', d), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'en', 'issues', d, 'index.html'),
    enPage({ title: it.title + ' | FiveMinute Daily', ogTitle: it.title, desc: it.desc, url, zhUrl: SITE + '/issues/' + d + '/', og, ld, main, script }));
});
if (enIssues.length) {
  const list = '<h1 style="font-size:24px;margin:4px 4px 6px;color:#0F3D2E">Past issues</h1><p class="note">Every weekday morning (Taipei time), a five-minute read on markets, tech and Taiwan.</p><div class="list">'
    + enIssues.map(x => '<a href="/en/issues/' + x.date + '/"><small>' + new Date(x.date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) + '</small><span>' + esc(enShort(x.title)) + '</span></a>').join('') + '</div>'
    + JOIN;
  fs.mkdirSync(path.join(OUT, 'en', 'issues'), { recursive: true });
  // 英文首頁（site/en/index.html）的「Latest issue」
  fs.writeFileSync(path.join(OUT, 'en', 'latest.json'), JSON.stringify(Object.assign({ date: enIssues[0].date, subject: enIssues[0].j.subject }, enIssues[0].s)));
  fs.writeFileSync(path.join(OUT, 'en', 'issues', 'index.html'),
    enPage({ title: 'Past issues | FiveMinute Daily', desc: 'A five-minute morning briefing on markets, tech and Taiwan.', url: SITE + '/en/issues/', zhUrl: SITE + '/?archive', main: list }));
}

const latest = issues.find(x => x.s.date);
if (latest) fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify(latest.s));
fs.writeFileSync(path.join(OUT, 'archive.json'), JSON.stringify({ ok: true, items: issues.map(x => ({ date: x.date, title: x.title })) }));
const urls = ['/', '/about', '/privacy'].concat(issues.map(x => '/issues/' + x.date + '/'))
  .concat(['/en/'])
  .concat(enIssues.length ? ['/en/issues/'].concat(enIssues.map(x => '/en/issues/' + x.date + '/')) : []);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map(u => '  <url><loc>' + SITE + u + '</loc></url>').join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ' + SITE + '/sitemap.xml\n');
console.log('做好 ' + issues.length + ' 期：' + issues.map(x => x.date).join(', ') + '；英文版 ' + enIssues.length + ' 期');
