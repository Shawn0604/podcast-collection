#!/usr/bin/env node
// 成長計畫的「開始執行」「不做／停止」「我做完了」「結束」（使用者 2026-11-28）。見 docs/growth-system.md。
// 計畫在 research/growth-plan.json（週一週報的成長研究提出，routine/growth-prompt.txt）。每一項依「誰來做」分三種：
//   content（寫稿規則）：寫進 routine/playbook-shorts.md 變成「測試中」的實驗，隔天寫稿就照做。一次只試一個；
//                       上一個結束時 tool/auto_experiment.js 會自動開始下一個（使用者 2026-11-28 同意寫稿實驗自動跑）
//   build（網站或程式）：交給雲端的 Claude（值班助理 routine，payload mode＝growth-task）在分支做好，使用者說「合併」才上線
//   manual（使用者要做的）：私訊步驟；做完按「我做完了」
//   node tool/plan_action.js <編號> start|drop|done           後台按鈕（plan.yml）
//   node tool/plan_action.js <編號> close worked|no_effect|worse "<結果一句話>"   成長研究看完效果時用（寫稿類會一起改規則狀態）
// drop：還沒開始＝不做；執行中＝取消；寫稿實驗進行中＝停止，規則改回開始前的狀態
// 印出一行給使用者看的結果；GITHUB_OUTPUT 另外寫 msg、changed、fire（build 要叫 Claude）、steps（manual 的步驟）、item
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const PLAN = () => process.env.GROWTH_PLAN || path.join(root, 'research', 'growth-plan.json');
const PLAYBOOK = () => process.env.PLAYBOOK || path.join(root, 'routine', 'playbook-shorts.md');
const ID_RE = /^G-\d{4}-\d{2}-\d{2}-\d{1,2}$/;
const STATUSES = ['採用', '測試中', '觀察中', '不採用'];
const OUTCOMES = { worked: '有效', no_effect: '沒差', worse: '變差' };
const day = n => new Date((n || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const cell = s => String(s || '').replace(/[|\r\n]/g, ' ').trim();
const BY = { user: '使用者按「開始執行」', auto: '自動開始（使用者 2026-11-28 同意寫稿實驗自動跑）', stop: '使用者按「停止」', close: '成長研究看完效果（照〈調整週期〉）' };

const readPB = () => { const raw = fs.readFileSync(PLAYBOOK(), 'utf8'); return { nl: raw.includes('\r\n') ? '\r\n' : '\n', md: raw.replace(/\r\n/g, '\n') }; };
const rowRe = rule => new RegExp('^\\|\\s*' + rule + '\\s*\\|([^|]*)\\|\\s*(' + STATUSES.join('|') + ')\\s*\\|', 'm');
// 現在「測試中」的規則（一次只試一個）
function testing() { const { md } = readPB(); return [...md.matchAll(/^\|\s*(R\d+)\s*\|[^|]*\|\s*測試中\s*\|/gm)].map(m => m[1]); }

// 〈進行中的實驗〉：拿掉 rule 那一行，要的話換上新的一行
function setExperiment(md, rule, line) {
  const sec = '## 進行中的實驗', i = md.indexOf(sec);
  if (i < 0) throw new Error('playbook 沒有〈進行中的實驗〉');
  const j = md.indexOf('\n## ', i + sec.length);
  const lines = md.slice(i + sec.length, j < 0 ? md.length : j).split('\n').filter(l => /^- R\d+：/.test(l) && !l.startsWith('- ' + rule + '：'));
  if (line) lines.push(line);
  return md.slice(0, i) + sec + '\n\n' + (lines.length ? lines.join('\n') : '（目前沒有）') + '\n' + (j < 0 ? '' : md.slice(j));
}
function logChange(md, d, what, by) {
  const head = '| 日期 | 改了什麼 | 誰同意 |\n|---|---|---|\n', at = md.indexOf(head, md.indexOf('## 改動紀錄'));
  if (at < 0) throw new Error('playbook 沒有〈改動紀錄〉表');
  const end = md.indexOf('\n\n', at + head.length), pos = end < 0 ? md.length : end;
  return md.slice(0, pos).replace(/\n*$/, '\n') + '| ' + d + ' | ' + cell(what) + ' | ' + by + ' |' + md.slice(pos).replace(/^\n?/, '\n');
}

// 開始：某一條規則改成測試中（rule＝R2）或加一條新規則（rule_text）；記下開始前的狀態（停止時改回去）
function playbookTest(item, d, by) {
  let { md, nl } = readPB();
  let rule = item.rule, prev;
  if (rule) {
    const m = md.match(rowRe(rule));
    if (!/^R\d+$/.test(rule) || !m) throw new Error('規則 ' + rule + ' 不在 playbook 裡');
    if (m[2] === '不採用') throw new Error(rule + ' 已經是「不採用」，不能再拿來試');
    prev = m[2];
    md = md.replace(rowRe(rule), (all, r) => '| ' + rule + ' |' + r + '| 測試中 |');
  } else {
    if (!item.rule_text) throw new Error('這一項沒有寫要試的規則（rule 或 rule_text）');
    const ids = [...md.matchAll(/^\|\s*R(\d+)\s*\|/gm)].map(x => +x[1]);
    rule = 'R' + ((ids.length ? Math.max(...ids) : 0) + 1);
    prev = 'new';
    const last = [...md.matchAll(/^\|\s*R\d+\s*\|.*\|\s*$/gm)].pop();
    if (!last) throw new Error('playbook 沒有規則表');
    const at = last.index + last[0].length;
    md = md.slice(0, at) + '\n| ' + rule + ' | ' + cell(item.rule_text) + ' | 測試中 | ' + d + ' 成長計畫 ' + item.id + '：' + cell(item.why) + ' |' + md.slice(at);
  }
  md = setExperiment(md, rule, '- ' + rule + '：' + cell(item.experiment || item.action) + '（' + d + ' 開始，照〈調整週期〉跑 14 天；成長計畫 ' + item.id + '）');
  md = logChange(md, d, rule + '：改成測試中（成長計畫 ' + item.id + '「' + cell(item.title) + '」）', BY[by] || BY.user);
  fs.writeFileSync(PLAYBOOK(), md.replace(/\n/g, nl));
  return { rule, prev };
}
// 結束或停止：規則改成 to（同一條也從〈進行中的實驗〉拿掉）
function playbookSet(rule, to, d, what, by) {
  let { md, nl } = readPB();
  const m = md.match(rowRe(rule));
  if (!m) throw new Error('規則 ' + rule + ' 不在 playbook 裡');
  md = md.replace(rowRe(rule), (all, r) => '| ' + rule + ' |' + r + '| ' + to + ' |');
  md = setExperiment(md, rule, null);
  md = logChange(md, d, rule + '：' + m[2] + ' → ' + to + '（' + what + '）', by);
  fs.writeFileSync(PLAYBOOK(), md.replace(/\n/g, nl));
}

function act(id, action, now, opts) {
  opts = opts || {};
  if (!ID_RE.test(String(id)) || !['start', 'drop', 'done', 'close'].includes(action)) return { ok: false, msg: '格式不對' };
  const db = JSON.parse(fs.readFileSync(PLAN(), 'utf8'));
  const it = (db.items || []).find(x => x.id === id);
  if (!it) return { ok: false, msg: '找不到這一項計畫（' + id + '）' };
  const d = day(now);
  const out = { ok: true, changed: true };
  const mmdd = s => s.slice(5).replace('-', '/');
  if (action === 'start') {
    if (it.status !== 'proposed') return { ok: false, msg: '這一項已經' + ({ running: '在執行了', measuring: '做完、在看效果了', done: '結束了', dropped: '不做了' }[it.status] || '處理過了') };
    if (!['content', 'build', 'manual'].includes(it.type)) return { ok: false, msg: '這一項的類型不對（' + it.type + '）' };
    if (it.type === 'content') {
      const now2 = testing();
      if (now2.length) return { ok: false, msg: '已經有一個寫稿實驗在跑（' + now2.join('、') + '），一次只試一個才看得出效果；它結束後會自動開始這一項' };
      const r = playbookTest(it, d, opts.by); it.rule = r.rule; it.rule_prev = r.prev; it.status = 'measuring';  // 寫稿規則：寫進 playbook 就開始量
    } else it.status = 'running';                                                                                // 程式、你要做的：做完才開始量
    it.started = d; it.started_by = opts.by === 'auto' ? 'auto' : 'user';
    it.check_on = addDays(d, 14);
    if (it.type === 'build') out.fire = true;
    if (it.type === 'manual') out.steps = (it.steps || []).map((s, k) => (k + 1) + '. ' + s).join('\n');
    out.msg = it.type === 'content' ? (opts.by === 'auto' ? '🧪 自動開始寫稿實驗' : '✅ 開始執行') + '「' + it.title + '」：' + it.rule + ' 改成測試中，明天寫稿就照做，' + mmdd(it.check_on) + ' 看效果'
      : it.type === 'build' ? '🛠 開始執行「' + it.title + '」：雲端的 Claude 接手做，做好會私訊預覽網址，說「合併」才上線'
      : '📝 開始執行「' + it.title + '」：步驟在下面，做完到後台〈研究員〉按「我做完了」';
  } else if (action === 'drop') {
    if (it.status === 'measuring' && it.type === 'content' && it.rule) {
      const to = !it.rule_prev || it.rule_prev === 'new' ? '不採用' : it.rule_prev;
      playbookSet(it.rule, to, d, '停止成長計畫 ' + it.id + '「' + it.title + '」', BY.stop);
      it.status = 'dropped'; it.dropped = d; it.outcome = 'stopped';
      out.msg = '⏹ 停止「' + it.title + '」：' + it.rule + ' 改回' + to + '，明天起照舊寫';
    } else {
      if (!['proposed', 'running'].includes(it.status)) return { ok: false, msg: '這一項已經不能取消了' };
      it.status = 'dropped'; it.dropped = d;
      out.msg = '❌ 記下了：「' + it.title + '」不做，之後不會再提同一個';
    }
  } else if (action === 'done') {
    if (it.status !== 'running') return { ok: false, msg: '這一項不是執行中' };
    it.status = 'measuring'; it.done = d; it.check_on = addDays(d, 14);
    out.msg = '👍 「' + it.title + '」做完了，' + mmdd(it.check_on) + ' 看效果（週一週報會回報）';
  } else {
    const outcome = opts.outcome;
    if (!OUTCOMES[outcome]) return { ok: false, msg: '結果只能是 worked、no_effect、worse' };
    if (it.status !== 'measuring') return { ok: false, msg: '這一項不在看效果' };
    if (it.type === 'content' && it.rule) {
      // 有效 → 採用；變差 → 改回開始前（新規則 → 不採用）；沒差 → 不採用（〈調整週期〉：分不出來就不再試）
      const to = outcome === 'worked' ? '採用' : outcome === 'worse' && it.rule_prev && it.rule_prev !== 'new' && it.rule_prev !== '測試中' ? it.rule_prev : '不採用';
      playbookSet(it.rule, to, d, '成長計畫 ' + it.id + ' ' + OUTCOMES[outcome] + '：' + (opts.result || ''), BY.close);
      it.rule_after = to;
    }
    it.status = 'done'; it.outcome = outcome; it.result = String(opts.result || '').trim(); it.closed = d;
    out.msg = (outcome === 'worked' ? '✅' : outcome === 'worse' ? '↩️' : '➖') + ' 「' + it.title + '」' + OUTCOMES[outcome] + (it.result ? '：' + it.result : '') + (it.rule_after ? '（' + it.rule + ' → ' + it.rule_after + '）' : '');
  }
  it.updated = new Date(now || Date.now()).toISOString();
  fs.writeFileSync(PLAN(), JSON.stringify(db, null, 1) + '\n');
  out.item = it;
  return out;
}

if (require.main === module) {
  const [id, action, outcome, result] = process.argv.slice(2);
  try {
    const r = act(id, action, undefined, action === 'close' ? { outcome, result } : {});
    console.log(r.msg);
    if (process.env.GITHUB_OUTPUT) {
      const eof = 'EOF_' + Date.now();
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'msg=' + r.msg + '\nchanged=' + (r.changed ? 'yes' : 'no') + '\nfire=' + (r.fire ? 'yes' : 'no') + '\n'
        + 'steps<<' + eof + '\n' + (r.steps || '') + '\n' + eof + '\n' + 'item<<' + eof + '\n' + JSON.stringify(r.item || {}) + '\n' + eof + '\n');
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { act, playbookTest, testing };
