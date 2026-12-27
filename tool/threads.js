// Threads：每期自動發一則貼文（今日重點，週日是本週重點＋當期連結），由 tool/send_mail.js 在亞洲時段的正式寄送時呼叫。
// - 有社群圖卡（tool/social_card.js 部署時做的 /issues/日期/social.png）就發圖片貼文，文字當說明；沒有就發純文字貼文＋連結預覽。
// - 只發中文版（一個帳號一種語言）。貼文標記為 AI 生成內容（is_made_with_ai），和「關於」頁的說明一致。
// - 不會重複貼：發之前先讀帳號最近的貼文，今天這期貼過就跳過。
// - 權杖：Threads 的長期權杖 60 天到期，但到期前可以更新。.github/workflows/threads.yml 每週更新一次，
//   新權杖用 THREADS_KEY 加密後存在 state/threads_token.enc（GitHub secret 不能由 Action 自己改寫，所以存檔案）。
//   讀權杖時先用這個檔案，沒有才用 secret THREADS_TOKEN（第一次設定時貼進去的那一個）。
// 需要 GitHub secrets：THREADS_TOKEN（長期權杖）、THREADS_KEY（加密用的隨機字串）。沒設就不發。見 docs/threads.md。
// 手動：node tool/threads.js preview [issues/日期]（只印出貼文）｜post [issues/日期]｜refresh
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SITE = 'https://fiveminute.today';
const API = 'https://graph.threads.com';
const WD = '日一二三四五六';
const MARK = '早上五分鐘';
const LIMIT = 500; // Threads 文字貼文上限
const STORE = path.join(__dirname, '..', 'state', 'threads_token.enc');
const len = s => [...s].length;

// 貼文開頭（也用來判斷今天貼過了沒）
function headOf(date) {
  const dow = new Date(date + 'T12:00:00+08:00').getUTCDay();
  return MARK + '｜' + Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10)) + '（' + WD[dow] + '）';
}

// issue：{ date, subject, takeaways: ['1. …', 'https://…', …] }
// 回傳 { text, link }。超過 500 字時，先把每件事縮成「；」前面那一句，還是太長就從最後一件開始拿掉
// src：連結上的來源標記（docs/growth.md）。Facebook 共用這段文字，傳 'facebook'
// 每則重點結尾不放句號（使用者 2026-11-16）：信裡的句子有句號，貼文拿掉
function threadsPost(issue, src) {
  const d = issue.date, link = SITE + '/issues/' + d + '/?src=' + (src || 'threads');
  const title = String(issue.subject || '').replace(/^📬\s*/, '').replace(/^(本週精選\s*)?\d{1,2}\/\d{1,2}\s*[｜|]\s*/, '');
  let items = (issue.takeaways || []).map(t => String(t).replace(/\s*https?:\/\/\S+/g, '').replace(/^\d+\.\s*/, '').trim().replace(/[。．]+$/, '')).filter(Boolean).slice(0, 3);
  const build = list => headOf(d) + '\n' + (title ? title + '\n' : '') + '\n' + (/本週精選/.test(String(issue.subject || '')) ? '本週重點' : '今日重點') + '\n'
    + list.map((t, i) => (i + 1) + '. ' + t).join('\n') + '\n\n閱讀全文：' + link;
  if (len(build(items)) > LIMIT) items = items.map(t => t.split('；')[0].replace(/[。，]$/, ''));
  while (items.length > 1 && len(build(items)) > LIMIT) items.pop();
  let text = build(items);
  if (len(text) > LIMIT) text = headOf(d) + '\n' + title + '\n\n閱讀全文：' + link;
  return { text, link };
}

