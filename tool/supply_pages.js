// 供應鏈分析 /supply/、/supply/<上線日>/（只有中文），由 tool/seo_pages.js 在部署時呼叫。
// 使用者 2026-12-23：不用再排到粉專「早晨日報」，「排程放在早上五分鐘的網站裡面就好」。
// 文章在 notes/watch/日期-影片ID.md（tool/watch.js 做筆記，routine/supply-prompt.txt 查證撰稿），哪一天上線記在 state/watch.json 的 slot：
// 台北那天早上 post_hour 點以後部署才會出現，還沒到的不會先放上去。
// 另外寫一份 /supply/index.json（現在網站上有哪幾篇、內容指紋 v）：
//   tool/watch.js due 拿它判斷「該上線的上了沒」，後台與老闆 App（lib/morning_data.mjs）拿它顯示「已上線」，不靠時間猜。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PATH = '/supply/';
const slotTime = (slot, hour) => Date.parse(slot + 'T' + String(hour).padStart(2, '0') + ':00:00+08:00');

// 文章裡單獨一行「![替代文字](圖檔名)」：圖放在 notes/watch/pics/影片ID/，網站照那個位置放（使用者 2026-12-28 要文章配分析圖）
const PIC = /^!\[(.*?)\]\(([\w-]+\.(?:webp|png|jpg))\)$/;
const noPics = md => md.replace(/^!\[.*\]\(.*\)\n+/gm, '');  // 只要文字的地方用（Telegram 私訊）
const picFile = (id, name) => 'notes/watch/pics/' + id + '/' + name;

// 文章檔 → { title, lead, blocks:[{ h } | { p } | { ul:[…] }], source, refs:[{ name, url }], meta }
// 2026-12-28 起的查證版（meta.style 是 research）：連續幾行是一組，存成同一個 p（用換行隔開）；「資料來源：」後面每行「名稱｜網址」
// 兩種寫法都吃得下：故事版（段落）和 12/20 以前的列點版（・開頭）；「---」或「資料來源」以後是出處，頁面自己排
function parse(md) {
  const meta = JSON.parse((md.match(/^<!-- (\{.*\}) -->/) || [])[1] || '{}');
  const text = md.replace(/^<!--.*-->\n/, '');
  if (meta.style === 'research') return parseResearch(text, meta);
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const end = lines.findIndex(l => /^(-{3,}|資料來源)/.test(l));
  const body = end < 0 ? lines : lines.slice(0, end);
  const ti = body.findIndex(l => /^【.*】$/.test(l));
  const title = ti < 0 ? '' : body[ti].slice(1, -1).trim();
  const blocks = [];
  body.filter((l, i) => i !== ti).forEach(l => {
    const last = blocks[blocks.length - 1];
    if (/^◆/.test(l)) blocks.push({ h: l.replace(/^◆\s*/, '') });
    else if (/^・/.test(l)) { const t = l.replace(/^・\s*/, ''); if (last && last.ul) last.ul.push(t); else blocks.push({ ul: [t] }); }
    else blocks.push({ p: l });
  });
  const src = lines.filter(l => /^資料來源/.test(l)).pop() || '';
  return { title, lead: (blocks.find(b => b.p) || {}).p || '', blocks, source: (src.match(/〈(.*)〉/) || [])[1] || meta.title || '', refs: [], meta };
}
function parseResearch(text, meta) {
  const lines = text.split('\n').map(l => l.trim()), end = lines.findIndex(l => /^資料來源/.test(l)), body = end < 0 ? lines : lines.slice(0, end);
  const ti = body.findIndex(l => /^【.*】$/.test(l)), blocks = [];
  let open = false;  // 空行就是一組結束
  const cells = l => l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  body.forEach((l, i) => {
    if (!l || i === ti) { open = false; return; }
    const pic = l.match(PIC);
    if (pic) { blocks.push({ img: pic[2], alt: pic[1] }); open = false; }
    else if (/^◆/.test(l)) { blocks.push({ h: l.replace(/^◆\s*/, '') }); open = false; }
    else if (/^・/.test(l)) { const t = l.replace(/^・\s*/, ''), last = blocks[blocks.length - 1]; if (last && last.ul && /^・/.test(body[i - 1] || '')) last.ul.push(t); else blocks.push({ ul: [t] }); open = false; }
    else if (/^\|.*\|$/.test(l)) { const last = blocks[blocks.length - 1]; if (last && last.table && /^\|/.test(body[i - 1] || '')) last.table.push(cells(l)); else blocks.push({ table: [cells(l)] }); open = false; }  // 表格：每行「| 甲 | 乙 |」，第一行是欄名（使用者 2026-12-29：要靠文章完整理解供應鏈）
    else if (open) blocks[blocks.length - 1].p += '\n' + l;
    else { blocks.push({ p: l }); open = true; }
  });
  const refs = end < 0 ? [] : lines.slice(end + 1).map(l => l.match(/^(.+?)\s*｜\s*(https?:\/\/\S+)$/)).filter(Boolean).map(m => ({ name: m[1], url: m[2] }));
  const lead = ((blocks.find(b => b.p) || {}).p || '').replace(/([，、？?！!])?\n/g, (m, p) => p || '，');
  return { title: ti < 0 ? '' : body[ti].slice(1, -1).trim(), lead, blocks, source: meta.title || '', refs, meta };
}

