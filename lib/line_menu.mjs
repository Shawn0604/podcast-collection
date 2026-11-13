// LINE 圖文選單的語言：預設是中文選單（tool/line_richmenu.js 設給所有人），英文讀者另外接上英文選單。
// webhook（換語言、訂閱時）和 tool/send_mail.js（每天推送前）都會呼叫，讓選單永遠跟讀者的語言一樣。
// 英文選單的名稱以 fiveminute-en 開頭（tool/line_richmenu.js 建的）。查不到英文選單就什麼都不做。
let enId = null;
async function enMenuId(token) {
  if (enId) return enId;
  const r = await fetch('https://api.line.me/v2/bot/richmenu/list', { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) return '';
  const { richmenus } = await r.json();
  const m = (richmenus || []).filter(x => String(x.name).startsWith('fiveminute-en')).sort((a, b) => String(b.name).localeCompare(String(a.name)))[0];
  enId = m ? m.richMenuId : '';
  return enId;
}
// lang 'en'：接上英文選單；其他：拿掉個人選單，回到預設的中文選單
export async function syncMenu(token, userId, lang) {
  if (!token || !userId) return false;
  if (lang === 'en') {
    for (let i = 0; i < 2; i++) {
      const id = await enMenuId(token);
      if (!id) return false;
      const r = await fetch('https://api.line.me/v2/bot/user/' + userId + '/richmenu/' + id, { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
      if (r.ok) return true;
      enId = null; // 選單重建過（舊的 id 不在了）：重查一次
    }
    return false;
  }
  const r = await fetch('https://api.line.me/v2/bot/user/' + userId + '/richmenu', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
  return r.ok || r.status === 404;
}
