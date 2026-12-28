// 後台「今天」「每日紀錄」和值班助理共用的判斷規則（使用者 2026-11-27：值班助理要用跟後台一模一樣的標準）。
// 後台頁面用 <script src="/admin/rules.js"> 載入（這裡的 const、function 成為頁面的全域名稱）；
// functions/health/tick.js 用 import 載入（最後一段 module.exports）。改這裡＝兩邊一起改，見 docs/admin.md〈值班助理〉。
// 只放「算狀態」需要的東西：資料進來、狀態出去，不碰畫面。
// 社群發文（資料：Apps Script「社群紀錄」，tool/social_log.js 寫入；見 docs/admin.md）
const SOCIAL = [
  ['telegram-zh', 'TG 中文', 'https://t.me/fiveminute_daily_zh'],
  ['telegram-en', 'TG 英文', 'https://t.me/fiveminute_daily'],
  ['threads', 'Threads', 'https://www.threads.com/@fiveminute.brief'],
  ['facebook', 'Facebook', 'https://www.facebook.com/profile.php?id=61596278114949'],
  ['instagram', 'Instagram', 'https://www.instagram.com/fiveminute.brief/'],
];
// 停發的平台（使用者 2026-12-12：社群太多，只留 Email、LINE、Facebook、YouTube；同一天再加 Instagram：「FB、YouTube 這種直接是短視頻的比較有機會成功」）：
// 這天起 Telegram 頻道（中英文）、Threads、Instagram 的圖文、短影音、精華都不發，
// 後台與值班助理也不再等它們。tool/send_mail.js、tool/short_post.js 照這裡跳過。值班助理私訊使用者的 Telegram 不受影響。要恢復就把 from 清成 ''
const SOCIAL_STOP = { from: '2026-12-12', prefixes: ['telegram', 'threads', 'instagram'] };
const socialStopped = (key, date) => !!SOCIAL_STOP.from && String(date) >= SOCIAL_STOP.from && SOCIAL_STOP.prefixes.some(p => String(key).startsWith(p));
// Facebook 每天早上的圖文 2026-12-28 起停發（使用者 2026-12-27：「停 FB 圖文…後台一起改，短片不動」）：11/15 起 45 則，一則中位數 4 次觀看、最多 24 次。
// 不能把 facebook 加進 SOCIAL_STOP：那邊比的是開頭，facebook-video、facebook-clip（短影音）會一起停。這裡只認 'facebook' 這一個 key（圖文）。
// 圖文的平台全部停了，tool/send_mail.js 就不等圖卡、不貼，site.yml 也不做圖卡（postsOn）。要恢復就把 FB_POST_STOP 清成 ''
const FB_POST_STOP = '2026-12-28';
const postStopped = (key, date) => socialStopped(key, date) || (key === 'facebook' && !!FB_POST_STOP && String(date) >= FB_POST_STOP);
const postsOn = date => ['threads', 'facebook', 'instagram'].some(k => !postStopped(k, date));
const liveOn = (list, date) => list.filter(p => !postStopped(p[0], date));
// 短影音（tool/short_post.js 寫入同一張「社群紀錄」）
const SHORT = [['threads-video', 'Threads'], ['facebook-video', 'Facebook'], ['instagram-reels', 'IG Reels'], ['telegram-zh-video', 'TG 中文']];
// 英文短影音（同一組帳號，Telegram 是英文頻道；紐約早上 8 點由 Apps Script 觸發發文）
const SHORT_EN = [['threads-video-en', 'Threads'], ['facebook-video-en', 'Facebook'], ['instagram-reels-en', 'IG Reels'], ['telegram-en-video', 'TG 英文']];
const SHORT_EN_TZ = 'America/New_York', SHORT_EN_HOUR = 8;
// 中文短版（使用者 2026-12-02：先專注短影音、提高曝光）：tool/explainer/clips.py 從每支主影片剪三支（12/3 起），
// clips.yml 台北一大早 3、4、5 點（昨天傍晚那支的精華 6、7、8）、9 點起（早上那支的精華 1），下午 3 點起：15、16、17 點精華 2、3、4，傍晚那支完整版發出後一小時精華 5（12/6 起；12/5 以前每支 3 段）（Apps Script waveTick 觸發；使用者：觀眾多是長輩，分一大早（3 點起）和下午 3 點起兩段發）。
// 傍晚那支的精華 6、7、8 隔天一大早（3、4、5 點）才發，社群紀錄記在影片那一天
// 八支寫同一個 key（社群紀錄看最新一次，備註寫精華 n）
const CLIPS = [['facebook-clip', 'Facebook'], ['instagram-clip', 'IG Reels'], ['youtube-clip', 'YouTube']];
const CLIPS_FROM = '2026-12-03';
// 2026-12-06 起每支影片剪 4 段、一天 8 支（使用者 2026-12-05「主影片照舊、精華加量」）：1–4 早上那支、5–8 傍晚那支；
// 12/5 傍晚那支還是 3 段（精華 4 已經在 12/5 發了，剩下兩段隔天一大早當精華 6、7 發）
const CLIPS8_FROM = '2026-12-06';
// 2026-12-07 起（使用者 2026-12-06 同意）：精華 1 改成隔天 6 點發、傍晚那支改回 17 點起（Facebook 對 09 點的精華 1 和 15 點的傍晚那支幾乎不推）
const SCHED7_FROM = '2026-12-07';
// 2026-12-13 台北 21 點起停發精華（使用者：「影片應該要重質不重量，我目前發的太頻繁了」「1 天兩隻，時間、內容都模仿他（價值股雷達）」）。
// 一天 8 支精華後，每支 FB 中位數掉到幾十到兩百多、追蹤一天個位數。clips.yml 還是會被觸發，但 short_post.js postClip 直接跳過
const CLIPS_STOP_AT = '2026-12-13T21:00:00+08:00';
// 2026-12-15 起恢復，一天 2 支（使用者 2026-12-14「好，照 7 點改」：主影片 60 秒以內＋兩支 10–15 秒「一個數字」短片）：
// 精華 1＝早上那支最好的一段（當天 20–22 點）、精華 5＝傍晚那支最好的一段（隔天 6–8 點）；Apps Script CLIP_PLAN 一樣
const CLIPS_RESUME_AT = '2026-12-15T00:00:00+08:00', CLIPS2_FROM = '2026-12-15';
const CLIPS3_FROM = '2026-12-16';
// 2026-12-17 起回到 12/03 的設定（使用者 2026-12-16：「維持之前那個最好流量的 reels 設定，全部都維持一樣」）：每支剪 3 段、一天 6 支精華，傍晚那支 17 點起
const SHORTS1203_FROM = '2026-12-17';  // 一天 3 支精華：精華 5 凌晨 3 點起、精華 6 6–8 點、精華 1 20–22 點（使用者 2026-12-16；Apps Script CLIP_PLAN 一樣）
const clipsStopped = (now) => { const t = now || Date.now(); return t >= Date.parse(CLIPS_STOP_AT) && t < Date.parse(CLIPS_RESUME_AT); };
const CLIPS_STOP_FROM = '2026-12-14';
// 2026-12-15 起 Facebook 不發訪談剪輯和 2–3 分鐘以上的長片（使用者 2026-12-14「好，照 7 點改」）：Meta 2026-03 起把「拼接別人的片段、念畫面上已有的內容」列為非原創，
// 一直這樣發的帳號可能整個粉專被判定「不推薦」；長片看完的比例只有 5–15%，FB 不推。tool/interview.js、tool/post_long.js 照這裡跳過 Facebook（YouTube 照常）
const FB_LONG_STOP = '2026-12-15';
const fbLongStopped = date => date >= FB_LONG_STOP;
// 英文短影音暫停 FB、IG、Threads 兩週（使用者 2026-12-02「那就先停掉」；成長計畫 G-2026-12-02-1）：中文粉專上英文版每支平均只看 2 秒、看完 3–6%，
// 試看停發後中文短影音有沒有變好。tool/short_post.js 照這裡跳過，後台〈今天〉這段期間英文短影音只列 TG 英文和 YouTube
const SHORT_EN_PAUSE = { from: '2026-12-02', to: '2026-12-15', keys: ['threads-video-en', 'facebook-video-en', 'instagram-reels-en'] };
// 英文短影音完全停掉（使用者 2026-12-04：「英文影片現階段我認為可以完全不做了」）：這天起不寫稿、不做片、不發，後台與值班助理也不再等它。要恢復就清成 ''
const SHORT_EN_STOP = '2026-12-04';
const enStopped = date => !!SHORT_EN_STOP && date >= SHORT_EN_STOP;
// 英文美洲版 2026-12-12 起停做（使用者 2026-12-11：省 Claude 額度，routine 只留台北 08:00、14:00 兩次）。
// 美洲時段的英文讀者由寄信程式自動改收歐洲版（tool/send_mail.js 的 enCandidates）；這一格標成「已停做」，值班助理就不會每天被叫醒。要恢復就清成 ''
const EN_AMERICAS_STOP = '2026-12-12';
const amStopped = date => !!EN_AMERICAS_STOP && date >= EN_AMERICAS_STOP;
const enPaused = (key, date) => date >= SHORT_EN_PAUSE.from && date <= SHORT_EN_PAUSE.to && SHORT_EN_PAUSE.keys.includes(key);
// YouTube Shorts（使用者 2026-12-02）：設定好授權、第一支發出去的那天才填日期，之前的日子不算 YouTube（空白＝還沒開始）
const YOUTUBE_FROM = '2026-12-02';
const withYT = (list, key, date) => YOUTUBE_FROM && date >= YOUTUBE_FROM ? list.concat([[key, 'YouTube']]) : list;
// short.yml 的執行標題：英文版有 /en（手動、定時）或結尾是 en（routine 的 commit「short 日期 en」）
const isEnRun = x => /(\/en\b|\ben$)/m.test(String(x.title || ''));  // m：commit 訊息有好幾行時，看每一行的結尾
// 傍晚那支中文（2026-12-03，使用者：一天 2+6）：issues/日期/b，routine 14:00 那次寫（2026-12-05 起，原本 15:00），台北 15 點起發（原本 17 點）；不發 Telegram（訂閱的人一天只收一支）
// 2026-12-19 起傍晚改發 6 支獨立短片（使用者 2026-12-18）：完整版不發，6 支當精華 5–10 發（Code.gs CLIP_PLAN_SOLO）
const SOLO_FROM = '2026-12-19';
// 短片的名字（使用者 2026-12-24：「這應該不是精華了吧，不是每個都獨立的嗎」）：12/19 起傍晚那批每支自己寫稿，叫「獨立短片 1–6」（1＝當天 20 點那支）；
// 從主影片剪的才叫「精華 1–8」。編號 n 是發文程式用的（1–4 早上、5–10 傍晚）。社群紀錄的備註和貼文刊頭照舊寫「精華 n」：
// Code.gs 的 retryClip、tool/reach.js 的 clipOf 靠它認是哪一支，不要改。
// soloClip：看稿子日期；soloPosted：只知道發出日期時用（6、7 隔天才發，12/19 一大早那兩支還是 12/18 剪的）
const soloClip = (n, issue) => Number(n) >= 5 && String(issue) >= SOLO_FROM;
const soloPosted = (n, date) => Number(n) >= 5 && (Number(n) === 6 || Number(n) === 7 ? String(date) > SOLO_FROM : String(date) >= SOLO_FROM);
const clipName = (n, solo) => solo ? '獨立短片 ' + (n - 4) : '精華 ' + n;
const SHORT_B = [['threads-video-b', 'Threads'], ['facebook-video-b', 'Facebook'], ['instagram-reels-b', 'IG Reels'], ['youtube-shorts-b', 'YouTube']];
const SHORT_B_FROM = '2026-12-03';
const isBRun = x => /(\/b\b|\bb$)/m.test(String(x.title || ''));  // short.yml 的執行標題：「short post issues/日期/b」或 commit「short 日期 b」
const tpDate = iso => new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(0, 10);
const tpTime = iso => new Date(iso).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });
const TPE = 'Asia/Taipei', LDN = 'Europe/London', NYC = 'America/New_York';
// 英文地區版（2026-11-26 起，使用者 2026-11-25）：亞洲版 08:40–09:30、歐洲版 15:00–16:00、美洲版 18:00–20:00 寫好（台北）
const EN_REGIONAL_FROM = '2026-11-26';
// 某個時區在 date 這一天的 hh:mm，換成時間戳（毫秒）
function tzAt(date, hh, mm, tz) {
  const g = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), hh, mm || 0);
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(g)).reduce((o, x) => (o[x.type] = x.value, o), {});
  return g - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - g);
}
const hm = ms => tpTime(new Date(ms).toISOString());
// 給擁有者看的時間：墨爾本時間（台北時間）（使用者 2026-12-04 人在墨爾本）。值班助理的 Telegram 訊息用這個；後台頁面另有可換時區的 dualTxt
const OWNER_TZ = 'Australia/Melbourne';
const ownerHm = ms => new Intl.DateTimeFormat('en-GB', { timeZone: OWNER_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)) + '（台北 ' + hm(ms) + '）';
// 寄送紀錄裡和「某位讀者」有關的錯誤（send_mail.js 寫成「信箱：原因」或「line:…：原因」）；其他的（貼文、三件事格式）歸到提醒
const readerErr = e => /^(\S+@\S+|line:\S+)( 的 LINE 通知)?：/.test(e);
function waveRuns(runs, date, mode) {
  const rs = runs.filter(r => r.date === date && r.mode === mode);
  const errs = rs.flatMap(r => String(r.errors || '').split('\n').filter(Boolean));
  const sum = k => rs.reduce((n, r) => n + (Number(r[k]) || 0), 0);
  return { n: rs.length, sent: sum('sent'), line: sum('line'), readerErrs: errs.filter(readerErr), otherErrs: errs.filter(e => !readerErr(e)) };
}

