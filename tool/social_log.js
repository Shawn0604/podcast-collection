// 社群發文紀錄：每個平台貼完（或貼不出去）寫一筆到 Apps Script「社群紀錄」分頁，後台「今天」的「社群發文」卡片讀它。
// 寄信的 mail Action、手動補貼的 threads／telegram／facebook Action 都會寫；Threads 每週更新權杖也寫（platform threads-token）。
// 寫不進去只印警告，不影響發文。沒有 SEND_API_KEY（例如本機）就不寫。見 docs/admin.md。
const APP_URL = process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxTsUMnYHOME-Hmdyazlp69g_C6c6VKM9w4_33kM7fLwqrJSJa41Gm8iqyW8MugeEwP/exec';
// 連不上 Apps Script 時不要乾等（2026-12-04：早上那支影片發文時 Apps Script 連不上，每次卡 5 分鐘、卡了 4 次，白白用掉 20 分鐘 GitHub 執行時間）：
// 每次最多等 30 秒；同一次執行連續 2 次連不上（逾時、網路錯誤），之後的紀錄就跳過，只印警告。Apps Script 有回應但回錯誤不算連不上
const TIMEOUT_MS = Number(process.env.SOCIAL_LOG_TIMEOUT_MS) || 30000;
let netFails = 0;
const down = () => netFails >= 2;
async function call(payload) {
  if (down()) throw new Error('這次執行已經連續 2 次連不上 Apps Script，跳過');
  let res;
  try {
    res = await fetch(APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) { netFails++; throw new Error((e.name === 'TimeoutError' ? '等了 ' + TIMEOUT_MS / 1000 + ' 秒沒有回應' : e.message)); }
  netFails = 0;
  return JSON.parse(await res.text());
}

// platform：telegram-zh、telegram-en、threads、facebook、instagram、threads-token
// status：posted（這次貼出）、skipped（之前已貼過）、text（圖片失敗改發純文字）、failed（沒貼出）
async function logSocial(date, platform, status, note, source) {
  const key = process.env.SEND_API_KEY;
  if (!key) return;
  try {
    const j = await call({ key, api: 'socialLog', date, platform, status, note: String(note || '').slice(0, 500), source: source || process.env.GITHUB_WORKFLOW || 'local' });
    if (!j.ok) throw new Error(j.error);
  } catch (e) { console.warn('社群紀錄寫入失敗：' + e.message); }
}

// 某一期、某平台之前有沒有貼成功（讀後台總覽的社群紀錄）。給沒辦法查舊訊息的 Telegram 判斷重複用。
// 讀不到（沒有 SEND_API_KEY、Apps Script 出錯）就當作沒貼過：寧可多貼一次，也不要漏貼。
async function socialPosted(date, platform) {
  const key = process.env.SEND_API_KEY;
  if (!key) return false;
  try {
    const j = await call({ key, api: 'adminOverview' });
    const day = ((j.social && j.social.days) || []).find(d => String(d.date).replace(/^'/, '') === date);
    return !!(day && day.p && day.p[platform] && day.p[platform].ok);
  } catch (e) { console.warn('讀不到社群紀錄（當作沒貼過）：' + e.message); return false; }
}

// 台北今天的日期（權杖更新那種沒有期數的紀錄用）
const taipeiToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

module.exports = { logSocial, socialPosted, taipeiToday };
