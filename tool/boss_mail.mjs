// 〈三分鐘〉早晨信（2026-12-24）：只寄給 Shawn 自己，和訂閱者的日報是兩回事。由 .github/workflows/boss_mail.yml 每天墨爾本早上寄
// 使用者：「我怎麼更快速藉由這個網站獲取有效的訊息，讓我成長」「不僅限於網站，mail 也可以」
// 題目、新概念、寫過的一句話和〈統整〉的〈三分鐘〉用同一份計算（site/admin/boss/learn.js），答案放在信的最下面，不打開網站也做得完
// 環境變數：GMAIL_USER、GMAIL_APP_PASSWORD、CAREER_KEY（讀做到哪、寫過什麼；讀不到照樣寄）。DRY=檔名：只存成 HTML 不寄
// 這個 repo 的紀錄是公開的：不要印出信的內容、公司名稱、自己寫的話
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), env = process.env, root = new URL('..', import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const code = p => { const m = { exports: {} }; new Function('module', 'window', fs.readFileSync(new URL(p, root), 'utf8'))(m, undefined); return m.exports; };
const F = code('site/admin/boss/learn.js');
const LEARN = 'https://raw.githubusercontent.com/Shawn0604/Integration/data/learn.json', APP = 'https://fiveminute.today/admin/boss/', SITE = 'https://fiveminute.today';
const STATE = fs.readFileSync(new URL('functions/admin/api/boss.js', root), 'utf8').match(/const URL_ = '([^']+)'/)[1];
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)), WD = '日一二三四五六';