// 一塊的純文字：Facebook 貼文用。表格一列變一段，欄名放在內容前面
const plainText = b => b.h ? ['◆ ' + b.h] : b.ul ? [b.ul.map(x => '・' + x).join('\n')] : b.table ? b.table.slice(1).map(row => row[0] + '\n' + row.slice(1).map((c, i) => b.table[0][i + 1] + '：' + c).join('\n')) : b.p ? [b.p.replace(/\n/g, '，')] : [];

// 到 now 為止該在網站上的文章，新的在前。all：連還沒到時間的也列（預覽用）
function articles(ROOT, now = Date.now(), all) {
  const J = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch (e) { return d; } };
  const seen = J('state/watch.json', {}).seen || {}, hour = ((J('data/watch/channels.json', {}) || {}).settings || {}).post_hour || 7;
  return Object.entries(seen).filter(([, v]) => v.slot && v.file && fs.existsSync(path.join(ROOT, v.file)) && (all || slotTime(v.slot, hour) <= now)).map(([id, v]) => {
    const md = fs.readFileSync(path.join(ROOT, v.file), 'utf8').replace(/\r\n/g, '\n'), a = parse(md);
    const pic = v.file.replace(/\.md$/, '.jpg');
    return Object.assign(a, { id, slot: v.slot, at: new Date(slotTime(v.slot, hour)).toISOString(), channel: a.meta.channel || v.channel || '', minutes: a.meta.minutes || 0,
      pic: fs.existsSync(path.join(ROOT, pic)) ? pic : '', v: crypto.createHash('sha1').update(md).digest('hex').slice(0, 10) });
  }).filter(a => a.title && a.blocks.length).sort((a, b) => b.slot.localeCompare(a.slot));
}

const socialPics = (ROOT, id) => { const d = path.join(ROOT, 'notes/watch/pics', id, 'social'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)) : []; };

// 後台〈製作方式〉的資料：規範（research/supply-style.json）＋現在的設定＋範本那篇的圖。tool/admin_bundle.js 部署時放進 bot.json
function style(ROOT) {
  const J = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), s = J('research/supply-style.json'), set = J('data/watch/channels.json').settings, { COLOR, MAX_CHARS, DEMO } = require('./supply_art');
  s.draw.forEach(x => { x.r = x.r.replace('{chars}', MAX_CHARS); });
  s.color = s.color.map(([t, k, use]) => ({ t, hex: COLOR[k], use }));
  const ver = f => crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, picFile(DEMO, f)))).digest('hex').slice(0, 8);
  s.charts.forEach(c => { c.pic = PATH + 'kinds-s' + c.n + '.jpg?v=' + ver('social/' + c.n + '.jpg'); });
  delete s['_說明'];
  return s;
}

