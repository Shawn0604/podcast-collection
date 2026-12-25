// 老闆 App〈英文〉的每日推薦（使用者 2026-12-22：「給我一些我喜歡看的深度英文對談，但關鍵是我要很喜歡」「我只需要你推薦給我」）
// 12-24 起第一支改成短聽力（使用者：「我是想要學習聽力，尤其是 5 分鐘左右」「勵志影片跟一些名人訪談」「依據我的喜好，讓我願意去聽有深度的英文聽力」）
// 12-26 起每支只聽最值得聽的 1 分鐘（使用者：「我希望是大概1分鐘左右的英文聽力 然後不要有中文翻譯」「就是漸進」），段落在 listen.json 的 one，整理好的先排；要多長由頁面照成績決定（site/admin/boss/learn.js 的 level）
//   短的：data/english/listen.json 照順序一天一支，不用 AI 挑；按過的喜歡和不對味會調整類別先後；換一支馬上有下一支；片單快用完會從 channels.json 的 short 頻道補
//   長的：下面這套，放在「想聽久一點」，挑不出來不影響短的
// 長的流程：data/english/channels.json 的頻道 → YouTube RSS 近 30 天的影片（跳過 Shorts、太短的）
//       → Gemini 照使用者口味＋按過的「喜歡／不對味」挑 4 支，寫中文標題、一句為什麼會喜歡、從哪一段開始聽
//       → state/english.json 的 picks：前三支是短的（第一支是今天），後面 long: true 是長的（後台 GET /admin/api/english 讀它）
//   node tool/english.js                換今天的短聽力（english.yml 排程）
//   node tool/english.js long           挑「想聽久一點」的 3 支
//   node tool/english.js fb VIDEO 1|-1|0   記下喜歡（1）、不對味（-1）、取消（0）；不對味就重挑今天這段
// 需要：GEMINI_API_KEY。沒有讀者資料，只有公開的 YouTube 影片
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/english/channels.json'), 'utf8'));
const STATE = path.join(ROOT, 'state/english.json');
const LISTEN = path.join(ROOT, 'data/english/listen.json');
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'];  // 和 tool/watch.js 同一組，免費版忙線就換下一個
const MIN_MIN = 20;        // 短於 20 分鐘不算深度對談
const MAX_AGE_DAYS = 30;
const SHORT = [150, 540];  // 短聽力的長度（秒）
const REFILL = 7;          // 片單剩不到一週就補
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
  for (let round = 0; round < 2; round++) {  // 忙線就直接換下一個模型，全部都忙才等一分鐘再一輪
    if (round) await sleep(65e3);
    for (const model of MODELS) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { thinkingConfig: { thinkingLevel: 'low' }, responseMimeType: 'application/json' } }),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const txt = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim();
        if (txt) return txt;
        errs.push(model + ' 沒有回答'); continue;
      }
      errs.push(model + ' ' + r.status + ' ' + String((j.error || {}).message || '').slice(0, 120));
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

請挑出最適合的 3 支，依推薦順序排列。挑選原則：
- 主題要讓他有共鳴又學到新東西：公司崛起的關鍵決策、產業結構、投資判斷、科技趨勢、球隊與球員的故事都好
- 盡量來自不同節目、不同類別，不要同一型
- 不挑新聞快報、精華剪輯、直播回放、純閒聊

每支輸出：
- id：候選影片的 id，原封不動
- zh：中文標題，12–22 字，講清楚這集在聊什麼，不要照翻英文標題，不要用問號騙點擊
- why：一句話說為什麼他會喜歡，25–45 字，要具體說會聽到什麼（人物、公司、轉折），連到他的興趣；白話、不要句號、不要「這集」「本集」開頭、不要誇飾、不要編造說明裡沒有的事
- start：從第幾秒開始聽最精彩。說明裡有章節時間就挑最符合他口味的那一章的開始秒數；沒有章節就填 0
- seg：從 start 開始建議聽幾分鐘（15–40 的整數）；不知道就填 30

