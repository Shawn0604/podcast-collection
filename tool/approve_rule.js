#!/usr/bin/env node
// 一鍵同意／不同意週報的建議（使用者 2026-11-28：手機上要能直接點頭，自動變好的循環才不會卡住）。
// 週一週報（routine/learning-prompt.txt）把建議寫進 data/learning/proposals.json；health.yml 私訊週報時每一條附「✅ 同意」「❌ 不要」；
// 使用者按了 → functions/telegram/webhook.js 觸發 .github/workflows/approve.yml → 這支程式改 routine/playbook-shorts.md、推上 main。
// 只做建議裡寫好的那一件事：把某一條規則的狀態從 from 改成 to（from 要和現在一樣），測試中的附上實驗指示；不改別的。
//   node tool/approve_rule.js <建議編號> approve|reject
// 印出一行給使用者看的結果（approve.yml 私訊回去）；已經處理過、找不到、狀態對不上都只說明，不改檔案。
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const PLAYBOOK = process.env.PLAYBOOK || path.join(root, 'routine', 'playbook-shorts.md');
const PROPOSALS = process.env.PROPOSALS || path.join(root, 'data', 'learning', 'proposals.json');
const STATUSES = ['採用', '測試中', '觀察中', '不採用'];
const ID_RE = /^\d{4}-\d{2}-\d{2}-\d{1,2}$/;
const today = n => new Date((n || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);
const cell = s => String(s || '').replace(/[|\r\n]/g, ' ').trim();

function apply(id, decision, now) {
  if (!ID_RE.test(String(id)) || !['approve', 'reject'].includes(decision)) return { ok: false, msg: '格式不對' };
  const db = JSON.parse(fs.readFileSync(PROPOSALS, 'utf8'));
  const p = (db.proposals || []).find(x => x.id === id);
  if (!p) return { ok: false, msg: '找不到這一條建議（' + id + '）' };
  if (p.status !== 'pending') return { ok: false, msg: '這一條已經處理過了（' + (p.status === 'approved' ? '同意' : '不要') + '）' };
  const nl = fs.readFileSync(PLAYBOOK, 'utf8').includes('\r\n') ? '\r\n' : '\n';
  let md = fs.readFileSync(PLAYBOOK, 'utf8').replace(/\r\n/g, '\n');
  const row = new RegExp('^\\|\\s*' + p.rule + '\\s*\\|([^|]*)\\|\\s*(' + STATUSES.join('|') + ')\\s*\\|', 'm');
  const m = md.match(row);
  if (!/^R\d+$/.test(p.rule || '') || !m) return { ok: false, msg: '規則 ' + p.rule + ' 不在 playbook 裡' };
  if (m[2] !== p.from) return { ok: false, msg: p.rule + ' 現在是「' + m[2] + '」，不是建議裡的「' + p.from + '」，沒有改（可能已經有人改過）' };
  if (!STATUSES.includes(p.to) || p.to === p.from) return { ok: false, msg: '建議的狀態不對' };
  const d = today(now);
  const log = (what, who) => {
    const head = '| 日期 | 改了什麼 | 誰同意 |\n|---|---|---|\n';
    const at = md.indexOf(head, md.indexOf('## 改動紀錄'));
    if (at < 0) throw new Error('playbook 沒有〈改動紀錄〉表');
    const end = md.indexOf('\n\n', at + head.length);
    const pos = end < 0 ? md.length : end;
    md = md.slice(0, pos).replace(/\n*$/, '\n') + '| ' + d + ' | ' + what + ' | ' + who + ' |' + md.slice(pos).replace(/^\n?/, '\n');
  };
  if (decision === 'approve') {
    md = md.replace(row, (all, rule) => '| ' + p.rule + ' |' + rule + '| ' + p.to + ' |');
    // 〈進行中的實驗〉整段重寫：留下其他規則的實驗，這一條改成測試中就加上、從測試中改走就拿掉；空的寫「（目前沒有）」
    const sec = '## 進行中的實驗';
    const i = md.indexOf(sec);
    if (i < 0) throw new Error('playbook 沒有〈進行中的實驗〉');
    const j = md.indexOf('\n## ', i + sec.length);
    const lines = md.slice(i + sec.length, j < 0 ? md.length : j).split('\n').filter(l => /^- R\d+：/.test(l) && !l.startsWith('- ' + p.rule + '：'));
    if (p.to === '測試中' && p.experiment) lines.push('- ' + p.rule + '：' + cell(p.experiment) + '（' + d + ' 開始，照〈調整週期〉跑 14 天）');
    md = md.slice(0, i) + sec + '\n\n' + (lines.length ? lines.join('\n') : '（目前沒有）') + '\n' + (j < 0 ? '' : md.slice(j));
    log(p.rule + '：' + p.from + ' → ' + p.to + (p.reason ? '（' + cell(p.reason) + '）' : ''), '使用者在 Telegram 同意');
  } else {
    log(p.rule + '：建議 ' + p.from + ' → ' + p.to + '，使用者不要' + (p.reason ? '（建議理由：' + cell(p.reason) + '）' : ''), '使用者在 Telegram 不同意');
  }
  fs.writeFileSync(PLAYBOOK, md.replace(/\n/g, nl));
  p.status = decision === 'approve' ? 'approved' : 'rejected';
  p.decided_at = new Date(now || Date.now()).toISOString();
  fs.writeFileSync(PROPOSALS, JSON.stringify(db, null, 1));
  return { ok: true, changed: true, msg: decision === 'approve'
    ? '✅ 已改好：' + p.rule + ' 從「' + p.from + '」改成「' + p.to + '」' + (p.to === '測試中' ? '，明天寫稿開始照實驗做' : p.to === '採用' ? '，明天寫稿開始照做' : '')
    : '❌ 記下了：' + p.rule + ' 維持「' + p.from + '」，週報不會再提同一個建議' };
}

if (require.main === module) {
  const [id, decision] = process.argv.slice(2);
  try { const r = apply(id, decision); console.log(r.msg); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'msg=' + r.msg + '\nchanged=' + (r.changed ? 'yes' : 'no') + '\n'); }
  catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { apply };
