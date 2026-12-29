// 短片選題的硬性檢查（使用者 2026-12-30：「那你要怎麼讓這兩個規則嚴格執行」→「照這樣做」）。tool/check_short.js 呼叫，傍晚只拿掉有問題的那一支
//   wallet(scene, date)：錢包換算（把新聞換成一個人的錢）。用 12/02–12/29 的 331 場舊稿對過：抓到的都是真的換算；「1 美元換 161.7 日圓」這種匯率不算
//   strictBad(j, root)：一天 2 支「嚴格」（tier: "strict"）要過三關，其他 4 支「寬鬆」不查（使用者 2026-12-30：「2/6 一天2隻，其他4隻就是較寬鬆的世界X台灣」）。名單在 research/known-companies.json
// 寫稿前先看：node tool/topic_gate.js DATE（列出那天可以做的公司、7 天內講過的）。測試：node tool/test_topic_gate.js
'use strict';
const fs = require('fs'), path = require('path');
const WALLET_FROM = '2026-12-30', WALLET_MAIN_FROM = '2026-12-31';  // 傍晚的短片、早上那支
const CUR = '(?:日圓|日幣|美元|美金|歐元|英鎊|澳幣|韓元|人民幣|台幣|新台幣)', NUM = '\\d[\\d,.]*\\s*萬?\\s*';
const WALLET = [
  ['一個人的保單、貸款、存款金額', new RegExp(NUM + '(?:美元|美金|日圓|台幣|元)?的?\\s*(?:保單|房貸|車貸|學貸|存款|定存)')],
  ['貸款多付、少付多少', /(?:房貸|車貸|學貸|貸款)[^。？！]{0,24}(?:每月|每年|一年|一個月|月付)[^。？！]{0,8}(?:多|少|省)[^。？！]{0,6}\d/],
  ['保單、存款換回台幣', /(?:保單|存款|定存|薪水)[^。？！]{0,8}換/],
  ['出國換匯要多少錢', new RegExp('(?:換|買)\\s*\\d[\\d,.]*\\s*萬\\s*' + CUR)],
  ['一張股票多少錢', /(?:一張|[十\d]+\s*張)[^。？！]{0,16}(?:領|少|多|賺|賠|虧|配|就是)[^。？！\d]{0,8}\d[\d,.]*\s*(?:萬|元)/],
  ['加油差多少', /加滿|一箱油/],
  ['你的錢', /你的?\s*(?:錢|荷包|口袋|錢包|房貸|保單|薪水|帳戶|存款|定存|油錢|加油錢)/],
];
const SKIP = new Set(['source', 'type', 'id', 'color', 'say', 'evidence', 'story', 'flow', 'link', 'tags', 'care']);
const texts = o => o == null ? [] : typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(texts) : typeof o === 'object' ? Object.entries(o).filter(([k]) => !SKIP.has(k)).flatMap(([, v]) => texts(v)) : [];
function wallet(scene, date, solo) {
  if (String(date || '') < (solo ? WALLET_FROM : WALLET_MAIN_FROM)) return null;
  const { lines, ...rest } = scene || {};
  for (const t of [(lines || []).join('，'), ...texts(rest)]) for (const [name, re] of WALLET) { const m = t.match(re); if (m) return '不能有錢包換算（' + name + '：「' + m[0] + '」），拿掉這段或換一件事'; }
  return null;
}

