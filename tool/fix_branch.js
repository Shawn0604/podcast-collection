#!/usr/bin/env node
// 值班助理的修法：自動上線或一鍵合併（使用者 2026-12-01：「可以有問題自動修好嗎」→ 同意照三類分）。見 docs/admin.md〈值班助理〉。
// Claude 值班助理把修法推到分支 assistant/<日期>-<短名稱> → .github/workflows/fix.yml 跑這支程式：
//   1. 低風險（只改白名單裡的檔案、改動 120 行內）：和 main 合併、跑全部檢查，通過就直接上線，私訊「🔧 已自動修好」＋「↩️ 撤回」
//   2. 碰到寄信、發文、訂閱者資料、網站、自動排程或其他程式：跑過檢查，私訊「🛠 修法等你決定」＋「✅ 合併」「❌ 不要」
//   3. 改到已經推過的期數、狀態檔、資料快照、或刪檔：不合併，私訊請使用者到 Claude 的對話處理
// 白名單由這支程式把關，不靠 Claude 自己判斷。
//   ACTION=check  BRANCH=assistant/x   分支推上來時（push 觸發）
//   ACTION=merge  BRANCH=assistant/x   使用者按「✅ 合併」（含 .github/workflows 的修法：GITHUB_TOKEN 不能推工作流程檔，交給 Claude 合併）
//   ACTION=reject BRANCH=assistant/x   使用者按「❌ 不要」：刪掉分支
//   ACTION=revert SHA=<合併的 commit>   使用者按「↩️ 撤回」：只撤回這支程式做的合併（訊息開頭「fix: 合併 assistant/」）
// 環境變數：TELEGRAM_BOT_TOKEN、TELEGRAM_OWNER_CHAT、GH_TOKEN（觸發部署）、GITHUB_REPOSITORY、CLAUDE_ASSISTANT_TOKEN（交給 Claude 合併）
// 不寄信、不發文、不動 secret；合併後只觸發部署（site.yml、apps-script.yml、line-richmenu.yml）和文件檢查（docs.yml）。
'use strict';
const { execFileSync } = require('child_process');

