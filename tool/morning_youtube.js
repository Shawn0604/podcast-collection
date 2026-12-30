#!/usr/bin/env node
// 早晨日報的動畫也放到 YouTube（使用者 2026-12-30：「我覺得早晨日報也要放到YOTUBE」「YOUTUBE帳號要不一樣 跟fb同一個概念」）
// → 獨立的頻道「早晨日報」，不放「早上五分鐘」的頻道。用同一個 Google Cloud 專案，權杖分開存。見 docs/watch.md
//   node tool/morning_youtube.js run      watch.yml 每次跑：Facebook 那支真的發出去了，就把同一支傳上來（一次一支，只補最近 3 天）；Meta 那邊刪掉不發的，這裡也不發
//   第一次授權（頻道開好以後）：
//   node tool/morning_youtube.js listen   在使用者的電腦跑：叫 morning_youtube.yml 把授權連結寄到他的信箱，等他在這台電腦點開（要在同一台：按允許以後接回這台的 127.0.0.1）、選「早晨日報」、按允許
//   node tool/morning_youtube.js link｜save   morning_youtube.yml 用的：產生連結、寄信；把授權換成權杖，加密存成 state/morning_youtube.enc
// - 用戶端密碼只在 GitHub secrets，電腦上不用貼任何金鑰；授權碼用過就失效
// - 紀錄在 state/watch.json 每支影片的 yt：{ id, at }
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const yt = require('./youtube'), th = require('./threads');
const ROOT = process.env.SUPPLY_ROOT || path.join(__dirname, '..'), STORE = path.join(ROOT, 'state', 'morning_youtube.enc');
const MAIN = 'UCdvllvRhHr7c32om5NX-O3Q';  // 早上五分鐘的頻道：選錯就擋下來
const PORT = 8791, BACK = 'http://127.0.0.1:' + PORT, DAY = 864e5, REPO = process.env.GITHUB_REPOSITORY || 'Shawn0604/podcast-collection';
const first = s => String(s || '').trim().split('\n')[0].trim();

function load(env, file) {
  file = file || STORE;
  if (!env.THREADS_KEY || !env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !fs.existsSync(file)) return null;
  const p = JSON.parse(th.decrypt(JSON.parse(fs.readFileSync(file, 'utf8')), env.THREADS_KEY));
  return p.refresh && p.id && p.id !== MAIN ? { id: env.YOUTUBE_CLIENT_ID, secret: env.YOUTUBE_CLIENT_SECRET, refresh: p.refresh, channel: p.id } : null;
}

// ---------- 發片 ----------
const film = id => { const d = path.join(ROOT, 'notes/watch/film', id), j = path.join(d, 'ready.json'); return fs.existsSync(j) ? { tag: JSON.parse(fs.readFileSync(j, 'utf8')).tag, text: fs.readFileSync(path.join(d, 'post.txt'), 'utf8').replace(/\r\n/g, '\n').trim() } : null; };
// 說明：貼文的內文（第一行是標題，不重複）、全文和資料來源的網址
function meta(text, slot) {
  const body = text.split('\n').slice(1).join('\n').replace(/\n*全文在[^\n]*\s*$/, '').trim(), u = 'https://fiveminute.today/supply/' + slot + '/';
  return { title: first(text), description: [body, '全文和資料來源：' + u, '早晨日報，每天一支，看懂一條供應鏈'].filter(Boolean).join('\n\n'), tags: ['早晨日報', '供應鏈', '財經', '產業分析'], lang: 'zh-TW' };
}
// 該傳的：Facebook 已經發出、還沒傳過、最近 3 天，先發的先傳
const due = (st, now) => Object.entries(st.seen || {}).filter(([id, x]) => x.fb && x.fb.live && !x.fb.off && x.fb.page === 'morning' && !x.yt && now - Date.parse(x.fb.at) < 3 * DAY && film(id)).sort((a, b) => a[1].fb.at < b[1].fb.at ? -1 : 1).map(x => x[0]);

