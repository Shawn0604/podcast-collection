// 值班助理修法的自動上線／一鍵合併（tool/fix_branch.js）測試：分類規則＋在暫存資料夾建一個假的 GitHub（bare repo）實際走一次，不連網路。
// node tool/test_fix.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const F = require('./fix_branch');

// ===== 分類 =====
const M = (p, lines = 4) => ({ status: 'M', path: p, lines });
assert.strictEqual(F.classify([]).kind, 'empty');
// 11/30 的短影音字數上限：只改檢查、寫稿說明、文件 → 自動上線
assert.strictEqual(F.classify([M('tool/check_short.js'), M('routine/prompt.txt'), M('docs/shorts.md')]).kind, 'auto');
// 新增說明文件可以；新增其他檔不行
assert.strictEqual(F.classify([{ status: 'A', path: 'docs/new.md', lines: 10 }]).kind, 'auto');
assert.strictEqual(F.classify([M('README.md'), M('tool/README.md')]).kind, 'auto');
assert.strictEqual(F.classify([{ status: 'A', path: 'tool/check_new.js', lines: 10 }]).kind, 'ask');
// 太大：要問
let c = F.classify([M('docs/a.md', 100), M('routine/prompt.txt', 30)]);
assert.ok(c.kind === 'ask' && /超過自動上線的 120 行/.test(c.why), JSON.stringify(c));
// 11/30 的亞洲英文讀者：改到寄信的工作流程 → 要問，而且要交給 Claude 合併
c = F.classify([M('.github/workflows/mail.yml'), M('docs/english.md')]);
assert.ok(c.kind === 'ask' && c.claude && c.why === '碰到寄信或發文', JSON.stringify(c));
c = F.classify([M('tool/send_mail.js'), M('apps-script/Code.gs'), M('site/index.html'), M('tool/data.js')]);
assert.ok(c.kind === 'ask' && !c.claude && c.why === '碰到寄信或發文、訂閱者資料（Apps Script）、網站或後台、程式', c.why);
// 值班助理自己的規則、檢查文件的程式：不在白名單
assert.strictEqual(F.classify([M('routine/assistant-prompt.txt')]).kind, 'ask');
assert.strictEqual(F.classify([M('tool/check_docs.js')]).kind, 'ask');
assert.strictEqual(F.classify([M('tool/fix_branch.js')]).kind, 'ask');
// 不能用按鈕：改到已推過的期數、狀態檔、資料，或刪檔
assert.strictEqual(F.classify([M('tool/check_short.js'), M('issues/2026-11-30/short.json')]).kind, 'never');
assert.strictEqual(F.classify([M('state/threads_token.enc')]).kind, 'never');
assert.strictEqual(F.classify([{ status: 'D', path: 'docs/old.md', lines: 3 }]).kind, 'never');

// 部署：白名單的檔不用部署網站
assert.deepStrictEqual(F.deploys(['docs/a.md', 'tool/check_short.js']), ['docs.yml']);
assert.deepStrictEqual(F.deploys(['apps-script/Code.gs']), ['docs.yml', 'site.yml', 'apps-script.yml']);

// 按鈕資料
assert.deepStrictEqual(F.parseButton('fx:m:2026-11-30-asia-en-wait'), { action: 'merge', branch: 'assistant/2026-11-30-asia-en-wait' });
assert.deepStrictEqual(F.parseButton('fx:n:2026-11-30-x'), { action: 'reject', branch: 'assistant/2026-11-30-x' });
assert.deepStrictEqual(F.parseButton('fx:r:0123456789ab'), { action: 'revert', sha: '0123456789ab' });
for (const bad of ['fx:m:../main', 'fx:r:xyz', 'fx:q:a', 'ap:2026-12-07-1', 'fx:m:a b']) assert.strictEqual(F.parseButton(bad), null, bad);
const b = F.askButtons('assistant/2026-11-30-asia-en-wait').inline_keyboard[0];
assert.ok(b.every(x => Buffer.byteLength(x.callback_data) <= 64));

