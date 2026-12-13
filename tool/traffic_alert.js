#!/usr/bin/env node
// 流量警示（2026-12-06，使用者：「如果兩篇影片的流量都很差，就應該要有警覺才對」「就是 2+8 的流量都很差的時候」）：
// 一天的 2 支主影片＋8 支精華（FB 中文短影音，照台北的發文日）都沒有起來，就私訊、後台〈選題〉標出來、隔天寫稿接住。
//   沒起來＝這天沒有一支 FB 觀看破 3,000 次，而且加起來不到 5,000 次。
//   依據：12/2、12/3 起來的幾支 9,000–45,600 次（一天合計 3 萬–5.5 萬）；12/4、12/5 最高 1,032、1,186 次（合計 1,922、2,709）
// 用法：
//   node tool/traffic_alert.js reach /tmp/reach-rows.json [--date YYYY-MM-DD]
//     reach.yml 台北 12:07 那次：看昨天（或 --date 那天）。沒起來就寫 notes/research/traffic-日期.txt、印「NOTE 路徑」給 health_notify 私訊
//   node tool/traffic_alert.js routine
//     寫稿 routine 開始前：用 data/learning/table.json 看昨天、前天，印出結論和這支要怎麼寫
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const HIT = 3000, LOW_TOTAL = 5000;
const readJson = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (e) { return null; } };
const zh = s => /[\u4e00-\u9fff]/.test(String(s || ''));
const nf = n => Number(n || 0).toLocaleString('en-US');
const WD = '日一二三四五六';
const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10) + '（' + WD[new Date(d + 'T12:00:00+08:00').getUTCDay()] + '）';
const dayAdd = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const taipeiToday = now => new Date((now || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10);
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };

// 兩種來源整理成同一個樣子：reach（tool/reach.js 寫的 REACH_OUT）、table（data/learning/table.json 的 rows）
function posts(rows, fmt) {
  return (rows || []).map(r => fmt === 'reach'
    ? (r.platform === 'facebook' && r.kind === 'post' && r.type === 'video' && zh(r.title) ? { date: r.date, title: r.title, views: r.value || 0, reach: (r.extra || {}).reach, pct: (r.extra || {}).pct, follows: (r.extra || {}).follows || 0, clip: !!(r.extra || {}).clip } : null)
    : (r.platform === 'facebook' && r.type === 'video' && r.lang === 'zh' ? { date: r.date, title: r.title, views: r.views_now || 0, reach: r.fb && r.fb.reach, pct: r.watch && r.watch.pct, follows: (r.fb && r.fb.follows) || 0, clip: !!r.clip } : null)).filter(Boolean);
}

// 主影片只算這天兩支稿子的（置頂的自我介紹片這類不算進 2+8）；這天沒有稿子就全部算
const norm = s => String(s || '').replace(/[^0-9A-Za-z一-鿿]/g, '');
function judge(ps, day) {
  const titles = shortsOf(day).map(s => norm(s.title));
  const xs = ps.filter(p => p.date === day && (p.clip || !titles.length || titles.includes(norm(p.title))));
  if (!xs.length) return null;
  const total = xs.reduce((a, p) => a + p.views, 0), best = xs.slice().sort((a, b) => b.views - a.views)[0];
  return { day, n: xs.length, mains: xs.filter(p => !p.clip).length, clips: xs.filter(p => p.clip).length, total, follows: xs.reduce((a, p) => a + p.follows, 0),
    best: { title: best.title, views: best.views }, low: best.views < HIT && total < LOW_TOTAL, xs };
}

// 這天兩支主影片的題目和類型（short.json 的 kind；之前的補在 research/topic-kinds.json）
function shortsOf(day) {
  const back = (readJson('research/topic-kinds.json') || {}).kinds || {};
  return ['a', 'b'].map(s => { const j = readJson('issues/' + day + (s === 'b' ? '/b' : '') + '/short.json'); return j ? { slot: s, title: j.title || '', kind: j.kind || back[day + '|' + s] || '' } : null; }).filter(Boolean);
}

// 看起來的原因：FB 沒推（看到的人很少），還是推了但滑走（看完的比例低）
function why(j) {
  const mid = a => a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : null;
  const clipReach = mid(j.xs.filter(p => p.clip && p.reach != null).map(p => p.reach));
  if (clipReach != null && clipReach < 100) return 'FB 幾乎沒推精華：精華每支看到的人大多只有 ' + clipReach + ' 位左右（起來的日子是幾千位），跟內容好壞比較沒關係，先看是不是一天發太多、題目太像';
  const reached = j.xs.map(p => p.reach).filter(x => x != null), clipsPct = j.xs.filter(p => p.clip && p.pct != null).map(p => p.pct).sort((a, b) => a - b);
  const maxReach = reached.length ? Math.max(...reached) : null, midPct = clipsPct.length ? clipsPct[Math.floor(clipsPct.length / 2)] : null;
  if (maxReach != null && maxReach < 500) return 'FB 幾乎沒推：每一支看到的人都不到 500 位，跟內容好壞比較沒關係，先看是不是發太密、題目太像';
  if (midPct != null && midPct < 65) return 'FB 有推一些，但很多人滑走：精華平均看完 ' + midPct + '%（起來的那支 12/2 南韓出口是 91%），題目和開頭沒讓人停下來';
  return '看完的比例不差，但推得不夠廣：題目本身不夠讓人想分享';
}

