// 老闆 App〈英文〉的每日推薦（使用者 2026-12-22：「給我一些我喜歡看的深度英文對談，但關鍵是我要很喜歡」「我只需要你推薦給我」）
// 流程：data/english/channels.json 的頻道 → YouTube RSS 近 30 天的影片（跳過 Shorts、太短的）
//       → Gemini 照使用者口味＋按過的「喜歡／不對味」挑 4 支，寫中文標題、一句為什麼會喜歡、從哪一段開始聽
//       → state/english.json（後台 GET /admin/api/english 讀它，老闆 App 顯示第一支當今天這段）
//   node tool/english.js                每天挑一次（english.yml 排程）
//   node tool/english.js fb VIDEO 1|-1|0   記下喜歡（1）、不對味（-1）、取消（0）；不對味就重挑今天這段
// 需要：GEMINI_API_KEY。沒有讀者資料，只有公開的 YouTube 影片
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/english/channels.json'), 'utf8'));
const STATE = path.join(ROOT, 'state/english.json');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 和 tool/watch.js 同一組，免費版忙線就換下一個
const MIN_MIN = 20;        // 短於 20 分鐘不算深度對談
const MAX_AGE_DAYS = 30;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const melDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(d);

function load() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return { picks: [], shown: [], feedback: {} }; }
}
function save(st) {
  st.updated = new Date().toISOString();
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
}

// ===== YouTube =====
const unxml = s => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
async function feed(ch) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.id).catch(() => null);
    if (r && r.ok) {
      const xml = await r.text();
      return xml.split('<entry>').slice(1).map(e => {
        const g = re => (re.exec(e) || [])[1] || '';
        const link = g(/<link rel="alternate" href="([^"]+)"/);
        return { id: g(/<yt:videoId>(.*?)<\/yt:videoId>/), title: unxml(g(/<title>([\s\S]*?)<\/title>/)), published: g(/<published>(.*?)<\/published>/),
          desc: unxml(g(/<media:description>([\s\S]*?)<\/media:description>/)), short: /\/shorts\//.test(link) || /#shorts/i.test(e), channel: ch.name, tag: ch.tag };
      });
    }
    await sleep(3000 * (i + 1));
  }
  console.log('讀不到 ' + ch.name + ' 的 RSS');
  return [];
}
// 影片長度：RSS 沒有，從影片頁讀 lengthSeconds（讀不到就當不知道，交給 Gemini 從說明判斷）
async function seconds(id) {
  const r = await fetch('https://www.youtube.com/watch?v=' + id, { headers: { 'Accept-Language': 'en', 'User-Agent': 'Mozilla/5.0' } }).catch(() => null);
  if (!r || !r.ok) return null;
  const m = /"lengthSeconds":"(\d+)"/.exec(await r.text());
  return m ? Number(m[1]) : null;
}

// ===== Gemini（和 tool/watch.js 同一套換模型、重試）=====
async function gemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('沒有 GEMINI_API_KEY');
  const errs = [];
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { thinkingConfig: { thinkingLevel: 'low' }, responseMimeType: 'application/json' } }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const txt = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim();
        if (txt) return txt;
        errs.push(model + ' 沒有回答'); break;
      }
      errs.push(model + ' ' + r.status + ' ' + String((j.error || {}).message || '').slice(0, 120));
      if (r.status === 429) { await sleep(65e3); continue; }
      if (r.status === 503 || r.status === 500) { await sleep(15e3 * (attempt + 1)); continue; }
      break;
    }
  }
  throw new Error(errs.join('；'));
}

const PICK_PROMPT = (cands, fb) => `你是一位很懂使用者口味的節目編輯，每天替他挑一段英文深度對談，目標是讓他「很喜歡、會想聽完」，順便練英文聽力
使用者：${CFG.profile}

他按過的回饋（最重要的依據，喜歡的多挑同類，不對味的避開同類題材和節目）：
${fb.length ? fb.map(f => (f.v > 0 ? '喜歡' : '不對味') + '：' + f.channel + '〈' + f.title + '〉').join('\n') : '（還沒有）'}

候選影片（JSON，desc 是影片說明的開頭，可能有章節時間）：
${JSON.stringify(cands)}

請挑出最適合的 4 支，依推薦順序排列，第一支是今天最推的。挑選原則：
- 主題要讓他有共鳴又學到新東西：公司崛起的關鍵決策、產業結構、投資判斷、科技趨勢、球隊與球員的故事都好
- 四支盡量來自不同節目、不同類別，不要四支同一型
- 不挑新聞快報、精華剪輯、直播回放、純閒聊

每支輸出：
- id：候選影片的 id，原封不動
- zh：中文標題，12–22 字，講清楚這集在聊什麼，不要照翻英文標題，不要用問號騙點擊
- why：一句話說為什麼他會喜歡，25–45 字，要具體說會聽到什麼（人物、公司、轉折），連到他的興趣；白話、不要句號、不要「這集」「本集」開頭、不要誇飾、不要編造說明裡沒有的事
- start：從第幾秒開始聽最精彩。說明裡有章節時間就挑最符合他口味的那一章的開始秒數；沒有章節就填 0
- seg：從 start 開始建議聽幾分鐘（15–40 的整數）；不知道就填 30

只輸出 JSON：{"picks":[{"id":"","zh":"","why":"","start":0,"seg":30}]}`;

