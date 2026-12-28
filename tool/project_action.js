#!/usr/bin/env node
// 日曆專案：按鈕按了改什麼、日期到了輪到誰（.github/workflows/project.yml 經 tool/project_run.js 呼叫）。純計算和改檔案，不連網路
//   act()：ok＝可以做、no＝不做、cancel＝取消祝福、resume＝恢復、pick＝選第 n 張、redo＝重找、go＝可以送、edit＝要改（note）、did＝做好了
//   advance()：每天看一次、按完按鈕、有人推了 projects.json 都會跑，回傳要做的事（傳卡片、叫醒 Claude、報結果），做過的記在步驟上，不會重複
// 步驟（research/projects.json 的 steps）：run＝claude（雲端 Claude 做，routine/project-prompt.txt）或 result（程式報結果）；you＝他做，ask 填好就傳卡片；
//   after＝等那個專案有結果；都沒有＝時間到自己會發生（例如送出）。asked、woke 這些日期是程式記的，不用手寫
// 祝福要不要送只看 content/greetings.json 的 live，只換那一個字，不重排整個檔案
'use strict';
const fs = require('fs'), path = require('path');
const ACTIONS = ['ok', 'no', 'cancel', 'resume', 'pick', 'redo', 'go', 'edit', 'did'];
const ANSWER = ['pick', 'redo', 'edit', 'did'];  // 回答了步驟：下一步馬上做，不等日期（按可以做還是照日期）
const mel = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10));
const files = root => ({ pf: path.join(root || path.join(__dirname, '..'), 'research', 'projects.json'), gf: path.join(root || path.join(__dirname, '..'), 'content', 'greetings.json') });
const load = f => JSON.parse(fs.readFileSync(f, 'utf8')), save = (f, j) => fs.writeFileSync(f, JSON.stringify(j, null, 1) + '\n');
// 現在輪到哪一步：「不做也沒關係」的過了就跳過
const now_ = (p, today) => p.steps.findIndex(s => !s.done && !(s.opt && s.date < today));

// 在 key 後面第一個 from 換成 to
function swap(text, key, from, to) {
  const i = text.indexOf(key), j = i < 0 ? -1 : text.indexOf(from, i);
  if (j < 0) throw new Error('找不到 ' + key + ' 的 ' + from);
  return text.slice(0, j) + to + text.slice(j + from.length);
}
const setLive = (gf, k, on) => fs.writeFileSync(gf, swap(fs.readFileSync(gf, 'utf8'), '"' + k + '"', '"live": ' + !on, '"live": ' + on));
// 前一個 Claude 步驟重做：他要重找、要改
function reopen(p, i, extra) {
  let k = i - 1; while (k >= 0 && p.steps[k].run !== 'claude') k--;
  if (k < 0) return false;
  const s = p.steps[k];
  ['done', 'woke', 'again', 'stuck'].forEach(x => delete s[x]);
  Object.assign(s, { redo: (s.redo || 0) + 1 }, extra(s));
  for (let j = k + 1; j <= i; j++) ['done', 'ask', 'asked', 'reminded', 'last'].forEach(x => delete p.steps[j][x]);
  return true;
}
function act(id, action, now, root, opt) {
  opt = opt || {}; now = now || Date.now();
  const { pf, gf } = files(root), J = load(pf), p = J.projects.find(x => x.id === id), today = mel(now), no = msg => ({ changed: false, msg }), yes = msg => { save(pf, J); return { changed: true, msg }; };
  if (!ACTIONS.includes(action)) return no('格式不對');
  if (!p) return no('找不到這個專案（' + id + '）');
  const n = '「' + p.name + '」', G = load(gf), g = p.greeting && G[p.greeting];
  if (action === 'ok') {
    if (p.status !== 'idea') return no(n + '已經決定過了');
    p.status = 'on';
    const s = p.steps[now_(p, today)], c = p.steps.find(x => x.run === 'claude' && !x.done);
    return yes(n + '排進日曆了' + (c ? '，' + (c.date <= today && c === s ? '現在就開始' : md(c.date) + ' 開始') + '：' + c.t : '') + '，輪到你的時候會傳給你');
  }
  if (action === 'no') {
    if (p.status === 'dropped') return no(n + '已經決定過了');
    if (p.status === 'on' && p.greeting) return no(n + '已經排好要送了，到日曆按取消');
    p.status = 'dropped';
    return yes(n + '不做了，從日曆拿掉');
  }
  if (action === 'cancel' || action === 'resume') {
    if (!g) return no(n + '沒有要送的東西');
    if (now >= Date.parse(p.end)) return no(n + '已經全部送完，改不了了');
    const on = action === 'resume';
    if (!!g.live === on) return no(n + (on ? '本來就會照時間送出' : '本來就沒有要送'));
    setLive(gf, p.greeting, on);
    return { changed: true, msg: on ? n + '恢復了，照時間送出' : n + (now < Date.parse(p.until) ? '取消了，不會送出' : '停了，已經在等 0 點的那一批還是會送出，之後的都不送') };
  }
  // 下面都是回答輪到他的那一步
  const i = now_(p, today), s = p.steps[i], a = s && s.ask;
  if (p.status !== 'on' || !s || !s.you) return no(n + '這一步已經處理過了');
  if (action === 'did') { if (a) return no(n + '這一步要用卡片上的按鈕回答'); s.done = today; return yes(n + '「' + s.t + '」記下來了'); }
  if (action === 'pick') {
    if (!a || a.kind !== 'pick' || !(opt.n >= 1 && opt.n <= a.imgs.length)) return no(n + '現在沒有照片要選');
    s.picked = opt.n; s.done = today;
    return yes(n + '用第 ' + opt.n + ' 張，現在開始做，好了會傳給你看');
  }
  if (action === 'redo') {
    if (!a || a.kind !== 'pick') return no(n + '現在沒有照片要選');
    return reopen(p, i, x => ({ rejected: (x.rejected || []).concat(a.imgs.map(y => y.url)) })) ? yes(n + '重找照片，找到再傳給你') : no(n + '沒有可以重做的步驟');
  }
  if (!a || a.kind !== 'send') return no(n + '現在沒有要送的東西');
  if (action === 'edit') {
    const note = String(opt.note || '').trim().slice(0, 500);
    if (!note) return no('沒有收到要改什麼，直接回覆那張卡片就好');
    return reopen(p, i, () => ({ note })) ? yes(n + '收到，現在改：' + note) : no(n + '沒有可以重做的步驟');
  }
  if (now >= Date.parse(a.until)) return no(n + '已經過了可以送的時間（' + md(mel(Date.parse(a.until))) + '），這次不送');
  if (!G[a.greeting]) return no(n + '的內容還沒寫好，沒有排進去');
  Object.assign(p, { greeting: a.greeting, until: a.until, end: a.end, events: a.events || [] }); s.done = today;
  if (!G[a.greeting].live) setLive(gf, a.greeting, true);
  return yes(n + '排好了，每個人當地 0 點自動送出，在那之前都能到日曆取消');
}