function lastHit(ps, before) { return ps.filter(p => p.date < before && p.views >= HIT).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.views - a.views)[0] || null; }

function message(j, ps, prev) {
  const sh = shortsOf(j.day), hit = lastHit(ps, j.day);
  return [
    '⚠️ ' + md(j.day) + j.mains + ' 支影片' + (j.clips ? '＋' + j.clips + ' 支精華' : '') + '都沒起來' + (prev && prev.low ? '（' + md(prev.day) + '也是，連兩天）' : ''),
    'FB 合計 ' + nf(j.total) + ' 次、最高 ' + nf(j.best.views) + ' 次（「' + cut(j.best.title, 22) + '」），新追蹤 ' + j.follows + ' 位',
    '起來的標準：至少一支破 ' + nf(HIT) + ' 次。' + (hit ? '上一次是 ' + md(hit.date) + '「' + cut(hit.title, 18) + '」' + nf(hit.views) + ' 次' : '最近都還沒有'),
    sh.length ? '題目：' + sh.map(s => (s.slot === 'a' ? '早上' : '傍晚') + '「' + cut(s.title, 20) + '」' + (s.kind ? '（' + s.kind + '）' : '')).join('、') : '',
    '看起來的原因：' + why(j),
    '接下來：寫稿會先看這個警示，題目只挑新聞事件、刊頭第一行帶意外的大數字' + (sh.some(s => s.kind && s.kind !== '新聞事件') ? '，不再用' + [...new Set(sh.map(s => s.kind).filter(k => k && k !== '新聞事件'))].join('、') + '當題目' : '') + '。每一支在後台〈選題〉',
  ].filter(Boolean).join('\n');
}

// 寫稿 routine 要照做的（印出來給 routine 讀）
function routineAdvice(js, ps) {
  const low = js.filter(j => j && j.low);
  if (!low.length) return '流量警示：沒有。' + js.filter(Boolean).map(j => md(j.day) + ' 最高 ' + nf(j.best.views) + ' 次').join('、') + '，照平常寫';
  const kinds = [...new Set(low.flatMap(j => shortsOf(j.day).map(s => s.kind)).filter(k => k && k !== '新聞事件'))];
  return ['流量警示：' + low.map(j => md(j.day) + ' 2+8 都沒起來（合計 ' + nf(j.total) + ' 次、最高 ' + nf(j.best.views) + ' 次）').join('；'),
    '沒起來的：' + low.flatMap(j => shortsOf(j.day).map(s => '「' + cut(s.title, 24) + '」' + (s.kind ? '（' + s.kind + '）' : ''))).join('、'),
    (h => h ? '上一次起來的：' + md(h.date) + '「' + cut(h.title, 24) + '」' + nf(h.views) + ' 次' : '')(lastHit(ps || [], low[low.length - 1].day)),
    '這支要換方向：照 routine/short-logic.md 第一節〈目前的方向〉（每天的成長迭代看到警示會改它）；題材和開頭方式不要跟上面沒起來的一樣，刊頭第一行和第一句就放意外的大數字' + (kinds.length ? '；不要用' + kinds.join('、') + '當題目' : ''),
    'self_review 加 "alert"：一句話寫你因為這個警示換成什麼方向'].filter(Boolean).join('\n');
}

function main() {
  const [mode, file] = process.argv.slice(2), di = process.argv.indexOf('--date');
  const today = taipeiToday();
  if (mode === 'reach') {
    const rows = JSON.parse(fs.readFileSync(file, 'utf8')), ps = posts(rows, 'reach');
    const day = di > 0 ? process.argv[di + 1] : dayAdd(today, -1), j = judge(ps, day), prev = judge(ps, dayAdd(day, -1));
    if (!j) { console.log('流量警示：' + day + ' 沒有 FB 中文短影音'); return; }
    console.log('流量警示：' + day + ' ' + j.n + ' 支，合計 ' + j.total + ' 次、最高 ' + j.best.views + ' 次 → ' + (j.low ? '都沒起來' : '有起來'));
    if (!j.low) return;
    const out = 'notes/research/traffic-' + day + '.txt';
    fs.mkdirSync(path.join(root, 'notes', 'research'), { recursive: true });
    fs.writeFileSync(path.join(root, out), message(j, ps, prev) + '\n');
    console.log(message(j, ps, prev));
    console.log('NOTE ' + out);
    return;
  }
  if (mode === 'routine') {
    const ps = posts((readJson('data/learning/table.json') || {}).rows, 'table');
    console.log(routineAdvice([judge(ps, dayAdd(today, -1)), judge(ps, dayAdd(today, -2))], ps));
    return;
  }
  console.error('用法：node tool/traffic_alert.js reach <REACH_OUT 檔> [--date YYYY-MM-DD]｜routine');
  process.exit(2);
}

if (require.main === module) main();
module.exports = { posts, judge, why, message, routineAdvice, HIT, LOW_TOTAL };
