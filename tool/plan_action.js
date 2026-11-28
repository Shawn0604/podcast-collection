#!/usr/bin/env node
// 成長計畫的「開始執行」（使用者 2026-11-28：研究分頁要有改善計畫和開始執行的按鈕）。見 docs/growth-system.md。
// 計畫在 research/growth-plan.json（週一週報的成長研究提出，routine/growth-prompt.txt）。每一項依「誰來做」分三種，開始執行時：
//   content（寫稿規則）：寫進 routine/playbook-shorts.md 變成「測試中」的實驗（已有的規則改狀態；新的加一列），隔天寫稿就照做
//   build（網站或程式）：交給雲端的 Claude（值班助理 routine，payload mode＝growth-task）在分支做好，使用者說「合併」才上線
//   manual（使用者要做的）：變成待辦清單，私訊步驟；做完按「我做完了」
// 每一項開始後 14 天（〈調整週期〉）檢查效果；週一週報回報。
//   node tool/plan_action.js <計畫編號> start|drop|done
// 印出一行給使用者看的結果；GITHUB_OUTPUT 另外寫 msg、changed、fire（build 要叫 Claude）、steps（manual 的步驟）
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const PLAN = process.env.GROWTH_PLAN || path.join(root, 'research', 'growth-plan.json');
const PLAYBOOK = process.env.PLAYBOOK || path.join(root, 'routine', 'playbook-shorts.md');
const ID_RE = /^G-\d{4}-\d{2}-\d{2}-\d{1,2}$/;
const STATUSES = ['採用', '測試中', '觀察中', '不採用'];
const day = n => new Date((n || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const cell = s => String(s || '').replace(/[|\r\n]/g, ' ').trim();

// playbook：把某一條規則改成測試中並寫上實驗（rule＝R2）；或加一條新規則（ruleText）。改動紀錄記一行
function playbookTest(item, d) {
  const nl = fs.readFileSync(PLAYBOOK, 'utf8').includes('\r\n') ? '\r\n' : '\n';
  let md = fs.readFileSync(PLAYBOOK, 'utf8').replace(/\r\n/g, '\n');
  let rule = item.rule;
  if (rule) {
    const row = new RegExp('^\\|\\s*' + rule + '\\s*\\|([^|]*)\\|\\s*(' + STATUSES.join('|') + ')\\s*\\|', 'm');
    const m = md.match(row);
    if (!/^R\d+$/.test(rule) || !m) throw new Error('規則 ' + rule + ' 不在 playbook 裡');
    if (m[2] === '不採用') throw new Error(rule + ' 已經是「不採用」，不能再拿來試');
    md = md.replace(row, (all, r) => '| ' + rule + ' |' + r + '| 測試中 |');
  } else {
    if (!item.rule_text) throw new Error('這一項沒有寫要試的規則（rule 或 rule_text）');
    const ids = [...md.matchAll(/^\|\s*R(\d+)\s*\|/gm)].map(x => +x[1]);
    rule = 'R' + ((ids.length ? Math.max(...ids) : 0) + 1);
    const last = [...md.matchAll(/^\|\s*R\d+\s*\|.*\|\s*$/gm)].pop();
    if (!last) throw new Error('playbook 沒有規則表');
    const at = last.index + last[0].length;
    md = md.slice(0, at) + '\n| ' + rule + ' | ' + cell(item.rule_text) + ' | 測試中 | ' + d + ' 成長計畫 ' + item.id + '：' + cell(item.why) + ' |' + md.slice(at);
  }
  const sec = '## 進行中的實驗', i = md.indexOf(sec);
  if (i < 0) throw new Error('playbook 沒有〈進行中的實驗〉');
  const j = md.indexOf('\n## ', i + sec.length);
  const lines = md.slice(i + sec.length, j < 0 ? md.length : j).split('\n').filter(l => /^- R\d+：/.test(l) && !l.startsWith('- ' + rule + '：'));
  lines.push('- ' + rule + '：' + cell(item.experiment || item.action) + '（' + d + ' 開始，照〈調整週期〉跑 14 天；成長計畫 ' + item.id + '）');
  md = md.slice(0, i) + sec + '\n\n' + lines.join('\n') + '\n' + (j < 0 ? '' : md.slice(j));
  const head = '| 日期 | 改了什麼 | 誰同意 |\n|---|---|---|\n', at = md.indexOf(head, md.indexOf('## 改動紀錄'));
  if (at < 0) throw new Error('playbook 沒有〈改動紀錄〉表');
  const end = md.indexOf('\n\n', at + head.length), pos = end < 0 ? md.length : end;
  md = md.slice(0, pos).replace(/\n*$/, '\n') + '| ' + d + ' | ' + rule + '：改成測試中（成長計畫 ' + item.id + '「' + cell(item.title) + '」） | 使用者按「開始執行」 |' + md.slice(pos).replace(/^\n?/, '\n');
  fs.writeFileSync(PLAYBOOK, md.replace(/\n/g, nl));
  return rule;
}

function act(id, action, now) {
  if (!ID_RE.test(String(id)) || !['start', 'drop', 'done'].includes(action)) return { ok: false, msg: '格式不對' };
  const db = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
  const it = (db.items || []).find(x => x.id === id);
  if (!it) return { ok: false, msg: '找不到這一項計畫（' + id + '）' };
  const d = day(now);
  const out = { ok: true, changed: true };
  if (action === 'start') {
    if (it.status !== 'proposed') return { ok: false, msg: '這一項已經' + ({ running: '在執行了', measuring: '做完、在看效果了', done: '結束了', dropped: '不做了' }[it.status] || '處理過了') };
    if (!['content', 'build', 'manual'].includes(it.type)) return { ok: false, msg: '這一項的類型不對（' + it.type + '）' };
    if (it.type === 'content') { it.rule = playbookTest(it, d); it.status = 'measuring'; }  // 寫稿規則：寫進 playbook 就開始量
    else it.status = 'running';                                                            // 程式、你要做的：做完才開始量
    it.started = d;
    it.check_on = addDays(d, 14);
    if (it.type === 'build') out.fire = true;
    if (it.type === 'manual') out.steps = (it.steps || []).map((s, k) => (k + 1) + '. ' + s).join('\n');
    out.msg = it.type === 'content' ? '✅ 開始執行「' + it.title + '」：' + it.rule + ' 改成測試中，明天寫稿就照做，' + it.check_on.slice(5).replace('-', '/') + ' 看效果'
      : it.type === 'build' ? '🛠 開始執行「' + it.title + '」：雲端的 Claude 接手做，做好會在 Telegram 通知你，說「合併」才上線'
      : '📝 開始執行「' + it.title + '」：步驟在下面，做完到後台〈研究〉按「我做完了」';
  } else if (action === 'drop') {
    if (!['proposed', 'running'].includes(it.status)) return { ok: false, msg: '這一項已經不能取消了' };
    it.status = 'dropped'; it.dropped = d;
    out.msg = '❌ 記下了：「' + it.title + '」不做，之後不會再提同一個';
  } else {
    if (it.status !== 'running') return { ok: false, msg: '這一項不是執行中' };
    it.status = 'measuring'; it.done = d; it.check_on = addDays(d, 14);
    out.msg = '👍 「' + it.title + '」做完了，' + it.check_on.slice(5).replace('-', '/') + ' 看效果（週一週報會回報）';
  }
  it.updated = new Date(now || Date.now()).toISOString();
  fs.writeFileSync(PLAN, JSON.stringify(db, null, 1) + '\n');
  out.item = it;
  return out;
}

if (require.main === module) {
  const [id, action] = process.argv.slice(2);
  try {
    const r = act(id, action);
    console.log(r.msg);
    if (process.env.GITHUB_OUTPUT) {
      const eof = 'EOF_' + Date.now();
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'msg=' + r.msg + '\nchanged=' + (r.changed ? 'yes' : 'no') + '\nfire=' + (r.fire ? 'yes' : 'no') + '\n'
        + 'steps<<' + eof + '\n' + (r.steps || '') + '\n' + eof + '\n' + 'item<<' + eof + '\n' + JSON.stringify(r.item || {}) + '\n' + eof + '\n');
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { act, playbookTest };
