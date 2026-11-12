// Telegram 頻道：每天一則貼文（今天要記住的 3 件事＋「看全文」「下載 PDF」按鈕），由 tool/send_mail.js 呼叫。
// - 頻道是公開的，大家看到同一則，所以連到共用的網頁版 /issues/DATE/（不是個人版）。
// - 讀者自己加入、退出頻道，不用管理名單，也不經過 Apps Script。
// - 不會重複貼：貼完把那則置頂；下次執行（09:30 備援、重跑）先看置頂的是不是今天這期，是就跳過。
//   所以 bot 在頻道裡要有「發佈訊息」和「編輯訊息」（置頂需要）兩個管理員權限。
// 需要 GitHub secrets：TELEGRAM_BOT_TOKEN（@BotFather 給的）、TELEGRAM_CHANNEL（例如 @fiveminute_daily）。
// 選用：TELEGRAM_TEST_CHAT（測試模式貼到這裡，不置頂；沒設就不貼）。
'use strict';
const SITE = 'https://fiveminute-5hu.pages.dev';
const WD = '日一二三四五六';
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const taipeiDate = unix => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date(unix * 1000));
const MARK = '早上五分鐘';

// issue：{ date: 'YYYY-MM-DD', subject, takeaways: ['…', '…', '…'] }
function telegramPost(issue) {
  const d = issue.date;
  const wd = WD[new Date(d + 'T12:00:00+08:00').getUTCDay()];
  const base = SITE + '/issues/' + d + '/';
  const title = String(issue.subject || '').replace(/^📬\s*/, '').replace(/^\d{1,2}\/\d{1,2}\s*[｜|]\s*/, '');
  const items = (issue.takeaways || []).map(t => String(t).replace(/\s*https?:\/\/\S+/g, '').trim()).filter(Boolean).slice(0, 3);
  const text = '<b>' + MARK + '｜' + Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) + '（' + wd + '）</b>\n'
    + (title ? esc(title) + '\n' : '')
    + '\n<b>今天要記住的 3 件事</b>\n'
    + items.map((t, i) => (i + 1) + '. ' + esc(t)).join('\n');
  return {
    text,
    parse_mode: 'HTML',
    // 連結預覽用這期的分享圖（og_image.py 部署時做好）
    link_preview_options: { url: base, prefer_large_media: true },
    reply_markup: { inline_keyboard: [[
      { text: '看全文', url: base },
      { text: '下載 PDF', url: base + 'fiveminute-' + d + '.pdf' },
    ]] },
  };
}

async function call(token, method, body) {
  const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!j || !j.ok) throw new Error('Telegram ' + method + ' ' + res.status + ' ' + ((j && j.description) || ''));
  return j.result;
}

// 回傳 'posted' | 'skipped'（今天已貼過）
// opts：{ token, chat, pin }；pin＝true 時先檢查置頂、貼完再置頂（正式頻道）
async function postIssue(issue, opts) {
  const { token, chat, pin } = opts;
  if (pin) {
    const c = await call(token, 'getChat', { chat_id: chat });
    const p = c.pinned_message;
    if (p && taipeiDate(p.date) === issue.date && String(p.text || '').indexOf(MARK) === 0) return 'skipped';
  }
  const m = await call(token, 'sendMessage', Object.assign({ chat_id: chat }, telegramPost(issue)));
  if (pin) {
    try { await call(token, 'pinChatMessage', { chat_id: chat, message_id: m.message_id, disable_notification: true }); }
    catch (e) { throw new Error('已貼出，但置頂失敗（bot 要有「編輯訊息」權限；不置頂的話重跑會重貼）：' + e.message); }
  }
  return 'posted';
}

module.exports = { telegramPost, postIssue };
