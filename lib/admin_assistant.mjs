// 後台右下角的「助手」（使用者 2026-12-24：「這個後臺可以配一個助手嗎」）：每一格共用，只有擁有者能用
// 和 Telegram 的 AI 助理同一個大腦（lib/assistant_chat.mjs，Gemini 免費金鑰），多了早晨日報、求職、今天的英文三份資料。
// 會改變東西的只放確認按鈕，按了才做；要改程式的交給 Claude（一樣按了才交，在 Telegram 回覆）。見 docs/admin.md〈後台的助手〉
// 讀資料、做事的函式由 functions/admin/api 傳進來（tool/test_admin_assistant.mjs 測）
import * as AI from './assistant_chat.mjs';
import rules from '../site/admin/rules.js';  // 最近 7 天的算法，每一格和助手說的數字才會一樣
import job from '../site/admin/boss/job.js';  // 〈總覽〉求職的算法，兩邊數字才會一樣

export const DAY_LIMIT = 80;  // 免費額度和影片整理、留言建議共用，一天最多問幾次
const NOARGS = { type: 'object', properties: {} };
// 後台的回答要快：先用幾乎不忙線的 flash-lite（2026-12-24 正式站實測，3.8-flash 先試會白等 6 秒）
export const MODELS = ['gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash'];
export const GOALS = { views: 20000, supply: 7 };  // 每週目標，和〈總覽〉boss/index.html 的 GOALS 一樣（求職 2026-12-24 起看有沒有回覆，不看投幾封）
export const MORE_TOOLS = [
  ['goals_progress', '每週目標的進度，和〈總覽〉顯示的同一個算法：早上五分鐘觀看、早晨日報各做了多少、還差多少，求職有沒有回覆和這週的建議。問整體、哪裡落後、先做什麼、觀看總數，一律用這份的數字'],
  ['supply_status', '〈早晨日報〉：網站上的文章（標題、開頭、上線時間）、排好還沒上線的、追蹤頻道最近的影片和處理狀態（整理失敗、排隊中）'],
  ['job_stats', '〈求職進度〉的數字：總共、有回覆、等待中、未錄取各幾封，投到哪一類、等了多久、這週的建議和根據。沒有公司名稱'],
  ['english_pick', '〈英文聽力〉今天推薦的深度英文對談：標題、頻道、推薦原因、聽幾分鐘'],
  ['aud_rate', '〈匯率〉1 澳幣要付多少台幣：國泰、中信、玉山現在的即期賣出價，和 30 天、90 天、一年平均比是貴還是便宜。只講數字，不要建議該不該換、也不要預測'],
].map(([name, description]) => ({ name, description, parameters: NOARGS }));
// 回答下面寫「查了什麼」用的名稱
export const TOOL_NAME = { next_posts: '發文時間表', quota_usage: '額度', daily_issue: '今天的日報', motivation: '勵志重點', weather: '墨爾本天氣', goals_progress: '每週目標', today_status: '今天的進度', yesterday_report: '昨天的日報', growth_stats: '訂閱成長', subscribers: '訂閱人數', shorts_performance: '短影音成效', reader_feedback: '讀者意見', research: '成長研究',
  learning: '學習紀錄', weekly_report: '週報', automation_runs: '自動排程', supply_status: '早晨日報', job_stats: '求職', english_pick: '今天的英文', aud_rate: '澳幣匯率' };