// ===== 實際走一次（假的 GitHub）=====
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fix-'));
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const origin = path.join(tmp, 'origin.git'), dev = path.join(tmp, 'dev'), ci = path.join(tmp, 'ci');
g(tmp, 'init', '-q', '--bare', origin);
g(tmp, 'clone', '-q', origin, dev);
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(dev, f)), { recursive: true }); fs.writeFileSync(path.join(dev, f), s); };
write('docs/shorts.md', '# 短影音\n上限 185\n'); write('tool/check_short.js', 'const MAX = 185;\n'); write('tool/send_mail.js', 'const WAIT = 1;\n');
g(dev, 'add', '-A'); g(dev, 'commit', '-q', '-m', 'init'); g(dev, 'push', '-q', 'origin', 'HEAD:main');
const branch = (name, files, msg) => {
  g(dev, 'checkout', '-q', '-B', 'assistant/' + name, 'origin/main');
  for (const [f, s] of Object.entries(files)) write(f, s);
  g(dev, 'add', '-A'); g(dev, 'commit', '-q', '-m', msg); g(dev, 'push', '-q', 'origin', 'HEAD:assistant/' + name);
  g(dev, 'fetch', '-q', 'origin');
};
g(tmp, 'clone', '-q', origin, ci);
const sent = [], dispatched = [], fired = [];
let checksOk = true;
const io = {
  cwd: ci,
  send: async (text, buttons) => { sent.push({ text, buttons }); },
  dispatch: async w => { dispatched.push(w); },
  fire: async p => { fired.push(p); return { url: 'https://claude.ai/code/session_x' }; },
  get checks() { return [['node', ['-e', checksOk ? '0' : 'console.log("FAIL 測試沒過");process.exit(1)']]]; },
};
const mainFile = f => g(dev, 'show', 'origin/main:' + f);
const branches = () => g(dev, 'ls-remote', '--heads', origin).split('\n').map(l => l.split('refs/heads/')[1]);

