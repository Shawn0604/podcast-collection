#!/usr/bin/env node
// 日曆專案的執行（.github/workflows/project.yml）：先改檔案（node tool/project_run.js），推上 main 之後才傳卡片、叫醒 Claude（node tool/project_run.js send）
// 順序不能反：推不上去就不能傳，不然下次又傳一遍，或按了按鈕其實沒存進去
// 規則在 tool/project_action.js，卡片在 lib/project_cards.mjs。環境變數：ID、ACTION、N、NOTE（按鈕），OUT（兩步之間交接的檔案），send 還要 Telegram、Claude、Apps Script 的 secret
// 執行紀錄是公開的：不印人數、不印讀者
'use strict';
const fs = require('fs'), path = require('path'), env = process.env, ROOT = path.join(__dirname, '..');
const SITE = 'https://fiveminute.today', ROUTINE = 'trig_01GEgQ6qALM1MsurYRZZUJKs';  // Claude 的「值班助理」routine
const { act, advance, ANSWER } = require('./project_action'), OUT = env.OUT || path.join(require('os').tmpdir(), 'project-todo.json');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), wait = ms => new Promise(r => setTimeout(r, ms));

function plan() {
  const r = env.ACTION && env.ACTION !== 'tick' ? act(env.ID, env.ACTION, 0, null, { n: Number(env.N) || 0, note: env.NOTE }) : { changed: false, msg: '' };
  const next = advance(0, null, r.changed && ANSWER.includes(env.ACTION) ? env.ID : ''), changed = r.changed || next.changed;
  fs.writeFileSync(OUT, JSON.stringify({ msg: r.msg, todo: next.todo }));
  if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, 'changed=' + (changed ? 'yes' : 'no') + '\n');
  console.log((r.msg || '看過了') + '；要做：' + (next.todo.map(x => x.do + ' ' + (x.id || '')).join('、') || '沒有'));
}

// 墨爾本晚上 10 點到早上 8 點不響
const quiet = () => { const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hour: '2-digit', hourCycle: 'h23' }).format(new Date())); return h >= 22 || h < 8; };
async function tg(method, body, files) {
  let b, headers;
  if (files) { b = new FormData(); Object.entries(body).forEach(([k, v]) => b.append(k, String(v))); files.forEach(([k, f]) => b.append(k, new Blob([fs.readFileSync(f)], { type: 'image/jpeg' }), path.basename(f))); }
  else { b = JSON.stringify(body); headers = { 'Content-Type': 'application/json' }; }
  let last;
  for (let i = 0; i < 3; i++) {
    const j = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/' + method, { method: 'POST', headers, body: b }).then(r => r.json()).catch(e => ({ ok: false, description: e.message }));
    if (j.ok) return j; last = j.description; await wait(3000);
  }
  throw new Error('Telegram：' + last);
}
const say = (text, buttons) => tg('sendMessage', { chat_id: env.TELEGRAM_OWNER_CHAT, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: quiet(), ...(buttons ? { reply_markup: buttons } : {}) });
// 照片用檔案傳，不用等網站部署；一則訊息放不下相簿和按鈕，所以先傳照片，按鈕跟在下一則
async function card(c) {
  const files = (c.imgs || []).map((x, i) => ['f' + i, path.join(ROOT, 'site', x)]);
  if (files.length > 1) await tg('sendMediaGroup', { chat_id: env.TELEGRAM_OWNER_CHAT, disable_notification: true, media: JSON.stringify(files.map((f, i) => ({ type: 'photo', media: 'attach://' + f[0], caption: '第 ' + (i + 1) + ' 張' }))) }, files);
  else if (files.length) await tg('sendPhoto', { chat_id: env.TELEGRAM_OWNER_CHAT, disable_notification: true }, [['photo', files[0][1]]]);
  await say(c.text, c.buttons);
}
// 測試信：圖上線了才寄得出去（最多等 10 分鐘）
async function testMail(a) {
  for (let i = 0; i < 40; i++) { const r = await fetch(SITE + a.img + '?t=' + Date.now(), { method: 'HEAD' }).catch(() => null); if (r && r.ok && /image\/jpeg/.test(r.headers.get('content-type') || '')) break; if (i === 39) throw new Error('圖 10 分鐘還沒上線'); await wait(15000); }
  const r = await fetch('https://api.github.com/repos/' + env.GITHUB_REPOSITORY + '/actions/workflows/greeting.yml/dispatches', { method: 'POST', headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json' }, body: JSON.stringify({ ref: 'main', inputs: { date: a.greeting, mode: 'test' } }) });
  if (r.status !== 204) throw new Error('GitHub ' + r.status);
}
async function wake(tasks) {
  const P = read('research/projects.json').projects, payload = { mode: 'project', tasks: tasks.map(t => { const p = P.find(x => x.id === t.id); return { step: t.step, note: p.steps[t.step].note || '', project: p }; }) };
  const r = await fetch('https://api.anthropic.com/v1/claude_code/routines/' + ROUTINE + '/fire', { method: 'POST', headers: { Authorization: 'Bearer ' + env.CLAUDE_ASSISTANT_TOKEN, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'Content-Type': 'application/json' }, body: JSON.stringify({ text: JSON.stringify(payload, null, 1) }) });
  if (!r.ok) throw new Error('Claude ' + r.status);
}
const app = async o => { const r = await fetch((await import('../lib/admin_data.mjs')).APP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: env.SEND_API_KEY, ...o }) }), j = await r.json(); if (!j.ok) throw new Error('Apps Script：' + (j.error || r.status)); return j; };
async function facts(p) {
  const ids = (await app({ api: 'greetLog', date: p.greeting })).ids, g = read('content/greetings.json')[p.greeting], posts = (await app({ api: 'adminReach' })).posts;
  return { mail: ids.filter(x => /-m$/.test(x)).length, line: ids.filter(x => /-l$/.test(x)).length,
    posts: (g.social || []).map(platform => { const x = posts.find(y => y.platform === platform && y.date === p.greeting && String(y.title).startsWith(g.zh.text.slice(0, 8))); return { platform, views: x ? x.views : null }; }) };
}

