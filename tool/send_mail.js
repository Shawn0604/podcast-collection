// 早上五分鐘：寄給訂閱者（由 .github/workflows/mail.yml 執行）
// - 讀 issues/DATE/sections.json，依每位訂閱者勾選的區塊組信（版面與 apps-script/Code.gs 的 assemble 相同），用 Gmail SMTP 寄出。
// - 訂閱者名單在 Google 試算表，經 Apps Script 網頁應用程式的 ?api=subscribers 讀取；寄完用 api=sent 回寫 last_sent。
//
// 環境變數：
//   GMAIL_USER, GMAIL_APP_PASSWORD   寄件帳號（fiveminute.brief）與它的應用程式密碼
//   SEND_API_KEY                     與 Apps Script 指令碼屬性 SEND_API_KEY 相同
//   MODE        live（寄給所有訂閱者）｜test（只寄給 ADMIN，主旨加 [測試]，不回寫）。預設 test
//   ISSUE       期數資料夾，例如 issues/2026-11-09 或 test/2026-11-08-v7。預設 issues/今天
//   SCHEDULED   1＝備援排程觸發：今天的檔案不存在時寄失敗通知（週六休刊除外）
'use strict';
const fs = require('fs');
const path = require('path');
// tool/build_site.js 也會 require 這個檔來組網頁版（不寄信，所以不載入 nodemailer）
const nodemailer = require.main === module ? require('nodemailer') : null;
const follow = require('./follow_block');

const REPO = 'Shawn0604/podcast-collection';
const ADMIN = 'shawn901011@gmail.com';
const PUBLIC_URL = 'https://fiveminute-5hu.pages.dev';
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
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
const weekday = d => new Date(d + 'T12:00:00Z').getUTCDay(); // 0＝週日 … 6＝週六
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const manageUrl = token => PUBLIC_URL + '?t=' + token;
// 閱讀碼：和 Apps Script viewId() 同一個算法。個人版網頁 /issues/日期/?v=閱讀碼（只能看，不能改設定）
const viewId = token => require('crypto').createHash('sha256').update('view:' + token).digest().subarray(0, 8).toString('hex');