// 一天的 10 個項目（順序固定：今天這期 4 項、寄給讀者 3 項、貼到社群 4 項；2026-11-26 起英文分三個地區版、Telegram 英文頻道改在美洲那一波貼）。now 之前的期限都已經過了，所以「紀錄」看過去的日子也是同一套判斷
function dayItems(date, now, c) {
  c = c || { OV, JOBS, ARCH };  // 後台頁面用頁面上的資料；值班助理（functions/health/tick.js）自己帶
  const o = c.OV, J = c.JOBS, A = c.ARCH, isToday = date === o.today;
  const zhOut = isToday ? !!(o.latest && o.latest.date === date) : A.zh.has(date);
  const enOut = isToday ? !!(o.en && o.en.date === date) : A.en.has(date);
  const enRegs = !enOut ? [] : isToday ? (o.en.regions || []) : (A.enR.get(date) || []);
  const regional = date >= EN_REGIONAL_FROM;
  const sd = ((o.social && o.social.days) || []).find(d => d.date === date), P = sd ? sd.p : {};
  const runs = isToday && J && J.jobs && Array.isArray(J.jobs['short.yml']) ? J.jobs['short.yml'].filter(x => tpDate(x.created) === date) : [];
  const T = (h, m) => tzAt(date, h, m, TPE);
  const plat = list => liveOn(list, date).map(([k, label, url]) => {
    const x = P[k];
    return { label, url, s: !x ? 'miss' : x.status === 'failed' ? 'fail' : 'ok',
      note: !x ? '' : x.status === 'failed' ? x.note : (x.status === 'text' ? '改發純文字・' : '') + '已貼 ' + x.time + (x.note && x.status !== 'text' ? '・' + x.note : '') };
  });
  const shortT = plat(withYT(SHORT, 'youtube-shorts', date));  // 中文短影音各平台（短版那一列也看它）
  // 英文地區版的一項：推上了沒有（今天看 /en/latest.json、過去看 /en/archive.json 的 regions）
  const enReg = (r, node, start, deadline, local) => ({ key: 'en-' + r, node, label: node, group: 'content', date, start, deadline, since: EN_REGIONAL_FROM, local,
    targets: [{ label: node, s: enRegs.includes(r) ? 'ok' : 'miss' }], link: enRegs.includes(r) ? ['/en/issues/' + date + '/' + r + '/?r=1', '看這一版'] : null });
  // 寄信：今天看每位讀者（waves），過去的日子看寄送紀錄。今天寄出後才訂閱的人（late）不算在內：確認時的歡迎信已附最新一期
  const mail = (key, node, wave, mode, tz, local, h0, h1, m1) => {
    const r = waveRuns(o.runs, date, mode);
    const x = { key, node, label: '寄給' + node + '讀者', group: 'mail', kind: 'mail', date, start: tzAt(date, h0, 0, tz), deadline: tzAt(date, h1, m1 || 0, tz), waiting: !zhOut, run: r, local };
    const errT = r.readerErrs.map(e => ({ label: e.split('：')[0], s: 'fail', note: e }));
    if (isToday && o.waves && o.waves[wave]) {
      const w = o.waves[wave], late = w.late || 0;
      const lateNote = late ? late + ' 位在寄出後才訂閱：確認時的歡迎信已附最新一期，明天起照常收到' : '';
      if (!w.active) return { ...x, na: true, short: late ? '今天沒有要寄的讀者' : '這個時段沒有讀者', why: late ? '寄出時這個時段沒有讀者・' + lateNote : '這個時段沒有讀者', lateNote };
      const un = (w.unsent || []).map(u => ({ label: u.name, id: u.id, s: 'miss' }));
      while (un.length < w.active - w.sent) un.push({ label: '（其他讀者）', s: 'miss' });
      return { ...x, targets: Array.from({ length: w.sent }, () => ({ s: 'ok' })).concat(un), readers: [w.sent, w.active], errT, lateNote };
    }
    if (!r.n) return wave === 'asia' ? { ...x, targets: [{ label: '寄信', s: 'miss' }] } : { ...x, none: true, short: '沒有寄送紀錄', why: '沒有寄送紀錄（那天這個時段可能沒有讀者）' };
    return { ...x, targets: [{ label: 'Email ' + r.sent + ' 封・LINE ' + r.line + ' 則', s: r.sent + r.line ? 'ok' : 'miss' }].concat(errT) };
  };
  const failed = r => r && r.status === 'completed' && r.conclusion !== 'success';
  // 推稿那一次失敗或被取消、之後手動重做（build／post）成功了，就看成功的那一次（2026-12-14：推稿那次被取消、08:30 重做已發完，還一直報「影片工作失敗」）
  const zhRun = runs.filter(x => !isEnRun(x) && !isBRun(x)), zp = zhRun.find(x => x.event === 'push') || zhRun[0];
  const zr = failed(zp) && zhRun.find(x => x.conclusion === 'success' && Date.parse(x.created) > Date.parse(zp.created)) || zp;
  const bRun = runs.filter(isBRun), br = bRun.find(x => x.event === 'workflow_dispatch') || bRun[0];  // 傍晚那支看發文那一次
  const enRun = runs.filter(isEnRun), eb = enRun.find(x => x.event === 'push'), ep = enRun.find(x => x.event === 'workflow_dispatch');
  return [
    { key: 'zh', node: '中文版', label: '中文版', group: 'content', date, start: T(8, 0), deadline: T(9, 0),
      targets: [{ label: '中文版', s: zhOut ? 'ok' : 'miss', note: zhOut && isToday ? (o.latest.subject || '') + '・' + o.latest.items + ' 則' : '' }],
      link: zhOut ? ['/issues/' + date + '/', '看這期'] : null },
    // 英文：亞洲版跟著中文版寫；歐洲版在倫敦早上 8 點寄之前、美洲版在紐約早上 7 點寄之前寫好（各給一小時，夏令時間自動換算）。
    // 2026-11-26 以前是單一英文版（翻譯），記在「英文亞洲版」那一格
    regional ? enReg('asia', '英文亞洲版', T(8, 40), T(9, 30), '跟著中文版寫，寫好就寄給亞洲讀者')
      : { key: 'en', node: '英文亞洲版', label: '英文版（11/26 前是單一翻譯版）', group: 'content', date, start: T(8, 40), deadline: T(9, 30), waiting: !zhOut,
        targets: [{ label: '英文版', s: enOut ? 'ok' : 'miss', note: enOut && isToday ? o.en.subject || '' : '' }],
        link: enOut ? ['/en/issues/' + date + '/', '看這期'] : null },
    enReg('europe', '英文歐洲版', tzAt(date, 7, 0, LDN), tzAt(date, 8, 0, LDN), '倫敦早上 8 點寄出前寫好'),
    amStopped(date) ? { key: 'en-americas', node: '英文美洲版', label: '英文美洲版', group: 'content', date, start: tzAt(date, 5, 0, NYC), deadline: tzAt(date, 7, 0, NYC), na: true, short: '已停做', why: '英文美洲版 12/12 起停做，美洲讀者改收歐洲版', targets: [] } :
    enReg('americas', '英文美洲版', tzAt(date, 5, 0, NYC), tzAt(date, 7, 0, NYC), '紐約早上 7 點寄出前寫好'),
    mail('asia', '亞洲', 'asia', 'live', TPE, '台北早上，出刊就寄', 8, 9, 45),
    mail('europe', '歐洲', 'europe', 'live-europe', LDN, '倫敦早上 8–10 點', 8, 10),
    mail('americas', '美洲', 'americas', 'live-americas', NYC, '紐約早上 7–10 點', 7, 10),
    SOCIAL.every(p => postStopped(p[0], date)) ? { key: 'social', node: '圖文', label: '社群圖文', group: 'social', kind: 'plat', date, start: T(8, 0), deadline: T(10, 0), na: true, short: '已停發', why: '社群圖文 12/28 起全部停發（Threads、Instagram、Telegram 12/12 起，Facebook 12/28 起）；短影音照常', targets: [] } :
    { key: 'social', node: '圖文', label: '社群圖文', group: 'social', kind: 'plat', date, start: T(8, 0), deadline: T(10, 0), since: '2026-11-18', waiting: !zhOut, targets: plat(regional ? SOCIAL.filter(p => p[0] !== 'telegram-en') : SOCIAL) },
    // 2026-12-02 起改成 v6 動畫解說，每天一支（使用者 2026-12-02：額度夠就每天發）。v6 要查資料、逐格畫面，期限放寬到 11:30；
    // shortDay() 留著：以後要改成只有某幾天做，改 SHORT_DAYS 就好，其他天顯示「今天沒有排」
    shortDay(date) ? { key: 'short', node: '中文短影音', label: '中文短影音', group: 'social', kind: 'plat', date, start: T(8, 30), deadline: date >= CLIPS_STOP_FROM ? T(12, 0) : date >= SHORT_V6_FROM ? T(11, 30) : T(10, 30), since: '2026-11-24', waiting: !zhOut, targets: shortT, local: date >= CLIPS_STOP_FROM ? '稿子推上來、影片做好就發（約台北 9 點）' : undefined,
      jobFail: failed(zr), run: zr, why: failed(zr) ? '影片工作失敗' : '' }
      : { key: 'short', node: '中文短影音', label: '中文短影音', group: 'social', kind: 'plat', date, start: T(8, 30), deadline: T(11, 30), na: true, short: '今天沒有排', why: '中文短影音今天沒有排', targets: [] },
    // 中文短版：主影片一個平台都還沒發出去時先等（短版是從主影片剪的，主影片的問題在上一列報，不重複報）
    shortDay(date) && date >= CLIPS2_FROM ? { key: 'clips', node: date >= '2026-12-21' ? '獨立短片' : '中文短版', label: date >= '2026-12-29' ? '獨立短片（每天六支）' : date >= '2026-12-21' ? '獨立短片（每天五支）' : date >= SHORTS1203_FROM ? '中文短版（每天六支）' : date >= CLIPS3_FROM ? '中文短版（每天三支）' : '中文短版（每天兩支）', group: 'social', kind: 'plat', date, start: T(date >= CLIPS3_FROM ? 3 : 6, 0), deadline: T(date >= '2026-12-21' ? 22 : date >= SHORTS1203_FROM ? 21 : 22, 30), since: CLIPS_FROM,
      waiting: !shortT.some(t => t.s === 'ok'), local: date >= '2026-12-29' ? '台北 0、3、6、12、16 點（昨天傍晚那批）、20 點（今天傍晚那批的第 1 支）；6 支全發、時段每天輪流，每支隔 3–4 小時' : date >= '2026-12-21' ? '台北 3、6、12、16 點（昨天傍晚第 2–5 好的獨立短片）、20 點（今天傍晚最好的獨立短片）；每支隔 3–4 小時，早上那支不再剪精華發（同主題 FB 只推一支）' : date >= SHORTS1203_FROM ? '台北 3、4 點（昨天傍晚那支的精華 6、7）、9 點（精華 1）、15、16 點（精華 2、3）、傍晚那支發出 45 分鐘後（精華 5）；12/03 的排法' : date >= CLIPS3_FROM ? '台北 3 點起（昨天傍晚那支的精華 5）、6–8 點（精華 6）、20–22 點（早上那支的精華 1）' : '台北 6–8 點（昨天傍晚那支的精華 5）、20–22 點（早上那支的精華 1）', targets: plat(CLIPS) }
    : shortDay(date) && date < CLIPS_STOP_FROM ? { key: 'clips', node: '中文短版', label: date >= CLIPS8_FROM ? '中文短版（每天八支）' : date >= SHORT_B_FROM ? '中文短版（每天六支）' : '中文短版', group: 'social', kind: 'plat', date, start: T(date >= SHORT_B_FROM ? 9 : 12, date >= SHORT_B_FROM ? 0 : 30), deadline: T(date >= SHORT_B_FROM ? 21 : 23, 30), since: CLIPS_FROM,
      waiting: !shortT.some(t => t.s === 'ok'), local: date >= SCHED7_FROM ? '台北 15、16、17 點與隔天 6 點（早上那支）、傍晚那支發出後一小時與隔天 3、4、5 點（傍晚那支）' : date >= CLIPS8_FROM ? '台北 9、15、16、17 點（早上那支）、傍晚那支發出後一小時與隔天 3、4、5 點（傍晚那支）' : date >= SHORT_B_FROM ? '台北 9、15、16 點（早上那支）、傍晚那支發出後一小時與隔天 3、4 點（傍晚那支）' : '台北 12 點多起各發一支', targets: plat(CLIPS) }
      : { key: 'clips', node: '中文短版', label: '中文短版', group: 'social', kind: 'plat', date, start: T(9, 0), deadline: T(21, 30), na: true, short: '今天沒有排', why: date >= CLIPS_STOP_FROM ? '12/14 停發精華（試一天兩支 2–3 分鐘；12/15 起一天兩支精華）' : '中文短影音今天沒有排', targets: [] },
    // 傍晚那支：稿子 14:00 那次寫；12/5–12/6 試過 15 點起發，Facebook 幾乎不推，12/7 起改回 17 點起（Apps Script 等網站有落地頁才觸發，到 20 點為止）
    date >= SOLO_FROM ? { key: 'shortB', node: '傍晚短影音', label: '中文短影音（傍晚那支）', group: 'social', kind: 'plat', date, start: T(17, 0), deadline: T(21, 0), na: true, short: '改發獨立短片', why: '12/19 起傍晚不發完整版，改做 6 支獨立短片（看「獨立短片」那一格）', targets: [] } :
    { key: 'shortB', node: '傍晚短影音', label: '中文短影音（傍晚那支）', group: 'social', kind: 'plat', date, start: T(date >= SHORTS1203_FROM ? 17 : date >= CLIPS_STOP_FROM ? 18 : date >= SCHED7_FROM ? 17 : 15, 0), deadline: T(date >= SHORTS1203_FROM ? 21 : date >= CLIPS_STOP_FROM ? 22 : 21, 0), since: SHORT_B_FROM,
      local: date >= SHORTS1203_FROM ? '台北 17 點起（14:00 那次寫稿；12/17 起回到 12/03 的做法）' : date >= CLIPS2_FROM ? '台北 18 點起（14:00 那次寫稿；12/15 起 60 秒以內）' : date >= CLIPS_STOP_FROM ? '台北 18 點起（14:00 那次寫稿；12/14 照價值股雷達）' : date >= SCHED7_FROM ? '台北 17 點起（14:00 那次寫稿）' : '台北 15 點起，稿子推上來就發（14:00 那次寫稿，交易日講今日台股收盤）', targets: plat(SHORT_B), jobFail: failed(br), run: br, why: failed(br) ? '影片工作失敗' : '' },
    socialStopped('telegram-en', date) ? { key: 'tgEn', node: 'TG 英文', label: 'Telegram 英文頻道（美洲版）', group: 'social', kind: 'plat', date, start: tzAt(date, 7, 0, NYC), deadline: tzAt(date, 10, 0, NYC), na: true, short: '已停發', why: 'Telegram 頻道 12/12 起停發', targets: [] } :
    { key: 'tgEn', node: 'TG 英文', label: 'Telegram 英文頻道（美洲版）', group: 'social', kind: 'plat', date, start: tzAt(date, 7, 0, NYC), deadline: tzAt(date, 10, 0, NYC), since: EN_REGIONAL_FROM,
      local: '紐約早上 7 點，寄給美洲讀者時一起貼', targets: plat(SOCIAL.filter(p => p[0] === 'telegram-en')) },
    enStopped(date) ? { key: 'shortEn', node: '英文短影音', label: '英文短影音', group: 'social', kind: 'plat', date, start: tzAt(date, 8, 0, NYC), deadline: tzAt(date, 12, 0, NYC), na: true, short: '已停做', why: '英文短影音 12/4 起停做', targets: [] } :
    { key: 'shortEn', node: '英文短影音', label: '英文短影音', group: 'social', kind: 'plat', date, start: tzAt(date, 8, 0, NYC), deadline: tzAt(date, 12, 0, NYC), since: '2026-11-23', targets: plat(withYT(SHORT_EN, 'youtube-shorts-en', date).filter(p => !enPaused(p[0], date))),
      local: '紐約早上 8 點發', jobFail: failed(ep) || failed(eb), run: ep || eb,
      why: failed(ep) ? '發文工作失敗' : failed(eb) ? '早上試做影片失敗，紐約早上 8 點發文前要修' : eb && eb.status === 'completed' && !ep ? '早上試做影片成功，等紐約早上 8 點發' : '' },
  ];
}
// 中文短影音哪幾天做（台北日期，0＝週日）：2026-12-02 使用者先定週二、五，同一天改成每天
const SHORT_V6_FROM = '2026-12-02', SHORT_DAYS = [0, 1, 2, 3, 4, 5, 6];
function shortDay(date) { return date < SHORT_V6_FROM || SHORT_DAYS.includes(new Date(date + 'T12:00:00+08:00').getUTCDay()); }
function judge(x, now) {
  if (x.na) return 'na';
  if (x.none || (x.since && x.date < x.since)) return 'none';
  const T = x.targets || [], ok = T.filter(t => t.s === 'ok').length, bad = T.filter(t => t.s === 'fail').length;
  if (T.length && ok === T.length && !x.jobFail) return 'ok';
  if (x.jobFail && !ok) return 'fail';
  if (now < x.start || (x.waiting && now < x.deadline)) return 'pending';
  if (now < x.deadline) return bad || x.jobFail ? (!ok && ok + bad === T.length ? 'fail' : 'partial') : 'running';
  return ok ? 'partial' : 'fail';
}

