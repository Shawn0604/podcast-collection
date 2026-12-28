// 早上五分鐘：寄給訂閱者（由 .github/workflows/mail.yml 執行）
// - 讀 issues/DATE/sections.json，依每位訂閱者勾選的區塊組信（版面與 apps-script/Code.gs 的 assemble 相同），用 Gmail SMTP 寄出。
// - 訂閱者名單在 Google 試算表，經 Apps Script 網頁應用程式的 ?api=subscribers 讀取；寄完用 api=sent 回寫 last_sent。
//
// 環境變數：
//   GMAIL_USER, GMAIL_APP_PASSWORD   寄件帳號（fiveminute.brief）與它的應用程式密碼
//   SEND_API_KEY                     與 Apps Script 指令碼屬性 SEND_API_KEY 相同
//   MODE        live（寄給所有訂閱者）｜test（只寄給 ADMIN，主旨加 [測試]，不回寫）。預設 test
//   ISSUE       期數資料夾，例如 issues/2026-11-09 或 test/2026-11-08-v7。預設 issues/今天
//   TEST_LANG   en＝測試模式寄英文版給 ADMIN（要有 ISSUE/en/sections.json，或地區版 ISSUE/en-<地區>/sections.json）
//   GREETING    不寄日報，改處理那一天的節日祝福（greeting.yml 用，例如 2027-01-01，content/greetings.json）
//   TEST_REGION 測試英文版時寄哪個地區版：asia、europe、americas（預設 americas）
//   WAVE        寄哪個時段的讀者：asia（預設，routine 推上來就寄）、europe、americas（Apps Script 在倫敦早上 8 點、紐約早上 7 點觸發）
//   ONLY        live 模式只寄給這一位讀者（閱讀碼 viewId，16 碼小寫十六進位；後台「重寄今天這期給他」）：
//               不看時段、今天已收到也再寄一次；不貼 Telegram／Threads／Facebook／Instagram。找不到這位就什麼都不寄
//
// 英文版：
// - 地區版（使用者 2026-11-25）：issues/DATE/en-asia、en-europe、en-americas，各自以當地為主、在當地早上前寫好。
//   每個時段的英文讀者收自己地區那一版；那一版還沒有就依序改用其他英文版（enCandidates），寄出並寫進通知，不讓讀者收不到。
// - 舊的單一英文版 issues/DATE/en/（中文版的翻譯）：沒有地區版時照舊用，三個時段都寄它。
// - 試算表 lang 欄是 en 的讀者收英文版（Email、LINE 都是；見 docs/english.md）；英文版還沒推上來就先跳過（不標已寄），推上來會再觸發這支程式。
// - Telegram：中文頻道（TELEGRAM_CHANNEL_ZH）貼中文版；英文頻道（TELEGRAM_CHANNEL）有地區版時貼美洲版（在美洲時段那次貼），沒有時照舊在亞洲時段貼 en/。
'use strict';
const fs = require('fs');
const path = require('path');
// tool/build_site.js 也會 require 這個檔來組網頁版（不寄信，所以不載入 nodemailer）
const nodemailer = require.main === module ? require('nodemailer') : null;
const follow = require('./follow_block');
const layout = require('./pdf_layout');
const np = require('./no_period');  // 中文句尾不放句號（使用者 2026-12-19）  // 解析 routine 寫的每一則（C 版重新排版用）

const REPO = 'Shawn0604/podcast-collection';
const ADMIN = 'shawn901011@gmail.com';
const PUBLIC_URL = 'https://fiveminute.today';
const APP_URL = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
const ROUTINE_URL = 'https://claude.ai/code/routines/trig_01SWDjN5zW9Jxp8MiEWVJ7sr';
// 菜單在 site/menu.json：core 是每天精選的區塊（順序就是信裡的順序），其他是「你追的更新」
const MENU = follow.loadMenu();
const FOLLOW = follow.loadFollow();
const SECTIONS = MENU.menu.groups.find(g => g.id === 'core').items;
const KEYS = SECTIONS.map(s => s.key);
const ALL_KEYS = Object.keys(MENU.byKey);
const SENT_BATCH = 20;