export function build(L, mo, app, rows, picks, today) {
  const S = { card: app.card || {}, note: app.note || {}, seen: app.seen || [], day: app.day || [] };
  const q = F.quiz(L, mo, S, today), c = F.concept(L, S, today), due = F.noteDue(S, today), x = L.news[0], w = F.week(S, today);
  const rep = (rows || []).filter(r => /回覆|面試|錄取|offer/i.test(r.status) && !/未/.test(r.status) && F.dayNo(r.date) > F.dayNo(today) - 7);
  const P = (t, s) => '<p style="margin:0;' + (s || '') + '">' + t + '</p>', H = t => '<h2 style="margin:0 0 8px;font-size:15px;line-height:24px;font-weight:700;color:#0F3D2E">' + t + '</h2>';
  const box = (h, bg, line) => '<div style="margin:0 0 14px;padding:18px 20px;border:1px solid ' + (line || '#E7E7E3') + ';border-radius:12px;background:' + (bg || '#FFFFFF') + '">' + h + '</div>';
  const a = (u, t) => '<a href="' + esc(u) + '" style="color:#0F3D2E;font-weight:600">' + t + '</a>', btn = (u, t) => '<a href="' + u + '" style="display:inline-block;margin-top:14px;padding:9px 18px;border-radius:999px;background:#0F3D2E;color:#FFFFFF;font-weight:700;text-decoration:none">' + t + '</a>';
  const link = u => u[0] === '#' ? APP + u : /^https?:/.test(u) ? u : SITE + u, grey = 'font-size:13px;line-height:20px;color:#6E726F', num = l => l.map((t, i) => P('<b style="color:#0F3D2E">' + (i + 1) + '</b>　' + t, 'margin-top:8px')).join('');
  let h = '';
  if (rep.length) h += box(H('有公司回覆你') + num(rep.slice(0, 3).map(r => esc(r.company) + '，' + esc(r.title) + '，' + esc(r.status))) + btn('https://mail.google.com/', '打開信箱'), '#FDF3F2', '#F3D9D6');
  if (q.list.length) h += box(H('先想一下') + P('在心裡講一遍再往下看，答案在信的最下面', grey) + num(q.list.map(k => '<b>' + esc(k.q) + '</b><br><span style="' + grey + '">' + esc(k.from) + '，' + esc(k.ask) + '</span>')) + btn(APP + '#go', '打開記答案'), '#E8F1EB', '#D3E3D9');
  h += box(H(md(x.d) + ' 日報的重點') + P(esc(x.h), 'font-size:17px;line-height:26px;font-weight:700') + num(x.t.map(esc)) + (x.en ? P(esc(x.en.h), 'margin-top:12px;color:#6E726F') : '') + P(a(SITE + '/issues/' + x.d + '/', '讀全文') + (x.en ? '　' + a(SITE + x.en.u, '讀英文版') : ''), 'margin-top:12px'));
  if (c) h += box(H('今天的新概念') + P(esc(c.q), 'font-size:17px;line-height:26px;font-weight:700') + P(esc(c.a), 'margin-top:4px') + (c.hit ? P(md(c.hit.d) + ' 日報用到：' + esc(c.hit.t), 'margin-top:8px;' + grey) : '') + P(a(link(c.u), '看完整說明'), 'margin-top:10px'));
  if (due) h += box(H('你 ' + md(due.d) + ' 寫的，做了嗎') + P(esc(due.x), 'font-size:17px;line-height:26px;font-weight:700') + btn(APP + '#go', '打開回答'), '#F6F2E9', '#E9E2D3');
  if (picks[0]) h += box(H('今天聽') + P(esc(picks[0].zh || picks[0].title), 'font-size:17px;line-height:26px;font-weight:700') + P(esc(picks[0].channel) + '，聽 ' + picks[0].seg + ' 分鐘', grey) + P(a('https://www.youtube.com/watch?v=' + encodeURIComponent(picks[0].id) + (picks[0].start ? '&t=' + picks[0].start + 's' : ''), '在 YouTube 打開'), 'margin-top:10px'), '#F6F2E9', '#E9E2D3');
  if (q.list.length) h += box(H('答案') + num(q.list.map(k => '<b>' + esc(k.q) + '</b><br>' + k.a.map(esc).join('<br>'))));
  const d = new Date(today + 'T12:00:00Z');
  const html = '<!doctype html><html lang="zh-Hant"><body style="margin:0;background:#F6F6F4"><div style="max-width:600px;margin:0 auto;padding:20px 14px 32px;font-family:-apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;font-size:15px;line-height:25px;color:#1B1D1C">'
    + P((d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日 星期' + WD[d.getUTCDay()] + (w.n ? '，這週做了 ' + w.n + ' 天' : ''), 'padding:0 4px 12px;' + grey) + h + '</div></body></html>';
  const first = q.list[0];
  return { subject: rep.length ? '有 ' + rep.length + ' 家公司回覆你' : '三分鐘｜' + (first ? first.q : x.s || x.h), html, text: '三分鐘\n\n' + q.list.map((k, i) => (i + 1) + ' ' + k.q + '（' + k.ask + '）').join('\n') + '\n\n' + x.h + '\n' + x.t.join('\n') + '\n\n' + APP + '#go' };
}

async function run() {
  const get = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
  const L = await get(LEARN);
  const c = env.CAREER_KEY ? await get(STATE + '?key=' + encodeURIComponent(env.CAREER_KEY)).catch(() => { console.log('::warning::讀不到做到哪了，這封用一般的題目'); return {}; }) : {};
  const e = read('state/english.json'), fb = e.feedback || {}, picks = (e.picks || []).filter(p => !fb[p.id] || (fb[p.id].v == null ? fb[p.id] : fb[p.id].v) >= 0);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());
  const m = build(L, read('site/admin/boss/motivation.json').items, c.app || {}, c.rows || [], picks, today);
  if (env.DRY) { fs.writeFileSync(env.DRY, m.html); console.log('存好了，沒有寄'); return; }
  const to = fs.readFileSync(new URL('tool/send_mail.js', root), 'utf8').match(/const ADMIN = '([^']+)'/)[1];
  await require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD } }).sendMail({ from: { name: '三分鐘', address: env.GMAIL_USER }, to, subject: m.subject, text: m.text, html: m.html });
  console.log('寄好了');
}
if (process.argv[1] && import.meta.url.endsWith('/' + process.argv[1].split(/[\\/]/).pop())) run().catch(e => { console.error('沒寄出去：' + String(e.message).slice(0, 200)); process.exit(1); });