// 一天的總結：最差的狀態決定結論
function dayVerdict(items, now) {
  const st = items.map(x => judge(x, now)), n = k => st.filter(s => s === k).length;
  const verdict = n('fail') ? ['bad', n('fail') + ' 項失敗' + (n('partial') ? '、' + n('partial') + ' 項部分成功' : '')]
    : n('partial') ? ['warn', n('partial') + ' 項部分成功']
    : n('running') + n('pending') ? ['wait', '目前都正常，還有 ' + (n('running') + n('pending')) + ' 項沒做完']
    : ['ok', '全部成功'];
  return { st, n, verdict };
}

// 社群圖文各平台怎麼重發（.github/workflows 的手動執行；工具本身會跳過今天已貼過的）
const REPOST = {
  threads: ['threads.yml', { action: 'post' }],
  facebook: ['facebook.yml', { action: 'post' }],
  instagram: ['facebook.yml', { action: 'ig-post' }],
  'telegram-zh': ['telegram.yml', { lang: 'zh' }],
};
const platKey = label => (SOCIAL.find(p => p[1] === label) || [])[0];

// ===== 能自己修的：回傳要做的事（或 null）=====
function planFix(x, c, now, today) {
  const jobs = (c.JOBS && c.JOBS.jobs) || {};
  const running = wf => Array.isArray(jobs[wf]) && jobs[wf].some(r => r.status !== 'completed');
  if (x.kind === 'mail' && x.date === today && now >= x.deadline && !x.waiting) {
    const w = c.OV.waves && c.OV.waves[x.key];
    const left = w ? w.active - w.sent : 0;
    if (!left || running('mail.yml')) return null;
    return { label: '補寄給這 ' + left + ' 位（今天收過的人不會重複收到）', acts: [{ wf: 'mail.yml', inputs: x.key === 'asia' ? { mode: 'live' } : { mode: 'live', wave: x.key } }] };
  }
  if (x.key === 'social' && x.date === today) {
    const ps = (x.targets || []).filter(t => t.s === 'fail' || (t.s === 'miss' && now >= x.deadline)).map(t => platKey(t.label)).filter(k => REPOST[k]);
    if (!ps.length) return null;
    return { label: ps.map(k => SOCIAL.find(p => p[0] === k)[1]).join('、') + ' 重發一次（已貼過的會自動跳過）',
      acts: ps.map(k => ({ wf: REPOST[k][0], inputs: { ...REPOST[k][1], issue: 'issues/' + x.date } })) };
  }
  if ((x.key === 'short' || x.key === 'shortB') && x.jobFail && x.run && x.run.id && !(x.targets || []).some(t => t.s === 'ok')) {
    // 用 main 上最新的稿子重新做一次並發文（不是重跑那一次：重跑會用當時的舊稿，稿子改短後還是失敗；2026-12-02）。傍晚那支（2026-12-03）一樣
    if (running('short.yml')) return null;
    const b = x.key === 'shortB';
    return { label: (b ? '傍晚那支' : '中文') + '短影音用最新的稿子重做一次並發文（已貼過的平台會跳過）', acts: [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + x.date + (b ? '/b' : '') } }] };
  }
  // 只差 YouTube：其他平台都 ok，YouTube 失敗或過了期限沒紀錄 → 同一期再 post 一次（Threads、FB、IG 讀最近貼文、Telegram 查社群紀錄，都會跳過；YouTube 讀最近上傳也會跳過）
  if ((x.key === 'short' || x.key === 'shortEn' || x.key === 'shortB') && x.date === today && !x.na) {
    const T = x.targets || [], yt = T.find(t => t.label === 'YouTube');
    if (yt && (yt.s === 'fail' || (yt.s === 'miss' && now >= x.deadline)) && T.every(t => t === yt || t.s === 'ok')) {
      if (running('short.yml')) return null;
      return { label: ({ short: '中文', shortEn: '英文', shortB: '傍晚那支' })[x.key] + '短影音 YouTube 重發一次（其他平台已貼過會跳過）',
        acts: [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + x.date + ({ short: '', shortEn: '/en', shortB: '/b' })[x.key] } }] };
    }
  }
  return null;
}
// 首頁「重跑」：比值班助理多一種——短影音某個平台沒發出去，不管是哪個平台都能再跑一次（已貼過的平台會跳過）；前一步還沒好（中文版還沒推上）就不能重跑
function fixFor(x, c, now, today) {
  if (x.waiting || x.na) return null;
  const f = planFix(x, c, now, today); if (f) return f;
  const l = ((c.JOBS && c.JOBS.jobs) || {})['short.yml'];
  if (x.key !== 'short' || x.date !== today || (Array.isArray(l) && l.some(r => r.status !== 'completed'))) return null;
  const ps = (x.targets || []).filter(t => t.s === 'fail' || (t.s === 'miss' && now >= x.deadline)).map(t => t.label);
  return ps.length ? { label: '中文短影音再發一次到 ' + ps.join('、') + '（已貼過的平台會跳過）', acts: [{ wf: 'short.yml', inputs: { action: 'post', issue: 'issues/' + x.date } }] } : null;
}