const env = process.env;
const MODE = env.MODE === 'live' ? 'live' : 'test';
const WAVE = ['europe', 'americas'].indexOf(env.WAVE) >= 0 ? env.WAVE : 'asia';
const ONLY = /^[0-9a-f]{16}$/.test(env.ONLY || '') ? env.ONLY : '';
if (env.ONLY && !ONLY) throw new Error('ONLY 格式不對（要 16 碼閱讀碼）：' + env.ONLY);
const waveOf = r => ['europe', 'americas'].indexOf(r.wave) >= 0 ? r.wave : 'asia';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay(); // 0＝週日 … 6＝週六
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 英文版：網站在 /en/（site/en/index.html：訂閱、設定、評分），每期在 /en/issues/日期/
const siteUrl = lang => PUBLIC_URL + (lang === 'en' ? '/en/' : '/');
const manageUrl = (token, lang) => siteUrl(lang) + '?t=' + token;
const EN_NAME = 'FiveMinute Daily';
// 英文地區版各有自己的網頁 /en/issues/日期/<地區>/（tool/build_site.js）；舊的 en/ 在 /en/issues/日期/
const issuePath = (date, lang, region) => (lang === 'en' ? '/en' : '') + '/issues/' + date + '/' + (lang === 'en' && ['asia', 'europe', 'americas'].indexOf(region) >= 0 ? region + '/' : '');
const EN_REGIONS = ['asia', 'europe', 'americas'];
// 某個時段的英文讀者依序找哪幾份英文版：自己地區 → 舊的 en/ → 其他地區（越晚寫的越新，排前面）
function enCandidates(wave) {
  const order = { asia: ['en-asia', 'en', 'en-americas', 'en-europe'], europe: ['en-europe', 'en', 'en-asia', 'en-americas'], americas: ['en-americas', 'en', 'en-europe', 'en-asia'] };
  return order[wave] || order.asia;
}
// 讀一份英文版：有、格式對、日期和中文版一樣才用。回傳 { j, sub, err }；j.region＝地區（舊 en/ 沒有）
function loadEn(dir, sub, date) {
  const f = path.join(dir, sub, 'sections.json');
  if (!fs.existsSync(f)) return { j: null, sub, err: '' };
  let j = null;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return { j: null, sub, err: f + ' 不是合法 JSON：' + e.message }; }
  if (!j.subject || !j.sections || !j.sections.takeaways || j.date !== date) return { j: null, sub, err: f + ' 缺欄位或日期和中文版不同' };
  j.region = sub.indexOf('en-') === 0 ? sub.slice(3) : '';
  return { j, sub, err: '' };
}
function pickEn(dir, wave, date) {
  const errs = [];
  for (const sub of enCandidates(wave)) {
    const x = loadEn(dir, sub, date);
    if (x.err) errs.push(x.err);
    if (x.j) return { j: x.j, sub, errs, fallback: sub !== enCandidates(wave)[0] && EN_REGIONS.some(r => fs.existsSync(path.join(dir, 'en-' + r))) };
  }
  return { j: null, sub: enCandidates(wave)[0], errs, fallback: false };
}
const L = {
  zh: {
    name: '早上五分鐘', date: (d, wd) => Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8, 10)) + ' 日・週' + wd,
    meta: (n, m) => n + ' 則・約 ' + m + ' 分鐘', follow: c => '・你追蹤的 ' + c + ' 個項目有更新', web: '網頁版 →', sep: '・',
    rateQ: '本期內容對你有幫助嗎？', up: '👍 有幫助', down: '👎 普通',
    share: (a) => '覺得實用？分享給朋友：' + a, refLink: '你的推薦連結',
    fwd: a => '朋友轉寄給你的？' + a + '，每天早上送達', fwdLink: '免費訂閱', textFwd: '朋友轉寄給你的？免費訂閱：',
    nets: ['line', 'whatsapp', 'facebook'],
    fbFollow: a => '每天的 1 分鐘影片：' + a, fbFollowLink: '到 FB 追蹤',
    disclaimer: '本內容僅為資訊整理，不構成投資建議；摘要依各來源撰寫，細節請以原文為準',
    why: '你收到此信是因為訂閱了早上五分鐘　', manage: '修改訂閱設定或取消訂閱', archive: '往期內容',
    oneLine: '今天一句話', srcLink: '來源 →', readAll: '閱讀全文 →', listen: '收聽 →',
    textHead: (d, n, m) => '早上五分鐘 ' + d + '（' + n + ' 則・約 ' + m + ' 分鐘）', textWeb: '網頁版：', textSec: t => '\n【' + t + '】\n', textManage: '修改訂閱設定或取消訂閱：',
  },
  en: {
    name: EN_NAME, date: d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
    meta: (n, m) => n + ' items · about ' + m + ' min', follow: c => ' · ' + c + ' of your follows updated', web: 'Read on the web →', sep: ' · ',
    rateQ: 'Was today\'s issue useful?', up: '👍 Useful', down: '👎 Meh',
    share: (a) => 'Enjoying it? Share it: ' + a, refLink: 'your referral link',
    fwd: a => 'Forwarded by a friend? ' + a + ' and get it every morning.', fwdLink: 'Subscribe free', textFwd: 'Forwarded by a friend? Subscribe free: ',
    nets: ['whatsapp', 'linkedin', 'facebook'],
    disclaimer: 'For information only, not investment advice. Summaries are based on each source; check the original for details.',
    why: 'You are receiving this because you subscribed to ' + EN_NAME + '.', manage: 'Change preferences or unsubscribe', archive: 'Past issues',
    oneLine: 'Today in one line', srcLink: 'Source →', readAll: 'Read more →', listen: 'Listen →',
    textHead: (d, n, m) => EN_NAME + ' ' + d + ' (' + n + ' items, about ' + m + ' min)', textWeb: 'Read on the web: ', textSec: t => '\n[' + t + ']\n', textManage: 'Change preferences or unsubscribe: ',
  },
};
// 分享連結（docs/growth.md「分享與轉寄」）：只是一般網址，不載入任何社群平台的程式。
// 分享出去的是這一期的共用網頁（英文版連到 /en/issues/日期/，朋友打開時依他的時區看到他那一區），
// 帶分享者的推薦碼 ref（朋友訂閱後算他的推薦）和 src（後台「訂閱來源」看得出是哪個按鈕帶來的）。
// site/index.html 的 shareLinks() 是同一套網址，改一邊要改另一邊
const SHARE_NETS = {
  line: { name: 'LINE', url: (u, t) => 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(u) },
  whatsapp: { name: 'WhatsApp', url: (u, t) => 'https://wa.me/?text=' + encodeURIComponent(t + ' ' + u) },
  facebook: { name: 'Facebook', url: (u, t) => 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u) },
  linkedin: { name: 'LinkedIn', url: (u, t) => 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u) },
};
// FB 粉專（2026-12-16 使用者「都做」，FB 追蹤成長清單 7）：中文信尾放「到 FB 追蹤」；網址同 tool/video_pages.js FB
const FB_PAGE = 'https://www.facebook.com/profile.php?id=61596278114949';
const withParams = (u, ref, src) => u + '?' + (ref ? 'ref=' + ref + '&' : '') + 'src=' + src;
// ===== C 版（卡片晨報式，使用者 2026-12-19 選「簡單直接」）＋ A 報紙精品配色（同一天從三份配色樣稿選） =====
// 墨綠卡片（今天一句話＋今日重點三件：編號、粗體事實、灰字所以呢）→ 各區塊（墨綠小標＋上方細黑線）：
// 標題、摘要、墨綠左線「對你的影響／接下來看」、來源小字＋閱讀全文 → 市場數字 → 接下來要看。
// 內容全部來自 routine 寫的 sections.json，這裡只重排；哪一區解析不出來就照原本的 HTML 放，不會漏。
// 顏色（使用者 2026-12-27：「只需要圖卡有深色就好，這樣大家也會知道那是重點」，三種圖卡選「整張深綠」）：整封白底，只有今天一句話＋今日重點是墨綠卡片。
// 歡迎信、確認信（apps-script/Code.gs）用同一套：下面三段「共用外觀」兩邊要一字不差，tool/test_email_c.js 會比對。
// 這裡直接寫最後要的顏色；neutral() 只處理 routine 寫的 HTML
const A_BG = '#FFFFFF', A_INK = '#1B1F1D', A_BODY = '#333836', A_SUB = '#4A6257', A_LINE = '#DDE4E0', A_SOFT = '#F3F6F4';
// 墨綠卡片：白字、萊姆編號與連結（品牌色，和網站、LINE 一樣）
const CARD = { bg: '#0F3D2E', ink: '#FFFFFF', sub: '#BCC8C4', accent: '#C6F432', rule: '#355C4F' };
// 「對你的影響」的小標籤：萊姆底、深綠字。字色故意和 LINK 差一點，深色模式換 LINK 顏色時才不會連它一起換淺
const CHIP = 'display:inline-block;background:#C6F432;color:#0F3D2D;border-radius:4px;font-size:13px;line-height:1.7';
// 萊姆字、白字各包一層：平常只是普通的字，Gmail 才用混色固定顏色（見 GMAIL_CSS）
const cLime = t => '<span class="gc"><span class="gx"><span class="gd">' + t + '</span></span></span>';
const cWhite = t => '<span class="gs"><span class="gd">' + t + '</span></span>';
const cRule = '<div class="cr" style="height:1px;line-height:1px;font-size:0;background:' + CARD.rule + '"></div>';
// 整封信一種字體（使用者 2026-12-27：「字體我希望統一」）：黑體，和網站、LINE 一樣，只在最外層設一次；層次靠大小和粗細
const FONT = "-apple-system,'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const cChip = t => '<div style="margin:36px 0 2px;border-top:1px solid ' + A_INK + ';padding-top:10px;font-size:12px;font-weight:700;letter-spacing:2px;color:' + LINK + '">' + esc(t) + '</div>';
const cSafe = s => String(s || '').trim();
// dark：放在墨綠卡片裡（字縮成 22px，手機上才不會多一行只剩一個字）
function cOneLine(j, T_, dark) {
  const h = cSafe(j.__headline);
  if (!h || h.length > 80 || /(還沒|尚未|未經|未能|無法)(查證|證實)|未證實|unverified/i.test(h)) return '';
  return '<div style="margin:' + (dark ? '0 0 18px' : '24px 0 22px') + '"><div style="font-size:12px;font-weight:700;letter-spacing:2px;color:' + (dark ? CARD.accent : LINK) + '">' + (dark ? cLime(T_.oneLine) : T_.oneLine) + '</div>'
    + '<div style="font-size:' + (dark ? 22 : 24) + 'px;font-weight:700;line-height:1.5;color:' + (dark ? CARD.ink : A_INK) + ';margin-top:8px">' + (dark ? cWhite(esc(h)) : esc(h)) + '</div></div>';
}
// 墨綠卡片：今天一句話＋三件事。三件事解析不出來就回 null（assemble 改放原本的 HTML）；one 是空的就只放三件事
function cTakeaways(html, T_, one) {
  const p = layout.parseTakeaways(html);
  if (p.items.length < 3) return null;
  const rows = p.items.map((it, i) => {
    // 事實和「所以呢」：先找分號，沒有就找第一個句號（英文版常寫成兩句）
    const t = it.text.replace(/[。.]\s*$/, '');
    const cut = (t.match(/^(.{8,}?)[；;]\s*(.+)$/) || t.match(/^(.{8,}?)(?:。|\.\s)\s*(.+)$/) || [null, t, '']);
    const fact = cut[1].trim(), so = cut[2].trim();
    return (i || one ? cRule : '') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
      + '<td valign="top" style="width:34px;padding:15px 0 14px;font-size:28px;font-weight:700;line-height:1;color:' + CARD.accent + '">' + cLime(it.n) + '</td>'
      + '<td style="padding:13px 0 13px"><div style="font-size:17px;font-weight:700;line-height:1.5;color:' + CARD.ink + '">' + cWhite(esc(fact)) + '</div>'
      + (so || it.url ? '<div class="cs" style="font-size:15px;line-height:1.65;color:' + CARD.sub + ';margin-top:3px">' + (so ? cWhite(esc(so)) : '')
        + (it.url ? (so ? '　' : '') + '<a href="' + esc(it.url) + '" style="color:' + CARD.accent + ';text-decoration:none;white-space:nowrap">' + cLime(T_.srcLink) + '</a>' : '') + '</div>' : '')
      + '</td></tr></table>';
  }).join('');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px"><tr><td class="card" bgcolor="' + CARD.bg + '" style="background:' + CARD.bg + ';border-radius:12px;padding:' + (one ? '20px 18px 6px' : '6px 18px') + '">' + one + rows + '</td></tr></table>'
    + p.notes.map(n => '<div style="font-size:13px;color:' + A_SUB + ';margin:8px 2px">' + neutral(n) + '</div>').join('');
}
function cItems(html, T_) {
  const n = (String(html || '').match(ITEM_RE) || []).length;
  const its = layout.parseItems(html);
  if (!n || its.length !== n || its.some(x => !x)) return null;
  return its.map((it, k) => {
    const meta = it.meta.filter(m => !/^(依節目介紹|By show notes)$/i.test(m)).join('・');
    const pod = /^(Podcast)$/i.test(it.meta[0] || '');
    const box = it.tip ? '<div style="margin-top:12px;background:' + A_SOFT + ';border-radius:8px;padding:12px 14px;font-size:15px;line-height:1.7;color:' + A_INK + '"><b class="gk" style="' + CHIP + '"><span class="gy"><span class="gd" style="padding:0 7px">' + esc(it.label) + '</span></span></b>　' + esc(it.tip)
      + (it.next ? '<br><b style="color:' + A_SUB + '">' + esc(it.nextLabel) + '</b>　<span style="color:' + A_SUB + '">' + esc(it.next) + '</span>' : '') + '</div>' : '';
    return '<div style="padding:12px 0 20px' + (k < its.length - 1 ? ';border-bottom:1px solid ' + A_LINE : '') + '">'
      + '<a href="' + it.url + '" style="font-size:20px;font-weight:700;line-height:1.45;color:' + A_INK + ';text-decoration:none">' + esc(it.title) + '</a>'
      + (it.sum ? '<div style="margin-top:8px;color:' + A_BODY + '">' + esc(it.sum) + '</div>' : '') + box
      + '<div style="font-size:12px;color:' + A_SUB + ';margin-top:12px;letter-spacing:.3px">' + (meta ? esc(meta) + '　' : '')
      + '<a href="' + it.url + '" style="color:' + LINK + ';text-decoration:none;white-space:nowrap">' + (pod ? T_.listen : T_.readAll) + '</a></div></div>';
  }).join('');
}
// 一則＝一個 16px 粗體標題連結（舊期數的「值得點嗎」、新期數的「對你的影響」都一樣有標題）
const ITEM_RE = /<a\s[^>]*font-size:16px[^>]*>/g;
// 閱讀碼：和 Apps Script viewId() 同一個算法。個人版網頁 /issues/日期/?v=閱讀碼（只能看，不能改設定）
const viewId = token => require('crypto').createHash('sha256').update('view:' + token).digest().subarray(0, 8).toString('hex');

