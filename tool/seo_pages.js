// 長青頁（讓 Google 搜尋得到、每天自己更新的頁面），由 tool/build_site.js 在部署時呼叫：
// - 名詞解釋 /learn/、/learn/<slug>/（英文 /en/learn/…）：內容在 content/glossary.json；
//   有 series 的詞會放「最新數字」（data/latest/ 的最後一筆，附資料日與來源），並列出近期提到這個詞的日報。
// - 節目頁 /podcasts/、/podcasts/<slug>/（英文 /en/podcasts/…）：節目簡介在 content/podcasts.json，
//   集數從各期 sections.json 的 podcasts 區塊收集（同一集只留最早那次；摘要裡有沒查證說法的不放）。
// 版面用 site/index.html 的樣式；畫面先寫進 <main>（沒跑 JS 也看得到），index.html 的 renderPage 再補上訂閱框與頁尾。
// 中英文一起做（品質準則第 19 條）；每頁有 canonical 與另一種語言的 hreflang（第 18、32 條）。
'use strict';
const fs = require('fs');
const path = require('path');
const { parseItems } = require('./pdf_layout');

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const WEEK = '日一二三四五六', WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ymd = d => { const [y, m, day] = d.split('-').map(Number); return { y, m, day, w: new Date(Date.UTC(y, m - 1, day)).getUTCDay() }; };
const dateText = (d, en) => { const t = ymd(d); return en ? MON_EN[t.m - 1] + ' ' + t.day + ', ' + t.y : t.y + '/' + t.m + '/' + t.day; };
const monthText = (d, en) => { const t = ymd(d); return en ? MON_EN[t.m - 1] + ' ' + t.y : t.y + ' 年 ' + t.m + ' 月'; };
// 和 site/index.html 的 shortTitle 一樣：拿掉主旨前面的日期
const shortTitle = s => String(s || '').replace(/^\S*\s*(本週精選\s*)?\d+\/\d+｜/, '').replace(/^\S*\s*[A-Z][a-z]{2} \d{1,2}\s*\|\s*/, '').replace(/^(本週精選\s*)?\d+\/\d+｜/, '').replace(/^[A-Z][a-z]{2} \d{1,2}\s*\|\s*/, '');