// ===== 首頁待辦分三塊：要你處理、正在處理、已自動修好（使用者 2026-12-25）=====
// recs＝值班助理的記憶（healthState 的 items）：fix 自己修的時間、esc 交給 Claude 的時間、ok 恢復的時間；sent＝在這台按過重跑的時間
// 修了或交給 Claude 90 分鐘還沒好，就回到「要你處理」
const TODO_WAIT = 90 * 60e3, SENT_WAIT = 20 * 60e3;
function todoBusy(k, recs, sent, now) {
  if (sent[k] && now - sent[k] < SENT_WAIT) return { at: sent[k], how: 'sent' };
  const r = recs[k]; if (!r || r.ok) return null;
  const at = Math.max(r.fix || 0, r.esc || 0);
  return at && now - at < TODO_WAIT ? { at, how: (r.esc || 0) >= (r.fix || 0) ? 'claude' : 'fix', label: r.fixLabel || '' } : null;
}
// 今天已經自動修好的；jobs 沒有恢復時間，看後來那次有沒有跑成功。bad＝現在還有問題的，不能算修好
function todoFixed(recs, jobs, today, bad) {
  return Object.entries(recs || {}).map(([k, r]) => {
    if (!r || !(r.fix || r.esc) || bad.includes(k)) return null;
    if (k.indexOf('job:') === 0) {
      const wf = k.split(':')[1], l = ((jobs && jobs.jobs) || {})[wf], last = Array.isArray(l) && l.find(x => x.status === 'completed');
      return r.day === today && last && last.conclusion === 'success' ? { k, wf, ok: 0, at: r.fix || r.esc, by: r.esc ? 'claude' : 'fix', label: r.fixLabel || '重新部署網站' } : null;
    }
    return r.ok && tpDate(new Date(r.ok).toISOString()) === today ? { k, key: k.slice(11), date: k.slice(0, 10), ok: r.ok, at: r.fix || r.esc, by: r.esc ? 'claude' : 'fix', label: r.fixLabel || '' } : null;
  }).filter(Boolean).sort((a, b) => (b.ok || b.at) - (a.ok || a.at));
}

