// 早上五分鐘（v7.1 訂閱版）
// - 網頁畫面在 Cloudflare Pages（site/index.html），它用 fetch 呼叫下面的 doPost API 讀寫資料。
//   直接打開 /exec 的舊畫面（doGet＋Page.html）還留著當備案。
//   為什麼不用 iframe 包 Apps Script：瀏覽器同時登入多個 Google 帳號時會顯示「很抱歉，目前無法開啟這個檔案」。
// - 每天的信改由 GitHub Actions 寄（.github/workflows/mail.yml + tool/send_mail.js）。它透過下面的 doPost API
//   讀訂閱者名單、回寫 last_sent。這裡的 daily()/run() 留著當手動備案，不再排觸發器。
// 指令碼屬性：GITHUB_TOKEN（讀私人 repo）、SEND_API_KEY（與 GitHub secret 相同）；SHEET_ID、WEB_URL 由程式自己寫入。
// 左側「服務」要加入 Gmail API（GmailApp/MailApp 會把主旨的 emoji 變亂碼）。
const REPO = 'Shawn0604/podcast-collection';
const TZ = 'Asia/Taipei';
// 失敗通知與測試信寄到這裡；setup 也會把它加成全區塊訂閱者。寄件信箱是執行這個專案的帳號。
const ADMIN = 'shawn901011@gmail.com';
const SHEET = '訂閱者';
// ref：這個人的推薦碼（8 碼，和 token 分開，分享出去也改不到設定）；referred_by：誰推薦他來的（對方的 ref）
// lang：讀者選的語言（空白＝中文，'en'＝英文版 FiveMinute Daily）。語言是讀者的設定，Email 照它寄；LINE 一律中文
// tz：網站偵測到的時區（IANA，例如 America/New_York）；wave：寄送時段 asia（空白，台北上午）／europe／americas
const COLS = ['email', 'sections', 'token', 'status', 'created', 'updated', 'last_sent', 'ref', 'referred_by', 'line', 'line_name', 'line_pic', 'lang', 'tz', 'wave', 'source'];
// ===== 寄送時段：讀者在哪裡，就在他當地的早上收到 =====
// asia：routine 推上來就寄（台北上午 9 點前，英文版 9:30 前後）；europe：倫敦上午 8 點；americas：紐約上午 7 點（夏令時間自動調整）
// 歐洲 2026-11-25 從 7 點改 8 點：英文歐洲版要等亞洲收盤才寫（台北 13:45 起），倫敦 7 點＝台北 15:00 太趕
const WAVES = ['asia', 'europe', 'americas'];
const WAVE_AT = { europe: 'Europe/London', americas: 'America/New_York' };
const WAVE_FROM = { europe: 8, americas: 7 }; // 當地幾點開始寄（waveTick 每小時檢查，到 10 點都還沒寄就補）
// 英文短影音的發文時段（紐約當地 8–11 點；觸發器每小時一次，通常 8 點多就發）。台北約 21:00，美國夏令時間 20:00
const SHORT_EN_AT = { tz: 'America/New_York', from: 8, to: 11 };
const SHORT_EN_ON = false;  // 英文短影音完全停掉（使用者 2026-12-04）：紐約 8 點不再觸發發文；要恢復改回 true（和 site/admin/rules.js 的 SHORT_EN_STOP 一起改）
// 中文短版（2026-12-02）：台北這幾個時段各觸發一次 clips.yml。原本用 GitHub 排程，12/2 晚上 20:30 那次整個沒跑
// 2026-12-03 起一天 2+6，分成「一大早」和「晚上」兩段發（使用者：「可以分為一大早跟晚上發」；
// 同一天再改：「一大早應該要是臺灣時間 3 點開始，晚上的話就是臺灣時間下午 3 點開始」）：
//   一大早：03、04、05 點發昨天傍晚那支剩下的精華 6、7、8 → 08 點多今天早上那支完整版（routine 寫好就發，沒辦法提前）→ 09 點起精華 1
//   下午 3 點起：傍晚那支完整版一做好就發（2026-12-05 起 15 點開始等、原本 17 點；使用者 2026-12-05 同意「收盤影片早點發」，學豪享生活新聞一出來就發；交易日是今日台股收盤）
//     精華 2、3、4 排 15、16、17 點，那一小時已經發了完整版就順延到下一小時 → 至少隔 45 分鐘後精華 5（傍晚那支）
// 每一支有自己的時段（from–to），網址上有那支的短版（日期[-b]-clips.json 裡有這一段）才觸發；還沒有就下一小時再看，過了時段就放棄。
// 一小時只觸發一支（同一個粉專不連發）。prev＝昨天那支（日期用昨天）。根據見 docs/shorts-v6.md〈一天兩支〉
const SHORTS_URL = 'https://fiveminute-shorts.pages.dev';
// 2026-12-06 起每支影片 4 段、一天 8 支（使用者 2026-12-05「主影片照舊、精華加量」）：1–4 早上那支、5–8 傍晚那支；
// 一大早 3、4、5 點發昨天傍晚那支的精華 6、7、8，精華 4 排 17 點，精華 5 等傍晚那支完整版
// 2026-12-07 起精華 1 改成隔天 6 點發（使用者 2026-12-06 同意）：09 點發的精華 1 是 45 分鐘前那支完整版的開頭，Facebook 連三天只給 10–25 次（同一支影片 IG 照常）
const CLIP_PER = 4;
const CLIPS_OFF_DAY = '2026-12-14';  // 只有這天不觸發精華（12/13 晚上起試「一天兩支 2–3 分鐘、不發精華」；site/admin/rules.js CLIPS_STOP_FROM 一樣）
// 2026-12-15 起一天 2 支精華（使用者 2026-12-14「好，照 7 點改」：主影片 60 秒以內＋兩支 10–15 秒「一個數字」短片，一天共 4 支）：
//   精華 5＝昨天傍晚那支最好的一段，隔天 6–8 點（12/3 的 7、8 點兩支 1.2 萬、9,750 次）；精華 1＝今天早上那支最好的一段，20–22 點
//   （12/2 19 點、12/5 20 點的兩支 4.8 萬、1.5 萬次）。gapB：傍晚那支完整版發出未滿 45 分鐘先不發（同一粉專連發，FB 幾乎不推第二支）
const CLIP_PLAN_1216 = [
  // 2026-12-16 起一天 3 支（使用者 2026-12-16「當然是現在就改」）：精華 5 改 3 點起（12/2–12/15 FB 3–4 點的精華中位數約 550 次、最高 14,973；6 點 197），
  // 3 點沒發到就一路補到 8 點；精華 6＝傍晚那支第 2 段（clips.py N=2 原本備用）6–8 點；精華 1 照舊 20–22 點
  { n: 5, from: 3, to: 8, prev: true }, { n: 6, from: 6, to: 8, prev: true }, { n: 1, from: 20, to: 22, gapB: true },
];
// 2026-12-17 起回到 12/03 的時段（使用者 2026-12-16：「維持之前那個最好流量的 reels 設定，全部都維持一樣」；12/02 FB 5.7 萬、12/03 3 萬觀看，之後每天 3,500 以下）。
// 12/03 是 v8.22.2：每支影片 3 段（clips.py N=3）→ 早上那支 1、2、3，傍晚那支 5、6、7（編號照 CLIP_PER 4：5–8 是傍晚那支）。
// 一大早 3、4 點＝昨天傍晚那支第 2、3 段；9 點起精華 1；15、16 點精華 2、3；傍晚那支完整版 17 點起、發出 45 分鐘後精華 5（12/03 的精華 4）
const CLIP_PLAN = [
  { n: 6, from: 3, to: 5, prev: true }, { n: 7, from: 4, to: 6, prev: true }, { n: 1, from: 9, to: 12 },
  { n: 2, from: 15, to: 16 }, { n: 3, from: 16, to: 18 }, { n: 5, from: 18, to: 21, afterB: true },
];
const SHORTS_1203_FROM = '2026-12-17';  // tool/check_short.js、tool/short_video.py、tool/short_post.js 的 REVERT_FROM 同一天
// 2026-12-19 起傍晚改發 6 支獨立短片（使用者 2026-12-18：「為啥不要直接獨立做更短的影片」→「照這個方式做」。12/02–12/17 FB 精華占觀看 87%、追蹤 84%；破 1,000 的 7 支精華都是 10–13 秒、6 支是 4–5 句、4 個以上數字）：傍晚那支完整版不發（short_post.js 跳過），
//   6 支＝精華 5、8、9、10（當天 18–21 點，一小時一支）＋精華 6、7（隔天 3、4 點，和原本一樣）。早上那支照 12/03（精華 1、2、3）
const SOLO_FROM = '2026-12-19';
const CLIP_PLAN_SOLO = [
  { n: 6, from: 3, to: 5, prev: true }, { n: 7, from: 4, to: 6, prev: true }, { n: 1, from: 9, to: 12 },
  { n: 2, from: 15, to: 16 }, { n: 3, from: 16, to: 17 }, { n: 5, from: 18, to: 19 }, { n: 8, from: 19, to: 20 }, { n: 9, from: 20, to: 21 }, { n: 10, from: 21, to: 23 },
];
// 2026-12-21 起一天 6 支、每支隔 3–4 小時（使用者 2026-12-20「照這個改」）：12/02–12/18 FB 97 支 Reel，跟上一支隔 1 小時以內的 41% 幾乎沒被推（觀看 <30），
//   隔 3–4 小時的 0%；一天 8–10 支的日子死片 50%，2–7 支的日子 5%。12/20 一天 9 支（傍晚每小時一支）一半只有個位數觀看
//   3 點、6 點、12 點＝昨天傍晚獨立短片第 2、3、4 好的（clips.py 獨立短片照分數排，精華 5 最好）；9 點早上那支完整版（SHORT_A）；16 點早上那支精華 1；20 點今天傍晚最好的一支（精華 5）。
//   拿掉：完整版後面緊接的精華 1（9–12 點）、精華 2、3（15、16 點）、獨立短片 9、10。12/26 比死片比例與每天總觀看
const SPACED_FROM = '2026-12-21';
const CLIP_PLAN_SPACED = [
  { n: 6, from: 3, to: 5, prev: true }, { n: 7, from: 6, to: 8, prev: true }, { n: 8, from: 12, to: 14, prev: true },
  { n: 9, from: 16, to: 18, prev: true }, { n: 5, from: 20, to: 22 },
];
// 2026-12-21 起 16 點改發昨天傍晚第 5 好的獨立短片（精華 9），不再發早上那支剪的精華 1（使用者 2026-12-21「照這個改」）：FB 洞察 12/18 完整版「台灣央行升息」1,096 次（99% 非追蹤者），
//   同一件事剪的精華 1、2 只有 3、7 次，沒有任何限制提示＝FB 推過一支就不太推同主題第二支（Meta Reels 系統卡列「與其他 Reels 的相似度」）。同一主題一天最多 2 支
// 2026-12-29 起一天 7 支（使用者 2026-12-28：「6 支全發，加台北 00:00 時段」）：0 點＝昨天傍晚第 6 支獨立短片（精華 10），前後離 20 點、3 點各 4、3 小時。
//   只等到 1 點，再晚會貼著 3 點那支。7 支是上限（一天 2–7 支的日子死片 5%，8–10 支 50%）
const ALL6_FROM = '2026-12-29';
const CLIP_PLAN_ALL6 = [{ n: 10, from: 0, to: 1, prev: true }].concat(CLIP_PLAN_SPACED);
const clipPlanOf = d => d >= ALL6_FROM ? CLIP_PLAN_ALL6 : d >= SPACED_FROM ? CLIP_PLAN_SPACED : d >= SOLO_FROM ? CLIP_PLAN_SOLO : d >= SHORTS_1203_FROM ? CLIP_PLAN : CLIP_PLAN_1216;
// 傍晚那支中文（issues/日期/b，2026-12-03）：台北 17 點起發完整版（routine 14:00 那次寫；12/5–12/6 試過 15 點起，Facebook 兩天各只給 10、12 次，17 點時 559、827 次，使用者 2026-12-06 同意改回 17 點）。網站上有落地頁 /v/日期/b/＝稿子推上來了才觸發，
// 還沒有就下一小時再看，到 20 點為止（short.yml 發文時會自己產生影片，推上來時影片沒做成也補得回來）
// 2026-12-14 起 18 點（使用者 2026-12-13：「1 天兩隻，時間、內容都模仿他」：價值股雷達 FB 傍晚那支約 18 點發）
// 2026-12-17 起回到 12/03 的 17–20 點（使用者 2026-12-16：回到流量最好時的設定）
const SHORT_B_AT = { from: 18, to: 21 }, SHORT_B_AT_1203 = { from: 17, to: 20 }, SHORT_B_KEY = 'wave_shortb_';
// 早上那支（2026-12-14 使用者：「早上那隻我希望早一點發」）：short.yml 推上來做好就發（約 9 點）；這裡 9–15 點只當保險（推上來那次沒發成就補觸發，貼過的會跳過）。原本：推上來時 short.yml 只做影片，台北 10 點起網站有落地頁 /v/日期/ 才觸發發文（wave=short-a），到 15 點為止；
// 10 點以後才推上來的稿子 short.yml 推上來就直接發，這裡再觸發一次也只會跳過（short_post.js 看過貼過沒）
const SHORT_A_AT = { from: 9, to: 15 }, SHORT_A_KEY = 'wave_shorta_', SHORT_A_FROM = '2026-12-14';
const SHORT_EN_KEY = 'wave_shorten_'; // 指令碼屬性：今天（台北日期）觸發英文短影音的時間；waveTick 只留今天的
const cleanTz = tz => /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(String(tz || '')) ? String(tz) : '';
function waveOf(tz) {
  tz = String(tz || '');
  if (/^(America|Pacific\/Honolulu|US\/|Canada\/)/.test(tz)) return 'americas';
  if (/^(Europe|Africa|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe))/.test(tz)) return 'europe';
  return 'asia';
}
const waveOfRow = r => WAVES.indexOf(String(r.wave || '')) > 0 ? String(r.wave) : 'asia';
const cleanWave = w => WAVES.indexOf(String(w || '')) >= 0 ? String(w) : '';
const langOf = v => String(v || '') === 'en' ? 'en' : 'zh';
// 訂閱來源「來源:落地頁」（例如 threads:issue、google:learn），網站算好傳來（docs/growth.md）。只在第一次訂閱時寫入
const cleanSrc = v => /^[a-z0-9_.-]{1,30}(:[a-z]{1,12})?$/.test(String(v || '')) ? String(v) : '';
// 依欄名組一列（新增欄位時不用數第幾格）
const newRow = o => COLS.map(c => o[c] === undefined ? '' : o[c]);
// 訂閱者可勾選的區塊；key 與 routine/prompt.txt 第 3 節一致。takeaways 每個人都會收到。
const SECTIONS = [
  { key: 'markets', label: '市場數字', desc: '美股、美債、VIX、油價、台幣與澳幣，附一年前比較' },
  { key: 'macro', label: '經濟與利率', desc: '美國和澳洲的升降息、物價、就業，還有全球市場大事' },
  { key: 'tw', label: '台股與半導體', desc: '台股、台積電與供應鏈、全球半導體與記憶體' },
  { key: 'ai', label: 'AI 與科技產業', desc: 'AI 公司與模型、雲端與資料中心、大型科技、創投' },
  { key: 'podcasts', label: 'Podcast 精選', desc: 'All-In、Odd Lots、股癌、M觀點等節目的新集數，附建議收聽段落' },
  { key: 'calendar', label: '接下來要看', desc: '未來幾天的重要數據與事件' },
];
const KEYS = SECTIONS.map(s => s.key);
const RETRY_MINUTES = 15;
const MAX_RETRIES = 4;

const props = () => PropertiesService.getScriptProperties();
const owner = () => Session.getEffectiveUser().getEmail();
const today = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const newToken = () => Utilities.getUuid().replace(/-/g, '');
const newRef = () => Utilities.getUuid().replace(/-/g, '').slice(0, 8);
const REF = /^[0-9a-f]{8}$/;
// 追蹤項目（Podcast 節目、YouTube 頻道、NBA 球隊、主題）的 key，清單在 site/menu.json；這裡只檢查格式
const FOLLOW_KEY = /^(pod|yt|nba|topic):[a-z0-9-]{1,30}$/;
const cleanKeys = keys => {
  const ks = (keys || []).map(String);
  return KEYS.filter(k => ks.indexOf(k) >= 0).concat(ks.filter((k, i) => FOLLOW_KEY.test(k) && ks.indexOf(k) === i)).slice(0, 150);
};
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ===== 讀者看得到的固定文字（中文／英文）=====
// 英文版叫 FiveMinute Daily。英文讀者只用 Email（LINE 一律中文，Telegram 頻道只有英文）
const EN_NAME = 'FiveMinute Daily';
const MSG = {
  zh: {
    name: '早上五分鐘',
    badEmail: 'Email 格式不正確', googleBad: 'Google 帳號驗證失敗，請再試一次，或改用 Email 訂閱', googleNone: '這個 Google 帳號的信箱尚未訂閱，請先回首頁訂閱',
    pickOne: '請至少選擇一個項目', pickOneSave: '請至少選擇一個項目；如不想再收到，請按「取消訂閱」',
    sent: '訂閱完成，信件已寄至你的信箱（也請檢查垃圾郵件）', typo: d => 'Email 好像打錯了，@ 後面是不是 ' + d + '？請改好再送出一次', expired: '連結已失效', expiredResub: '連結已失效，請重新訂閱',
    linkSubj: '早上五分鐘：訂閱設定連結',
    linkChanged: '你已訂閱早上五分鐘，並在網站上選擇了不同的項目；點擊下方按鈕即可開啟剛才的選擇，確認後按「儲存」即會套用', linkChangedBtn: '套用新的選擇',
    linkLang: '你目前訂閱英文版（FiveMinute Daily），並在中文網站上再次訂閱；點擊下方按鈕並按「儲存」後，即改為中文版', linkLangBtn: '改為中文版',
    linkSame: '你已訂閱早上五分鐘，如需修改內容或取消訂閱，請點擊下方按鈕', linkSameBtn: '開啟訂閱設定',
    loginDone: '若此信箱已訂閱，登入連結已寄出，請至信箱點擊連結（也請檢查垃圾郵件）', loginSubj: '早上五分鐘：登入連結', loginBtn: '登入',
    loginOff: '你先前已取消訂閱早上五分鐘；點擊下方按鈕登入，勾選想接收的區塊並按「儲存」即可恢復',
    loginOn: '點擊下方按鈕登入早上五分鐘網站；登入後此瀏覽器會記住你，每期內容依你的選擇編排，也能直接修改設定',
    saved: '已儲存，下一期將依新的設定寄送', savedLang: '已儲存，下一期起改為中文版', wishGot: '，你的建議也已收到',
    unsub: '已取消訂閱，之後不會再寄信給你；如想恢復，在此頁重新勾選並儲存即可',
    noComment: '請先填寫內容', thanks: '已收到，謝謝你的回饋',
    welcomeSubj: '歡迎訂閱早上五分鐘', welcomeSubjIssue: '歡迎訂閱早上五分鐘｜最新一期',
    welcome: '歡迎訂閱！每天於{when}送達，週日為一週回顧；以下是依你的選擇編排的最新一期；若非本人訂閱，可從信末的「修改訂閱設定或取消訂閱」取消',
    welcomeNoIssue: '歡迎訂閱！每天於{when}送達，週日為一週回顧；明天早上就會收到第一期；若非本人訂閱，可點下方按鈕取消', manageBtn: '訂閱設定',
    copyLink: '若按鈕無法開啟，請複製此網址：',
  },
  en: {
    name: EN_NAME,
    badEmail: 'That email address does not look right.', googleBad: 'Google sign-in could not be verified. Please try again, or use your email instead.', googleNone: 'This Google account is not subscribed yet. Subscribe from the home page first.',
    pickOne: 'Please pick at least one section.', pickOneSave: 'Please pick at least one section. To stop the emails, use "Unsubscribe".',
    sent: 'You are subscribed. Check your inbox for our email (look in spam too).', typo: d => 'That email looks mistyped. Did you mean ' + d + '? Please fix it and try again.', expired: 'This link has expired.', expiredResub: 'This link has expired. Please subscribe again.',
    linkSubj: EN_NAME + ': your preferences link',
    linkChanged: 'You are already subscribed to ' + EN_NAME + ', and you just picked different sections on the website. The button below opens your new picks; press "Save" to use them.', linkChangedBtn: 'Use my new picks',
    linkLang: 'You already get the Chinese edition (早上五分鐘). You just subscribed on the English site: open the link below and press "Save" to switch to the English edition.', linkLangBtn: 'Switch to English',
    linkSame: 'You are already subscribed to ' + EN_NAME + '. To change your sections or unsubscribe, use the link below.', linkSameBtn: 'Change preferences',
    loginDone: 'If this address is subscribed, we have sent it a sign-in link. Check your inbox (and spam).', loginSubj: EN_NAME + ': your sign-in link', loginBtn: 'Sign in',
    loginOff: 'You unsubscribed from ' + EN_NAME + ' earlier. Sign in with the button below, pick your sections and press "Save" to start again.',
    loginOn: 'Sign in to the ' + EN_NAME + ' website with the button below. This browser will then remember you, show every issue with your picks, and let you change your settings.',
    saved: 'Saved. Your next email will use these picks.', savedLang: 'Saved. You will get the English edition from the next issue.', wishGot: 'We got your suggestion too.',
    unsub: 'You are unsubscribed and will not get any more emails. To come back, pick your sections on this page and press "Save".',
    noComment: 'Please write something first.', thanks: 'Got it, thank you!',
    welcomeSubj: 'Welcome to ' + EN_NAME, welcomeSubjIssue: 'Welcome to ' + EN_NAME + ' | here is the latest issue',
    welcome: 'Welcome! ' + EN_NAME + ' arrives every day {when}; Sunday is a week in review. Below is the latest issue with the sections you picked. Not you? Use the link at the end of this email to unsubscribe.',
    welcomeNoIssue: 'Welcome! ' + EN_NAME + ' arrives every day {when}; Sunday is a week in review. Your first issue comes with the next edition. Not you? Use the button below to unsubscribe.', manageBtn: 'Change preferences',
    copyLink: 'If the button does not work, copy this link:',
  },
};
const M = lang => MSG[langOf(lang)];
// 各時段的送達時間（歡迎信、設定頁用）
const WHEN = {
  zh: { asia: '台北時間上午 9 點前', europe: '歐洲當地上午 8 點左右（倫敦時間）', americas: '美洲當地上午 7 點左右（紐約時間）' },
  en: { asia: 'by about 9:30 AM Taipei time', europe: 'around 8 AM London time', americas: 'around 7 AM New York time' },
};