// 答完下面放的下一步（2026-12-25 使用者：「問完他下面還會有一些選單讓我選」「參考金融銀行的 AI 客服」）
// 用查了哪份資料決定，不讓模型自己編：每一題都要有資料能答。[看哪一頁, 網址, 接著問]
export const NEXT = {
  today_status: ['今天的流程', '/admin/#today', ['下一支影片幾點發', '昨天的成績怎麼樣', '這週哪條線落後，先做哪個']],
  next_posts: ['發文時間表', '/admin/#schedule', ['今天的都發出去了嗎', '這週哪支影片最好，為什麼', '今天的日報重點是什麼']],
  yesterday_report: ['每日紀錄', '/admin/#log', ['這週數據和上週比怎麼樣', '讀者最近說了什麼', '下一支影片幾點發']],
  goals_progress: ['總覽首頁', '/admin/boss/', ['為什麼會落後', '這週數據和上週比怎麼樣', '接下來要上線哪幾篇']],
  growth_stats: ['訂閱人數', '/admin/#growth', ['最近的訂閱從哪裡來', '這週哪支影片最好，為什麼', '讀者最近說了什麼']],
  subscribers: ['訂閱者', '/admin/#subs', ['最近的訂閱從哪裡來', '讀者最近說了什麼', '這週數據和上週比怎麼樣']],
  shorts_performance: ['影片', '/admin/#videos', ['哪個平台的觀看最多', '目前在測什麼，有結果了嗎', '下一支影片幾點發']],
  reader_feedback: ['讀者意見', '/admin/#feedback', ['最近的訂閱從哪裡來', '研究最近有什麼新發現', '今天的日報重點是什麼']],
  research: ['研究員', '/admin/#researcher', ['有沒有在等我決定的', '這週數據和上週比怎麼樣', '目前在測什麼，有結果了嗎']],
  learning: ['研究員', '/admin/#researcher', ['有沒有在等我決定的', '這週哪支影片最好，為什麼', '研究最近有什麼新發現']],
  weekly_report: ['研究員', '/admin/#researcher', ['有沒有在等我決定的', '這週哪條線落後，先做哪個', '讀者最近說了什麼']],
  automation_runs: ['日曆', '/admin/boss/#today', ['今天的都發出去了嗎', '下一支影片幾點發', '現在哪些額度快滿了']],
  quota_usage: ['額度', '/admin/#quota', ['滿了會影響什麼', '什麼時候重置', '今天的都發出去了嗎']],
  daily_issue: ['今日重點', '/admin/boss/#go', ['最近的文章在講什麼', '讀者最近說了什麼', '今天推薦我聽哪一支英文，為什麼']],
  supply_status: ['早晨日報', '/admin/#mhome', ['最近的文章在講什麼', '有沒有整理失敗的影片', '這週還差幾篇到目標']],
  job_stats: ['求職', '/admin/boss/#job', ['哪一類投最多', '等最久的等幾天了', '這週哪條線落後，先做哪個']],
  english_pick: ['英文聽力', '/admin/boss/#en', ['給我一個關於專注的重點', '今天的日報重點是什麼', '這週哪條線落後，先做哪個']],
  aud_rate: ['匯率', '/admin/boss/#fx', ['現在狀況怎麼樣，有沒有要我處理的', '墨爾本明天天氣', '今天推薦我聽哪一支英文，為什麼']],
  motivation: ['勵志影片', '/admin/boss/#mo', ['給我一個關於自律的重點', '給我一個關於財富的重點', '今天推薦我聽哪一支英文，為什麼']],
  weather: ['', '', ['現在狀況怎麼樣，有沒有要我處理的', '今天的日報重點是什麼', '今天推薦我聽哪一支英文，為什麼']],
};
const BAD = /失敗|沒發出去|沒有發出去|沒有成功|沒寄出|還沒收到/, NOBAD = /(沒有|無|0 ?項|0 ?件)[^\n，]{0,14}(失敗|錯誤|問題)/;
const ANY = ['這週數據和上週比怎麼樣', '這週哪條線落後，先做哪個', '今天推薦我聽哪一支英文，為什麼', '最近的文章在講什麼', '求職現在怎麼樣', '現在哪些額度快滿了'];
// used：查了哪些（工具名）；asked：這段對話問過的，不再放
export function nextSteps(used, text, asked) {
  const T = used.map(n => NEXT[n]).filter(Boolean), had = new Set((asked || []).map(x => String(x).trim())), q = [];
  if (used.some(n => /^(today_status|next_posts|yesterday_report|automation_runs)$/.test(n)) && BAD.test(text) && !NOBAD.test(text)) q.push('失敗的可以補發嗎');
  for (let i = 0; i < 3; i++) T.forEach(t => q.push(t[2][i]));  // 查了兩份就輪流放
  if (!T.length) q.push(...NEXT.weather[2]);
  q.push(...ANY);  // 問過幾題以後同一組會用完，補到三個（2026-12-25 正式站問到第六題只剩一個）
  return { next: [...new Set(q)].filter(x => x && !had.has(x)).slice(0, 3), go: T.filter(t => t[1]).slice(0, 1).map(t => ({ t: t[0], u: t[1] })) };
}
// 「一切正常」講了等於沒講，模型還是偶爾會寫；括號後面的空格也順手拿掉
export const plain = s => String(s || '').replace(/(?:目前|現在|今天)?(?:的)?(?:各項|所有|全部)(?:工作|排程|項目)(?:目前)?(?:都|皆|均)?(?:執行|運作)?(?:順利|正常)(?:執行|運作)?[，,、；]\s*/g, '').replace(/[，,、；]?\s*(?:目前|現在)?(?:都|全部)?一切(?:都)?(?:正常|順利)(?:運作|執行)?/g, '').replace(/）\s+(?=[，、])/g, '）').replace(/^\s*・\s*$/gm, '').replace(/\n{2,}(?=・)/g, '\n').trim();
const VIEW = { all: '總覽（每條線的進度、今日重點、日曆）', job: '求職（進度、等回覆、投遞紀錄）', en: '聽力（每天一支英文短聽力、複習、更多可以聽的）', fx: '匯率（1 澳幣要付多少台幣，現在算貴還是便宜）', mo: '勵志（抖音收藏影片整理出來能照做的重點）', five: '早上五分鐘（發文、影片、成果、訂閱者）', morning: '早晨日報（文章、排程、追蹤頻道）' };

