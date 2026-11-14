// 舊網址 fiveminute-5hu.pages.dev → 正式網址 fiveminute.today（301 永久轉址，網址後面的路徑和參數照帶）。
// 舊信、舊 LINE 卡片、舊 Telegram 貼文裡的連結都會自動到新網址。
// 不轉的路徑：
//   /line/   LINE 的 webhook（LINE 不會跟著轉址；LINE 後台改成新網址之前要留著）
//   /mail/   Apps Script 呼叫的分時段寄送（POST 不能轉址）
//   /admin   後台：Cloudflare Access 的保護設在舊網址上，加好新網址之前先留著
// 預覽部署（xxxx.fiveminute-5hu.pages.dev）不轉，方便檢查。
const OLD_HOST = 'fiveminute-5hu.pages.dev';
const NEW_ORIGIN = 'https://fiveminute.today';
const KEEP = /^\/(line|mail|admin)(\/|$)/;

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === OLD_HOST && !KEEP.test(url.pathname)) {
    return Response.redirect(NEW_ORIGIN + url.pathname + url.search, 301);
  }
  return next();
}