async function send() {
  const { msg, todo } = JSON.parse(fs.readFileSync(OUT, 'utf8')), C = await import('../lib/project_cards.mjs'), P = read('research/projects.json').projects, bad = [];
  if (msg) await say('📅 ' + C.esc(msg));
  for (const x of todo) {
    const p = P.find(y => y.id === x.id), s = p && p.steps[x.step];
    try {
      if (x.do === 'idea') await card(C.idea(p, x.again));
      else if (x.do === 'ask') {
        let note = '';
        if (!x.again && s.ask && s.ask.kind === 'send') try { await testMail(s.ask); } catch (e) { note = '\n⚠️ 測試信沒寄出去（' + C.esc(e.message) + '），先看上面的圖'; }
        const c = C.ask(p, s, x.again); await card({ ...c, text: c.text + note });
      } else if (x.do === 'result') { const c = C.result(p, await facts(p), P.find(y => y.id === x.next)); await say(c.text, c.buttons); }
      else if (x.do === 'stuck') await say('⚠️ <b>' + C.esc(p.name) + '卡住了</b>\n「' + C.esc(s.t) + '」叫了 Claude 兩次都沒做完，在這裡打字問我「' + C.esc(p.name) + '怎麼了」就會去查');
      else if (x.do === 'wake') await wake(x.tasks);
    } catch (e) { bad.push(x.do + ' ' + (x.id || '') + '：' + e.message); }
  }
  if (bad.length) { console.error(bad.join('\n')); await say('⚠️ 日曆有事沒做成\n' + C.esc(bad.join('\n')) + (bad.some(b => /^wake/.test(b)) ? '\n叫醒 Claude 的明天會再試一次' : '')); process.exit(1); }
  console.log('做完 ' + todo.length + ' 件');
}
if (require.main === module) { if (process.argv[2] === 'send') send().catch(e => { console.error(e.message); process.exit(1); }); else plan(); }
module.exports = { facts };
