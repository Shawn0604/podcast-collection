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
const PLAT = { facebook: 'FB', instagram: 'IG', threads: 'Threads', 'telegram-zh': 'TG 中文', 'telegram-en': 'TG 英文', line: 'LINE', site: '網站' };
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
], resize_keyboard: true, is_persistent: false };
export const COMMANDS = [
  { command: 'status', description: '助理現在的狀況' }, { command: 'report', description: '昨天的日報' },
  { command: 'stats', description: '數據統計（最近 7 天）' }, { command: 'shorts', description: '短影音成效' },
  { command: 'research', description: '研究分析（同類型短片）' }, { command: 'readers', description: '讀者留言與評分' },
  { command: 'learning', description: '學習進度與規則' }, { command: 'weekly', description: '最新一份週一週報' },
  { command: 'help', description: '每個按鈕在做什麼' },
];
// 按鈕文字或指令 → 哪一頁
export function route(text) {
  const t = String(text || '').trim();
  if (decision(t)) return 'decision';
  // 按鈕：看開頭的圖示（短名稱、舊的長名稱都認得）
  const EMOJI = { '📊': 'status', '📋': 'report', '📈': 'stats', '🎬': 'shorts', '🔎': 'research', '💬': 'readers', '🧪': 'learning', '📅': 'weekly', '❓': 'help' };
  const e = Object.keys(EMOJI).find(k => t.startsWith(k));
  if (e) return EMOJI[e];
  const R = [['status', /助理狀況|^\/status\b|^status$|^\/start\b/], ['report', /昨天日報|^\/report\b|^report$/], ['stats', /數據統計|^\/stats\b/],
    ['shorts', /短影音成效|^\/shorts\b/], ['research', /研究分析|^\/research\b/], ['readers', /讀者留言|^\/readers\b/],
    ['learning', /學習進度|^\/learning\b/], ['weekly', /最新週報|^\/weekly\b/], ['help', /說明|^\/help\b/]];
  const hit = R.find(([, re]) => re.test(t));
  return hit ? hit[0] : 'help';
}

// ===== 📈 數據統計 =====
// o＝Apps Script adminOverview（後台同一份），reach＝adminReach
export function stats(o, reach, today) {
  const L = ['📈 <b>數據統計</b>・' + md(today) + '　<i>最近 7 天，和前 7 天比</i>', ''];
  const d7 = ago(today, 7), d14 = ago(today, 14), d30 = ago(today, 30);
  const days = o.days || [];
  const j = (a, b) => sum(days.filter(x => x.date > a && x.date <= b).map(x => x.joined)), l = (a, b) => sum(days.filter(x => x.date > a && x.date <= b).map(x => x.left));
  const bc = o.byChannel || {};
  L.push('👥 <b>訂閱</b>　<b>' + num(o.active) + '</b> 位（Email ' + (bc.email || 0) + '・LINE ' + (bc.line || 0) + (bc.both ? '・兩者 ' + bc.both : '') + '）');
  L.push('近 7 天 +' + j(d7, today) + ' / −' + l(d7, today) + '（前 7 天 +' + j(d14, d7) + ' / −' + l(d14, d7) + '）・近 30 天 +' + j(d30, today) + ' / −' + l(d30, today));
  const posts = (reach && reach.posts) || [];
  const v = (a, b, f) => sum(posts.filter(p => p.date > a && p.date <= b && (!f || f(p))).map(p => p.views));
  const now7 = v(d7, today), prev7 = v(d14, d7);
  L.push('');
  L.push('📣 <b>社群觀看</b>　' + num(now7) + ' ' + arrow(now7, prev7) + '（前 7 天 ' + num(prev7) + '）');
  const byP = {};
  posts.filter(p => p.date > d7 && p.date <= today).forEach(p => { byP[p.platform] = (byP[p.platform] || 0) + (Number(p.views) || 0); });
  const ps = Object.entries(byP).sort((a, b) => b[1] - a[1]);
  if (ps.length) L.push(ps.map(([p, n]) => pname(p) + ' ' + num(n)).join('・'));
  const vids = v(d7, today, p => p.type === 'video'), imgs = v(d7, today, p => p.type !== 'video');
  L.push('短影音 ' + num(vids) + '・圖文 ' + num(imgs));
  const visits = (reach && reach.visits) || [];
  const w = (a, b) => sum(visits.filter(x => x.date > a && x.date <= b).map(x => x.value));
  const wn = w(d7, today), wp = w(d14, d7);
  L.push('');
  L.push('🌐 <b>網站造訪</b>　' + num(wn) + ' ' + arrow(wn, wp) + '（前 7 天 ' + num(wp) + '）');
  const refs = ((reach && reach.refs) || []).slice(0, 4);
  if (refs.length) L.push('從哪裡來：' + refs.map(r => esc(r.title || 'direct') + ' ' + num(r.value)).join('・'));
  const src = (o.sources || []).filter(s => s.new30).sort((a, b) => b.new30 - a.new30).slice(0, 4);
  L.push('');
  L.push('🔗 <b>訂閱來源</b>（近 30 天）' + (src.length ? '' : '　還沒有'));
  if (src.length) L.push(src.map(s => esc(s.source || '沒有紀錄') + ' ' + s.new30).join('・'));
  const aud = {};
  ((reach && reach.audience) || []).forEach(a => { if (!aud[a.platform] || a.date > aud[a.platform].date) aud[a.platform] = a; });
  const au = Object.values(aud).sort((a, b) => b.value - a.value);
  if (au.length) { L.push(''); L.push('👤 <b>追蹤人數</b>　' + au.map(a => pname(a.platform) + ' ' + num(a.value)).join('・')); }
  return L.join('\n');
}