// ===== 首頁的目標進度（使用者 2026-12-25：「現在多少、照這速度哪天到」）=====
// 目標是 FB 粉專追蹤 5,000（使用者 2026-12-04，docs/growth-system.md 北極星）。rows＝那個平台每天的 { date, value }，順序不拘，中間可以缺幾天
// 速度＝最新一筆和 n 天前那筆的差÷實際隔幾天。追蹤常集中在爆款那一兩天，只看 7 天會太樂觀，所以同時算 28 天
const FOLLOW_GOAL = 5000;
function goalPace(rows, goal) {
  const a = (rows || []).filter(x => x && x.date && x.value != null).sort((x, y) => x.date < y.date ? 1 : -1), last = a[0];
  if (!last) return null;
  const T = d => Date.parse(d + 'T00:00:00Z'), day = ms => new Date(ms).toISOString().slice(0, 10);
  const pace = n => {
    const b = a.find(x => T(x.date) <= T(last.date) - n * 864e5); if (!b) return null;
    const rate = (last.value - b.value) / ((T(last.date) - T(b.date)) / 864e5), left = rate > 0 ? Math.ceil((goal - last.value) / rate) : Infinity;
    return { rate, left, eta: left <= 730 ? day(T(last.date) + left * 864e5) : '' };  // 兩年以上就不寫日期
  };
  return { now: last.value, date: last.date, goal, pct: Math.min(100, last.value / goal * 100), done: last.value >= goal, week: pace(7), month: pace(28) };
}