// 收件匣預覽文字（Gmail、Apple Mail 在主旨下面顯示的那一行）：用「今天要記住的 3 件事」的前兩件。
// 放在信件最前面、看不見；後面補空白字元，避免預覽接著顯示刊頭的文字。
function preheader(S) {
  const t = String((S.takeaways && S.takeaways.html) || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/來源 →/g, '').replace(/今天要記住的 3 件事/, '').replace(/(^|\s)[1-3](\s|　)+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">'
    + esc(t.slice(0, 120)) + '&#847;&zwnj;&nbsp;'.repeat(60) + '</div>';
}

// ===== 組信（照搬 Code.gs 的 assemble，加上「你追的更新」） =====
// opts.web：網頁版（tool/build_site.js 用），不放「在網頁上看」
// 信件外觀照一般成熟日報：白底、暖灰黑字、酒紅連結、鮭魚粉重點框。綠色只出現在 logo 圖上。
// routine 寫的 sections.json 照 check_digest 用葉綠連結、墨綠框線；顯示時在這裡全部換成黑白灰。
// 連結、按鈕用紅色（#990F3D，白底對比 5.9:1），其餘黑白灰
const RED = '#990F3D';
const NEUTRAL = { '#0F3D2E': '#33302E', '#1F2328': '#33302E', '#3F8F12': RED, '#3E5A4F': '#33302E',
  '#5E7268': '#66605C', '#66786F': '#66605C', '#6F837A': '#66605C', '#8A9A92': '#66605C', '#A9B7B0': '#66605C', '#E3EAE5': '#E6D9CE' };
const NEUTRAL_RE = new RegExp('((?:color:\\s*|solid\\s+))(' + Object.keys(NEUTRAL).join('|') + ')', 'gi');
const neutral = h => String(h || '')
  .replace(/border-left:4px solid #(?:0F3D2E|1F2328|1A1A1A);padding:4px 0 4px 14px;/gi, 'background:#FFF1E5;border-radius:8px;padding:14px 16px;')
  .replace(/<b style="color:#3F8F12">/gi, '<b style="color:#33302E">')
  // 每則大標題：黑色粗體＋紅色底線＋紅色箭頭，一看就知道可以點
  .replace(/(<a\s[^>]*?)font-size:16px;font-weight:700;color:#3F8F12;text-decoration:underline([^>]*>)([\s\S]*?)<\/a>/gi,
    (m, a, b, t) => a + 'font-size:16px;font-weight:700;color:#33302E;text-decoration:underline;text-decoration-color:' + RED + ';text-underline-offset:3px' + b + t + '<span style="color:' + RED + ';text-decoration:none">&nbsp;→</span></a>')
  .replace(NEUTRAL_RE, (m, p, c) => p + NEUTRAL[c.toUpperCase()])
  .replace(/border:1\.5px solid #990F3D/gi, 'border:1px solid #990F3D');
// 刊頭：logo＋刊名，右邊日期，下面一條細線
const masthead = (base, date, wd) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid #E6D9CE;margin-bottom:14px"><tr>'
  + '<td style="padding:0 0 12px"><img src="' + base + '/icons/android-chrome-192.png" width="32" height="32" alt="" style="vertical-align:middle;border:0;border-radius:8px">'
  + '<b style="font-size:18px;color:#33302E;vertical-align:middle;margin-left:10px;letter-spacing:.5px">早上五分鐘</b></td>'
  + (date ? '<td align="right" style="padding:0 0 12px;font-size:13px;color:#66605C;white-space:nowrap">' + Number(date.slice(5, 7)) + ' 月 ' + Number(date.slice(8, 10)) + ' 日・週' + wd + '</td>' : '')
  + '</tr></table>';

function assemble(j, keys, token, opts) {
  opts = opts || {};
  const F = follow.make(j.date, keys, FOLLOW, j, MENU);
  const S = j.sections, T = j.text || {};
  const wd = '日一二三四五六'[weekday(j.date)];
  const picked = SECTIONS.filter(s => keys.indexOf(s.key) >= 0 && S[s.key] && S[s.key].html);
  const items = picked.reduce((n, s) => n + (S[s.key].html.match(/值得點嗎/g) || []).length, 0);
  const minutes = Math.max(2, Math.ceil(items / 3));
  // 「在網頁上看」：有 token 就連到他自己的版本（寄信時存好，見 personal()），和這封信一樣
  const issueUrl = token ? PUBLIC_URL + '/issues/' + j.date + '/?v=' + viewId(token) : PUBLIC_URL + '?issue=' + j.date;
  const url = token ? manageUrl(token) : '';
  const blue = 'color:' + RED + ';text-decoration:underline';
  const title = s => '<div style="font-size:13px;font-weight:700;color:#33302E;border-bottom:2px solid #1F2328;padding-bottom:4px;margin-top:24px">' + esc(S[s.key].title || s.label) + '</div>';
  const rateBtn = (v, label) => '<a href="' + esc(PUBLIC_URL + '?rate=' + v + '&d=' + j.date + '&t=' + token) + '" style="display:inline-block;font-size:13px;font-weight:700;color:#33302E;border:1px solid #33302E;border-radius:6px;padding:4px 12px;margin-right:8px;text-decoration:none">' + label + '</a>';
  const html = neutral('<div style="max-width:600px;margin:0 auto;font-family:-apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;color:#1F2328;font-size:15px;line-height:1.6">'
    + (opts.web ? '' : preheader(S))
    + masthead(PUBLIC_URL, j.date, wd)
    + '<div style="font-size:12px;color:#66605C;letter-spacing:.5px">' + items + ' 則・約 ' + minutes + ' 分鐘'
    + (F ? '・你追的 ' + F.count + ' 項有更新' : '')
    + (opts.web ? '' : '　<a href="' + esc(issueUrl) + '" style="' + blue + ';white-space:nowrap">在網頁上看 →</a>') + '</div>'
    + '<div style="font-size:12px;color:#66605C;margin-top:2px">' + picked.map(s => esc(S[s.key].title || s.label)).join('・') + '</div>'
    + S.takeaways.html
    + (F ? F.html : '')
    + picked.map(s => title(s) + S[s.key].html).join('')
    + (token ? '<div style="margin-top:28px;padding:12px 0;border-top:1px solid #E6D9CE"><div style="font-size:14px;font-weight:700;margin-bottom:8px">今天這期對你有用嗎？</div>' + rateBtn('up', '👍 有用') + rateBtn('down', '👎 普通') + '</div>' : '')
    + '<div style="font-size:12px;color:#66605C;margin-top:12px">覺得不錯？把 <a href="' + esc(PUBLIC_URL + (opts.ref ? '/?ref=' + opts.ref : '')) + '" style="' + blue + '">' + (opts.ref ? '你的推薦連結' : esc(PUBLIC_URL.replace(/^https?:\/\//, ''))) + '</a> 傳給朋友訂閱。</div>'
    + '<div style="font-size:11px;color:#66605C;margin-top:12px;border-top:1px solid #E6D9CE;padding-top:8px">資訊整理，不是買賣建議。摘要依各來源內容撰寫，細節以原文為準。'
    + (url ? '<br>你收到這封信是因為訂閱了早上五分鐘。<a href="' + esc(url) + '" style="color:#66605C;text-decoration:underline">修改喜好或取消訂閱</a>' : '')
    + '　<a href="' + esc(PUBLIC_URL + '?archive') + '" style="color:#66605C;text-decoration:underline">過去各期</a></div>'
    + '</div>');
  const text = ['早上五分鐘 ' + j.date + '（' + items + ' 則・約 ' + minutes + ' 分鐘）', '在網頁上看：' + issueUrl, '', T.takeaways || '']
    .concat(F ? [F.text] : [])
    .concat(picked.map(s => '\n【' + (S[s.key].title || s.label) + '】\n' + (T[s.key] || '')))
    .concat(url ? ['', '修改喜好或取消訂閱：' + url] : []).join('\n');
  return { html, text, count: F ? F.count : 0 };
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
function smtp() {
  if (!transport) {
    if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) throw new Error('沒有設定 GMAIL_USER / GMAIL_APP_PASSWORD');
    transport = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true, pool: true, maxConnections: 1,
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD.replace(/\s+/g, '') },
    });
  }
  return transport;
}
// Gmail 會把同一個對話串裡「跟前一封一樣」的內容折成「•••」。
// 每封信最後加一段看不見、每次都不同的字，Gmail 就不會把內文折起來。
const unique = () => '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;color:#ffffff">'
  + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '</div>';
function send(to, subject, text, html, unsubUrl) {
  return smtp().sendMail({
    from: { name: '早上五分鐘', address: env.GMAIL_USER },
    to, subject, text, html: (html || esc(text).replace(/\n/g, '<br>')) + unique(),
    headers: unsubUrl ? { 'List-Unsubscribe': '<' + unsubUrl + '>' } : {},
  });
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
let cardMod = null;
async function lineMessage(j, opts) {
  cardMod = cardMod || await import(require('url').pathToFileURL(path.join(__dirname, '..', 'lib', 'line_card.mjs')).href);
  return cardMod.lineCard({ date: j.date, subject: j.subject, takeaways: String((j.text && j.text.takeaways) || '').split('\n') }, opts);
}
let personalFail = 0;
async function personal(j, r) {
  const keys = (r.keys || []).filter(k => MENU.byKey[k]);
  const m = assemble(j, keys.length ? keys : KEYS, '', { web: true, ref: r.ref });
  const res = await api({ api: 'putIssue', token: r.token, date: j.date, html: m.html });
  return { url: PUBLIC_URL + '/issues/' + j.date + '/?v=' + res.v, count: m.count };
}
async function linePush(to, j, r, pre) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN || !to) return false;
  let opts = pre || {};
  // 存不了個人版就退回共用的網頁版，至少還是收得到，記在 log 裡
  if (!pre && r && r.token) { try { opts = await personal(j, r); } catch (e) { personalFail++; console.warn('個人版存檔失敗，LINE 改連共用版：' + e.message); } }
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_ACCESS_TOKEN },
    body: JSON.stringify({ to, messages: [await lineMessage(j, opts)] }),
  });
  if (!res.ok) throw new Error('LINE ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return true;
}

