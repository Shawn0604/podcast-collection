#!/usr/bin/env node
// 文件對程式碼：確認說明文件寫的和程式一致，文件之間的連結點得到。不連網路。
//   node tool/check_docs.js
// 檢查項目：
//   1. apps-script/Code.gs 的 doPost：每個 api 在 docs/api.md 都有一節（#### `名稱`），反過來也是；每個 api 用到的參數（p.xxx）在那一節都有寫
//   2. Code.gs 的 COLS（訂閱者欄位）和每個試算表分頁，docs/data.md 都有寫
//   3. functions/ 底下每個檔案、後台 API 的每個路徑，docs/api.md 都有寫
//   4. site/index.html 呼叫的 api 都存在；用到的 localStorage key，docs/data.md 都有寫
//   5. tool/ 每支程式在 tool/README.md 有寫；.github/workflows 每個檔在 workflows/README.md 有寫
//   6. docs/quality.md 的規則編號連續，README.md 寫的條數正確
//   7. 所有 .md 檔的相對連結都指到存在的檔案
// 有一項不符就 exit 1（.github/workflows/docs.yml 會在推上 main 後跑）。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const errors = [];
const err = m => errors.push(m);
let checks = 0;
const check = (cond, m) => { checks++; if (!cond) err(m); };

const code = read('apps-script/Code.gs');
const api = read('docs/api.md');
const data = read('docs/data.md');