// ===== 同一個數字每一格都要一樣（2026-12-25：〈總覽〉寫 117k、早上五分鐘寫 12.5 萬，都說是最近 7 天的觀看）=====
// 觀看：全部內容、全部平台。資料的 date 是台北的日期，「今天」要用資料自己的 today，不能用瀏覽器或墨爾本的日期，不然半夜到 3 點會差一天
// 〈總覽〉、早上五分鐘首頁、助手都用這個；回傳 { now 最近 7 天, prev 前 7 天, days 最近 14 天 [{ d, v }] }
function weekViews(reach) {
  const T = (reach && reach.today) || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), by = {};
  ((reach && reach.posts) || []).forEach(p => { by[p.date] = (by[p.date] || 0) + (Number(p.views) || 0); });
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.parse(T + 'T12:00:00Z') + (i - 13) * 864e5).toISOString().slice(0, 10); return { d, v: by[d] || 0 }; }), sum = a => a.reduce((s, x) => s + x.v, 0);
  return { today: T, now: sum(days.slice(7)), prev: sum(days.slice(0, 7)), days };
}
// 和前 7 天比的說法：3 倍以上寫倍數，「多 447%」看不懂；沒有前 7 天就不寫
function vsPrev(a, b) {
  if (!b) return ''; const p = Math.round((a - b) / b * 100);
  return a >= b * 3 ? '是前 7 天的 ' + Math.round(a / b * 10) / 10 + ' 倍' : p ? '比前 7 天' + (p > 0 ? '多 ' : '少 ') + Math.abs(p) + '%' : '和前 7 天一樣';
}
// 供應鏈分析最近 7 天上線幾篇：墨爾本日期，含今天往回 7 天
function weekPosts(posts, now) {
  const day = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date(t)), T = day(now || Date.now()), from = new Date(Date.parse(T + 'T12:00:00Z') - 6 * 864e5).toISOString().slice(0, 10);
  return (posts || []).filter(p => { const d = day(Date.parse(p.at)); return d >= from && d <= T; }).length;
}