// ===== 第一次設定：在編輯器選 setup 執行一次 =====
// 建立訂閱者試算表、把自己加成全區塊訂閱者、刪掉所有觸發器（每天的信改由 GitHub 寄，不再排 daily）。
function setup() {
  let id = props().getProperty('SHEET_ID');
  if (!id) {
    const ss = SpreadsheetApp.create('早上五分鐘 訂閱者');
    ss.getSheets()[0].setName(SHEET).appendRow(COLS);
    id = ss.getId();
    props().setProperty('SHEET_ID', id);
  }
  const me = ADMIN;
  if (!findRow('email', me)) {
    const now = new Date();
    sheet().appendRow(newRow({ email: me, sections: KEYS.join(','), token: newToken(), status: 'active', created: now, updated: now, ref: newRef() }));
  }
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ensureTriggers();
  Logger.log('試算表：https://docs.google.com/spreadsheets/d/' + id + '\n觸發器：已全部刪除（每天的信由 GitHub Actions 寄）'
    + (props().getProperty('SEND_API_KEY') ? '' : '\n注意：指令碼屬性還沒有 SEND_API_KEY，GitHub 讀不到訂閱者名單'));
}

// ===== 試算表 =====
function sheet() {
  const id = props().getProperty('SHEET_ID');
  if (!id) throw new Error('還沒有訂閱者試算表：請先在函式選單選 setup 執行一次。');
  return SpreadsheetApp.openById(id).getSheetByName(SHEET);
}
function rows() {
  const v = sheet().getDataRange().getValues();
  return v.slice(1).map((r, i) => {
    const o = { row: i + 2 };
    COLS.forEach((c, j) => o[c] = r[j]);
    o.keys = String(o.sections || '').split(',').filter(Boolean);
    return o;
  });
}
function findRow(col, val) {
  if (!val) return null;
  const v = String(val).trim().toLowerCase();
  const hit = rows().find(r => String(r[col]).trim().toLowerCase() === v) || null;
  // 收起來的重複信箱：舊信裡的連結（設定、取消）要作用在留下來的那一筆，不然按了取消還是會收到
  return hit && col === 'token' && hit.status === 'merged' ? findMail(hit.email) : hit;
}
// 同一個信箱的不同寫法：Gmail 不分點、+ 後面不算（a.b+x@gmail.com 就是 ab@gmail.com），打錯的網域當成對的那個
function mailbox(email) {
  const p = String(email || '').trim().toLowerCase().split('@');
  if (p.length !== 2) return p.join('@');
  const d = p[1] === 'googlemail.com' ? 'gmail.com' : typoOf(p.join('@')) || p[1];
  return (d === 'gmail.com' ? p[0].split('+')[0].replace(/\./g, '') || p[0] : p[0]) + '@' + d;
}
// 用 Email 找讀者：先找一模一樣的，再找同一個信箱的另一種寫法，免得同一個人訂兩次
function findMail(email) {
  if (!email) return null;
  const v = String(email).trim().toLowerCase(), all = rows(), hit = all.find(r => String(r.email).trim().toLowerCase() === v);
  if (hit && hit.status !== 'merged') return hit;
  const k = mailbox(v), same = all.filter(r => r.status !== 'merged' && !isLineOnly(r) && !typoOf(String(r.email).trim().toLowerCase()) && mailbox(r.email) === k);
  return same.find(r => r.status === 'active') || same[0] || hit || null;
}
function refOf(r) {
  if (REF.test(String(r.ref || ''))) return r.ref;
  const s = sheet();
  if (s.getRange(1, COLS.length).getValue() === '') s.getRange(1, 1, 1, COLS.length).setValues([COLS]);
  r.ref = newRef();
  s.getRange(r.row, COLS.indexOf('ref') + 1).setValue(r.ref);
  return r.ref;
}
// 試算表第一列的欄名補齊（加新欄位後，舊試算表要補上）
function ensureHeader() {
  const s = sheet();
  if (s.getRange(1, COLS.length).getValue() === '') s.getRange(1, 1, 1, COLS.length).setValues([COLS]);
}
// LINE 綁定碼：由 token 算出來（不洩漏 token，也不用另外存）。讀者在 LINE 傳「綁定 xxxxxxxx」給官方帳號
function lineCode(token) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'line:' + token)
    .slice(0, 4).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
// ===== 個人版網頁（LINE「看全文」用）=====
// LINE 收到的內容要和 Email 一樣（照勾選、含你追的更新），但 LINE 卡片放不下整封信，所以：
// tool/send_mail.js 寄的時候把這個人的版本（網頁格式，不含評分和修改連結）存到「個人版」分頁，
// LINE 卡片的「看全文」連到 /issues/日期/?v=閱讀碼，網站用 myIssue 拿來顯示。
// 閱讀碼由 token 算出來，但反推不回 token：連結被轉傳，別人也只能看這一期，改不了設定。
const PERSONAL = '個人版';
function viewId(token) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'view:' + token)
    .slice(0, 8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function personalSheet() {
  const ss = sheet().getParent();
  let s = ss.getSheetByName(PERSONAL);
  if (!s) { s = ss.insertSheet(PERSONAL); s.appendRow(['key', 'updated', 'html']); }
  return s;
}
// A 欄「閱讀碼|日期」（整串是文字，試算表不會把它變成日期）；C 欄起是 HTML，每格前面加 ~（避免被當成公式），讀的時候拿掉
const CHUNK = 40000; // 一格最多 5 萬字，切開存
function personalRow(s, key) {
  const n = s.getLastRow();
  const keys = n > 1 ? s.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
  return { keys, i: keys.indexOf(key) };
}
function putIssue(token, date, html) {
  if (!findRow('token', token)) return { ok: false, error: 'unknown token' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !html) return { ok: false, error: 'bad args' };
  const v = viewId(token), s = personalSheet(), key = v + '|' + date;
  const parts = []; for (let i = 0; i < html.length; i += CHUNK) parts.push('~' + html.slice(i, i + CHUNK));
  const cutoff = new Date(Date.now() - 60 * 86400e3).toISOString().slice(0, 10);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const f = personalRow(s, key);
    const row = [key, new Date()].concat(parts);
    if (f.i >= 0) {
      s.getRange(f.i + 2, 3, 1, Math.max(s.getLastColumn() - 2, 1)).clearContent();
      s.getRange(f.i + 2, 1, 1, row.length).setValues([row]);
    } else s.appendRow(row);
    // 只留 60 天（從下往上刪，前面的列號才不會跑掉）
    for (let k = f.keys.length - 1; k >= 0; k--) if ((f.keys[k].split('|')[1] || '9') < cutoff) s.deleteRow(k + 2);
  } finally { lock.releaseLock(); }
  return { ok: true, v };
}
function myIssue(v, date) {
  if (!/^[0-9a-f]{16}$/.test(String(v || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return { ok: false, msg: '' };
  const s = personalSheet(), f = personalRow(s, v + '|' + date);
  if (f.i < 0) return { ok: false, msg: '' };
  const vals = s.getRange(f.i + 2, 3, 1, Math.max(s.getLastColumn() - 2, 1)).getValues()[0];
  return { ok: true, html: vals.map(x => String(x).replace(/^~/, '')).join('') };
}

// LINE 顯示名稱和大頭貼（webhook 每次收到這個人的訊息時從 LINE 拿到、順手帶過來）：設定頁和網站右上角顯示「你是誰」用
function saveLineProfile(userId, prof) {
  if (!/^U[0-9a-f]{32}$/.test(String(userId || '')) || !prof) return;
  const name = String(prof.name || '').slice(0, 60), pic = /^https:\/\/[\w.-]+\.line-scdn\.net\//.test(String(prof.pic || '')) ? String(prof.pic) : '';
  if (!name) return;
  ensureHeader();
  rows().filter(x => x.line === userId && (x.line_name !== name || x.line_pic !== pic)).forEach(x => update(x, { line_name: name, line_pic: pic }));
}

// ===== LINE（中英文都有：讀者的 lang 決定 LINE 回覆、卡片、選單的語言）=====
const LMSG = {
  zh: {
    badCode: '綁定碼不正確', noCode: '找不到此綁定碼，請至「訂閱設定」頁重新點選「用 LINE 綁定」',
    bound: '綁定完成！之後每天早上除了 Email，也會在 LINE 收到最新一期',
    none: '你目前沒有使用 LINE 訂閱', stopped: '已取消訂閱，之後不會再傳送；如想恢復，請傳送「訂閱」',
    offEmail: '已關閉 LINE 通知，Email 仍照常寄送；如需重新開啟，請至「訂閱設定」頁重新綁定',
    noSub: '你目前沒有訂閱，傳送「訂閱」即可開始接收', badUser: '無法辨識此 LINE 帳號',
    bothAlready: '你已使用 Email 訂閱並綁定此 LINE，每天早上兩邊都會收到', already: '你已經使用 LINE 訂閱',
    back: '歡迎回來！下一期會在早上送達這裡',
    created: '訂閱完成！每天早上，會在這裡收到今日重點，點「閱讀我的全文」即可閱讀完整內容，也可下載 PDF\n\n我們只做財經新聞整理：不報明牌、不收費、不拉群組，也不會私訊叫你投資或匯款\n\n目前預設接收「每日精選」全部區塊，如需調整或追蹤 Podcast、YouTube、球隊，請點選單中的「我的設定」',
    busy: '系統忙碌中，請再試一次', badNum: '號碼不正確', expiredNum: '號碼錯誤或已過期（有效時間 10 分鐘），請回網頁重新取得',
    notFound: '找不到你的訂閱，請先傳送「訂閱」', joined: '訂閱完成！每天早上，會在這裡收到每日重點（送達時間依你所在地區，可在設定頁調整）\n\n',
    loggedIn: '網站已完成登入，回到網頁即可看到你的版本\n\n若號碼不是你在網站上取得的，請傳送「設定」確認',
    expiredPoll: '號碼已過期，請重新取得', linkGone: '連結已失效', lineOffOnly: '已取消訂閱', lineOff: '已關閉 LINE 通知，Email 仍照常寄送',
    lang: '已切換為中文，之後 LINE 與 Email 都以中文版（早上五分鐘）寄送', relinkSubj: '早上五分鐘：將 LINE 綁定至此 Email',
    relink: '有人（應該是你）想將 LINE 綁定至此 Email；此信箱已有訂閱，請點擊下方按鈕，在「LINE 通知」點選「用 LINE 綁定」即可完成，之後 LINE 只會收到一份', relinkBtn: '開啟訂閱設定',
    addLinkGone: '連結已失效，請在 LINE 傳送「設定」取得新連結', addDone: e => '已加入 ' + e + '，之後 Email 依你的選擇寄送，LINE 也照常接收', addSent: e => e + ' 已經訂閱，綁定連結已寄過去，請到信箱點開並按「用 LINE 綁定」',
  },
  en: {
    badCode: 'That link code is not valid.', noCode: 'Could not find that link code. Open your subscription page and press "Link LINE" again.',
    bound: 'LINE is linked! Every morning you will get the issue here as well as by email.',
    none: 'You are not subscribed on LINE.', stopped: 'You are unsubscribed and will not get any more messages. To come back, send "subscribe".',
    offEmail: 'LINE notifications are off; your email continues. To turn them back on, link LINE again from your subscription page.',
    noSub: 'You are not subscribed. Send "subscribe" to start.', badUser: 'Could not identify this LINE account.',
    bothAlready: 'You already subscribe by email and have this LINE linked, so you get both every morning.', already: 'You are already subscribed on LINE.',
    back: 'Welcome back! The next issue arrives here in the morning.',
    created: 'You are subscribed! Every morning you get the 3 things to know today here; "My full issue" opens the whole thing, and you can download a PDF. You start with all the daily picks; to change them or follow podcasts, YouTube channels and teams, tap "My settings" in the menu.',
    busy: 'Busy right now, please try again.', badNum: 'That code is not valid.', expiredNum: 'That code is wrong or has expired (10 minutes). Get a new one on the website.',
    notFound: 'Could not find your subscription. Send "subscribe" first.', joined: 'You are subscribed! Every morning the key points arrive here (timed to your region; change it in your settings).\n\n',
    loggedIn: 'The website now recognizes you too; go back to it to see your version.\n\nIf you did not get this code from the website yourself, send "settings" to check.',
    expiredPoll: 'The code expired. Please get a new one.', linkGone: 'This link has expired.', lineOffOnly: 'You are unsubscribed.', lineOff: 'LINE notifications are off; your email continues.',
    lang: 'Done. From now on LINE and email are in English (FiveMinute Daily).', relinkSubj: EN_NAME + ': link LINE to this email',
    relink: 'Someone (probably you) wants to link LINE to this email. This address is already subscribed: open the link below and press "Link LINE" under LINE notifications, so LINE gets just one copy.', relinkBtn: 'Open my settings',
    addLinkGone: 'This link has expired. Send "settings" on LINE to get a new one.', addDone: e => 'Added ' + e + '. Email follows your picks, and LINE continues as usual.', addSent: e => e + ' is already subscribed. We sent it a link: open it and connect LINE there.',
  },
};
const LM = lang => LMSG[langOf(lang)];

// Cloudflare 的 LINE webhook 呼叫（帶 SEND_API_KEY）：綁定碼 → 記下 LINE userId
function lineBind(code, userId) {
  if (!/^[0-9a-f]{8}$/.test(String(code || '')) || !/^U[0-9a-f]{32}$/.test(String(userId || ''))) return { ok: false, msg: LMSG.zh.badCode };
  const r = rows().find(x => x.token && x.status !== 'unsubscribed' && lineCode(x.token) === code);
  if (!r) return { ok: false, msg: LMSG.zh.noCode + '\n' + LMSG.en.noCode };
  ensureHeader();
  update(r, { line: userId });
  // 先加好友（自動變成 LINE 訂閱者）再綁 Email 的人：停掉那筆 LINE 訂閱，免得每天收到兩次
  rows().filter(x => isLineOnly(x) && x.line === userId && x.status === 'active').forEach(x => update(x, { status: 'unsubscribed' }));
  return { ok: true, lang: langOf(r.lang), msg: LM(r.lang).bound };
}
// 封鎖官方帳號或傳「取消」：這個 LINE 帳號綁的訂閱全部解除
function lineUnbind(userId) {
  let n = 0, lineOnly = false, lang = 'zh';
  rows().filter(x => x.line === userId).forEach(x => {
    if (x.status === 'active') lang = langOf(x.lang);
    if (isLineOnly(x)) { update(x, { status: 'unsubscribed' }); lineOnly = true; if (x.status === 'active') notifyAdmin(x, 'left', 'LINE（封鎖或傳「取消」）'); }
    else update(x, { line: '' });
    n++;
  });
  const T = LM(lang);
  return { ok: true, n, lang, msg: !n ? T.none : lineOnly ? T.stopped : T.offEmail };
}
// 只用 LINE 訂閱的人（沒有 Email）：email 欄存「line:LINE userId」，其他欄位和 Email 訂閱者一樣
const LINE_PREFIX = 'line:';
function isLineOnly(r) { return String(r.email || '').toLowerCase().indexOf(LINE_PREFIX) === 0; }
// 這個 LINE 帳號目前的訂閱（有綁 Email 的優先）
function lineRow(userId) {
  const mine = rows().filter(x => x.line === userId && x.status === 'active');
  return mine.find(x => !isLineOnly(x)) || mine[0] || null;
}
// 選單「我的設定」：回修改喜好的連結（也給 webhook 知道這個人用哪個語言）
function lineManage(userId) {
  const r = lineRow(userId);
  if (!r) return { ok: false, lang: 'zh', msg: LMSG.zh.noSub + '\n' + LMSG.en.noSub };
  return { ok: true, lang: langOf(r.lang), manage: manageUrl(r.token, r.lang), email: isLineOnly(r) ? '' : String(r.email), view: viewId(r.token) };
}
// 在 LINE 傳「English」「中文」：換語言（這個人的 Email 也一起換，語言是讀者的設定）
function lineSetLang(userId, lang) {
  const r = lineRow(userId);
  if (!r) return { ok: false, lang: langOf(lang), msg: LM(lang).noSub };
  ensureHeader();
  update(r, { lang: langOf(lang) === 'en' ? 'en' : '' });
  return { ok: true, lang: langOf(lang), msg: LM(lang).lang };
}
// 加官方帳號好友（或傳「訂閱」）＝ 用 LINE 訂閱：不用確認信，直接生效，收「每天精選」全部區塊。
// lang：從英文網站訂閱、或傳 subscribe 的人是 'en'；沒給就沿用原本的（新的人是中文）
// src：從網站的訂閱框來的帶網站算的來源；直接在 LINE 加好友的沒有，記成 line
function lineFollow(userId, lang, tz, src) {
  src = cleanSrc(src) || 'line';
  tz = cleanTz(tz);
  const wv = waveOf(tz);
  if (!/^U[0-9a-f]{32}$/.test(String(userId || ''))) return { ok: false, msg: LMSG.zh.badUser };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const all = rows();
    const bound = all.find(x => x.line === userId && x.status === 'active' && !isLineOnly(x));
    if (bound) return { ok: true, already: true, lang: langOf(bound.lang), token: bound.token, msg: LM(bound.lang).bothAlready };
    const id = (LINE_PREFIX + userId).toLowerCase();
    const r = all.find(x => String(x.email).trim().toLowerCase() === id);
    ensureHeader();
    if (r) {
      const again = r.status === 'active';
      const L2 = lang ? langOf(lang) : langOf(r.lang);
      const fields = Object.assign(again ? {} : { status: 'active', line: userId }, lang && langOf(r.lang) !== L2 ? { lang: L2 === 'en' ? 'en' : '' } : {});
      if (Object.keys(fields).length) update(r, fields);
      if (!again) notifyAdmin(findRow('token', r.token), 'back', 'LINE（加好友）');
      return { ok: true, already: again, lang: L2, token: r.token, msg: again ? LM(L2).already : LM(L2).back };
    }
    const token = newToken(), now = new Date(), L2 = langOf(lang);
    sheet().appendRow(newRow({ email: LINE_PREFIX + userId, sections: KEYS.join(','), token, status: 'active', created: now, updated: now, ref: newRef(), line: userId, lang: L2 === 'en' ? 'en' : '', tz, wave: wv === 'asia' ? '' : wv, source: src }));
    notifyAdmin(findRow('token', token), 'new', 'LINE（加好友）');
    return { ok: true, created: true, lang: L2, token, msg: LM(L2).created };
  } finally { lock.releaseLock(); }
}
// 只用 LINE 訂閱的人，在「你的訂閱」頁加上 Email（才能照勾選收、追 Podcast／YouTube／球隊）。
// token 證明他是這個 LINE 帳號（連結是 LINE 回給他的）；填了就直接生效（2026-12-23 起不寄確認信）：LINE 接到這個 Email、停掉 LINE 那筆（started）；回新的 token，網站換成合併後的設定頁。
function lineAddEmail(token, email, keys) {
  const lr = findRow('token', token);
  const lang = lr ? langOf(lr.lang) : 'zh', T = LM(lang), G = M(lang);
  if (!lr || !isLineOnly(lr) || !lr.line) return { ok: false, msg: T.addLinkGone };
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: G.badEmail };
  keys = cleanKeys(keys);
  if (!keys.length) return { ok: false, msg: G.pickOne };
  const fix = typoOf(email);
  if (fix) return { ok: false, msg: G.typo(fix) };
  const t = newToken();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureHeader();
    const r = findMail(email);
    if (r && r.status === 'active') {
      // 這個 Email 已經在收：不能只憑 LINE 就改別人的 Email 訂閱，寄修改連結給信箱本人，在那頁按「用 LINE 綁定」
      mail(email, LM(r.lang).relinkSubj, note(LM(r.lang).relink, LM(r.lang).relinkBtn, manageUrl(r.token, r.lang), r.lang), r.lang);
      return { ok: true, msg: T.addSent(email) };
    }
    const lg = lang === 'en' ? 'en' : '';
    if (r) update(r, { sections: keys.join(','), token: t, status: 'active', line: lr.line, line_name: lr.line_name || '', line_pic: lr.line_pic || '', lang: lg });
    else { const now = new Date(); sheet().appendRow(newRow({ email, sections: keys.join(','), token: t, status: 'active', created: now, updated: now, ref: newRef(), line: lr.line, line_name: lr.line_name || '', line_pic: lr.line_pic || '', lang: lg })); }
  } finally { lock.releaseLock(); }
  started(t, 'email', '設定頁（LINE 讀者加 Email）');
  return { ok: true, token: t, msg: T.addDone(email) };
}