function build(o) {
  const { OUT, ROOT, SITE, write, head, esc, crumbs, dateText } = o;
  const list = articles(ROOT, o.now, o.all);
  const dir = path.join(OUT, 'supply');
  fs.mkdirSync(dir, { recursive: true });
  // 圖的網址帶內容指紋：換圖以後不會看到瀏覽器存著的舊圖
  const put = (from, name) => { const b = fs.readFileSync(path.join(ROOT, from)); fs.writeFileSync(path.join(dir, name), b); return PATH + name + '?v=' + crypto.createHash('sha1').update(b).digest('hex').slice(0, 8); };
  list.forEach(a => {
    if (a.pic) a.src = put(a.pic, a.slot + '.jpg');
    a.blocks = a.blocks.filter(b => !b.img || fs.existsSync(path.join(ROOT, picFile(a.id, b.img))));
    a.blocks.forEach(b => { if (b.img) b.src = put(picFile(a.id, b.img), a.slot + '-' + b.img); });
  });

  list.forEach(a => socialPics(ROOT, a.id).forEach(f => put(picFile(a.id, 'social/' + f), a.slot + '-s' + f)));  // 正方形那組：FB、YouTube 用，後台〈製作方式〉看得到

  socialPics(ROOT, '_kinds').forEach(f => put(picFile('_kinds', 'social/' + f), 'kinds-s' + f));  // 版型示範，後台〈製作方式〉用

  const url = a => PATH + a.slot + '/', yt = a => 'https://www.youtube.com/watch?v=' + a.id;
  const img = a => a.src || 'https://i.ytimg.com/vi/' + a.id + '/hqdefault.jpg';
  const chars = a => a.blocks.reduce((n, b) => n + (b.h || b.p || (b.ul || []).join('') || (b.table || []).flat().join('')).length, 0);
  const mins = a => Math.max(1, Math.round(chars(a) / 350));
  // pic、lead、mins：後台〈供應鏈分析〉照網站的版面顯示（2026-12-24）
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ items: list.map(a => ({ slot: a.slot, id: a.id, title: a.title, channel: a.channel, url: PATH + a.slot + '/', v: a.v, pic: img(a), lead: a.lead, mins: mins(a), refs: a.refs.length })) }));
  const from = a => a.refs.length ? '查證 ' + a.refs.length + ' 個來源' : '整理自' + esc(a.channel);
  const short = t => t.length > 110 ? t.slice(0, 108) + '…' : t;
  // 標題裡中文和中文之間的空格是停頓：在那裡換行，不要切在詞中間
  const ttl = t => { const p = esc(t).split(/(?<=[\u4e00-\u9fff]) (?=[\u4e00-\u9fff])/); return p.length > 1 ? p.map(x => '<span class="sa-t">' + x + '</span>').join(' ') : p[0]; };
  const card = (a, big) => '<a class="vd-card' + (big ? ' vd-hero glass' : '') + '" href="' + url(a) + '">'
    + '<span class="vd-th"><img src="' + img(a) + '" alt="" loading="' + (big ? 'eager' : 'lazy') + '" width="1280" height="720"></span>'
    + '<span class="vd-tx"><small class="vd-k">' + esc(dateText(a.slot)) + '・' + from(a) + '</small><b>' + esc(a.title) + '</b>'
    + (big ? '<span class="vd-d">' + esc(a.lead) + '</span><small class="vd-m">閱讀約 ' + mins(a) + ' 分鐘</small><span class="btn primary small vd-go">閱讀全文</span>' : '') + '</span></a>';

  const cta = ['每天早上五分鐘，看懂財經新聞', '每天早上寄到信箱，完全免費'];
  const lead = '晶片、算力、AI 與機器人背後的產業邏輯，一次弄懂一個問題，幾分鐘讀完';
  write('zh', { path: PATH, title: '供應鏈分析：晶片、算力與 AI 的產業邏輯｜早上五分鐘',
    desc: '晶片、算力、AI 與機器人背後的產業邏輯，一篇弄懂一個問題，幾分鐘讀完，附資料來源',
    html: head(null, '供應鏈分析', lead)
      + (list.length ? card(list[0], true) + (list.length > 1 ? '<h2 class="sub-h">之前的文章</h2><div class="vd-grid" style="margin-top:0">' + list.slice(1).map(a => card(a)).join('') + '</div>' : '')
        : '<p class="muted" style="margin:0 6px">第一篇即將上線</p>'),
    cta, ld: [crumbs([['早上五分鐘', '/'], ['供應鏈分析', PATH]])] });

  list.forEach(a => {
    const more = list.filter(x => x !== a).slice(0, 3);
    let first = true;
    const heads = a.blocks.filter(b => b.h).map(b => b.h), toc = heads.length > 3 ? '<nav class="sa-toc" aria-label="這篇的內容"><b>這篇的內容</b><ul>' + heads.map((t, i) => '<li><a href="#s' + (i + 1) + '">' + esc(t) + '</a></li>').join('') + '</ul></nav>' : '';
    let sec = 0;
    const body = a.blocks.map(b => {
      if (b.img) return '<figure class="sa-fig"><a href="' + b.src + '" target="_blank" rel="noopener"><img src="' + b.src + '" alt="' + esc(b.alt) + '" loading="lazy" width="1684" height="1190"></a></figure>';
      if (b.h) return '<h2' + (toc ? ' id="s' + (++sec) + '"' : '') + '>' + esc(b.h) + '</h2>';
      if (b.table) return '<div class="sa-tw"><table class="sa-tb"><thead><tr>' + b.table[0].map(c => '<th scope="col">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + b.table.slice(1).map(row => '<tr>' + row.map((c, i) => i ? '<td data-k="' + esc(b.table[0][i] || '') + '"><span>' + esc(c) + '</span></td>' : '<th scope="row">' + esc(c) + '</th>').join('') + '</tr>').join('') + '</tbody></table></div>';
      if (b.ul) return '<ul>' + b.ul.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
      const c = first ? ' class="sa-lead"' : ''; first = false; return '<p' + c + '>' + esc(b.p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
    const refs = '<section class="sa-refs"><h2>資料來源</h2><ul>' + a.refs.map(r => '<li><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.name) + '</a></li>').join('') + '</ul></section>';
    const html = '<article class="sa"><header class="page-h rise"><p class="crumb"><a href="' + PATH + '">← 供應鏈分析</a></p><h1>' + ttl(a.title) + '</h1>'
      + '<p class="sa-m">' + esc(dateText(a.slot)) + '・' + from(a) + '・閱讀約 ' + mins(a) + ' 分鐘</p></header>'
      + '<img class="sa-pic" src="' + img(a) + '" alt="" width="1280" height="720">'
      + toc + '<div class="sa-b">' + body + '</div>'
      + (a.refs.length ? refs : '<a class="glass sa-src" href="' + yt(a) + '" target="_blank" rel="noopener"><small>原影片' + (a.minutes ? '・約 ' + a.minutes + ' 分鐘' : '') + '</small><b>' + esc(a.source) + '</b><span>' + esc(a.channel) + '・到 YouTube 觀看 ↗</span></a>')
      + '<p class="sa-n">' + (a.refs.length ? '本文由 AI 查證與撰寫，依據列在資料來源，不構成投資建議' : '本文由 AI 依影片內容整理，數字與觀點來自影片，未另行查證，不構成投資建議') + '</p></article>'
      + (more.length ? '<h2 class="sub-h">更多供應鏈分析</h2><div class="vd-grid" style="margin-top:0">' + more.map(x => card(x)).join('') + '</div>' : '');
    write('zh', { path: url(a), title: a.title + '｜早上五分鐘', desc: short(a.lead), html, cta, og: (a.pic ? SITE : '') + img(a),
      ld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: short(a.lead), image: (a.pic ? SITE : '') + img(a), datePublished: a.at, dateModified: a.at, inLanguage: 'zh-Hant',
        mainEntityOfPage: SITE + url(a), author: { '@type': 'Organization', name: '早上五分鐘', url: SITE + '/' }, publisher: { '@type': 'Organization', name: '早上五分鐘', url: SITE + '/' }, isBasedOn: yt(a) },
        crumbs([['早上五分鐘', '/'], ['供應鏈分析', PATH], [a.title, url(a)]])] });
  });
}

module.exports = build;
Object.assign(module.exports, { articles, parse, plainText, slotTime, PATH, noPics, picFile, style });
