// 舊網址 fiveminute-5hu.pages.dev → 正式網址 fiveminute.today（301 永久轉址，網址後面的路徑和參數照帶）。
// 舊信、舊 LINE 卡片、舊 Telegram 貼文裡的連結都會自動到新網址。
// 不轉的路徑：
//   /line/   LINE 的 webhook（LINE 不會跟著轉址）。LINE 後台已改成新網址（2026-11-14），留著以防萬一
// /mail/（Apps Script 已改呼叫新網址）、/admin（Cloudflare Access 已加上新網址）都已經改用新網址，一起轉過去。
// 預覽部署（xxxx.fiveminute-5hu.pages.dev）不轉，方便檢查。
// www.fiveminute.today 也轉到 fiveminute.today：同一個網站不要有兩個網址（搜尋引擎會當成重複內容）。
const OLD_HOSTS = ['fiveminute-5hu.pages.dev', 'www.fiveminute.today'];
const NEW_ORIGIN = 'https://fiveminute.today';
const KEEP = /^\/line(\/|$)/;

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (OLD_HOSTS.includes(url.hostname) && !KEEP.test(url.pathname)) {
    return Response.redirect(NEW_ORIGIN + url.pathname + url.search, 301);
  }
  return next();
}
