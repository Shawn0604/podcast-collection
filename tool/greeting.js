// 節日祝福（使用者 2026-12-27：「放在日報超級奇怪 你單獨寄」「時間一到就發 依照當地時間」）：單獨一封，只有一張賀圖和一句祝福。
// 內容在 content/greetings.json。每個人在自己當地那一天的 0 點收到（Email、LINE）；Facebook、Threads 在台北 0 點發。
// 怎麼準時：Apps Script 的 waveTick 每小時觸發一次 .github/workflows/greeting.yml，這裡找出接下來 80 分鐘內到 0 點的人，
//   等到 0 點整才送。GitHub 自己的排程常晚好幾小時，不能用。
// 怎麼不重複、不漏：送之前先在 Apps Script 登記（greetLog），登記過的不再送；送失敗就取消登記，下一個小時補（最晚補到 0 點後 3 小時）。
// 由 tool/send_mail.js 帶著寄信的函式呼叫（GREETING＝日期），MODE：test 只寄給 ADMIN、dry 只印出幾點有幾位、live 正式送。
'use strict';
const TPE = 'Asia/Taipei', SITE = 'https://fiveminute.today';
const WAVE_TZ = { asia: TPE, europe: 'Europe/London', americas: 'America/New_York' };
const LATE = 3 * 3600e3, AHEAD = 80 * 60e3, CLAIM = 60e3;

// 某個時區那一天 0 點是哪個時間點（毫秒）。時區認不得就丟錯
function midnight(date, tz) {
  const utc = Date.parse(date + 'T00:00:00Z');
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const off = t => { const p = {}; f.formatToParts(new Date(t)).forEach(x => p[x.type] = Number(x.value)); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
  return utc - off(utc - off(utc));
}
// 沒有時區或認不得：用他選的寄送時段（歐洲＝倫敦、美洲＝紐約、其他＝台北）
function midnightOf(date, r) {
  try { if (r.tz) return midnight(date, r.tz); } catch (e) { /* 用時段 */ }
  return midnight(date, WAVE_TZ[r.wave] || TPE);
}
// 全部要送的：{ id, at, kind, r }。有綁 LINE 的人 Email 和 LINE 各一份（和日報一樣），只用 LINE 訂閱的只有 LINE
function targets(date, g, subs, idOf) {
  const out = [];
  for (const r of subs) {
    if (!r.token || !g[r.lang === 'en' ? 'en' : 'zh']) continue;
    const at = midnightOf(date, r), id = idOf(r.token);
    if (String(r.email).indexOf('line:') !== 0) out.push({ id: id + '-m', at, kind: 'mail', r });
    if (r.line) out.push({ id: id + '-l', at, kind: 'line', r });
  }
  for (const s of g.social || []) out.push({ id: s, at: midnight(date, TPE), kind: s });
  return out;
}

// d：{ date, g, subs(), log(o), idOf, now(), sleep(ms), send: { mail(r), line(r), facebook(), threads() }, say(文字) }
// 回傳 { sent, errors }
async function run(d) {
  const due = async () => {
    const done = new Set((await d.log({})).ids), now = d.now();
    return targets(d.date, d.g, await d.subs(), d.idOf).filter(x => !done.has(x.id) && x.at > now - LATE && x.at <= now + AHEAD);
  };
  const until = async t => { const ms = t - d.now(); if (ms > 0) await d.sleep(ms); };
  const times = [...new Set((await due()).map(x => x.at))].sort((a, b) => a - b), errors = [];
  let sent = 0;
  if (!times.length) d.say('接下來 80 分鐘沒有人到 0 點');
  for (const at of times) {
    d.say('等到 ' + new Date(at).toISOString());
    await until(at - CLAIM);
    // 前一分鐘重新讀名單：等的時候退訂的人不寄。先登記再送，只送這次自己登記到的
    const batch = (await due()).filter(x => x.at <= at);
    if (!batch.length) continue;
    const mine = new Set((await d.log({ add: batch.map(x => x.id) })).added), failed = [];
    await until(at);
    for (const x of batch.filter(b => mine.has(b.id))) {
      try { await d.send[x.kind](x.r); sent++; }
      catch (e) { failed.push(x.id); errors.push(x.kind + (x.r ? ' ' + x.r.email : '') + '：' + e.message); }
    }
    if (failed.length) await d.log({ remove: failed });
  }
  return { sent, errors };
}

// ---------- LINE、Facebook、Threads ----------
const lineMessages = g => [{ type: 'image', originalContentUrl: SITE + g.img, previewImageUrl: SITE + g.img }, { type: 'text', text: g.text }];
const same = (list, key, text) => (list.data || []).some(p => String(p[key] || '').indexOf(text) === 0);
async function facebook(g, env) {
  const fb = require('./facebook'), page = fb.loadPage(env);
  if (!page) throw new Error('沒有粉專權杖');
  const recent = await fb.call('GET', fb.GRAPH + '/' + page.id + '/published_posts', { fields: 'message', limit: '10', access_token: page.token });
  if (same(recent, 'message', g.text)) return 'skipped';
  await fb.call('POST', fb.GRAPH + '/' + page.id + '/photos', { url: SITE + g.img, caption: g.text, access_token: page.token });
  return 'posted';
}
async function threads(g, env, wait) {
  const th = require('./threads'), token = th.loadToken(env), V = th.API + '/v1.0';
  if (!token) throw new Error('沒有 Threads 權杖');
  const me = await th.call('GET', V + '/me', { fields: 'id', access_token: token });
  const recent = await th.call('GET', V + '/' + me.id + '/threads', { fields: 'id,text', limit: '10', access_token: token });
  if (same(recent, 'text', g.text)) return 'skipped';
  const box = await th.call('POST', V + '/' + me.id + '/threads', { media_type: 'IMAGE', image_url: SITE + g.img, text: g.text, access_token: token });
  let last = null;
  for (let i = 0; i < 4; i++) {
    await new Promise(r => setTimeout(r, wait == null ? 20000 : wait));  // 圖片要等 Threads 抓完
    try { await th.call('POST', V + '/' + me.id + '/threads_publish', { creation_id: box.id, access_token: token }); return 'posted'; }
    catch (e) { last = e; }
  }
  throw last;
}

module.exports = { midnight, midnightOf, targets, run, lineMessages, facebook, threads, SITE };
