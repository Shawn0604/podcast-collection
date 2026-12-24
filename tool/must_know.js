// 〈統整〉的「不得不知道」：每支影片濃縮成一句結論、一個關鍵人物、一個關鍵數字、一個關鍵觀念（2026-12-24）
// 使用者：「我有時候很懶得看 我需要影片有很簡短 但我不得不知道的重點 濃縮成幾句話 包含 關鍵人物 關鍵數字 關鍵觀念」
//   node tool/must_know.js        還沒濃縮的才做，一次最多 30 支，存 data/must_know.json；english.yml 每天晚上跑
// 來源只有已經整理好的內容，不重看影片：供應鏈分析的文章（notes/watch/*.md）、短聽力的背景和重點（data/english/listen.json）
// 為什麼要核對：濃縮最容易把數字和人記錯。人名和每個數字都要在原文找得到，再請另一個模型對一次意思，對不上的那一項不放，結論對不上就整支不放，沒有數字就不寫數字
// 給誰用：Integration 的 tools/learn.py 收進 learn.json（頁面），tool/boss_mail.mjs（早晨信）
const fs = require('fs');
const path = require('path');
const { gemini, zh, CHECK } = require('./english_notes.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'data/must_know.json'), WATCH = path.join(ROOT, 'notes/watch');
const BATCH = 5, MAX = 30, TRIES = 3;  // 同一支試 3 次還對不上就不再試，不要每天花額度
const sleep = ms => new Promise(r => setTimeout(r, ms));

function sources() {
  const out = [];
  for (const f of fs.readdirSync(WATCH).filter(f => f.endsWith('.md')).sort().reverse()) {
    const s = fs.readFileSync(path.join(WATCH, f), 'utf8'), m = /^<!--\s*(\{.*?\})\s*-->/.exec(s); if (!m) continue;
    let id; try { id = JSON.parse(m[1]).id; } catch (e) { continue; }
    out.push({ id, text: s.slice(m[0].length).split('資料來源：')[0].trim() });
  }
  for (const t of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/english/listen.json'), 'utf8')).talks) if (t.notes) out.push({ id: t.id, text: [t.zh, t.why, t.notes.who].concat(t.notes.before, t.notes.hear).filter(Boolean).join('\n') });
  return out;
}

const PROMPT = list => `讀者很懶，每支影片只肯花 10 秒。請把下面每一篇濃縮成他「不得不知道」的資訊，讀完就能跟別人講這支影片在說什麼

輸出 JSON 陣列，每篇一個：
{"id":"","one":"","who":{"n":"","t":""},"num":{"n":"","t":""},"idea":{"n":"","t":""}}

- one：如果只能記一句話，就是這句。20–40 字，要是結論加上原因，不是「在談什麼」
- who：最關鍵的一個人或一家公司。n 是名字，照原文寫；t 是他做了什麼或主張什麼，10–28 字
- num：最關鍵的一個數字。n 是數字加單位，照原文寫，例如「1.5 兆美元」；t 是這個數字代表什麼，10–28 字。原文沒有重要的數字就填 null，年份一律不算
- idea：最值得帶走的一個觀念。n 是 2–10 字的名稱；t 是白話解釋，15–35 字，要讓沒聽過的人看得懂
- 四項不要講同一件事
- 讀者不是工程師：產品型號、縮寫、內部功能名稱不要拿來當重點，非用不可就在 t 說明它是什麼
- 範圍不能放大：一個人的說法不能寫成大家都這樣，「預估」「最多」「超過」要留著
- 只能用原文有的內容，不能補充你知道的事；不確定是誰說的就不要寫是誰說的
- 繁體中文（台灣用語）、白話、有人味，不要句號、不要驚嘆號、不要誇飾

${list.map(x => '=== id: ' + x.id + '\n' + x.text).join('\n\n')}`;

const VERIFY = list => `你是查證編輯。逐項檢查每一篇的濃縮有沒有忠於原文：人、公司、數字代表的意思、因果都要對，原文沒有講的就算錯，把一個人的說法寫成所有人、把預估寫成已經發生也算錯
只輸出 JSON 陣列：[{"id":"","one":true,"who":true,"num":true,"idea":true}]，對的填 true，錯的或原文沒有的填 false

${list.map(x => '=== id: ' + x.id + '\n原文：\n' + x.text + '\n\n濃縮：\n' + JSON.stringify(x.k)).join('\n\n')}`;

// ===== 不用 AI 的檢查 =====
const fix = s => s.replace(/遺撼/g, '遺憾').replace(/裏/g, '裡');  // 模型常打錯的字
const flat = s => String(s || '').replace(/[\s,，]/g, '').toLowerCase();
const nums = s => String(s || '').replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?/g) || [];
const numsIn = (s, text) => { const have = new Set(nums(text)); return nums(s).every(n => have.has(n)); };
function clean(j, text) {
  const part = (x, max, test) => {
    if (!x || !x.n || !x.t) return null;
    const n = fix(zh(x.n, 24)), t = fix(zh(x.t, 60));
    return n && t.length >= 6 && t.length <= max && numsIn(n + ' ' + t, text) && test(n) ? { n, t } : null;
  };
  const one = fix(zh(j && j.one, 80));
  if (one.length < 12 || one.length > 56 || !numsIn(one, text)) return null;
  const k = { one }, has = n => flat(text).includes(flat(n));
  const who = part(j.who, 40, has), num = part(j.num, 40, n => nums(n).length > 0 && !/^\d{4}\s*年/.test(n) && has(n)), idea = part(j.idea, 48, n => n.length <= 14);
  if (who) k.who = who; if (num) k.num = num; if (idea) k.idea = idea;
  return who || num || idea ? k : null;
}
// 對不上的那一項拿掉；結論不對，或三項都沒了，就整支不放
function keep(k, v) {
  if (!v || v.one !== true) return null;
  const o = { one: k.one }; for (const f of ['who', 'num', 'idea']) if (k[f] && v[f] === true) o[f] = k[f];
  return Object.keys(o).length > 1 ? o : null;
}
const arr = s => { const j = JSON.parse(s); return Array.isArray(j) ? j : j.items || [j]; };

async function main() {
  let db = { items: {}, tries: {} }; try { db = Object.assign(db, JSON.parse(fs.readFileSync(OUT, 'utf8'))); } catch (e) { }
  const todo = sources().filter(x => !db.items[x.id] && (db.tries[x.id] || 0) < TRIES).slice(0, MAX);
  if (!todo.length) return console.log('都濃縮過了');
  let n = 0;
  for (let i = 0; i < todo.length; i += BATCH) {
    const L = todo.slice(i, i + BATCH);
    try {
      const got = arr(await gemini([{ text: PROMPT(L) }], true)); await sleep(5000);
      const ok = L.map(x => ({ id: x.id, text: x.text, k: clean(got.find(g => g.id === x.id), x.text) })).filter(x => x.k);
      const v = ok.length ? arr(await gemini([{ text: VERIFY(ok) }], true, CHECK)) : []; await sleep(5000);
      for (const x of L) {
        const o = ok.find(y => y.id === x.id), k = o && keep(o.k, v.find(y => y.id === x.id));
        if (k) { db.items[x.id] = k; delete db.tries[x.id]; n++; } else { db.tries[x.id] = (db.tries[x.id] || 0) + 1; console.log(x.id + ' 對不上原文，這次不放'); }
      }
    } catch (e) { console.log('::warning::這一批沒有濃縮出來：' + e.message.slice(0, 200)); }  // 模型忙線不算次數，明天再試
    fs.writeFileSync(OUT, JSON.stringify(db, null, 1) + '\n');
  }
  console.log('濃縮好 ' + n + ' / ' + todo.length + ' 支');
}
module.exports = { clean, keep, numsIn, sources };
if (require.main === module) main().catch(e => { console.log('::warning::不得不知道沒有整理出來：' + e.message.slice(0, 300)); });
