// 長青頁（讓 Google 搜尋得到、每天自己更新的頁面），由 tool/build_site.js 在部署時呼叫：
// - 名詞解釋 /learn/、/learn/<slug>/（英文 /en/learn/…）：內容在 content/glossary.json；
//   有 series 的詞會放「最新數字」（data/latest/ 的最後一筆，附資料日與來源），並列出近期提到這個詞的日報。
// - 台積電 ADR 溢價 /tsmc-adr/（英文 /en/tsmc-adr/）：資料在 data/latest/adr-tsm.json（tool/fetch_adr.js 每天抓），走勢圖、近 20 個交易日、常見問題。
// - 新台幣匯率 /usd-twd/、台股休市日 /twse-holidays/（中英文）：資料在 data/latest/fx-twd.json、twse-holidays.json（tool/fetch_tw.js 每天抓）。
// - 看懂公司 /companies/、/companies/<slug>/（中英文）：tool/company_pages.js，名單在 content/companies.json，數字在 data/latest/companies.json（tool/fetch_companies.js）。
// - 影片 /videos/（中英文）：tool/video_pages.js，深度訪談在 content/interviews.json，短影音讀 data/learning/views.json。
// - 供應鏈分析 /supply/、/supply/<上線日>/（只有中文）：tool/supply_pages.js，文章在 notes/watch/，上線日在 state/watch.json。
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
    const opt = { url, title: p.title, desc: p.desc, html: p.html, page, ld: p.ld, og: p.og,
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
    return '<a class="issue-row" href="' + (en ? '/en' : '') + '/issues/' + x.date + '/"><div class="dbox"><small>' + (en ? MON_EN[t.m - 1].toUpperCase() : t.m + ' 月') + '</small><b>' + t.day + '</b></div>'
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
      note: '內容為一般性說明，不構成投資建議', cta: ['每天五分鐘，看懂財經新聞', '每天早上送達，完全免費'], suffix: '｜早上五分鐘', home: '早上五分鐘' },
    en: { learn: 'Glossary', learnH1: 'Finance terms in plain English', learnLead: 'The terms that keep coming up in market news, explained for people who do not follow finance.',
      learnTitle: 'Finance terms in plain English | FiveMinute Daily', learnDesc: 'What are CPI, bond yields, the FOMC, non-farm payrolls and the VIX? The terms that keep coming up in market news, explained for people who do not follow finance, with the latest figures.', now: 'Latest', src: 'Source', mention: t => 'Recent issues that mention it', related: 'Related terms',
      note: 'General information only, not investment advice.', cta: ['Understand the market news in five minutes a day', 'Free, in your inbox every morning.'], suffix: ' | FiveMinute Daily', home: 'FiveMinute Daily' },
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
        + (mentions.length ? '<h2 class="sub-h">' + T.mention(c.term) + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<h2 class="sub-h">' + T.related + '</h2><div class="row" style="margin-top:0">'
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
      cta: ['每天早上收到值得聽的集數', '日報每天挑選幾集新節目並附中文摘要，每天早上送達，完全免費'], home: '早上五分鐘' },
    en: { pod: 'Podcasts', h1: 'Podcast episode summaries', lead: 'Finance and tech podcast episodes we have covered, each with a short summary and where to start listening.',
      title: 'Finance and tech podcast summaries | FiveMinute Daily', count: n => n + (n === 1 ? ' episode' : ' episodes'), latest: 'Latest: ',
      showH1: s => (s.en_name || s.name) + ': episode summaries', showTitle: s => (s.en_name || s.name) + ': episode summaries | FiveMinute Daily',
      basis: 'Summaries are based on each episode\'s show notes. Listen to the show for the full discussion.', listen: 'Listen →', issue: 'Read the issue →', other: 'Other shows',
      cta: ['Get the episodes worth hearing every morning', 'The daily email picks a few new episodes with a short summary. Free, every morning.'], home: 'FiveMinute Daily' },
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
        + (live.length > 1 ? '<h2 class="sub-h">' + T.other + '</h2><div class="row" style="margin-top:0">'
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
  // ===== 台積電 ADR 溢價 /tsmc-adr/（英文 /en/tsmc-adr/）=====
  // 資料：data/latest/adr-tsm.json（tool/fetch_adr.js，data.yml 每天抓）。不到 5 筆就不做這頁；
  // 最新一筆超過 7 天會寫明「資料暫時沒有更新」，每個數字旁都有資料日（品質準則第 4 條）
  let adr = null;
  try { adr = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest', 'adr-tsm.json'), 'utf8')); } catch (e) { adr = null; }
  if (adr && (adr.series || []).length >= 5) {
    const S = adr.series, last = S[S.length - 1], prev = S[S.length - 2];
    const win = S.slice(-60), vals = win.map(r => r[1]);
    const avg = vals.reduce((a, v) => a + v, 0) / vals.length, lo = Math.min(...vals), hi = Math.max(...vals);
    const stale = (Date.parse(today) - Date.parse(last[0])) / 864e5 > 7;
    const f2 = v => Math.abs(v).toFixed(2), money = (v, n) => Number(v).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
    const md = d => { const t = ymd(d); return t.m + '/' + t.day; };
    const A = {
      zh: { h1: '台積電 ADR 溢價', lead: '美國掛牌的台積電 ADR（TSM）和台股 2330 換算成同一種貨幣後差多少，每個交易日更新',
        title: '台積電 ADR 溢價：每日追蹤 TSM 與台股 2330 價差｜早上五分鐘',
        desc: '台積電 ADR（TSM）比台股貴多少？每個交易日更新溢價、ADR 與台股收盤價和匯率，附計算方式與近 60 個交易日走勢',
        now: '最新溢價', prem: v => (v < 0 ? '折價 ' : '') + f2(v) + '%',
        line: r => dateText(r[0], false) + '｜ADR ' + money(r[2], 2) + ' 美元、台股 ' + money(r[3], 0) + ' 元、匯率 ' + money(r[4], 3),
        chg: dv => '比前一個交易日' + (dv >= 0 ? '增加 ' : '減少 ') + f2(dv) + ' 個百分點',
        stat: (n, a, l, h) => '近 ' + n + ' 個交易日平均 ' + (a < 0 ? '−' : '') + f2(a) + '%，最低 ' + (l < 0 ? '−' : '') + f2(l) + '%，最高 ' + (h < 0 ? '−' : '') + f2(h) + '%',
        chartH: n => '近 ' + n + ' 個交易日走勢', tableH: '近 20 個交易日', cols: ['日期', '溢價', 'ADR（美元）', '台股（元）', '匯率'],
        faqH: '常見問題', parts: [
          ['台積電 ADR 是什麼', '台積電在美國紐約證券交易所掛牌的存託憑證，代號 TSM，以美元交易；1 股 ADR 代表 5 股台積電普通股，海外投資人不用開台股帳戶就能買'],
          ['溢價怎麼算', '把台股收盤價乘以 5，再用當天的美元兌新台幣匯率換成美元，和 ADR 收盤價比較：ADR 比較貴是溢價，比較便宜是折價；溢價 ＝ ADR 收盤價 ÷（台股收盤價 × 5 ÷ 匯率）− 1'],
          ['為什麼通常是溢價', '一般認為原因是普通股轉成 ADR 有額度限制，兩邊不能隨時互換來套利；加上不少美國投資人只能或習慣在美國市場買，需求集中在 ADR，所以價差可以長期存在，市場樂觀時溢價常會擴大，悲觀時縮小'],
          ['為什麼單日變化很大', '台股在台北時間下午 1 點半收盤，ADR 要到台北時間隔天清晨才收盤，兩個收盤價相隔大約 15 小時；這段時間美股的漲跌只反映在 ADR 上，所以單日的溢價變化可能只是時間差，台股隔天開盤後常會跟上'],
          ['跟我有什麼關係', '如果你住在海外、持有 TSM，溢價高代表你買的 ADR 比台股本身貴；溢價的變化也看得出美國投資人比台灣市場樂觀還是保守，這只是價格的比較，不代表該買或該賣']],
        src: (a) => '資料來源：台股收盤 ' + a.tw + '、ADR 收盤 ' + a.adr + '、匯率 ' + a.fx,
        staleNote: d => '資料來源暫時沒有更新，最新一筆是 ' + d,
        mention: '近期提到台積電的日報', note: '以每日收盤價換算，僅供參考，不構成投資建議',
        cta: ['每天五分鐘，看懂台股與台積電', '每天早上送達，完全免費'], home: '早上五分鐘', words: ['台積電', 'ADR'] },
      en: { h1: 'TSMC ADR premium', lead: 'How far TSMC\'s US-listed ADR (TSM) trades above or below its Taiwan shares (2330), in the same currency, updated every trading day.',
        title: 'TSMC ADR premium today: TSM vs 2330 tracker | FiveMinute Daily',
        desc: 'How much more does TSMC\'s ADR (TSM) cost than its Taiwan shares? The premium, closing prices and exchange rate, updated every trading day, with the formula and a 60-day chart.',
        now: 'Latest premium', prem: v => (v < 0 ? 'Discount ' : '') + f2(v) + '%',
        line: r => dateText(r[0], true) + ' | ADR $' + money(r[2], 2) + ', Taiwan NT$' + money(r[3], 0) + ', USD/TWD ' + money(r[4], 3),
        chg: dv => (dv >= 0 ? 'Up ' : 'Down ') + f2(dv) + ' percentage point' + (Math.abs(dv) === 1 ? '' : 's') + ' from the previous trading day',
        stat: (n, a, l, h) => n + '-day average ' + (a < 0 ? '−' : '') + f2(a) + '%, low ' + (l < 0 ? '−' : '') + f2(l) + '%, high ' + (h < 0 ? '−' : '') + f2(h) + '%',
        chartH: n => 'Last ' + n + ' trading days', tableH: 'Last 20 trading days', cols: ['Date', 'Premium', 'ADR (US$)', 'Taiwan (NT$)', 'USD/ TWD'],
        faqH: 'Questions', parts: [
          ['What is the TSMC ADR?', 'A depositary receipt for TSMC listed on the New York Stock Exchange under the ticker TSM and traded in US dollars. One ADR represents five TSMC ordinary shares, so investors outside Taiwan can own TSMC without a Taiwan brokerage account.'],
          ['How is the premium calculated?', 'Multiply the Taiwan closing price by five, convert it to US dollars at that day\'s USD/TWD rate, and compare it with the ADR\'s closing price. If the ADR costs more, that is a premium; if less, a discount. Premium = ADR close ÷ (Taiwan close × 5 ÷ USD/TWD) − 1.'],
          ['Why is there usually a premium?', 'The common explanation is that turning ordinary shares into ADRs is capped, so the two cannot be freely swapped to close the gap. Many US investors can only or prefer to buy in the US, which concentrates demand on the ADR. The gap tends to widen when markets are optimistic and narrow when they are not.'],
          ['Why does it jump around day to day?', 'Taiwan closes at 1:30 pm Taipei time; the ADR closes early the next morning Taipei time, about 15 hours later. US market moves in between show up only in the ADR, so a one-day change may just be timing, and Taiwan often catches up the next day.'],
          ['What does it mean for me?', 'If you hold TSM, a high premium means you are paying more than the Taiwan shares are worth at the same moment\'s exchange rate. Changes in the premium also hint at whether US investors are more or less optimistic than Taiwan\'s market. It is a price comparison, not a signal to buy or sell.']],
        src: (a) => 'Sources: Taiwan close from ' + a.tw + ', ADR close from ' + a.adr + ', exchange rate from ' + a.fx,
        staleNote: d => 'The data sources have not updated recently. Latest figures are from ' + d + '.',
        mention: 'Recent issues that mention TSMC', note: 'Based on daily closing prices. For reference only, not investment advice.',
        cta: ['Taiwan stocks and TSMC in five minutes a day', 'Free, in your inbox every morning.'], home: 'FiveMinute Daily', words: ['TSMC', 'TSM'] },
    };
    // 走勢圖：內嵌 SVG，顏色用網站的變數（深淺色都看得清楚）
    const chart = en => {
      const W = 640, H = 240, padL = 8, padR = 8, padT = 30, padB = 40;
      const ymin = Math.min(lo, 0 <= lo && lo < 2 ? 0 : lo), ymax = hi, span = (ymax - ymin) || 1;
      const x = i => padL + (W - padL - padR) * (win.length === 1 ? 0 : i / (win.length - 1));
      const y = v => padT + (H - padT - padB) * (1 - (v - ymin) / span);
      const pts = win.map((r, i) => x(i).toFixed(1) + ',' + y(r[1]).toFixed(1)).join(' ');
      const zero = ymin < 0 && ymax > 0 ? '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" style="stroke:var(--hair)" stroke-dasharray="4 4"/>' : '';
      const lab = (tx, ty, t, anchor) => '<text x="' + tx + '" y="' + ty + '" text-anchor="' + anchor + '" style="fill:var(--muted);font-size:22px">' + esc(t) + '</text>';
      const pct = v => (v < 0 ? '−' : '') + f2(v) + '%';
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(A[en ? 'en' : 'zh'].chartH(win.length) + ': ' + pct(win[0][1]) + ' → ' + pct(last[1])) + '" style="display:block;max-width:100%">'
        + zero + '<polyline fill="none" style="stroke:var(--hi)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/>'
        + '<circle cx="' + x(win.length - 1).toFixed(1) + '" cy="' + y(last[1]).toFixed(1) + '" r="4" style="fill:var(--hi)"/>'
        + lab(padL, 22, pct(hi), 'start') + lab(padL, H - padB + 22, pct(lo), 'start')
        + lab(W / 2, H - 4, md(win[0][0]) + ' – ' + md(last[0]), 'middle') + '</svg>';
    };
    const TD = 'padding:9px 4px;border-top:1px solid var(--hair);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap';
    for (const lang of ['zh', 'en']) {
      const en = lang === 'en', base = en ? '/en' : '', T = A[lang], p = '/tsmc-adr/';
      // 英文頁不能有中文（品質準則第 17 條）：證交所換成英文名稱
      const srcName = k => en && k === 'tw' ? 'Taiwan Stock Exchange' : adr.sources[k].name;
      const srcLink = k => '<a href="' + esc(adr.sources[k].url) + '" target="_blank" rel="noopener">' + esc(srcName(k)) + '</a>';
      const mentions = corpus[lang].filter(i => hit(i.text, T.words, en)).slice(0, 5).map(i => i.x);
      const rows = S.slice(-20).reverse().map(r => '<tr><td style="' + TD + ';text-align:left">' + md(r[0]) + '</td><td style="' + TD + ';font-weight:700">' + T.prem(r[1]) + '</td><td style="' + TD + '">' + money(r[2], 2)
        + '</td><td style="' + TD + '">' + money(r[3], 0) + '</td><td style="' + TD + '">' + money(r[4], 3) + '</td></tr>').join('');
      const html = head(null, T.h1, T.lead)
        + '<div class="glass fact rise d1"><small>' + T.now + '</small><b>' + T.prem(last[1]) + '</b><span>' + esc(T.line(last)) + '</span>'
        + '<span style="display:block;margin-top:4px">' + esc(T.chg(last[1] - prev[1])) + (en ? '. ' : '；') + esc(T.stat(win.length, avg, lo, hi)) + '</span>'
        + (stale ? '<span style="display:block;margin-top:4px;font-weight:700">' + esc(T.staleNote(dateText(last[0], en))) + '</span>' : '') + '</div>'
        + '<h2 class="sub-h">' + T.chartH(win.length) + '</h2><div class="glass rise d1" style="padding:16px 14px 10px">' + chart(en) + '</div>'
        + '<h2 class="sub-h">' + T.tableH + '</h2><div class="glass rise d1" style="padding:6px 10px;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px">'
        + '<thead><tr>' + T.cols.map((c, i) => '<th style="padding:9px 4px;font-size:12px;line-height:1.3;vertical-align:bottom;color:var(--muted);font-weight:700;text-align:' + (i ? 'right' : 'left') + '">' + c + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>'
        + '<p class="muted" style="font-size:13px;margin:10px 6px 0">' + T.src({ tw: srcLink('tw'), adr: srcLink('adr'), fx: srcLink('fx') }) + '</p>'
        + '<h2 class="sub-h">' + T.faqH + '</h2><div class="glass faq rise d1" style="padding:8px 4px">'
        + T.parts.map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h3 style="font-size:18px;margin:6px 0 8px">' + esc(x[0]) + '</h3><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('') + '</div>'
        + (mentions.length ? '<h2 class="sub-h">' + T.mention + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + T.note + '</p>';
      write(lang, { path: p, both: true, title: T.title, desc: T.desc, html, cta: T.cta, ld: [
        { '@context': 'https://schema.org', '@type': 'Dataset', name: T.h1, description: T.desc, url: SITE + base + p, inLanguage: en ? 'en' : 'zh-Hant',
          isAccessibleForFree: true, temporalCoverage: S[0][0] + '/' + last[0], dateModified: last[0], creator: ORG[lang],
          variableMeasured: T.cols.slice(1) },
        { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: en ? 'en' : 'zh-Hant',
          mainEntity: T.parts.map(x => ({ '@type': 'Question', name: x[0], acceptedAnswer: { '@type': 'Answer', text: x[1] } })) },
        crumbs([[T.home, base + '/'], [T.h1, base + p]])] });
    }
  }
  // ===== 共用：讀 data/latest 的檔案、折線圖 =====
  const readLatest = f => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest', f), 'utf8')); } catch (e) { return null; } };
  const md2 = d => { const t = ymd(d); return t.m + '/' + t.day; };
  const fmtN = (v, n) => Number(v).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
  // 折線圖（內嵌 SVG，顏色用網站變數，深淺色都清楚）。label：數字怎麼寫在圖上
  const lineChart = (rows, label, aria) => {
    const W = 640, H = 240, padL = 8, padR = 8, padT = 30, padB = 40;
    const vals = rows.map(r => r[1]), lo = Math.min(...vals), hi = Math.max(...vals), span = (hi - lo) || 1;
    const x = i => padL + (W - padL - padR) * (rows.length === 1 ? 0 : i / (rows.length - 1));
    const y = v => padT + (H - padT - padB) * (1 - (v - lo) / span);
    const pts = rows.map((r, i) => x(i).toFixed(1) + ',' + y(r[1]).toFixed(1)).join(' ');
    const lab = (tx, ty, t, a) => '<text x="' + tx + '" y="' + ty + '" text-anchor="' + a + '" style="fill:var(--muted);font-size:22px">' + esc(t) + '</text>';
    const last = rows[rows.length - 1];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(aria) + '" style="display:block;max-width:100%">'
      + '<polyline fill="none" style="stroke:var(--hi)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/>'
      + '<circle cx="' + x(rows.length - 1).toFixed(1) + '" cy="' + y(last[1]).toFixed(1) + '" r="4" style="fill:var(--hi)"/>'
      + lab(padL, 22, label(hi), 'start') + lab(padL, H - padB + 22, label(lo), 'start')
      + lab(W / 2, H - 4, dateText(rows[0][0], false) + ' – ' + dateText(last[0], false), 'middle') + '</svg>';
  };
  const TD2 = 'padding:9px 4px;border-top:1px solid var(--hair);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap';
  const TH2 = (c, i) => '<th style="padding:9px 4px;font-size:12px;line-height:1.3;vertical-align:bottom;color:var(--muted);font-weight:700;text-align:' + (i ? 'right' : 'left') + '">' + c + '</th>';
  const faqBox = parts => '<div class="glass faq rise d1" style="padding:8px 4px">'
    + parts.map(x => '<div style="padding:14px 22px;border-top:1px solid var(--hair)"><h3 style="font-size:18px;margin:6px 0 8px">' + esc(x[0]) + '</h3><p style="margin:0 0 8px;color:var(--ink2)">' + esc(x[1]) + '</p></div>').join('') + '</div>';
  const faqLd = (lang, parts) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang === 'en' ? 'en' : 'zh-Hant',
    mainEntity: parts.map(x => ({ '@type': 'Question', name: x[0], acceptedAnswer: { '@type': 'Answer', text: x[1] } })) });

  // ===== 新台幣匯率 /usd-twd/（英文 /en/usd-twd/）=====
  // 資料：data/latest/fx-twd.json（tool/fetch_tw.js）。美元兌新台幣近一年走勢＋其他主要貨幣；超過 7 天沒更新會寫明
  const fx = readLatest('fx-twd.json');
  if (fx && fx.usd && (fx.usd.series || []).length >= 30) {
    const U = fx.usd, S = U.series, yr = S.filter(r => (Date.parse(U.date) - Date.parse(r[0])) / 864e5 <= 366);
    const stale = (Date.parse(today) - Date.parse(U.date)) / 864e5 > 7;
    const pct = (a, b) => (a / b - 1) * 100;
    const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%';
    const NAMES = { EUR: ['歐元', 'Euro'], JPY: ['日圓', 'Japanese yen'], AUD: ['澳幣', 'Australian dollar'], CAD: ['加幣', 'Canadian dollar'], GBP: ['英鎊', 'British pound'], HKD: ['港幣', 'Hong Kong dollar'], SGD: ['新加坡幣', 'Singapore dollar'] };
    const F = {
      zh: { h1: '美元兌新台幣匯率', lead: '每天更新的美元兌新台幣參考匯率，附近一年走勢與其他主要貨幣',
        title: '美元兌新台幣匯率走勢：今日匯率與近一年變化｜早上五分鐘',
        desc: '美元兌新台幣今天多少？每天更新最新匯率、比前一日與一年前的變化和近一年走勢，另附歐元、日圓、澳幣、加幣、英鎊、港幣、新加坡幣兌新台幣',
        now: '1 美元兌新台幣', line: d => dateText(d, false) + '｜' + fx.source.name + ' 日線收盤',
        move: (a, b) => { const v = pct(a, b); return v === 0 ? '沒有變動' : '新台幣' + (v > 0 ? '貶值 ' : '升值 ') + Math.abs(v).toFixed(2) + '%'; },
        vsPrev: '比前一日', vsYear: (d, r) => '比一年前（' + dateText(d, false) + ' 的 ' + fmtN(r, 3) + '）',
        chartH: '近一年走勢', otherH: '其他貨幣兌新台幣', cols: ['貨幣', '1 單位兌新台幣', '比前一日', '比一年前'],
        otherNote: '正數代表外幣變貴（新台幣相對貶值），負數代表外幣變便宜', name: c => NAMES[c][0] + '（' + c + '）',
        parts: [
          ['匯率數字變大是升值還是貶值', '美元兌新台幣從 32 變成 33，代表 1 美元可以換到更多新台幣：美元變貴，新台幣貶值；反過來數字變小就是新台幣升值'],
          ['對住在海外的人有什麼影響', '新台幣貶值時，同樣的外幣可以換到更多新台幣，匯錢回台灣比較划算，但手上的台股和台幣存款換回外幣會變少；新台幣升值時剛好相反'],
          ['這裡的匯率和銀行一樣嗎', '這裡是國際市場的參考匯率，銀行實際買賣會再加上價差與手續費，現金匯率差距更大；實際換匯請以銀行公告為準'],
          ['匯率和台股有什麼關係', '外資買台股要先換成新台幣，大量買進時常伴隨新台幣升值，大量賣出時新台幣常會貶值，所以台股大漲大跌的日子，匯率也常跟著變動']],
        src: '資料來源：', staleNote: d => '資料來源暫時沒有更新，最新一筆是 ' + d, mention: '近期提到匯率的日報',
        note: '參考匯率，僅供參考，不構成投資或換匯建議', cta: ['人在海外，每天五分鐘看懂台灣財經', '每天早上送達，完全免費'], home: '早上五分鐘', words: ['新台幣', '匯率'] },
      en: { h1: 'US dollar to Taiwan dollar (USD/TWD)', lead: 'A daily reference rate for the US dollar against the Taiwan dollar, with a one-year chart and other major currencies.',
        title: 'USD to TWD exchange rate today and one-year chart | FiveMinute Daily',
        desc: 'How many Taiwan dollars is one US dollar worth today? The latest USD/TWD rate, its change from the previous day and a year ago, a one-year chart, plus EUR, JPY, AUD, CAD, GBP, HKD and SGD against the Taiwan dollar.',
        now: '1 US dollar in Taiwan dollars', line: d => dateText(d, true) + ' | ' + fx.source.name + ' daily close',
        move: (a, b) => { const v = pct(a, b); return v === 0 ? 'unchanged' : 'Taiwan dollar ' + (v > 0 ? 'down ' : 'up ') + Math.abs(v).toFixed(2) + '%'; },
        vsPrev: 'From the previous day', vsYear: (d, r) => 'From a year ago (' + fmtN(r, 3) + ' on ' + dateText(d, true) + ')',
        chartH: 'Last 12 months', otherH: 'Other currencies in Taiwan dollars', cols: ['Currency', 'TWD per unit', '1 day', '1 year'],
        otherNote: 'A positive change means the foreign currency got more expensive (the Taiwan dollar weakened).', name: c => NAMES[c][1] + ' (' + c + ')',
        parts: [
          ['Does a higher number mean the Taiwan dollar is stronger?', 'No. If USD/TWD goes from 32 to 33, one US dollar buys more Taiwan dollars: the US dollar got stronger and the Taiwan dollar weaker. A lower number means a stronger Taiwan dollar.'],
          ['What does it mean if I live outside Taiwan?', 'When the Taiwan dollar weakens, the same foreign money buys more Taiwan dollars, so sending money to Taiwan goes further, but Taiwan stocks and savings are worth less once converted back. When it strengthens, the opposite happens.'],
          ['Is this the rate my bank will give me?', 'No. This is a market reference rate. Banks add a spread and fees, and cash rates differ even more. Check your bank\'s posted rate before exchanging money.'],
          ['How is the exchange rate linked to Taiwan stocks?', 'Foreign investors need Taiwan dollars to buy Taiwan stocks, so heavy foreign buying often comes with a stronger Taiwan dollar and heavy selling with a weaker one. Big days in Taiwan stocks often move the currency too.']],
        src: 'Source: ', staleNote: d => 'The data source has not updated recently. Latest figures are from ' + d + '.', mention: 'Recent issues that mention the Taiwan dollar',
        note: 'Reference rates for information only, not investment or currency exchange advice.', cta: ['Taiwan\'s markets in five minutes a day, wherever you live', 'Free, in your inbox every morning.'], home: 'FiveMinute Daily', words: ['Taiwan dollar', 'TWD'] },
    };
    for (const lang of ['zh', 'en']) {
      const en = lang === 'en', base = en ? '/en' : '', T = F[lang], p = '/usd-twd/', SEP = en ? '. ' : '；';
      const mentions = corpus[lang].filter(i => hit(i.text, T.words, en)).slice(0, 5).map(i => i.x);
      const others = (fx.others || []).filter(o => NAMES[o.code]);
      const dp = c => c === 'JPY' ? 4 : 3;
      const html = head(null, T.h1, T.lead)
        + '<div class="glass fact rise d1"><small>' + T.now + '</small><b>' + fmtN(U.rate, 3) + '</b><span>' + esc(T.line(U.date)) + '</span>'
        + '<span style="display:block;margin-top:4px">' + esc(T.vsPrev + (en ? ': ' : '：') + T.move(U.rate, U.prev)) + (U.year_ago ? esc(SEP + T.vsYear(U.year_ago_date, U.year_ago) + (en ? ': ' : '：') + T.move(U.rate, U.year_ago)) : '') + '</span>'
        + (stale ? '<span style="display:block;margin-top:4px;font-weight:700">' + esc(T.staleNote(dateText(U.date, en))) + '</span>' : '') + '</div>'
        + '<h2 class="sub-h">' + T.chartH + '</h2><div class="glass rise d1" style="padding:16px 14px 10px">' + lineChart(yr, v => fmtN(v, 2), T.h1 + ': ' + fmtN(yr[0][1], 3) + ' → ' + fmtN(U.rate, 3)) + '</div>'
        + (others.length ? '<h2 class="sub-h">' + T.otherH + '</h2><div class="glass rise d1" style="padding:6px 10px;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px">'
          + '<thead><tr>' + T.cols.map(TH2).join('') + '</tr></thead><tbody>'
          + others.map(o => '<tr><td style="' + TD2 + ';text-align:left;white-space:normal">' + esc(T.name(o.code)) + '</td><td style="' + TD2 + ';font-weight:700">' + fmtN(o.rate, dp(o.code)) + '</td><td style="' + TD2 + '">' + sgn(pct(o.rate, o.prev))
            + '</td><td style="' + TD2 + '">' + (o.year_ago ? sgn(pct(o.rate, o.year_ago)) : '—') + '</td></tr>').join('')
          + '</tbody></table></div><p class="muted" style="font-size:13px;margin:10px 6px 0">' + esc(T.otherNote) + (en ? ' Rates as of ' : '｜') + dateText(others[0].date, en) + (en ? '.' : '') + '</p>' : '')
        + '<p class="muted" style="font-size:13px;margin:10px 6px 0">' + T.src + '<a href="' + esc(fx.source.url) + '" target="_blank" rel="noopener">' + esc(fx.source.name) + '</a></p>'
        + '<h2 class="sub-h">' + (en ? 'Questions' : '常見問題') + '</h2>' + faqBox(T.parts)
        + (mentions.length ? '<h2 class="sub-h">' + T.mention + '</h2><div class="glass list">' + mentions.map(x => issueRow(x, en)).join('') + '</div>' : '')
        + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + T.note + '</p>';
      write(lang, { path: p, both: true, title: T.title, desc: T.desc, html, cta: T.cta, ld: [
        { '@context': 'https://schema.org', '@type': 'Dataset', name: T.h1, description: T.desc, url: SITE + base + p, inLanguage: en ? 'en' : 'zh-Hant',
          isAccessibleForFree: true, temporalCoverage: S[0][0] + '/' + U.date, dateModified: U.date, creator: ORG[lang] },
        faqLd(lang, T.parts), crumbs([[T.home, base + '/'], [T.h1, base + p]])] });
    }
  }

  // ===== 台股休市日 /twse-holidays/（英文 /en/twse-holidays/）=====
  // 資料：data/latest/twse-holidays.json（臺灣證券交易所公告，今年與明年）。週末本來就休市，不列；
  // 「開始交易日」「最後交易日」（開紅盤、封關）照常交易，另外標示
  const hol = readLatest('twse-holidays.json');
  const yearsH = hol && hol.years ? Object.keys(hol.years).sort() : [];
  if (yearsH.length) {
    const tradeDay = d => /開始交易日|最後交易日/.test(d.name);
    const weekday = d => { const w = ymd(d.date).w; return w > 0 && w < 6; };
    const clean = t => String(t).replace(/[。\s]+$/, '').replace(/\s*\/\s*/g, '／');
    const EN_TRADE = { '國曆新年開始交易日': 'First trading day of the year', '農曆春節前最後交易日': 'Last trading day before Lunar New Year', '農曆春節後開始交易日': 'First trading day after Lunar New Year' };
    const enName = d => tradeDay(d) ? (EN_TRADE[clean(d.name)] || '') : /No Trading/i.test(d.en) ? 'No trading (settlement only)' : /^Adjusted Holiday$/i.test(d.en) ? 'Adjusted holiday' : (d.en || 'Market closed').replace(/[’]/g, '\'');
    const thisYear = today.slice(0, 4), nextYear = String(Number(thisYear) + 1);
    const main = hol.years[nextYear] && today.slice(5) >= '10-01' ? nextYear : (hol.years[thisYear] ? thisYear : yearsH[yearsH.length - 1]);
    const closedOf = y => (hol.years[y] || []).filter(d => !tradeDay(d) && weekday(d));
    const nextClose = yearsH.flatMap(closedOf).find(d => d.date >= today);
    const H2 = {
      zh: { h1: main + ' 台股休市日', title: main + ' 台股休市日：全年休市日與封關、開紅盤日期｜早上五分鐘',
        desc: main + ' 年台股哪幾天休市？臺灣證券交易所公告的全年休市日、農曆春節封關與開紅盤日期，以及颱風假等臨時休市的說明',
        lead: '臺灣證券交易所公告的休市日（只列平日，週末本來就休市），以及春節前後照常交易的封關、開紅盤日',
        next: '下一個休市日', week: d => '（' + WEEK[ymd(d).w] + '）', count: (y, n) => y + ' 年平日休市共 ' + n + ' 天',
        yearH: y => y + ' 年', rest: y => y + ' 年還沒到的休市日', trade: '照常交易', none: '今年已經沒有休市日',
        parts: [
          ['台股的交易時間', '一般交易時段是台北時間週一到週五上午 9 點到下午 1 點半，週末與國定假日休市'],
          ['什麼是封關和開紅盤', '封關是農曆春節前最後一個交易日，開紅盤是春節後第一個交易日；春節前通常還有一兩天「市場無交易，僅辦理結算交割」，這幾天不能買賣股票'],
          ['什麼是補假', '國定假日遇到週末時，會在前一個週五或下一個週一補放一天，這一天台股也休市'],
          ['颱風假台股會休市嗎', '台北市宣布停止上班時，台股通常會跟著休市，以證交所當天公告為準，這種臨時休市不會出現在上面的表'],
          ['台股休市時，美股會開嗎', '台股和美股的假日不同：台股休市、美股照常交易的日子，台積電 ADR 等在美國掛牌的台灣公司股票仍會變動，台股開盤後才會反映']],
        src: '資料來源：', mention: '相關頁面', adr: '台積電 ADR 溢價', fx: '新台幣匯率',
        note: '日期以臺灣證券交易所公告為準', cta: ['人在海外，每天五分鐘看懂台灣財經', '每天早上送達，完全免費'], home: '早上五分鐘' },
      en: { h1: 'Taiwan stock market holidays ' + main, title: 'Taiwan stock market holidays ' + main + ': TWSE closures and trading days | FiveMinute Daily',
        desc: 'When is the Taiwan stock market closed in ' + main + '? Every weekday closure announced by the Taiwan Stock Exchange, the last and first trading days around Lunar New Year, and what happens on typhoon days.',
        lead: 'Weekday closures announced by the Taiwan Stock Exchange (weekends are always closed), plus the trading days just before and after Lunar New Year.',
        next: 'Next market holiday', week: d => ' (' + WEEK_EN[ymd(d).w] + ')', count: (y, n) => n + ' weekday closures in ' + y,
        yearH: y => String(y), rest: y => 'Remaining closures in ' + y, trade: 'Trading day', none: 'No closures left this year',
        parts: [
          ['What are Taiwan\'s trading hours?', 'The regular session runs 9:00 am to 1:30 pm Taipei time, Monday to Friday. The market is closed on weekends and public holidays.'],
          ['What happens around Lunar New Year?', 'There is a last trading day before the holiday and a first trading day after it. In between, the exchange usually has one or two "no trading, settlement only" days when you cannot buy or sell shares.'],
          ['What is an adjusted holiday?', 'When a public holiday falls on a weekend, the Friday before or the Monday after is given as a day off, and the stock market is closed that day too.'],
          ['Does the market close for typhoons?', 'When Taipei City suspends work for a typhoon, the stock market usually closes as well. The exchange announces it on the day, so these closures are not in the table.'],
          ['Is the US market open when Taiwan is closed?', 'Often, yes, since the holidays differ. On those days, US-listed Taiwanese stocks such as the TSMC ADR keep trading, and the Taiwan market catches up when it reopens.']],
        src: 'Source: ', mention: 'Related pages', adr: 'TSMC ADR premium', fx: 'USD/TWD rate',
        note: 'Dates as announced by the Taiwan Stock Exchange.', cta: ['Taiwan\'s markets in five minutes a day, wherever you live', 'Free, in your inbox every morning.'], home: 'FiveMinute Daily' },
    };
    const row = (d, en, T) => {
      const name = en ? enName(d) : clean(d.name);
      if (!name) return '';
      const trade = tradeDay(d), past = d.date < today;
      return '<tr style="' + (past ? 'opacity:.55' : '') + '"><td style="' + TD2 + ';text-align:left;width:5.5em">' + md2(d.date) + '<span class="muted" style="font-size:12px">' + T.week(d.date) + '</span></td>'
        + '<td style="' + TD2 + ';text-align:left;white-space:normal">' + esc(name) + (trade ? ' <span style="font-size:12px;font-weight:700;color:var(--hi)">' + T.trade + '</span>' : '') + '</td></tr>';
    };
    for (const lang of ['zh', 'en']) {
      const en = lang === 'en', base = en ? '/en' : '', T = H2[lang], p = '/twse-holidays/';
      const src = hol.source, srcHtml = T.src + '<a href="' + esc(en ? src.url_en : src.url) + '" target="_blank" rel="noopener">' + esc(en ? src.name_en : src.name) + '</a>';
      const table = (y, onlyFuture) => {
        const list = (hol.years[y] || []).filter(d => weekday(d) && (!onlyFuture || d.date >= today));
        return list.length ? '<div class="glass rise d1" style="padding:6px 10px"><table style="width:100%;border-collapse:collapse;font-size:14px"><tbody>' + list.map(d => row(d, en, T)).join('') + '</tbody></table></div>'
          : '<p class="muted" style="margin:0 6px">' + T.none + '</p>';
      };
      const order = [main].concat(yearsH.filter(y => y !== main));
      const html = head(null, T.h1, T.lead)
        + (nextClose ? '<div class="glass fact rise d1"><small>' + T.next + '</small><b>' + md2(nextClose.date) + esc(T.week(nextClose.date)) + '</b><span>' + esc(en ? enName(nextClose) : clean(nextClose.name)) + (en ? ' | ' : '｜') + dateText(nextClose.date, en) + '</span>'
          + '<span style="display:block;margin-top:4px">' + esc(T.count(main, closedOf(main).length)) + '</span></div>' : '')
        + order.map(y => '<h2 class="sub-h">' + esc(y === thisYear && y !== main ? T.rest(y) : T.yearH(y)) + '</h2>' + table(y, y === thisYear && y !== main)).join('')
        + '<p class="muted" style="font-size:13px;margin:10px 6px 0">' + srcHtml + '</p>'
        + '<h2 class="sub-h">' + (en ? 'Questions' : '常見問題') + '</h2>' + faqBox(T.parts)
        + '<h2 class="sub-h">' + T.mention + '</h2><div class="row" style="margin-top:0"><a class="btn ghost small" href="' + base + '/tsmc-adr/">' + T.adr + '</a><a class="btn ghost small" href="' + base + '/usd-twd/">' + T.fx + '</a></div>'
        + '<p class="muted" style="font-size:13px;margin:22px 6px 0">' + T.note + '</p>';
      write(lang, { path: p, both: true, title: T.title, desc: T.desc, html, cta: T.cta, ld: [faqLd(lang, T.parts), crumbs([[T.home, base + '/'], [T.h1, base + p]])] });
    }
  }
  // ===== 看懂公司 /companies/（英文 /en/companies/）：tool/company_pages.js =====
  require('./company_pages')({ ROOT, write, head, esc, crumbs, SITE, today, corpus, hit, issueRow, dateText });
  // ===== 影片 /videos/（英文 /en/videos/）：tool/video_pages.js =====
  require('./video_pages')({ ROOT, write, head, esc, crumbs, SITE, dateText });
  // ===== 供應鏈分析 /supply/（只有中文）：tool/supply_pages.js =====
  require('./supply_pages')({ OUT, ROOT, SITE, write, head, esc, crumbs, dateText });
  return urls;
};