// ===== 用 LINE 登入網站（6 位數號碼）=====
// 網站要一組號碼（loginStart）→ 讀者在 LINE 傳「登入 123456」→ webhook 呼叫 lineLogin 把這個人接到那個網頁 →
// 網頁每兩秒問一次（loginPoll），拿到 token 就記在瀏覽器，之後每一頁、每個分頁都認得他。
// 號碼本身拿不到 token：還要有網頁手上的 session（隨機 32 碼），所以號碼被看到也沒關係。10 分鐘過期。
// mode 'subscribe'：從訂閱框拿的號碼，傳過來的人如果還沒訂閱（或停過），順便幫他訂閱。
// lang 'en'：從英文網站拿的號碼，訂閱的語言是英文、LINE 回覆也用英文
function loginStart(mode, lang, tz, src) {
  const cache = CacheService.getScriptCache(), session = newToken();
  let code = '';
  for (let i = 0; i < 20 && !code; i++) {
    const c = String(Math.floor(100000 + Math.random() * 900000));
    if (!cache.get('lc_' + c)) code = c;
  }
  if (!code) return { ok: false, msg: LM(lang).busy };
  cache.put('lc_' + code, session, 600);
  cache.put('ls_' + session, 'pending', 600);
  if (mode === 'subscribe') cache.put('lm_' + session, 'subscribe', 600);
  if (langOf(lang) === 'en') cache.put('ll_' + session, 'en', 600);
  if (cleanTz(tz)) cache.put('lt_' + session, cleanTz(tz), 600);
  if (cleanSrc(src)) cache.put('lr_' + session, cleanSrc(src), 600);
  return { ok: true, code, session };
}
function lineLogin(code, userId) {
  if (!/^\d{6}$/.test(String(code || '')) || !/^U[0-9a-f]{32}$/.test(String(userId || ''))) return { ok: false, msg: LMSG.zh.badNum + '\n' + LMSG.en.badNum };
  const cache = CacheService.getScriptCache(), session = cache.get('lc_' + code);
  if (!session) return { ok: false, msg: LMSG.zh.expiredNum + '\n' + LMSG.en.expiredNum };
  const subscribe = cache.get('lm_' + session) === 'subscribe';
  const pageLang = cache.get('ll_' + session) === 'en' ? 'en' : 'zh';
  const pageTz = cache.get('lt_' + session) || '';
  const pageSrc = cache.get('lr_' + session) || '';
  const pick = () => {
    const mine = rows().filter(x => x.line === userId && x.token);
    // 有效的優先、有 Email 的優先
    return mine.find(x => x.status === 'active' && !isLineOnly(x)) || mine.find(x => x.status === 'active') || mine[0];
  };
  let r = pick(), joined = false;
  // 加了好友就是訂閱者：還沒有資料（或從訂閱框來、之前停過）就建立／恢復 LINE 訂閱。
  // 從訂閱框來的，訂閱的語言照那個網站（只用 LINE 的人；有 Email 的人語言在設定頁改）
  if (!r || (subscribe && r.status !== 'active') || (subscribe && isLineOnly(r) && langOf(r.lang) !== pageLang)) {
    const f = lineFollow(userId, subscribe ? pageLang : '', subscribe ? pageTz : '', subscribe ? pageSrc : '');
    joined = !!(f.ok && !f.already);
    r = pick();
  }
  if (!r) return { ok: false, msg: LM(pageLang).notFound };
  cache.put('ls_' + session, r.token, 600);
  cache.remove('lc_' + code);
  cache.remove('lm_' + session);
  cache.remove('ll_' + session);
  cache.remove('lt_' + session);
  cache.remove('lr_' + session);
  const lang = langOf(r.lang), T = LM(lang);
  return { ok: true, joined, lang, msg: (joined ? T.joined : '') + T.loggedIn };
}
function loginPoll(session) {
  if (!/^[0-9a-f]{32}$/.test(String(session || ''))) return { ok: false, expired: true };
  const cache = CacheService.getScriptCache(), v = cache.get('ls_' + session);
  if (!v) return { ok: false, expired: true, msg: LMSG.zh.expiredPoll };
  if (v === 'pending') return { ok: true, pending: true };
  cache.remove('ls_' + session);
  return { ok: true, token: v };
}

// 「你的訂閱」頁取消勾選 LINE 通知
function lineOff(token) {
  const r = findRow('token', token);
  if (!r) return { ok: false, msg: LMSG.zh.linkGone };
  const T = LM(r.lang);
  if (isLineOnly(r)) { update(r, { status: 'unsubscribed' }); if (r.status === 'active') notifyAdmin(r, 'left', '設定頁（關掉 LINE）'); return { ok: true, msg: T.lineOffOnly }; }
  update(r, { line: '' });
  return { ok: true, msg: T.lineOff };
}

// 有幾個朋友透過這個推薦碼訂閱（確認過、還在訂閱的）
function refCount(ref, all) { return (all || rows()).filter(x => x.referred_by === ref && x.status === 'active').length; }

function update(r, fields) {
  const s = sheet();
  Object.keys(fields).forEach(k => s.getRange(r.row, COLS.indexOf(k) + 1).setValue(fields[k]));
  s.getRange(r.row, COLS.indexOf('updated') + 1).setValue(new Date());
}

// ===== 網頁 =====
// 信裡的連結（修改喜好）用 PUBLIC_URL：Cloudflare Pages 的短網址，用 iframe 包著這個網頁應用程式。
// 留空就直接用 Apps Script 的 /exec 網址。
const PUBLIC_URL = 'https://fiveminute.today';
function webUrl() { return PUBLIC_URL || props().getProperty('WEB_URL') || ScriptApp.getService().getUrl(); }
// 英文讀者的頁面在 /en/（site/en/index.html）：確認、修改喜好、評分都走英文網站
function siteUrl(lang) { return webUrl() + (langOf(lang) === 'en' && PUBLIC_URL ? '/en/' : ''); }
function manageUrl(token, lang) { return siteUrl(lang) + '?t=' + token; }

function doGet(e) {
  // 第一次從 /exec 打開時記下正式網址，寄信時才連得到
  const url = ScriptApp.getService().getUrl();
  if (url && /\/exec$/.test(url) && props().getProperty('WEB_URL') !== url) props().setProperty('WEB_URL', url);

  const p = e.parameter || {};
  if (p.issue) return issuePage(p.issue);
  if ('archive' in p) return archivePage();

  const t = HtmlService.createTemplateFromFile('Page');
  t.sections = SECTIONS;
  const st = pageState(p);
  Object.keys(st).forEach(k => t[k] = st[k]);
  t.home = webUrl();
  return frameable(t.evaluate().setTitle('早上五分鐘｜訂閱'));
}

// 依網址參數決定畫面：signup／invalid／confirmed（順便寄歡迎信）／rated（順便記評分）／manage
function pageState(p) {
  const st = { mode: 'signup', token: '', email: '', keys: KEYS, status: '', rating: '', date: '' };
  const token = p.confirm || p.t;
  if (!token) return st;
  const r = findRow('token', token);
  if (!r) { st.mode = 'invalid'; return st; }
  if (p.confirm && r.status === 'pending') {
    // 2026-12-23 以前寄出去的確認信還可以按
    update(r, { status: 'active' }); r.status = 'active'; st.mode = 'confirmed';
    started(r.token, r.line && !isLineOnly(r) ? 'email' : r.last_sent ? 'back' : 'new', 'Email（按了確認信）');
  } else if (p.rate && /^(up|down)$/.test(p.rate) && /^\d{4}-\d{2}-\d{2}$/.test(p.d || '')) {
    rate(r, p.d, p.rate); st.mode = 'rated'; st.rating = p.rate; st.date = p.d;
  } else st.mode = 'manage';
  st.token = r.token; st.email = r.email; st.keys = r.keys; st.status = r.status;
  st.ref = refOf(r); st.refCount = refCount(st.ref);
  st.line = !!r.line; st.lineCode = lineCode(r.token); st.lineOnly = isLineOnly(r);
  st.lineName = r.line ? String(r.line_name || '') : ''; st.linePic = r.line ? String(r.line_pic || '') : ''; st.view = viewId(r.token);
  st.lang = langOf(r.lang);
  st.wave = waveOfRow(r); st.tz = String(r.tz || '');
  if (st.lineOnly) st.email = '';
  return st;
}

// 允許被 PUBLIC_URL 的頁面用 iframe 嵌入
function frameable(out) {
  return out.addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ===== 網頁版與過去各期 =====
// 第一期訂閱版。之前的 issues/ 是 v6、v7，沒有 sections.json。
const FIRST_ISSUE = '2026-11-07';

// 讀某一期的 sections.json（快取 6 小時；找不到回 null）
// 英文：先找讀者那一區的地區版（en-asia／en-europe／en-americas，使用者 2026-11-25），再找舊的 en/，最後美洲版
function issueJson(d, lang, wave) {
  if (langOf(lang) !== 'en') return issueFile(d, '');
  const subs = ['en-' + (WAVES.indexOf(wave) >= 0 ? wave : 'asia'), 'en', 'en-americas'].filter((x, i, a) => a.indexOf(x) === i);
  for (const sub of subs) {
    const j = issueFile(d, sub);
    if (j) { j.region = sub.indexOf('en-') === 0 ? sub.slice(3) : ''; return j; }
  }
  return null;
}
function issueFile(d, sub) {
  const cache = CacheService.getScriptCache(), key = 'issue_' + d + (sub ? '_' + sub : '');
  const hit = cache.get(key);
  if (hit) return hit === 'none' ? null : JSON.parse(hit);
  const res = gh('issues/' + d + (sub ? '/' + sub : '') + '/sections.json');
  const body = res.getResponseCode() === 200 ? res.getContentText('UTF-8') : 'none';
  // 今天的還沒推上來時只記 10 分鐘，過去沒出刊的日子記 6 小時
  if (body.length < 90000) cache.put(key, body, body === 'none' && d >= today() ? 600 : 21600);
  return body === 'none' ? null : JSON.parse(body);
}

function shell(title, body) {
  return frameable(HtmlService.createHtmlOutput('<!DOCTYPE html><html><head><base target="_top"><meta charset="utf-8"></head>'
    + '<body style="margin:0;background:#F2F5EF"><div style="max-width:640px;margin:0 auto;padding:24px 16px 48px">'
    + '<div style="background:#fff;border-radius:12px;padding:20px 16px">' + body + '</div></div></body></html>').setTitle(title));
}

function issueData(d) {
  const j = /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= FIRST_ISSUE ? issueJson(d) : null;
  if (!j) return { ok: false, msg: '找不到 ' + d + ' 這一期。' };
  return { ok: true, date: d, title: j.subject.replace(/^📬\s*/, ''), html: assemble(j, KEYS, '', { web: true }).html };
}

function archiveData() {
  const items = [];
  const day = 24 * 3600e3;
  for (let t = Date.now(); items.length < 30; t -= day) {
    const d = Utilities.formatDate(new Date(t), TZ, 'yyyy-MM-dd');
    if (d < FIRST_ISSUE) break;
    const j = issueJson(d);
    if (j) items.push({ date: d, title: j.subject.replace(/^📬\s*/, '') });
  }
  return { ok: true, items: items };
}

function issuePage(d) {
  const r = issueData(d);
  if (!r.ok) return shell('早上五分鐘', '<p style="font-family:sans-serif">' + esc(r.msg) + '</p><p style="font-family:sans-serif"><a href="' + esc(webUrl() + '?archive') + '">看過去各期 →</a></p>');
  return shell(r.title + '｜早上五分鐘', r.html);
}

function archivePage() {
  const out = archiveData().items.map(i => '<li style="margin:10px 0"><a href="' + esc(webUrl() + '?issue=' + i.date) + '" style="color:#33302E;text-decoration:underline">' + esc(i.title) + '</a></li>');
  return shell('過去各期｜早上五分鐘', '<div style="font-family:-apple-system,\'PingFang TC\',sans-serif;color:#1F2328;line-height:1.6">'
    + '<div style="font-size:13px;font-weight:700;color:#1F2328">早上五分鐘</div><h1 style="font-size:22px;margin:6px 0 12px">過去各期</h1>'
    + (out.length ? '<ul style="padding-left:20px;margin:0">' + out.join('') + '</ul>' : '<p>還沒有存檔。</p>')
    + '<p style="margin-top:20px"><a href="' + esc(webUrl()) + '" style="color:#33302E;text-decoration:underline">訂閱 →</a></p></div>');
}

// ===== 每期評分（👍／👎 與一句意見），存在試算表的「評分」分頁 =====
const RATINGS = '評分';
function ratingsSheet() {
  const ss = sheet().getParent();
  let s = ss.getSheetByName(RATINGS);
  if (!s) { s = ss.insertSheet(RATINGS); s.appendRow(['time', 'date', 'email', 'rating', 'comment']); }
  return s;
}
// 試算表會把 YYYY-MM-DD 自動轉成日期，比對前統一轉回字串
const cellDate = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v);
function findRating(s, email, d) {
  const vals = s.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) if (vals[i][2] === email && cellDate(vals[i][1]) === d) return i + 1;
  return 0;
}
// 同一個人同一期只留一筆，重按就更新
function rate(r, d, v) {
  const s = ratingsSheet(), row = findRating(s, r.email, d);
  if (row) s.getRange(row, 1, 1, 4).setValues([[new Date(), d, r.email, v]]);
  else s.appendRow([new Date(), d, r.email, v, '']);
}
// 由 Page.html 的 google.script.run 呼叫
function saveComment(token, d, text) {
  const r = findRow('token', token);
  if (!r) return { ok: false, msg: MSG.zh.expired };
  const T = M(r.lang);
  text = String(text || '').trim().slice(0, 1000);
  if (!text) return { ok: false, msg: T.noComment };
  const s = ratingsSheet(), row = findRating(s, r.email, d);
  if (row) s.getRange(row, 5).setValue(text);
  else s.appendRow([new Date(), d, r.email, '', text]);
  return { ok: true, msg: T.thanks };
}

// ===== 歡迎信：訂閱後馬上寄，附最近一期（英文讀者附最近的英文版）=====
function sendWelcome(r) {
  const lang = langOf(r.lang), T = M(lang);
  let j = null;
  for (let i = 0; i < 8 && !j; i++) {
    const d = Utilities.formatDate(new Date(Date.now() - i * 24 * 3600e3), TZ, 'yyyy-MM-dd');
    if (d < FIRST_ISSUE) break;
    j = issueJson(d, lang, waveOfRow(r));
  }
  if (!j) return mail(r.email, T.welcomeSubj, note(T.welcomeNoIssue.replace('{when}', WHEN[lang][waveOfRow(r)]), T.manageBtn, manageUrl(r.token, lang), lang), lang);
  j.__headline = issueHeadline(j, lang);
  const m = assemble(j, r.keys, r.token, { intro: esc(T.welcome.replace('{when}', WHEN[lang][waveOfRow(r)])), lang, ref: refOf(r) });
  send(r.email, T.welcomeSubjIssue, m.text, m.html, manageUrl(r.token, lang), lang);
}

// 今天一句話（summary.json 的 headline，和每日信卡片最上面那句一樣）；讀不到就不放，信照寄
function issueHeadline(j, lang) {
  try {
    const sub = langOf(lang) !== 'en' ? '' : j.region ? '/en-' + j.region : '/en';
    const res = gh('issues/' + j.date + sub + '/summary.json');
    return res.getResponseCode() === 200 ? String(JSON.parse(res.getContentText('UTF-8')).headline || '') : '';
  } catch (e) { return ''; }
}

// 剛開始收的人：停掉同一個 LINE 的「只用 LINE」那筆（免得每天收到兩次）、寄歡迎信、通知後台人員
function started(token, kind, how) {
  const r = findRow('token', token);
  if (!r) return;
  if (r.line && !isLineOnly(r)) rows().filter(x => isLineOnly(x) && x.line === r.line && x.status === 'active').forEach(x => update(x, { status: 'unsubscribed' }));
  try { sendWelcome(r); } catch (err) { console.error('歡迎信失敗：' + err); }
  notifyAdmin(r, kind, how);
}
// 常見的網域打錯（不寄確認信以後，打錯的信箱只能在這裡擋）：回正確的網域，看起來沒錯就回空字串。只列確定是打錯的
const TYPO = { 'gmail.com': /^(gmaii|gmaiil|gmial|gmal|gmai|gamil|gnail|gmil|gmaill|gmali|gmeil|ggmail)\.com$|^gmail\.(con|cmo|comm|cm|om|c0m|coom)$/,
  'hotmail.com': /^(hotmial|hotmai|hotmal|hotmil|hitmail|hotmaii)\.com$|^hotmail\.(con|cmo|cm)$/, 'outlook.com': /^(outlok|outloo|outlool|oulook)\.com$|^outlook\.(con|cmo|cm)$/,
  'yahoo.com': /^(yaho|yahooo|yhaoo|yaoo)\.com$|^yahoo\.(con|cmo|cm)$/, 'icloud.com': /^(iclod|icoud|iclould)\.com$|^icloud\.(con|cmo|cm)$/ };
const typoOf = email => { const d = String(email).split('@')[1] || ''; return Object.keys(TYPO).find(k => TYPO[k].test(d)) || ''; };

// 以下由網站（site/index.html、site/en/index.html）呼叫。lang：讀者在哪個語言的網站上按的
function subscribe(email, keys, wish, ref, lang, tz, src) {
  src = cleanSrc(src);
  tz = cleanTz(tz);
  const wv = waveOf(tz);
  lang = langOf(lang);
  const T = M(lang);
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: T.badEmail };
  keys = cleanKeys(keys);
  if (!keys.length) return { ok: false, msg: T.pickOne };
  const fix = typoOf(email);
  if (fix) return { ok: false, msg: T.typo(fix) };
  saveWish(email, wish);
  // 同一個信箱 10 分鐘內送出一樣的內容不重寄，避免被拿來洗信
  const cache = CacheService.getScriptCache(), ck = 'sub_' + Utilities.base64EncodeWebSafe(email).slice(0, 200), what = lang + '|' + keys.slice().sort().join(',');
  let joined = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureHeader();
    const r = findMail(email);
    if (r && r.status === 'active' && cache.get(ck) === what) return { ok: true, msg: T.sent };
    // 推薦碼要存在、而且不是自己的
    const by = REF.test(String(ref || '')) ? findRow('ref', ref) : null;
    const referredBy = by && String(by.email).toLowerCase() !== email ? by.ref : '';
    if (r && r.status === 'active') {
      // 已訂閱的人在首頁又填了一次：不透露是否已訂閱，只把管理連結寄到那個信箱（用他這次按的網站的語言）。
      // 連結帶上他剛剛勾的（&k=），打開會先套好，按儲存才生效；換了語言的帶 &l=，按儲存就改語言。都一樣就只給一般連結。
      const changed = keys.slice().sort().join(',') !== r.keys.slice().sort().join(',');
      const langChanged = langOf(r.lang) !== lang;
      const link = manageUrl(r.token, lang) + (changed ? '&k=' + encodeURIComponent(keys.join(',')) : '') + (langChanged ? '&l=' + lang : '');
      mail(email, T.linkSubj, langChanged ? note(T.linkLang, T.linkLangBtn, link, lang)
        : changed ? note(T.linkChanged, T.linkChangedBtn, link, lang)
        : note(T.linkSame, T.linkSameBtn, link, lang), lang);
    } else {
      // 填了就直接訂閱，不寄確認信（使用者 2026-12-23）。不能把 token 回給網頁：填的人不一定是信箱本人，設定連結只放在寄去信箱的歡迎信裡
      const token = newToken(), now = new Date();
      if (r) update(r, Object.assign({ sections: keys.join(','), token: token, status: 'active', lang: lang === 'en' ? 'en' : '', tz, wave: wv === 'asia' ? '' : wv }, referredBy && !r.referred_by ? { referred_by: referredBy } : {}, src && !r.source ? { source: src } : {}));
      else sheet().appendRow(newRow({ email, sections: keys.join(','), token, status: 'active', created: now, updated: now, ref: newRef(), referred_by: referredBy, lang: lang === 'en' ? 'en' : '', tz, wave: wv === 'asia' ? '' : wv, source: src }));
      joined = { token, kind: r && (r.last_sent || r.status === 'unsubscribed') ? 'back' : 'new' };
    }
    cache.put(ck, what, 600);
  } finally { lock.releaseLock(); }
  if (joined) started(joined.token, joined.kind, 'Email（網站）');
  return { ok: true, msg: T.sent };
}

// ===== 用 Google 帳號訂閱／登入 =====
// 網站的 Google 按鈕（Google Identity Services）拿到一張 ID token，傳到這裡向 Google 查驗：
// 是發給我們這個用戶端的（aud＝指令碼屬性 GOOGLE_CLIENT_ID）、信箱已驗證、還沒過期。沒設 GOOGLE_CLIENT_ID 就一律拒絕。
// 只取 Email，不存姓名與大頭貼。
function googleIdentity(credential) {
  const cid = props().getProperty('GOOGLE_CLIENT_ID');
  if (!cid || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(String(credential || ''))) return null;
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  let t;
  try { t = JSON.parse(res.getContentText()); } catch (err) { return null; }
  if (!t || t.aud !== cid) return null;
  if (!/^(https:\/\/)?accounts\.google\.com$/.test(String(t.iss || ''))) return null;
  if (String(t.email_verified) !== 'true') return null;
  if (!(Number(t.exp) * 1000 > Date.now())) return null;
  const email = String(t.email || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { email: email } : null;
}
// mode 'subscribe'：直接生效並寄歡迎信；已訂閱的人等於登入。
// 其他（登入）：只認已經訂閱過的信箱，不會替人訂閱。成功都回 token，網站記下來就是登入。
function googleAuth(credential, mode, keys, wish, ref, lang, tz, src) {
  src = cleanSrc(src);
  lang = langOf(lang);
  const T = M(lang);
  const id = googleIdentity(credential);
  if (!id) return { ok: false, msg: T.googleBad };
  const email = id.email;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureHeader();
    const r = findMail(email);
    if (mode !== 'subscribe') {
      if (r && r.token && r.status !== 'pending') return { ok: true, token: r.token };
      return { ok: false, none: true, msg: T.googleNone };
    }
    if (r && r.status === 'active' && r.token) return { ok: true, token: r.token, already: true };
    tz = cleanTz(tz);
    const wv = waveOf(tz);
    keys = cleanKeys(keys);
    if (!keys.length) keys = KEYS.slice();
    const by = REF.test(String(ref || '')) ? findRow('ref', ref) : null;
    const referredBy = by && String(by.email).toLowerCase() !== email ? by.ref : '';
    const token = newToken();
    if (r) {
      // 取消過的人回來：沿用原本勾的；還沒確認的：用這次勾的。舊的確認連結、設定連結一併失效
      const keep = r.status === 'unsubscribed' && r.keys && r.keys.length ? r.keys : keys;
      update(r, Object.assign({ sections: keep.join(','), token: token, status: 'active', lang: lang === 'en' ? 'en' : '', tz: tz, wave: wv === 'asia' ? '' : wv }, referredBy && !r.referred_by ? { referred_by: referredBy } : {}, src && !r.source ? { source: src } : {}));
      // 從 LINE 加 Email 來的：停掉同一個 LINE 的 LINE 訂閱那筆，免得每天收到兩次
      if (r.line && !isLineOnly(r)) rows().filter(x => isLineOnly(x) && x.line === r.line && x.status === 'active').forEach(x => update(x, { status: 'unsubscribed' }));
    } else {
      const now = new Date();
      sheet().appendRow(newRow({ email: email, sections: keys.join(','), token: token, status: 'active', created: now, updated: now, ref: newRef(), referred_by: referredBy, lang: lang === 'en' ? 'en' : '', tz: tz, wave: wv === 'asia' ? '' : wv, source: src }));
    }
    saveWish(email, wish);
    const row = findRow('token', token);
    try { if (row) sendWelcome(row); } catch (err) { console.error('歡迎信失敗：' + err); }
    notifyAdmin(row, r && r.line && !isLineOnly(r) ? 'email' : r && (r.last_sent || r.status === 'unsubscribed') ? 'back' : 'new', 'Google 帳號');
    return { ok: true, token: token, joined: true };
  } finally { lock.releaseLock(); }
}