// ---------- 1. doPost 的 api 與參數 ----------
const post = code.slice(code.indexOf('function doPost('), code.indexOf('// ===== 後台'));
const actions = [...new Set([...post.matchAll(/case '([A-Za-z]+)'/g)].map(m => m[1]))];
check(actions.length >= 30, 'Code.gs 的 doPost 只找到 ' + actions.length + ' 個 api，檢查程式可能要跟著改');
// 文件裡每一節：#### `名稱` 到下一個標題
const sections = {};
for (const m of api.matchAll(/^#### `([A-Za-z]+)`\s*$([\s\S]*?)(?=^#{2,4} |^---$|(?![\s\S]))/gm)) sections[m[1]] = m[2];
const documented = Object.keys(sections).filter(k => !/\.json$/.test(k));
for (const a of actions) check(a in sections, `docs/api.md 沒有寫 api「${a}」（Code.gs 的 doPost 有）`);
for (const a of documented) check(actions.includes(a), `docs/api.md 寫了 api「${a}」，但 Code.gs 的 doPost 沒有`);
// 每個 api 用到哪些參數：從 doPost 裡那一行抓 p.xxx
const params = {};
for (const line of post.split('\n')) {
  const m = line.match(/case '([A-Za-z]+)': return out\((.*)\);/) || line.match(/if \(p\.api === '([A-Za-z]+)'\) (.*)/);
  if (m) params[m[1]] = [...new Set([...m[2].matchAll(/\bp\.([A-Za-z]+)/g)].map(x => x[1]))].filter(x => x !== 'api');
}
// 這幾個的參數不在同一行，另外列
params.page = ['t', 'confirm', 'rate', 'd'];
params.sent = ['date', 'emails'];
params.runLog = ['date', 'mode', 'total', 'sent', 'line', 'personalFail', 'errors'];
params.setSecret = ['name', 'value'];
for (const [a, ps] of Object.entries(params)) for (const p of ps) {
  check(sections[a] && sections[a].includes('`' + p + '`'), `docs/api.md 的「${a}」沒有寫參數 \`${p}\``);
}
// 要帶 key 的那一組：文件要放在「要帶 key 的 API」底下
const keyed = post.slice(post.indexOf("case 'subscribers'"), post.indexOf("const key = props()")).match(/case '([A-Za-z]+)'/g).map(s => s.slice(6, -1));
const keyPart = api.slice(api.indexOf('### 要帶 key 的 API'), api.indexOf('## 二、Cloudflare'));
for (const a of keyed) check(keyPart.includes('#### `' + a + '`'), `docs/api.md：「${a}」要帶 key，要寫在「要帶 key 的 API」那一段`);
for (const a of actions.filter(x => !keyed.includes(x))) check(!keyPart.includes('#### `' + a + '`'), `docs/api.md：「${a}」是公開的，不該寫在「要帶 key 的 API」那一段`);

// ---------- 2. 試算表 ----------
const cols = JSON.parse((code.match(/const COLS = (\[[^\]]*\])/) || [])[1].replace(/'/g, '"'));
const subTable = data.slice(data.indexOf('### 分頁「訂閱者」'), data.indexOf('### 其他分頁'));
for (const c of cols) check(subTable.includes('| `' + c + '` |'), `docs/data.md 的訂閱者欄位表沒有 \`${c}\``);
const docCols = [...subTable.matchAll(/^\| `([a-z_]+)` \|/gm)].map(m => m[1]);
for (const c of docCols) check(cols.includes(c), `docs/data.md 寫了訂閱者欄位 \`${c}\`，但 Code.gs 的 COLS 沒有`);
check(docCols.join() === cols.join(), 'docs/data.md 的訂閱者欄位順序要和 Code.gs 的 COLS 一樣：' + cols.join('、'));
const tabs = [...new Set([...code.matchAll(/const ([A-Z]+) = '([^']+)'(?:, ([A-Z]+) = '([^']+)')?;/g)]
  .flatMap(m => [[m[1], m[2]], [m[3], m[4]]]).filter(x => ['SHEET', 'PERSONAL', 'RATINGS', 'RUNLOG', 'AUDIT', 'MENULOG', 'SOCIAL', 'DELIV', 'REACH'].includes(x[0])).map(x => x[1])
  .concat([...code.matchAll(/getSheetByName\('([^']+)'\)/g)].map(m => m[1])))];
check(tabs.length >= 7, '在 Code.gs 只找到 ' + tabs.length + ' 個試算表分頁，檢查程式可能要跟著改');
for (const t of tabs) check(data.includes(t), `docs/data.md 沒有寫試算表分頁「${t}」`);

// ---------- 3. Cloudflare Functions ----------
// node_modules（例如 tool/explainer 本機裝的套件）不是我們的檔案，不查
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(d + '/' + e.name)) : [d + '/' + e.name]);
for (const f of walk('functions').filter(f => f.endsWith('.js'))) {
  check(api.includes('(../' + f + ')'), `docs/api.md 沒有連到 ${f}`);
  check(read('functions/README.md').includes(f.replace('functions/', '')), `functions/README.md 沒有寫 ${f}`);
}
const admin = read('functions/admin/api/[[path]].js');
const adminPaths = [...new Set([...admin.matchAll(/path === '([a-z]+)'/g)].map(m => m[1]))];
// 獨立一檔的後台 API（例如 boss.js）：檔名就是路徑
adminPaths.push(...fs.readdirSync(path.join(ROOT, 'functions/admin/api')).filter(f => /^[a-z]+\.js$/.test(f)).map(f => f.slice(0, -3)));
for (const p of adminPaths) check(api.includes('/admin/api/' + p), `docs/api.md 沒有寫後台路徑 /admin/api/${p}`);
for (const m of api.matchAll(/`(?:GET|POST) \/admin\/api\/([a-z]+)/g)) check(adminPaths.includes(m[1]), `docs/api.md 寫了 /admin/api/${m[1]}，但程式裡沒有`);
for (const a of [...admin.matchAll(/api: '([A-Za-z]+)'/g)].map(m => m[1])) check(actions.includes(a), `後台 API 呼叫了不存在的 api「${a}」`);
for (const a of [...read('functions/line/webhook.js').matchAll(/api: '([A-Za-z]+)'/g)].map(m => m[1])) check(actions.includes(a), `LINE webhook 呼叫了不存在的 api「${a}」`);

// ---------- 4. 前端 ----------
const site = read('site/index.html');
for (const a of new Set([...site.matchAll(/api: '([A-Za-z]+)'/g)].map(m => m[1]))) {
  check(actions.includes(a), `site/index.html 呼叫了不存在的 api「${a}」`);
  check(!keyed.includes(a), `site/index.html 呼叫了要帶 key 的 api「${a}」（瀏覽器不該有 key）`);
}
for (const k of new Set([...site.matchAll(/localStorage\.(?:get|set|remove)Item\('([a-z_]+)'/g)].map(m => m[1]))) check(data.includes('`' + k + '`'), `docs/data.md 沒有寫瀏覽器儲存的 \`${k}\``);
for (const f of ['latest.json', 'archive.json', 'menu.json', 'line.json', 'telegram.json', 'issue.json']) check(api.includes(f), `docs/api.md 沒有寫靜態檔 ${f}`);

// ---------- 5. 工具與自動化 ----------
const toolDoc = read('tool/README.md');
for (const f of fs.readdirSync(path.join(ROOT, 'tool')).filter(f => /\.(js|py)$/.test(f))) check(toolDoc.includes(f), `tool/README.md 沒有寫 ${f}`);
const wfDoc = read('.github/workflows/README.md');
for (const f of fs.readdirSync(path.join(ROOT, '.github/workflows')).filter(f => f.endsWith('.yml'))) check(wfDoc.includes(f), `.github/workflows/README.md 沒有寫 ${f}`);

// ---------- 6. 品質準則 ----------
const quality = read('docs/quality.md');
const rules = [...quality.matchAll(/^\| (\d+) \|/gm)].map(m => Number(m[1]));
check(rules.every((n, i) => n === i + 1), 'docs/quality.md 的規則編號不連續：' + rules.join(','));
const readme = read('README.md');
const said = (readme.match(/不退步清單（目前 (\d+) 條）/) || [])[1];
check(Number(said) === rules.length, `README.md 寫「目前 ${said} 條」，docs/quality.md 實際是 ${rules.length} 條`);

// ---------- 7. 連結 ----------
const mds = ['README.md'].concat(['docs', 'routine', 'tool', 'site', 'apps-script', 'functions', 'knowledge', '.github/workflows', 'research'].flatMap(d => fs.existsSync(path.join(ROOT, d)) ? walk(d).filter(f => f.endsWith('.md')) : []));
let links = 0;
for (const f of mds) {
  const text = read(f).replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    links++;
    const file = decodeURIComponent(target.split('#')[0]);
    if (!file) continue;
    if (!fs.existsSync(path.join(ROOT, path.dirname(f), file))) err(`${f} 的連結點不到：${target}`);
  }
}
checks += links;
// docs/api.md 的頁內連結（目錄）要對得到標題
const anchor = h => h.trim().toLowerCase().replace(/[`「」（）()：:、，,.／/＋+*?？＝=<>\[\]]/g, '').replace(/\s+/g, '-');
const heads = new Set([...api.matchAll(/^#{2,4} (.+)$/gm)].map(m => anchor(m[1])));
for (const m of api.matchAll(/\]\(#([^)]+)\)/g)) check(heads.has(decodeURIComponent(m[1])), `docs/api.md 的頁內連結找不到標題：#${m[1]}`);

for (const e of errors) console.log('ERROR ' + e);
console.log(errors.length ? `不通過：${errors.length} 個問題` : `通過（${checks} 項：${actions.length} 個 api、${cols.length} 個訂閱者欄位、${tabs.length} 個分頁、${links} 個連結）`);
process.exit(errors.length ? 1 : 0);