async function run(st, o) {
  const id = due(st, o.now)[0]; if (!id) return null;
  const x = st.seen[id], f = film(id), m = meta(f.text, x.slot), tok = await o.api.accessToken(o.auth), { channel, items } = await o.api.recentUploads(tok, 25);
  if (channel.id !== o.auth.channel) throw new Error('權杖不是「早晨日報」的頻道，先不發');
  const old = items.find(v => v.title === m.title);  // 上次傳好但紀錄沒存進去：認它，不重複傳
  const vid = old ? old.id : await o.api.upload(tok, await o.video(f.tag), m);
  x.yt = { id: vid, at: new Date(o.now).toISOString() };
  await o.log(x.fb.day, 'posted', m.title);
  if (!old) await o.tell('▶️ 早晨日報 YouTube 剛發出：' + m.title + '\nhttps://www.youtube.com/shorts/' + vid);
  return vid;
}
async function video(tag) {
  const r = await fetch('https://github.com/' + REPO + '/releases/download/' + encodeURIComponent(tag) + '/video.mp4');
  if (!r.ok) throw new Error('下載 ' + tag + ' ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

// ---------- 第一次授權 ----------
// n 是每次不同的亂數，簽章和 PKCE 的 verifier 都從 THREADS_KEY 算：別人拿到連結或授權碼都換不出權杖
const mac = (key, s) => crypto.createHmac('sha256', key).update('morning-youtube|' + s).digest('base64url');
function link(env, n) {
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, redirect_uri: BACK, response_type: 'code', scope: yt.SCOPES.join(' '), access_type: 'offline', prompt: 'select_account consent',
    state: n + '.' + mac(env.THREADS_KEY, 'state' + n), code_challenge: crypto.createHash('sha256').update(mac(env.THREADS_KEY, 'verifier' + n)).digest('base64url'), code_challenge_method: 'S256' });
}
async function save(env, api, file) {
  const { code, state } = JSON.parse(env.MORNING_YT_CODE || '{}'), n = String(state || '').split('.')[0];
  if (!code || state !== n + '.' + mac(env.THREADS_KEY, 'state' + n)) throw new Error('授權碼對不上，重新跑 listen');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, code, code_verifier: mac(env.THREADS_KEY, 'verifier' + n), redirect_uri: BACK, grant_type: 'authorization_code' }) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) throw new Error('Google 沒有給權杖：' + r.status + ' ' + (j.error || ''));
  const c = await api.channel(j.access_token);
  if (c.id === MAIN) throw new Error('選到「早上五分鐘」的頻道了，要選「早晨日報」，重新跑 listen');
  fs.writeFileSync(file || STORE, JSON.stringify(th.encrypt(JSON.stringify({ refresh: j.refresh_token, id: c.id, title: c.title }), env.THREADS_KEY)) + '\n');
  return c;
}
// 寄給自己（收件人同早上的後台報告）；repo 的執行紀錄是公開的，連結不印出來
async function mail(env, u) {
  const to = fs.readFileSync(path.join(__dirname, 'send_mail.js'), 'utf8').match(/const ADMIN = '([^']+)'/)[1], P = 'margin:0 0 14px;font-size:16px;line-height:26px;color:#1C1E1D';
  await require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD } }).sendMail({ from: { name: '早晨日報', address: env.GMAIL_USER }, to, subject: '早晨日報 YouTube：頻道開好後按這裡允許',
    text: '用筆電打開這個連結，選「早晨日報」，按允許\n\n' + u,
    html: '<div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,\'PingFang TC\',\'Microsoft JhengHei\',sans-serif"><p style="' + P + '">用筆電點，手機點會接不回來</p><p style="margin:0 0 18px"><a href="' + u.replace(/&/g, '&amp;') + '" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0F3D2E;color:#fff;font-size:16px;font-weight:600;text-decoration:none">連接早晨日報 YouTube</a></p><p style="' + P + '">1　選 fiveminute.brief，再選「早晨日報」頻道<br>2　看到「Google 尚未驗證」按進階，再按前往<br>3　全部打勾，按允許</p></div>' });
}
async function listen() {
  const { execFileSync } = require('child_process'), gh = (a, input) => execFileSync('gh', a.concat('-R', REPO), { input, stdio: ['pipe', 'inherit', 'inherit'] });
  const got = new Promise((ok, no) => {
    const srv = require('http').createServer((q, s) => {
      const u = new URL(q.url, BACK); if (u.pathname !== '/') { s.writeHead(404); return s.end(); }
      const code = u.searchParams.get('code'), state = u.searchParams.get('state');
      s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end('<meta name="viewport" content="width=device-width"><p style="font:18px sans-serif;margin:40px">' + (code ? '好了，可以關掉這一頁' : '沒有完成，回到剛剛的連結再按一次') + '</p>');
      if (code) { srv.close(); ok(JSON.stringify({ code, state })); }
    }).on('error', no).listen(PORT, '127.0.0.1');
    setTimeout(() => { srv.close(); no(new Error('等了 12 小時沒有人按允許，重新跑一次')); }, 12 * 3600e3).unref();
  });
  gh(['workflow', 'run', 'morning_youtube.yml', '-f', 'action=link']); console.log('連結大約 1 分鐘後寄到信箱，在這台電腦點開、選「早晨日報」、按允許');
  gh(['secret', 'set', 'MORNING_YT_CODE'], await got);
  gh(['workflow', 'run', 'morning_youtube.yml', '-f', 'action=save']); console.log('收到了，正在存權杖');
}

async function main([cmd]) {
  const env = process.env, tell = m => require('./watch').dm(m);
  if (cmd === 'listen') return listen();
  if (cmd === 'link') { await mail(env, link(env, crypto.randomBytes(12).toString('hex'))); return console.log('連結寄出去了'); }
  if (cmd === 'save') { const c = await save(env, yt); await tell('✅ YouTube 接好了：' + c.title).catch(() => { }); return console.log('存好了：' + c.title + '（' + c.id + '）'); }
  if (cmd !== 'run') throw new Error('用法：node tool/morning_youtube.js run｜listen｜link｜save');
  const auth = load(env); if (!auth) return console.log('還沒有「早晨日報」YouTube 的權杖，跳過');
  const f = path.join(ROOT, 'state/watch.json'), st = JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await run(st, { auth, api: yt, now: Date.now(), video, tell: m => tell(m).catch(e => console.log('私訊失敗：' + e.message)), log: (d, s, n) => require('./social_log').logSocial(d, 'youtube-morning', s, n, 'watch') });
  if (v) fs.writeFileSync(f, JSON.stringify(st, null, 1) + '\n');
  console.log(v ? '傳到 YouTube 了：' + v : '沒有要傳的');
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { load, meta, due, run, link, save, MAIN };
