// 社群發文紀錄：每個平台貼完（或貼不出去）寫一筆到 Apps Script「社群紀錄」分頁，後台「今天」的「社群發文」卡片讀它。
// 寄信的 mail Action、手動補貼的 threads／telegram／facebook Action 都會寫；Threads 每週更新權杖也寫（platform threads-token）。
// 寫不進去只印警告，不影響發文。沒有 SEND_API_KEY（例如本機）就不寫。見 docs/admin.md。
const APP_URL = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';

// platform：telegram-zh、telegram-en、threads、facebook、instagram、threads-token
// status：posted（這次貼出）、skipped（之前已貼過）、text（圖片失敗改發純文字）、failed（沒貼出）
async function logSocial(date, platform, status, note, source) {
  const key = process.env.SEND_API_KEY;
  if (!key) return;
  try {
    const res = await fetch(APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key, api: 'socialLog', date, platform, status, note: String(note || '').slice(0, 500), source: source || process.env.GITHUB_WORKFLOW || 'local' }),
      redirect: 'follow',
    });
    const j = JSON.parse(await res.text());
    if (!j.ok) throw new Error(j.error);
  } catch (e) { console.warn('社群紀錄寫入失敗：' + e.message); }
}

// 某一期、某平台之前有沒有貼成功（讀後台總覽的社群紀錄）。給沒辦法查舊訊息的 Telegram 判斷重複用。
// 讀不到（沒有 SEND_API_KEY、Apps Script 出錯）就當作沒貼過：寧可多貼一次，也不要漏貼。
async function socialPosted(date, platform) {
  const key = process.env.SEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch(APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key, api: 'adminOverview' }),
      redirect: 'follow',
    });
    const j = JSON.parse(await res.text());
    const day = ((j.social && j.social.days) || []).find(d => String(d.date).replace(/^'/, '') === date);
    return !!(day && day.p && day.p[platform] && day.p[platform].ok);
  } catch (e) { console.warn('讀不到社群紀錄（當作沒貼過）：' + e.message); return false; }
}

// 台北今天的日期（權杖更新那種沒有期數的紀錄用）
const taipeiToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

module.exports = { logSocial, socialPosted, taipeiToday };