// 看每個專案輪到誰。early＝剛按完按鈕的專案，下一步是 Claude 就不等日期。回傳 { changed, todo }
function advance(now, root, early) {
  now = now || Date.now();
  const { pf, gf } = files(root), J = load(pf), before = JSON.stringify(J), G = load(gf), today = mel(now), todo = [], tasks = [], P = J.projects;
  const off = p => p.greeting && !(G[p.greeting] && G[p.greeting].live);
  // 先報結果，後面等這個結果的專案才接得上
  for (const p of P) {
    if (p.status !== 'on' || off(p)) continue;
    for (let i; (i = now_(p, today)) >= 0;) {
      const s = p.steps[i];
      if (s.run === 'result' && s.date <= today && now >= Date.parse(p.end)) {
        s.done = today;
        todo.push({ do: 'result', id: p.id, next: (P.find(x => ['on', 'idea'].includes(x.status) && x.steps.some(y => y.after === p.id && !y.done)) || {}).id || '' });
      } else if (!s.run && !s.you && !s.after && s.date < today) s.done = today;  // 時間到自己會發生的
      else break;
    }
  }
  for (const p of P) {
    if (p.status === 'idea') {
      if (p.to < today) continue;
      if (!p.asked) { p.asked = today; todo.push({ do: 'idea', id: p.id }); }
      else if (!p.reminded && today >= add(p.asked, 3)) { p.reminded = today; todo.push({ do: 'idea', id: p.id, again: true }); }
      continue;
    }
    if (p.status !== 'on' || off(p)) continue;
    let i = now_(p, today), s = p.steps[i];
    if (s && s.after) { const q = P.find(x => x.id === s.after); if (!q || q.status === 'dropped' || off(q) || !q.steps.some(x => x.run === 'result' && !x.done)) { s.done = today; s = p.steps[++i]; } }
    if (!s) continue;
    if (s.run === 'claude') {
      const wake = () => tasks.push({ id: p.id, step: i });
      if (!s.woke) { if (s.date <= today || early === p.id) { s.woke = today; wake(); } }
      else if (!s.again && today > s.woke) { s.again = today; wake(); }  // 隔天還沒做完：再叫一次
      else if (s.again && !s.stuck && today > s.again) { s.stuck = today; todo.push({ do: 'stuck', id: p.id, step: i }); }
    } else if (s.you) {
      const last = s.ask && s.ask.kind === 'send' ? add(mel(Date.parse(s.ask.until)), -1) : '';
      if (!s.asked) { if (s.ask || s.date <= today) { s.asked = today; todo.push({ do: 'ask', id: p.id, step: i }); } }
      else if (last && !s.last && today >= last && s.asked < last) { s.last = today; todo.push({ do: 'ask', id: p.id, step: i, again: true }); }
      else if (!s.reminded && today >= add(s.asked, 2)) { s.reminded = today; todo.push({ do: 'ask', id: p.id, step: i, again: true }); }
    }
  }
  if (tasks.length) todo.push({ do: 'wake', tasks });  // 一次叫一個，全部一起給，省 Claude 用量
  const changed = JSON.stringify(J) !== before;
  if (changed) save(pf, J);
  return { changed, todo };
}
module.exports = { act, advance, ACTIONS, ANSWER, mel };