// 收件匣預覽文字（Gmail、Apple Mail 在主旨下面顯示的那一行）：用「今天要記住的 3 件事」的前兩件。
// 放在信件最前面、看不見；後面補空白字元，避免預覽接著顯示刊頭的文字。
function preheader(S) {
  const t = String((S.takeaways && S.takeaways.html) || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/來源 →|Source →/g, '').replace(/(今天|本週)要記住的 3 件事|今日重點|本週重點|3 things to know today/, '').replace(/(^|\s)[1-3](\s|　)+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">'
    + esc(t.slice(0, 120)) + '&#847;&zwnj;&nbsp;'.repeat(60) + '</div>';
}

// ===== 組信（照搬 Code.gs 的 assemble，加上「你追的更新」） =====
// opts.web：網頁版（tool/build_site.js 用），不放「在網頁上看」
// 信件外觀照一般成熟日報：白底、深灰字、墨綠連結（#0F3D2E，和網站、LINE 同一個，白底對比 12:1）；紅綠只留給市場漲跌。
// routine 寫的 sections.json 照 check_digest 用葉綠連結、墨綠框線；照原樣放的那幾塊在這裡換成信件的顏色
const LINK = '#0F3D2E';
const NEUTRAL = { '#0F3D2E': A_INK, '#1F2328': A_INK, '#3F8F12': LINK, '#3E5A4F': A_INK,
  '#5E7268': A_SUB, '#66786F': A_SUB, '#6F837A': A_SUB, '#8A9A92': A_SUB, '#A9B7B0': A_SUB, '#E3EAE5': A_LINE };
const NEUTRAL_RE = new RegExp('((?:color:\\s*|solid\\s+))(' + Object.keys(NEUTRAL).join('|') + ')', 'gi');
const neutral = h => String(h || '')
  .replace(/border-left:4px solid #(?:0F3D2E|1F2328|1A1A1A);padding:4px 0 4px 14px;/gi, 'background:' + A_SOFT + ';border-radius:8px;padding:14px 16px;')
  .replace(/<b style="color:#3F8F12">/gi, '<b style="color:' + A_INK + '">')
  // 每則大標題：黑色粗體＋墨綠底線＋墨綠箭頭，一看就知道可以點
  .replace(/(<a\s[^>]*?)font-size:16px;font-weight:700;color:#3F8F12;text-decoration:underline([^>]*>)([\s\S]*?)<\/a>/gi,
    (m, a, b, t) => a + 'font-size:16px;font-weight:700;color:' + A_INK + ';text-decoration:underline;text-decoration-color:' + LINK + ';text-underline-offset:3px' + b + t + '<span style="color:' + LINK + ';text-decoration:none">&nbsp;→</span></a>')
  .replace(/border:1\.5px solid #3F8F12/gi, 'border:1px solid #3F8F12')
  .replace(NEUTRAL_RE, (m, p, c) => p + NEUTRAL[c.toUpperCase()]);
// 刊頭：logo＋刊名，右邊日期，下面一條細線
const masthead = (base, date, wd, lang) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
  + '<td style="font-size:26px;font-weight:700;letter-spacing:' + (lang === 'en' ? '0' : '2px') + ';color:' + A_INK + ';line-height:1.3">' + L[lang || 'zh'].name + '</td>'
  + (date ? '<td align="right" style="font-size:12px;letter-spacing:.5px;color:' + A_SUB + ';white-space:nowrap">' + L[lang || 'zh'].date(date, wd) + '</td>' : '')
  + '</tr></table><div style="border-top:2px solid ' + A_INK + ';border-bottom:1px solid ' + A_INK + ';height:3px;margin:12px 0 10px"></div>';

// 節日祝福信（tool/greeting.js、content/greetings.json）：單獨一封，只有一張賀圖和一句祝福，和日報分開。g＝那一天那個語言的內容
function greetingMail(g, token, lang) {
  const en = lang === 'en', url = token ? manageUrl(token, lang) : '', name = en ? EN_NAME : '早上五分鐘', off = en ? 'Manage or unsubscribe' : '修改或退訂';
  // 祝福只在逗號換行，詞不會斷成兩半
  const line = esc(g.text).split(/(?<=，|, )/).map(x => '<span style="display:inline-block">' + x + '</span>').join('');
  const html = '<div style="max-width:600px;margin:0 auto;background:' + A_BG + ';padding:20px 20px 28px;font-family:' + FONT + ';color:' + A_INK + ';font-size:18px;line-height:1.7;text-align:center">'
    + '<img src="' + esc(PUBLIC_URL + g.img) + '" alt="' + esc(g.alt) + '" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:12px;margin:0 auto 20px">'
    + '<div>' + line + '</div>'
    + '<div style="font-size:12px;color:' + A_SUB + ';margin-top:28px">' + name + (url ? '　<a href="' + esc(url) + '" style="color:' + A_SUB + ';text-decoration:underline">' + off + '</a>' : '') + '</div></div>';
  return { subject: g.subject, html, text: g.text + '\n\n' + name + (url ? '\n' + off + (en ? ': ' : '：') + url : '') };
}

function assemble(j, keys, token, opts) {
  opts = opts || {};
  const lang = opts.lang === 'en' ? 'en' : 'zh', T_ = L[lang];
  const F = follow.make(j.date, keys, FOLLOW, j, MENU, null, lang);
  const S = j.sections, T = j.text || {};
  const wd = '日一二三四五六'[weekday(j.date)];
  const picked = SECTIONS.filter(s => keys.indexOf(s.key) >= 0 && S[s.key] && S[s.key].html);
  const items = picked.reduce((n, s) => n + (S[s.key].html.match(ITEM_RE) || []).length, 0);
  const minutes = Math.max(2, Math.ceil(items / 3));
  // 「在網頁上看」：有 token 就連到他自己的版本（寄信時存好，見 personal()），和這封信一樣
  const issueUrl = token ? PUBLIC_URL + issuePath(j.date, lang, j.region) + '?v=' + viewId(token) : (lang === 'en' ? PUBLIC_URL + issuePath(j.date, lang, j.region) : PUBLIC_URL + '?issue=' + j.date);
  const url = token ? manageUrl(token, lang) : '';
  const secName = s => S[s.key].title || (lang === 'en' ? s.en : '') || s.label;
  const blue = 'color:' + LINK + ';text-decoration:underline';
  const title = s => cChip(secName(s));
  const order = picked.filter(s => s.key !== 'markets' && s.key !== 'calendar').concat(picked.filter(s => s.key === 'markets'), picked.filter(s => s.key === 'calendar'));
  const body = s => s.key === 'markets' ? '<div style="margin-top:8px">' + neutral(S[s.key].html).replace(/#666666/gi, A_SUB).replace(/#E5E5E5|#EEEEEE/gi, A_LINE) + '</div>'
    : s.key === 'calendar' ? '<div style="margin-top:8px;font-size:15px">' + neutral(S[s.key].html) + '</div>' : (cItems(S[s.key].html, T_) || neutral(S[s.key].html));
  // 轉寄與分享：ref＝這位讀者的推薦碼（沒有就不帶）
  const ref = /^[0-9a-f]{8}$/.test(opts.ref || '') ? opts.ref : '';
  const fwdUrl = withParams(siteUrl(lang), ref, 'forward');
  const shareBase = PUBLIC_URL + issuePath(j.date, lang);
  const shareTitle = T_.name + (lang === 'en' ? ': ' : '：') + String(j.subject || '').replace(/^📬\s*/, '');
  const shareHtml = T_.nets.map(n => '<a href="' + esc(SHARE_NETS[n].url(withParams(shareBase, ref, 'share_' + n), shareTitle)) + '" style="' + blue + ';white-space:nowrap">' + SHARE_NETS[n].name + '</a>').join(T_.sep)
    + (ref ? T_.sep + '<a href="' + esc(withParams(siteUrl(lang), ref, 'share_mail')) + '" style="' + blue + ';white-space:nowrap">' + T_.refLink + '</a>' : '');
  const rateBtn = (v, label) => '<a href="' + esc(siteUrl(lang) + '?rate=' + v + '&d=' + j.date + '&t=' + token) + '" style="display:inline-block;font-size:13px;font-weight:700;color:' + A_INK + ';border:1px solid ' + A_INK + ';border-radius:4px;padding:5px 14px;margin-right:8px;text-decoration:none;background:#FFFFFF">' + label + '</a>';
  const html = '<div style="max-width:600px;margin:0 auto;background:' + A_BG + ';padding:' + (opts.web ? '6px 0 8px' : '26px 20px 32px') + ';font-family:' + FONT + ';color:' + A_INK + ';font-size:16px;line-height:1.75">'
    + (opts.web ? '' : preheader(S))
    + masthead(PUBLIC_URL, j.date, wd, lang)
    // 被轉寄的人看不到信尾，所以訂閱連結放在最上面（訂閱者自己也會看到這一行，成熟日報都這樣放）
    + (opts.web ? '' : '<div style="font-size:12px;color:' + A_SUB + ';margin:0 0 4px">' + T_.fwd('<a href="' + esc(fwdUrl) + '" style="' + blue + '">' + T_.fwdLink + '</a>') + '</div>')
    + '<div style="font-size:12px;color:' + A_SUB + ';letter-spacing:.5px">' + T_.meta(items, minutes)
    + (F ? T_.follow(F.count) : '')
    + (opts.web ? '' : '　<a href="' + esc(issueUrl) + '" style="' + blue + ';white-space:nowrap">' + T_.web + '</a>') + '</div>'
    + (cTakeaways(S.takeaways.html, T_, cOneLine(j, T_, true)) || cOneLine(j, T_) + neutral(S.takeaways.html))
    + (F ? neutral(F.html) : '')
    + order.map(s => title(s) + body(s)).join('')
    + (token ? '<div style="margin-top:32px;padding:14px 0 4px;border-top:1px solid ' + A_INK + '"><div style="font-size:14px;font-weight:700;margin-bottom:8px">' + T_.rateQ + '</div>' + rateBtn('up', T_.up) + rateBtn('down', T_.down) + '</div>' : '')
    + '<div style="font-size:13px;color:' + A_SUB + ';margin-top:12px;line-height:1.9">' + T_.share(shareHtml)
    + (T_.fbFollow ? '<br>' + T_.fbFollow('<a href="' + esc(FB_PAGE) + '" style="' + blue + ';white-space:nowrap">' + T_.fbFollowLink + '</a>') : '') + '</div>'
    + '<div style="font-size:11px;color:' + A_SUB + ';margin-top:14px;border-top:1px solid ' + A_LINE + ';padding-top:10px">' + T_.disclaimer
    + (url ? '<br>' + T_.why + '<a href="' + esc(url) + '" style="color:' + A_SUB + ';text-decoration:underline">' + T_.manage + '</a>' : '')
    + '　<a href="' + esc(PUBLIC_URL + (lang === 'en' ? '/en/issues/' : '/?archive')) + '" style="color:' + A_SUB + ';text-decoration:underline">' + T_.archive + '</a></div>'
    + '</div>';
  const text = [T_.textHead(j.date, items, minutes), T_.textWeb + issueUrl].concat(opts.web ? [] : [T_.textFwd + fwdUrl]).concat(['', T.takeaways || ''])
    .concat(F ? [F.text] : [])
    .concat(picked.map(s => T_.textSec(secName(s)) + (T[s.key] || '')))
    .concat(url ? ['', T_.textManage + url] : []).join('\n');
  return { html: np.html(html), text: np.text(text), count: F ? F.count : 0 };
}

// ===== Apps Script 訂閱者 API =====
async function api(body) {
  if (!env.SEND_API_KEY) throw new Error('沒有設定 SEND_API_KEY');
  const res = await fetch(APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ key: env.SEND_API_KEY }, body)),
    redirect: 'follow',
  });
  const raw = await res.text();
  let j;
  try { j = JSON.parse(raw); } catch (e) { throw new Error('Apps Script 回傳的不是 JSON（HTTP ' + res.status + '）。是不是還沒部署新版本？開頭：' + raw.slice(0, 120)); }
  if (!j.ok) throw new Error('Apps Script API 錯誤：' + j.error);
  return j;
}