// ===== 🎬 短影音成效 =====
// reach.posts（type＝video）＋學習紀錄的 24 小時觀看（bot.learning，沒有就省略）
export function shorts(reach, bot, today) {
  const d7 = ago(today, 7), d14 = ago(today, 14);
  const vids = ((reach && reach.posts) || []).filter(p => p.type === 'video');
  const now = vids.filter(p => p.date > d7 && p.date <= today), prev = vids.filter(p => p.date > d14 && p.date <= d7);
  const L = ['🎬 <b>短影音成效</b>・' + md(today) + '　<i>最近 7 天</i>', ''];
  if (!now.length) return L.concat(['最近 7 天還沒有短影音的數字（每天 23:30 抓）']).join('\n');
  L.push('合計觀看 <b>' + num(sum(now.map(p => p.views))) + '</b> ' + arrow(sum(now.map(p => p.views)), sum(prev.map(p => p.views))) + '（前 7 天 ' + num(sum(prev.map(p => p.views))) + '）');
  const plats = [...new Set(now.map(p => p.platform))];
  L.push(plats.map(pl => { const a = now.filter(p => p.platform === pl).map(p => p.views); return pname(pl) + ' 中位數 ' + num(median(a)) + '（' + a.length + ' 支）'; }).join('\n'));
  L.push('');
  L.push('🏆 <b>最多人看</b>');
  now.slice().sort((a, b) => b.views - a.views).slice(0, 3).forEach((p, i) => L.push((i + 1) + '. ' + pname(p.platform) + ' ' + num(p.views) + '｜' + (p.url ? '<a href="' + esc(p.url) + '">' + esc(String(p.title || '').slice(0, 34)) + '</a>' : esc(String(p.title || '').slice(0, 34)))));
  const low = now.slice().sort((a, b) => a.views - b.views)[0];
  if (low) L.push('最少：' + pname(low.platform) + ' ' + num(low.views) + '｜' + esc(String(low.title || '').slice(0, 30)));
  const lr = bot && bot.learning;
  if (lr && lr.coverage) {
    L.push('');
    L.push('⏱ 發出後 24 小時的數字：' + lr.coverage.with_24h + ' 則（第一階段在累積，至少 5 支短影音才開始比）');
  }
  return L.join('\n');
}

