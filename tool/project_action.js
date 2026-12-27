#!/usr/bin/env node
// 後台〈日曆〉專案的按鈕（使用者 2026-12-27）：node tool/project_action.js <專案 id> <ok|no|cancel|resume>（.github/workflows/project.yml）
//   ok＝可以做（idea → on）、no＝不做（idea → dropped）：改 research/projects.json
//   cancel＝取消祝福、resume＝恢復：改 content/greetings.json 的 live。greeting.yml 每次都讀 main 上的這份，所以推上去就生效
// 只換那一個字，不重排整個檔案。印出一行結果；GITHUB_OUTPUT 寫 msg、changed
'use strict';
const fs = require('fs'), path = require('path');
const ACTIONS = ['ok', 'no', 'cancel', 'resume'];

// 在 key 後面第一個 from 換成 to
function swap(text, key, from, to) {
  const i = text.indexOf(key), j = i < 0 ? -1 : text.indexOf(from, i);
  if (j < 0) throw new Error('找不到 ' + key + ' 的 ' + from);
  return text.slice(0, j) + to + text.slice(j + from.length);
}
function act(id, action, now, root) {
  root = root || path.join(__dirname, '..'); now = now || Date.now();
  const pf = path.join(root, 'research', 'projects.json'), gf = path.join(root, 'content', 'greetings.json');
  const pt = fs.readFileSync(pf, 'utf8'), p = JSON.parse(pt).projects.find(x => x.id === id);
  if (!ACTIONS.includes(action)) return { changed: false, msg: '格式不對' };
  if (!p) return { changed: false, msg: '找不到這個專案（' + id + '）' };
  const n = '「' + p.name + '」';
  if (action === 'ok' || action === 'no') {
    if (p.status !== 'idea') return { changed: false, msg: n + '已經決定過了' };
    fs.writeFileSync(pf, swap(pt, '"id": "' + id + '"', '"status": "idea"', '"status": "' + (action === 'ok' ? 'on' : 'dropped') + '"'));
    return { changed: true, msg: action === 'ok' ? n + '排進日曆了' + (p.next ? '，' + p.next : '') : n + '不做了，從日曆拿掉' };
  }
  const gt = fs.readFileSync(gf, 'utf8'), g = p.greeting && JSON.parse(gt)[p.greeting];
  if (!g) return { changed: false, msg: n + '沒有要送的東西' };
  if (now >= Date.parse(p.end)) return { changed: false, msg: n + '已經全部送完，改不了了' };
  const on = action === 'resume';
  if (!!g.live === on) return { changed: false, msg: n + (on ? '本來就會照時間送出' : '本來就沒有要送') };
  fs.writeFileSync(gf, swap(gt, '"' + p.greeting + '"', '"live": ' + !on, '"live": ' + on));
  return { changed: true, msg: on ? n + '恢復了，照時間送出' : n + (now < Date.parse(p.until) ? '取消了，不會送出' : '停了，已經在等 0 點的那一批還是會送出，之後的都不送') };
}

if (require.main === module) {
  try {
    const r = act(process.argv[2], process.argv[3]);
    console.log(r.msg);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'msg=' + r.msg + '\nchanged=' + (r.changed ? 'yes' : 'no') + '\n');
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { act, ACTIONS };
