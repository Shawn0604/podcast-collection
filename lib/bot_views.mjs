// 值班助理 bot 的選單內容（functions/telegram/webhook.js 用；使用者 2026-11-28：選單太少，至少要有數據統計、研究分析，參考成熟產品）。
// 參考 Shopify、Stripe、Google Analytics 手機 App 的首頁：每一頁只放幾個關鍵數字，都是「最近 7 天，和前 7 天比」，
// 細節點連結到後台；週報型（Buffer、beehiiv 的週報）放最新一份的重點。
// 全部是純函式：資料進來、Telegram HTML 文字出去（tool/test_bot_views.js 測）。
const H = 3600e3;
export const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const num = n => Number(n || 0).toLocaleString('en-US');
const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
const ago = (today, n) => new Date(Date.parse(today + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const arrow = (a, b) => b == null ? '' : a > b ? '↑' : a < b ? '↓' : '→';
const PLAT = { facebook: 'FB', instagram: 'IG', threads: 'Threads', youtube: 'YouTube', 'telegram-zh': 'TG 中文', 'telegram-en': 'TG 英文', line: 'LINE', site: '網站' };
const pname = p => PLAT[p] || p;
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : null; };
const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);

// 選單：聊天室下方的按鈕（三欄三列、短名稱，使用者 2026-11-28：兩欄四列會擋到訊息）；
// 不固定（is_persistent: false）：按輸入框旁的鍵盤圖示就能收起來，要用再打開。
// COMMANDS 只當作「可以打的指令」的清單（route 認得），不登記到 Telegram：登記了左下會多一個「選單」鍵，跳出的清單和按鈕重複、會擋畫面
export const KEYBOARD = { keyboard: [
  [{ text: '📊 狀況' }, { text: '📋 日報' }, { text: '📈 數據' }],
  [{ text: '🎬 短影音' }, { text: '🔎 研究' }, { text: '💬 留言' }],
  [{ text: '🧪 學習' }, { text: '📅 週報' }, { text: '❓ 說明' }],
], resize_keyboard: true, is_persistent: false, input_field_placeholder: '直接問我，例如：今天有問題嗎？' };
export const COMMANDS = [
  { command: 'status', description: '助理現在的狀況' }, { command: 'report', description: '昨天的日報' },
  { command: 'stats', description: '數據統計（最近 7 天）' }, { command: 'shorts', description: '短影音成效' },
  { command: 'research', description: '成長研究與改善計畫' }, { command: 'readers', description: '讀者留言與評分' },
  { command: 'learning', description: '學習進度與規則' }, { command: 'weekly', description: '最新一份週一週報' },
  { command: 'help', description: '每個按鈕在做什麼' },
];
// 按鈕文字或指令 → 哪一頁
export function route(text) {
  const t = String(text || '').trim();
  if (decision(t)) return 'decision';
  if (fixButton(t)) return 'fix';
  if (/^pj:[a-z]+:[a-z0-9-]+(:\d)?$/.test(t)) return 'project';  // 日曆專案的卡片（lib/project_cards.mjs）
  if (/^ai:[mps](:[\w-]+)?$/.test(t)) return 'aiact';  // AI 助理提議的「✅ 確認」（lib/assistant_chat.mjs parseAction）
  if (/^cm:[srx]:\d+_\d+$/.test(t)) return 'comment';  // Facebook 留言卡片的按鈕（lib/comment_reply.mjs）
  // 按鈕：看開頭的圖示（短名稱、舊的長名稱都認得）
  const EMOJI = { '📊': 'status', '📋': 'report', '📈': 'stats', '🎬': 'shorts', '🔎': 'research', '💬': 'readers', '🧪': 'learning', '📅': 'weekly', '❓': 'help' };
  const e = Object.keys(EMOJI).find(k => t.startsWith(k));
  if (e) return EMOJI[e];
  const R = [['status', /助理狀況|^\/status\b|^status$|^\/start\b/], ['report', /昨天日報|^\/report\b|^report$/], ['stats', /數據統計|^\/stats\b/],
    ['shorts', /短影音成效|^\/shorts\b/], ['research', /研究分析|成長研究|^\/research\b/], ['readers', /讀者留言|^\/readers\b/],
    ['learning', /學習進度|^\/learning\b/], ['weekly', /最新週報|^\/weekly\b/], ['help', /說明|^\/help\b/]];
  const hit = R.find(([, re]) => re.test(t));
  if (hit) return hit[0];
  // 其他打字的內容（包括打招呼）＝問 AI 助理（使用者 2026-12-01：要一個 AI 助理）；沒有內容、不認得的指令還是給說明
  if (!t || /^\//.test(t)) return 'help';
  return 'chat';
}

// ===== 白話名稱（使用者：後台要從擁有者的角度命名，數字要對得上實際意思）=====
const FROM = { direct: '直接打開', line: 'LINE 加好友', friend: '朋友推薦', google: 'Google 搜尋', bing: 'Bing 搜尋', yahoo: 'Yahoo 搜尋', threads: 'Threads', facebook: 'Facebook',
  instagram: 'Instagram', telegram: 'Telegram', facebook_comment: 'FB 影片留言', facebook_clip: 'FB 短片留言', fb_dm: 'FB 留言私訊', fb_button: 'FB 粉專按鈕', facebook_page: 'FB 粉專連結', instagram_bio: 'IG 個人檔案', youtube_bio: 'YouTube 頻道簡介', youtube: 'YouTube', threads_bio: 'Threads 個人檔案',
  threads_short: 'Threads 短影音', telegram_short: 'TG 短影音', forward: '轉寄的信', rss: 'RSS', share_line: 'LINE 分享', share_whatsapp: 'WhatsApp 分享', share_facebook: 'FB 分享' };
const LAND = { home: '首頁', issue: '某一期', learn: '名詞解釋', short: '短影音頁', adr: '台積電 ADR 頁', fx: '匯率頁', holidays: '休市日頁', company: '公司頁', podcast: '節目頁', method: '編輯原則', other: '其他頁' };
export const sourceName = s => {
  if (!s) return '沒記到來源（早期訂閱）';
  const [f, l] = String(s).split(':');
  return (FROM[f] || f) + (l ? '→' + (LAND[l] || l) : '');
};
// 網站來源網址 → 平台（www.facebook.com、m.facebook.com、l.facebook.com 都算 Facebook）
const refName = h => { h = String(h || '').toLowerCase();
  return !h || h === 'direct' ? '直接打開或 App 內' : /facebook|fb\./.test(h) ? 'Facebook' : /instagram/.test(h) ? 'Instagram' : /threads/.test(h) ? 'Threads' : /youtube|youtu\.be/.test(h) ? 'YouTube'
    : /t\.me|telegram/.test(h) ? 'Telegram' : /google/.test(h) ? 'Google' : /line/.test(h) ? 'LINE' : h; };
// 社群平台：Telegram 中英文頻道合成一個（各自只有個位數，分開看沒有意義）
const platGroup = p => /^telegram/.test(p) ? 'Telegram' : pname(p);
const byGroup = (posts, f) => { const m = {}; posts.forEach(p => { const k = platGroup(p.platform); (m[k] = m[k] || []).push(f ? f(p) : p); }); return m; };

// ===== 📈 數據：先回答「這週成長了多少、從哪裡來」=====
// o＝Apps Script adminOverview（後台同一份），reach＝adminReach
export function stats(o, reach, today) {
  const d7 = ago(today, 7), d14 = ago(today, 14), d30 = ago(today, 30);
  const days = o.days || [];
  const j = (a, b) => sum(days.filter(x => x.date > a && x.date <= b).map(x => x.joined)), l = (a, b) => sum(days.filter(x => x.date > a && x.date <= b).map(x => x.left));
  const posts = (reach && reach.posts) || [], visits = (reach && reach.visits) || [];
  const v = (a, b, f) => sum(posts.filter(p => p.date > a && p.date <= b && (!f || f(p))).map(p => p.views));
  const w = (a, b) => sum(visits.filter(x => x.date > a && x.date <= b).map(x => x.value));
  const jn = j(d7, today), jp = j(d14, d7), views = v(d7, today), vp = v(d14, d7), visit = w(d7, today), visitp = w(d14, d7);
  const L = ['📈 <b>數據</b>・' + md(today) + '　<i>最近 7 天，括號是上週</i>', ''];
  L.push('👥 <b>訂閱 ' + num(o.active) + ' 位</b>　這週 +' + jn + '／−' + l(d7, today) + '（上週 +' + jp + '／−' + l(d14, d7) + '）');
  L.push('');
  L.push('🔻 <b>從看到訂閱</b>');
  L.push('社群觀看 ' + num(views) + ' → 網站造訪 ' + num(visit) + ' → 新訂閱 ' + jn);
  L.push('（上週 ' + num(vp) + ' → ' + num(visitp) + ' → ' + jp + '）');
  if (visit) L.push('每 100 次造訪約有 ' + (Math.round(jn / visit * 1000) / 10) + ' 位訂閱');
  L.push('');
  const g = Object.entries(byGroup(posts.filter(p => p.date > d7 && p.date <= today), p => Number(p.views) || 0)).map(([k, a]) => [k, sum(a)]).sort((a, b) => b[1] - a[1]);
  L.push('📣 <b>社群觀看</b>　' + (g.length ? g.map(([k, n]) => k + ' ' + num(n)).join('・') : '還沒有'));
  if (g.length) L.push('短影音 ' + num(v(d7, today, p => p.type === 'video')) + '・圖文 ' + num(v(d7, today, p => p.type !== 'video')));
  const refs = {};
  ((reach && reach.refs) || []).forEach(r => { const k = refName(r.title); refs[k] = (refs[k] || 0) + (Number(r.value) || 0); });
  const rs = Object.entries(refs).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (rs.length) { L.push(''); L.push('🌐 <b>網站從哪裡來</b>　' + rs.map(([k, n]) => k + ' ' + num(n)).join('・')); }
  const src = (o.sources || []).filter(s => s.new30).sort((a, b) => b.new30 - a.new30).slice(0, 4);
  L.push('');
  L.push('🔗 <b>新訂閱從哪裡來</b>（近 30 天 ' + j(d30, today) + ' 位）');
  L.push(src.length ? src.map(s => sourceName(s.source) + ' ' + s.new30).join('・') : '還沒有');
  const direct = sum(src.filter(s => /^direct:/.test(s.source || '')).map(s => s.new30)), all = sum(src.map(s => s.new30));
  if (all && direct / all >= 0.5) L.push('<i>「直接打開」多半是從 FB App 裡點進來（FB 不給來源）；粉專、IG、Threads 的連結加了標記後就分得出來</i>');
  const aud = {};
  ((reach && reach.audience) || []).forEach(a => { if (!aud[a.platform] || a.date > aud[a.platform].date) aud[a.platform] = a; });
  const au = Object.entries(Object.values(aud).reduce((m, a) => (m[platGroup(a.platform)] = (m[platGroup(a.platform)] || 0) + (Number(a.value) || 0), m), {})).sort((a, b) => b[1] - a[1]);
  if (au.length) { L.push(''); L.push('👤 <b>追蹤</b>　' + au.map(([k, n]) => k + ' ' + num(n)).join('・')); }
  return L.join('\n');
}

// ===== 🎬 短影音：最新一支怎麼樣、這週哪支最好、標題寫法有沒有差、學習進度 =====
// reach.posts（type＝video）＋學習紀錄（bot.learning）
const isQuestion = t => /[?？]\s*$/.test(String(t || '')) || /^(為什麼|why)\b/i.test(String(t || ''));
const short = (t, n) => { const a = [...String(t || '')]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
export function shorts(reach, bot, today) {
  const d7 = ago(today, 7), d14 = ago(today, 14);
  const vids = ((reach && reach.posts) || []).filter(p => p.type === 'video');
  const now = vids.filter(p => p.date > d7 && p.date <= today), prev = vids.filter(p => p.date > d14 && p.date <= d7);
  const L = ['🎬 <b>短影音</b>・' + md(today), ''];
  if (!now.length) return L.concat(['最近 7 天還沒有短影音的數字（每天 23:30 抓）']).join('\n');
  // 最新一支（中文）：各平台到目前的觀看
  const zh = now.filter(p => /[㐀-鿿]/.test(p.title || ''));
  const lastDate = (zh.length ? zh : now).map(p => p.date).sort().pop();
  const latest = (zh.length ? zh : now).filter(p => p.date === lastDate);
  if (latest.length) {
    L.push('🆕 <b>最新一支</b>（' + md(lastDate) + '）' + esc(short(latest[0].title, 26)));
    const lg = Object.entries(byGroup(latest, p => Number(p.views) || 0)).map(([k, a]) => [k, sum(a)]).sort((a, b) => b[1] - a[1]);
    L.push(lg.map(([k, n]) => k + ' ' + num(n)).join('・') + (lastDate === today ? '（今天發的，還在累積）' : ''));
    L.push('');
  }
  const tot = sum(now.map(p => p.views)), tp = sum(prev.map(p => p.views));
  L.push('📊 <b>這週合計 ' + num(tot) + '</b>' + (tp ? ' ' + arrow(tot, tp) + '（上週 ' + num(tp) + '）' : '（上週還沒有短影音的數字）'));
  Object.entries(byGroup(now)).map(([k, a]) => [k, a]).sort((a, b) => sum(b[1].map(p => p.views)) - sum(a[1].map(p => p.views))).forEach(([k, a]) => {
    const vs = a.map(p => Number(p.views) || 0);
    L.push(k + ' ' + num(sum(vs)) + (k === 'Telegram' ? '' : '（' + a.length + ' 支，一支中位數 ' + num(median(vs)) + '）'));
  });
  L.push('');
  L.push('🏆 <b>這週最多人看</b>');
  now.slice().sort((a, b) => b.views - a.views).slice(0, 3).forEach((p, i) => L.push((i + 1) + '. ' + platGroup(p.platform) + ' ' + num(p.views) + '｜' + (p.url ? '<a href="' + esc(p.url) + '">' + esc(short(p.title, 28)) + '</a>' : esc(short(p.title, 28)))));
  // 標題寫法：Facebook（觀看最多的平台）中文短影音，問句和陳述句的中位數
  const fb = now.filter(p => p.platform === 'facebook' && /[㐀-鿿]/.test(p.title || ''));
  const q = fb.filter(p => isQuestion(p.title)).map(p => p.views), s = fb.filter(p => !isQuestion(p.title)).map(p => p.views);
  if (q.length && s.length) { L.push(''); L.push('✍️ <b>標題寫法</b>（FB 中文）　問句 ' + q.length + ' 支，中位數 ' + num(median(q)) + '・陳述句 ' + s.length + ' 支，中位數 ' + num(median(s)) + (q.length + s.length < 10 ? '（樣本小）' : '')); }
  const c = bot && bot.learning && bot.learning.coverage;
  if (c) { L.push(''); L.push('🧪 已經量到「發出後一整天」的短影音 ' + (c.shorts_with_24h || 0) + '／5 支，滿 5 支開始比較哪種寫法比較好'); }
  return L.join('\n');
}

// ===== 🔎 成長研究 =====
// 最新週一週報的「🔎」段＋觀察名單裡這週特別成功的前 3 支（bot.research）
export function research(bot) {
  // 成長研究（docs/growth-system.md）：成績單 → 卡在哪一步 → 正在試 → 學到什麼；網站和你做的到後台〈研究員〉按開始執行
  const L = ['🔎 <b>成長研究</b>', ''];
  const g = (bot && bot.growth) || null, plan = (bot && bot.plan) || [];
  const STAGE = { exposure: '曝光', visit: '進站', subscribe: '訂閱', keep: '留下來', follow: '追蹤', value: '有幫助' };
  if (g && g.date) {
    L.push('<i>' + esc(md(g.date)) + ' 週一更新</i>');
    if (g.headline) L.push('<b>' + esc(g.headline) + '</b>');
    (g.summary || []).slice(0, 3).forEach(t => L.push('• ' + esc(t)));
    if (g.bottleneck && g.bottleneck.text) L.push('', '🚧 <b>卡在' + esc(STAGE[g.bottleneck.step] || '') + '</b>　' + esc(g.bottleneck.text));
  }
  const trying = plan.filter(p => p.status === 'running' || p.status === 'measuring');
  const queued = plan.filter(p => p.status === 'proposed' && p.type === 'content');
  const decide = plan.filter(p => p.status === 'proposed' && p.type !== 'content');
  if (plan.length) {
    L.push('', '🧪 <b>正在試</b>　' + trying.length + ' 項' + (queued.length ? '・寫稿排隊 ' + queued.length + '（自動開始）' : ''));
    trying.slice(0, 3).forEach(p => L.push('• ' + esc(p.title) + (p.status === 'measuring' && p.check_on ? '（' + esc(md(p.check_on)) + ' 看結果）' : p.type === 'build' ? '（Claude 在做）' : '（等你做完）')));
    if (decide.length) {
      L.push('', '📋 <b>等你按</b>　' + decide.length + ' 項');
      decide.slice(0, 3).forEach(p => L.push('• ' + esc(p.title) + '（' + ({ build: '網站', manual: '你做' }[p.type] || p.type) + '）'));
      L.push('<i>到後台〈研究員〉按「開始執行」</i>');
    }
    const done = plan.filter(p => p.status === 'done').slice(-2).reverse();
    if (done.length) { L.push('', '✅ <b>學到的</b>'); done.forEach(p => L.push('• ' + esc(p.title) + '：' + ({ worked: '有效', no_effect: '沒差', worse: '變差' }[p.outcome] || '看不出來') + (p.result ? '，' + esc(p.result) : ''))); }
  }
  if (!(g && g.date) && !plan.length) L.push('還沒有研究資料（每週一 10:00 的週一週報會更新）');
  return L.join('\n');
}

// ===== 💬 讀者留言 =====
// fb＝Apps Script adminFeedback（即時的評分與想追；讀者名字不顯示），bot.weekly 的「💬」段（社群留言的整理與建議回覆）
export function readers(fb, bot, today) {
  const d7 = ago(today, 7);
  const L = ['💬 <b>讀者留言</b>・' + md(today), ''];
  const rs = ((fb && fb.ratings) || []).filter(r => r.date > d7);
  const up = rs.filter(r => r.v === 'up').length, down = rs.filter(r => r.v === 'down').length;
  L.push('⭐ <b>評分</b>（近 7 天）　' + (rs.length ? '👍 ' + up + '・👎 ' + down : '還沒有'));
  rs.filter(r => String(r.text || '').trim()).slice(0, 3).forEach(r => L.push('「' + esc(String(r.text).slice(0, 60)) + '」' + md(r.date)));
  const ws = ((fb && fb.wishes) || []).slice(0, 3);
  L.push('🙋 <b>想追的</b>　' + (ws.length ? '' : '還沒有'));
  ws.forEach(w => L.push('• ' + esc(String(w.text).slice(0, 50)) + '（' + md(w.date) + '）'));
  const sec = bot && bot.weekly && bot.weekly.sections && bot.weekly.sections.readers;
  if (sec) { L.push(''); L.push('📣 <b>社群留言</b>　<i>' + md(bot.weekly.date) + ' 週報</i>'); L.push(esc(sec)); }
  return L.join('\n');
}

// ===== 🧪 學習：自己越做越好的循環走到哪了、等你決定什麼 =====
// bot.learning（學習紀錄的進度）、bot.playbook（規則與狀態）、bot.experiments（進行中的實驗）、bot.proposals（等你按同意／不要的；webhook 另外各送一則帶按鈕）
// 知道就好的事：和後台首頁〈知道就好〉同一份來源（流量警示、今天這期新聞少），助手和 Telegram 問狀況時一起講
export function notices(bot, latest, today) {
  const al = (((bot || {}).topics || {}).alerts || [])[0], out = [], md = d => Number(d.slice(5, 7)) + '/' + Number(d.slice(8));
  if (al && al.low && al.day >= ago(today, 2)) out.push(md(al.day) + ' ' + al.mains + ' 支影片' + (al.clips ? '和 ' + al.clips + ' 支短片' : '') + '觀看偏低，合計 ' + al.total + ' 次');
  if (latest && latest.date === today && latest.items != null && Number(latest.items) <= 1 && new Date(today + 'T12:00:00Z').getUTCDay() !== 0) out.push('今天這期只有 ' + latest.items + ' 則新聞，平常是 3–4 則');
  return out;
}
export function learning(bot) {
  const L = ['🧪 <b>學習</b>', ''];
  const c = bot && bot.learning && bot.learning.coverage, pb = (bot && bot.playbook) || [], ex = (bot && bot.experiments) || [], ps = (bot && bot.proposals) || [];
  const testing = pb.some(r => r.status === '測試中');
  L.push('<b>' + (testing ? '第二階段：一次試一件事' : '第一階段：只量、不改') + '</b>');
  if (c) {
    const n = Math.min(5, c.shorts_with_24h || 0);
    L.push(n >= 5 ? '已經量到 ' + c.shorts_with_24h + ' 支短影音「發出後一整天」的成績（滿 5 支就能比較）' : '進度 ' + '▓'.repeat(n) + '░'.repeat(5 - n) + ' ' + (c.shorts_with_24h || 0) + '／5 支短影音量到「發出後一整天」');
    L.push(n >= 5 ? '已經可以比較了，週一週報會提出實驗' : '滿 5 支，週一週報就提出第一個實驗（預計 12/7），你按同意才開始');
  } else L.push('還沒有學習紀錄（每天 23:30 記一次）');
  L.push('');
  L.push('🗳 <b>等你決定</b>　' + (ps.length ? ps.length + ' 條（下面各一則，有按鈕）' : '目前沒有'));
  L.push('');
  L.push('📒 <b>規則</b>');
  const ICON = { '採用': '✅', '測試中': '🧪', '觀察中': '👀', '不採用': '⛔' };
  pb.forEach(r => L.push((ICON[r.status] || '•') + ' ' + esc(r.id) + ' ' + esc(short(r.rule, 28)) + '（' + esc(r.status) + '）'));
  L.push('<i>✅ 採用＝照做・🧪 測試中＝輪流試・👀 觀察中＝只參考・⛔ 不採用＝不再試</i>');
  L.push('');
  L.push('🔬 <b>進行中的實驗</b>　' + (ex.length ? '' : '沒有'));
  ex.forEach(e => L.push('• ' + esc(e)));
  L.push('');
  L.push('⏲ 每週一評估・一個實驗 14 天・差 20% 以上才算・連 2 週變差自動改回去');
  return L.join('\n');
}

// ===== 🗳 週報的建議：一鍵同意（使用者 2026-11-28）=====
// data/learning/proposals.json 的一條 → 一則訊息＋「✅ 同意」「❌ 不要」；按了送回 ap:<編號> 或 rj:<編號>（webhook 觸發 approve.yml）
export const PROPOSAL_ID = /^\d{4}-\d{2}-\d{2}-\d{1,2}$/;
export function decision(data) {
  const m = String(data || '').match(/^(ap|rj):(\S+)$/);
  return m && PROPOSAL_ID.test(m[2]) ? { id: m[2], decision: m[1] === 'ap' ? 'approve' : 'reject' } : null;
}
export function proposalText(p, n) {
  const L = ['🗳 <b>建議' + (n ? ' ' + n : '') + '：' + esc(p.rule) + (p.title ? ' ' + esc(p.title) : '') + '</b>', esc(p.from) + ' → <b>' + esc(p.to) + '</b>'];
  if (p.reason) L.push('理由：' + esc(p.reason));
  if (p.experiment) L.push('怎麼試：' + esc(p.experiment));
  L.push('<i>按「同意」約 1 分鐘改好，明天寫稿就照新規則；「不要」就維持現狀，之後不會再提同一個建議</i>');
  return L.join('\n');
}
// 值班助理修法的按鈕（使用者 2026-12-01）：fx:m:<名稱> 合併、fx:n:<名稱> 不要、fx:r:<sha> 撤回 → webhook 觸發 .github/workflows/fix.yml
// 和 tool/fix_branch.js 的 parseButton 同一套（tool/test_bot_views.mjs 比對）
export function fixButton(data) {
  const m = String(data || '').match(/^fx:([mnr]):(\S+)$/);
  if (!m) return null;
  if (m[1] === 'r') return /^[0-9a-f]{12,40}$/.test(m[2]) ? { action: 'revert', sha: m[2] } : null;
  return /^[\w.-]{1,50}$/.test(m[2]) ? { action: m[1] === 'm' ? 'merge' : 'reject', branch: 'assistant/' + m[2] } : null;
}
export const proposalButtons = p => ({ inline_keyboard: [[{ text: '✅ 同意', callback_data: 'ap:' + p.id }, { text: '❌ 不要', callback_data: 'rj:' + p.id }]] });

// ===== 📅 最新週報 =====
export function weekly(bot) {
  const w = bot && bot.weekly;
  if (!w || !w.text) return '📅 還沒有週一週報（每週一 10:00）';
  return '📅 <b>週一週報</b>・' + md(w.date) + '\n' + esc(w.text);
}

// ===== ❓ 說明 =====
// 問的是不是「哪裡出問題」：是的話先把現在的狀況給他（不用等 Claude），再請 Claude 深入查
export const isProblemQ = t => /問題|異常|錯誤|失敗|壞|掛|沒寄|沒發|沒有寄|沒有發|沒收到|沒推|沒出|卡住|怪怪|正常嗎|怎麼了|怎麼回事|為什麼|修|故障|bug|error|fail/i.test(String(t || ''));
// 馬上回的那一則（Claude 查完會另外回一則）：在問問題就先列現在不對的項目
export function chatAck(t, snap, woke) {
  const L = [];
  if (snap && isProblemQ(t)) {
    const p = snap.problems || [], fj = snap.failedJobs || [];
    if (!p.length && !fj.length) L.push('🟢 先說結論：今天的每一項目前都正常' + ((snap.waiting || []).length ? '，還在等：' + snap.waiting.slice(0, 3).map(esc).join('、') : ''));
    else {
      L.push('先給你現在看得到的：');
      p.slice(0, 5).forEach(x => L.push((x.state === 'fail' ? '🔴 ' : '🟡 ') + esc(x.label) + '：' + esc(x.what)));
      fj.slice(0, 3).forEach(j => L.push('🔴 自動工作 ' + esc(j.workflow) + ' 最近一次' + (j.conclusion === 'failure' ? '失敗' : '沒完成')));
    }
    const did = (snap.assistantToday || []).filter(x => x.fixed);
    if (did.length) L.push('今天已經自己處理：' + did.slice(0, 3).map(x => esc(x.fixed)).join('；'));
    L.push('');
  }
  if (woke && woke.url) L.push('🤔 我去查' + (isProblemQ(t) ? '原因，能修的直接修好' : '') + '，約 3–6 分鐘在這裡回你', '過程 👉 <a href="' + esc(woke.url) + '">打開對話</a>（也可以在那裡繼續聊）');
  else L.push('⚠️ 現在叫不醒 Claude（' + esc((woke && woke.error) || '不知道原因') + '），上面是即時的狀況；過幾分鐘再問一次，或到後台看');
  return L.join('\n');
}

export function help() {
  return ['❓ <b>怎麼用</b>', '',
    '💬 <b>直接打字問我</b>：「今天有問題嗎」「英文版為什麼沒寄」「這週訂閱怎麼樣」都可以，我自己去查資料，幾秒內回你。要補寄、重發，我會附「✅ 確認」按鈕，你按了才做', '',
    '🛠 要改程式或深入查原因（例如「幫我把短影音的字幕再放大」），我會交給 Claude 處理，能修的直接修好，約 3–6 分鐘回你', '',
    '<b>按鈕</b>（看固定的資料，馬上就有）',
    '📊 狀況：需要你做的事、今天每一項做好了沒、助理最後一次檢查',
    '📋 日報：昨天的總結',
    '📈 數據：這週訂閱成長多少、從看到訂閱每一步多少人、新訂閱從哪裡來（和上週比）',
    '🎬 短影音：最新一支的觀看、這週最多人看的 3 支、標題寫法比較、學習進度',
    '🔎 研究：成績單、卡在哪一步、正在試什麼、學到什麼',
    '💬 留言：評分、想追的、社群留言與建議回覆',
    '🧪 學習：自己變好的循環走到哪、等你決定的建議（有按鈕）、規則與實驗',
    '📅 週報：最新一份週一週報全文', '',
    '按鈕擋到訊息時，按輸入框旁的鍵盤圖示收起來，要用再打開；也可以直接打 /status、/stats 這類指令',
    '有異常時我會先自己處理，處理完再告訴你結果（修好了，或需要你做什麼）'].join('\n');
}
