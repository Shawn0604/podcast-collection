// 短片選題的硬性檢查（使用者 2026-12-30：「那你要怎麼讓這兩個規則嚴格執行」→「照這樣做」）。tool/check_short.js 呼叫，傍晚只拿掉有問題的那一支
//   wallet(scene, date)：錢包換算（把新聞換成一個人的錢）。用 12/02–12/29 的 331 場舊稿對過：抓到的都是真的換算；「1 美元換 161.7 日圓」這種匯率不算
//   gate(scene, …)：台灣公司的題目要過三關。名單在 research/known-companies.json，"on": true 才會擋（使用者 2026-12-30 看過名單：「照這 94 家打開」）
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
const load = root => { try { const k = JSON.parse(fs.readFileSync(path.join(root, 'research/known-companies.json'), 'utf8')); return { on: !!k.on, from: k.from || '', known: new Set((k.known || []).map(norm)), all: new Set([...(k.all || []), ...(k.known || [])].map(norm)), alias: k.alias || {} }; } catch (e) { return { on: false, from: '', known: new Set(), all: new Set(), alias: {} }; } };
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
  // 雷達挑的一定是上市櫃公司，認不出是哪一家就等於沒檢查
  if (!c) return scene.radar ? ['看不出是哪一家公司，link 的 tw 要寫公司簡稱（例：景碩）'] : [];
  const out = [], head = (scene.lines || []).slice(0, 2).join('，'), care = String(scene.care || '').trim();
  if (!db.known.has(c)) out.push('「' + c + '」不在買股票的人認得的公司名單，換一件事');
  if (PRICE.test(head)) out.push('「' + c + '」講的是股價、營收，大家聽膩了，換一件事');
  if (recent && recent.has(c)) out.push('「' + c + '」' + recent.get(c) + ' 才講過，換一家');
  if (care.length < 12) out.push('要寫 care：買股票的人看完會改變什麼看法（12 字以上），寫不出來就換一件事');
  return out;
}
// 從 14 天前往後走：三關打開以後，沒過關而沒出片的不算講過，不然會一直往後擋
function recentOf(root, date, db) {
  const last = new Map(), day = n => new Date(Date.parse(date + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const within = (n, d) => new Map([...last].filter(([, x]) => x >= day(n + 7) && x < d));
  for (let n = 14; n >= 1; n--) {
    const D = day(n); let j; try { j = JSON.parse(fs.readFileSync(path.join(root, 'issues', D, 'b', 'short.json'), 'utf8')); } catch (e) { continue; }
    if (!j.solo) continue;
    const seen = within(n, D);
    j.scenes.slice(0, -1).forEach(s => { const c = companyOf(s, db); if (c && !wallet(s, D, true) && !(D >= db.from && gate(s, db, seen).length)) last.set(c, D); });
  }
  return within(0, date);
}
module.exports = { wallet, companyOf, gate, recentOf, load, norm, WALLET_FROM };

if (require.main === module) {
  const root = path.join(__dirname, '..'), date = process.argv[2] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), db = load(root), seen = recentOf(root, date, db);
  console.log(date + ' 可以做的台灣上市櫃公司（' + [...db.known].filter(n => !seen.has(n)).length + ' 家）：' + [...db.known].filter(n => !seen.has(n)).join('、'));
  console.log('7 天內講過，這次不要做：' + ([...seen].map(([n, d]) => n + '（' + d.slice(5) + '）').join('、') || '沒有'));
}