if (typeof module === 'object' && module.exports) {
  module.exports = { weekViews, vsPrev, weekPosts, FOLLOW_GOAL, goalPace, planFix, fixFor, todoBusy, todoFixed, withYT, SOLO_FROM, soloClip, soloPosted, clipName, SHORTS1203_FROM, SOCIAL, SOCIAL_STOP, socialStopped, FB_POST_STOP, postStopped, postsOn, liveOn, SHORT, SHORT_EN, SHORT_B, SHORT_B_FROM, SCHED7_FROM, isBRun, CLIPS, CLIPS_FROM, CLIPS8_FROM, CLIPS_STOP_AT, CLIPS_STOP_FROM, CLIPS_RESUME_AT, CLIPS2_FROM, CLIPS3_FROM, FB_LONG_STOP, fbLongStopped, clipsStopped, YOUTUBE_FROM, SHORT_EN_PAUSE, enPaused, SHORT_EN_STOP, enStopped, EN_AMERICAS_STOP, amStopped, SHORT_V6_FROM, SHORT_DAYS, shortDay, isEnRun, tpDate, tpTime, TPE, LDN, NYC, EN_REGIONAL_FROM, tzAt, hm, OWNER_TZ, ownerHm, readerErr, waveRuns, dayItems, judge, dayVerdict };
}
