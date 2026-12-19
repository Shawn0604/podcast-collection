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
  "title": "圖的標題，14 字以內，直述句點出反差或結論，不要問句",
  "question": "這張圖回答的問題，20 字以內，問句",
  "steps": [
    { "head": "這一步的結論，12 字以內", "fact": "支撐它的證據，28 字以內，保留具體數字和公司", "num": "fact 裡最關鍵的那個數字（例：80%、493 家、2 年），沒有就空字串" }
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
- 畫好後自己檢查：只讀 4 個 head 和 link，應該就能講出完整的故事
- 繁體中文、台灣用語（晶片、軟體、網路、資料中心）；數字用阿拉伯數字；不要用「。」
- 只用筆記裡有的事實，筆記沒寫的不要補；講者的推測要寫成「預估」「他認為」
- 不要建議讀者買賣任何股票

筆記：
${notes}`;

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// fact 裡的關鍵數字用硃砂色
const mark = (fact, num) => num && fact.includes(num) ? esc(fact).replace(esc(num), '<b>' + esc(num) + '</b>') : esc(fact);

function html(m, source) {
  const steps = m.steps.map((s, i) => `
    ${i ? `<div class="link"><span>${esc((m.link || [])[i - 1] || '所以')}</span></div>` : ''}
    <div class="step"><div class="no">${i + 1}</div><div><h3>${esc(s.head)}</h3><p>${mark(s.fact, s.num)}</p></div></div>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1080px;height:1350px;background:#f6f1e7;color:#1c1a17;font-family:"Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif;padding:64px 80px 56px;display:flex;flex-direction:column}
  .top{display:flex;justify-content:space-between;align-items:center;font-size:24px;letter-spacing:.3em;color:#5b554c;padding-bottom:16px;border-bottom:1.5px solid #1c1a17}
  .seal{width:64px;height:64px;background:#8f2318;color:#f6f1e7;border:3px double #f6f1e7;outline:3px solid #8f2318;display:grid;grid-template-columns:1fr 1fr;font-size:24px;font-weight:900;line-height:1;place-items:center;letter-spacing:0;padding:4px;direction:rtl}
  h1{font-size:68px;font-weight:900;line-height:1.25;margin:40px 0 14px;letter-spacing:.02em}
  .q{font-size:30px;color:#5b554c;padding-bottom:32px;border-bottom:4px double #1c1a17;margin-bottom:34px}
  body>*{flex:none}
  .steps{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center}
  .step{display:flex;gap:28px;align-items:flex-start;background:#fffdf8;border:1.5px solid #d9cfbd;padding:24px 30px}
  .no{flex:none;width:52px;height:52px;border:2px solid #8f2318;color:#8f2318;font-size:30px;font-weight:900;display:grid;place-items:center;margin-top:2px}
  h3{font-size:38px;font-weight:900;line-height:1.3;margin-bottom:6px}
  p{font-size:28px;line-height:1.5;color:#3d3832}
  p b{color:#8f2318;font-weight:900}
  .link{height:58px;display:flex;align-items:center;padding-left:56px;position:relative}
  .link:before{content:"";position:absolute;left:56px;top:6px;bottom:6px;border-left:2px solid #8f2318}
  .link:after{content:"";position:absolute;left:50px;bottom:4px;border:7px solid transparent;border-top:9px solid #8f2318;border-bottom:0}
  .link span{margin-left:30px;font-size:24px;color:#8f2318;letter-spacing:.15em}
  .ans{margin-top:34px;background:#1c1a17;color:#f6f1e7;padding:26px 32px;font-size:34px;font-weight:900;line-height:1.45}
  .watch{margin-top:18px;font-size:27px;color:#3d3832;line-height:1.5}
  .watch em{font-style:normal;color:#8f2318;font-weight:900;margin-right:12px}
  .src{margin-top:auto;padding-top:22px;font-size:21px;color:#8a8275;border-top:1.5px solid #1c1a17;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style></head><body>
  <div class="top"><span>一 張 圖 看 懂</span><div class="seal"><span>早</span><span>日</span><span>晨</span><span>報</span></div></div>
  <h1>${esc(m.title)}</h1>
  <div class="q">${esc(m.question)}</div>
  <div class="steps">${steps}</div>
  <div class="ans">${esc(m.answer)}</div>
  <div class="watch"><em>接下來看</em>${esc(m.watch)}</div>
  <div class="src">資料來源：${esc(source)}</div>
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
      await p.evaluate(k => { document.querySelectorAll('h3,p,h1,.ans,.watch').forEach(e => e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k + 'px'); }, 0.94);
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
  m.question = strip(m.question);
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