// 後台「今天」頁看的寄送紀錄（Apps Script「寄送紀錄」分頁）。寫不進去不影響寄信
async function runLog(o) {
  try { await api(Object.assign({ api: 'runLog' }, o)); } catch (e) { console.warn('寄送紀錄寫入失敗：' + e.message); }
}

// ===== Gmail SMTP =====
let transport;
// 寄信服務：有設定 Brevo（BREVO_SMTP_USER＋BREVO_SMTP_KEY）就用 Brevo，寄件人是 brief@fiveminute.today（自己的網域，有寄件驗證，比較不會進垃圾信）。
// Brevo 免費方案每天 300 封：超過時（或 Brevo 出錯）自動改用 Gmail 寄完剩下的人，不會漏寄。沒設定 Brevo 就跟以前一樣用 Gmail。
const FROM_ADDR = env.MAIL_FROM || 'brief@fiveminute.today';
let gmailTransport = null, useGmail = !(env.BREVO_SMTP_USER && env.BREVO_SMTP_KEY);
function gmail() {
  if (!gmailTransport) {
    if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) throw new Error('沒有設定 GMAIL_USER / GMAIL_APP_PASSWORD');
    gmailTransport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true, pool: true, maxConnections: 1,
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD.replace(/\s+/g, '') },
    });
  }
  return gmailTransport;
}
function smtp() {
  if (useGmail) return gmail();
  if (!transport) {
    transport = nodemailer.createTransport({
      host: 'smtp-relay.brevo.com', port: 587, secure: false, pool: true, maxConnections: 2,
      auth: { user: env.BREVO_SMTP_USER, pass: env.BREVO_SMTP_KEY },
    });
  }
  return transport;
}
// Gmail 會把同一個對話串裡「跟前一封一樣」的內容折成「•••」。
// 每封信最後加一段看不見、每次都不同的字，Gmail 就不會把內文折起來。
const unique = () => '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;color:#ffffff">'
  + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '</div>';
