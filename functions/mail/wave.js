// 分時段寄送：https://fiveminute.today/mail/wave（Cloudflare Pages Function）
// Apps Script 的 waveTick（每小時一次）在倫敦早上 8 點、紐約早上 7 點呼叫這裡，這裡再觸發 .github/workflows/mail.yml（wave=europe／americas）。
// 為什麼繞這一圈：GitHub 的排程常晚 3 小時，Apps Script 的觸發器準時；能觸發 Action 的權杖（MAIL_DISPATCH_TOKEN）已經放在 Pages，
// 不用再把 GitHub 權杖放進 Apps Script。用 SEND_API_KEY 驗證是 Apps Script 呼叫的。
// wave=short-en：同一個 waveTick 在紐約早上 8 點呼叫，觸發 .github/workflows/short.yml 發今天的英文短影音（issues/日期/en，scheduled=yes）。
// wave=short-b：台北 17–20 點（稿子推上來後）觸發 short.yml 發傍晚那支中文短影音（issues/日期/b，scheduled=yes；2026-12-03）。
// wave=clip（n＝1–8）：台北一大早 3、4、5 點（昨天傍晚那支的精華 6、7、8）、9 點起（早上那支的精華 1），下午 3 點起：15、16、17 點精華 2、3、4，傍晚那支完整版發出後一小時精華 5，觸發 .github/workflows/clips.yml 發當天的精華（1–4 早上那支、5–8 傍晚那支；2026-12-06 起每支 4 段）。
// 需要的 Pages secrets（site.yml 寫入）：SEND_API_KEY、MAIL_DISPATCH_TOKEN
const REPO = 'Shawn0604/podcast-collection';
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!env.SEND_API_KEY || b.key !== env.SEND_API_KEY) return json({ ok: false, error: 'unauthorized' }, 401);
  const short = b.wave === 'short-en' || b.wave === 'short-b', clip = b.wave === 'clip';
  if (b.wave !== 'europe' && b.wave !== 'americas' && !short && !clip) return json({ ok: false, error: 'bad wave' }, 400);
  if ((short || clip) && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return json({ ok: false, error: 'bad date' }, 400);
  if (clip && ![1, 2, 3, 4, 5, 6, 7, 8].includes(b.n)) return json({ ok: false, error: 'bad n' }, 400);
  if (!env.MAIL_DISPATCH_TOKEN) return json({ ok: false, error: 'no MAIL_DISPATCH_TOKEN' }, 500);
  const r = await fetch('https://api.github.com/repos/' + REPO + '/actions/workflows/' + (short ? 'short.yml' : clip ? 'clips.yml' : 'mail.yml') + '/dispatches', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.MAIL_DISPATCH_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fiveminute-wave', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: short ? { action: 'post', issue: 'issues/' + b.date + (b.wave === 'short-b' ? '/b' : '/en'), scheduled: 'yes' } : clip ? { n: String(b.n), date: b.date } : { mode: 'live', wave: b.wave } }),
  });
  if (!r.ok) return json({ ok: false, error: 'GitHub ' + r.status + ' ' + (await r.text()).slice(0, 200) }, 502);
  return json({ ok: true, wave: b.wave });
}

export async function onRequestGet() {
  return new Response('mail wave', { status: 200 });
}