// 低風險：說明文件（docs/、各資料夾的 README）、寫稿說明、內容檢查（改錯了頂多讓檢查太嚴或太鬆，不會寄錯信）
const SAFE = [/^docs\/.+\.md$/, /(^|\/)README\.md$/,/^routine\/prompt\.txt$/, /^routine\/short-example[\w-]*\.json$/, /^tool\/check_(digest|digest_en|short|issue)\.js$/];
// 不能用按鈕合併：已經推過的期數、狀態檔（加密權杖）、資料快照
const NEVER = [/^issues\//, /^state\//, /^data\//];
const AUTO_MAX_LINES = 120;
const NAME_RE = /^[\w.-]{1,50}$/;             // 分支 assistant/ 後面的名稱（Telegram 按鈕資料最多 64 字）
const SHA_RE = /^[0-9a-f]{12,40}$/;
const MERGE_PREFIX = 'fix: 合併 assistant/';
const ROUTINE = 'trig_01GEgQ6qALM1MsurYRZZUJKs';  // Claude 的「值班助理」routine
// 合併前要全部通過（和 docs.yml 同一套）
const CHECKS = [
  ['node', ['tool/check_docs.js']],
  ['node', ['tool/test_code_gs.js']],
  ['node', ['tool/test_health.mjs']],
  ['node', ['tool/test_learning.js']],
  ['node', ['tool/test_bot_views.mjs']],
  ['node', ['tool/test_approve.js']],
  ['node', ['tool/test_plan.js']],
  ['node', ['tool/test_instagram.js']],
  ['node', ['tool/test_fix.js']],
];

// ===== 分類（純函式，tool/test_fix.js 測）=====
// changes：[{ status: 'M'|'A'|'D', path, lines }]
function classify(changes) {
  if (!changes.length) return { kind: 'empty' };
  const lines = changes.reduce((n, c) => n + (c.lines || 0), 0);
  const never = changes.filter(c => c.status === 'D' || NEVER.some(r => r.test(c.path)));
  if (never.length) return { kind: 'never', lines, why: never.map(c => c.status === 'D' ? '刪掉 ' + c.path : '改到 ' + c.path).slice(0, 3).join('、') };
  const unsafe = changes.filter(c => !SAFE.some(r => r.test(c.path)) || (c.status !== 'M' && !/^docs\//.test(c.path)));
  const claude = changes.some(c => /^\.github\/workflows\//.test(c.path));
  if (!unsafe.length && lines <= AUTO_MAX_LINES) return { kind: 'auto', lines };
  return { kind: 'ask', lines, claude, why: unsafe.length ? areas(unsafe.map(c => c.path)) : '改動 ' + lines + ' 行，超過自動上線的 ' + AUTO_MAX_LINES + ' 行' };
}
// 白話說明碰到哪一塊
function areas(paths) {
  const A = [
    [/^\.github\/workflows\/mail\.yml$|^tool\/(send_mail|telegram|threads|facebook|instagram|social_log|refresh_markets)\.js$|^lib\/line_/, '寄信或發文'],
    [/^apps-script\//, '訂閱者資料（Apps Script）'],
    [/^\.github\/workflows\//, '自動排程'],
    [/^(site|functions|lib|content)\//, '網站或後台'],
    [/^routine\//, '排程的任務說明'],
  ];
  const out = [];
  for (const p of paths) { const hit = A.find(([re]) => re.test(p)); const label = hit ? hit[1] : '程式'; if (!out.includes(label)) out.push(label); }
  return '碰到' + out.join('、');
}
// 合併後要觸發哪些部署（GITHUB_TOKEN 推的 commit 不會自動觸發其他工作流程）
function deploys(paths) {
  const w = ['docs.yml'];
  if (paths.some(p => !SAFE.some(r => r.test(p)))) w.push('site.yml');
  if (paths.some(p => /^apps-script\//.test(p))) w.push('apps-script.yml');
  if (paths.some(p => /^tool\/line_richmenu\./.test(p))) w.push('line-richmenu.yml');
  return w;
}
// Telegram 按鈕：fx:m:<名稱> 合併、fx:n:<名稱> 不要、fx:r:<sha> 撤回
function parseButton(data) {
  const m = String(data || '').match(/^fx:([mnr]):(\S+)$/);
  if (!m) return null;
  if (m[1] === 'r') return SHA_RE.test(m[2]) ? { action: 'revert', sha: m[2] } : null;
  return NAME_RE.test(m[2]) ? { action: m[1] === 'm' ? 'merge' : 'reject', branch: 'assistant/' + m[2] } : null;
}
const short = br => br.replace(/^assistant\//, '');
const askButtons = br => ({ inline_keyboard: [[{ text: '✅ 合併', callback_data: 'fx:m:' + short(br) }, { text: '❌ 不要', callback_data: 'fx:n:' + short(br) }]] });
const revertButton = sha => ({ inline_keyboard: [[{ text: '↩️ 撤回', callback_data: 'fx:r:' + sha.slice(0, 12) }]] });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fileList = paths => paths.slice(0, 6).map(p => '・' + esc(p)).join('\n') + (paths.length > 6 ? '\n・還有 ' + (paths.length - 6) + ' 個檔' : '');

// ===== 執行 =====
// io：{ cwd, send(text, buttons), dispatch(workflow), fire(payload) → {url}|{error}, checks }
async function run(opts, io) {
  const cwd = io.cwd || process.cwd();
  const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const tryGit = (...a) => { try { return { ok: true, out: git(...a) }; } catch (e) { return { ok: false, out: String(e.stderr || e.message) }; } };
  const checks = io.checks || CHECKS;
  const runChecks = () => {
    for (const [cmd, args] of checks) {
      try { execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
      catch (e) { return { ok: false, what: args.join(' '), tail: String((e.stdout || '') + (e.stderr || '')).trim().split('\n').slice(-6).join('\n') }; }
    }
    return { ok: true };
  };
  const fetchMain = () => git('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main');
  const fetchBranch = br => tryGit('fetch', '-q', 'origin', '+refs/heads/' + br + ':refs/remotes/origin/' + br).ok;
  const changesOf = (base, head) => {
    const st = git('diff', '--no-renames', '--name-status', base + '...' + head).split('\n').filter(Boolean).map(l => l.split('\t'));
    const num = {};
    git('diff', '--no-renames', '--numstat', base + '...' + head).split('\n').filter(Boolean).forEach(l => { const [a, d, p] = l.split('\t'); num[p] = (+a || 0) + (+d || 0); });
    return st.map(([s, p]) => ({ status: s[0], path: p, lines: num[p] || 0 }));
  };
  // 在最新的 main 上合併並推上；main 剛好有人推（例如回報、資料快照）就重來，最多 3 次
  const mergeAndPush = (br, how, check) => {
    for (let i = 0; i < 3; i++) {
      fetchMain();
      git('checkout', '-q', '-B', 'fixwork', 'origin/main');
      const subj = git('log', '--format=%s', 'origin/main..origin/' + br).split('\n').filter(Boolean).reverse();
      const m = tryGit('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898283+github-actions[bot]@users.noreply.github.com',
        'merge', '--no-ff', '-m', MERGE_PREFIX + short(br) + '（' + how + '）', '-m', subj.map(s => '- ' + s).join('\n'), 'origin/' + br);
      if (!m.ok) { tryGit('merge', '--abort'); return { conflict: true }; }
      if (check && i === 0) { const c = runChecks(); if (!c.ok) return { failed: c }; }
      if (tryGit('push', '-q', 'origin', 'HEAD:main').ok) return { sha: git('rev-parse', 'HEAD') };
    }
    return { pushFailed: true };
  };
  const after = async (paths, br) => {
    for (const w of deploys(paths)) await io.dispatch(w);
    if (br) tryGit('push', '-q', 'origin', '--delete', br);
  };
  const action = opts.action;

  if (action === 'revert') {
    const sha = String(opts.sha || '');
    if (!SHA_RE.test(sha)) return io.send('⚠️ 撤回的編號格式不對，沒有改');
    fetchMain();
    const full = tryGit('rev-parse', '--verify', sha + '^{commit}');
    if (!full.ok || !tryGit('merge-base', '--is-ancestor', full.out, 'origin/main').ok) return io.send('⚠️ main 上找不到這次合併（' + sha.slice(0, 7) + '），沒有改');
    const msg = git('log', '-1', '--format=%s', full.out), parents = git('log', '-1', '--format=%p', full.out).split(' ');
    if (!msg.startsWith(MERGE_PREFIX) || parents.length !== 2) return io.send('⚠️ 這不是值班助理自動做的合併，沒有撤回；請到 Claude 的對話處理');
    if (git('log', '--format=%B', full.out + '..origin/main').includes('This reverts commit ' + full.out)) return io.send('這次修法已經撤回過了');
    const paths = git('diff', '--name-only', full.out + '^1', full.out).split('\n').filter(Boolean);
    for (let i = 0; i < 3; i++) {
      if (i) fetchMain();
      git('checkout', '-q', '-B', 'fixwork', 'origin/main');
      const r = tryGit('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898283+github-actions[bot]@users.noreply.github.com', 'revert', '--no-edit', '-m', '1', full.out);
      if (!r.ok) { tryGit('revert', '--abort'); return io.send('⚠️ 撤回時和之後的改動衝突，沒有撤回；請到 Claude 的對話處理（' + esc(msg) + '）'); }
      if (i === 0) { const c = runChecks(); if (!c.ok) return io.send('⚠️ 撤回後檢查沒通過（' + esc(c.what) + '），沒有撤回\n' + esc(c.tail)); }
      if (tryGit('push', '-q', 'origin', 'HEAD:main').ok) { await after(paths); return io.send('↩️ <b>已撤回</b>：' + esc(msg.slice(MERGE_PREFIX.length))); }
    }
    return io.send('⚠️ 撤回推不上 main（試了 3 次），沒有撤回；過幾分鐘再按一次');
  }

  const br = String(opts.branch || '');
  if (!/^assistant\//.test(br) || !NAME_RE.test(short(br))) return io.send('⚠️ 分支名稱不對（' + esc(br) + '），沒有處理');
  if (!fetchBranch(br)) {
    // 推了好幾次的分支：前一次已經合併、刪掉了，就不出聲；按鈕按的才說明
    if (action === 'check') return null;
    return io.send('這個修法已經處理過了（分支 ' + esc(br) + ' 不在了）');
  }
  if (action === 'reject') {
    tryGit('push', '-q', 'origin', '--delete', br);
    return io.send('❌ 已放棄這個修法（' + esc(br) + '），main 沒有變');
  }
  fetchMain();
  const changes = changesOf('origin/main', 'origin/' + br);
  const paths = changes.map(c => c.path);
  const cls = classify(changes);
  const subj = git('log', '--format=%s', 'origin/main..origin/' + br).split('\n').filter(Boolean).reverse();
  const title = esc(subj[0] || br) + (subj.length > 1 ? ' 等 ' + subj.length + ' 項' : '');
  if (cls.kind === 'empty') return action === 'check' ? null : io.send('這個修法已經在 main 上了');
  if (cls.kind === 'never') return io.send('⛔ <b>修法不能用按鈕合併</b>：' + title + '\n原因：' + esc(cls.why) + '（已經推過的期數、狀態檔、資料快照不能這樣改）\n分支 ' + esc(br) + ' 留著，請到 Claude 的對話處理');

  if (cls.kind === 'auto' || action === 'merge') {
    if (cls.claude) {
      // GitHub 不讓 Actions 的權杖推工作流程檔：交給 Claude 合併（它推的 commit 也會照常觸發部署）
      const r = await io.fire({ mode: 'merge', branch: br });
      if (r && r.url) return io.send('🛠 這個修法含自動排程的檔案，GitHub 只讓 Claude 推：已交給 Claude 合併（約 5 分鐘），完成會再私訊\n' + esc(r.url));
      return io.send('⚠️ 沒叫醒 Claude（' + esc((r && r.error) || '沒有權杖') + '），修法沒有合併；過一陣子再按一次「合併」', askButtons(br));
    }
    const how = action === 'merge' ? '使用者在 Telegram 按合併' : '自動';
    const m = mergeAndPush(br, how, true);
    if (m.conflict) return io.send('⚠️ 修法和 main 衝突，沒有合併：' + title + '\n請到 Claude 的對話處理（分支 ' + esc(br) + '）');
    if (m.failed) return io.send('⚠️ 修法沒通過檢查（' + esc(m.failed.what) + '），沒有合併：' + title + '\n' + esc(m.failed.tail));
    if (m.pushFailed) return io.send('⚠️ 修法推不上 main（試了 3 次），沒有合併；過幾分鐘再按一次', askButtons(br));
    await after(paths, br);
    const head = cls.kind === 'auto' && action === 'check' ? '🔧 <b>已自動修好</b>' : '✅ <b>已合併上線</b>';
    return io.send(head + '：' + title + '\n改了：\n' + fileList(paths) + '\n檢查都通過\n<i>改錯了按「撤回」，約 1 分鐘還原</i>', revertButton(m.sha));
  }

  // 要使用者決定：先在合併後的版本跑一次檢查，沒過就不問
  fetchMain();
  git('checkout', '-q', '-B', 'fixwork', 'origin/main');
  const m = tryGit('-c', 'user.name=x', '-c', 'user.email=x@x', 'merge', '--no-ff', '--no-commit', 'origin/' + br);
  if (!m.ok) { tryGit('merge', '--abort'); return io.send('⚠️ 修法和 main 衝突：' + title + '\n請到 Claude 的對話處理（分支 ' + esc(br) + '）'); }
  const c = runChecks();
  tryGit('merge', '--abort');
  if (!c.ok) return io.send('⚠️ 修法沒通過檢查（' + esc(c.what) + '），沒有問你：' + title + '\n' + esc(c.tail) + '\n分支 ' + esc(br) + ' 留著，請到 Claude 的對話處理');
  return io.send('🛠 <b>修法等你決定</b>：' + title + '\n為什麼要你決定：' + esc(cls.why) + '\n改了：\n' + fileList(paths) + '\n檢查都通過\n<i>按「合併」約 1 分鐘上線' + (cls.claude ? '（含自動排程的檔案，交給 Claude 合併，約 5 分鐘）' : '') + '；「不要」就刪掉這個修法</i>', askButtons(br));
}

module.exports = { classify, areas, deploys, parseButton, askButtons, revertButton, run, SAFE, AUTO_MAX_LINES, MERGE_PREFIX };

if (require.main === module) {
  const env = process.env;
  const quiet = () => { const h = new Date(Date.now() + 8 * 3600e3).getUTCHours(); return h >= 23 || h < 7; };
  const io = {
    async send(text, buttons) {
      console.log(text.replace(/<[^>]+>/g, ''));
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_OWNER_CHAT) return;
      const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_OWNER_CHAT, text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: quiet(), ...(buttons ? { reply_markup: buttons } : {}) }) }).then(x => x.json());
      if (!r.ok) throw new Error('Telegram：' + r.description);
    },
    async dispatch(w) {
      const r = await fetch('https://api.github.com/repos/' + env.GITHUB_REPOSITORY + '/actions/workflows/' + w + '/dispatches', { method: 'POST',
        headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: 'main' }) });
      console.log('觸發 ' + w + '：' + r.status);
    },
    async fire(payload) {
      if (!env.CLAUDE_ASSISTANT_TOKEN) return { error: '沒有 CLAUDE_ASSISTANT_TOKEN' };
      const r = await fetch('https://api.anthropic.com/v1/claude_code/routines/' + ROUTINE + '/fire', { method: 'POST',
        headers: { Authorization: 'Bearer ' + env.CLAUDE_ASSISTANT_TOKEN, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: JSON.stringify(payload, null, 1) }) });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { url: j.claude_code_session_url } : { error: 'Claude ' + r.status };
    },
  };
  run({ action: env.ACTION || 'check', branch: env.BRANCH, sha: env.SHA }, io).catch(async e => {
    console.error(e.stack || e.message);
    await io.send('⚠️ 處理值班助理的修法時出錯，main 沒有變；到 GitHub Actions 的 fix 看紀錄').catch(() => {});
    process.exit(1);
  });
}