// ===== 深淺兩用（使用者 2026-12-27：「適應手機的深淺，只是要做一版深淺都是好看的」） =====
// 淺色＝白底、深色＝近黑底，兩邊的重點卡片都是墨綠。各信箱深色模式的做法不同（實機截圖 2026-12-27）：
// - Gmail（iPhone）：自己把每個顏色明暗反轉，墨綠卡片會變薄荷綠。單色漸層它不改，所以卡片底色用漸層固定；
//   裡面的白字也會被反轉，用兩層混色（screen、difference）轉回來。白字轉好後再和萊姆漸層相乘（multiply）就是萊姆字；
//   「對你的影響」標籤一樣，換成白底黑字再相乘，就是萊姆底黑字。每段字各包一層（cLime、cWhite），不能整張卡片包一層，不然萊姆會被轉成藍色。
//   做法：https://www.hteumeuleu.com/2021/fixing-gmail-dark-mode-css-blend-modes/（u + .body 只有 Gmail 會中）
// - Outlook（iPhone、Android）：只把卡片調淺變灰綠，一樣用漸層固定；改過色的元素會有 data-ogsb。
// - Apple 郵件：照 prefers-color-scheme 換成下面 DARK 的顏色。
// 不吃 <style> 的信箱（例：Gmail App 加非 Gmail 帳號）全部不套用，看到的是它自己改的顏色，字照樣讀得到。
// 分成幾個 <style>：Gmail 只要看到一條不懂的規則，就會丟掉整個 <style>
const DARK = { bg: '#121614', ink: '#F1F4F2', body: '#D3DAD6', sub: '#9DACA5', line: '#2C3632', soft: '#1C2320', link: '#8FD4A8', up: '#FF8A8A', down: '#6FCF97' };
const CARD_FIX = 'background-image:linear-gradient(' + CARD.bg + ',' + CARD.bg + ')!important';
const LIME = 'linear-gradient(' + CARD.accent + ',' + CARD.accent + ')';
const GMAIL_CSS = 'u + .body .card{' + CARD_FIX + '}'
  + 'u + .body .gs{background:#000;mix-blend-mode:screen}u + .body .gd{background:#000;mix-blend-mode:difference}'
  + 'u + .body .cs{color:#c8c8c8!important}u + .body .cr{background-image:linear-gradient(' + CARD.rule + ',' + CARD.rule + ')!important}'
  + 'u + .body .gc,u + .body .gk{background-image:' + LIME + '!important}u + .body .gc{display:inline-block;mix-blend-mode:screen}'
  + 'u + .body .gx{display:block;background:#000;mix-blend-mode:multiply}u + .body .gy{display:block;background:#fff;mix-blend-mode:multiply}'
  + 'u + .body .gx .gd,u + .body .gy .gd{display:block;color:#fff}';
const has = (v, css) => '[style*="' + v + '"]{' + css + '!important}';
const DARK_CSS = '[data-ogsb] .card,.card[data-ogsb]{' + CARD_FIX + '}'
  + '@media (prefers-color-scheme:dark){.body{background:' + DARK.bg + '!important}.card{' + CARD_FIX + '}'
  + has('background:' + A_BG, 'background:' + DARK.bg) + has('background:' + A_SOFT, 'background:' + DARK.soft)
  + [[A_INK, DARK.ink], [A_BODY, DARK.body], [A_SUB, DARK.sub], [LINK, DARK.link], ['#444444', DARK.body], ['#666666', DARK.sub], ['#C8102E', DARK.up], ['#0B7A3E', DARK.down]].map(([l, d]) => has('color:' + l, 'color:' + d)).join('')
  + [[A_INK, DARK.sub], [A_LINE, DARK.line], [LINK, DARK.link]].map(([l, d]) => has('solid ' + l, 'border-color:' + d)).join('') + '}';
const mailDoc = (body, lang) => '<!DOCTYPE html><html lang="' + (lang === 'en' ? 'en' : 'zh-Hant') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>' + GMAIL_CSS + '</style><style>:root{color-scheme:light dark}' + DARK_CSS + '</style></head>'
  + '<body class="body" style="margin:0;padding:0;background:' + A_BG + '">' + body + '</body></html>';
// unsubUrl：這個人的設定頁。另外給一鍵退訂網址（Gmail、Apple Mail 的「取消訂閱」按鈕直接用，Gmail 的大量寄件規則要求）
async function send(to, subject, text, html, unsubUrl, lang, token) {
  const msg = {
    from: { name: lang === 'en' ? EN_NAME : '早上五分鐘', address: useGmail ? env.GMAIL_USER : FROM_ADDR },
    replyTo: useGmail ? undefined : FROM_ADDR,
    to, subject, text, html: mailDoc((html || esc(text).replace(/\n/g, '<br>')) + unique(), lang),
    headers: token
      ? { 'List-Unsubscribe': '<' + PUBLIC_URL + '/u?t=' + token + '>, <' + unsubUrl + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
      : unsubUrl ? { 'List-Unsubscribe': '<' + unsubUrl + '>' } : {},
  };
  // 回傳時多帶 via（brevo／gmail）：寄送明細記下這封是哪個服務寄的
  try { const via = useGmail ? 'gmail' : 'brevo'; return Object.assign({ via }, await smtp().sendMail(msg)); }
  catch (e) {
    if (useGmail) throw e;
    // Brevo 今天額度用完或出錯：剩下的人改用 Gmail 寄
    console.warn('Brevo 寄不出去，改用 Gmail：' + e.message);
    useGmail = true;
    return Object.assign({ via: 'gmail' }, await smtp().sendMail(Object.assign({}, msg, { from: { name: msg.from.name, address: env.GMAIL_USER }, replyTo: undefined })));
  }
}
async function fail(d, msg) {
  msg += '\n\n查原因：\n- 寄信 Action：https://github.com/' + REPO + '/actions/workflows/mail.yml'
    + '\n- routine 執行紀錄：' + ROUTINE_URL
    + '\n- GitHub 當天資料夾：https://github.com/' + REPO + '/tree/main/issues/' + d;
  console.error(msg);
  try { await send(ADMIN, '[失敗] 早上五分鐘 ' + d, msg); } catch (e) { console.error('失敗通知也寄不出去：' + e.message); }
  process.exitCode = 1;
}

// ===== LINE 通知 =====
// 有綁定 LINE 的訂閱者（試算表 line 欄 = LINE userId），寄信成功後再推一張卡片：今天 3 件事＋「看全文」（個人版）「下載 PDF」。
// LINE 機器人不能傳 PDF 檔，所以用按鈕連到網站上的 PDF（tool/build_pdf.js 部署時做好）。
// 需要 GitHub secret LINE_CHANNEL_ACCESS_TOKEN；沒有就不推。免費方案每月訊息數有限，超過時 LINE 會回錯誤，記在失敗通知裡。
// 卡片版面在 lib/line_card.mjs（webhook 加好友時也用同一張）
// LINE 的內容要和 Email 一樣：卡片的「看全文」連到這個人自己的版本（照勾選、含你追的更新），
// 不是大家共用的網頁版。寄之前先把網頁格式的個人版存到 Apps Script（putIssue），拿回閱讀碼 v。
// 個人版不含評分按鈕和修改連結（只用閱讀碼，不用 token），轉傳給家人也改不了設定。
let cardMod = null, menuMod = null;
async function lineMessage(j, opts) {
  cardMod = cardMod || await import(require('url').pathToFileURL(path.join(__dirname, '..', 'lib', 'line_card.mjs')).href);
  // 三件事：純文字解析不像樣時自動改用 summary.json（main 用 withSummary 讀進 j），見 tool/takeaways.js
  return cardMod.lineCard({ date: j.date, subject: j.subject, takeaways: require('./takeaways').takeawaysOf(j) }, opts);
}
// 英文讀者的 LINE 選單換成英文（lib/line_menu.mjs）；失敗不影響推送
async function lineMenu(to, lang) {
  try {
    menuMod = menuMod || await import(require('url').pathToFileURL(path.join(__dirname, '..', 'lib', 'line_menu.mjs')).href);
    await menuMod.syncMenu(env.LINE_CHANNEL_ACCESS_TOKEN, to, lang);
  } catch (e) { console.warn('LINE 選單：' + e.message); }
}
let personalFail = 0;
async function personal(j, r, lang) {
  const keys = (r.keys || []).filter(k => MENU.byKey[k]);
  const m = assemble(j, keys.length ? keys : KEYS, '', { web: true, ref: r.ref, lang });
  const res = await api({ api: 'putIssue', token: r.token, date: j.date, html: m.html });
  return { url: PUBLIC_URL + issuePath(j.date, lang, j.region) + '?v=' + res.v, count: m.count };
}
// 中文卡片後面附前一天最多人看的短影音（tool/line_video.js，2026-12-03）：一次寄送只挑一次；挑不到就只推卡片
let lineExtra;
async function lineExtras(j) {
  if (lineExtra === undefined) {
    try { const lv = require('./line_video'), p = await lv.pick(j.date); lineExtra = lv.messages(p); console.log(p ? 'LINE 附影片：' + p.title + '（FB ' + p.views + ' 次）' : 'LINE 沒有可以附的影片，只推卡片'); }
    catch (e) { console.warn('LINE 影片挑不出來，只推卡片：' + e.message); lineExtra = []; }
  }
  return lineExtra;
}
async function linePush(to, j, r, pre, lang) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN || !to) return false;
  lang = lang === 'en' ? 'en' : 'zh';
  let opts = pre || {};
  // 存不了個人版就退回共用的網頁版，至少還是收得到，記在 log 裡
  if (!pre && r && r.token) { try { opts = await personal(j, r, lang); } catch (e) { personalFail++; console.warn('個人版存檔失敗，LINE 改連共用版：' + e.message); } }
  opts = Object.assign({}, opts, { lang });
  if (lang === 'en') await lineMenu(to, 'en');
  const card = await lineMessage(j, opts), extra = lang === 'zh' ? await lineExtras(j) : [];
  const push = messages => fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN },
    body: JSON.stringify({ to, messages }),
  });
  let res = await push([card].concat(extra));
  // 附的影片被 LINE 退（例：網址或預覽圖不合格）：這次和之後都只推卡片，卡片一定要送到
  if (!res.ok && extra.length && res.status === 400) { console.warn('LINE 不收附的影片，改成只推卡片：' + (await res.text()).slice(0, 200)); lineExtra = []; res = await push([card]); }
  if (!res.ok) throw new Error('LINE ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return true;
}

