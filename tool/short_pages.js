// 短影音落地頁 /v/日期/（英文 /en/v/日期/；傍晚那支中文 /v/日期/b/，2026-12-03 起），由 tool/build_site.js 在部署時呼叫。
// 使用者 2026-11-27：Facebook 短影音觀看多，但看完影片到訂閱要點好幾步（「連結在個人檔案」→ 粉專 → 簡介 → 網站首頁）。
// 這一頁接著影片講：標題和影片一樣、影片的重點整理成文字，訂閱框放在第一屏（和首頁同一個訂閱框，品質準則第 9、20 條）。
// - 內容只來自 issues/日期/short.json（中文）與 issues/日期/en/short.json（英文）的旁白和出處，不另外寫
// - 不放進 sitemap、加 noindex：內容是當期日報的一小段，不讓搜尋引擎當成重複內容
// - 中英文同一天都有影片時，右上角語言切換互連；只有一種就連到另一種語言的首頁（第 18 條）
// - 訂閱來源的落地頁記成 short（site/index.html 的 SRC；docs/growth.md）
'use strict';
const fs = require('fs');
const path = require('path');

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WEEK = '日一二三四五六', WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (d, en) => {
  const [y, m, day] = d.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return en ? WEEK_EN[w] + ', ' + MON_EN[m - 1] + ' ' + day : m + '/' + day + '（' + WEEK[w] + '）';
};
const plain = t => String(t || '').replace(/\*/g, '').replace(/\s*\n\s*/g, ' ').trim();

const T = {
  zh: {
    kicker: d => d + '短影音', lead: '影片的重點整理在下面，不方便開聲音也能看',
    cta: ['也可以用 Email 或 Telegram 收', '每天早上送達，五分鐘讀完；完全免費，可隨時取消'],  // 上面先放「加入 LINE 好友」（site/index.html 的 lineFirst）
    said: '影片內容', src: '資料出處', full: '閱讀當天完整日報 →', more: '往期內容',
    title: t => '短影音：' + t + '｜早上五分鐘', join: '，',  // 旁白一句一行，接成段落要有逗號（2026-12-03：原本黏成一串）
  },
  en: {
    kicker: d => 'Short video · ' + d, lead: 'Here\'s what the video covered, in case you watched on mute.',
    cta: ['Understand the market news in five minutes a day', 'In your inbox every morning, free. Unsubscribe any time.'],
    said: 'What the video said', src: 'Sources', full: 'Read the full issue →', more: 'Past issues',
    title: t => 'Short video: ' + t + ' | FiveMinute Daily', join: ' ',
  },
};

// 讀一支短影音稿；格式不對就回 null（那一天不做落地頁，貼文會改連當期網頁）
function readShort(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!s || !s.title || !Array.isArray(s.scenes) || !s.scenes.length) return null;
    return s;
  } catch (e) { return null; }
}

function pageHtml(s, d, lang, base) {
  const L = T[lang];
  // 片尾不放進文字版：舊版的 cta 整場；新版（v4）的 question 只留問句，拿掉最後的道別句
  const said = x => x.type === 'question' ? x.lines.slice(0, -1) : x.lines;
  const scenes = s.scenes.filter(x => x.type !== 'cta' && Array.isArray(x.lines) && said(x).length);
  // 句子本身已經有標點（？！，）就不再補逗號
  const glue = a => a.reduce((o, t) => !o ? t : o + (/[，。？！：、,.?!:]$/.test(o) ? (L.join === ' ' ? ' ' : '') : L.join) + t, '');
  const paras = scenes.map(x => '<p style="margin:0 0 12px;color:var(--ink2)">' + esc(glue(said(x).map(plain))) + '</p>').join('');
  // 畫面下方的出處本來就以「資料：」「Source:」開頭，這裡統一放在「資料出處」後面，所以拿掉
  const sources = [...new Set(scenes.map(x => plain(x.source).replace(/^(資料來源|資料|來源)[：:]\s*|^(Sources?|Data)\s*:\s*/i, '')).filter(Boolean))];
  return '<div class="page-h rise"><p class="crumb">' + esc(L.kicker(dayText(d, lang === 'en'))) + '</p>'
    + '<h1>' + esc(plain(s.title)) + '</h1><p>' + esc(L.lead) + '</p></div>'
    + '<h2 class="sub-h">' + L.said + '</h2>'
    + '<div class="glass rise d1" style="padding:18px 22px 8px">' + paras + '</div>'
    + (sources.length ? '<p class="muted" style="font-size:13px;margin:14px 6px 0">' + L.src + (lang === 'en' ? ': ' : '：') + esc(sources.join(lang === 'en' ? '; ' : '；')) + '</p>' : '')
    + '<div class="row" style="margin-top:18px;gap:10px"><a class="btn primary" href="' + base + '/issues/' + d + '/">' + L.full + '</a>'
    + '<a class="btn ghost" href="' + (lang === 'en' ? '/en/issues/' : '/?archive') + '">' + L.more + '</a></div>';
}

// 回傳 { zh: [網址…], en: [網址…] }（只給檢查用，不進 sitemap）
module.exports = function buildShortPages({ OUT, ROOT, SITE, zhPage, enPage }) {
  const dir = path.join(ROOT, 'issues');
  const out = { zh: [], en: [] };
  const days = fs.readdirSync(dir).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  for (const d of days) {
    const got = { zh: readShort(path.join(dir, d, 'short.json')), en: readShort(path.join(dir, d, 'en', 'short.json')), b: readShort(path.join(dir, d, 'b', 'short.json')) };
    for (const key of ['zh', 'en', 'b']) {
      const s = got[key];
      if (!s) continue;
      const lang = key === 'en' ? 'en' : 'zh';
      const en = lang === 'en', base = en ? '/en' : '', p = '/v/' + d + '/' + (key === 'b' ? 'b/' : '');
      const both = key !== 'b' && !!got[en ? 'zh' : 'en'];  // 傍晚那支沒有英文版：語言切換連到英文首頁
      const url = SITE + base + p, title = T[lang].title(plain(s.title));
      const opt = {
        url, title, desc: plain(s.title), html: pageHtml(s, d, lang, base),
        page: { other: both ? (en ? '' : '/en') + p : (en ? '/' : '/en/'), cta: T[lang].cta, ctaAfter: '.page-h', lineFirst: !en },
        zhUrl: both ? SITE + p : '', enUrl: both ? SITE + '/en' + p : '',
        ld: { '@context': 'https://schema.org', '@type': 'WebPage', inLanguage: en ? 'en' : 'zh-Hant', name: plain(s.title), url },
      };
      let html = en ? enPage(opt) : zhPage(opt);
      html = html.replace('</title>', () => '</title>\n<meta name="robots" content="noindex">');
      const o = path.join(OUT, (base + p).replace(/^\//, ''));
      fs.mkdirSync(o, { recursive: true });
      fs.writeFileSync(path.join(o, 'index.html'), html);
      out[lang].push(base + p);
    }
  }
  return out;
};