// ===== Telegram 頻道（tool/telegram.js）=====
// 每期貼一則到公開頻道，跟訂閱者名單無關。live 貼正式頻道（置頂、不重貼）；test 只貼 TELEGRAM_TEST_CHAT。
async function telegramPost(j, live) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = live ? env.TELEGRAM_CHANNEL : env.TELEGRAM_TEST_CHAT;
  if (!token || !chat) { console.log('沒有設定 Telegram' + (live ? '' : ' 測試頻道') + '，不貼'); return null; }
  const issue = { date: j.date, subject: j.subject, takeaways: String((j.text && j.text.takeaways) || '').split('\n') };
  try {
    const r = await require('./telegram').postIssue(issue, { token, chat, pin: live });
    console.log(r === 'skipped' ? 'Telegram 頻道今天已貼過，跳過' : 'Telegram 已貼到 ' + chat);
    return null;
  } catch (e) {
    console.warn('Telegram：' + e.message);
    return 'Telegram 頻道：' + e.message;
  }
}

async function main() {
  const d = today();
  const dir = env.ISSUE || 'issues/' + d;
  const file = path.join(dir, 'sections.json');
  if (!fs.existsSync(file)) {
    if (env.SCHEDULED === '1' && MODE === 'live' && weekday(d) !== 6) {
      return fail(d, '找不到今天的 ' + file + '。雲端排程可能沒有推上 GitHub。今天沒有寄給任何訂閱者。');
    }
    console.log('沒有 ' + file + '，不寄。');
    return;
  }
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!j.date || !j.subject || !j.sections || !j.sections.takeaways) return fail(d, file + ' 缺欄位（date / subject / sections.takeaways）。沒有寄給任何訂閱者。');

  if (MODE === 'test') {
    let me = null;
    try { me = (await api({ api: 'subscribers' })).subscribers.find(r => r.email === ADMIN) || null; }
    catch (e) { console.warn('讀不到訂閱者名單，用全部區塊、不附連結寄測試信：' + e.message); }
    let pv = null;
    if (me) { try { pv = await personal(j, me); } catch (e) { console.warn('個人版存檔失敗：' + e.message); } }
    const m = assemble(j, me ? me.keys : ALL_KEYS, me ? me.token : '', { ref: me ? me.ref : '' });
    await send(ADMIN, '[測試 ' + new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }) + '] ' + j.subject, m.text, m.html, me ? manageUrl(me.token) : null);
    console.log('測試信已寄給 ' + ADMIN + '（' + file + '）');
    await runLog({ date: j.date, mode: 'test', total: 1, sent: 1, line: me && me.line ? 1 : 0, personalFail, errors: [] });
    if (me && me.line) {
      try { if (await linePush(me.line, j, me, pv)) console.log('LINE 測試訊息已推送'); else console.log('沒有 LINE_CHANNEL_ACCESS_TOKEN，沒推 LINE'); }
      catch (e) { console.warn('LINE 推送失敗：' + e.message); }
    }
    await telegramPost(j, false);
    return;
  }

  // live：只寄今天這一期，避免手動重跑時把舊的一期寄出去
  if (j.date !== d) return fail(d, file + ' 的日期是 ' + j.date + '，不是今天，沒有寄。');
  // 先貼 Telegram：它不需要訂閱者名單，名單讀不到也照貼
  const tgErr = await telegramPost(j, true);
  const subs = (await api({ api: 'subscribers' })).subscribers;
  const todo = subs.filter(r => r.last_sent !== j.date);
  console.log('訂閱者 ' + subs.length + ' 人，今天還沒寄的 ' + todo.length + ' 人');

  const errors = tgErr ? [tgErr] : [];
  let pending = [], sent = 0, lineSent = 0;
  const flush = async () => {
    if (!pending.length) return;
    try { await api({ api: 'sent', date: j.date, emails: pending }); }
    catch (e) { errors.push('回寫 last_sent 失敗（下次重跑這些人會再收到一次）：' + e.message); }
    pending = [];
  };
  for (const r of todo) {
    try {
      // 只用 LINE 訂閱的人（email 欄是 line:LINE userId）：不寄信，只推 LINE
      if (String(r.email).indexOf('line:') === 0) {
        if (!env.LINE_CHANNEL_ACCESS_TOKEN) { errors.push('有 LINE 訂閱者但沒有 LINE_CHANNEL_ACCESS_TOKEN'); continue; }
        await linePush(r.line, j, r);
        lineSent++;
        pending.push(r.email);
        if (pending.length >= SENT_BATCH) await flush();
        continue;
      }
      const keys = (r.keys || []).filter(k => MENU.byKey[k]);
      // 先存個人版：信裡「在網頁上看」、網站登入後看到的、LINE「看我的全文」都是這一份。存不了也照寄
      let pv = null;
      try { pv = await personal(j, r); } catch (e) { personalFail++; console.warn(r.email + ' 個人版存檔失敗：' + e.message); }
      const m = assemble(j, keys, r.token, { ref: r.ref });
      await send(r.email, j.subject, m.text, m.html, manageUrl(r.token));
      pending.push(r.email);
      sent++;
      if (r.line) {
        try { if (await linePush(r.line, j, r, pv)) lineSent++; }
        catch (e) { errors.push(r.email + ' 的 LINE 通知：' + e.message); }
      }
      if (pending.length >= SENT_BATCH) await flush();
    } catch (e) {
      errors.push(r.email + '：' + e.message);
      // Gmail 當天寄信上限：停下來，剩下的人沒標 last_sent，下次重跑會補寄
      if (/limit|quota|5\.4\.5|daily/i.test(e.message)) { errors.push('已達 Gmail 寄信上限，停止寄送。'); break; }
    }
  }
  await flush();
  console.log('寄出 ' + sent + ' 封，LINE ' + lineSent + ' 則');
  await runLog({ date: j.date, mode: 'live', total: todo.length, sent, line: lineSent, personalFail, errors });
  if (errors.length) await fail(d, '寄出 ' + sent + ' 封，有 ' + errors.length + ' 個問題：\n' + errors.join('\n'));
}

module.exports = { assemble, KEYS, lineMessage };

if (require.main === module) {
  main()
    .catch(e => fail(today(), '執行錯誤：' + (e && e.stack || e)))
    .finally(() => transport && transport.close());
}