// 網站「我的訂閱」：找不到信裡的連結時，輸入 Email 再寄一次修改連結。
// 不論有沒有這個訂閱者都回一樣的話（不透露誰有訂閱）；同一個信箱 10 分鐘內只寄一次。
// 回覆用他按的網站的語言；信用他訂的語言（連到他那個語言的設定頁）
function sendManageLink(email, pageLang) {
  const P = M(pageLang);
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: P.badEmail };
  const done = { ok: true, msg: P.loginDone };
  const cache = CacheService.getScriptCache(), ck = 'mlink_' + Utilities.base64EncodeWebSafe(email).slice(0, 200);
  if (cache.get(ck)) return done;
  const r = findMail(email);
  if (r && r.token && r.status !== 'pending') {
    cache.put(ck, '1', 600);
    const lang = langOf(r.lang), T = M(lang);
    mail(email, T.loginSubj, note(r.status === 'unsubscribed' ? T.loginOff : T.loginOn, T.loginBtn, manageUrl(r.token, lang), lang), lang);
  }
  return done;
}

// lang 有傳（'zh' 或 'en'）才改語言；中文網站平常不傳，語言照舊
function savePrefs(token, keys, wish, lang, wave, tz) {
  const r = findRow('token', token);
  const setLang = lang === 'en' || lang === 'zh' ? lang : '';
  const T = M(setLang || (r && r.lang));
  if (!r) return { ok: false, msg: T.expiredResub };
  keys = cleanKeys(keys);
  if (!keys.length) return { ok: false, msg: T.pickOneSave };
  const langChanged = setLang && langOf(r.lang) !== setLang;
  if (setLang) ensureHeader();
  const setWave = cleanWave(wave), setTz = cleanTz(tz);
  if (setWave || setTz) ensureHeader();
  const wasOff = r.status === 'unsubscribed';
  update(r, Object.assign({ sections: keys.join(','), status: 'active' }, setLang ? { lang: setLang === 'en' ? 'en' : '' } : {},
    setWave ? { wave: setWave === 'asia' ? '' : setWave } : {}, setTz && !r.tz ? { tz: setTz } : {}));
  if (wasOff) notifyAdmin(findRow('token', token), 'back', '設定頁（重新開始收）');
  saveWish(r.email, wish);
  return { ok: true, lang: setLang || langOf(r.lang), msg: (langChanged ? T.savedLang : T.saved) + (String(wish || '').trim() ? T.wishGot : '') };
}

// 「我還想追」：存在試算表的「想追」分頁，給 Shawn 看要不要加進菜單（site/menu.json）
function saveWish(email, wish) {
  wish = String(wish || '').trim().slice(0, 500);
  if (!wish) return;
  const ss = sheet().getParent();
  let s = ss.getSheetByName('想追');
  if (!s) { s = ss.insertSheet('想追'); s.appendRow(['time', 'email', 'wish']); }
  s.appendRow([new Date(), email, wish]);
}

function unsubscribe(token) {
  const r = findRow('token', token);
  if (!r) return { ok: false, msg: MSG.zh.expired };
  update(r, { status: 'unsubscribed' });
  if (r.status === 'active') notifyAdmin(r, 'left', isLineOnly(r) ? '設定頁（停止 LINE）' : '取消連結（信裡或設定頁）');
  if (isLineOnly(r)) return { ok: true, msg: langOf(r.lang) === 'en' ? 'Stopped. LINE will not send any more. To come back, send "subscribe" to FiveMinute Daily on LINE.' : '已停止訂閱，LINE 不會再傳送；如想恢復，在 LINE 傳送「訂閱」給早上五分鐘即可' };
  return { ok: true, msg: M(r.lang).unsub };
}

// ===== JSON API（doPost） =====
// 網頁（site/index.html）：{ api: 'page', t | confirm | rate+d+t } 取得畫面狀態；subscribe、savePrefs、unsubscribe、comment、issue、archive
// GitHub Actions（tool/send_mail.js）：{ key, api: 'subscribers' } 有效訂閱者；{ key, api: 'sent', date, emails } 回寫 last_sent
// Cloudflare 的 LINE webhook（functions/line/webhook.js）：{ key, api: 'lineBind', code, userId }、{ key, api: 'lineUnbind', userId }、{ key, api: 'lineFollow', userId }
// 這幾個要帶 key（放在 POST 內文，不放網址），和指令碼屬性 SEND_API_KEY 相同。
function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad json' }); }
  try {
    switch (p.api) {
      case 'page': {
        const st = pageState(p);
        return out({ ok: true, mode: st.mode, token: st.token, email: st.email, keys: st.keys, status: st.status, rating: st.rating, date: st.date, ref: st.ref || '', refCount: st.refCount || 0, line: !!st.line, lineCode: st.lineCode || '', lineOnly: !!st.lineOnly, lineName: st.lineName || '', linePic: st.linePic || '', view: st.view || '', lang: st.lang || '', wave: st.wave || 'asia', tz: st.tz || '' });
      }
      case 'subscribe': return out(subscribe(p.email, p.keys, p.wish, p.ref, p.lang, p.tz, p.src));
      case 'manageLink': return out(sendManageLink(p.email, p.lang));
      case 'googleAuth': return out(googleAuth(p.credential, p.mode, p.keys, p.wish, p.ref, p.lang, p.tz, p.src));
      case 'savePrefs': return out(savePrefs(p.token, p.keys, p.wish, p.lang, p.wave, p.tz));
      case 'unsubscribe': return out(unsubscribe(p.token));
      case 'lineOff': return out(lineOff(p.token));
      case 'lineAddEmail': return out(lineAddEmail(p.token, p.email, p.keys));
      case 'myIssue': return out(myIssue(p.v, p.d));
      case 'loginStart': return out(loginStart(p.mode, p.lang, p.tz, p.src));
      case 'loginPoll': return out(loginPoll(p.session));
      case 'comment': return out(saveComment(p.token, p.date, p.text));
      case 'issue': return out(issueData(p.date));
      case 'archive': return out(archiveData());
      case 'subscribers':
      case 'sent':
      case 'greetLog':
      case 'putIssue':
      case 'lineBind':
      case 'lineUnbind':
      case 'lineFollow':
      case 'lineManage':
      case 'lineSetLang':
      case 'ensureTriggers':
      case 'waveStatus':
      case 'setSecret':
      case 'lineLogin':
      case 'runLog':
      case 'socialLog':
      case 'adminOverview':
      case 'adminList':
      case 'adminDetail':
      case 'adminAction':
      case 'adminFeedback':
      case 'adminMenu':
      case 'adminLog':
      case 'adminRole':
      case 'adminTeam':
      case 'adminTeamSave':
      case 'reachLog':
      case 'evLog':
      case 'adminFunnel':
      case 'healthState':
      case 'homeHide':
      case 'adminReach': {
        const key = props().getProperty('SEND_API_KEY');
        if (!key || p.key !== key) return out({ ok: false, error: 'unauthorized' });
        const res = (() => {
          if (p.api === 'lineBind') return lineBind(p.code, p.userId);
          if (p.api === 'lineUnbind') return lineUnbind(p.userId);
          if (p.api === 'lineManage') return lineManage(p.userId);
          if (p.api === 'lineLogin') return lineLogin(p.code, p.userId);
          if (p.api === 'putIssue') return putIssue(p.token, p.date, p.html);
          if (p.api === 'runLog') return runLog(p);
          if (p.api === 'greetLog') return greetLog(p);
          if (p.api === 'socialLog') return socialLog(p);
          if (p.api === 'reachLog') return reachLog(p);
          if (p.api === 'healthState') return healthState();
          if (p.api === 'homeHide') return homeHide(p.k, p.on);
          if (p.api === 'adminReach') return adminReach();
          if (p.api === 'adminOverview') return adminOverview();
          if (p.api === 'adminList') return adminList();
          if (p.api === 'adminDetail') return adminDetail(p.id);
          if (p.api === 'adminAction') return adminAction(p.id, p.act, p.who);
          if (p.api === 'adminFeedback') return adminFeedback();
          if (p.api === 'adminMenu') return adminMenu();
          if (p.api === 'evLog') return evLog(p);
          if (p.api === 'adminFunnel') return adminFunnel();
          if (p.api === 'adminLog') return adminLog(p.who, p.act, p.note, p.id);
          if (p.api === 'adminRole') return adminRole(p.email);
          if (p.api === 'adminTeam') return adminTeam(p.who);
          if (p.api === 'adminTeamSave') return adminTeamSave(p.who, p);
          if (p.api === 'lineSetLang') return lineSetLang(p.userId, p.lang);
          if (p.api === 'ensureTriggers') return ensureTriggers();
          if (p.api === 'waveStatus') return waveStatus();
          if (p.api === 'setSecret') {
            // GOOGLE_CLIENT_ID 不是機密（網頁上也看得到），放這裡只是讓兩邊用同一個值
            const fmt = p.name === 'BREVO_API_KEY' ? /^[\w-]{20,200}$/ : p.name === 'GOOGLE_CLIENT_ID' ? /^[\w-]{10,120}\.apps\.googleusercontent\.com$/ : null;
            if (!fmt || !fmt.test(String(p.value || ''))) return { ok: false, error: 'bad secret' };
            props().setProperty(p.name, String(p.value));
            return { ok: true };
          }
          if (p.api === 'lineFollow') { const r = lineFollow(p.userId, p.lang); if (r.token) r.manage = manageUrl(r.token); delete r.token; return r; }
          return p.api === 'subscribers' ? apiSubscribers() : apiSent(p);
        })();
        // 放在後面：加好友、綁定時這一列才剛建立或接上
        if (p.profile) try { saveLineProfile(p.userId, p.profile); } catch (err) { console.error('LINE 名稱存檔失敗：' + err); }
        return out(res);
      }
    }
    return out({ ok: false, error: 'unknown api' });
  } catch (err) {
    console.error(err);
    return out({ ok: false, error: String(err && err.message || err), msg: '系統發生錯誤，請稍後再試' });
  }
}