// ---------- 最新數字 ----------
// 回傳 { value, date, page }；檔案不在、格式不對、或最後一筆超過 100 天前就不放（寧可不放，不放舊數字）
function latest(ROOT, s, en, today) {
  if (!s) return null;
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest', s.file + '.json'), 'utf8')); } catch (e) { return null; }
  const a = j.series || [];
  if (a.length < 2) return null;
  const [d, v] = a[a.length - 1], prev = a[a.length - 2][1];
  if (typeof v !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  if ((Date.parse(today) - Date.parse(d)) / 864e5 > 100) return null;
  const monthly = s.fmt === 'jobs' || /-yoy$/.test(s.file);
  let value;
  if (s.fmt === 'pct') value = v.toFixed(2) + '%';
  else if (s.fmt === 'num') value = v.toFixed(2);
  else if (s.fmt === 'pp') value = (v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + (en ? ' percentage point' : ' 個百分點');
  else if (s.fmt === 'range') value = (v - 0.25).toFixed(2) + '%–' + v.toFixed(2) + '%';
  else if (s.fmt === 'jobs') {
    const diff = Math.round(v - prev); // 單位：千人
    value = en ? (diff < 0 ? '−' : '+') + (Math.abs(diff) * 1000).toLocaleString('en-US')
      : (diff < 0 ? '減少 ' : '增加 ') + (Math.abs(diff) / 10).toFixed(1) + ' 萬個';
  } else return null;
  return { value, date: monthly ? monthText(d, en) : dateText(d, en), page: j.page || 'https://fred.stlouisfed.org/' };
}

module.exports = function buildSeoPages(o) {
  const { OUT, ROOT, SITE, issues, enIssues, zhPage, enPage, unverified } = o;
  const today = o.today || new Date().toISOString().slice(0, 10);
  const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'glossary.json'), 'utf8')).terms;
  const shows = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'podcasts.json'), 'utf8')).shows;
  const urls = { zh: [], en: [] };

  const ORG = { zh: { '@type': 'Organization', name: '早上五分鐘', url: SITE + '/' }, en: { '@type': 'Organization', name: 'FiveMinute Daily', url: SITE + '/en/' } };
  const crumbs = list => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: SITE + x[1] })) });

  // 寫出一頁（中文或英文）。p：{ path（不含 /en）, title, desc, html, cta:[標題, 說明], ld:[…] }
  const write = (lang, p) => {
    const en = lang === 'en', base = en ? '/en' : '';
    const url = SITE + base + p.path, other = (en ? '' : '/en') + p.path;
    const page = { other: p.both ? other : (en ? '/' : '/en/'), cta: p.cta };
    const opt = { url, title: p.title, desc: p.desc, html: p.html, page, ld: p.ld,
      zhUrl: p.both ? SITE + p.path : '', enUrl: p.both ? SITE + '/en' + p.path : '' };
    const out = path.join(OUT, (base + p.path).replace(/^\//, ''));
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'index.html'), en ? enPage(opt) : zhPage(opt));
    urls[lang].push(base + p.path);
  };
  const head = (crumb, h1, lead) => '<div class="page-h rise">' + (crumb ? '<p class="crumb"><a href="' + crumb[1] + '">← ' + esc(crumb[0]) + '</a></p>' : '')
    + '<h1>' + esc(h1) + '</h1><p>' + esc(lead) + '</p></div>';
  const issueRow = (x, en) => {
    const t = ymd(x.date);
    return '<a class="issue-row" href="' + (en ? '/en' : '') + '/issues/' + x.date + '/"><div class="cal"><small>' + (en ? MON_EN[t.m - 1].toUpperCase() : t.m + ' 月') + '</small><b>' + t.day + '</b></div>'
      + '<div class="t">' + esc(shortTitle(x.title)) + '<small>' + (en ? WEEK_EN[t.w] : '星期' + WEEK[t.w]) + '</small></div><span class="go">›</span></a>';
  };
  // 一期的內文（找名詞用）：新聞、3 件事、Podcast、行事曆
  const textOf = j => ['takeaways', 'macro', 'tw', 'ai', 'podcasts', 'calendar'].map(k => strip(((j.sections || {})[k] || {}).html)).join(' ');
  const corpus = { zh: issues.map(x => ({ x, text: textOf(x.j) })), en: enIssues.map(x => ({ x, text: textOf(x.j) })) };
  const hit = (text, words, en) => words.some(w => en ? new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text) : text.includes(w));

  // ===== 名詞解釋 =====
  const L = {
    zh: { learn: '名詞解釋', learnH1: '財經名詞白話解釋', learnLead: '新聞裡常見的財經名詞，以不熟悉財經的讀者也能理解的方式說明',
      learnTitle: '財經名詞白話解釋：CPI、殖利率、FOMC 是什麼｜早上五分鐘', learnDesc: 'CPI、殖利率、FOMC、非農就業、VIX 是什麼？新聞裡常見的財經名詞，以不熟悉財經的讀者也能理解的方式說明，並附最新數字', now: '最新數字', src: '資料來源', mention: t => '近期提到的日報', related: '相關名詞',
      note: '內容為一般性說明，不構成投資建議', cta: ['每天五分鐘，看懂財經新聞', '週一至週五每天早上送達，完全免費'], suffix: '｜早上五分鐘', home: '早上五分鐘' },
    en: { learn: 'Glossary', learnH1: 'Finance terms in plain English', learnLead: 'The terms that keep coming up in market news, explained for people who do not follow finance.',
      learnTitle: 'Finance terms in plain English | FiveMinute Daily', learnDesc: 'What are CPI, bond yields, the FOMC, non-farm payrolls and the VIX? The terms that keep coming up in market news, explained for people who do not follow finance, with the latest figures.', now: 'Latest', src: 'Source', mention: t => 'Recent issues that mention it', related: 'Related terms',
      note: 'General information only, not investment advice.', cta: ['Understand the market news in five minutes a day', 'Free, in your inbox every weekday morning.'], suffix: ' | FiveMinute Daily', home: 'FiveMinute Daily' },
  };
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en', base = en ? '/en' : '', T = L[lang], SEP = en ? ' | ' : '｜';
    const bySlug = Object.fromEntries(glossary.map(g => [g.slug, g]));
    glossary.forEach(g => {
      const c = g[lang], p = '/learn/' + g.slug + '/';
      const now = latest(ROOT, g.series, en, today);
      const mentions = corpus[lang].filter(i => hit(i.text, c.match || [], en)).slice(0, 5).map(i => i.x);
      const html = head([T.learn, base + '/learn/'], c.h1, c.short)
        + (now ? '<div class="glass fact rise d1"><small>' + T.now + '</small><b>' + esc(now.value) + '</b><span>' + esc(g.series[lang]) + SEP + esc(now.date)
          + SEP + T.src + (en ? ': ' : '：') + '<a href="' + esc(now.page) + '" target="_blank" rel="noopener">FRED</a></span></div>' : '')
        + '<div class="glass faq rise d1" style="padding:8px 4px">'
        + c.parts.map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h2 style="font-size:19px;margin:6px 0 8px">' + esc(x[0]) + '</h2><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('')
        + '</div>'
        + (mentions.length ? '<h2 class="sec-h">' + T.mention(c.term) + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<h2 class="sec-h">' + T.related + '</h2><div class="row" style="margin-top:0">'
        + (g.related || []).filter(s => bySlug[s]).map(s => '<a class="btn ghost small" href="' + base + '/learn/' + s + '/">' + esc(bySlug[s][lang].term) + '</a>').join('') + '</div>'
        + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + T.note + '</p>';
      write(lang, { path: p, both: true, title: c.h1 + T.suffix, desc: c.short, html, cta: T.cta, ld: [
        { '@context': 'https://schema.org', '@type': 'Article', inLanguage: en ? 'en' : 'zh-Hant', headline: c.h1, description: c.short, url: SITE + base + p, mainEntityOfPage: SITE + base + p,
          about: { '@type': 'DefinedTerm', name: c.term, description: c.short }, author: ORG[lang], publisher: ORG[lang] },
        crumbs([[T.home, base + '/'], [T.learn, base + '/learn/'], [c.term, base + p]])] });
    });
    write(lang, { path: '/learn/', both: true, title: T.learnTitle, desc: T.learnDesc, cta: T.cta,
      html: head(null, T.learnH1, T.learnLead) + '<div class="glass list rise d1">'
        + glossary.map(g => '<a class="issue-row" href="' + base + '/learn/' + g.slug + '/"><div class="t">' + esc(g[lang].term) + '<small>' + esc(g[lang].short) + '</small></div><span class="go">›</span></a>').join('') + '</div>',
      ld: [crumbs([[T.home, base + '/'], [T.learn, base + '/learn/']])] });
  }

  // ===== 節目頁 =====
  // 中文各期由舊到新走一遍：同一集（同一個網址）只留最早介紹的那次（週日的本週精選會重複）
  const srcOf = {}, eps = { zh: {}, en: {} };
  const collect = (lang, list) => list.slice().reverse().forEach(x => {
    parseItems(((x.j.sections || {}).podcasts || {}).html).filter(Boolean).forEach(it => {
      const meta = it.meta.join('｜').split(/\s*[｜|]\s*/);
      if (lang === 'zh' && !srcOf[it.url]) srcOf[it.url] = meta[1];
      const src = srcOf[it.url];
      if (!src || unverified.test(it.title + ' ' + it.sum + ' ' + it.tip)) return;
      const bucket = eps[lang][src] = eps[lang][src] || {};
      if (!bucket[it.url]) bucket[it.url] = { date: x.date, url: it.url, title: it.title, sum: it.sum, tip: it.tip,
        label: /建議收聽|Where to start/.test(it.label) ? it.label : '', mins: meta.find(m => /^\d+\s*(分鐘|min)/.test(m)) || '' };
    });
  });
  collect('zh', issues); collect('en', enIssues);
  const P = {
    zh: { pod: 'Podcast 摘要', h1: 'Podcast 中文摘要', lead: '日報介紹過的財經與科技 Podcast，每集附中文摘要與建議收聽的段落',
      title: '財經與科技 Podcast 中文摘要：All-In、Odd Lots、股癌｜早上五分鐘', count: n => n + ' 集', latest: '最新：',
      showH1: s => s.name + (s.lang === 'zh' ? ' 各集摘要' : ' 中文摘要'), showTitle: s => s.name + (s.lang === 'zh' ? ' 各集摘要與建議收聽段落' : ' 中文摘要：最新集數重點與建議收聽段落') + '｜早上五分鐘',
      basis: '摘要依各集的節目介紹整理，完整內容請收聽原節目', listen: '收聽 →', issue: '當期日報 →', other: '其他節目',
      cta: ['每天早上收到值得聽的集數', '日報每天挑選幾集新節目並附中文摘要，週一至週五送達，完全免費'], home: '早上五分鐘' },
    en: { pod: 'Podcasts', h1: 'Podcast episode summaries', lead: 'Finance and tech podcast episodes we have covered, each with a short summary and where to start listening.',
      title: 'Finance and tech podcast summaries | FiveMinute Daily', count: n => n + (n === 1 ? ' episode' : ' episodes'), latest: 'Latest: ',
      showH1: s => (s.en_name || s.name) + ': episode summaries', showTitle: s => (s.en_name || s.name) + ': episode summaries | FiveMinute Daily',
      basis: 'Summaries are based on each episode\'s show notes. Listen to the show for the full discussion.', listen: 'Listen →', issue: 'Read the issue →', other: 'Other shows',
      cta: ['Get the episodes worth hearing every morning', 'The daily email picks a few new episodes with a short summary. Free, every weekday.'], home: 'FiveMinute Daily' },
  };
  for (const lang of ['zh', 'en']) {
    const en = lang === 'en', base = en ? '/en' : '', T = P[lang], SEP = en ? ' | ' : '｜';
    const live = shows.map(s => ({ s, list: Object.values(eps[lang][s.source] || {}).sort((a, b) => a.date < b.date ? 1 : -1) })).filter(x => x.list.length);
    if (!live.length) continue;
    const hasOther = s => !!Object.keys(eps[en ? 'zh' : 'en'][s.source] || {}).length;
    live.forEach(({ s, list }) => {
      const p = '/podcasts/' + s.slug + '/', name = en ? (s.en_name || s.name) : s.name;
      const html = head([T.pod, base + '/podcasts/'], T.showH1(s), s[lang])
        + '<div class="glass rise d1" style="padding:4px 4px">'
        + list.map(e => '<div class="ep"><small>' + dateText(e.date, en) + (e.mins ? SEP + esc(e.mins) : '') + '</small><h2>' + esc(e.title) + '</h2><p>' + esc(e.sum) + '</p>'
          + (e.tip ? '<p class="tip">' + (e.label ? '<b>' + esc(e.label) + (en ? ': ' : '：') + '</b>' : '') + esc(e.tip) + '</p>' : '')
          + '<div class="row"><a class="btn ghost small" href="' + e.url + '" target="_blank" rel="noopener">' + T.listen + '</a><a class="btn ghost small" href="' + base + '/issues/' + e.date + '/">' + T.issue + '</a></div></div>').join('')
        + '</div><p class="muted" style="font-size:13px;margin:14px 6px 0">' + T.basis + '</p>'
        + (live.length > 1 ? '<h2 class="sec-h">' + T.other + '</h2><div class="row" style="margin-top:0">'
          + live.filter(x => x.s !== s).map(x => '<a class="btn ghost small" href="' + base + '/podcasts/' + x.s.slug + '/">' + esc(en ? (x.s.en_name || x.s.name) : x.s.name) + '</a>').join('') + '</div>' : '');
      write(lang, { path: p, both: hasOther(s), title: T.showTitle(s), desc: s[lang], html, cta: T.cta, ld: [
        { '@context': 'https://schema.org', '@type': 'CollectionPage', inLanguage: en ? 'en' : 'zh-Hant', name: T.showH1(s), description: s[lang], url: SITE + base + p,
          about: { '@type': 'PodcastSeries', name: s.name }, publisher: ORG[lang] },
        crumbs([[T.home, base + '/'], [T.pod, base + '/podcasts/'], [name, base + p]])] });
    });
    write(lang, { path: '/podcasts/', both: !!shows.some(s => hasOther(s)), title: T.title, desc: T.lead, cta: T.cta,
      html: head(null, T.h1, T.lead) + '<div class="glass list rise d1">'
        + live.map(({ s, list }) => '<a class="issue-row" href="' + base + '/podcasts/' + s.slug + '/"><div class="t">' + esc(en ? (s.en_name || s.name) : s.name)
          + '<small>' + T.count(list.length) + SEP + T.latest + esc(list[0].title) + '</small></div><span class="go">›</span></a>').join('') + '</div>',
      ld: [crumbs([[T.home, base + '/'], [T.pod, base + '/podcasts/']])] });
  }
  return urls;
};
