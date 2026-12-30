// 分時段寄送：https://fiveminute.today/mail/wave（Cloudflare Pages Function）
// Apps Script 的 waveTick（每小時一次）在倫敦早上 8 點、紐約早上 7 點呼叫這裡，這裡再觸發 .github/workflows/mail.yml（wave=europe／americas）。
// 為什麼繞這一圈：GitHub 的排程常晚 3 小時，Apps Script 的觸發器準時；能觸發 Action 的權杖（MAIL_DISPATCH_TOKEN）已經放在 Pages，
// 不用再把 GitHub 權杖放進 Apps Script。用 SEND_API_KEY 驗證是 Apps Script 呼叫的。
// wave=short-en：同一個 waveTick 在紐約早上 8 點呼叫，觸發 .github/workflows/short.yml 發今天的英文短影音（issues/日期/en，scheduled=yes）。
// wave=short-a：台北 10–15 點（2026-12-14 起）觸發 short.yml 發早上那支中文短影音（issues/日期，scheduled=yes；推上來時只做影片）。
// wave=short-b：台北 18–21 點（2026-12-14 起，原本 17–20）（稿子推上來後）觸發 short.yml 發傍晚那支中文短影音（issues/日期/b，scheduled=yes；2026-12-03）。
// wave=clip（n＝1–10）：觸發 .github/workflows/clips.yml 發一支短片（1–4 早上那支剪的精華、5–10 傍晚那批獨立短片；幾點發哪一支看 apps-script/Code.gs 的 clipPlanOf）。
// wave=greeting（date＝節日那天）：節日前後每小時觸發 .github/workflows/greeting.yml，把祝福在每個人當地 0 點送出（tool/greeting.js，2026-12-27）。
// wave=boss：墨爾本 07:50–08:50 之間叫一次 .github/workflows/boss_mail.yml（timed=yes），那邊等到 9:00 整寄給 Shawn 自己（2026-12-30）。
// wave=film：台北 18:03 以後、19:00 以後各叫一次 .github/workflows/watch.yml，把 Facebook 剛發出的早晨日報動畫傳到 YouTube、補來源留言（2026-12-30）。
// 需要的 Pages secrets（site.yml 寫入）：SEND_API_KEY、MAIL_DISPATCH_TOKEN；短片補發的通知用 TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT（沒有就只補發不通知）
import rules from '../../site/admin/rules.js';
const REPO = 'Shawn0604/podcast-collection';
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!env.SEND_API_KEY || b.key !== env.SEND_API_KEY) return json({ ok: false, error: 'unauthorized' }, 401);
  const short = b.wave === 'short-en' || b.wave === 'short-b' || b.wave === 'short-a', clip = b.wave === 'clip', greet = b.wave === 'greeting', boss = b.wave === 'boss', film = b.wave === 'film';
  if (b.wave !== 'europe' && b.wave !== 'americas' && !short && !clip && !greet && !boss && !film) return json({ ok: false, error: 'bad wave' }, 400);
  if ((short || clip || greet) && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return json({ ok: false, error: 'bad date' }, 400);
  // 5–10：傍晚 6 支獨立短片（2026-12-19）
  if (clip && ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(b.n)) return json({ ok: false, error: 'bad n' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, error: 'no MAIL_DISPATCH_TOKEN' }, 500);
  const r = await fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + (short ? 'short.yml' : clip ? 'clips.yml' : greet ? 'greeting.yml' : boss ? 'boss_mail.yml' : film ? 'watch.yml' : 'mail.yml') + '/dispatches', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.MAIL_DISPATCH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fiveminute-wave', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: short ? { action: 'post', issue: 'issues/' + b.date + (b.wave === 'short-b' ? '/b' : b.wave === 'short-a' ? '' : '/en'), scheduled: 'yes' } : clip ? { n: String(b.n), date: b.date } : greet ? { date: b.date, mode: 'live' } : boss ? { timed: 'yes' } : film ? {} : { mode: 'live', wave: b.wave } }),
  });
  if (!r.ok) return json({ ok: false, error: 'GitHub ' + r.status + ' ' + (await r.text()).slice(0, 200) }, 502);
  // retry（2026-12-08）：Apps Script 發現精華觸發了一小時，社群紀錄還是空的（GitHub 沒真的跑，例如 12/7 精華 6 的 startup_failure），補觸發一次；
  // 用值班助理的 Telegram 告訴使用者。通知失敗不影響補發
  if (clip && b.retry && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_OWNER_CHAT) {
    const text = '🔧 自己處理了\n• ' + rules.clipName(b.n, rules.soloClip(b.n, b.date)) + '（' + Number(b.date.slice(5, 7)) + '/' + Number(b.date.slice(8, 10)) + ' 那期）觸發一小時後還沒有任何發文紀錄，GitHub 可能沒跑起來\n→ 已自動重發一次';
    await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_OWNER_CHAT, text, disable_web_page_preview: true }) }).catch(() => null);
  }
  return json({ ok: true, wave: b.wave });
}

export async function onRequestGet() {
  return new Response('mail wave', { status: 200 });
}