// ===== 後台（網站 /admin，經 Cloudflare Pages Function 帶 SEND_API_KEY 呼叫；Cloudflare Access 只放 Shawn 進來）=====
// 後台用閱讀碼（viewId）當讀者的代號，不傳 token：後台畫面上看到的代號也拿不到設定權限。
const RUNLOG = '寄送紀錄', AUDIT = '後台紀錄';
const DELIV = '寄送明細';
const SOCIAL = '社群紀錄';
const REACH = '曝光紀錄';
// ===== 後台人員與權限（使用者 2026-11-25：之後可能有其他管理者，要分權限；參考 Ghost、Mailchimp、Shopify 的做法）=====
// 擁有者＝ADMIN（只有一位，不在表上、不能被刪或降級）。其他人寫在試算表「管理者」：email、role、name、added、added_by、notify
// role：admin 管理員（讀者所有動作、寄信）／support 客服（看完整資料、登入連結、重寄單一讀者、停用恢復）／viewer 檢視者（只能看，讀者 Email 遮住）
// 權限由 Pages Function（functions/admin/api）依 role 擋；這裡再擋一次「只有擁有者能管理人員」。見 docs/admin.md〈後台人員與權限〉
const TEAM = '管理者';
const ACTIVITY = '訂閱動態';
const TEAM_ROLES = ['admin', 'support', 'viewer'];
const TEAM_HEAD = ['email', 'role', 'name', 'added', 'added_by', 'notify'];
function teamList() {
  const s = sheet().getParent().getSheetByName(TEAM);
  if (!s || s.getLastRow() < 2) return [];
  return s.getRange(2, 1, s.getLastRow() - 1, 6).getValues().map((v, i) => ({ row: i + 2, email: String(v[0]).trim().toLowerCase(), role: String(v[1]),
    name: String(v[2] || ''), added: dayOf(v[3]), addedBy: String(v[4] || ''), notify: String(v[5]) === 'on' })).filter(x => x.email && TEAM_ROLES.indexOf(x.role) >= 0);
}
const ownerNotify = () => props().getProperty('NOTIFY_OWNER') !== 'off';
// Pages Function 每位管理者每 60 秒問一次：這個 Email 是什麼角色（空字串＝不是後台人員）
function adminRole(email) {
  email = String(email || '').trim().toLowerCase();
  if (email === ADMIN) return { ok: true, role: 'owner', name: '', notify: ownerNotify() };
  const m = teamList().find(x => x.email === email);
  return { ok: true, role: m ? m.role : '', name: m ? m.name : '', notify: m ? m.notify : false };
}
// 擁有者：全部人員＋最近 100 筆後台操作紀錄；其他人只回自己
function adminTeam(who) {
  who = String(who || '').toLowerCase();
  const owner = { email: ADMIN, role: 'owner', name: '', added: '', addedBy: '', notify: ownerNotify() };
  const team = [owner].concat(teamList().map(x => ({ email: x.email, role: x.role, name: x.name, added: x.added, addedBy: x.addedBy, notify: x.notify })));
  if (who !== ADMIN) return { ok: true, team: team.filter(x => x.email === who), audit: [] };
  const s = sheet().getParent().getSheetByName(AUDIT);
  const n = s ? Math.min(100, s.getLastRow() - 1) : 0;
  const audit = n > 0 ? s.getRange(s.getLastRow() - n + 1, 1, n, 5).getValues().reverse().map(v => ({ time: timeOf(v[0]), who: String(v[1] || ''), act: String(v[2] || ''), target: String(v[3] || ''), note: String(v[4] || '') })) : [];
  return { ok: true, team, audit };
}
// op：add／update／remove（只有擁有者）；notify（每個人改自己的通知信開關）
function adminTeamSave(who, p) {
  who = String(who || '').toLowerCase();
  const op = String(p.op || ''), email = String(p.email || '').trim().toLowerCase(), notify = !!p.notify;
  if (op === 'notify') {
    if (who === ADMIN) { props().setProperty('NOTIFY_OWNER', notify ? 'on' : 'off'); audit(who, 'team-notify', 'owner', notify ? 'on' : 'off'); return { ok: true, msg: notify ? '會寄訂閱通知信給你' : '不再寄訂閱通知信給你' }; }
    const m = teamList().find(x => x.email === who);
    if (!m) return { ok: false, msg: '你不在管理人員名單上' };
    if (m.role === 'viewer' && notify) return { ok: false, msg: '檢視者看不到讀者的 Email，所以不寄通知信' };
    sheet().getParent().getSheetByName(TEAM).getRange(m.row, 6).setValue(notify ? 'on' : 'off');
    audit(who, 'team-notify', who, notify ? 'on' : 'off');
    return { ok: true, msg: notify ? '會寄訂閱通知信給你' : '不再寄訂閱通知信給你' };
  }
  if (who !== ADMIN) return { ok: false, msg: '只有擁有者能管理人員' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, msg: 'Email 格式不對' };
  if (email === ADMIN) return { ok: false, msg: '擁有者不能被修改' };
  const role = String(p.role || ''), name = String(p.name || '').trim().slice(0, 40);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const s = logSheet(TEAM, TEAM_HEAD), m = teamList().find(x => x.email === email);
    if (op === 'remove') {
      if (!m) return { ok: false, msg: '名單上沒有這個人' };
      s.deleteRow(m.row); audit(who, 'team-remove', email, m.role); return { ok: true, msg: '已移除 ' + email };
    }
    if (TEAM_ROLES.indexOf(role) < 0) return { ok: false, msg: '不認得的角色' };
    const nf = role !== 'viewer' && notify ? 'on' : 'off';
    if (op === 'add') {
      if (m) return { ok: false, msg: '這個人已經在名單上' };
      s.appendRow([email, role, name, new Date(), who, nf]); audit(who, 'team-add', email, role); return { ok: true, msg: '已加入 ' + email };
    }
    if (op === 'update') {
      if (!m) return { ok: false, msg: '名單上沒有這個人' };
      s.getRange(m.row, 1, 1, 3).setValues([[email, role, name]]); s.getRange(m.row, 6).setValue(role === 'viewer' ? 'off' : (p.notify === undefined ? (m.notify ? 'on' : 'off') : nf));
      audit(who, 'team-update', email, m.role + '→' + role); return { ok: true, msg: '已更新 ' + email };
    }
    return { ok: false, msg: '不認得的動作' };
  } finally { lock.releaseLock(); }
}
// 訂閱動態：有人開始收或取消時記一筆（不存 Email，只存閱讀碼），後台「訂閱者」最上面列出來
// 回傳寫入時的有效訂閱人數
function logActivity(r, kind, how) {
  const active = rows().filter(x => x.token && x.status === 'active').length;
  try { logSheet(ACTIVITY, ['time', 'kind', 'id', 'how', 'active']).appendRow([new Date(), kind, viewId(r.token), how, active]); } catch (e) { console.error('訂閱動態寫不進去：' + e); }
  return active;
}
function activityList(n) {
  const s = sheet().getParent().getSheetByName(ACTIVITY);
  if (!s || s.getLastRow() < 2) return [];
  const k = Math.min(n, s.getLastRow() - 1);
  return s.getRange(s.getLastRow() - k + 1, 1, k, 5).getValues().reverse().map(v => ({ time: timeOf(v[0]), kind: String(v[1]), id: String(v[2]), how: String(v[3] || ''), active: Number(v[4]) || 0 }));
}
function logSheet(name, header) {
  const ss = sheet().getParent();
  let s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.appendRow(header); }
  return s;
}
// tool/send_mail.js 寄完寫一筆：幾人、寄出幾封、LINE 幾則、個人版存檔失敗幾個、錯誤
function runLog(p) {
  logSheet(RUNLOG, ['time', 'date', 'mode', 'total', 'sent', 'line', 'personal_fail', 'errors']).appendRow([
    new Date(), "'" + String(p.date || ''), String(p.mode || ''), Number(p.total) || 0, Number(p.sent) || 0, Number(p.line) || 0,
    Number(p.personalFail) || 0, String((p.errors || []).join('\n')).slice(0, 40000)]);
  return { ok: true };
}
// 寄送明細：tool/send_mail.js 每批寄完（apiSent 的 items）寫進來，一人一天一筆（補寄、重跑會多一筆）。
// id＝閱讀碼（和後台、個人版同一個代號，不存 Email）；channel：email、email+line、line；via：brevo、gmail、line；status：sent、failed
function logDeliveries(date, items, byEmail) {
  const out = [];
  items.slice(0, 500).forEach(it => {
    const r = byEmail[String((it && it.email) || '').trim().toLowerCase()];
    if (!r || !r.token) return;
    const lineOnly = String(r.email).indexOf('line:') === 0;
    out.push([new Date(), "'" + date, viewId(r.token), lineOnly ? 'line' : it.line ? 'email+line' : 'email',
      ['brevo', 'gmail', 'line'].indexOf(it.via) >= 0 ? it.via : '', it.status === 'failed' ? 'failed' : 'sent', String(it.note || '').slice(0, 300)]);
  });
  if (out.length) { const s = logSheet(DELIV, ['time', 'date', 'id', 'channel', 'via', 'status', 'note']); out.forEach(row => s.appendRow(row)); }
  return out.length;
}
// 後台：這位讀者最近 60 天每天的寄送結果＋有沒有個人版（個人版只留 60 天；2026-11-21 以前沒有寄送明細，只看得到個人版）
function adminDeliveries(id) {
  const ss = sheet().getParent(), days = {}, cutoff = dayOf(new Date(Date.now() - 60 * 86400e3));
  const dayCell = v => v instanceof Date ? dayOf(v) : String(v).replace(/^'/, '').slice(0, 10);
  const ds = ss.getSheetByName(DELIV);
  if (ds && ds.getLastRow() > 1) ds.getRange(2, 1, ds.getLastRow() - 1, 7).getValues().forEach(v => {
    const d = dayCell(v[1]);
    if (String(v[2]) !== id || d < cutoff) return;
    const x = days[d] = days[d] || { date: d };
    // 同一天好幾筆（補寄、重跑）：有寄成功就算成功
    if (!x.status || String(v[5]) === 'sent') Object.assign(x, { status: String(v[5]), channel: String(v[3]), via: String(v[4]), note: String(v[6] || '') });
  });
  const ps = ss.getSheetByName(PERSONAL);
  if (ps && ps.getLastRow() > 1) ps.getRange(2, 1, ps.getLastRow() - 1, 1).getValues().forEach(v => {
    const k = String(v[0]), d = k.split('|')[1] || '';
    if (k.indexOf(id + '|') !== 0 || d < cutoff) return;
    (days[d] = days[d] || { date: d }).personal = true;
  });
  return Object.keys(days).sort().reverse().map(d => days[d]);
}
// tool/social_log.js：每個社群平台貼完（或貼不出去）寫一筆；Threads 每週更新權杖也寫（platform threads-token）；
// 短影音（tool/short_post.js 的 PLATFORMS）用 threads-video、facebook-video、instagram-reels、telegram-zh-video、youtube-shorts；英文版加 -en、telegram-en-video；
// 傍晚那支中文（2026-12-03）加 -b，沒有 Telegram
const SOCIAL_PLATFORMS = ['telegram-zh', 'telegram-en', 'threads', 'facebook', 'instagram', 'threads-token', 'threads-video', 'facebook-video', 'instagram-reels', 'telegram-zh-video',
  'threads-video-en', 'facebook-video-en', 'instagram-reels-en', 'telegram-en-video', 'youtube-shorts', 'youtube-shorts-en',
  'facebook-clip', 'instagram-clip', 'youtube-clip',  // 中文短版（tool/short_post.js clip，2026-12-02）
  'threads-video-b', 'facebook-video-b', 'instagram-reels-b', 'youtube-shorts-b',  // 傍晚那支中文（2026-12-03）
  'facebook-supply', 'youtube-morning'];  // 早晨日報每天一支（tool/supply_fb.js，2026-12-28；YouTube 是 tool/morning_youtube.js，2026-12-30）
const SOCIAL_STATUS = ['posted', 'skipped', 'text', 'failed'];
function socialLog(p) {
  const date = String(p.date || ''), platform = String(p.platform || ''), status = String(p.status || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || SOCIAL_PLATFORMS.indexOf(platform) < 0 || SOCIAL_STATUS.indexOf(status) < 0) return { ok: false, error: 'bad socialLog' };
  logSheet(SOCIAL, ['time', 'date', 'platform', 'status', 'note', 'source']).appendRow([
    new Date(), "'" + date, platform, status, String(p.note || '').slice(0, 500), String(p.source || '').slice(0, 40)]);
  return { ok: true };
}
// 後台「社群發文」卡片：最近 7 期，每期每個平台一格。同一期貼出過（posted／skipped／text）就算成功，
// 之後的重跑失敗（例如 09:30 備援時權杖剛好失效）只放進 note，不蓋掉成功；從沒成功過才顯示最後一次的失敗。
// events（2026-12-04，後台〈發文時間表〉）：每一次發文原樣列出（同一個平台一天發好幾支精華也分開），at＝實際發出的時間（ISO，UTC），最近 n 期
function socialSummary(rows, n) {
  const by = {}, token = [], events = [];
  rows.forEach(v => {
    const time = v[0] instanceof Date ? Utilities.formatDate(v[0], TZ, 'MM/dd HH:mm') : String(v[0]);
    const date = cellDate(v[1]), platform = String(v[2]), status = String(v[3]), note = String(v[4] || '');
    if (platform === 'threads-token') { token.push({ time, date, status, note }); return; }
    if (v[0] instanceof Date) events.push({ at: v[0].toISOString(), date, platform, status, note: note.slice(0, 160) });
    const d = by[date] = by[date] || {};
    const cur = d[platform], ok = status !== 'failed';
    if (!cur || ok || !cur.ok) d[platform] = { status, ok, time, note };
    else cur.note = '之後重跑失敗：' + note;
  });
  const days = Object.keys(by).sort().reverse().slice(0, n || 7), keep = days[days.length - 1] || '';
  return { days: days.map(date => ({ date, p: by[date] })), token: token.slice(-1)[0] || null, events: events.filter(e => e.date >= keep) };
}
// ===== 曝光紀錄：tool/reach.js（reach Action）每天寫各平台的觀看數、追蹤人數；後台「曝光」分頁讀（docs/reach.md）=====
// 一列一個 key（平台|種類|項目）：同一則貼文、同一天的人數再寫一次就蓋掉舊的（觀看數發文後幾天還會增加）
// kind：post（一則貼文，item＝貼文編號，date＝發文日）／audience（那天的追蹤人數）／delivered（那天送出的訊息則數）／status（那天最後一次抓的結果，value 1＝成功、0＝失敗，title＝原因）
// 網站（platform site）：visits（那天的造訪次數，extra.views＝瀏覽次數）／page（最近 14 天某一頁的瀏覽次數，title＝路徑）／ref（最近 14 天從某個網站連過來的造訪次數，title＝網站，空白＝直接開啟）；page、ref 每天整批重算，date＝抓的那天
const REACH_HEAD = ['key', 'date', 'platform', 'kind', 'item', 'title', 'url', 'type', 'value', 'extra', 'updated'];
// fbaud（2026-12-03）：Facebook 短影音最近 14 天的觀眾輪廓（性別、年齡、地區、國家，以觀看時間算的 %），item＝抓的那天
const REACH_KINDS = ['post', 'audience', 'delivered', 'status', 'visits', 'page', 'ref', 'fbaud', 'ytaud'];  // ytaud（2026-12-30）：YouTube 頻道最近 28 天的觀眾，欄位和 fbaud 一樣
// 停發的平台（site/admin/rules.js 的 SOCIAL_STOP）：舊的列留在試算表，不再給後台和助手（使用者 2026-12-30：「之前做的ig THREADS用不到的也可以關一關」）
const REACH_OFF = ['telegram-zh', 'telegram-en', 'threads', 'instagram'];
const REACH_PLATFORMS = ['telegram-zh', 'telegram-en', 'line', 'threads', 'facebook', 'instagram', 'youtube', 'site',
  'facebook-morning', 'youtube-morning'];  // 早晨日報的粉專和 YouTube 頻道（2026-12-30）：另外放在 adminReach 的 morning（YouTube 在 morning.yt），不和早上五分鐘加在一起
function reachLog(p) {
  if (!Array.isArray(p.rows) || p.rows.length > 800) return { ok: false, error: 'bad reachLog' };
  const now = new Date(), incoming = {};
  p.rows.forEach(x => {
    const kind = String(x.kind || ''), platform = String(x.platform || ''), date = String(x.date || ''), item = String(x.item || '').slice(0, 40);
    if (REACH_KINDS.indexOf(kind) < 0 || REACH_PLATFORMS.indexOf(platform) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[\w.:-]+$/.test(item)) return;
    const key = platform + '|' + kind + '|' + item, url = String(x.url || '');
    incoming[key] = [key, "'" + date, platform, kind, "'" + item, String(x.title || '').slice(0, 200), /^https:\/\//.test(url) ? url.slice(0, 300) : '',
      String(x.type || '').slice(0, 10), Number(x.value) || 0, x.extra ? JSON.stringify(x.extra).slice(0, 3000) : '', now];
  });
  const s = logSheet(REACH, REACH_HEAD), n = s.getLastRow() - 1, W = REACH_HEAD.length;
  const vals = n > 0 ? s.getRange(2, 1, n, W).getValues() : [];
  let updated = 0;
  vals.forEach((v, i) => { const r = incoming[String(v[0])]; if (r) { vals[i] = r; delete incoming[String(v[0])]; updated++; } });
  const adds = Object.keys(incoming).map(k => incoming[k]);
  // 整段寫回時，沒更新的列讀出來的日期、編號已經不帶 ' 了，再補上，不然試算表會把它們轉成日期或數字
  if (updated) s.getRange(2, 1, n, W).setValues(vals.map(v => { v[1] = "'" + cellDate(v[1]).replace(/^'/, ''); v[4] = "'" + String(v[4]).replace(/^'/, ''); return v; }));
  if (adds.length) s.getRange(n + 2, 1, adds.length, W).setValues(adds);
  return { ok: true, added: adds.length, updated };
}
// ===== 訂閱每一步（2026-12-03，成長計畫 G-2026-11-30-1；使用者：先做 A、B1、C）=====
// 網站訂閱框的匿名計數：functions/ev.js（網站送來的事件）、functions/go/line.js（FB 留言的加 LINE 連結）用 SEND_API_KEY 轉進來。
// 每天每種「事件｜頁面｜來源」一列、只記次數；不記 Email、不記是誰（隱私權頁有寫）。後台〈研究〉讀 adminFunnel
const FUNNEL = '訂閱步驟', FUNNEL_HEAD = ['key', 'date', 'event', 'page', 'src', 'count', 'updated'];
const FUNNEL_EVENTS = ['box', 'line', 'email', 'google', 'tg', 'ok', 'go_line', 'fb'];
const FUNNEL_PAGES = ['home', 'issue', 'v', 'learn', 'podcast', 'company', 'tool', 'other', 'en', 'go'];
function evLog(p) {
  const e = String(p.e || ''), pg = String(p.p || ''), src = String(p.s || 'direct').toLowerCase();
  if (FUNNEL_EVENTS.indexOf(e) < 0 || FUNNEL_PAGES.indexOf(pg) < 0 || !/^[a-z0-9_.-]{1,30}$/.test(src)) return { ok: false, error: 'bad evLog' };
  const d = today(), key = d + '|' + e + '|' + pg + '|' + src;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { ok: false, error: 'busy' };
  try {
    const s = logSheet(FUNNEL, FUNNEL_HEAD), n = s.getLastRow() - 1;
    const keys = n > 0 ? s.getRange(2, 1, n, 1).getValues().map(v => String(v[0])) : [];
    const i = keys.lastIndexOf(key);
    if (i >= 0) { const c = s.getRange(i + 2, 6); c.setValue((Number(c.getValue()) || 0) + 1); s.getRange(i + 2, 7).setValue(new Date()); }
    else s.appendRow([key, "'" + d, e, pg, src, 1, new Date()]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
// 後台〈研究〉：最近 14 天每一列（日期、事件、頁面、來源、次數）
function adminFunnel() {
  const s = sheet().getParent().getSheetByName(FUNNEL), out = { ok: true, today: today(), rows: [] };
  if (!s || s.getLastRow() < 2) return out;
  const d14 = dayOf(new Date(Date.now() - 14 * 86400e3));
  s.getRange(2, 1, s.getLastRow() - 1, FUNNEL_HEAD.length).getValues().forEach(v => {
    const date = cellDate(v[1]).replace(/^'/, '');
    // 來源 check…、test… 是上線驗證、測試時自己點的（例：2026-12-03 的 check_test、test_review），不算進讀者的數字
    if (date >= d14 && !/^(check|test)/.test(String(v[4]))) out.rows.push({ date, event: String(v[2]), page: String(v[3]), src: String(v[4]), count: Number(v[5]) || 0 });
  });
  return out;
}
// 後台「曝光」：最近 30 天的貼文、最近 60 天每天的人數、送出則數與網站造訪、每個平台最後一次抓的結果、網站最近一次算的熱門頁面與來源
function adminReach() {
  const s = sheet().getParent().getSheetByName(REACH);
  const out = { ok: true, today: today(), updated: '', updatedAt: 0, posts: [], audience: [], delivered: [], visits: [], pages: [], refs: [], status: {}, fbaud: null, ytaud: null, morning: { posts: [], audience: [], status: null, fbaud: null, yt: { posts: [], audience: [], status: null, ytaud: null } } };
  const W = x => x && x.avg_s != null ? { avg_s: x.avg_s, len_s: x.len_s, pct: x.pct } : null, pic = x => x && /^https:\/\//.test(x.thumb || '') ? String(x.thumb) : '', tm = x => x && x.t ? String(x.t) : '';
  if (!s || s.getLastRow() < 2) return out;
  const d30 = dayOf(new Date(Date.now() - 30 * 86400e3)), d60 = dayOf(new Date(Date.now() - 60 * 86400e3));
  let last = 0;
  s.getRange(2, 1, s.getLastRow() - 1, REACH_HEAD.length).getValues().forEach(v => {
    const date = cellDate(v[1]).replace(/^'/, ''), platform = String(v[2]), kind = String(v[3]), up = v[10] instanceof Date ? v[10].getTime() : 0;
    let extra = null; try { extra = v[9] ? JSON.parse(v[9]) : null; } catch (e) { }
    if (up > last) last = up;
    const at = up ? Utilities.formatDate(new Date(up), TZ, 'MM/dd HH:mm') : '';
    if (REACH_OFF.indexOf(platform) >= 0) return;
    if (platform === 'youtube-morning') {
      const y = out.morning.yt;
      if (kind === 'post' && date >= d30) y.posts.push({ date, item: String(v[4]).replace(/^'/, ''), title: String(v[5]), url: String(v[6]), views: Number(v[8]) || 0, at, t: tm(extra), thumb: pic(extra), watch: W(extra), likes: extra && extra.likes != null ? extra.likes : null });
      else if (kind === 'audience' && date >= d60) y.audience.push({ date, value: Number(v[8]) || 0 });
      else if (kind === 'ytaud' && extra && (!y.ytaud || date >= y.ytaud.date)) y.ytaud = Object.assign({ date }, extra);
      else if (kind === 'status' && (!y.status || date >= y.status.date)) y.status = { date, ok: Number(v[8]) === 1, note: String(v[5]), at };
      return;
    }
    if (platform === 'facebook-morning') {
      if (kind === 'post' && date >= d30) out.morning.posts.push({ date, item: String(v[4]).replace(/^'/, ''), title: String(v[5]), url: String(v[6]), views: Number(v[8]) || 0, at, t: tm(extra), thumb: pic(extra), watch: W(extra), fb: extra && extra.reach != null ? { reach: extra.reach, link: extra.link, likes: extra.likes, cm: extra.cm, sh: extra.sh, follows: extra.follows, o55: extra.o55 } : null, reach: extra && extra.reach != null ? extra.reach : null, likes: extra && extra.likes != null ? extra.likes : null, follows: extra && extra.follows != null ? extra.follows : null });
      else if (kind === 'audience' && date >= d60) out.morning.audience.push({ date, value: Number(v[8]) || 0 });
      else if (kind === 'fbaud' && extra && (!out.morning.fbaud || date >= out.morning.fbaud.date)) out.morning.fbaud = Object.assign({ date }, extra);
      else if (kind === 'status' && (!out.morning.status || date >= out.morning.status.date)) out.morning.status = { date, ok: Number(v[8]) === 1, note: String(v[5]), at };
      return;
    }
    if (kind === 'post' && date >= d30) out.posts.push({ date, platform, item: String(v[4]).replace(/^'/, ''), title: String(v[5]), url: String(v[6]), type: String(v[7]), views: Number(v[8]) || 0, at,
      t: extra && extra.t ? String(extra.t) : '', thumb: extra && /^https:\/\//.test(extra.thumb || '') ? String(extra.thumb) : '', clip: extra && extra.clip ? Number(extra.clip) || 0 : 0, slot: extra && extra.slot === 'b' ? 'b' : '',  // 後台〈影片〉：發出時間、縮圖、短版第幾支、傍晚那支（2026-12-04）
      watch: extra && extra.avg_s != null ? { avg_s: extra.avg_s, len_s: extra.len_s, pct: extra.pct, skip3: extra.skip3 } : null,  // 短影音留存（tool/reach.js，2026-12-02）
      fb: extra && extra.reach != null ? { reach: extra.reach, link: extra.link, likes: extra.likes, cm: extra.cm, sh: extra.sh, replays: extra.replays, follows: extra.follows, ret: extra.ret, male: extra.male, o55: extra.o55, abroad: extra.abroad } : null });  // FB 觸及、互動、觀眾（2026-12-03）
    else if ((kind === 'audience' || kind === 'delivered' || kind === 'visits') && date >= d60) out[kind].push({ date, platform, value: Number(v[8]) || 0, extra });
    else if (kind === 'page' || kind === 'ref') out[kind + 's'].push({ date, title: String(v[5]), url: String(v[6]), value: Number(v[8]) || 0, extra });
    else if (kind === 'fbaud' && extra && (!out.fbaud || date >= out.fbaud.date)) out.fbaud = Object.assign({ date }, extra);
    else if (kind === 'ytaud' && extra && (!out.ytaud || date >= out.ytaud.date)) out.ytaud = Object.assign({ date }, extra);
    else if (kind === 'status' && (!out.status[platform] || date >= out.status[platform].date)) out.status[platform] = { date, ok: Number(v[8]) === 1, note: String(v[5]), at };
  });
  if (last) { out.updated = Utilities.formatDate(new Date(last), TZ, 'MM/dd HH:mm'); out.updatedAt = last; }
  ['posts', 'audience', 'delivered', 'visits'].forEach(k => out[k].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  [out.morning, out.morning.yt].forEach(m => ['posts', 'audience'].forEach(k => m[k].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0)));
  // 熱門頁面、來源只留最近一次算的那批（掉出前幾名的舊列不算），由多到少
  ['pages', 'refs'].forEach(k => { const last = out[k].reduce((m, x) => x.date > m ? x.date : m, ''); out[k] = out[k].filter(x => x.date === last).sort((a, b) => b.value - a.value); });
  return out;
}
function audit(who, act, target, note) {
  logSheet(AUDIT, ['time', 'who', 'action', 'target', 'note']).appendRow([new Date(), String(who || ''), act, target, note || '']);
}
const channelOf = r => isLineOnly(r) ? 'line' : r.line ? 'both' : 'email';
const dayOf = v => { if (!v) return ''; const d = v instanceof Date ? v : new Date(v); return isNaN(d) ? '' : Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); };
function adminRow(r) {
  return { id: viewId(r.token), email: isLineOnly(r) ? '' : String(r.email), lineName: String(r.line_name || ''), linePic: String(r.line_pic || ''),
    channel: channelOf(r), status: String(r.status || ''), keys: r.keys, created: dayOf(r.created), updated: dayOf(r.updated),
    lastSent: r.last_sent ? cellDate(r.last_sent) : '', referredBy: String(r.referred_by || ''), ref: String(r.ref || ''), lang: langOf(r.lang), wave: waveOfRow(r), tz: String(r.tz || ''), source: String(r.source || '') };
}
// 有人開始收或不再收：記一筆「訂閱動態」（後台看得到），再寄通知信給打開通知的後台人員（使用者 2026-11-25：「有訂閱就通知」，再加上取消也通知）。
// 收信的人：擁有者（指令碼屬性 NOTIFY_OWNER 不是 off）＋「管理者」表上 notify＝on 的管理員、客服（檢視者看不到 Email，不寄）。
// 寄給擁有者用 Gmail，寄給其他人走 Brevo；出錯只記 log，不能影響讀者的操作。指令碼屬性 NOTIFY_NEW＝off 全部不寄（動態照記）
// kind：new（第一次）／back（取消過又回來）／email（LINE 讀者加了 Email）／left（取消訂閱）；how：在哪裡做的（網站填 Email、Google、LINE、設定頁）
// 不通知：管理者在後台按停用（自己做的，後台紀錄有）、LINE 讀者改用 Email 時停掉的那筆 LINE 訂閱（人還在收）、有 Email 的人只關掉 LINE
function notifyAdmin(r, kind, how) {
  try {
    if (!r || String(r.email).toLowerCase() === ADMIN) return;
    const active = logActivity(r, kind, how);
    if (props().getProperty('NOTIFY_NEW') === 'off') return;
    const to = (ownerNotify() ? [ADMIN] : []).concat(teamList().filter(x => x.notify && x.role !== 'viewer').map(x => x.email));
    if (!to.length) return;
    const name = isLineOnly(r) ? (String(r.line_name || '') || 'LINE 讀者') : String(r.email);
    const head = { new: '新訂閱', back: '回來訂閱', email: 'LINE 讀者加了 Email', left: '取消訂閱' }[kind] || '新訂閱';
    const w = waveOfRow(r);
    const at = { asia: '亞洲（台北早上，出刊就寄）', europe: '歐洲（倫敦早上 8 點）', americas: '美洲（紐約早上 7 點）' }[w];
    const base = [['讀者', name], ['方式', how], ['管道', { email: 'Email', line: 'LINE', both: 'Email＋LINE' }[channelOf(r)]],
      ['語言', langOf(r.lang) === 'en' ? 'English' : '中文'], ['所在地（時區）', String(r.tz || '') || '沒有偵測到']];
    const lines = base.concat(kind === 'left'
      ? [['加入', dayOf(r.created) || '—'], ['最後收到', r.last_sent ? cellDate(r.last_sent) : '還沒收過'], ['目前有效訂閱', active + ' 位']]
      : [['寄送時段', at], ['勾選', (r.keys || []).length + ' 項'], ['來源', String(r.source || '') || '—'], ['目前有效訂閱', active + ' 位']]);
    const html = '<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:15px;color:#33302E;max-width:520px">'
      + '<p style="margin:0 0 12px;font-size:17px"><b>' + esc(head) + '：' + esc(name) + '</b></p><table style="border-collapse:collapse">'
      + lines.map(l => '<tr><td style="padding:4px 14px 4px 0;color:#66605C;white-space:nowrap">' + esc(l[0]) + '</td><td style="padding:4px 0">' + esc(l[1]) + '</td></tr>').join('')
      + '</table><p style="margin:16px 0 0"><a href="' + PUBLIC_URL + '/admin/#subs" style="color:#0F3D2E">打開後台的訂閱者 →</a></p>'
      + '<p style="margin:12px 0 0;font-size:12px;color:#66605C">有讀者開始收或取消訂閱時寄出。不想收的話，到後台「管理者」關掉「訂閱通知信」</p></div>';
    const subj = '【早上五分鐘】' + head + '：' + name + '（共 ' + active + ' 位）', text = lines.map(l => l[0] + '：' + l[1]).join('\n') + '\n\n' + PUBLIC_URL + '/admin/#subs';
    to.forEach(addr => { try { send(addr, subj, text, html, null, 'zh'); } catch (e) { console.error('訂閱通知寄不出去：' + e); } });
  } catch (e) { console.error('訂閱通知失敗：' + e); }
}
function adminFind(id) {
  if (!/^[0-9a-f]{16}$/.test(String(id || ''))) return null;
  return rows().find(r => r.token && viewId(r.token) === id) || null;
}
function adminOverview() {
  const all = rows().filter(r => r.token && r.status !== 'merged'), today = dayOf(new Date());
  const ago = n => dayOf(new Date(Date.now() - n * 86400e3));
  const act = all.filter(r => r.status === 'active');
  const by = {}; act.forEach(r => { const c = channelOf(r); by[c] = (by[c] || 0) + 1; });
  // 最近 30 天每天新增（現在還有效或已退訂的都算加入）、退訂
  const days = []; for (let i = 29; i >= 0; i--) days.push(ago(i));
  const joined = {}, left = {};
  all.forEach(r => {
    if (r.status !== 'pending') { const d = dayOf(r.created); joined[d] = (joined[d] || 0) + 1; }
    if (r.status === 'unsubscribed') { const d = dayOf(r.updated); left[d] = (left[d] || 0) + 1; }
  });
  const runs = (() => {
    const ss = sheet().getParent().getSheetByName(RUNLOG);
    if (!ss || ss.getLastRow() < 2) return [];
    const n = Math.min(80, ss.getLastRow() - 1);
    return ss.getRange(ss.getLastRow() - n + 1, 1, n, 8).getValues().reverse().map(v => ({
      time: v[0] instanceof Date ? Utilities.formatDate(v[0], TZ, 'yyyy-MM-dd HH:mm') : String(v[0]), date: cellDate(v[1]), mode: v[2],
      total: v[3], sent: v[4], line: v[5], personalFail: v[6], errors: String(v[7] || '') }));
  })();
  const ratings = (() => {
    const rs = sheet().getParent().getSheetByName(RATINGS);
    if (!rs || rs.getLastRow() < 2) return [];
    const m = {};
    rs.getRange(2, 1, rs.getLastRow() - 1, 5).getValues().forEach(v => {
      const d = cellDate(v[1]); if (!d) return;
      const x = m[d] = m[d] || { date: d, up: 0, down: 0, comments: 0 };
      if (v[3] === 'up') x.up++; else if (v[3] === 'down') x.down++;
      if (String(v[4] || '').trim()) x.comments++;
    });
    return Object.keys(m).sort().reverse().slice(0, 7).map(k => m[k]);
  })();
  const social = (() => {
    const ss = sheet().getParent().getSheetByName(SOCIAL);
    if (!ss || ss.getLastRow() < 2) return { days: [], token: null };
    const n = Math.min(600, ss.getLastRow() - 1);
    return socialSummary(ss.getRange(ss.getLastRow() - n + 1, 1, n, 6).getValues(), 14);
  })();
  // 訂閱來源（docs/growth.md）：還停在待確認的不算；空白＝2026-11-16 以前訂閱的
  const src = {};
  all.filter(r => r.status !== 'pending').forEach(r => {
    const k = String(r.source || ''), x = src[k] = src[k] || { source: k, total: 0, active: 0, new30: 0 };
    x.total++; if (r.status === 'active') x.active++; if (dayOf(r.created) >= ago(29)) x.new30++;
  });
  const sources = Object.keys(src).map(k => src[k]).sort((a, b) => b.total - a.total || a.source.localeCompare(b.source));
  // 每個寄送時段的有效讀者數、今天已寄幾位；歐洲、美洲另外附 waveTick 今天觸發的時間（空白＝還沒觸發）
  // unsent：今天還沒收到的讀者（後台「今天」點開寄信那一項時列出來，最多 30 位）
  // late：今天這個時段寄出以後才訂閱的人。確認時的歡迎信已經附了最新一期，明天起才照常收到，所以不算在今天的 active 裡
  // （使用者 2026-11-23：今天才訂閱的人被算成「歐洲沒收到」）。寄出的時間：亞洲＝今天第一次正式寄送（寄送紀錄），
  // 歐洲、美洲＝waveTick 觸發的時間；觸發時那個時段沒有讀者（'none'），之後才出現的今天新訂閱都算 late
  const waves = {}; WAVES.forEach(w => waves[w] = { active: 0, sent: 0, late: 0, unsent: [] });
  ['europe', 'americas'].forEach(w => waves[w].dispatched = props().getProperty('wave_' + w + '_' + today) || '');
  const asiaRun = runs.filter(x => x.date === today && x.mode === 'live').map(x => Date.parse(String(x.time).replace(' ', 'T') + ':00+08:00')).filter(t => t > 0).sort()[0];
  const sentAt = w => w === 'asia' ? asiaRun || Infinity : waves[w].dispatched === 'none' ? 0 : Date.parse(waves[w].dispatched) || Infinity;
  const ms = v => v instanceof Date ? v.getTime() : Date.parse(v) || 0;
  // 很早就填了 Email、今天才開通的人（startPending）：開始收的時間看訂閱動態，不是加入日期（2026-12-23：自動開通的人被算成「沒收到」）
  const began = {};
  activityList(200).forEach(a => { if (/^(new|back|email)$/.test(a.kind) && a.time.slice(0, 10) === today && !began[a.id]) began[a.id] = Date.parse(a.time.replace(' ', 'T') + ':59+08:00'); });
  act.forEach(r => {
    const w = waveOfRow(r), x = waves[w];
    if (r.last_sent && cellDate(r.last_sent) === today) { x.active++; x.sent++; return; }
    // 今天才訂閱的：確認時間大約是 updated（訂閱後還沒改過設定）
    if ((dayOf(r.created) === today && Math.max(ms(r.created), ms(r.updated)) > sentAt(w)) || began[viewId(r.token)] > sentAt(w)) { x.late++; return; }
    x.active++;
    if (x.unsent.length < 30) x.unsent.push({ id: viewId(r.token), name: isLineOnly(r) ? (String(r.line_name || '') || 'LINE 讀者') : String(r.email) });
  });
  return { ok: true, today, sources, waves,
    active: act.length, byChannel: { email: by.email || 0, line: by.line || 0, both: by.both || 0 },
    new7: all.filter(r => r.status !== 'pending' && dayOf(r.created) >= ago(6)).length,
    left7: all.filter(r => r.status === 'unsubscribed' && dayOf(r.updated) >= ago(6)).length,
    sentToday: act.filter(r => r.last_sent && cellDate(r.last_sent) === today).length,
    days: days.map(d => ({ date: d, joined: joined[d] || 0, left: left[d] || 0 })),
    runs, ratings, social };
}
function adminList() {
  return { ok: true, subscribers: rows().filter(r => r.token && r.status !== 'merged').map(r => adminRow(r)).sort((a, b) => (b.created || '').localeCompare(a.created || '')), activity: activityList(30) };
}
function adminDetail(id) {
  const r = adminFind(id);
  if (!r) return { ok: false, msg: '找不到這位讀者。' };
  const ss = sheet().getParent(), email = String(r.email).toLowerCase();
  const rs = ss.getSheetByName(RATINGS);
  const ratings = rs && rs.getLastRow() > 1 ? rs.getRange(2, 1, rs.getLastRow() - 1, 5).getValues()
    .filter(v => String(v[2]).toLowerCase() === email).map(v => ({ date: cellDate(v[1]), v: v[3], text: String(v[4] || '') })).reverse().slice(0, 30) : [];
  const ws = ss.getSheetByName('想追');
  const wishes = ws && ws.getLastRow() > 1 ? ws.getRange(2, 1, ws.getLastRow() - 1, 3).getValues()
    .filter(v => String(v[1]).toLowerCase() === email).map(v => ({ date: dayOf(v[0]), text: String(v[2] || '') })).reverse() : [];
  const ref = String(r.ref || '');
  return { ok: true, sub: adminRow(r), ratings, wishes, referrals: ref ? refCount(ref) : 0, deliveries: adminDeliveries(viewId(r.token)) };
}
// 後台的動作。who＝Cloudflare Access 驗證過的管理者 Email
function adminAction(id, act, who) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const r = adminFind(id);
    if (!r) return { ok: false, msg: '找不到這位讀者。' };
    if (act === 'link') {
      if (isLineOnly(r)) return { ok: false, msg: '只用 LINE 的讀者沒有 Email。請他在 LINE 按選單「我的設定」，或在網站用 6 位數號碼登入。' };
      const T = M(r.lang);
      mail(String(r.email), T.loginSubj, note(T.loginOn, T.loginBtn, manageUrl(r.token, r.lang), r.lang), r.lang);
      audit(who, 'link', id); return { ok: true, msg: '登入連結寄出去了。' };
    }
    if (act === 'stop') { update(r, { status: 'unsubscribed' }); audit(who, 'stop', id); if (r.status === 'active') logActivity(r, 'stopped', '後台停用（' + who + '）'); return { ok: true, msg: '已停用，不會再寄。' }; }
    if (act === 'resume') { update(r, { status: 'active' }); audit(who, 'resume', id); if (r.status !== 'active') logActivity(r, 'resumed', '後台恢復（' + who + '）'); return { ok: true, msg: '已恢復，下一期會寄。' }; }
    if (act === 'delete') {
      // 隱私權頁承諾的「完全刪除」：訂閱列、個人版、評分與意見、想追、寄送明細。後台紀錄只留代號，不留 Email
      const ss = sheet().getParent(), email = String(r.email).toLowerCase();
      const wipe = (name, test) => {
        const sh = ss.getSheetByName(name);
        if (!sh || sh.getLastRow() < 2) return 0;
        const vals = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(sh.getLastColumn(), 5)).getValues();
        let n = 0;
        for (let i = vals.length - 1; i >= 0; i--) if (test(vals[i])) { sh.deleteRow(i + 2); n++; }
        return n;
      };
      const n = wipe(PERSONAL, v => String(v[0]).indexOf(id + '|') === 0) + wipe(RATINGS, v => String(v[2]).toLowerCase() === email)
        + wipe('想追', v => String(v[1]).toLowerCase() === email) + wipe(DELIV, v => String(v[2]) === id);
      sheet().deleteRow(r.row);
      audit(who, 'delete', id, '連同其他紀錄 ' + n + ' 筆');
      return { ok: true, deleted: true, msg: '已刪除這位讀者和所有相關紀錄。' };
    }
    return { ok: false, msg: '不認得的動作。' };
  } finally { lock.releaseLock(); }
}

// ===== 後台 v2：回饋、菜單熱度、寄信按鈕的紀錄 =====
// 讀者在後台用閱讀碼（id）代表；name 是 Email 或 LINE 名稱，給管理者看是誰。找不到訂閱列（已刪除）的就空白
function readerIndex() {
  const m = {};
  rows().forEach(r => { if (r.token) m[String(r.email).trim().toLowerCase()] = { id: viewId(r.token), name: isLineOnly(r) ? String(r.line_name || 'LINE 讀者') : String(r.email), channel: channelOf(r) }; });
  return m;
}
const tableOf = (name, cols, max) => {
  const sh = sheet().getParent().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const n = Math.min(max, sh.getLastRow() - 1);
  return sh.getRange(sh.getLastRow() - n + 1, 1, n, cols).getValues();
};
const timeOf = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : String(v || '');
// 每期評分與留言、想追全文（各取最近 2000 筆，新的在前）。篩選在畫面上做
function adminFeedback() {
  const idx = readerIndex(), who = e => idx[String(e).trim().toLowerCase()] || { id: '', name: '', channel: '' };
  const ratings = tableOf(RATINGS, 5, 2000).map(v => {
    const w = who(v[2]);
    return { time: timeOf(v[0]), date: cellDate(v[1]), v: String(v[3] || ''), text: String(v[4] || ''), id: w.id, name: w.name, channel: w.channel };
  }).filter(x => x.date).reverse();
  const wishes = tableOf('想追', 3, 2000).map(v => {
    const w = who(v[1]);
    return { time: timeOf(v[0]), date: dayOf(v[0]), text: String(v[2] || ''), id: w.id, name: w.name, channel: w.channel };
  }).filter(x => x.text.trim()).reverse();
  return { ok: true, ratings, wishes };
}
// 菜單熱度：每個 key 有幾位有效訂閱者勾，分 只用 Email／只用 LINE／兩者。
// 寄送紀錄只有總數、沒有每個項目，所以趨勢靠快照：每天第一次打開時把今天的數字存到「菜單紀錄」（一天一列）
const MENULOG = '菜單紀錄';
function adminMenu() {
  const counts = {}, act = rows().filter(r => r.token && r.status === 'active');
  act.forEach(r => {
    const c = channelOf(r), i = c === 'email' ? 0 : c === 'line' ? 1 : 2;
    r.keys.forEach(k => { const x = counts[k] = counts[k] || [0, 0, 0]; x[i]++; });
  });
  const today = dayOf(new Date());
  const s = logSheet(MENULOG, ['date', 'counts']);
  let hist = tableOf(MENULOG, 2, 400).map(v => ({ date: cellDate(v[0]).replace(/^'/, ''), counts: (() => { try { return JSON.parse(String(v[1] || '{}')); } catch (e) { return {}; } })() }));
  if (!hist.length || hist[hist.length - 1].date !== today) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { s.appendRow(["'" + today, JSON.stringify(counts)]); } finally { lock.releaseLock(); }
    hist.push({ date: today, counts });
  }
  // 趨勢只要總數，省流量
  hist = hist.slice(-120).map(h => { const t = {}; Object.keys(h.counts).forEach(k => t[k] = [].concat(h.counts[k]).reduce((a, b) => a + (Number(b) || 0), 0)); return { date: h.date, total: t }; });
  return { ok: true, today, active: act.length, counts, history: hist };
}
// 後台的寄信按鈕（測試信、補寄）由 Pages Function 觸發 GitHub；觸發前先記在這裡，記不進去就不寄
// auto-fix：值班助理（functions/health/tick.js）自己修之前先記一筆，who＝「值班助理」
function adminLog(who, act, note, id) {
  // home-fix＝後台首頁待辦按的「重跑」（2026-12-25）；chat-action＝Telegram AI 助理的「✅ 確認」；fb-reply＝Telegram 留言卡片送出 Facebook 回覆（2026-12-03）
  if (['mail-test', 'mail-live', 'mail-resend', 'auto-fix', 'chat-action', 'fb-reply', 'home-fix'].indexOf(String(act)) < 0) return { ok: false, msg: '不認得的紀錄。' };
  // 單獨重寄：target 是閱讀碼（不存 Email），而且要是有效訂閱者
  if (act === 'mail-resend') { const r = adminFind(id); if (!r || r.status !== 'active') return { ok: false, msg: '這位不是有效訂閱者。' }; }
  audit(who, String(act), act === 'mail-resend' ? String(id) : '', String(note || '').slice(0, 300));
  return { ok: true };
}

function apiSubscribers() {
  return { ok: true, subscribers: rows().filter(r => r.status === 'active').map(r => ({
    email: String(r.email).trim().toLowerCase(), keys: r.keys, token: r.token, last_sent: r.last_sent ? cellDate(r.last_sent) : '', ref: refOf(r), line: String(r.line || ''), lang: String(r.lang || ''), wave: waveOfRow(r), tz: String(r.tz || '') })) };
}

// ===== 節日祝福（tool/greeting.js，使用者 2026-12-27：「時間一到就發 依照當地時間」）=====
// GREET_DAYS：有祝福的日子（內容在 content/greetings.json，兩邊要一樣）。全世界最早到 0 點的時區前 1.5 小時起、最晚的時區後 3 小時止，
// 每小時觸發一次 greeting.yml；誰幾點收、送過沒有，都由 tool/greeting.js 判斷
const GREET_DAYS = ['2027-01-01'];
// 早上的信「昨天的成績」（只寄給 Shawn；使用者 2026-12-30：「準時每天9點寄好了」）：墨爾本 07:50 以後的第一次 waveTick 叫 boss_mail.yml，
// 那邊等到 9:00 整才寄。每小時跑一次，所以 07:50–08:50 之間一定有一次；沒叫成功下一小時再叫，到 11 點為止
function bossTick(now, key) {
  const at = f => Utilities.formatDate(new Date(now), 'Australia/Melbourne', f), m = Number(at('H')) * 60 + Number(at('m')), k = 'wave_boss_' + at('yyyy-MM-dd'), P = props();
  if (!(m >= 470 && m < 660) || P.getProperty(k)) return;
  const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'boss' }), muteHttpExceptions: true });
  if (res.getResponseCode() === 200) P.setProperty(k, new Date(now).toISOString());
  else console.error('觸發早上的信失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
}
// 早晨日報的動畫：Facebook 台北 18:00 自己發，發出後 watch.yml 才把同一支傳到 YouTube、補來源留言。GitHub 的排程常晚好幾小時
// （2026-12-30 排 18:10，18:36 還沒跑，前一天晚 7 小時），所以由 commentTick（每 15 分鐘）叫：18:03 以後一次，19:00 以後再一次
// （第一次失敗、或 Facebook 晚發時補上；傳過的不會重複傳）。沒叫成功下一個 15 分鐘再叫，到 21 點為止
function filmTick(now, key) {
  const at = f => Utilities.formatDate(new Date(now), 'Asia/Taipei', f), m = Number(at('H')) * 60 + Number(at('m')), P = props();
  if (m < 1083 || m >= 1260) return;
  const k = 'wave_film' + (m < 1140 ? 1 : 2) + '_' + at('yyyy-MM-dd');
  if (P.getProperty(k)) return;
  const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'film' }), muteHttpExceptions: true });
  if (res.getResponseCode() === 200) P.setProperty(k, new Date(now).toISOString());
  else console.error('觸發早晨日報 YouTube 失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
}
function greetTick(now, key) {
  GREET_DAYS.forEach(d => {
    const t0 = Date.parse(d + 'T00:00:00Z');
    if (now < t0 - 15.5 * 3600e3 || now > t0 + 15 * 3600e3) return;
    const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'greeting', date: d }), muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) console.error('觸發節日祝福失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  });
}
// 送過誰（代號，不是 Email）：存在指令碼屬性 greet_日期。add 只回這次新登記到的（added），同一份不會被登記兩次；remove＝沒送成，取消登記
function greetLog(p) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) return { ok: false, error: 'bad args' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const k = 'greet_' + p.date, gone = (p.remove || []).map(String);
    let ids = JSON.parse(props().getProperty(k) || '[]');
    const added = (p.add || []).map(String).filter((x, i, a) => /^[\w-]{1,24}$/.test(x) && ids.indexOf(x) < 0 && a.indexOf(x) === i);
    if (added.length || gone.length) { ids = ids.filter(x => gone.indexOf(x) < 0).concat(added); props().setProperty(k, JSON.stringify(ids)); }
    return { ok: true, ids, added };
  } finally { lock.releaseLock(); }
}

function apiSent(p) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '') || !Array.isArray(p.emails)) return { ok: false, error: 'bad args' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const want = {}, byEmail = {};
    p.emails.forEach(m => want[String(m).trim().toLowerCase()] = true);
    // 一次讀全表，只寫 last_sent 一欄（不動 updated，那是使用者改喜好的時間）
    const s = sheet(), col = COLS.indexOf('last_sent') + 1;
    let n = 0;
    rows().forEach(r => {
      const em = String(r.email).trim().toLowerCase();
      byEmail[em] = r;
      if (want[em]) { s.getRange(r.row, col).setNumberFormat('@').setValue(p.date); n++; }
    });
    const logged = Array.isArray(p.items) ? logDeliveries(p.date, p.items, byEmail) : 0;
    return { ok: true, updated: n, logged };
  } finally { lock.releaseLock(); }
}

// ===== 待確認的人直接開通（使用者 2026-12-23：「這個訂閱不要驗證好了，現在沒驗證都直接幫他們訂閱」）=====
// 以前要按確認信才開始收，沒按的停在 status＝pending。現在每小時的 waveTick 把還是 pending 的人改成 active、寄歡迎信（附最新一期）。
// 只在讀者當地 8–21 點做（沒有時區就用台北），一次最多 30 位，其他的下一個小時再做
const START_FROM = 8, START_TO = 21, START_MAX = 30;
// 重複的信箱只留一個（使用者 2026-12-23）：每小時檢查，在寄信之前做。收起來的列 status＝merged：不寄、後台不列，資料還在試算表
// 1. 同一個信箱的不同寫法（mailbox 一樣）：留有綁 LINE 的，再來是收過信的、最早加入的
// 2. 網域打錯又重填一次（abc@gmaii.com → abd@gmail.com）：名字差兩個字以內、同一個時區、一天內加入，留網域正確的那個
function mergeSame() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const list = rows().filter(r => r.token && r.status === 'active' && !isLineOnly(r) && String(r.email || '').indexOf('@') > 0);
    const at = r => { const t = new Date(r.created).getTime(); return isNaN(t) ? 0 : t; }, low = r => String(r.email).trim().toLowerCase();
    const gone = {}, drop = (r, keep) => { if (gone[r.row] || gone[keep.row] || (r.line && r.line !== keep.line)) return; gone[r.row] = 1; update(r, { status: 'merged' }); audit('系統', 'merge', viewId(r.token), '重複，留 ' + viewId(keep.token)); };
    const box = {};
    list.filter(r => !typoOf(low(r))).forEach(r => { const k = mailbox(r.email); (box[k] = box[k] || []).push(r); });
    Object.keys(box).filter(k => box[k].length > 1).forEach(k => {
      const g = box[k].sort((a, b) => (b.line ? 1 : 0) - (a.line ? 1 : 0) || (b.last_sent ? 1 : 0) - (a.last_sent ? 1 : 0) || at(a) - at(b));
      g.slice(1).forEach(r => drop(r, g[0]));
    });
    list.filter(r => typoOf(low(r))).forEach(r => {
      const p = mailbox(r.email).split('@');
      const keep = list.find(x => { if (typoOf(low(x))) return false; const q = mailbox(x.email).split('@');
        return q[1] === p[1] && (q[0] === p[0] || (Math.min(p[0].length, q[0].length) >= 8 && letterDiff(p[0], q[0]) <= 2 && String(x.tz || '') === String(r.tz || '') && Math.abs(at(x) - at(r)) <= 864e5)); });
      if (keep) drop(r, keep);
    });
    return Object.keys(gone).length;
  } finally { lock.releaseLock(); }
}
// 兩個字串差幾個字（多一個、少一個、換一個都算一）
function letterDiff(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
}
function startPending(now) {
  now = now || new Date();
  const list = [], lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    rows().forEach(r => {
      if (list.length >= START_MAX || r.status !== 'pending' || !r.token || isLineOnly(r)) return;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email || '').trim())) return;
      let h;
      try { h = Number(Utilities.formatDate(now, String(r.tz || '') || TZ, 'H')); } catch (e) { h = Number(Utilities.formatDate(now, TZ, 'H')); }
      if (!(h >= START_FROM && h <= START_TO)) return;
      update(r, { status: 'active' });
      list.push({ token: r.token, kind: r.line ? 'email' : r.last_sent ? 'back' : 'new' });
    });
  } finally { lock.releaseLock(); }
  list.forEach(x => started(x.token, x.kind, 'Email（取消驗證，自動開通）'));
  return list.length;
}