只輸出 JSON：{"picks":[{"id":"","zh":"","why":"","start":0,"seg":30}]}`;

// ===== 短聽力 =====
// 口音不標準的（ac.ok 是 false，english_notes.js 聽過）不排；照片單順序；喜歡過的類別往前、不對味的往後；盡量不要和昨天同一類
function order(talks, st, today) {
  const fb = st.feedback || {}, shown = (st.shown || []).filter(s => s.date !== today || (fb[s.id] || {}).v < 0), seen = new Set(shown.map(s => s.id)), score = {};
  for (const f of Object.values(fb)) if (f.tag) score[f.tag] = Math.max(-2, Math.min(2, (score[f.tag] || 0) + f.v));
  const by = new Map(talks.map(t => [t.id, t])), last = shown.map(s => by.get(s.id)).filter(Boolean).pop(), out = [];
  const left = talks.map((t, i) => ({ t, r: i - 4 * (score[t.tag] || 0) })).filter(x => !seen.has(x.t.id) && !(x.t.ac && !x.t.ac.ok) && !((fb[x.t.id] || {}).v < 0));
  for (let prev = last && last.tag; left.length;) { left.sort((a, b) => (a.r + (a.t.tag === prev ? 2.5 : 0)) - (b.r + (b.t.tag === prev ? 2.5 : 0))); const x = left.shift(); out.push(x.t); prev = x.t.tag; }
  return out;
}
const toPick = t => Object.assign({ id: t.id, channel: t.channel, tag: t.tag, title: t.title, minutes: null, zh: t.zh, why: t.why || '', start: t.one ? t.one.s : 0, seg: Math.max(1, Math.round((t.one ? t.one.e[0] - t.one.s : t.sec) / 60)), sec: t.sec }, t.one ? { one: t.one } : {});
const ready = q => q.filter(t => t.one).concat(q.filter(t => !t.one));  // 還沒整理好 1 分鐘的排後面
function setShort(st) {
  const today = melDate(), q = ready(order(JSON.parse(fs.readFileSync(LISTEN, 'utf8')).talks, st, today));
  if (!q.length) return 0;
  const cur = (st.shown || []).find(s => s.date === today), i = cur ? q.findIndex(t => t.id === cur.id) : -1; if (i > 0) q.unshift(q.splice(i, 1)[0]);  // 同一天重跑不換片
  st.picks = q.slice(0, 3).map(toPick).concat((st.picks || []).filter(p => p.long));
  st.date = today;
  st.shown = (st.shown || []).filter(s => s.date !== today || ((st.feedback || {})[s.id] || {}).v < 0).concat({ id: q[0].id, date: today }).slice(-400);
  console.log('今天 ' + q[0].channel + '〈' + q[0].zh + '〉，片單還有 ' + (q.length - 1) + ' 支');
  return q.length;
}
const FILL_PROMPT = (cands, liked) => `你替一位聽眾挑短的英文聽力影片，目標是他真的想聽、聽完有收穫
聽眾：${CFG.profile}
他喜歡過：${liked.join('；') || '（還沒有）'}
候選（JSON）：${JSON.stringify(cands)}
挑出最多 8 支，要有深度、有故事或有觀點，講者要真的在說話，而且是標準好懂的口音（標準美式、英式、澳洲都可以），看得出來講者有明顯外國腔或很重的地方腔就不要。公司怎麼賺錢、怎麼起來的故事優先。不要新聞快報、表演、健康偏方、政治口水、商品廣告
每支輸出 id（原封不動）、zh（中文標題 10–22 字，只寫看得出來的內容，不要誇張、不要句號）、tag（從這些選一個：公司故事、財經、科技、NBA、勵志、人生、心態、自律、職場、決策、人物）
只輸出 JSON：{"picks":[{"id":"","zh":"","tag":""}]}`;
async function refill(st) {
  const f = JSON.parse(fs.readFileSync(LISTEN, 'utf8')), have = new Set(f.talks.map(t => t.id)), c = (await candidates(st, CFG.short, SHORT)).filter(v => v.sec && !have.has(v.id));
  if (!c.length) return console.log('補片單：沒有新的候選');
  const liked = Object.values(st.feedback || {}).filter(x => x.v > 0).map(x => x.channel + '〈' + x.title + '〉').slice(-15), by = new Map(c.map(v => [v.id, v]));
  const j = JSON.parse(await gemini(FILL_PROMPT(c.map(v => ({ id: v.id, channel: v.channel, title: v.title, minutes: Math.round(v.sec / 60), desc: v.desc.slice(0, 400) })), liked)));
  const add = (j.picks || []).filter(p => by.has(p.id) && p.zh && p.tag).slice(0, 8).map(p => { const v = by.get(p.id); return { id: v.id, channel: v.channel, tag: String(p.tag).slice(0, 8), title: v.title.slice(0, 110), sec: v.sec, zh: String(p.zh).replace(/[。．]/g, '').slice(0, 40) }; });
  f.talks.push(...add); fs.writeFileSync(LISTEN, JSON.stringify(f, null, 1) + '\n');
  console.log('補片單 ' + add.length + ' 支');
}

async function candidates(st, channels, len) {
  const seen = new Set((st.shown || []).map(s => s.id).concat(Object.keys(st.feedback || {})));
  const since = Date.now() - MAX_AGE_DAYS * 864e5;
  const all = [];
  for (const ch of channels || CFG.channels) {
    const vs = (await feed(ch)).filter(v => v.id && !v.short && !seen.has(v.id) && Date.parse(v.published) > since);
    all.push(...vs.slice(0, 6));
    await sleep(800);
  }
  const out = [];
  for (const v of all) {
    v.sec = await seconds(v.id);
    if (len ? !(v.sec >= len[0] && v.sec <= len[1]) : v.sec != null && v.sec < MIN_MIN * 60) continue;
    out.push(v);
    await sleep(400);
  }
  return out;
}

async function pickLong(st) {
  const cands = await candidates(st);
  console.log('候選 ' + cands.length + ' 支');
  if (!cands.length) throw new Error('沒有候選影片（RSS 都讀不到，或近 30 天的都推過了）');
  const fb = Object.entries(st.feedback || {}).filter(([, f]) => f.v).sort((a, b) => a[1].at < b[1].at ? 1 : -1).slice(0, 30).map(([, f]) => f);
  const brief = cands.map(v => ({ id: v.id, channel: v.channel, tag: v.tag, title: v.title, minutes: v.sec ? Math.round(v.sec / 60) : null, published: v.published.slice(0, 10), desc: v.desc.slice(0, 1500) }));
  const j = JSON.parse(await gemini(PICK_PROMPT(brief, fb)));
  const by = new Map(cands.map(v => [v.id, v]));
  const picks = (j.picks || []).filter(p => by.has(p.id)).slice(0, 3).map(p => {
    const v = by.get(p.id), start = Math.max(0, Math.round(Number(p.start) || 0));
    return { long: true, id: v.id, channel: v.channel, tag: v.tag, title: v.title, published: v.published, minutes: v.sec ? Math.round(v.sec / 60) : null,
      zh: String(p.zh || '').replace(/[。．]$/, '').slice(0, 40), why: String(p.why || '').replace(/[。．]/g, '，').replace(/，$/, '').slice(0, 80),
      start: v.sec && start >= v.sec ? 0 : start, seg: Math.min(60, Math.max(10, Math.round(Number(p.seg) || 30))) };
  });
  if (!picks.length) throw new Error('Gemini 沒有挑出能用的影片');
  st.picks = (st.picks || []).filter(p => !p.long && p.sec).concat(picks);
  picks.forEach(p => console.log('　想聽久一點 ' + p.channel + '〈' + p.title + '〉→ ' + p.zh));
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
    // 不對味：拿掉，今天這支就換片單的下一支（喜歡就只記下，之後排順序參考）
    if (val < 0) { st.picks = (st.picks || []).filter(x => x.id !== id); st.phrases = (st.phrases || []).filter(x => x.id !== id); setShort(st); }
    save(st);
    return;
  }
  // 長的要等 Gemini，另外跑，不要拖到今天這支
  if (cmd === 'long') { await pickLong(st).catch(e => console.log('::warning::長的沒有挑出來，沿用昨天的：' + e.message.slice(0, 200))); return save(st); }
  let left = setShort(st);
  save(st);  // 今天這支先存好，後面失敗也不影響
  if (left < REFILL) { await refill(st).catch(e => console.log('::warning::片單沒有補到：' + e.message.slice(0, 200))); left = left || setShort(st); }
  if (!left) throw new Error('片單用完了，也補不到');
  save(st);
}

module.exports = { order, toPick, ready, melDate };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