// 兩邊的時間都先算好，不讓模型自己換算
const at = (t, z) => new Intl.DateTimeFormat('sv-SE', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
const tpe = iso => { const t = Date.parse(iso); return t ? '墨爾本 ' + at(t, 'Australia/Melbourne') + '（台北 ' + at(t, 'Asia/Taipei') + '）' : ''; };
const STATE = { published: '已上線', scheduled: '已排程', draft: '只有草稿', waiting: '等下次檢查', retry: '重試中', failed: '失敗', skip: '跳過', before: '舊片不補', backlog: '排隊補寫' };
export const supplyView = m => ({ total: m.total, posts: (m.posts || []).slice(0, 8).map(p => ({ title: p.head, lead: p.lead, channel: p.channel, at: tpe(p.at) })),
  scheduled: (m.scheduled || []).slice(0, 8).map(p => ({ title: p.head, channel: p.channel, at: tpe(p.at), late: p.late })),
  films: m.films ? { page: '早晨日報（Facebook 粉專和 YouTube 頻道，一天一支動畫；Facebook 先發，幾小時內再傳上 YouTube）', sent: m.films.now.slice(0, 8).map(x => ({ title: x.head, at: tpe(x.at), state: x.state === 'posted' ? '已發出' : x.state === 'off' ? '不發' : '已排好', youtube: x.yt ? '已上' : '還沒上' })), next: m.films.next.slice(0, 8).map(x => ({ title: x.head, at: tpe(x.at), state: x.state === 'ready' ? '做好了' : '還在做' })), waiting: m.films.todo } : undefined,
  channels: (m.channels || []).map(c => ({ name: c.name, videos: (c.videos || []).filter(v => v.state !== 'short').map(v => ({ title: v.title, published: tpe(v.published), state: STATE[v.state] || v.state, why: v.why || undefined })) })), errors: m.errors });
// 公司、職位不送給 Gemini（免費版 Google 可能拿對話改進產品），只給數字
const jobM = c => { const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Melbourne' }).format(new Date()); return job.jobModel(c, today, Object.fromEntries((((c || {}).app || {}).drop || []).map(k => [k, 1]))); };
const adv = m => ({ title: m.advice.title, why: m.advice.key === 'reply' ? undefined : m.advice.why.filter(x => x !== m.advice.own) });  // 有回覆時 why 是公司名稱、own 是職位名稱，不送
export function jobView(c) {
  if (!c || c.ok === false) return { error: (c && c.msg) || '讀不到' };
  const by = {}; (c.rows || []).forEach(r => { const s = String(r.status || '沒寫'); by[s] = (by[s] || 0) + 1; });
  const m = jobM(c); if (!m) return { last7days: c.week, total: c.total, byStatus: by };
  const wd = m.wait.map(r => r.age);
  return { note: 'replied 是公司來找使用者的，不含拒絕信', longestWaitDays: wd.length ? Math.max(...wd) : 0, total: m.total, replied: m.rep.length, waiting: m.wait.length, rejected: m.rej.length, last7days: m.week, previous7days: m.lastWeek, byStatus: by, summary: m.brief,
    byType: m.cats.map(x => ({ type: x.name, total: x.n, rejected: x.no, replied: x.yes })), waitingDays: { '7 天內': m.ages[0], '8–14 天': m.ages[1], '超過 14 天': m.ages[2] }, adviceThisWeek: adv(m) };
}
// 近 7 天的算法在 rules.js（weekViews、weekPosts），和畫面同一個
export function goalsView(reach, m, c, now = Date.now()) {
  const w = rules.weekViews(reach);
  const row = (name, done, goal, unit) => ({ name, done, goal, unit, left: Math.max(0, goal - done), percent: Math.round(done / goal * 100) }), out = [];
  if (reach && reach.posts) out.push({ ...row('早上五分鐘觀看', w.now, GOALS.views, '次'), previous7days: w.prev, compare: rules.vsPrev(w.now, w.prev) });
  if (m && m.posts) out.push(row('早晨日報的文章', rules.weekPosts(m.posts, now), GOALS.supply, '篇'));
  const j = c && jobM(c);
  return { note: '近 7 天，percent 最低的最落後', lines: out.sort((a, b) => a.percent - b.percent), job: j ? { summary: j.brief, waiting: j.wait.length, adviceThisWeek: adv(j) } : undefined };
}
// today_status 照台北的日期算；墨爾本過了午夜、台北還沒過時，那份其實是墨爾本的昨天（2026-12-24 00:58 正式站：今天還沒開始發，卻回「今天都執行完畢」）
export function todayView(d, now = Date.now()) {
  const day = z => new Intl.DateTimeFormat('sv-SE', { timeZone: z }).format(new Date(now)), md = x => Number(x.slice(5, 7)) + '/' + Number(x.slice(8)), tp = day('Asia/Taipei'), me = day('Australia/Melbourne');
  return { date: md(tp), note: tp === me ? '這是今天 ' + md(me) + ' 的進度' : '注意：這是 ' + md(tp) + ' 的進度，對使用者來說是昨天。使用者的今天是 ' + md(me) + '，今天的內容還沒開始發。回答時寫清楚：' + md(me) + ' 還沒開始，' + md(tp) + ' 的結果如何', ...d };
}
export const englishView = e => { const f = (e && e.feedback) || {}, p = ((e && e.picks) || []).find(x => !(f[x.id] < 0)); return p ? { title: p.zh || p.title, channel: p.channel, why: p.why, minutes: p.seg } : { note: '今天還沒有推薦' }; };

export const audView = d => d && d.ok ? { unit: '1 澳幣要付的台幣（即期賣出）', price: d.price, bank: d.bank, at: d.at ? tpe(new Date(d.at).toISOString()) : d.day, level: d.label, why: d.why, banks: d.banks.map(b => ({ name: b.name, sell: b.sell, app: b.app || undefined })), periods: d.per.map(p => ({ days: p.d, average: p.avg, low: p.lo, high: p.hi, diffPercent: p.diff })) } : { error: (d && d.msg) || '讀不到' };

// o：{ text, history, view, key, read, now, fetch, models }
export async function ask(o) {
  const text = String(o.text || '').trim().slice(0, 1000);
  if (!text) return { ok: false, msg: '還沒打字' };
  if (!o.key) return { ok: false, msg: '還沒設定 GEMINI_API_KEY' };
  const history = (Array.isArray(o.history) ? o.history : []).filter(h => h && typeof h.text === 'string' && h.text)
    .slice(-10).map(h => ({ role: h.role === 'model' ? 'model' : 'user', text: AI.scrub(h.text) }));
  const t0 = Date.now(), once = () => AI.answer({ text: AI.scrub(text), history, key: o.key, read: o.read, now: o.now, fetch: o.fetch, models: o.models || MODELS, place: 'admin', moreTools: MORE_TOOLS, extra: [
    '這個網頁和 App 叫「今天」，左上角是當天日期（2026-12-30 以前叫後台，也叫過「我的一天」，使用者說這兩個也是指這裡；你回答時不要再說「後台」）。最上面有七格：總覽（以前叫統整、總部，使用者說這兩個也是指總覽）、早上五分鐘、早晨日報（2026-12-30 以前叫供應鏈分析，講供應鏈也是指這一格；把追蹤頻道的長影片整理成文章，放在 fiveminute.today/supply）、求職、聽力、勵志。使用者現在看的是「' + (VIEW[o.view] || VIEW.all) + '」，問題沒講是哪一格時先當作這一格',
    '每週目標（近 7 天）：早上五分鐘觀看 20000、早晨日報的文章 7 篇。求職不看投幾封，看有沒有回覆，建議照 adviceThisWeek 說，不要叫使用者多投。問整體或「先做什麼」時用 goals_progress，只建議一件最重要的事，講出根據的數字',
    '說「今天」「昨天」以墨爾本的日期為準，工具的 note 有講是哪一天就照它說。不要寫「一切正常」「順利執行完畢」這種每天都一樣的話，直接講日期和實際數字；沒有要處理的就說沒有要你處理的，再補一個具體事實。today_status 的 notice 是知道就好的事，有就各講一句，不要說成要處理。Email 的單位是封、LINE 是則，兩種不要加在一起，合計用工具給的。日期只寫墨爾本的（例如 12/24），不要附台北日期，只有幾點幾分才附台北時間',
    '數字和上週比時寫「上週 X，這週 Y」，沒有明顯差別就說差不多，不要用「大增」這種字',
    '只回答最後這一題，之前的對話只拿來理解「那個」「剛剛」指什麼，沒問到的不要順便講',
    '使用者叫 Shawn，不用每句都叫。畫面很窄，回答盡量短：第一行是一句結論（前面不加「・」），需要才再列最多 3 點，不要重複結論；一句話答得完就只寫一句',
  ] });
  let r = await once();
  // 三個模型都忙線：等 1.5 秒整個再試一次，不用使用者自己按
  if (r.error && !/429|quota/i.test(r.error) && Date.now() - t0 < 15e3) { await new Promise(z => setTimeout(z, o.wait == null ? 1500 : o.wait)); r = await once(); }
  if (r.error) return { ok: false, msg: /429|quota/i.test(r.error) ? '今天的免費額度用完了，明天會恢復' : '助手現在忙不過來，等一下再問一次' };
  const act = r.buttons.length || r.claudeTask, more = nextSteps([...new Set(r.used)], r.text || '', history.filter(h => h.role === 'user').map(h => h.text).concat(text));
  return { ok: true, model: r.model, next: act ? [] : more.next, go: more.go, text: plain(r.text) || r.text || (r.buttons.length || r.claudeTask ? '按下面的按鈕就會開始' : ''), used: [...new Set(r.used)].map(n => TOOL_NAME[n] || n),
    buttons: r.buttons.map(b => ({ text: b.text.replace(/^✅\s*/, ''), act: b.callback_data })), claude: r.claudeTask || '' };
}