// ===== 分時段寄送：歐洲、美洲 =====
// 每小時跑一次 waveTick：倫敦 8–10 點、紐約 7–10 點之間，今天的那一波還沒觸發，就請網站（functions/mail/wave.js）觸發寄信 Action。
// 美洲那一波沒有讀者也照樣觸發：Telegram 英文頻道在那一次貼英文美洲版（使用者 2026-11-25）。
// 同一個觸發器也管英文短影音：紐約當地 SHORT_EN_AT 的時段，今天還沒觸發就請網站觸發 short.yml 發英文影片（使用者 2026-11-23：同帳號，中文早上、英文晚一點）。
// 為什麼不用 GitHub 排程：GitHub 的排程常晚 3 小時；Apps Script 的觸發器準時。亞洲那一波照舊：routine 推上來就寄。
// 觸發器由部署的 Action 呼叫 ensureTriggers 建立（.github/workflows/apps-script.yml），不用手動。
function ensureTriggers() {
  const all = ScriptApp.getProjectTriggers(), has = all.some(t => t.getHandlerFunction() === 'waveTick');
  if (!has) ScriptApp.newTrigger('waveTick').timeBased().everyHours(1).create();
  // 值班助理每小時檢查一次（healthTick，2026-11-27）
  const hasH = all.some(t => t.getHandlerFunction() === 'healthTick');
  if (!hasH) ScriptApp.newTrigger('healthTick').timeBased().everyHours(1).create();
  // Facebook 新留言每 15 分鐘看一次（commentTick，2026-12-03）
  const hasC = all.some(t => t.getHandlerFunction() === 'commentTick');
  if (!hasC) ScriptApp.newTrigger('commentTick').timeBased().everyMinutes(15).create();
  return { ok: true, created: !has, health: !hasH, comments: !hasC };
}
// 留言回覆：每 15 分鐘請網站（functions/comments/tick.js）看 Facebook 粉專有沒有新留言，有就私訊使用者（Telegram，附 AI 建議回覆）。
// 這裡只負責準時呼叫和保存它的記憶（comment_state：通知過哪些留言）。使用者 2026-12-03。指令碼屬性 COMMENTS=off 可以暫停
function commentTick() {
  const P = props(), key = P.getProperty('SEND_API_KEY');
  if (!key) return;
  try { filmTick(Date.now(), key); } catch (e) { console.error('早晨日報 YouTube：' + e); }
  if (P.getProperty('COMMENTS') === 'off') return;
  let state = {};
  try { state = JSON.parse(P.getProperty('comment_state') || '{}'); } catch (e) { state = {}; }
  const res = UrlFetchApp.fetch(PUBLIC_URL + '/comments/tick', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, state }), muteHttpExceptions: true });
  let j = null;
  try { j = JSON.parse(res.getContentText()); } catch (e) { j = null; }
  const sj = j && j.state ? JSON.stringify(j.state) : '';
  if (sj && sj.length < 9000) P.setProperty('comment_state', sj);
  if (res.getResponseCode() !== 200 || !j || !j.ok) console.error('留言回覆：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
}
// 值班助理的記憶（healthTick 存的 health_state）：Telegram「助理狀況」按鈕（functions/telegram/webhook.js）顯示最後一次檢查、今天處理過的
function healthState() {
  let state = {};
  try { state = JSON.parse(props().getProperty('health_state') || '{}'); } catch (e) { state = {}; }
  return { ok: true, state, hide: homeHidden(), paused: props().getProperty('HEALTH') === 'off' };
}
// 後台首頁〈待辦事項〉收起來的（2026-12-25）：{ 編號: 收起來的日期 }，存在指令碼屬性 home_hide，手機電腦看到的一樣；35 天前的自動丟掉，最多留 120 個（一個值最多 9KB）
function homeHidden() {
  try { return JSON.parse(props().getProperty('home_hide') || '{}') || {}; } catch (e) { return {}; }
}
function homeHide(k, on) {
  k = String(k || '');
  if (!/^[\w:.-]{3,60}$/.test(k)) return { ok: false, msg: '不認得的編號。' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const all = homeHidden(), old = Utilities.formatDate(new Date(Date.now() - 35 * 864e5), 'Asia/Taipei', 'yyyy-MM-dd'), m = {};
    delete all[k];
    Object.keys(all).filter(x => all[x] >= old).slice(-119).forEach(x => { m[x] = all[x]; });
    if (on) m[k] = today();
    props().setProperty('home_hide', JSON.stringify(m));
    return { ok: true, hide: m };
  } finally { lock.releaseLock(); }
}
// 值班助理：每小時請網站（functions/health/tick.js）檢查今天的每一項，有異常就自己修或私訊使用者（Telegram）。
// 這裡只負責準時呼叫和保存它的記憶（health_state：哪些問題通知過、修過，避免重複），判斷和處理都在網站那邊。
// 使用者 2026-11-27。指令碼屬性 HEALTH=off 可以暫停
function healthTick() {
  const P = props(), key = P.getProperty('SEND_API_KEY');
  if (!key || P.getProperty('HEALTH') === 'off') return;
  let state = {};
  try { state = JSON.parse(P.getProperty('health_state') || '{}'); } catch (e) { state = {}; }
  const res = UrlFetchApp.fetch(PUBLIC_URL + '/health/tick', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, state }), muteHttpExceptions: true });
  let j = null;
  try { j = JSON.parse(res.getContentText()); } catch (e) { j = null; }
  // 一個值最多 9KB；超過就不存（截斷的 JSON 讀不回來），tick.js 本來就只留昨天以後的紀錄
  const sj = j && j.state ? JSON.stringify(j.state) : '';
  if (sj && sj.length < 9000) P.setProperty('health_state', sj);
  if (res.getResponseCode() !== 200) console.error('值班助理：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
}
function waveTick() {
  const d = today();
  const P = props(), key = P.getProperty('SEND_API_KEY');
  if (!key) return;
  // 節日祝福要準時，放最前面
  try { greetTick(Date.now(), key); } catch (e) { console.error('節日祝福：' + e); }
  try { bossTick(Date.now(), key); } catch (e) { console.error('早上的信：' + e); }
  // 還停在待確認的人直接開通（同一個每小時的觸發器）：出錯只記 log，不影響後面的分時段寄送
  try { startPending(); } catch (e) { console.error('待確認開通：' + e); }
  try { mergeSame(); } catch (e) { console.error('重複的信箱：' + e); }
  if (P.getProperty('confirm_reminded')) P.deleteProperty('confirm_reminded');  // 以前確認信提醒的紀錄，用不到了
  // 只留今天的紀錄
  Object.keys(P.getProperties()).filter(k => k.indexOf('wave_') === 0 && k.slice(-10) !== d).forEach(k => P.deleteProperty(k));
  let all = null;
  Object.keys(WAVE_AT).forEach(w => {
    const h = Number(Utilities.formatDate(new Date(), WAVE_AT[w], 'H'));
    if (h < WAVE_FROM[w] || h > 10) return;
    const k = 'wave_' + w + '_' + d;
    if (P.getProperty(k)) return;
    all = all || rows();
    if (w !== 'americas' && !all.some(r => r.status === 'active' && waveOfRow(r) === w)) { P.setProperty(k, 'none'); return; }
    const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: w, date: d }), muteHttpExceptions: true });
    if (res.getResponseCode() === 200) P.setProperty(k, new Date().toISOString());
    else console.error('觸發 ' + w + ' 寄信失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  });
  // 英文短影音：稿子有沒有推上來由 short.yml 自己判斷（沒有就跳過，不算失敗）
  // 只在紐約和台北是同一天時觸發（2026-11-27 修）：冬令時間紐約 11 點＝台北隔天 00 點，以前那次會去發台北「隔天」還沒寫的稿子（跳過），
  // 又把隔天的紀錄用掉，隔天紐約 8 點真正該發時就被當成發過了（11/24、11/25 沒發）。夏令時間紐約 8–11 點＝台北 20–23 點，不受影響。
  // 紀錄名稱從 wave_short-en_ 改成 wave_shorten_，舊名稱被錯誤用掉的那一天（11/27）也能照常發
  const hs = Number(Utilities.formatDate(new Date(), SHORT_EN_AT.tz, 'H'));
  const sameDay = Utilities.formatDate(new Date(), SHORT_EN_AT.tz, 'yyyy-MM-dd') === d;
  const ks = SHORT_EN_KEY + d;
  if (SHORT_EN_ON && sameDay && hs >= SHORT_EN_AT.from && hs <= SHORT_EN_AT.to && !P.getProperty(ks)) {
    const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'short-en', date: d }), muteHttpExceptions: true });
    if (res.getResponseCode() === 200) P.setProperty(ks, new Date().toISOString());
    else console.error('觸發英文短影音失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  }
  // 早上那支中文：台北 10–15 點，網站有 /v/日期/ 才觸發（2026-12-14 起）
  const kA = SHORT_A_KEY + d, hA = Number(Utilities.formatDate(new Date(), 'Asia/Taipei', 'H'));
  if (d >= SHORT_A_FROM && hA >= SHORT_A_AT.from && hA <= SHORT_A_AT.to && !P.getProperty(kA)) {
    const pageA = UrlFetchApp.fetch(PUBLIC_URL + '/v/' + d + '/', { method: 'get', muteHttpExceptions: true, followRedirects: false });
    if (pageA.getResponseCode() !== 200) console.log('早上那支的稿子還沒推上來（/v/' + d + '/ ' + pageA.getResponseCode() + '），下一小時再看');
    else {
      const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'short-a', date: d }), muteHttpExceptions: true });
      if (res.getResponseCode() === 200) P.setProperty(kA, new Date().toISOString());
      else console.error('觸發早上那支失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
    }
  }
  // 傍晚那支中文：台北 17–20 點（2026-12-17 起；之前 18–21），稿子推上來了（網站有 /v/日期/b/）才觸發；這一小時發了它，精華就等下一小時（同一個粉專不連發）
  let bNow = false;
  const ht = Number(Utilities.formatDate(new Date(), 'Asia/Taipei', 'H'));
  const kb = SHORT_B_KEY + d;
  const bAtOf = d >= SHORTS_1203_FROM ? SHORT_B_AT_1203 : SHORT_B_AT;
  if (ht >= bAtOf.from && ht <= bAtOf.to && !P.getProperty(kb)) {
    const page = UrlFetchApp.fetch(PUBLIC_URL + '/v/' + d + '/b/', { method: 'get', muteHttpExceptions: true, followRedirects: false });
    if (page.getResponseCode() !== 200) console.log('傍晚那支的稿子還沒推上來（/v/' + d + '/b/ ' + page.getResponseCode() + '），下一小時再看');
    else {
      const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'short-b', date: d }), muteHttpExceptions: true });
      if (res.getResponseCode() === 200) { P.setProperty(kb, new Date().toISOString()); bNow = true; }
      else console.error('觸發傍晚那支失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
    }
  }
  // 2026-12-14 那天不發精華（12/13 使用者：「影片應該要重質不重量」，試一天兩支 2–3 分鐘）；12/15 起照上面 CLIP_PLAN 一天 2 支
  if (d === CLIPS_OFF_DAY) return;
  // 中文短版：照 CLIP_PLAN 的順序，時段內、網址上已經有那一段的就觸發，一小時只觸發一支（已貼過的平台 short_post.js 會跳過）
  const yday = Utilities.formatDate(new Date(Date.now() - 864e5), TZ, 'yyyy-MM-dd');
  let fired = false;
  for (const c of (bNow ? [] : clipPlanOf(d))) {
    const kc = 'wave_clip' + c.n + '_' + d;  // 記在今天：今天哪一個時段發過了（prev 那兩支是昨天的影片）
    if (P.getProperty(kc) || ht < c.from) continue;
    if (ht > c.to) { P.setProperty(kc, 'missed'); continue; }
    const vd = c.prev ? yday : d;
    const bAt = Date.parse(P.getProperty(SHORT_B_KEY + d) || '');
    if (c.afterB && !(bAt && Date.now() - bAt >= 45 * 60e3)) { console.log('精華 ' + c.n + ' 等傍晚那支完整版先發'); continue; }
    if (c.gapB && bAt && Date.now() - bAt < 45 * 60e3) { console.log('精華 ' + c.n + '：傍晚那支剛發，隔 45 分鐘再發'); continue; }
    if (!clipReady(vd, c.n)) { console.log('精華 ' + c.n + '（' + vd + '）還沒做好，下一小時再看'); continue; }
    const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'clip', n: c.n, date: vd }), muteHttpExceptions: true });
    if (res.getResponseCode() === 200) P.setProperty(kc, new Date().toISOString());
    else console.error('觸發中文短版 ' + c.n + ' 失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
    fired = true;
    break;
  }
  // 照時段的那支優先；這一小時沒發任何一支，才補發之前沒真的跑的（一小時還是只發一支）
  if (!bNow && !fired) retryClip(P, key, d, yday);
}
// 觸發了但 GitHub 沒真的跑（2026-12-08 使用者同意補）：12/7 精華 6 的 clips.yml 是 startup_failure，一個步驟都沒跑，
// 觸發時 GitHub 回 200 就記成發過了，所以不會再試。現在：觸發 CLIP_RETRY_MIN 分鐘後，社群紀錄裡還沒有這支精華的任何一筆
// （貼出、跳過、失敗都算＝有跑），就再觸發一次（wave.js 帶 retry，順便用 Telegram 告訴使用者）。每支只補一次；有紀錄就記 ok，之後不再讀紀錄
const CLIP_RETRY_MIN = 60, CLIP_RETRY_KEY = 'wave_clipretry';
function retryClip(P, key, d, yday) {
  const atOf = c => Date.parse(P.getProperty('wave_clip' + c.n + '_' + d) || '');
  const due = clipPlanOf(d).filter(c => atOf(c) && !P.getProperty(CLIP_RETRY_KEY + c.n + '_' + d) && Date.now() - atOf(c) >= CLIP_RETRY_MIN * 60e3);
  if (!due.length) return false;
  const s = sheet().getParent().getSheetByName(SOCIAL), last = s ? s.getLastRow() : 0;
  const logs = last > 1 ? s.getRange(Math.max(2, last - 299), 1, Math.min(300, last - 1), 5).getValues() : [];
  for (const c of due) {
    const vd = c.prev ? yday : d, at = atOf(c), kr = CLIP_RETRY_KEY + c.n + '_' + d;
    const ran = logs.some(v => v[0] instanceof Date && v[0].getTime() >= at && cellDate(v[1]) === vd && /-clip$/.test(String(v[2]))
      && new RegExp('^精華 ' + c.n + '(\\D|$)').test(String(v[4] || '')));
    if (ran) { P.setProperty(kr, 'ok'); continue; }
    const res = UrlFetchApp.fetch(PUBLIC_URL + '/mail/wave', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ key, wave: 'clip', n: c.n, date: vd, retry: true }), muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) { console.error('補發精華 ' + c.n + ' 失敗：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200)); return false; }
    P.setProperty(kr, 'retried ' + new Date().toISOString());
    console.log('精華 ' + c.n + '（' + vd + '）觸發 ' + CLIP_RETRY_MIN + ' 分鐘後社群紀錄還是空的，補發一次');
    return true;
  }
  return false;
}
// 網址上有沒有這一段精華：日期-clips.json（1–4）或 日期-b-clips.json（5–8）裡有第 n 段
function clipReady(date, n) {
  const r = UrlFetchApp.fetch(SHORTS_URL + '/' + date + (n > CLIP_PER ? '-b' : '') + '-clips.json', { method: 'get', muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return false;
  try { return (JSON.parse(r.getContentText()).clips || []).some(x => x.n === (n > CLIP_PER ? n - CLIP_PER : n)); } catch (e) { return false; }
}
// 後台／檢查用：觸發器在不在、今天各波觸發了沒、各時段有幾位讀者
function waveStatus() {
  const P = props(), d = today(), count = {};
  rows().filter(r => r.status === 'active').forEach(r => { const w = waveOfRow(r); count[w] = (count[w] || 0) + 1; });
  return { ok: true, trigger: ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'waveTick'),
    today: d, europe: P.getProperty('wave_europe_' + d) || '', americas: P.getProperty('wave_americas_' + d) || '', shortEn: P.getProperty(SHORT_EN_KEY + d) || '',
    shortA: P.getProperty(SHORT_A_KEY + d) || '', shortB: P.getProperty(SHORT_B_KEY + d) || '', clips: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => P.getProperty('wave_clip' + n + '_' + d) || ''), readers: count };
}