// ===== 🔎 研究分析 =====
// 最新週一週報的「🔎」段＋觀察名單裡這週特別成功的前 3 支（bot.research）
export function research(bot) {
  const L = ['🔎 <b>研究分析</b>', ''];
  const sec = bot && bot.weekly && bot.weekly.sections && bot.weekly.sections.research;
  if (sec) { L.push('<i>' + esc(md(bot.weekly.date)) + ' 週報</i>'); L.push(esc(sec)); }
  const top = (bot && bot.research && bot.research.top) || [];
  if (top.length) {
    L.push('');
    L.push('📌 <b>觀察名單這週特別成功的</b>（觀看是該頻道平常的幾倍）');
    top.slice(0, 3).forEach(t => L.push('• ' + esc(t.channel) + '｜' + num(t.views) + '（' + t.ratio + ' 倍）<a href="' + esc(t.url) + '">' + esc(String(t.title).slice(0, 40)) + '</a>'));
    L.push('<i>資料：' + esc(String(bot.research.fetched_at || '').slice(0, 10)) + '，每週一更新</i>');
  }
  if (!sec && !top.length) L.push('還沒有研究資料（每週一 10:00 的週一週報會更新）');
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

// ===== 🧪 學習進度 =====
// bot.learning（data/learning/table.json 的摘要）、bot.playbook（routine/playbook-shorts.md 的規則與狀態）
export function learning(bot) {
  const L = ['🧪 <b>學習進度</b>', ''];
  const lr = bot && bot.learning, pb = (bot && bot.playbook) || [];
  L.push('<b>第一階段：只量、不改</b>（2026-11-28 起）');
  if (lr && lr.coverage) {
    const c = lr.coverage;
    L.push('量到 ' + c.posts + ' 則貼文；有發出後 24 小時數字的 ' + c.with_24h + ' 則、3 天的 ' + c.with_72h + ' 則；短影音 ' + c.videos + ' 支（對上稿子 ' + c.videos_with_short + '、已標特徵 ' + c.videos_labeled + '）');
    L.push('下一步：至少 5 支短影音有 24 小時數字 → 週報提出第一個實驗（預計 12/7），你同意才開始');
    L.push('<i>更新：' + esc(String(lr.built_at || '').slice(0, 16).replace('T', ' ')) + '（UTC）</i>');
  } else L.push('還沒有學習紀錄（每天 23:30 記一次）');
  if (pb.length) {
    L.push('');
    L.push('📒 <b>學到的規則</b>');
    const ICON = { '採用': '✅', '測試中': '🧪', '觀察中': '👀', '不採用': '⛔' };
    pb.forEach(r => L.push((ICON[r.status] || '•') + ' ' + esc(r.id) + ' ' + esc(r.rule.slice(0, 40)) + '（' + esc(r.status) + '）'));
  }
  const sec = bot && bot.weekly && bot.weekly.sections && bot.weekly.sections.learning;
  if (sec) { L.push(''); L.push('<i>' + md(bot.weekly.date) + ' 週報</i>'); L.push(esc(sec)); }
  L.push('');
  L.push('⏲ 預設週期：每週評估、實驗 14 天、每組至少 5 支、差 20% 以上才算、連 2 週變差自動退回');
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
export const proposalButtons = p => ({ inline_keyboard: [[{ text: '✅ 同意', callback_data: 'ap:' + p.id }, { text: '❌ 不要', callback_data: 'rj:' + p.id }]] });

// ===== 📅 最新週報 =====
export function weekly(bot) {
  const w = bot && bot.weekly;
  if (!w || !w.text) return '📅 還沒有週一週報（每週一 10:00）';
  return '📅 <b>週一週報</b>・' + md(w.date) + '\n' + esc(w.text);
}

// ===== ❓ 說明 =====
export function help() {
  return ['❓ <b>按鈕說明</b>', '',
    '📊 狀況：今天每一項做好了沒、助理最後一次檢查',
    '📋 日報：昨天的總結',
    '📈 數據：訂閱、社群觀看、網站造訪、訂閱來源、追蹤人數（最近 7 天，和前 7 天比）',
    '🎬 短影音：最近 7 天各平台的觀看、最多人看的 3 支',
    '🔎 研究：同類型短片這週特別成功的、可以借什麼',
    '💬 留言：評分、想追的、社群留言與建議回覆',
    '🧪 學習：量到多少、學到的規則、下一個實驗',
    '📅 週報：最新一份週一週報全文', '',
    '按鈕擋到訊息時，按輸入框旁的鍵盤圖示收起來，要用再打開；也可以直接打 /status、/stats 這類指令',
    '有異常時我會主動通知你；要討論修法，請點通知裡的 Claude 對話連結'].join('\n');
}