// ---------- 權杖 ----------
const keyOf = k => crypto.createHash('sha256').update(String(k)).digest();
function encrypt(token, key) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(key), iv);
  const data = Buffer.concat([c.update(token, 'utf8'), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function decrypt(box, key) {
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(key), Buffer.from(box.iv, 'base64'));
  d.setAuthTag(Buffer.from(box.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8');
}
// 目前可用的權杖：state/threads_token.enc（每週更新的）優先；解不開或沒有就用 secret THREADS_TOKEN
function loadToken(env, file) {
  file = file || STORE;
  if (env.THREADS_KEY && fs.existsSync(file)) {
    try { return decrypt(JSON.parse(fs.readFileSync(file, 'utf8')), env.THREADS_KEY); }
    catch (e) { console.warn('Threads：state/threads_token.enc 解不開（THREADS_KEY 換過？），改用 THREADS_TOKEN'); }
  }
  return env.THREADS_TOKEN || '';
}

async function call(method, url, params) {
  const body = new URLSearchParams(params);
  const res = method === 'GET' ? await fetch(url + '?' + body) : await fetch(url, { method: 'POST', body });
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!res.ok || !j || j.error) throw new Error('Threads ' + new URL(url).pathname + ' ' + res.status + ' ' + ((j && j.error && j.error.message) || ''));
  return j;
}

// 更新長期權杖（要已存在 24 小時以上、還沒過期）。回傳 { token, days }；有 THREADS_KEY 就寫回 state/threads_token.enc
async function refresh(env, file) {
  file = file || STORE;
  const token = loadToken(env, file);
  if (!token) throw new Error('沒有 THREADS_TOKEN');
  if (!env.THREADS_KEY) throw new Error('沒有 THREADS_KEY，更新後的權杖沒地方存');
  const r = await call('GET', API + '/refresh_access_token', { grant_type: 'th_refresh_token', access_token: token });
  const box = encrypt(r.access_token, env.THREADS_KEY);
  box.updated = new Date().toISOString();
  box.expires = new Date(Date.now() + Number(r.expires_in || 0) * 1000).toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(box, null, 2) + '\n');
  return { token: r.access_token, days: Math.round(Number(r.expires_in || 0) / 86400) };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 這一期的社群圖卡網址；網站還沒部署好就等一下（每 gap 毫秒看一次，最多 tries 次）。等不到回傳空字串，改發純文字
// name：預設 social.png；Instagram 只收 JPEG，用 social.jpg
async function socialImage(date, tries, gap, name) {
  const url = SITE + '/issues/' + date + '/' + (name || 'social.png');
  for (let i = 0; i < (tries || 1); i++) {
    try {
      const r = await fetch(url, { method: 'HEAD' });
      if (r.ok && /image\/(png|jpeg)/.test(r.headers.get('content-type') || '')) return url;
    } catch (e) { /* 再試 */ }
    if (i < (tries || 1) - 1) await sleep(gap || 15000);
  }
  return '';
}
// 回傳 'posted' | 'skipped'（今天這期已貼過）
async function postIssue(issue, opts) {
  const token = opts.token, V = API + '/v1.0';
  const me = await call('GET', V + '/me', { fields: 'id,username', access_token: token });
  const recent = await call('GET', V + '/' + me.id + '/threads', { fields: 'id,text,timestamp', limit: '10', access_token: token });
  const head = headOf(issue.date);
  if ((recent.data || []).some(p => String(p.text || '').indexOf(head) === 0)) return 'skipped';
  const p = threadsPost(issue);
  // 有圖卡：圖片貼文（文字裡的網址照樣可以點）；沒有：純文字貼文，連結做成預覽圖卡
  const publish = async image => {
    const box = await call('POST', V + '/' + me.id + '/threads', image
      ? { media_type: 'IMAGE', image_url: image, text: p.text, is_made_with_ai: 'true', access_token: token }
      : { media_type: 'TEXT', text: p.text, link_attachment: p.link, is_made_with_ai: 'true', access_token: token });
    // 官方建議建立後等一下再發佈；還沒處理好就再等
    let last = null;
    for (let i = 0; i < 4; i++) {
      await sleep(opts.wait == null ? (image ? 20000 : 5000) : opts.wait); // 圖片要等 Threads 抓完
      try { await call('POST', V + '/' + me.id + '/threads_publish', { creation_id: box.id, access_token: token }); return; }
      catch (e) { last = e; }
    }
    throw last;
  };
  if (opts.image) {
    try { await publish(opts.image); return 'posted'; }
    catch (e) { console.warn('Threads 圖片貼文發不出去，改發純文字：' + e.message); }
  }
  await publish('');
  return opts.image ? 'posted-text' : 'posted';
}

// sections.json → issue
function issueOf(j) {
  return { date: j.date, subject: j.subject, takeaways: require('./takeaways').takeawaysOf(j) };
}

module.exports = { API, call, threadsPost, postIssue, refresh, loadToken, issueOf, headOf, encrypt, decrypt, socialImage };

if (require.main === module) {
  (async () => {
    const [cmd, dirArg] = process.argv.slice(2);
    const root = path.join(__dirname, '..');
    const { logSocial, taipeiToday } = require('./social_log');
    if (cmd === 'refresh') {
      let r;
      try { r = await refresh(process.env); }
      catch (e) { await logSocial(taipeiToday(), 'threads-token', 'failed', e.message, 'threads'); throw e; }
      console.log('Threads 權杖已更新，' + r.days + ' 天後到期');
      await logSocial(taipeiToday(), 'threads-token', 'posted', r.days + ' 天後到期', 'threads');
      return;
    }
    const all = fs.readdirSync(path.join(root, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(root, 'issues', d, 'sections.json'))).sort();
    const dir = dirArg || 'issues/' + all[all.length - 1];
    const issue = issueOf(require('./takeaways').withSummary(JSON.parse(fs.readFileSync(path.join(root, dir, 'sections.json'), 'utf8')), path.join(root, dir)));
    if (cmd === 'preview') { const p = threadsPost(issue); console.log(p.text + '\n\n（' + len(p.text) + ' 字，連結預覽：' + p.link + '）'); return; }
    if (cmd === 'post') {
      const token = loadToken(process.env);
      if (!token) throw new Error('沒有 THREADS_TOKEN');
      const image = await socialImage(issue.date);
      let r;
      try { r = await postIssue(issue, { token, image }); }
      catch (e) { await logSocial(issue.date, 'threads', 'failed', e.message, 'threads'); throw e; }
      console.log(r === 'skipped' ? 'Threads 這一期已貼過，跳過' : 'Threads 已貼出 ' + issue.date + (image ? '（圖片）' : '（純文字，沒有圖卡）'));
      await logSocial(issue.date, 'threads', r === 'posted-text' ? 'text' : r, '手動補貼', 'threads');
      return;
    }
    console.error('用法：node tool/threads.js preview|post [issues/日期] ｜ refresh'); process.exit(2);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
