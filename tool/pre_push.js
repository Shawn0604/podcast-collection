// 推上去之前先跑一次 docs.yml 的檢查（git pre-push hook，2026-12-16）。沒過就不推，免得推上 main 後才收到失敗通知、又連推好幾次。
// - 12/13 新增 fb_thumb.js、thumb.yml 等沒寫進 README，6 分鐘推了 6 次、6 封失敗信；12/15 test_code_gs 沒過也是推上去才知道。
// - 跑的東西直接從 .github/workflows/docs.yml 讀：文件對程式碼、實驗結果、程式語法、工作流程格式、所有離線測試（不跑連正式站的 check_api.js）。
//   docs.yml 加了新測試，這裡自動跟著跑，不用改兩個地方。
// - 這次推的檔案都不在 docs.yml 的 paths 裡（例如只推 issues/ 的稿子）就直接放行，不花時間。
// - 檢查的是工作目錄裡的檔案；還有沒 commit 的改動時會提醒，結果可能和推上去的版本不同。
//
// 啟用（每個 clone 做一次）：git config core.hooksPath .githooks
// 手動跑：node tool/pre_push.js --all（不看這次推了什麼，全部跑）
// 真的要跳過：git push --no-verify（推上去後 docs.yml 照樣會檢查）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const WF = fs.readFileSync(path.join(ROOT, '.github/workflows/docs.yml'), 'utf8');
const ZERO = /^0+$/;
// 在 worktree 裡推送時，git 會把 GIT_DIR 等變數傳給 hook；不清掉的話，測試裡建的臨時倉庫（test_fix.js）會寫進真的倉庫（2026-12-26 發生過：分支多了一個 init commit）
for (const k of Object.keys(process.env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX|COMMON_DIR|OBJECT_DIRECTORY)$/.test(k)) delete process.env[k];
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

// docs.yml 的 on.push.paths：'**/*.md'、'tool/**'、'apps-script/Code.gs' 這種寫法轉成正規表示式
function watched() {
  const m = WF.match(/\n  push:\n[\s\S]*?\n    paths:\n((?:      - .*\n)+)/);
  if (!m) return null;  // 讀不懂就全部跑
  return m[1].split('\n').map(l => l.replace(/^\s*- /, '').replace(/['"]/g, '').trim()).filter(Boolean).map(p =>
    new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*')
      .replace(/\u0001/g, '(.*/)?').replace(/\u0002/g, '.*') + '$'));
}

// 這次要推的 commit 改了哪些檔案（git 從 stdin 給「本機 ref、本機 sha、遠端 ref、遠端 sha」）
function changedFiles(input) {
  const files = new Set();
  for (const line of input.split('\n').filter(Boolean)) {
    const [, local, , remote] = line.split(' ');
    if (!local || ZERO.test(local)) continue;  // 刪除分支，不用檢查
    let base = remote && !ZERO.test(remote) ? remote : '';
    if (!base) try { base = git('merge-base', local, 'origin/main'); } catch (e) { return null; }  // 新分支：跟 main 比
    try { git('diff', '--name-only', base, local).split('\n').filter(Boolean).forEach(f => files.add(f)); } catch (e) { return null; }  // 遠端的 commit 本機沒有：全部跑
  }
  return [...files];
}

// docs.yml 的離線檢查：run: node tool/xxx（有 if: 的那步是連正式站的 check_api.js，不跑）
function nodeSteps() {
  const steps = [];
  let cond = false;
  for (const line of WF.split('\n')) {
    if (/^\s*- (name|uses):/.test(line)) cond = false;
    if (/^\s*if:/.test(line)) cond = true;
    const m = line.match(/^\s*run: node (tool\/\S+)\s*$/);
    if (m && !cond) steps.push(m[1]);
  }
  return steps;
}

function syntax() {
  const glob = (d, depth) => {
    const out = [];
    const walk = (rel, n) => { for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      if (e.isDirectory() && n < depth && e.name !== 'node_modules') walk(rel + '/' + e.name, n + 1);
      else if (e.isFile() && n >= 1 && /\.(js|mjs)$/.test(e.name)) out.push(rel + '/' + e.name);
    } };
    if (fs.existsSync(path.join(ROOT, d))) walk(d, 1);
    return out;
  };
  // 和 docs.yml 同一組：tool/*.js、lib/*.mjs、functions/ 往下三層
  const files = glob('tool', 1).filter(f => f.endsWith('.js')).concat(glob('lib', 1).filter(f => f.endsWith('.mjs')), glob('functions', 3).filter(f => f.endsWith('.js')));
  const tmp = path.join(os.tmpdir(), 'fiveminute-code-' + process.pid + '.js');
  fs.copyFileSync(path.join(ROOT, 'apps-script/Code.gs'), tmp);
  const bad = [];
  for (const f of files.map(f => path.join(ROOT, f)).concat(tmp)) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (r.status !== 0) bad.push((f === tmp ? 'apps-script/Code.gs' : path.relative(ROOT, f)) + '\n' + r.stderr.trim());
  }
  fs.rmSync(tmp, { force: true });
  return bad;
}

// 工作流程檔的格式（2026-12-06 reach.yml 一行斷掉、整個檔案不能跑）。本機沒有 Python＋PyYAML 就跳過，推上去 docs.yml 會檢查
function yamlCheck() {
  const code = 'import yaml,glob; [yaml.safe_load(open(f, encoding="utf-8")) for f in sorted(glob.glob(".github/workflows/*.yml"))]';
  for (const py of ['python3', 'python']) {
    const probe = spawnSync(py, ['-c', 'import yaml'], { cwd: ROOT, encoding: 'utf8' });
    if (probe.status !== 0) continue;
    const r = spawnSync(py, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
    return r.status === 0 ? 'ok' : r.stderr.trim();
  }
  return 'skip';
}

function main() {
  const all = process.argv.includes('--all');
  if (!all) {
    const input = process.stdin.isTTY ? '' : fs.readFileSync(0, 'utf8');
    const files = changedFiles(input), pats = watched();
    if (files && pats && !files.some(f => pats.some(re => re.test(f)))) return 0;  // 沒動到 docs.yml 看的檔案
  }
  try {
    const dirty = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean);
    if (dirty.length) console.log('推送前檢查：還有 ' + dirty.length + ' 個檔案沒 commit，檢查的是工作目錄，結果可能和推上去的不同');
  } catch (e) { /* 不是 git 目錄也照跑 */ }
  const t0 = Date.now(), fails = [];
  const run = (label, fn) => { const r = fn(); if (r) fails.push(label + '\n' + r); };
  run('程式語法', () => { const b = syntax(); return b.length ? b.join('\n') : ''; });
  run('工作流程格式', () => { const r = yamlCheck(); if (r === 'skip') console.log('推送前檢查：沒有 Python＋PyYAML，跳過工作流程格式（推上去 docs.yml 會檢查）'); return r === 'ok' || r === 'skip' ? '' : r; });
  for (const s of nodeSteps()) run(s, () => {
    const r = spawnSync(process.execPath, [s], { cwd: ROOT, encoding: 'utf8' });
    return r.status === 0 ? '' : ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-15).join('\n');
  });
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  if (!fails.length) { console.log('推送前檢查通過（' + sec + ' 秒）'); return 0; }
  console.error('\n推送前檢查沒過，這次不推（' + sec + ' 秒）：\n\n' + fails.join('\n\n') + '\n\n改好再推；真的要先推：git push --no-verify');
  return 1;
}

process.exitCode = main();
