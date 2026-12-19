#!/usr/bin/env node
// 早晨日報的「一張圖看懂」邏輯圖（使用者 2026-12-20：筆記不一定只能寫字，換成邏輯圖，關鍵是讓大家真的能快速理解）
// 流程：影片筆記 → Gemini 抽出一條因果鏈（JSON）→ 品牌樣式的 HTML → Playwright 截成 1080×1350（FB 直式 4:5）PNG
// 用法（本機試）：node tool/watch_map.js 筆記.json 輸出.png [頻道名]   筆記.json = watch.js NOTES_FILE 存的格式
'use strict';
const fs = require('fs');

const MAP_PROMPT = (v, notes) => `下面是 YouTube 頻道「${v.channel}」的影片〈${v.title}〉的完整筆記
請把整支影片最核心的一條推論，整理成一張「一張圖看懂」邏輯圖的內容，讓沒看過影片的上班族 10 秒內看懂

想法：整支影片其實在回答哪一個問題？答案要經過哪幾步推論？每一步用哪個證據支撐？

只輸出 JSON，不要其他文字，格式：
{
  "kicker": "主題，6 字以內（例：AI 與企業、晶片供應鏈）",
  "title": "圖的標題，16 字以內，直述句點出反差或結論，不要問句；分成前後兩半時中間放一個空格（例：AI 跑得飛快 企業卻卡在人）",
  "question": "一句導言，36 字以內，交代這張圖要回答的問題（例：AI Agent 已經能自己把工作做完，多數企業卻沒有因此變快，問題出在哪）",
  "steps": [
    { "head": "這一步的結論，12 字以內", "fact": "支撐它的證據，26 字以內，保留具體公司和研究", "num": "這一步最關鍵的數字，只寫數字和符號，6 字以內（例：80%、493、6 倍、2 年），沒有就空字串", "num_note": "num 代表什麼，12 字以內（例：的時間在等人檢查與授權），num 空白就空字串", "tag": "num 空白時用的 2 字關鍵詞（例：能力、協作）" }
  ],
  "link": ["第 1 步到第 2 步的關係，4 字以內，例：原因是、所以、但是、結果"],
  "answer": "最後的結論，30 字以內",
  "watch": "接下來值得看什麼，24 字以內"
}
規則：
- 只追一個問題：影片講了很多主題時，挑最有新聞性、證據最足的那一條，其他主題整個捨棄，不要硬把不同主題串在一起
- steps 3–4 個，一步推到下一步，連起來是一條說得通的因果鏈；title 和 answer 要直接回答 question
- 每一步的 fact 必須直接證明同一步的 head（讀者看到 fact 會點頭說「難怪」）；證明不了就換證據或換 head
- link 的數量＝steps 數量減 1，對應每兩步之間的關係，要用對：「原因是」＝下一步是上一步的原因，「所以」「結果」＝下一步是上一步造成的，「但是」＝下一步和上一步相反
- 至少 2 步要有 num，num 的意思寫在 num_note，fact 不用再重複同一個數字
- 畫好後自己檢查：只讀 4 個 head 和 link，應該就能講出完整的故事
- 繁體中文、台灣用語（晶片、軟體、網路、資料中心）；數字用阿拉伯數字；不要用「。」
- 只用筆記裡有的事實，筆記沒寫的不要補；講者的推測要寫成「預估」「他認為」
- 不要建議讀者買賣任何股票

筆記：
${notes}`;

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 樣式：報紙圖解（使用者 2026-12-20：圖不要這麼像 AI → 不用卡片、編號方塊、黑底結論條；
// 改成報紙圖表版面：刊頭細線、大標、左欄硃砂大數字、右欄結論與證據、細線分隔）
// 標題在最接近中間的空格斷成兩行（「AI 跑得飛快 企業卻卡在人」不能斷在 AI 後面）
function splitTitle(t) {
  t = String(t || '').trim();
  const sp = [...t.matchAll(/\s+/g)];
  if (!sp.length) return [t];
  const best = sp.reduce((a, b) => Math.abs(b.index - t.length / 2) < Math.abs(a.index - t.length / 2) ? b : a);
  return [t.slice(0, best.index), t.slice(best.index + best[0].length)];
}
function html(m, source) {
  const title = splitTitle(m.title).map(esc).join('<br>');
  const rows = m.steps.map((s, i) => `
    <div class="row"><div class="big${s.num ? '' : ' none'}">${s.num ? esc(s.num) + (s.num_note ? '<small>' + esc(s.num_note) + '</small>' : '') : esc(s.tag || '')}</div>
    <div><h3>${i && (m.link || [])[i - 1] ? '<i>' + esc(m.link[i - 1]) + '</i>' : ''}${esc(s.head)}</h3><p>${esc(s.fact)}</p></div></div>`).join('');
  const end = [m.answer, m.watch].filter(Boolean).map(esc).join('；');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1080px;height:1350px;background:#f4efe4;color:#1d1b18;font-family:"Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif;padding:66px 84px 54px;display:flex;flex-direction:column}
  body>*{flex:none}
  .mast{display:flex;justify-content:space-between;align-items:baseline;font-size:22px;color:#5d574d;letter-spacing:.12em;border-bottom:1px solid #1d1b18;padding-bottom:12px}
  .mast b{font-weight:900;color:#1d1b18;letter-spacing:.3em;font-size:24px}
  .kicker{margin-top:38px;font-size:24px;color:#8f2318;letter-spacing:.2em}
  h1{font-size:62px;font-weight:900;line-height:1.22;margin-top:8px}
  .dek{font-size:28px;line-height:1.55;color:#4a453d;margin-top:16px}
  .rule{border-top:3px solid #1d1b18;border-bottom:1px solid #1d1b18;height:6px;margin:30px 0 4px}
  .rows{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center}
  .row{display:grid;grid-template-columns:260px 1fr;gap:32px;padding:22px 0;border-bottom:1px solid #cfc5b3}
  .big{font-size:74px;font-weight:900;color:#8f2318;line-height:1;white-space:nowrap}
  .big small{display:block;font-size:20px;color:#7a7266;font-weight:400;margin-top:10px;letter-spacing:.05em;line-height:1.4;white-space:normal}
  .big.none{font-size:34px;color:#1d1b18;padding-top:6px}
  h3{font-size:33px;font-weight:900;line-height:1.35}
  h3 i{font-style:normal;font-size:22px;color:#8f2318;font-weight:700;margin-right:12px;letter-spacing:.1em}
  p{font-size:26px;line-height:1.5;color:#4a453d;margin-top:6px}
  .end{margin-top:24px;font-size:29px;line-height:1.5;font-weight:700}
  .end:before{content:"■ ";color:#8f2318}
  .src{margin-top:22px;font-size:20px;color:#8a8275;display:flex;justify-content:space-between;gap:30px}
  .src span:first-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .src span:last-child{flex:none}
  </style></head><body>
  <div class="mast"><b>早晨日報</b><span>圖解</span></div>
  ${m.kicker ? '<div class="kicker">' + esc(m.kicker) + '</div>' : ''}
  <h1>${title}</h1>
  <div class="dek">${esc(m.question)}</div>
  <div class="rule"></div>
  <div class="rows">${rows}</div>
  <div class="end">${end}</div>
  <div class="src"><span>資料來源：${esc(source)}</span><span>早晨日報整理</span></div>
  </body></html>`;
}

async function render(m, source, out) {
  // playwright-core 跟短影音共用 tool/explainer 的套件（watch.yml 在那裡 npm install），瀏覽器用 runner 內建的 Chrome
  let pw; try { pw = require('playwright-core'); } catch (e) { pw = require('./explainer/node_modules/playwright-core'); }
  const chrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  const b = await pw.chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : { executablePath: chrome });
  try {
    const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
    await p.setContent(html(m, source), { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    // 內容太多擠出畫面就縮字，不要切掉
    for (let i = 0; i < 6 && await p.evaluate(() => document.body.scrollHeight > 1350); i++)
      await p.evaluate(k => { document.querySelectorAll('h3,p,h1,.dek,.end,.big').forEach(e => e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k + 'px'); }, 0.94);
    await p.screenshot({ path: out });
  } finally { await b.close(); }
}

// Gemini 回的 JSON 檢查：格式不對就不畫（貼文照樣發純文字）
function parse(text) {
  let m = JSON.parse(String(text).replace(/^```\w*\n?|```\s*$/g, '').trim());
  if (Array.isArray(m)) m = m[0] || {};
  if (process.env.DEBUG) console.log(text);
  if (!m.title || !Array.isArray(m.steps) || m.steps.length < 3 || m.steps.length > 5 || !m.answer) throw new Error('邏輯圖 JSON 格式不對');
  for (const s of m.steps) if (!s.head || !s.fact) throw new Error('邏輯圖步驟缺內容');
  const { polish } = require('./watch');  // 大陸用語換台灣用語（智能→智慧、數據中心→資料中心）
  const strip = s => polish(String(s || '').replace(/。/g, '')).trim();
  m.question = strip(m.question); m.kicker = strip(m.kicker);
  m.steps.forEach(s => { s.num = strip(s.num).slice(0, 8); s.num_note = strip(s.num_note); s.tag = strip(s.tag).slice(0, 4); });
  m.title = strip(m.title).replace(/[？?！!]/g, ''); m.answer = strip(m.answer); m.watch = strip(m.watch);
  m.steps.forEach(s => { s.head = strip(s.head); s.fact = strip(s.fact); });
  return m;
}

module.exports = { MAP_PROMPT, html, render, parse };

if (require.main === module) {
  (async () => {
    const [notesFile, out, channel = '滢洁投資圈', title = ''] = process.argv.slice(2);
    const { notes } = JSON.parse(fs.readFileSync(notesFile, 'utf8'));
    const { gemini } = require('./watch');
    const r = await gemini([{ text: MAP_PROMPT({ channel, title }, notes.join('\n\n')) }], { json: true });
    const m = parse(r.text);
    console.log(JSON.stringify(m, null, 1));
    await render(m, channel + (title ? '〈' + title + '〉' : ''), out);
    console.log('畫好了：' + out + '（' + r.model + '）');
  })().catch(e => { console.error(e); process.exit(1); });
}