// ---- 三關 ----
const norm = n => String(n || '').trim().replace(/[*]|-KY|-DR/g, '').replace(/(投控|控股)$/, '');
// 上市櫃裡有些名字和國家、外國公司、常用詞一樣，只在 link.tw 寫明是它的時候才算公司
const AMBIG = new Set(['三星', '世界', '中華', '統一', '國產', '信義', '大量', '大成', '全家', '時報', '新興', '世紀', '台灣大', '第一金', '農林', '高力', '聯合', '中天', '新光', '大學光', '第一店', '第一保', '第一銅', '全球傳動', '資通', '新華', '新產', '全台', '數字', '聯發', '億泰', '東森']);
const load = root => { try { const k = JSON.parse(fs.readFileSync(path.join(root, 'research/known-companies.json'), 'utf8')); return { on: !!k.on, from: k.from || '', strict: k.strict || 0, known: new Set((k.known || []).map(norm)), all: new Set([...(k.all || []), ...(k.known || [])].map(norm)), alias: k.alias || {} }; } catch (e) { return { on: false, from: '', strict: 0, known: new Set(), all: new Set(), alias: {} }; } };
function companyOf(scene, db) {
  const name = x => norm(db.alias[x] || x), tw = String((scene.link || {}).tw || '').trim();
  if (tw && db.all.has(name(tw))) return name(tw);
  const L = (scene.lines || []).slice(0, 2).map(x => String(x).trim()), head = L.join('，');
  const names = [...db.all, ...Object.keys(db.alias)].filter(n => !AMBIG.has(n)).sort((a, b) => b.length - a.length);
  const hit = names.find(n => n.length >= 3 ? head.includes(n) : L.some(l => l.startsWith(n)));
  return hit ? name(hit) : null;
}
const PRICE = /股價|營收|目標價|漲停|跌停|市值|(漲|跌)了?\s*[\d.]+\s*%|一張/;
// recent：最近 7 天講過的公司（同一件事 7 天內不再講，和早上那支同一個天數）
function gate(scene, db, recent) {
  const c = companyOf(scene, db);
  if (!c) return ['嚴格的要講買股票的人認得的台灣上市櫃公司，link 的 tw 寫公司簡稱（例：景碩）'];
  const out = [], head = (scene.lines || []).slice(0, 2).join('，'), care = String(scene.care || '').trim();
  if (!db.known.has(c)) out.push('「' + c + '」不在買股票的人認得的公司名單，換一件事');
  if (PRICE.test(head)) out.push('「' + c + '」講的是股價、營收，大家聽膩了，換一件事');
  if (recent && recent.has(c)) out.push('「' + c + '」' + recent.get(c) + ' 才講過，換一家');
  if (care.length < 12) out.push('要寫 care：買股票的人看完會改變什麼看法（12 字以上），寫不出來就換一件事');
  return out;
}
// 7 天內講過的公司，嚴格、寬鬆都算；有錢包換算沒出片的不算
function recentOf(root, date, db) {
  const out = new Map(), day = n => new Date(Date.parse(date + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  for (let n = 1; n <= 7; n++) { const D = day(n); try { const j = JSON.parse(fs.readFileSync(path.join(root, 'issues', D, 'b', 'short.json'), 'utf8')); if (j.solo) j.scenes.slice(0, -1).forEach(s => { const c = companyOf(s, db); if (c && !out.has(c) && !wallet(s, D, true)) out.set(c, D); }); } catch (e) { /* 那天沒有 */ } }
  return out;
}
// 一整份傍晚的稿：回傳 { beats: [{ i, msg }], count: 支數不對的說明或 null }
function strictBad(j, root) {
  const db = load(root), out = { beats: [], count: null };
  if (!j.solo || !db.on || String(j.date) < db.from) return out;
  const seen = recentOf(root, j.date, db), sc = j.scenes.slice(0, -1);
  let n = 0;
  sc.forEach((s, i) => {
    if (!['strict', 'loose'].includes(s.tier)) return out.beats.push({ i, msg: '要寫 tier："strict"（嚴格，一天 ' + db.strict + ' 支）或 "loose"（寬鬆）' });
    if (s.tier !== 'strict') return;
    n++; gate(s, db, seen).forEach(msg => out.beats.push({ i, msg }));
    const c = companyOf(s, db); if (c) seen.set(c, '今天另一支');
  });
  const lack = db.strict - n, tried = new Set((Array.isArray(j.strict_short) ? j.strict_short : []).map(x => String(x || '').trim()).filter(x => x.length >= 6)).size;
  if (lack < 0) out.count = '嚴格的一天 ' + db.strict + ' 支，現在 ' + n + ' 支，多的改成 "tier": "loose"';
  else if (lack > 0 && tried < 3 * lack) out.count = '嚴格的要 ' + db.strict + ' 支，現在 ' + n + ' 支：再上網找名單裡的公司；每少一支要找過 3 個題目都不行，才在最外層寫 strict_short（題目和為什麼不行，現在 ' + tried + ' 個、要 ' + 3 * lack + ' 個），那支改標寬鬆，一樣 6 支';
  return out;
}
// 第幾場排在第幾個時段：和 tool/explainer/clips.py 的 solo_order 一樣（test_solo_order.py 比對），後台用來標每一支。drop＝不出片的場次
function soloOrder(j, drop) {
  const sc = j.scenes.slice(0, -1), idx = sc.map((_, i) => i).filter(i => !(drop || []).includes(i)).sort((a, b) => (!sc[a].link - !sc[b].link) || a - b);
  const go = idx.slice(0, 6), k = go.length ? (Date.parse(j.date + 'T00:00:00Z') / 864e5 + 719163) % go.length : 0;
  return go.slice(k).concat(go.slice(0, k), idx.slice(6));
}
module.exports = { wallet, companyOf, gate, strictBad, soloOrder, recentOf, load, norm, WALLET_FROM };

if (require.main === module) {
  const root = path.join(__dirname, '..'), date = process.argv[2] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), db = load(root), seen = recentOf(root, date, db);
  console.log(date + ' 嚴格的 ' + db.strict + ' 支可以做的公司（' + [...db.known].filter(n => !seen.has(n)).length + ' 家）：' + [...db.known].filter(n => !seen.has(n)).join('、'));
  console.log('7 天內講過，嚴格的不能做：' + ([...seen].map(([n, d]) => n + '（' + d.slice(5) + '）').join('、') || '沒有'));
}