(async () => {
  // 1. 低風險：推上分支就自動上線，附撤回按鈕，分支刪掉，只觸發文件檢查
  branch('2026-11-30-short-length', { 'tool/check_short.js': 'const MAX = 172;\n', 'docs/shorts.md': '# 短影音\n上限 172\n' }, 'Shorts: cap 172');
  await F.run({ action: 'check', branch: 'assistant/2026-11-30-short-length' }, io);
  let last = sent.pop();
  assert.ok(/已自動修好/.test(last.text) && /Shorts: cap 172/.test(last.text), last.text);
  g(dev, 'fetch', '-q', '--prune', 'origin');
  assert.strictEqual(mainFile('tool/check_short.js'), 'const MAX = 172;');
  assert.ok(!branches().includes('assistant/2026-11-30-short-length'));
  assert.deepStrictEqual(dispatched.splice(0), ['docs.yml']);
  const revertData = last.buttons.inline_keyboard[0][0].callback_data;
  // 同一個分支又推了一次（已合併、刪掉了）：不出聲
  assert.strictEqual(await F.run({ action: 'check', branch: 'assistant/2026-11-30-short-length' }, io), null);
  assert.strictEqual(sent.length, 0);

  // 2. 撤回：main 回到原本的樣子；再按一次說已經撤回過
  await F.run(F.parseButton(revertData), io);
  last = sent.pop();
  assert.ok(/已撤回/.test(last.text), last.text);
  g(dev, 'fetch', '-q', 'origin');
  assert.strictEqual(mainFile('tool/check_short.js'), 'const MAX = 185;');
  await F.run(F.parseButton(revertData), io);
  assert.ok(/已經撤回過/.test(sent.pop().text));
  dispatched.splice(0);
  // 不是自動合併的 commit 不能撤回
  await F.run({ action: 'revert', sha: g(dev, 'rev-list', '--max-parents=0', 'origin/main') }, io);
  assert.ok(/不是值班助理自動做的合併/.test(sent.pop().text));

  // 3. 碰到寄信：不合併，問使用者；按「合併」才上線並部署網站
  branch('2026-11-30-mail-wait', { 'tool/send_mail.js': 'const WAIT = 2;\n' }, 'mail: wait for europe');
  await F.run({ action: 'check', branch: 'assistant/2026-11-30-mail-wait' }, io);
  last = sent.pop();
  assert.ok(/修法等你決定/.test(last.text) && /碰到寄信或發文/.test(last.text), last.text);
  g(dev, 'fetch', '-q', 'origin');
  assert.strictEqual(mainFile('tool/send_mail.js'), 'const WAIT = 1;');
  const [yes, no] = last.buttons.inline_keyboard[0];
  assert.strictEqual(no.callback_data, 'fx:n:2026-11-30-mail-wait');
  await F.run(F.parseButton(yes.callback_data), io);
  last = sent.pop();
  assert.ok(/已合併上線/.test(last.text) && last.buttons, last.text);
  g(dev, 'fetch', '-q', 'origin');
  assert.strictEqual(mainFile('tool/send_mail.js'), 'const WAIT = 2;');
  assert.ok(/使用者在 Telegram 按合併/.test(g(dev, 'log', '-1', '--format=%s', 'origin/main')));
  assert.deepStrictEqual(dispatched.splice(0), ['docs.yml', 'site.yml']);

  // 4. 「不要」：刪掉分支，main 不變
  branch('2026-12-01-nope', { 'tool/send_mail.js': 'const WAIT = 3;\n' }, 'nope');
  await F.run({ action: 'check', branch: 'assistant/2026-12-01-nope' }, io); sent.pop();
  await F.run(F.parseButton('fx:n:2026-12-01-nope'), io);
  assert.ok(/已放棄/.test(sent.pop().text));
  assert.ok(!branches().includes('assistant/2026-12-01-nope'));
  g(dev, 'fetch', '-q', 'origin');
  assert.strictEqual(mainFile('tool/send_mail.js'), 'const WAIT = 2;');
  await F.run(F.parseButton('fx:m:2026-12-01-nope'), io);
  assert.ok(/已經處理過了/.test(sent.pop().text));

  // 5. 含工作流程檔：按合併 → 交給 Claude，不自己推
  branch('2026-12-01-wf', { '.github/workflows/mail.yml': 'name: mail\n' }, 'wf');
  await F.run({ action: 'check', branch: 'assistant/2026-12-01-wf' }, io);
  assert.ok(/交給 Claude 合併/.test(sent.pop().text));
  await F.run({ action: 'merge', branch: 'assistant/2026-12-01-wf' }, io);
  assert.ok(/已交給 Claude 合併/.test(sent.pop().text));
  assert.deepStrictEqual(fired.splice(0), [{ mode: 'merge', branch: 'assistant/2026-12-01-wf' }]);
  assert.ok(branches().includes('assistant/2026-12-01-wf'));

  // 6. 改到已推過的期數：不能用按鈕
  branch('2026-12-01-issue', { 'issues/2026-11-30/short.json': '{}\n' }, 'trim');
  await F.run({ action: 'check', branch: 'assistant/2026-12-01-issue' }, io);
  last = sent.pop();
  assert.ok(/不能用按鈕合併/.test(last.text) && !last.buttons, last.text);
  await F.run({ action: 'merge', branch: 'assistant/2026-12-01-issue' }, io);
  assert.ok(/不能用按鈕合併/.test(sent.pop().text));

  // 7. 檢查沒過：低風險的也不上線
  checksOk = false;
  branch('2026-12-01-bad', { 'docs/shorts.md': '# 短影音\n壞掉\n' }, 'bad docs');
  await F.run({ action: 'check', branch: 'assistant/2026-12-01-bad' }, io);
  last = sent.pop();
  assert.ok(/沒通過檢查/.test(last.text) && /FAIL 測試沒過/.test(last.text), last.text);
  g(dev, 'fetch', '-q', 'origin');
  assert.ok(!/壞掉/.test(mainFile('docs/shorts.md')));
  checksOk = true;

  // 8. 分支名稱不對：不處理
  await F.run({ action: 'merge', branch: 'main' }, io);
  assert.ok(/分支名稱不對/.test(sent.pop().text));

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('通過（分類、按鈕、自動上線、撤回、等你決定、不要、交給 Claude、不能用按鈕、檢查沒過）');
})().catch(e => { console.error(e); process.exit(1); });
