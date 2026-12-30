// 發文時間表的共用邏輯（2026-12-22 從 site/admin/index.html 搬出來）：後台〈發文時間表〉和老闆 App〈今天〉讀同一份，
// 排程改了兩邊一起變。要先載入 /admin/rules.js（tzAt、TPE、SOCIAL、CLIPS…都在那裡）。
// 排程時間跟著 rules.js 與 Apps Script（CLIP_SLOTS、SHORT_B_AT、SHORT_EN_AT）；那邊改時間，這裡的 SLOTS 也要改。
// 助手（lib/assistant_data.mjs）在伺服器也用這一份：那邊沒有網頁的全域變數，先把 rules.js 的放好
if (typeof module === 'object' && module.exports) Object.assign(globalThis, require('./rules.js'));
const dayShift =(d, n) => new Date(Date.parse(d + 'T12:00:00+08:00') + n * 86400e3 + 8 * 3600e3).toISOString().slice(0, 10);
const langOf = x => /[㐀-鿿]/.test(x.title || '') ? 'zh' : 'en';
const zHM = (ms, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
const zDay = (ms, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
// 社群紀錄的平台代號 → 哪一種內容、哪個平台
const SPF = { 'telegram-zh': ['TG 中文', 'var(--s1)'], 'telegram-en': ['TG 英文', 'var(--s2)'], threads: ['Threads', 'var(--s3)'], facebook: ['FB', 'var(--s4)'], instagram: ['IG', 'var(--s5)'], youtube: ['YouTube', 'var(--s6)'] };
function slotOfKey(key, note) {
  const pf = (/^(telegram-zh|telegram-en|threads|facebook|instagram|youtube)/.exec(key) || [])[1] || key;
  const slot = /-clip$/.test(key) ? 'clip' + ((/精華\s*(\d+)/.exec(note || '') || [])[1] || '')
    : /-b$/.test(key) ? 'shortB' : /-en$/.test(key) || key === 'telegram-en-video' ? 'shortEn'
    : /-(video|reels|shorts)$/.test(key) ? 'shortA' : key === 'telegram-en' ? 'tgEn' : 'post';
  return { pf, slot };
}
// 每一種內容：名稱、哪天的稿子、台北幾點發（d＝那一期的日期）、最晚幾小時內要發完、應該發到哪些平台
const subB = d => d >= SOLO_FROM ? '傍晚那批' : '傍晚那支的精華';
const SLOTS = {
  // 傍晚那支剩下的精華隔天一大早發（d＝影片那天）。12/4 以前每支 3 段：精華 5、6 在 3、4 點；12/5 起精華 6、7、8 在 3、4、5 點（12/5 那支只有 3 段，沒有精華 8）
  // 12/16 起（again，影片日期 12/15 起）：精華 6＝傍晚那支第 2 段，隔天 6 點；精華 5 改隔天 3 點（12/15 那支是 6 點）（使用者 2026-12-16）
  // 12/17 起回到 12/03 的時段（使用者 2026-12-16：回到流量最好時的設定；Apps Script CLIP_PLAN）：精華 6、7＝昨天傍晚那支第 2、3 段，隔天 3、4 點（12/16 那支起）
  clip6: { name: '精華 6', kind: 'clip', until: '2026-12-14', again: '2026-12-15', at: d => d >= '2026-12-16' ? tzAt(dayShift(d, 1), 3, 0, TPE) : d >= '2026-12-15' ? tzAt(dayShift(d, 1), 7, 0, TPE) : tzAt(dayShift(d, 1), d >= '2026-12-05' ? 3 : 4, 0, TPE), hrs: 2, from: SHORT_B_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  clip7: { name: '精華 7', kind: 'clip', until: '2026-12-14', again: '2026-12-17', at: d => tzAt(dayShift(d, 1), d >= '2026-12-20' ? 6 : 4, 0, TPE), hrs: 2, from: '2026-12-05', keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  // 12/21 起一天 6 支、隔 3–4 小時（使用者 2026-12-20；Code.gs CLIP_PLAN_SPACED）：精華 7 隔天 6 點、精華 8 隔天 12 點（12/21 那支起）、精華 1 當天 16 點、精華 5 當天 20 點，精華 2、3 不發
  clip8: { name: '精華 8', kind: 'clip', until: '2026-12-13', again: SOLO_FROM, at: d => d >= '2026-12-21' ? tzAt(dayShift(d, 1), 12, 0, TPE) : d >= SOLO_FROM ? tzAt(d, 19, 0, TPE) : tzAt(dayShift(d, 1), 5, 0, TPE), hrs: 2, from: CLIPS8_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  // 12/21 起精華 9＝昨天傍晚第 5 好的獨立短片，隔天 16 點（取代早上那支的精華 1；同主題 FB 只推一支，使用者 2026-12-21）
  clip9: { name: '精華 9', kind: 'clip', at: d => d >= '2026-12-21' ? tzAt(dayShift(d, 1), 16, 0, TPE) : tzAt(d, 20, 0, TPE), hrs: 2, from: SOLO_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  // 第 6 支：12/19、12/20 當天 21 點（Code.gs CLIP_PLAN_SOLO）；12/21–12/27 做好但不發；12/28 那批起隔天 0 點（使用者 2026-12-28「6 支全發」；CLIP_PLAN_ALL6）
  clip10: { name: '精華 10', kind: 'clip', until: '2026-12-21', again: '2026-12-28', at: d => d >= '2026-12-28' ? tzAt(dayShift(d, 1), 0, 0, TPE) : tzAt(d, 21, 0, TPE), hrs: 2, from: SOLO_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  mailAsia: { name: '每日報', kind: 'mail', mode: 'live', wave: 'asia', at: d => tzAt(d, 8, 0, TPE), hrs: 1.75, sub: '寄給亞洲讀者' },
  post: { name: '圖文', kind: 'post', at: d => tzAt(d, 8, 0, TPE), hrs: 2, from: '2026-11-18', ok: d => SOCIAL.some(p => !postStopped(p[0], d)), keys: d => liveOn((d => d >= EN_REGIONAL_FROM ? SOCIAL.filter(p => p[0] !== 'telegram-en') : SOCIAL)(d), d), sub: '每日報圖卡' },
  shortA: { name: '早上影片', kind: 'video', at: d => tzAt(d, 8, 30, TPE), hrs: 3, from: '2026-11-24', keys: d => liveOn((d => withYT(SHORT, 'youtube-shorts', d))(d), d), ok: shortDay, sub: '中文短影音' },
  // 精華 1：12/7 那支起改成隔天 6 點發（d＝影片那天；以前是當天 9 點，接在完整版後面 Facebook 幾乎不推）
  // 12/15 起（again）：精華 1＝早上那支最好的一段，當天 20 點；精華 5＝傍晚那支最好的一段，隔天 6 點（使用者 2026-12-14「好，照 7 點改」）
  clip1: { name: '精華 1', kind: 'clip', until: '2026-12-14', again: CLIPS2_FROM, ok: d => d < '2026-12-21', at: d => d >= '2026-12-17' ? tzAt(d, 9, 0, TPE) : d >= CLIPS2_FROM ? tzAt(d, 20, 0, TPE) : d >= SCHED7_FROM ? tzAt(dayShift(d, 1), 6, 0, TPE) : tzAt(d, 9, 0, TPE), hrs: 3, from: CLIPS_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: '早上那支的精華' },
  clip2: { name: '精華 2', kind: 'clip', until: '2026-12-14', again: '2026-12-17', at: d => tzAt(d, 15, 0, TPE), hrs: 1, from: CLIPS_FROM, ok: d => d < '2026-12-21', keys: d => liveOn((() => CLIPS)(d), d), sub: '早上那支的精華' },
  mailEurope: { name: '每日報', kind: 'mail', mode: 'live-europe', wave: 'europe', at: d => tzAt(d, 8, 0, LDN), hrs: 2, sub: '寄給歐洲讀者' },
  clip3: { name: '精華 3', kind: 'clip', until: '2026-12-14', again: '2026-12-17', at: d => tzAt(d, 16, 0, TPE), hrs: 2, from: CLIPS_FROM, ok: d => d < '2026-12-21', keys: d => liveOn((() => CLIPS)(d), d), sub: '早上那支的精華' },
  // 12/19 起傍晚不發完整版，改成獨立短片（rules.js 的 SOLO_FROM，〈今天〉那一列也是這樣判斷）
  shortB: { name: '傍晚影片', kind: 'video', ok: d => d < SOLO_FROM, at: d => tzAt(d, d >= '2026-12-14' && d < '2026-12-17' ? 18 : 17, 0, TPE), hrs: 4, from: SHORT_B_FROM, keys: d => liveOn((() => SHORT_B)(d), d), sub: '中文短影音' },
  // 早晨日報：每天一篇（tool/supply_fb.js，使用者 2026-12-28）。用 FB 自己的排程準時發，紀錄要等 watch.yml 下一次跑才寫，所以多等幾小時；同一次把同一支傳上 YouTube（12/30 起，tool/morning_youtube.js）
  supply: { name: '文章', kind: 'post', at: d => tzAt(d, 18, 0, TPE), hrs: 9, from: '2026-12-28', keys: d => [['facebook-supply', 'Facebook']].concat(d >= '2026-12-30' ? [['youtube-morning', 'YouTube']] : []), sub: d => d >= '2026-12-30' ? '一天一支，講懂一條供應鏈' : '發到 Facebook 的文章' },
  // 精華 5：12/4 以前是傍晚那支的第 2 段（隔天 3 點）；12/5 沒有；12/6 起是傍晚那支的第 1 段（完整版發出 45 分鐘後）
  // 12/17 起：傍晚那支第 1 段，完整版發出 45 分鐘後（約 18 點）；12/16 那支的第 1 段沒有時段（12/17 換成 12/03 的排法，隔天一大早改發第 2、3 段）
  clip5: { name: '精華 5', kind: 'clip', until: '2026-12-14', again: CLIPS2_FROM, at: d => d >= '2026-12-21' ? tzAt(d, 20, 0, TPE) : d >= '2026-12-17' ? tzAt(d, 18, 0, TPE) : d >= CLIPS2_FROM ? tzAt(dayShift(d, 1), d >= CLIPS3_FROM ? 3 : 6, 0, TPE) : d >= CLIPS8_FROM ? tzAt(d, d >= SCHED7_FROM ? 19 : 18, 0, TPE) : tzAt(dayShift(d, 1), 3, 0, TPE), hrs: 3, from: SHORT_B_FROM, ok: d => d !== '2026-12-05' && d !== '2026-12-16', keys: d => liveOn((() => CLIPS)(d), d), sub: subB },
  // 精華 4：12/5 以前是傍晚那支的第 1 段（18 點起）；12/6 起是早上那支的第 4 段（17 點）
  clip4: { name: '精華 4', kind: 'clip', until: '2026-12-14', at: d => tzAt(d, d >= CLIPS8_FROM && d < SCHED7_FROM ? 17 : 18, 0, TPE), hrs: 2, from: CLIPS_FROM, keys: d => liveOn((() => CLIPS)(d), d), sub: d => d >= CLIPS8_FROM ? '早上那支的精華' : '傍晚那支的精華' },
  mailAmericas: { name: '每日報', kind: 'mail', mode: 'live-americas', wave: 'americas', at: d => tzAt(d, 7, 0, NYC), hrs: 3, sub: '寄給美洲讀者' },
  tgEn: { name: '英文圖文', kind: 'post', at: d => tzAt(d, 7, 0, NYC), hrs: 3, from: EN_REGIONAL_FROM, ok: d => !socialStopped('telegram-en', d), keys: d => liveOn((() => SOCIAL.filter(p => p[0] === 'telegram-en'))(d), d), sub: 'Telegram 英文頻道' },
  shortEn: { name: '英文影片', kind: 'video', at: d => tzAt(d, 8, 0, NYC), hrs: 4, from: '2026-11-23', ok: d => !(typeof enStopped === 'function' && enStopped(d)), keys: d => liveOn((d => withYT(SHORT_EN, 'youtube-shorts-en', d).filter(p => !enPaused(p[0], d)))(d), d), sub: '英文短影音' },
};
const SLOT_ORDER = Object.keys(SLOTS);
// 顯示的名字：短片照稿子日期叫「獨立短片 n」或「精華 n」（rules.js 的 clipName），其他就是 name
const slotName = (id, d) => { const n = (/^clip(\d+)$/.exec(id) || [])[1]; return n ? clipName(Number(n), soloClip(n, d)) : id === 'supply' && d >= '2026-12-30' ? '早晨日報動畫' : SLOTS[id].name; };
// 哪個帳號發的（使用者 2026-12-30：「我希望可以標註 這個哪個平台發的 早上五分鐘 還是 早晨日報」）：供應鏈的動畫 12/30 起發在早晨日報，其他都是早上五分鐘
const ACCT = { main: '早上五分鐘', morning: '早晨日報' };
const acctOf = (id, d) => ACCT[id === 'supply' && d >= '2026-12-30' ? 'morning' : 'main'];
// 短片的標題照稿子（tool/clip_titles.js 部署時整理：{ 日期: { a: 早上那支, 5–10: 傍晚那批 } }），還沒發、還沒抓到觀看的也看得到是哪一支。頁面讀到資料就呼叫 useTitles
let TITLES = {};
const useTitles = t => { TITLES = t || {}; };
const titleFor = (id, d) => (TITLES[d] || {})[id === 'shortA' ? 'a' : id.replace(/^clip/, '')] || '';
const subOf = (S, d) => typeof S.sub === 'function' ? S.sub(d) : S.sub;
// 社群紀錄：新的 overview 有 events（每次發文一筆）；舊的只有每期每平台一格（time 是台北 MM/dd HH:mm），先用它頂著
function socialEvents(o) {
  const s = o && o.social;
  if (s && Array.isArray(s.events)) return s.events;
  return ((s && s.days) || []).flatMap(d => Object.entries(d.p || {}).map(([platform, x]) => {
    const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(x.time || ''); if (!m) return null;
    let y = +d.date.slice(0, 4); if (+m[1] < +d.date.slice(5, 7) - 6) y++;
    return { at: new Date(tzAt(y + '-' + m[1] + '-' + m[2], +m[3], +m[4], TPE)).toISOString(), date: d.date, platform, status: x.status, note: x.note || '' };
  })).filter(Boolean);
}
const runMs = t => { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/.exec(t || ''); return m ? tzAt(m[1], +m[2], +m[3], TPE) : null; };
// 早晨日報那天的動畫：粉專那支，和 YouTube 同標題的那支（發出後幾小時才傳，過了半夜會是隔天的日期，所以不比日期）
function morningPosts(m, day) {
  const fb = ((m || {}).posts || []).filter(x => x.date === day), yt = (((m || {}).yt || {}).posts || []).filter(x => fb.length ? fb.some(f => f.title === x.title) : x.date === day), as = pf => x => Object.assign({}, x, { type: 'supply', platform: pf, date: day });
  return fb.map(as('facebook')).concat(yt.map(as('youtube')));
}
// 某一期（台北日期 d）的每一種內容：實際發出時間、各平台狀態、觀看
function slotItems(d, o, r, now) {
  const ev = socialEvents(o).filter(e => e.date === d);
  const out = [];
  SLOT_ORDER.forEach(id => {
    const S = SLOTS[id];
    if (S.from && d < S.from) return;
    if (S.until && d >= S.until && !(S.again && d >= S.again)) return;  // 精華 12/14 停發（使用者：重質不重量）；12/15 起精華 1、5 恢復（again）
    if (S.ok && !S.ok(d)) return;
    const plan = S.at(d), deadline = plan + S.hrs * 3600e3;
    const it = { id, d, S, plan, deadline, at: null, pfs: [], title: '', views: null };
    if (S.kind === 'mail') {
      const rs = (o.runs || []).filter(x => x.date === d && x.mode === S.mode), sent = rs.reduce((n, x) => n + (Number(x.sent) || 0), 0), line = rs.reduce((n, x) => n + (Number(x.line) || 0), 0);
      const w = d === o.today && o.waves ? o.waves[S.wave] : null;
      const times = rs.filter(x => (Number(x.sent) || 0) + (Number(x.line) || 0) > 0).map(x => runMs(x.time)).filter(Boolean).sort((a, b) => a - b);
      it.at = times[0] || null;
      it.mail = { sent, line, active: w ? w.active : null, got: w ? w.sent : null };
      if (w && !w.active && !sent && !line) it.none = '這個時段沒有讀者';
      else if (!w && !rs.length && S.wave !== 'asia') return;  // 過去的日子沒有紀錄：那天這個時段沒有讀者
      it.st = it.none ? 'none' : sent + line ? (w && w.sent < w.active ? 'part' : 'ok') : now < deadline ? 'wait' : 'miss';
      it.title = d === o.today && o.latest && o.latest.date === d ? o.latest.subject || '' : '';
    } else {
      const keys = S.keys(d);
      const n = S.kind === 'clip' ? id.slice(4) : '';
      it.pfs = keys.map(([key, label]) => {
        const es = ev.filter(e => e.platform === key && (!n || slotOfKey(key, e.note).slot === id));
        const okE = es.filter(e => e.status !== 'failed').sort((a, b) => a.at < b.at ? -1 : 1), bad = es.filter(e => e.status === 'failed').sort((a, b) => a.at < b.at ? 1 : -1)[0];
        const { pf } = slotOfKey(key);
        const first = okE.find(e => e.status !== 'skipped') || okE[0];
        return { key, pf, label: (SPF[pf] || [label])[0], c: (SPF[pf] || [])[1], at: first ? Date.parse(first.at) : null, st: first ? 'ok' : bad ? 'fail' : now < deadline ? 'wait' : 'miss', note: first ? (first.status === 'text' ? '改發純文字' : '') : bad ? bad.note : '' };
      });
      const ats = it.pfs.map(p => p.at).filter(Boolean).sort((a, b) => a - b);
      it.at = ats[0] || null;
      // 供應鏈用 Facebook 自己的排程準時發，紀錄要等 watch.yml 下一次跑才寫（常晚好幾小時）：發出時間照排程，不然昨晚那則會跑到今天清晨
      if (id === 'supply' && it.at) { it.at = plan; it.pfs.forEach(p => { if (p.at) p.at = plan; }); }
      const k = it.pfs.map(p => p.st);
      it.st = !k.length ? 'none' : k.every(s => s === 'ok') ? 'ok' : k.every(s => s === 'wait') ? 'wait' : k.some(s => s === 'ok') ? (k.some(s => s === 'fail' || s === 'miss') ? 'part' : 'going') : k.some(s => s === 'wait') ? (k.some(s => s === 'fail') ? 'part' : 'wait') : 'miss';
      // 標題、觀看：REACH 的貼文（日期＝台北的發出日期）
      if (r && r.posts) {
        const pd = zDay(it.at || plan, TPE), clipN = n ? Number(n) : 0;
        const ps = (id === 'supply' && acctOf(id, d) === ACCT.morning ? morningPosts(r.morning, pd) : r.posts).filter(x => x.date === pd && SPF[x.platform] && (id === 'supply' ? x.type === 'supply' : S.kind === 'post' ? x.type !== 'video' && x.type !== 'supply' && (id === 'tgEn' ? x.platform === 'telegram-en' : x.platform !== 'telegram-en')
            : x.type === 'video' && (clipN ? Number(x.clip) === clipN : !x.clip && (id === 'shortB' ? x.slot === 'b' : x.slot !== 'b') && (id === 'shortEn') === (langOf(x) === 'en'))));
        if (ps.length) {
          it.title = (ps.find(x => x.platform === 'facebook') || ps[0]).title || '';
          it.views = ps.reduce((s, x) => s + (x.views || 0), 0);
          it.pfs.forEach(p => { const x = ps.filter(y => y.platform === p.pf); if (x.length) { p.views = x.reduce((s, y) => s + (y.views || 0), 0); p.url = x[0].url || ''; } });
        }
      }
      if (!it.title) it.title = titleFor(id, d);
      if (!it.title && id === 'supply') it.title = (ev.find(e => e.platform === 'facebook-supply') || {}).note || '';
      if (!it.title && id !== 'supply' && S.kind === 'post' && d === o.today && o.latest && o.latest.date === d) it.title = o.latest.subject || '';
    }
    it.t = it.at || plan;
    out.push(it);
  });
  return out;
}
// 澳洲某一天（day＝那個時區的日期）裡所有的發文，照時間排
function dayTimeline(day, o, r, now, tz) {
  tz = tz || (typeof AUZ !== 'undefined' ? AUZ : 'Australia/Melbourne');
  const a = tzAt(day, 0, 0, tz), b = tzAt(dayShift(day, 1), 0, 0, tz);
  return [-2, -1, 0, 1].flatMap(k => slotItems(dayShift(day, k), o, r, now)).filter(it => it.t >= a && it.t < b).sort((x, y) => x.t - y.t);
}
// 傍晚那批哪 3 支排到完整版語音（獨立短片 1–6 的編號；d＝稿子日期）。和 tool/explainer/clips.py 的 FULL_SLOTS、full_order 同一張表，tool/test_flow_page.js 會比對。
// 這是排定的；當天額度用完或念錯數字，那支會改用一般聲音（實際用了哪幾支記在 日期-b-tts.json 的 full）
const FULL_SLOTS = [[0, 3, 4], [2, 4, 5], [0, 1, 3], [2, 4, 5], [0, 3, 4], [1, 2, 5]], FULL_FROM = '2026-12-28';
function fullVoice(d) {
  if (d < '2026-12-27') return [];
  if (d < FULL_FROM) return [1, 2, 3];
  const n = Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(FULL_FROM + 'T00:00:00Z')) / 864e5), S = FULL_SLOTS[(n + 4) % 6];  // 12/28 的日期序數除以 6 餘 4
  return [0, 1, 2, 3, 4, 5].filter(i => S.includes(i) !== (Math.floor(n / 6) % 2 === 1)).map(i => i + 1);
}
if (typeof module === 'object' && module.exports) module.exports = { acctOf, ACCT, useTitles, titleFor, dayTimeline, dayShift, subOf, slotName, SLOTS, FULL_SLOTS, fullVoice };