// ===== 每天寄信（手動備案；平常由 GitHub Actions 寄） =====
// 每天都出刊（週一到週六日報、週日本週精選），和 routine/prompt.txt 的星期規則一致
function daily() {
  run(today(), true);
}

// 由 run 排的一次性重試
function retry() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'retry').forEach(t => ScriptApp.deleteTrigger(t));
  daily();
}

// 手動測試：在編輯器選 testToMe 執行，把 v7-test 分支上的測試期寄給自己（不改 last_sent）
function testToMe() { sendSampleToMe('test/2026-11-06-v7', 'v7-test'); }

function sendSampleToMe(path, ref) {
  const res = gh(path + '/sections.json', ref);
  const j = res.getResponseCode() === 200 ? JSON.parse(res.getContentText('UTF-8')) : null;
  if (!j) throw new Error('找不到 sections.json');
  const me = findRow('email', ADMIN);
  const m = assemble(j, me ? me.keys : KEYS, me ? me.token : '');
  send(ADMIN, '[測試] ' + j.subject, m.text, m.html, me ? manageUrl(me.token) : null);
}

function run(d, canRetry) {
  try {
    const res = gh('issues/' + d + '/sections.json');
    if (res.getResponseCode() !== 200) {
      // 雲端排程可能還沒推上來：每 15 分鐘再試，最多 4 次
      const key = 'retries_' + d, n = Number(props().getProperty(key) || 0);
      if (canRetry && res.getResponseCode() === 404 && n < MAX_RETRIES) {
        props().setProperty(key, String(n + 1));
        ScriptApp.newTrigger('retry').timeBased().after(RETRY_MINUTES * 60 * 1000).create();
        return;
      }
      return fail(d, '找不到今天的 sections.json（HTTP ' + res.getResponseCode() + '，已重試 ' + n + ' 次）。雲端排程可能沒有推上 GitHub。今天沒有寄給任何訂閱者。');
    }
    const j = JSON.parse(res.getContentText('UTF-8'));
    if (!j.subject || !j.sections || !j.sections.takeaways) return fail(d, 'sections.json 缺欄位（subject / sections.takeaways）。今天沒有寄給任何訂閱者。');

    const errors = [];
    let sent = 0;
    for (const r of rows()) {
      if (r.status !== 'active' || (r.last_sent && cellDate(r.last_sent) === d)) continue;
      try {
        const m = assemble(j, r.keys, r.token);
        send(r.email, j.subject, m.text, m.html, manageUrl(r.token));
        update(r, { last_sent: d });
        sent++;
      } catch (e) {
        errors.push(r.email + '：' + e.message);
        if (/quota|limit|配額/i.test(e.message)) break; // 超過當天寄信上限就停，剩下的不會標 last_sent
      }
    }
    if (errors.length) fail(d, '寄出 ' + sent + ' 封，' + errors.length + ' 封失敗：\n' + errors.join('\n'));
  } catch (e) {
    try { fail(d, '執行錯誤：' + (e && e.stack || e)); }
    catch (e2) { MailApp.sendEmail(ADMIN, '[失敗] 早上五分鐘 ' + d, '執行錯誤：' + e + '\n寄信也失敗：' + e2); }
  }
}

// 收件匣預覽文字（Gmail、Apple Mail 在主旨下面顯示的那一行）：用「今天要記住的 3 件事」的前兩件。
// 放在信件最前面、看不見；後面補空白字元，避免預覽接著顯示刊頭的文字。
function preheader(S) {
  const t = String((S.takeaways && S.takeaways.html) || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/來源 →/g, '').replace(/(今天|本週)要記住的 3 件事|今日重點|本週重點/, '').replace(/(^|\s)[1-3](\s|　)+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">'
    + esc(t.slice(0, 120)) + '&#847;&zwnj;&nbsp;'.repeat(60) + '</div>';
}

// 依勾選的區塊組信：刊頭（則數、閱讀時間、目錄、網頁版）→ 3 件事 → 勾選的區塊（固定順序）→ 頁尾
// token：訂閱者的 token（有的話頁尾放評分與修改喜好）；opts.web：網頁版（不放「在網頁上看」與評分）；opts.intro：歡迎信開頭的一段話
// 外觀和每日信同一套（使用者 2026-12-27）：白底、整封一種黑體，只有今日重點是墨綠卡片，深淺模式都能看。
// 下面三段「共用外觀」和 tool/send_mail.js 一字不差，layout 和 tool/pdf_layout.js 的同名函式一樣（tool/test_email_c.js 會比對），改一邊要改另一邊
const NEXT_RE = /^(接下來看|What's next|Next)$/i;
const strip = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
function parseItems(html) {
  return String(html || '').split('<div style="margin:12px 0 20px">').slice(1).map(b => {
    const meta = (b.match(/<div style="font-size:12px;color:#666666">([\s\S]*?)<\/div>/) || [])[1];
    const a = b.match(/<a\s[^>]*href="([^"]+)"[^>]*font-size:16px[^>]*>([\s\S]*?)<\/a>/);
    const sum = (b.match(/<div style="margin:4px 0">([\s\S]*?)<\/div>/) || [])[1];
    // 標籤行：第一個是「對你的影響」或「建議收聽」；2026-12-19 起新聞可以多一行「接下來看」（C 版）
    const tips = [...b.matchAll(/<b style="color:#3F8F12">([\s\S]*?)<\/b>([\s\S]*?)<\/div>/g)].map(m => ({ label: strip(m[1]).replace(/[：:?]\s*$/, ''), text: strip(m[2]) }));
    const nx = tips.find(t => NEXT_RE.test(t.label)), tip = tips.find(t => !NEXT_RE.test(t.label));
    if (!a) return null;
    return { meta: strip(meta).split('｜').map(s => s.trim()).filter(Boolean), url: a[1], title: strip(a[2]), sum: strip(sum), label: tip ? tip.label : '', tip: tip ? tip.text : '', next: nx ? nx.text : '', nextLabel: nx ? nx.label : '' };
  });
}
function parseTakeaways(html) {
  const out = { items: [], notes: [] };
  for (const m of String(html || '').matchAll(/<div style="margin:4px 0">([\s\S]*?)<\/div>/g)) {
    const n = m[1].match(/^<b>(\d)<\/b>/), a = m[1].match(/<a\s[^>]*href="([^"]+)"/);
    if (n) out.items.push({ n: n[1], text: strip(m[1].replace(/^<b>\d<\/b>/, '').replace(/<a\s[\s\S]*?<\/a>/g, '')), url: a ? a[1] : '' });
    else out.notes.push(m[1]);
  }
  return out;
}
const layout = { parseItems, parseTakeaways };
// ----- 共用外觀 1 -----
const A_BG = '#FFFFFF', A_INK = '#1B1F1D', A_BODY = '#333836', A_SUB = '#4A6257', A_LINE = '#DDE4E0', A_SOFT = '#F3F6F4';
// 墨綠卡片：白字、萊姆編號與連結（品牌色，和網站、LINE 一樣）
const CARD = { bg: '#0F3D2E', ink: '#FFFFFF', sub: '#BCC8C4', accent: '#C6F432', rule: '#355C4F' };
// 「對你的影響」的小標籤：萊姆底、深綠字。字色故意和 LINK 差一點，深色模式換 LINK 顏色時才不會連它一起換淺
const CHIP = 'display:inline-block;background:#C6F432;color:#0F3D2D;border-radius:4px;font-size:13px;line-height:1.7';
// 萊姆字、白字各包一層：平常只是普通的字，Gmail 才用混色固定顏色（見 GMAIL_CSS）
const cLime = t => '<span class="gc"><span class="gx"><span class="gd">' + t + '</span></span></span>';
const cWhite = t => '<span class="gs"><span class="gd">' + t + '</span></span>';
const cRule = '<div class="cr" style="height:1px;line-height:1px;font-size:0;background:' + CARD.rule + '"></div>';
// 整封信一種字體（使用者 2026-12-27：「字體我希望統一」）：黑體，和網站、LINE 一樣，只在最外層設一次；層次靠大小和粗細
const FONT = "-apple-system,'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
const cChip = t => '<div style="margin:36px 0 2px;border-top:1px solid ' + A_INK + ';padding-top:10px;font-size:12px;font-weight:700;letter-spacing:2px;color:' + LINK + '">' + esc(t) + '</div>';
const cSafe = s => String(s || '').trim();
// dark：放在墨綠卡片裡（字縮成 22px，手機上才不會多一行只剩一個字）
function cOneLine(j, T_, dark) {
  const h = cSafe(j.__headline);
  if (!h || h.length > 80 || /(還沒|尚未|未經|未能|無法)(查證|證實)|未證實|unverified/i.test(h)) return '';
  return '<div style="margin:' + (dark ? '0 0 18px' : '24px 0 22px') + '"><div style="font-size:12px;font-weight:700;letter-spacing:2px;color:' + (dark ? CARD.accent : LINK) + '">' + (dark ? cLime(T_.oneLine) : T_.oneLine) + '</div>'
    + '<div style="font-size:' + (dark ? 22 : 24) + 'px;font-weight:700;line-height:1.5;color:' + (dark ? CARD.ink : A_INK) + ';margin-top:8px">' + (dark ? cWhite(esc(h)) : esc(h)) + '</div></div>';
}
// 墨綠卡片：今天一句話＋三件事。三件事解析不出來就回 null（assemble 改放原本的 HTML）；one 是空的就只放三件事
function cTakeaways(html, T_, one) {
  const p = layout.parseTakeaways(html);
  if (p.items.length < 3) return null;
  const rows = p.items.map((it, i) => {
    // 事實和「所以呢」：先找分號，沒有就找第一個句號（英文版常寫成兩句）
    const t = it.text.replace(/[。.]\s*$/, '');
    const cut = (t.match(/^(.{8,}?)[；;]\s*(.+)$/) || t.match(/^(.{8,}?)(?:。|\.\s)\s*(.+)$/) || [null, t, '']);
    const fact = cut[1].trim(), so = cut[2].trim();
    return (i || one ? cRule : '') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
      + '<td valign="top" style="width:34px;padding:15px 0 14px;font-size:28px;font-weight:700;line-height:1;color:' + CARD.accent + '">' + cLime(it.n) + '</td>'
      + '<td style="padding:13px 0 13px"><div style="font-size:17px;font-weight:700;line-height:1.5;color:' + CARD.ink + '">' + cWhite(esc(fact)) + '</div>'
      + (so || it.url ? '<div class="cs" style="font-size:15px;line-height:1.65;color:' + CARD.sub + ';margin-top:3px">' + (so ? cWhite(esc(so)) : '')
        + (it.url ? (so ? '　' : '') + '<a href="' + esc(it.url) + '" style="color:' + CARD.accent + ';text-decoration:none;white-space:nowrap">' + cLime(T_.srcLink) + '</a>' : '') + '</div>' : '')
      + '</td></tr></table>';
  }).join('');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px"><tr><td class="card" bgcolor="' + CARD.bg + '" style="background:' + CARD.bg + ';border-radius:12px;padding:' + (one ? '20px 18px 6px' : '6px 18px') + '">' + one + rows + '</td></tr></table>'
    + p.notes.map(n => '<div style="font-size:13px;color:' + A_SUB + ';margin:8px 2px">' + neutral(n) + '</div>').join('');
}
function cItems(html, T_) {
  const n = (String(html || '').match(ITEM_RE) || []).length;
  const its = layout.parseItems(html);
  if (!n || its.length !== n || its.some(x => !x)) return null;
  return its.map((it, k) => {
    const meta = it.meta.filter(m => !/^(依節目介紹|By show notes)$/i.test(m)).join('・');
    const pod = /^(Podcast)$/i.test(it.meta[0] || '');
    const box = it.tip ? '<div style="margin-top:12px;background:' + A_SOFT + ';border-radius:8px;padding:12px 14px;font-size:15px;line-height:1.7;color:' + A_INK + '"><b class="gk" style="' + CHIP + '"><span class="gy"><span class="gd" style="padding:0 7px">' + esc(it.label) + '</span></span></b>　' + esc(it.tip)
      + (it.next ? '<br><b style="color:' + A_SUB + '">' + esc(it.nextLabel) + '</b>　<span style="color:' + A_SUB + '">' + esc(it.next) + '</span>' : '') + '</div>' : '';
    return '<div style="padding:12px 0 20px' + (k < its.length - 1 ? ';border-bottom:1px solid ' + A_LINE : '') + '">'
      + '<a href="' + it.url + '" style="font-size:20px;font-weight:700;line-height:1.45;color:' + A_INK + ';text-decoration:none">' + esc(it.title) + '</a>'
      + (it.sum ? '<div style="margin-top:8px;color:' + A_BODY + '">' + esc(it.sum) + '</div>' : '') + box
      + '<div style="font-size:12px;color:' + A_SUB + ';margin-top:12px;letter-spacing:.3px">' + (meta ? esc(meta) + '　' : '')
      + '<a href="' + it.url + '" style="color:' + LINK + ';text-decoration:none;white-space:nowrap">' + (pod ? T_.listen : T_.readAll) + '</a></div></div>';
  }).join('');
}
// 一則＝一個 16px 粗體標題連結（舊期數的「值得點嗎」、新期數的「對你的影響」都一樣有標題）
const ITEM_RE = /<a\s[^>]*font-size:16px[^>]*>/g;
// ----- 共用外觀 2 -----
const LINK = '#0F3D2E';
const NEUTRAL = { '#0F3D2E': A_INK, '#1F2328': A_INK, '#3F8F12': LINK, '#3E5A4F': A_INK,
  '#5E7268': A_SUB, '#66786F': A_SUB, '#6F837A': A_SUB, '#8A9A92': A_SUB, '#A9B7B0': A_SUB, '#E3EAE5': A_LINE };
