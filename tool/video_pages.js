// 影片 /videos/（英文 /en/videos/），由 tool/seo_pages.js 呼叫（2026-12-12，使用者要在刊頭加一個影片紀錄的分頁）。
// 不嵌入播放器：縮圖＋標題＋日期，點了到 YouTube（使用者：不用放整個影片，YouTube 連結跟縮圖就好）。
// 版面參考成熟的影音頁（商周影音、TED）：最上面放最新一集當主打，再依節目分區；長片 16:9 縮圖右下角標片長，短影音用直的 9:16；
// 每區最後一個「看全部」連到 YouTube；訂閱按鈕放在頁首和最下面。
// 資料：深度訪談 content/interviews.json；短影音 data/learning/views.json（tool/reach.js 每天 23:30 抓的 YouTube 上傳，精華片段 clip 不放）。
'use strict';
const fs = require('fs');
const path = require('path');

const CHANNEL = 'https://www.youtube.com/@fiveminutetoday';
const FB = 'https://www.facebook.com/profile.php?id=61596278114949';
const ID = /^[\w-]{11}$/;

module.exports = function buildVideoPages(o) {
  const { ROOT, write, head, esc, crumbs, SITE, dateText } = o;
  let eps = [];
  try { eps = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'interviews.json'), 'utf8')).episodes || []; } catch (e) { eps = []; }
  eps = eps.filter(e => ID.test(e.youtube || '') && !(e.at && Date.parse(e.at) > Date.now()))  // 排程還沒公開的集數先不放.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n);
  let posts = [];
  try { posts = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'learning', 'views.json'), 'utf8')).posts || {}); } catch (e) { posts = []; }
  const cjk = s => /[㐀-鿿]/.test(s || '');
  const shorts = posts.filter(p => p.platform === 'youtube' && p.type === 'video' && !p.clip && ID.test(p.item || '') && p.title)
    .sort((a, b) => String(b.published || b.date).localeCompare(String(a.published || a.date)));
  const md = (d, en) => { const [, m, day] = d.split('-').map(Number); return en ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + day : m + '/' + day; };
  const play = '<span class="vd-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>';
  const ext = ' target="_blank" rel="noopener"';

  for (const lang of ['zh', 'en']) {
    const en = lang === 'en', base = en ? '/en' : '';
    const T = en ? {
      h1: 'Videos', lead: 'A weekly long-form interview with full bilingual subtitles, plus a one-minute short on one story every day. All on YouTube.',
      sub: 'Subscribe on YouTube', fb: 'Follow on Facebook', iv: 'Deep-dive interviews', ivNote: 'One episode every weekend: the best parts of a landmark interview, translated line by line',
      ep: n => 'Episode ' + n, meta: e => e.chapters + ' parts · ' + e.words + ' words explained · English audio, Chinese and English subtitles', watch: 'Watch on YouTube',
      sh: 'Daily shorts', shNote: 'One story from the morning brief in about a minute', shAll: 'See all shorts on YouTube', ivAll: 'See all on YouTube',
      none: 'The first episode is on its way.', endH: 'Never miss a video', endP: 'New interview every weekend, new shorts every day.',
      title: 'Videos: weekly interviews and daily one-minute market shorts | FiveMinute Daily',
      desc: 'Watch FiveMinute Daily on YouTube: a weekly deep-dive interview with bilingual subtitles and vocabulary, and a one-minute short on one market story every day.',
      home: 'FiveMinute Daily', cta: ['Get the morning brief too', 'The written version arrives in your inbox every morning, free.'],
      lang: 'Chinese' } : {
      h1: '影片', lead: '每週一集深度訪談，逐句中英對照；每天 1 分鐘，看懂一則新聞。都在 YouTube 上',
      sub: '在 YouTube 訂閱', fb: '到 FB 追蹤每天的影片', iv: '深度訪談', ivNote: '每週末一集，精選經典訪談的關鍵段落，逐句翻譯、單字解說',
      ep: n => '第 ' + n + ' 集', meta: e => e.chapters + ' 段精選・' + e.words + ' 個單字・英文原音，中英字幕', watch: '到 YouTube 觀看',
      sh: '每日短影音', shNote: '從當天日報挑一則，1 分鐘講清楚', shAll: '在 YouTube 看全部短影音', ivAll: '在 YouTube 看全部',
      none: '第一集即將推出', endH: '不錯過每一支影片', endP: '每週末一集深度訪談，每天都有新的短影音',
      title: '影片：每週深度訪談與每日 1 分鐘財經短影音｜早上五分鐘',
      desc: '早上五分鐘的 YouTube 影片：每週一集深度訪談，逐句中英對照與單字解說；每天 1 分鐘財經短影音，看懂一則重要新聞',
      home: '早上五分鐘', cta: ['也訂閱每天的文字日報', '每天早上寄到信箱，完全免費'] };
    const ttl = e => en ? e.title_en || e.title : e.title;
    const yurl = id => 'https://www.youtube.com/watch?v=' + id;
    const card = (e, big) => '<a class="vd-card' + (big ? ' vd-hero glass' : '') + '" href="' + yurl(e.youtube) + '"' + ext + ' data-yt="' + e.youtube + '">'
      + '<span class="vd-th"><img src="https://i.ytimg.com/vi/' + e.youtube + '/' + (big ? 'maxresdefault' : 'hqdefault') + '.jpg" alt="" loading="' + (big ? 'eager' : 'lazy') + '" width="1280" height="720">' + play
      + (e.duration ? '<span class="vd-dur">' + esc(e.duration) + '</span>' : '') + '</span>'
      + '<span class="vd-tx"><small class="vd-k">' + esc(T.ep(e.n)) + '・' + esc(dateText(e.date, en)) + '</small>'
      + '<b>' + esc(ttl(e)) + '</b>'
      + (big ? '<span class="vd-d">' + esc(en ? e.desc_en || e.desc : e.desc) + '</span><small class="vd-m">' + esc(T.meta(e)) + '</small><span class="btn primary small vd-go">' + T.watch + ' ↗</span>' : '')
      + '</span></a>';
    const ivHtml = eps.length ? card(eps[0], true) + (eps.length > 1 ? '<div class="vd-grid">' + eps.slice(1).map(e => card(e)).join('') + '</div>' : '')
      : '<p class="muted" style="margin:0 6px">' + T.none + '</p>';
    const mine = shorts.filter(p => en ? !cjk(p.title) : cjk(p.title)).slice(0, 30);
    const shHtml = mine.length ? '<div class="vd-shorts">' + mine.map(p => '<a class="vd-s" href="https://www.youtube.com/shorts/' + p.item + '"' + ext + '>'
      + '<span class="vd-th"><img src="https://i.ytimg.com/vi/' + p.item + '/oar2.jpg" alt="" loading="lazy" width="270" height="480"></span>'
      + '<small>' + esc(md(p.date, en)) + '</small><b>' + esc(p.title) + '</b></a>').join('') + '</div>' : '';
    const subRow = '<div class="row vd-subs"><a class="btn primary small" href="' + CHANNEL + '?sub_confirmation=1"' + ext + '>' + T.sub + '</a><a class="btn ghost small" href="' + FB + '"' + ext + '>' + T.fb + '</a></div>';
    const html = head(null, T.h1, T.lead) + subRow
      + '<h2 class="sub-h">' + T.iv + '</h2><p class="vd-note">' + T.ivNote + '</p>' + ivHtml
      + (shHtml || !en ? '<h2 class="sub-h">' + T.sh + '</h2><p class="vd-note">' + T.shNote + '</p>' + shHtml
        + '<p class="vd-all"><a href="' + CHANNEL + '/shorts"' + ext + '>' + T.shAll + ' ↗</a></p>' : '')
      + '<div class="glass vd-end"><h2>' + T.endH + '</h2><p>' + T.endP + '</p>' + subRow + '</div>';
    const ld = [crumbs([[T.home, base + '/'], [T.h1, base + '/videos/']])];
    if (eps.length) ld.push({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: eps.map((e, i) => {
      const [mm, ss] = String(e.duration || '0:0').split(':').map(Number);
      return { '@type': 'ListItem', position: i + 1, item: { '@type': 'VideoObject', name: ttl(e), description: en ? e.desc_en || e.desc : e.desc,
        thumbnailUrl: 'https://i.ytimg.com/vi/' + e.youtube + '/maxresdefault.jpg', uploadDate: e.date + 'T20:00:00+08:00', duration: 'PT' + mm + 'M' + ss + 'S',
        contentUrl: yurl(e.youtube), embedUrl: 'https://www.youtube.com/embed/' + e.youtube } };
    }) });
    write(lang, { path: '/videos/', both: true, title: T.title, desc: T.desc, html, cta: T.cta, ld });
  }
};