async function candidates(st) {
  const seen = new Set((st.shown || []).map(s => s.id).concat(Object.keys(st.feedback || {})));
  const since = Date.now() - MAX_AGE_DAYS * 864e5;
  const all = [];
  for (const ch of CFG.channels) {
    const vs = (await feed(ch)).filter(v => v.id && !v.short && !seen.has(v.id) && Date.parse(v.published) > since);
    all.push(...vs.slice(0, 6));
    await sleep(800);
  }
  const out = [];
  for (const v of all) {
    v.sec = await seconds(v.id);
    if (v.sec != null && v.sec < MIN_MIN * 60) continue;
    out.push(v);
    await sleep(400);
  }
  return out;
}

async function pick(st) {
  const cands = await candidates(st);
  console.log('候選 ' + cands.length + ' 支');
  if (!cands.length) throw new Error('沒有候選影片（RSS 都讀不到，或近 30 天的都推過了）');
  const fb = Object.entries(st.feedback || {}).filter(([, f]) => f.v).sort((a, b) => a[1].at < b[1].at ? 1 : -1).slice(0, 30).map(([, f]) => f);
  const brief = cands.map(v => ({ id: v.id, channel: v.channel, tag: v.tag, title: v.title, minutes: v.sec ? Math.round(v.sec / 60) : null, published: v.published.slice(0, 10), desc: v.desc.slice(0, 1500) }));
  const j = JSON.parse(await gemini(PICK_PROMPT(brief, fb)));
  const by = new Map(cands.map(v => [v.id, v]));
  const picks = (j.picks || []).filter(p => by.has(p.id)).slice(0, 4).map(p => {
    const v = by.get(p.id), start = Math.max(0, Math.round(Number(p.start) || 0));
    return { id: v.id, channel: v.channel, tag: v.tag, title: v.title, published: v.published, minutes: v.sec ? Math.round(v.sec / 60) : null,
      zh: String(p.zh || '').replace(/[。．]$/, '').slice(0, 40), why: String(p.why || '').replace(/[。．]/g, '，').replace(/，$/, '').slice(0, 80),
      start: v.sec && start >= v.sec ? 0 : start, seg: Math.min(60, Math.max(10, Math.round(Number(p.seg) || 30))) };
  });
  if (!picks.length) throw new Error('Gemini 沒有挑出能用的影片');
  st.picks = picks;
  st.date = melDate();
  st.shown = (st.shown || []).concat({ id: picks[0].id, date: st.date }).slice(-200);
  picks.forEach((p, i) => console.log((i ? '　接下來 ' : '今天 ') + p.channel + '〈' + p.title + '〉→ ' + p.zh));
}

async function main() {
  const [cmd, id, v] = process.argv.slice(2);
  const st = load();
  st.feedback = st.feedback || {};
  if (cmd === 'fb') {
    const val = Number(v);
    if (!id || ![1, -1, 0].includes(val)) throw new Error('用法：node tool/english.js fb VIDEO 1|-1|0');
    const p = (st.picks || []).find(x => x.id === id) || st.feedback[id] || {};
    if (val) st.feedback[id] = { v: val, at: new Date().toISOString(), channel: p.channel || '', title: p.title || '', tag: p.tag || '' };
    else delete st.feedback[id];
    console.log((val > 0 ? '喜歡' : val < 0 ? '不對味' : '取消') + '：' + (p.title || id));
    // 不對味的是今天這段：馬上換一支（喜歡就只記下，明天挑的時候參考）
    if (val < 0 && st.picks && st.picks[0] && st.picks[0].id === id) await pick(st);
    else if (val < 0) st.picks = (st.picks || []).filter(x => x.id !== id);
    save(st);
    return;
  }
  await pick(st);
  save(st);
}

main().catch(e => { console.error(e.message); process.exit(1); });