const NEUTRAL_RE = new RegExp('((?:color:\\s*|solid\\s+))(' + Object.keys(NEUTRAL).join('|') + ')', 'gi');
const neutral = h => String(h || '')
  .replace(/border-left:4px solid #(?:0F3D2E|1F2328|1A1A1A);padding:4px 0 4px 14px;/gi, 'background:' + A_SOFT + ';border-radius:8px;padding:14px 16px;')
  .replace(/<b style="color:#3F8F12">/gi, '<b style="color:' + A_INK + '">')
  // 每則大標題：黑色粗體＋墨綠底線＋墨綠箭頭，一看就知道可以點
  .replace(/(<a\s[^>]*?)font-size:16px;font-weight:700;color:#3F8F12;text-decoration:underline([^>]*>)([\s\S]*?)<\/a>/gi,
    (m, a, b, t) => a + 'font-size:16px;font-weight:700;color:' + A_INK + ';text-decoration:underline;text-decoration-color:' + LINK + ';text-underline-offset:3px' + b + t + '<span style="color:' + LINK + ';text-decoration:none">&nbsp;→</span></a>')
  .replace(/border:1\.5px solid #3F8F12/gi, 'border:1px solid #3F8F12')
  .replace(NEUTRAL_RE, (m, p, c) => p + NEUTRAL[c.toUpperCase()]);
// ----- 共用外觀 3：深淺兩用（各信箱深色模式的做法見 tool/send_mail.js 同一段的說明）-----
const DARK = { bg: '#121614', ink: '#F1F4F2', body: '#D3DAD6', sub: '#9DACA5', line: '#2C3632', soft: '#1C2320', link: '#8FD4A8', up: '#FF8A8A', down: '#6FCF97' };
const CARD_FIX = 'background-image:linear-gradient(' + CARD.bg + ',' + CARD.bg + ')!important';
const LIME = 'linear-gradient(' + CARD.accent + ',' + CARD.accent + ')';
const GMAIL_CSS = 'u + .body .card{' + CARD_FIX + '}'
  + 'u + .body .gs{background:#000;mix-blend-mode:screen}u + .body .gd{background:#000;mix-blend-mode:difference}'
  + 'u + .body .cs{color:#c8c8c8!important}u + .body .cr{background-image:linear-gradient(' + CARD.rule + ',' + CARD.rule + ')!important}'
  + 'u + .body .gc,u + .body .gk{background-image:' + LIME + '!important}u + .body .gc{display:inline-block;mix-blend-mode:screen}'
  + 'u + .body .gx{display:block;background:#000;mix-blend-mode:multiply}u + .body .gy{display:block;background:#fff;mix-blend-mode:multiply}'
  + 'u + .body .gx .gd,u + .body .gy .gd{display:block;color:#fff}';
const has = (v, css) => '[style*="' + v + '"]{' + css + '!important}';
const DARK_CSS = '[data-ogsb] .card,.card[data-ogsb]{' + CARD_FIX + '}'
  + '@media (prefers-color-scheme:dark){.body{background:' + DARK.bg + '!important}.card{' + CARD_FIX + '}'
  + has('background:' + A_BG, 'background:' + DARK.bg) + has('background:' + A_SOFT, 'background:' + DARK.soft)
  + [[A_INK, DARK.ink], [A_BODY, DARK.body], [A_SUB, DARK.sub], [LINK, DARK.link], ['#444444', DARK.body], ['#666666', DARK.sub], ['#C8102E', DARK.up], ['#0B7A3E', DARK.down]].map(([l, d]) => has('color:' + l, 'color:' + d)).join('')
  + [[A_INK, DARK.sub], [A_LINE, DARK.line], [LINK, DARK.link]].map(([l, d]) => has('solid ' + l, 'border-color:' + d)).join('') + '}';
const mailDoc = (body, lang) => '<!DOCTYPE html><html lang="' + (lang === 'en' ? 'en' : 'zh-Hant') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>' + GMAIL_CSS + '</style><style>:root{color-scheme:light dark}' + DARK_CSS + '</style></head>'
  + '<body class="body" style="margin:0;padding:0;background:' + A_BG + '">' + body + '</body></html>';
// ----- 共用外觀結束 -----
// 刊頭：刊名，右邊日期，下面一粗一細雙線
const masthead = (date, wd, lang) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
  + '<td style="font-size:26px;font-weight:700;letter-spacing:' + (langOf(lang) === 'en' ? '0' : '2px') + ';color:' + A_INK + ';line-height:1.3">' + M(lang).name + '</td>'
  + (date ? '<td align="right" style="font-size:12px;letter-spacing:.5px;color:' + A_SUB + ';white-space:nowrap">' + (langOf(lang) === 'en'
    ? Utilities.formatDate(new Date(date + 'T12:00:00+08:00'), TZ, 'EEE, MMM d')
    : Number(date.slice(5, 7)) + ' 月 ' + Number(date.slice(8, 10)) + ' 日・週' + wd) + '</td>' : '')
  + '</tr></table><div style="border-top:2px solid ' + A_INK + ';border-bottom:1px solid ' + A_INK + ';height:3px;margin:12px 0 10px"></div>';

// 英文版（歡迎信用）：外框文字換英文，連到 /en/ 的頁面
const ASM = {
  zh: { meta: (n, m) => n + ' 則・約 ' + m + ' 分鐘', web: '網頁版 →', sep: '・', oneLine: '今天一句話', srcLink: '來源 →', readAll: '閱讀全文 →', listen: '收聽 →', rateQ: '本期內容對你有幫助嗎？', up: '👍 有幫助', down: '👎 普通',
    share: a => '覺得實用？分享給朋友：' + a, refLink: '你的推薦連結', nets: ['line', 'whatsapp', 'facebook'], disclaimer: '本內容僅為資訊整理，不構成投資建議；摘要依各來源撰寫，細節請以原文為準',
    why: '你收到此信是因為訂閱了早上五分鐘　', manage: '修改訂閱設定或取消訂閱', archive: '往期內容',
    textHead: (d, n, m) => '早上五分鐘 ' + d + '（' + n + ' 則・約 ' + m + ' 分鐘）', textWeb: '網頁版：', textSec: t => '\n【' + t + '】\n', textManage: '修改訂閱設定或取消訂閱：' },
  en: { meta: (n, m) => n + ' items · about ' + m + ' min', web: 'Read on the web →', sep: ' · ', oneLine: 'Today in one line', srcLink: 'Source →', readAll: 'Read more →', listen: 'Listen →', rateQ: 'Was today\'s issue useful?', up: '👍 Useful', down: '👎 Meh',
    share: a => 'Enjoying it? Share it: ' + a, refLink: 'your referral link', nets: ['whatsapp', 'linkedin', 'facebook'], disclaimer: 'For information only, not investment advice. Summaries are based on each source; check the original for details.',
    why: 'You are receiving this because you subscribed to ' + EN_NAME + '. ', manage: 'Change preferences or unsubscribe', archive: 'Past issues',
    textHead: (d, n, m) => EN_NAME + ' ' + d + ' (' + n + ' items, about ' + m + ' min)', textWeb: 'Read on the web: ', textSec: t => '\n[' + t + ']\n', textManage: 'Change preferences or unsubscribe: ' },
};
// 分享連結：和 tool/send_mail.js 的 SHARE_NETS 同一套（一般網址，不載入社群平台的程式；帶推薦碼 ref 與來源 src）
const SHARE_NETS = {
  line: { name: 'LINE', url: (u, t) => 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(u) },
  whatsapp: { name: 'WhatsApp', url: (u, t) => 'https://wa.me/?text=' + encodeURIComponent(t + ' ' + u) },
  facebook: { name: 'Facebook', url: (u, t) => 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u) },
  linkedin: { name: 'LinkedIn', url: (u, t) => 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u) },
};
const shareParams = (u, ref, src) => u + '?' + (ref ? 'ref=' + ref + '&' : '') + 'src=' + src;
const SECTION_EN = { markets: 'Markets', macro: 'Economy & rates', tw: 'Markets & companies', ai: 'AI & tech', podcasts: 'Podcast picks', calendar: "What's next" };
function assemble(j, keys, token, opts) {
  opts = opts || {};
  const lang = langOf(opts.lang), A = ASM[lang], en = lang === 'en';
  const S = j.sections, T = j.text || {};
  const d = new Date(j.date + 'T00:00:00+08:00');
  const wd = '日一二三四五六'[Number(Utilities.formatDate(d, TZ, 'u')) % 7];
  const picked = SECTIONS.filter(s => keys.indexOf(s.key) >= 0 && S[s.key] && S[s.key].html);
  const items = picked.reduce((n, s) => n + (S[s.key].html.match(/<a\s[^>]*font-size:16px[^>]*>/g) || []).length, 0);
  const minutes = Math.max(2, Math.ceil(items / 3));
  const issueUrl = en ? webUrl() + '/en/issues/' + j.date + '/' + (WAVES.indexOf(j.region) >= 0 ? j.region + '/' : '') : webUrl() + '?issue=' + j.date;
  const url = token ? manageUrl(token, lang) : '';
  const blue = 'color:' + LINK + ';text-decoration:underline';
  const secName = s => S[s.key].title || (en ? SECTION_EN[s.key] : '') || s.label;
  // 排序和每日信一樣：新聞在前，市場數字、接下來要看在後
  const order = picked.filter(s => s.key !== 'markets' && s.key !== 'calendar').concat(picked.filter(s => s.key === 'markets'), picked.filter(s => s.key === 'calendar'));
  const body = s => s.key === 'markets' ? '<div style="margin-top:8px">' + neutral(S[s.key].html).replace(/#666666/gi, A_SUB).replace(/#E5E5E5|#EEEEEE/gi, A_LINE) + '</div>'
    : s.key === 'calendar' ? '<div style="margin-top:8px;font-size:15px">' + neutral(S[s.key].html) + '</div>' : (cItems(S[s.key].html, A) || neutral(S[s.key].html));
  const rateBtn = (v, label) => '<a href="' + esc(siteUrl(lang) + '?rate=' + v + '&d=' + j.date + '&t=' + token) + '" style="display:inline-block;font-size:13px;font-weight:700;color:' + A_INK + ';border:1px solid ' + A_INK + ';border-radius:4px;padding:5px 14px;margin-right:8px;text-decoration:none;background:#FFFFFF">' + label + '</a>';
  // 分享：連到這一期的共用網頁（英文版是 /en/issues/日期/，朋友依時區看到他那一區），帶這位讀者的推薦碼
  const ref = /^[0-9a-f]{8}$/.test(opts.ref || '') ? opts.ref : '';
  const shareBase = PUBLIC_URL + (en ? '/en' : '') + '/issues/' + j.date + '/';
  const shareTitle = (en ? EN_NAME + ': ' : '早上五分鐘：') + String(j.subject || '').replace(/^📬\s*/, '');
  const shareLinks = A.nets.map(n => '<a href="' + esc(SHARE_NETS[n].url(shareParams(shareBase, ref, 'share_' + n), shareTitle)) + '" style="' + blue + ';white-space:nowrap">' + SHARE_NETS[n].name + '</a>').join(A.sep)
    + (ref ? A.sep + '<a href="' + esc(shareParams(PUBLIC_URL + (en ? '/en/' : '/'), ref, 'share_mail')) + '" style="' + blue + ';white-space:nowrap">' + A.refLink + '</a>' : '');
  const html = '<div style="max-width:600px;margin:0 auto;background:' + A_BG + ';padding:' + (opts.web ? '6px 0 8px' : '26px 20px 32px') + ';font-family:' + FONT + ';color:' + A_INK + ';font-size:16px;line-height:1.75">'
    + (opts.web ? '' : preheader(S))
    + masthead(j.date, wd, lang)
    + (opts.intro ? '<div style="background:' + A_SOFT + ';border-radius:8px;padding:12px 14px;margin:14px 0;font-size:15px;line-height:1.65">' + opts.intro + '</div>' : '')
    + '<div style="font-size:12px;color:' + A_SUB + ';letter-spacing:.5px">' + A.meta(items, minutes)
    + (opts.web ? '' : '　<a href="' + esc(issueUrl) + '" style="' + blue + ';white-space:nowrap">' + A.web + '</a>') + '</div>'
    + (cTakeaways(S.takeaways.html, A, cOneLine(j, A, true)) || cOneLine(j, A) + neutral(S.takeaways.html))
    + order.map(s => cChip(secName(s)) + body(s)).join('')
    + (token && !opts.web ? '<div style="margin-top:32px;padding:14px 0 4px;border-top:1px solid ' + A_INK + '"><div style="font-size:14px;font-weight:700;margin-bottom:8px">' + A.rateQ + '</div>' + rateBtn('up', A.up) + rateBtn('down', A.down) + '</div>' : '')
    + '<div style="font-size:13px;color:' + A_SUB + ';margin-top:12px;line-height:1.9">' + A.share(shareLinks) + '</div>'
    + '<div style="font-size:11px;color:' + A_SUB + ';margin-top:14px;border-top:1px solid ' + A_LINE + ';padding-top:10px">' + A.disclaimer
    + (url ? '<br>' + A.why + '<a href="' + esc(url) + '" style="color:' + A_SUB + ';text-decoration:underline">' + A.manage + '</a>' : '')
    + '　<a href="' + esc(en ? webUrl() + '/en/issues/' : webUrl() + '?archive') + '" style="color:' + A_SUB + ';text-decoration:underline">' + A.archive + '</a></div>'
    + '</div>';
  const text = [A.textHead(j.date, items, minutes), A.textWeb + issueUrl, '', T.takeaways || '']
    .concat(picked.map(s => A.textSec(secName(s)) + (T[s.key] || '')))
    .concat(url ? ['', A.textManage + url] : []).join('\n');
  return { html: html, text: text };
}

// 管理連結信的內文
// 刊頭和每日信相同
function note(msg, button, link, lang) {
  return '<div style="max-width:480px;margin:0 auto;background:' + A_BG + ';padding:26px 20px 32px;font-family:' + FONT + ';color:' + A_INK + ';font-size:16px;line-height:1.75">'
    + masthead('', '', lang)
    + '<p style="margin:16px 0">' + esc(msg) + '</p>'
    // 按鈕和重點卡片同一個墨綠，深色模式也用同一招固定顏色（class 見共用外觀 3）
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px"><tr><td class="card" bgcolor="' + CARD.bg + '" style="background:' + CARD.bg + ';border-radius:8px"><div class="gs"><div class="gd">'
    + '<a href="' + esc(link) + '" style="display:inline-block;color:' + CARD.ink + ';padding:12px 22px;text-decoration:none;font-weight:700">' + esc(button) + ' →</a></div></div></td></tr></table>'
    + '<p style="font-size:12px;color:' + A_SUB + ';margin:0;word-break:break-all">' + M(lang).copyLink + '<br>' + esc(link) + '</p></div>';
}
function mail(to, subject, html, lang) { send(to, subject, html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), html, null, lang); }

// 失敗通知附上查原因的地方：routine 的執行紀錄、GitHub 上當天的資料夾
const ROUTINE_URL = 'https://claude.ai/code/routines/trig_01SWDjN5zW9Jxp8MiEWVJ7sr';
function fail(d, msg) {
  msg += '\n\n查原因：\n- routine 執行紀錄：' + ROUTINE_URL + '\n- GitHub 當天資料夾：https://github.com/' + REPO + '/tree/main/issues/' + d
    + '\n- data snapshot Action：https://github.com/' + REPO + '/actions/workflows/data.yml';
  send(ADMIN, '[失敗] 早上五分鐘 ' + d, msg, null, null);
}

// ===== GitHub 與 Gmail =====
function gh(path, ref) {
  const token = props().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('指令碼屬性裡沒有 GITHUB_TOKEN');
  return UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + '/contents/' + path + (ref ? '?ref=' + ref : ''), {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw' },
    muteHttpExceptions: true,
  });
}

// 用 Gmail API 寄 UTF-8 信，主旨與寄件人名稱用 RFC 2047 編碼；有 unsubUrl 就加 List-Unsubscribe
// 歡迎信、登入連結：有 Brevo API 金鑰（指令碼屬性 BREVO_API_KEY，部署時從 GitHub secret 帶進來）就用 Brevo，
// 寄件人和每天的日報一樣是 brief@fiveminute.today；Brevo 出錯就改用 Gmail（這個 Apps Script 帳號），信一定寄得出去。
// 失敗通知（寄給 ADMIN）不經過 Brevo，直接用 Gmail。
const MAIL_FROM = 'brief@fiveminute.today';
function send(to, subject, text, html, unsubUrl, lang) {
  const key = props().getProperty('BREVO_API_KEY');
  if (key && to !== ADMIN) {
    try {
      const body = { sender: { name: M(lang).name, email: MAIL_FROM }, replyTo: { email: MAIL_FROM }, to: [{ email: to }], subject,
        htmlContent: mailDoc(html || esc(text).replace(/\n/g, '<br>'), langOf(lang)), textContent: text };
      if (unsubUrl) body.headers = { 'List-Unsubscribe': '<' + unsubUrl + '>' };
      const res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', { method: 'post', contentType: 'application/json',
        headers: { 'api-key': key, accept: 'application/json' }, payload: JSON.stringify(body), muteHttpExceptions: true });
      if (res.getResponseCode() < 300) return;
      console.error('Brevo 寄信失敗，改用 Gmail：' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
    } catch (e) { console.error('Brevo 寄信失敗，改用 Gmail：' + e); }
  }
  sendGmail(to, subject, text, html, unsubUrl, lang);
}
function sendGmail(to, subject, text, html, unsubUrl, lang) {
  const enc = s => '=?UTF-8?B?' + Utilities.base64Encode(s, Utilities.Charset.UTF_8) + '?=';
  const b64 = s => Utilities.base64Encode(s, Utilities.Charset.UTF_8).replace(/.{76}/g, '$&\r\n');
  const alt = 'alt' + Utilities.getUuid();
  const lines = [
    'From: ' + enc(M(lang).name) + ' <' + owner() + '>',
    'To: ' + to,
    'Subject: ' + enc(subject),
    'MIME-Version: 1.0',
  ];
  if (unsubUrl) lines.push('List-Unsubscribe: <' + unsubUrl + '>');
  lines.push(
    'Content-Type: multipart/alternative; boundary="' + alt + '"',
    '',
    '--' + alt,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text),
    '--' + alt,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(mailDoc(html || esc(text).replace(/\n/g, '<br>'), langOf(lang))),
    '--' + alt + '--');
  const raw = Utilities.base64EncodeWebSafe(lines.join('\r\n'), Utilities.Charset.UTF_8);
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}