// ===== Telegram 頻道（tool/telegram.js）=====
// 每期貼一則到公開頻道，跟訂閱者名單無關。live 貼正式頻道（置頂、不重貼）；test 只貼 TELEGRAM_TEST_CHAT。
async function telegramPost(j, live, lang) {
  lang = lang === 'zh' ? 'zh' : 'en';
  if (live && socialStopped('telegram-' + lang, j.date)) { console.log('Telegram 頻道已停發（rules.js SOCIAL_STOP），不貼'); return null; }
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = live ? (lang === 'zh' ? env.TELEGRAM_CHANNEL_ZH : env.TELEGRAM_CHANNEL) : env.TELEGRAM_TEST_CHAT;
  if (!token || !chat) { console.log('沒有設定 Telegram ' + (live ? (lang === 'zh' ? '中文頻道' : '英文頻道') : '測試頻道') + '，不貼'); return null; }
  const issue = { date: j.date, subject: j.subject, takeaways: require('./takeaways').takeawaysOf(j), lang };
  try {
    const r = await twice('Telegram', () => require('./telegram').postIssue(issue, { token, chat, pin: live }));
    console.log(r === 'skipped' ? 'Telegram 頻道今天已貼過，跳過' : 'Telegram 已貼到 ' + chat);
    if (live) await logSocial(j.date, 'telegram-' + lang, socialStatus(r), '', 'mail');
    return null;
  } catch (e) {
    console.warn('Telegram：' + e.message);
    if (live) await logSocial(j.date, 'telegram-' + lang, 'failed', e.message, 'mail');
    return 'Telegram ' + (lang === 'zh' ? '中文' : '英文') + '頻道：' + e.message;
  }
}

// 社群發文結果寫進「社群紀錄」（tool/social_log.js），後台「今天」的社群發文卡片讀它。只記正式寄送，測試模式不記
const { logSocial } = require('./social_log');
const { socialStopped, postStopped, postsOn, amStopped } = require('../site/admin/rules.js');  // 停發的平台（使用者 2026-12-12）
const socialStatus = r => r === 'posted-text' ? 'text' : r === 'posted-fallback' ? 'posted' : r === 'no-image' ? 'failed' : r;
// 發文失敗（網路或平台一時出錯）：30 秒後再試一次。各平台發之前都會先查今天貼過沒有，所以重試不會重複貼
const pause = ms => new Promise(r => setTimeout(r, ms));
async function twice(name, fn) {
  try { return await fn(); }
  catch (e) { console.warn(name + ' 第一次沒發成，30 秒後再試：' + e.message); await pause(30000); return fn(); }
}

// ===== Threads（tool/threads.js）=====
// 每期在 Threads 帳號發一則（只有中文版、只在正式寄送時）。沒設 THREADS_TOKEN 就不發；今天這期貼過就跳過。
async function threadsPost(j, image) {
  if (socialStopped('threads', j.date)) { console.log('Threads 已停發（rules.js SOCIAL_STOP），不貼'); return null; }
  try {
    const th = require('./threads');
    const token = th.loadToken(env);
    if (!token) { console.log('沒有設定 Threads，不貼'); return null; }
    const r = await twice('Threads', () => th.postIssue(th.issueOf(j), { token, image }));
    console.log(r === 'skipped' ? 'Threads 今天已貼過，跳過' : 'Threads 已貼出');
    await logSocial(j.date, 'threads', socialStatus(r), r === 'posted-text' ? '圖片貼文發不出去，改發純文字' : '', 'mail');
    return r === 'posted-text' ? 'Threads：圖片貼文發不出去，已改發純文字（看 Action 紀錄的原因）' : null;
  } catch (e) {
    console.warn('Threads：' + e.message);
    await logSocial(j.date, 'threads', 'failed', e.message, 'mail');
    return 'Threads：' + e.message;
  }
}

// ===== Instagram（tool/instagram.js）=====
// 沿用 Facebook 粉專的權杖；setup 時沒有連結 Instagram 就不發。一定要有圖：當期圖卡（social.jpg）等不到就用備用圖（/social-fallback.jpg）照發並寫進通知；兩個都沒有才不發。
async function instagramPost(j) {
  if (socialStopped('instagram', j.date)) { console.log('Instagram 已停發（rules.js SOCIAL_STOP），不貼'); return null; }
  try {
    const ig = require('./instagram');
    const acct = ig.loadAccount(env);
    if (!acct) { console.log('沒有設定 Instagram，不貼'); return null; }
    const issue = require('./threads').issueOf(j);
    const card = await ig.imageOf(issue.date, 4, 15000);
    // 備用圖先檢查讀不讀得到；讀不到也照樣交給 Instagram 去抓（檢查本身可能一時失敗），真的抓不到會丟錯、重試、寫進通知
    const fallback = card ? '' : ((await ig.fallbackImage()) || ig.FALLBACK);
    const r = await twice('Instagram', () => ig.postIssue(issue, acct, card, fallback));
    console.log(r === 'skipped' ? 'Instagram 今天已貼過，跳過' : r === 'no-image' ? 'Instagram：沒有圖卡也沒有備用圖，不貼' : r === 'posted-fallback' ? 'Instagram 已貼出（備用圖）' : 'Instagram 已貼出');
    await logSocial(j.date, 'instagram', socialStatus(r), r === 'no-image' ? '這一期沒有圖卡（social.jpg），也讀不到備用圖' : r === 'posted-fallback' ? '當期圖卡還沒上線，用備用圖發出' : '', 'mail');
    if (r === 'posted-fallback') return 'Instagram：當期圖卡還沒上線（網站部署可能失敗或太慢），已用備用圖發出，文字是當期內容';
    return r === 'no-image' ? 'Instagram：這一期沒有圖卡，也讀不到備用圖，沒有發' : null;
  } catch (e) {
    console.warn('Instagram：' + e.message);
    await logSocial(j.date, 'instagram', 'failed', e.message, 'mail');
    return 'Instagram：' + e.message;
  }
}

// ===== Facebook 粉絲專頁（tool/facebook.js）=====
// 和 Threads 一樣：每期發一則，只有中文版、只在正式寄送時。沒有粉專權杖就不發；今天這期貼過就跳過。
async function facebookPost(j, image) {
  if (postStopped('facebook', j.date)) { console.log('Facebook 圖文已停發（rules.js FB_POST_STOP），不貼；短影音照常'); return null; }
  try {
    const fb = require('./facebook');
    const page = fb.loadPage(env);
    if (!page) { console.log('沒有設定 Facebook 粉專，不貼'); return null; }
    const r = await twice('Facebook', () => fb.postIssue(require('./threads').issueOf(j), page, image));
    console.log(r === 'skipped' ? 'Facebook 今天已貼過，跳過' : 'Facebook 已貼出');
    await logSocial(j.date, 'facebook', socialStatus(r), r === 'posted-text' ? '相片貼文發不出去，改發純文字' : '', 'mail');
    return r === 'posted-text' ? 'Facebook 粉專：相片貼文發不出去，已改發純文字（看 Action 紀錄的原因）' : null;
  } catch (e) {
    console.warn('Facebook：' + e.message);
    await logSocial(j.date, 'facebook', 'failed', e.message, 'mail');
    return 'Facebook 粉專：' + e.message;
  }
}

// 節日祝福（.github/workflows/greeting.yml）：GREETING＝日期。MODE 不是 live、dry 就是測試：只寄給 ADMIN，不登記、不發社群
async function greeting(date) {
  const gr = require('./greeting'), g = require('../content/greetings.json')[date], kind = env.MODE;
  if (!g || !g.zh) return fail(date, 'content/greetings.json 沒有 ' + date + ' 這一天。');
  const of = r => g[r.lang === 'en' ? 'en' : 'zh'];
  // 圖還沒上線就先停，通知 ADMIN（下一個小時會再試）
  for (const x of [g.zh, g.en]) if (x) { const r = await fetch(PUBLIC_URL + x.img, { method: 'HEAD' }); if (!r.ok || !/image\/jpeg/.test(r.headers.get('content-type') || '')) return fail(date, '祝福信的圖讀不到：' + x.img + '，還沒有寄。'); }
  const mail = async (r, tag) => { const l = r.lang === 'en' ? 'en' : 'zh', m = greetingMail(of(r), r.token, l); await send(r.email, (tag || '') + m.subject, m.text, m.html, manageUrl(r.token, l), l, r.token); };
  const line = async r => {
    const res = await fetch('https://api.line.me/v2/bot/message/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN }, body: JSON.stringify({ to: r.line, messages: gr.lineMessages(of(r)) }) });
    if (!res.ok) throw new Error('LINE ' + res.status + ' ' + (await res.text()).slice(0, 200));
  };
  const subs = async () => (await api({ api: 'subscribers' })).subscribers;
  if (kind === 'dry') {
    // 只印人數，不印是誰（這個 repo 的執行紀錄是公開的）
    const n = {};
    for (const x of gr.targets(date, g, await subs(), viewId)) { const k = new Date(x.at).toISOString(); n[k] = n[k] || {}; n[k][x.kind] = (n[k][x.kind] || 0) + 1; }
    Object.keys(n).sort().forEach(k => console.log(k + ' ' + JSON.stringify(n[k])));
    console.log('已登記 ' + (await api({ api: 'greetLog', date })).ids.length + ' 份；live＝' + g.live);
    return;
  }
  if (kind !== 'live') {
    const me = (await subs()).find(r => r.email === ADMIN);
    if (!me) return fail(date, '名單上找不到 ADMIN，測試信沒寄。');
    await mail(Object.assign({}, me, { lang: '' }), '[測試] ');
    if (g.en) await mail(Object.assign({}, me, { lang: 'en' }), '[測試] ');
    if (me.line) await line(Object.assign({}, me, { lang: '' }));
    console.log('節日祝福測試已寄給 ADMIN（' + date + '）：中文信' + (g.en ? '、英文信' : '') + (me.line ? '、LINE' : '') + '，訂閱者和社群都沒動');
    return;
  }
  if (g.live !== true) { console.log(date + ' 的 live 不是 true，不送'); return; }
  const r = await gr.run({ date, g, subs, idOf: viewId, now: Date.now, sleep: pause, say: console.log, log: o => api(Object.assign({ api: 'greetLog', date }, o)),
    send: { mail, line, facebook: () => twice('Facebook', () => gr.facebook(g.zh, env)), threads: () => twice('Threads', () => gr.threads(g.zh, env)) } });
  console.log('節日祝福送出 ' + r.sent + ' 份');
  if (r.errors.length) await fail(date, '節日祝福送出 ' + r.sent + ' 份，有 ' + r.errors.length + ' 份沒送成，下一個小時會自動補：\n' + r.errors.join('\n'));
}

async function main() {
  const d = today();
  if (env.GREETING) return greeting(env.GREETING);
  const dir = env.ISSUE || 'issues/' + d;
  const file = path.join(dir, 'sections.json');
  if (!fs.existsSync(file)) {
    // 今天這期沒推上來：值班助理（functions/health/tick.js）過了期限會通知，這裡不寄（2026-12-16 拿掉 09:30 備援排程）
    console.log('沒有 ' + file + '，不寄。');
    return;
  }
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!j.date || !j.subject || !j.sections || !j.sections.takeaways) return fail(d, file + ' 缺欄位（date / subject / sections.takeaways）。沒有寄給任何訂閱者。');
  // 英文版：這個時段該寄哪一份（地區版優先，見 enCandidates）。測試模式用 TEST_REGION 指定地區
  const regional = EN_REGIONS.some(r => fs.existsSync(path.join(dir, 'en-' + r, 'sections.json')));
  const enWave = MODE === 'test' ? (EN_REGIONS.indexOf(env.TEST_REGION) >= 0 ? env.TEST_REGION : 'americas') : WAVE;
  const en = pickEn(dir, enWave, j.date);
  let jEn = en.j, enErr = en.errs.join('；');
  const enFile = path.join(dir, en.sub, 'sections.json');
  // 通知和後台用一般說法（使用者：後台名稱從使用者的角度寫）
  const ED = { 'en-asia': '英文亞洲版', 'en-europe': '英文歐洲版', 'en-americas': '英文美洲版', en: '舊的單一英文版' }, WV = { asia: '亞洲', europe: '歐洲', americas: '美洲' };
  // 英文美洲版停做後（rules.js EN_AMERICAS_STOP），美洲時段改收歐洲版是正常情況，不算錯誤
  if (jEn && en.fallback && !(enWave === 'americas' && amStopped(d))) enErr = [enErr, ED[enCandidates(enWave)[0]] + '還沒推上來，' + WV[enWave] + '時段的英文讀者改收' + ED[en.sub]].filter(Boolean).join('；');
  // summary.json 讀進來：三件事的備援（tool/takeaways.js），LINE 卡片、Telegram、Threads、Facebook、Instagram 都用
  const tkm = require('./takeaways');
  tkm.withSummary(j, dir);
  if (jEn) tkm.withSummary(jEn, path.join(dir, en.sub));
  // 市場表：寄出前換成 Yahoo Finance 當下的數字（routine 連不到 Yahoo，只能先放 FRED 的表；tool/refresh_markets.js）。換不成就照原本的寄
  for (const [J, kind, name] of [[j, 'zh', '中文版'], [jEn, jEn && (jEn.region || 'en'), '英文版']]) {
    if (!J) continue;
    try { if (await require('./refresh_markets').refresh(J, kind, { all: true })) console.log(name + '（' + kind + '）的市場表已換成寄出當下的數字'); }
    catch (e) { console.warn(name + '（' + kind + '）的市場表沒換成，照原本的寄：' + e.message); }
  }

  if (MODE === 'test' && env.TEST_LANG === 'en') {
    if (!jEn) return fail(d, '測試英文版：' + (enErr || '沒有 ' + enFile));
    const m = assemble(jEn, ALL_KEYS, '', { lang: 'en' });
    await send(ADMIN, '[TEST ' + new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }) + '] ' + jEn.subject, m.text, m.html, null, 'en');
    console.log('英文測試信已寄給 ' + ADMIN + '（' + enFile + '）');
    await telegramPost(jEn, false, 'en');
    return;
  }
  if (MODE === 'test') {
    let me = null;
    try { me = (await api({ api: 'subscribers' })).subscribers.find(r => r.email === ADMIN) || null; }
    catch (e) { console.warn('讀不到訂閱者名單，用全部區塊、不附連結寄測試信：' + e.message); }
    // MAIL_ONLY：只寄這一封信（看外觀用），不更新個人版、不推 LINE、不貼 Telegram 測試頻道
    const mailOnly = env.MAIL_ONLY === 'true';
    let pv = null;
    if (me && !mailOnly) { try { pv = await personal(j, me); } catch (e) { console.warn('個人版存檔失敗：' + e.message); } }
    const m = assemble(j, me ? me.keys : ALL_KEYS, me ? me.token : '', { ref: me ? me.ref : '' });
    await send(ADMIN, '[測試 ' + new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }) + '] ' + j.subject, m.text, m.html, me ? manageUrl(me.token) : null);
    console.log('測試信已寄給 ' + ADMIN + '（' + file + '）');
    if (mailOnly) { console.log('只寄信：LINE、Telegram、個人版都沒動'); return; }
    await runLog({ date: j.date, mode: 'test', total: 1, sent: 1, line: me && me.line ? 1 : 0, personalFail, errors: [] });
    if (me && me.line) {
      try { if (await linePush(me.line, j, me, pv)) console.log('LINE 測試訊息已推送'); else console.log('沒有 LINE_CHANNEL_ACCESS_TOKEN，沒推 LINE'); }
      catch (e) { console.warn('LINE 推送失敗：' + e.message); }
    }
    await telegramPost(j, false, 'zh');
    if (jEn) await telegramPost(jEn, false, 'en');
    return;
  }

  // live：只寄今天這一期，避免手動重跑時把舊的一期寄出去
  if (j.date !== d) return fail(d, file + ' 的日期是 ' + j.date + '，不是今天，沒有寄。');
  // 先貼 Telegram：不需要訂閱者名單，名單讀不到也照貼。中文頻道貼中文版；英文版還沒推上來就等下一次（英文版一推上來會再跑）
  // Telegram 頻道是公開的、大家同一份：只在亞洲時段那次貼
  // 單獨重寄（ONLY）：社群一律不貼
  const social = WAVE === 'asia' && !ONLY;
  const tgErr = social ? await telegramPost(j, true, 'zh') : null;
  // Telegram 英文頻道：有地區版時貼美洲版，在美洲時段那次貼（使用者 2026-11-25）；沒有地區版時照舊在亞洲時段貼 en/
  const tgEnNow = !ONLY && (regional ? WAVE === 'americas' : social);
  const tgEnErr = !tgEnNow ? null : jEn ? await telegramPost(jEn, true, 'en') : (console.log('英文版還沒推上來，Telegram 英文頻道等英文版'), null);
  const subs = (await api({ api: 'subscribers' })).subscribers;
  const todo = ONLY ? subs.filter(r => r.token && viewId(r.token) === ONLY)
    : subs.filter(r => r.last_sent !== j.date && waveOf(r) === WAVE);
  if (ONLY) {
    console.log('單獨重寄給閱讀碼 ' + ONLY + '：' + (todo.length ? '找到這位有效訂閱者' : '找不到（不是有效訂閱者），不寄'));
    if (!todo.length) return fail(d, '單獨重寄：閱讀碼 ' + ONLY + ' 不是有效訂閱者，沒有寄。');
  } else console.log('時段 ' + WAVE + '：訂閱者 ' + subs.length + ' 人，這個時段今天還沒寄的 ' + todo.length + ' 人');

  const errors = [tgErr, tgEnErr, enErr].filter(Boolean);
  // 三件事沒有照標準格式解析出來：貼文照發（用備援），只寫進通知（使用者 2026-11-19：無論如何都要有發文）
  if (social) {
    const nz = tkm.takeawaysNote(j), ne = jEn ? tkm.takeawaysNote(jEn) : '';
    if (nz) errors.push('中文版三件事：' + nz + '（貼文照發）');
    if (ne) errors.push('英文版三件事：' + ne + '（貼文照發）');
  }
  let waitingEn = 0;
  // pending：寄成功的 Email（回寫 last_sent）；items：每個人這次的結果（寄送明細，後台「每天收到的內容」看的），失敗的也記
  let pending = [], items = [], sent = 0, lineSent = 0;
  const flush = async () => {
    if (!pending.length && !items.length) return;
    try { await api({ api: 'sent', date: j.date, emails: pending, items }); }
    catch (e) { errors.push('回寫 last_sent 失敗（下次重跑這些人會再收到一次）：' + e.message); }
    pending = []; items = [];
  };
  for (const r of todo) {
    try {
      // 只用 LINE 訂閱的人（email 欄是 line:LINE userId）：不寄信，只推 LINE（中文或英文）
      if (String(r.email).indexOf('line:') === 0) {
        if (!env.LINE_CHANNEL_ACCESS_TOKEN) { errors.push('有 LINE 訂閱者但沒有 LINE_CHANNEL_ACCESS_TOKEN'); continue; }
        const ll = r.lang === 'en' ? 'en' : 'zh', LJ = ll === 'en' ? jEn : j;
        if (!LJ) { waitingEn++; continue; } // 英文版還沒好：不標已寄，英文版推上來時再推
        await linePush(r.line, LJ, r, null, ll);
        lineSent++;
        pending.push(r.email);
        items.push({ email: r.email, via: 'line' });
        if (pending.length >= SENT_BATCH) await flush();
        continue;
      }
      const keys = (r.keys || []).filter(k => MENU.byKey[k]);
      const lang = r.lang === 'en' ? 'en' : 'zh';
      const J = lang === 'en' ? jEn : j;
      if (!J) { waitingEn++; continue; } // 英文版還沒好：不標已寄，英文版推上來時再寄
      // 先存個人版：信裡「在網頁上看」、網站登入後看到的、LINE「看我的全文」都是這一份。存不了也照寄
      let pv = null;
      try { pv = await personal(J, r, lang); } catch (e) { personalFail++; console.warn(r.email + ' 個人版存檔失敗：' + e.message); }
      const m = assemble(J, keys, r.token, { ref: r.ref, lang });
      const info = await send(r.email, J.subject, m.text, m.html, manageUrl(r.token, lang), lang, r.token);
      pending.push(r.email);
      const item = { email: r.email, via: (info && info.via) || '' };
      items.push(item);
      sent++;
      if (r.line) {
        // LINE 和 Email 同一個語言、同一份個人版
        try { if (await linePush(r.line, J, r, pv, lang)) { lineSent++; item.line = true; } }
        catch (e) { errors.push(r.email + ' 的 LINE 通知：' + e.message); }
      }
      if (pending.length >= SENT_BATCH) await flush();
    } catch (e) {
      errors.push(r.email + '：' + e.message);
      items.push({ email: r.email, status: 'failed', note: String(e.message).slice(0, 200) });
      // Gmail 當天寄信上限：停下來，剩下的人沒標 last_sent，下次重跑會補寄
      if (/limit|quota|5\.4\.5|daily/i.test(e.message)) { errors.push('已達 Gmail 寄信上限，停止寄送。'); break; }
    }
  }
  await flush();
  if (waitingEn) {
    console.log('英文讀者 ' + waitingEn + ' 位等英文版');
    // 歐洲、美洲時段或單獨重寄時英文版還沒來：通知 ADMIN（亞洲時段英文版過了期限沒推上，由值班助理通知）
    if (WAVE !== 'asia' || ONLY) errors.push('英文版 ' + enFile + ' 還沒推上來，' + waitingEn + ' 位英文讀者還沒收到（routine 推完中文版後要翻英文）');
  }
  // Threads、Facebook 粉專：公開的、大家同一份，只在亞洲時段那次貼。放在寄信之後：
  // 圖卡（/issues/日期/social.png）要等網站部署好才有，最多等 6 分鐘；等不到就發純文字貼文
  // 圖文的平台都停發了（2026-12-28 起）就整段跳過，不用等圖卡
  if (social && !postsOn(j.date)) console.log('社群圖文都停發了（rules.js），不等圖卡、不貼');
  else if (social) {
    let image = '';
    try { if (require('./threads').loadToken(env) || require('./facebook').loadPage(env)) image = await require('./threads').socialImage(j.date, 24, 15000); } catch (e) { /* 沒有圖就發純文字 */ }
    console.log(image ? '社群圖卡：' + image : '沒有社群圖卡，發純文字貼文');
    for (const e of [await threadsPost(j, image), await facebookPost(j, image), await instagramPost(j)]) if (e) errors.push(e);
  }
  console.log('寄出 ' + sent + ' 封，LINE ' + lineSent + ' 則');
  await runLog({ date: j.date, mode: ONLY ? 'resend' : 'live' + (WAVE === 'asia' ? '' : '-' + WAVE), total: todo.length, sent, line: lineSent, personalFail, errors });
  if (errors.length) await fail(d, '寄出 ' + sent + ' 封，有 ' + errors.length + ' 個問題：\n' + errors.join('\n'));
}

module.exports = { assemble, greetingMail, mailDoc, KEYS, lineMessage, issuePath, EN_NAME, pickEn, enCandidates };

if (require.main === module) {
  main()
    .catch(e => fail(today(), '執行錯誤：' + (e && e.stack || e)))
    .finally(() => { if (transport) transport.close(); if (gmailTransport) gmailTransport.close(); });
}
