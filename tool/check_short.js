// 檢查每日短影音稿 issues/日期/short.json（routine 推之前跑；short.yml 產生影片前也會再跑一次）。
// 用法：node tool/check_short.js issues/2026-11-18（中文）、node tool/check_short.js issues/2026-11-18/en（英文版，"lang": "en"）、
//       node tool/check_short.js issues/2026-11-18/b（傍晚那支中文，"slot": "b"，2026-12-03 起）；--no-repeat＝不檢查撞題（short.yml 複查用）
// 擋下來（exit 1）：格式錯、太長太短、出現 AI 套路句、畫面或旁白裡的數字在最近 7 天的日報找不到（也沒寫在 derived 說明怎麼算的）、
// 和當天的中文版或前兩天的短影音撞題（見 repeats）。
// 格式與寫稿規則見 docs/shorts.md，範例 routine/short-example.json。
'use strict';
const fs = require('fs');
const TG = require('./topic_gate');
const path = require('path');

const TYPES = ['hook', 'chart', 'bignumber', 'cards', 'chain', 'takeaway', 'cta'];
// v4 版型（"style": "v4"，使用者 2026-11-27）：多了 grid、flow、quote、say，結尾是 question（故事的問題＋固定的道別句），不用 cta
const TYPES4 = ['hook', 'chart', 'bignumber', 'cards', 'chain', 'grid', 'flow', 'quote', 'say', 'question'];
const BYE = { zh: '想每天收到，連結在貼文下方，明天見。', en: 'The free signup link is below. See you tomorrow.' };
// 成長計畫的寫稿實驗（G-2026-11-28-6，playbook 測試中時）可以用的另一句；實驗結束後採用就換掉 BYE、不採用就拿掉
const BYE_ALT = { zh: ['連結在下方，加 LINE 每天早上收到，明天見。'], en: [] };
const STRIP = /[\s，。；：、？！,.%「」]/g;
// AI 套路句（docs/shorts.md「寫稿原則」）：只檢查旁白
const BANNED = [
  [/不是[^，。；？]{1,14}[，,]?\s*(而)?是/, '「不是 X，而是 Y」對比句'],
  [/問題(就)?出在[^，。]{0,10}[：:]/, '「問題出在……：」先下標題再冒號'],
  [/簡單(來)?說|總(而言)?之|值得注意的是|有[兩三]件事/, '套路轉折詞'],
  [/——|—/, '破折號'],
];
const LIMITS = { scenes: [5, 8], chars: [140, 172], line: 24 };  // 2026-11-28：字幕放大、旁白放慢，一句短一點、總字數少一點，影片才不會超過 55 秒；2026-11-30：184 字做出 60.3 秒、超過 58 秒上限，上限改 172（2026-11-30 那支沒補發）
// 英文版：算字數（words）。Kokoro af_heart 每秒約 2.9 字，140 字約 48 秒（加上場間停頓約 52 秒）
// 旁白會被念出來（字幕也是同一句）：寫成要念的字。2026-12-01 樣片把「11/23」念成「11 斜線 23」，使用者：誰會這樣說
const SPEAK = [
  [/\d\s*\/\s*\d/, '會念成「斜線」（日期寫「11 月 23 日」，分數寫「三分之一」）'],
  [/[~～→＋＝=＆]|(?<![A-Za-z])&(?![A-Za-z])|(?<![\w%])\+(?=\d)/, '會念出符號（寫成要念的字：到、加、等於、漲）'],
];
const SPEAK_EN = [
  [/\b\d{1,2}\/\d{1,2}\b/, 'read aloud as "slash" (write "November 23")'],
  [/[~→=]|(?<![A-Za-z])&(?![A-Za-z])/, 'symbol read aloud (write the word)'],
];
const LIMITS_EN = { words: [100, 140], line: 20 };
const BANNED_EN = [
  [/\bit'?s not (just )?[^,.;?]{1,30}[,;]\s*(it'?s|but)\b/i, '"It\'s not X, it\'s Y" contrast'],
  [/\b(in short|in a nutshell|simply put|to sum up|let'?s dive|here'?s the thing|two things|three things|it'?s worth noting)\b/i, 'stock AI phrase'],
  [/—| - /, 'dash'],
];
// 第二句 2026-11-27 起改成「連結在貼文下方」（Facebook、Threads 的說明文字和 Facebook 留言都有訂閱連結）；之前寫好的稿子用舊句子也照樣通過
const CTA_EN = ['FiveMinute Daily. One story, made simple, every morning.', "The free signup link is below. See you tomorrow."];
const CTA_EN_OLD = ['FiveMinute Daily. One story, made simple, every morning.', "The link's in the bio. See you tomorrow."];
// 英文版畫面上限（字元數；大標題太寬會自動縮字）。2026-11-23 英文樣板都在範圍內
const clen = s => String(s || '').replace(/\*/g, '').length;
const FIT_EN = {
  hook: s => [(String(s.title || '').split('\n').length > 3) && 'title max 3 lines (\\n)', String(s.title || '').split('\n').some(l => clen(l) > 20) && 'title lines max 20 characters', (s.chips || []).length > 2 && 'chips max 2'],
  chart: s => [(s.points || []).length > 4 && 'points max 4', (s.points || []).some(p => clen(p.label) > 12) && 'point label max 12 characters', s.total && clen(s.kicker) + clen(s.total.label) + clen(s.total.value) > 36 && 'kicker + total max 36 characters', s.badge && clen(s.badge.text) > 18 && 'badge text max 18 characters'],
  bignumber: s => [clen(s.value) + clen(s.unit) > 11 && 'value + unit max 11 characters', (s.bars || []).length > 3 && 'bars max 3', (s.bars || []).some(b => !(Number(b.value) >= 0)) && 'bar value must be a number 0 or more'],
  cards: s => [(s.cards || []).length > 2 && 'cards max 2', (s.cards || []).some(c => clen(c.title) > 30) && 'card title max 30 characters', (s.cards || []).some(c => clen(c.sub) > 50) && 'card sub max 50 characters'],
  chain: s => [(s.nodes || []).length > 3 && 'nodes max 3', (s.nodes || []).some(n => clen(n.title) > 18) && 'node title max 18 characters', (s.nodes || []).some(n => clen(n.link) > 28 || clen(n.sub) > 28) && 'node link/sub max 28 characters'],
  takeaway: s => [(s.points || []).length > 2 && 'points max 2', (s.points || []).some(p => clen(p.title) > 18 || clen(p.sub) > 34) && 'point title max 18, sub max 34 characters', ((s.card || {}).bullets || []).length > 2 && 'bullets max 2', ((s.card || {}).bullets || []).some(b => clen(b) > 50) && 'bullet max 50 characters'],
};
// v4 畫面上限（2026-11-27 樣片 1080×1920 實測；中文字數／英文字元數）
const lines2 = (s, n, max, L) => String(s || '').split('\n').length > n || String(s || '').split('\n').some(l => L(l) > max);
const fit4 = (L, m) => ({
  hook: s => [lines2(s.title, 2, 9 * m, L) && 'title 最多 2 行、每行 ' + 9 * m + ' 字', (s.chips || []).length > 2 && 'chips 最多 2 個',
    (s.chips || []).some(c => L(c.label) > 6 * m || L(c.text) > 6 * m || L(c.sub) > 10 * m) && 'chip 的 label、text ' + 6 * m + ' 字內，sub ' + 10 * m + ' 字內'],
  grid: s => [!(Number(s.count) >= 2 && Number(s.count) <= 12) && 'count 要 2–12', L(s.title) > 12 * m && 'title ' + 12 * m + ' 字內', L(s.note) > 14 * m && 'note ' + 14 * m + ' 字內',
    L(s.mark) > 2 * m && 'mark ' + 2 * m + ' 字內', (s.labels || []).some(x => L(x) > 4 * m) && 'labels 每個 ' + 4 * m + ' 字內'],
  flow: s => [!(s.center && s.from && s.to) && '要有 center、from、to', [s.center, s.from, s.to].some(x => x && (L(x.title) > 7 * m || L(x.sub) > 10 * m)) && 'title ' + 7 * m + ' 字內、sub ' + 10 * m + ' 字內',
    [s.from, s.to].some(x => x && L(x.label) > 6 * m) && 'label ' + 6 * m + ' 字內'],
  quote: s => [!s.hl && '要有 hl（標亮的那句）', L(s.title) > 12 * m && 'title ' + 12 * m + ' 字內', L(s.from) > 30 * m && 'from ' + 30 * m + ' 字內', L(s.hl) > 30 * m && 'hl ' + 30 * m + ' 字內', L(s.note) > 18 * m && 'note ' + 18 * m + ' 字內'],
  say: s => [!s.title && '要有 title', lines2(s.title, 2, 12 * m, L) && 'title 最多 2 行、每行 ' + 12 * m + ' 字', L(s.sub) > 30 * m && 'sub ' + 30 * m + ' 字內',
    (s.points || []).length > 2 && 'points 最多 2 個', (s.points || []).some(p => L(p.label) > 4 * m || L(p.text) > 8 * m) && 'point 的 label ' + 4 * m + '、text ' + 8 * m + ' 字內'],
  question: s => [!s.question && '要有 question', lines2(s.question, 2, 11 * m, L) && 'question 最多 2 行、每行 ' + 11 * m + ' 字'],
});
// v5（使用者 2026-12-01：一支講一件事、每場一張真實照片，見 docs/shorts.md「v5 版型」）
const TYPES5 = ['photo'];
const LIMITS5 = { chars: [120, 160] };  // 約 40–50 秒
const BYE5 = '想每天收到，加 LINE 好友，明天見。';
// v6 結尾（2026-12-03，使用者同意「先做 A、B1、C」）：不在影片裡說「加 LINE」——警方一直宣導「加 LINE 談投資＝詐騙」，
// 財經影片講加 LINE 正是那個樣子。改成講免費、連結在哪（FB 在留言、IG／YouTube 在說明），不能做什麼寫在留言和落地頁。12/3 以前的稿子用 BYE5 也算過
const BYE6 = '想每天免費收到，連結在下方，明天見。';
// v6 結尾改叫人按追蹤（2026-12-05，使用者同意：北極星是 FB 追蹤人數，學豪享生活片尾「按讚／分享／追蹤」；原本叫人離開 FB 去 LINE／網站）。
// 念這句時畫面蓋上「按讚、分享、＋追蹤」字卡（tool/explainer/player.html #outro）；訂閱連結仍在 FB 留言與說明文字。12/5 以前的稿子用 BYE6、BYE5 也算過
const BYE7 = '覺得有用，按個追蹤，明天見。';
// 同一天使用者選了人設名字「小五」（女聲 Despina）：結尾先自我介紹。BYE7 的稿子也算過
const BYE8 = '我是小五，覺得有用，按個追蹤，明天見。';
// 同一天稍晚使用者把名字改成「小午」（念起來一樣，字幕和片尾字卡顯示「小午」）。BYE8 的稿子也算過
const BYE9 = '我是小午，覺得有用，按個追蹤，明天見。';
const fit5 = s => [
  !(s.image && (s.image.q || s.image.wiki || s.image.file)) && '要寫 image（q 搜尋關鍵字、wiki 英文維基條目或 file 檔名，英文）',
  s.image && [s.image.q, s.image.wiki, ...(s.image.alt || [])].some(x => x && /[　-〿㐀-鿿＀-￯]/.test(x)) && 'image 的關鍵字要用英文',
  !s.question && !String(s.label || '').trim() && '要寫 label（照片左下角：這是誰、哪裡，例如「黃仁勳｜輝達執行長」）',
  len(s.label) > 22 && 'label 22 字內',
  s.stat && (len(s.stat.text) > 6 || len(s.stat.sub) > 14) && 'stat 的 text 6 字內、sub 14 字內',
  s.question && lines2(s.question, 2, 11, len) && 'question 最多 2 行、每行 11 字',
];
// v6 動畫解說（使用者 2026-12-02 核可：「完全依照晶思的製作方式模仿」；docs/shorts-v6.md）
// 一支 60–85 秒、5–8 場；每場 1–3 個畫面元素，跟著旁白第幾句（at）出現；「本節目換算」有需要才放（2026-12-30 起不強制）；每場要有出處。
const TYPES6 = ['quote', 'chips', 'timeline', 'entity', 'bars', 'counter', 'formula', 'block', 'route', 'checks', 'note', 'split', 'datecard', 'question', 'map'];
const LIMITS6 = { scenes: [5, 8], chars: [220, 260], line: 16, els: [1, 3] };  // 2026-12-02：290 字用第二個語音模型念成 92.2 秒、超過 88 秒上限，上限改 260（約 83 秒）
// 15 秒版（"length": "15s"，2026-12-05 使用者：「適不適真的 <15 秒的效果比較好」「以每支影片來說 97/13 遠遠大於 38/10」→ 自動實驗 E5 比 15 秒以下和現在的長度）：
//   2 場、38–50 字（12/5 傍晚放慢後的實測：254 字 6 場念成 65.2 秒，約每秒 4.2 字；加片頭 0.5、場間 0.6×2、片尾 1.2 秒，約 12–15 秒）；
//   第一場大數字＋換算，最後一場只放固定結尾，不要求請留言、請收藏（放不下）
const LIMITS6S = { scenes: [2, 2], chars: [38, 50] };
// 台股收盤系列（使用者 2026-12-07：題目、結構、形式照豪享生活）：他每個交易日的收盤 Reel 105–128 秒（research/benchmarks/2026-12-05-豪享生活.md），
//   7–8 場、400–480 字（每秒約 4.2 字＋場間停頓，約 102–121 秒）；上限 voice.py MAX_SERIES、short_video.py V6_MAX_SERIES
const LIMITS6C = { scenes: [7, 8], chars: [400, 480] };
const CLOSE_SERIES = '台股收盤';
// 深度解說（使用者 2026-12-12：學價值股雷達，5 分鐘左右講透一個問題）：9–16 場、650–1,200 字，每場可以有 chapter（章節名）和 h／h_hl／h_dir（這一章的標題），不剪精華
// 2026-12-14 起（使用者 2026-12-13：「影片應該要重質不重量」「1 天兩隻，時間、內容都模仿他（價值股雷達）」，選了「兩支都做 2–3 分鐘」）：
//   一般和台股收盤都改成 7–9 場、460–640 字（每秒約 3.9 字含場間停頓，約 2–2 分 45 秒）。最多 9 場：Gemini 免費語音一場念一次、每個模型一天 10 次，
//   早上那支和傍晚那支各用自己的模型，9 場留一次重試。上限 voice.py MAX_TOTAL 175 秒、short_video.py V6_MAX 178 秒（YouTube Shorts 180 秒內）
const LIMITS6M = { scenes: [7, 9], chars: [460, 640] }, MID_FROM = '2026-12-14', OPEN_FROM = '2026-12-15';
// 2026-12-15 起一支 60 秒以內（使用者 2026-12-14「好，照 7 點改」）：FB 推薦看「看完的比例、滑走的比例」，我們粉專 197 個追蹤、觀看幾乎都來自陌生人。
//   92 支 FB 影片裡超過 80 秒的沒有一支破 1,000；破 5,000 的 7 支有 5 支 10–14 秒、2 支 49 和 69 秒。12/14 那支 2 分 15 秒只有 9 次。
//   5–6 場、130–175 字；台股收盤也一樣。實測 12/14 傍晚那支 223 字念成 73.6 秒（小午現在的語速＋片頭＋場間停頓，每秒約 3 字），175 字約 58 秒。每場又會被剪成精華（clips.py），第一句要能單獨成立、每場要有 thumb
const LIMITS6S60 = { scenes: [5, 6], chars: [130, 175] }, S60_FROM = '2026-12-15';
// 12/14 傍晚那支提早改成 60 秒版（使用者 2026-12-14：「你現在先發個看看是否真的比較有效果」；還沒發出，18 點照常發）
// 2026-12-17 起回到 12/03 的設定（使用者 2026-12-16：「維持之前那個最好流量的 reels 設定，全部都維持一樣」；tool/short_video.py REVERT_FROM 同一天）：
// 長度回到 LIMITS6（5–8 場、220–260 字、60–85 秒），不要 thumb，不印 12/04 以後加的寫稿提醒，不撞題回到前兩天
const REVERT_FROM = '2026-12-17';
const reverted = j => String(j.date || '') >= REVERT_FROM;
const isS60 = j => !reverted(j) && (String(j.date || '') >= S60_FROM || (String(j.date || '') === '2026-12-14' && j.slot === 'b'));
// 第 1 場的 4 條（使用者 2026-12-18：「加進去」）：66 支 FB 精華裡最好的是 12/02 第 1 場「南韓昨天公布／11 月出口 1,216 億美元／比去年多一倍／台灣 10 月也創紀錄／967.6 億美元」
//   （13.7 秒、看完 92%、48,110 次；同一題材 73.5 秒的主影片只有 22 次）；最差的是開頭接著主影片上一句的（「跟台灣有什麼關係」8 次、「台灣也在這盤棋裡」3 次）。
//   第 1 場固定剪成精華 1，要能單獨被陌生人看懂。① 第一句不用前情提要 ② 有紀錄級的字 ③ 第 3–4 句帶出第二個主角 ④ 停在數字、不解釋原因
//   ①④ 一定做得到，不過就擋；②③ 看題材，只提醒，self_review.open1 照實寫 [①,②,③,④]（1 過、0 沒過），給 12/24 以後對照成績
const OPEN1_FROM = '2026-12-19';
// 傍晚改發 6 支獨立短片（使用者 2026-12-18：「為啥不要直接獨立做更短的影片」→「照這個方式做」。12/02–12/17 FB 精華占觀看 87%、追蹤 84%；破 1,000 的 7 支精華都是 10–13 秒、6 支是 4–5 句、4 個以上數字）：
//   b/short.json 寫 "solo": true，6 場 beat 各是一支獨立短片（可以是不同的事）＋最後一場 question（只是流程需要，不發）。主影片不發，6 場各剪成一支、全部發
// 2026-12-21 起每支要寫 field（領域），6 支各不相同，標籤也不能重疊（使用者 2026-12-21「照這個改」：12/20 六支有三支講央行利率，英國央行只有 1 次觀看；
//   FB 洞察看得到同主題的第二支幾乎不推，Meta Reels 系統卡把「與其他 Reels 的相似度」列為依據）
const SOLO_FIELD_FROM = '2026-12-21', SOLO_FIELDS = ['台股', '台灣經濟', '匯率', '央行利率', '美國經濟', '國際政經', '科技產業', '個別公司', '能源原物料', '房市', '消費生活', '其他'];
const SOLO_FROM = '2026-12-19', LIMITS6SOLO = { scenes: [7, 7], chars: [200, 360] }, SOLO_BEAT = { lines: [4, 5], chars: [28, 42], nums: 2 };
// 數字下限 2026-12-27 從 4 改成 2（使用者：「每一句其實沒有什麼關聯性，有點生硬」）：4 個數字擠在 42 字裡，只能一句塞一個；
//   66 支沒爆的短片，4 個以上的看完率中位數 50%、不到 4 個 54%（p 0.48），看不出數字多比較好
// 字數上限 42（2026-12-19 核對）：12/13–12/18 實際 30 段精華，Charon 每字 0.2–0.42 秒（中位數 0.32）＋片尾約 1 秒；範本 12/02 南韓那段約 42 字＝13.7 秒。
//   52 字在慢的那天會到 15–17 秒（14 秒以上的精華中位數只有 12 次觀看）
// 6 支至少 4 支「世界 × 台灣」（使用者 2026-12-27：「改成 4 支並上線」「前兩句就講到台灣」；依據和驗證方式見 docs/shorts-v6.md、README 待驗證 59，成績 tool/link_report.js）
//   場次寫 link: { tw, world }：tw 要出現在前兩句、world 要出現在旁白；股市漲跌不算。湊不到就在最外層寫 link_short（原因），只提醒，不讓整批停發
//   2026-12-30 起 6 支全部都要（使用者 2026-12-29：「現在可以 6 隻都用世界 X 台灣了」）
const LINK_FROM = '2026-12-27', LINK_ALL_FROM = '2026-12-30', LINK_MIN = 6;
const LINK_PRICE = /(台股|股價|股市|指數|收盤|盤中|大盤|一張).*(漲|跌|崩|飆|殺|挫)|(漲|跌|崩|飆|殺|挫).*(台股|股價|股市|指數|收盤|盤中|大盤|一張)/;
function linkCheck(j, beats, errors, warns) {
  if (String(j.date) < LINK_FROM) return;
  let n = 0;
  beats.forEach((s, i) => {
    if (s.link == null) return;
    const at = '第 ' + (i + 1) + ' 支短片', L = (s.lines || []).map(x => String(x).trim()).filter(Boolean), head = L.slice(0, 2).join('，');
    const tw = String(s.link.tw || '').trim(), w = String(s.link.world || '').trim();
    if (tw.length < 2 || w.length < 2) return errors.push(at + '：link 要寫 { "tw": 台灣這一邊, "world": 世界那一邊 }，各 2 個字以上');
    if (tw === w || /台灣|台股|新台幣/.test(w)) return errors.push(at + '：link.world 要是國際那一邊（國家、公司、人），現在「' + w + '」');
    if (!head.includes(tw)) return errors.push(at + '：前兩句就要講到台灣這一邊（link.tw「' + tw + '」），現在前兩句是：' + head);
    if (!L.join('，').includes(w)) return errors.push(at + '：旁白裡沒有 link.world「' + w + '」');
    if (LINK_PRICE.test(head)) return errors.push(at + '：股市、股價的漲跌不算「世界 × 台灣」，拿掉 link 或換一件事：' + head);
    n++;
  });
  const min = String(j.date) < LINK_ALL_FROM ? 4 : LINK_MIN;
  if (n >= min) return;
  const why = String(j.link_short || '').trim(), m = '「世界 × 台灣」要 ' + min + ' 支' + (min < 6 ? '以上' : '') + '（每支寫 link），現在 ' + n + ' 支';
  if (why.length >= 10) warns.push(m + '；這次的原因：' + why); else errors.push(m + '；真的湊不到，在最外層寫 link_short 說明查過哪些');
}
// 畫面一個大數字、最多再加一個對比，大數字第 0 句就在（使用者 2026-12-27：「畫面資訊不能太多 不然會很亂」「加進去」；寫法在 routine/prompt.txt 6.6b）。
//   只提醒不擋：畫面多一張卡不值得讓整批停發。最後一句的數字不在畫面上時，player.html lastOf 會自動多排一列，所以一起看
// 12/30 起大數字下面那一塊依題目變（使用者 2026-12-29：「希望依據現有的風格做得更好 但不是大改」）：對比（同一種東西加比例線 vs）、小地圖 map、時間線 timeline，只選一種
const SCREEN_FROM = '2026-12-28', SECOND_FROM = '2026-12-30';
function screenHints(j, beats, warns) {
  if (String(j.date) < SCREEN_FROM) return;
  // 日期和期間不算（「1 月 10 日」「12/21」「第 3 季」）
  const nums = x => (String(x || '').replace(/\d+\s*\/\s*\d+|第\s*\d+|\d+\s*(年|個月|月|日|號|週|天|小時|季)/g, ' ').match(/\d[\d,]*(?:\.\d+)?/g) || []).map(n => parseFloat(n.replace(/,/g, '')));
  beats.forEach((s, i) => {
    const els = Array.isArray(s.els) ? s.els : [], c = els.filter(e => e && e.type === 'counter'), m = '第 ' + (i + 1) + ' 支短片畫面太多：';
    const next = String(j.date) >= SECOND_FROM, extra = next && c.length === 1 ? els.filter(e => e && ['map', 'timeline'].includes(e.type)).slice(0, 1) : [];
    const other = els.filter(e => e && e.type !== 'counter' && !extra.includes(e)).map(e => e.type);
    if (next && c.length === 2) {
      const unit = e => String(e.suffix || '').trim(), same = unit(c[0]) === unit(c[1]) && c.every(e => Number(e.value) > 0);
      if (c[1].vs && !same) warns.push('第 ' + (i + 1) + ' 支短片：兩個 counter 的單位不同或有負數，畫不出比例線，拿掉 vs 或換成同一個單位');
      if (c[1].vs == null && same) warns.push('第 ' + (i + 1) + ' 支短片：兩個 counter 單位一樣，第 2 個要寫 "vs": true（同一種東西，加比例線）或 "vs": false（不能直接比）');
    }
    if (next && other.length) warns.push(m + '大數字下面只放一塊：第 2 個 counter、map、timeline 選一種，拿掉 ' + other.join('、'));
    else if (other.length || c.length > 2) warns.push(m + '只放 1–2 個 counter（一個大數字，最多再加一個對比）' + (other.length ? '，拿掉 ' + other.join('、') : '，現在 ' + c.length + ' 個'));
    if (!c.length || c[0].at !== 0) warns.push('第 ' + (i + 1) + ' 支短片：第 1 個 counter 是大數字，at 要寫 0（一開場就在）');
    const on = c.map(e => Math.abs(Number(e.value))), L = (s.lines || []).map(String), last = nums(L[L.length - 1]).pop();
    if (c.length > 1 && last != null && !on.includes(last)) warns.push(m + '最後一句的 ' + last + ' 不在兩個 counter 裡，程式會自動多排一列；把它當對比，或最後一句不講數字');
    const hd = nums(String(s.head || '') + ' ' + String(s.head_hl || '')).filter(n => !on.includes(n));
    if (c.length && hd.length) warns.push(m + 'head、head_hl 的數字 ' + hd.join('、') + ' 不是畫面上那兩個');
  });
}
// 每一句都要接上一句（使用者 2026-12-29 看台積電 3,650 億那支：「這稿子也太爛 每一句都沒什麼關係」）。12/27 就寫進規則，但檢查只看字數和數字，四個事實排在一起也會過。
//   story.ask＝觀眾聽完第一句最想問的；story.answer＝有來源的答案，要一字不差出現在第 2 句以後
//   flow＝第 2 句起，每句各回答了上一句引出的哪個問題（句數減 1 個）。寫不出來就是沒接上。程式看不懂意思，只擋沒寫、重複和敷衍的
const STORY_FROM = '2026-12-30', FLOW_LAZY = /^(還有|然後|接著|另外|補充|其他|再來|更多|背景|細節|數字|日期)/;
function storyCheck(j, beats, errors, warns) {
  if (String(j.date || '') < STORY_FROM) return;
  const bare = x => String(x || '').replace(/[\s，、。！？：；「」]/g, '');
  let asks = 0;
  beats.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 支短片', L = (s.lines || []).map(String), st = s.story || {}, ask = bare(st.ask), ans = bare(st.answer);
    if (ask.length < 4 || !ans) errors.push(at + '：要寫 story：{"ask": 觀眾聽完第一句最想問的, "answer": 旁白裡回答它的那一句}；找不到有來源的答案就換題目');
    else if (!L.slice(1).some(l => bare(l).includes(ans))) errors.push(at + '：story.answer「' + st.answer + '」要一字不差出現在第 2 句以後');
    const f = Array.isArray(s.flow) ? s.flow.map(bare) : [];
    if (f.length !== L.length - 1 || f.some(x => x.length < 2)) errors.push(at + '：flow 要 ' + (L.length - 1) + ' 個（第 2 句起，每句各回答了上一句引出的哪個問題），現在 ' + f.length + ' 個');
    else {
      const lazy = f.find(x => FLOW_LAZY.test(x));
      if (lazy) errors.push(at + '：flow「' + lazy + '」不是問題，代表那一句沒接上：改寫那一句，或拿掉');
      if (new Set(f).size < f.length) errors.push(at + '：flow 不能重複，每句要往前推一步');
    }
    if (L.some(l => /[？?]/.test(l))) asks++;
  });
  if (asks > 3) warns.push('6 支有 ' + asks + ' 支旁白用問句，最多 3 支，不然聽起來都一樣');
}
function soloCheck(j, errors, warns) {
  if (!j.solo) return;
  if (String(j.date || '') < SOLO_FROM) return errors.push('solo（獨立短片）' + SOLO_FROM + ' 起才有');
  if (j.slot !== 'b') return errors.push('solo（獨立短片）只用在傍晚那支（b/short.json，"slot": "b"）');
  const sc = Array.isArray(j.scenes) ? j.scenes : [];
  sc.slice(0, -1).forEach((s, i) => {
    const L = (s.lines || []).map(x => String(x).trim()).filter(Boolean), t = L.join(''), at = '第 ' + (i + 1) + ' 支短片';
    if (L.length < SOLO_BEAT.lines[0] || L.length > SOLO_BEAT.lines[1]) errors.push(at + '：要 4–5 句（約 10–13 秒），現在 ' + L.length + ' 句');
    const n = (t.match(/\d[\d,.]*/g) || []).length;
    if (n < SOLO_BEAT.nums) errors.push(at + '：要 ' + SOLO_BEAT.nums + ' 個以上數字，現在 ' + n + ' 個');
    const c = t.replace(/[\s，、。！？：；「」]/g, '').length;
    if (c < SOLO_BEAT.chars[0] || c > SOLO_BEAT.chars[1]) errors.push(at + '：旁白 ' + SOLO_BEAT.chars.join('–') + ' 字（約 10–13 秒；14 秒以上的精華中位數只有 12 次），現在 ' + c + ' 字');
    const bare = x => String(x).replace(/[\s，、。！？：；「」]/g, '');
    if (s.say != null && bare(s.say) !== bare(t)) errors.push(at + '：say 要和 lines 一字不差，只能換標點：' + s.say);
    if (L[0] && (OPEN1_LEAD.test(L[0]) || /^.{1,3}也/.test(L[0]) || /什麼關係/.test(L[0]))) errors.push(at + '：第一句要單獨看得懂（「誰＋做了什麼」），不要接前一支：' + L[0]);
    if (!OPEN1_RECORD.test(t)) warns.push(at + '：沒有紀錄級的字（第一次、翻倍、創紀錄、N 年來最高…）；破 1,000 的範本有，不擋');
    const hd = String(s.head || '').trim(), hh = String(s.head_hl || '').trim();
    if (!hd || hd.length > 12 || !hh || hh.length > 12) errors.push(at + '：要寫 head（這支的標題前半，12 字內）和 head_hl（亮綠色的後半，12 字內），畫面最上方兩行大字');
    if (!String(s.caption || '').trim() || String(s.caption).length > 160) errors.push(at + '：要寫 caption（這支的貼文說明，60–160 字，括號寫來源）');
  });
  if (String(j.date) < SOLO_FIELD_FROM) return;
  const beats = sc.slice(0, -1), seen = {};
  beats.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 支短片', f = String(s.field || '');
    if (!SOLO_FIELDS.includes(f)) return errors.push(at + '：要寫 field（領域），只能是 ' + SOLO_FIELDS.join('、') + '，現在「' + f + '」');
    if (seen[f] != null) errors.push(at + '：領域「' + f + '」和第 ' + (seen[f] + 1) + ' 支一樣，6 支要 6 個不同領域（同主題 FB 只推一支）');
    else seen[f] = i;
  });
  linkCheck(j, beats, errors, warns);
  storyCheck(j, beats, errors, warns);
  screenHints(j, beats, warns);
  const tg = beats.map(s => (Array.isArray(s.tags) ? s.tags : []).map(x => String(x).trim()).filter(x => x.length >= 2));
  for (let a = 0; a < tg.length; a++) for (let b = a + 1; b < tg.length; b++) {
    const hit = tg[a].find(x => tg[b].some(y => x.includes(y) || y.includes(x)));
    if (hit) errors.push('第 ' + (a + 1) + ' 支和第 ' + (b + 1) + ' 支的標籤重疊（' + hit + '）：同一個機構或同一件事只能出現在一支');
  }
}

// 選題的硬性檢查（tool/topic_gate.js，使用者 2026-12-30「照這樣做」）：回傳 [{ i: 第幾場, msg }]。傍晚一場就是一支，只拿掉那一支，其他照發
function badBeats(j, root) {
  const sc = Array.isArray(j.scenes) ? j.scenes : [], out = [];
  if (j.lang === 'en') return out;
  sc.forEach((s, i) => { const m = TG.wallet(s, j.date, j.solo); if (m) out.push({ i, msg: m }); });
  return out;
}

const OPEN1_LEAD = /^(跟|和|與|這|那|其中|另一邊|另外|也|而|但|可是|不過|所以|因為|還有|接著|然後|同時|至於)/;
const OPEN1_RECORD = /第一次|首次|翻倍|多一倍|兩倍|三倍|連續\s*\d|\d+\s*(年|個月|週|季)來|新高|新低|最高|最低|史上|紀錄/;
const OPEN1_WHY = /^(因為|所以|可能|如果|但|不過|代表|也就是|這表示|意思是)/;
function open1(j, errors, warns) {
  if (String(j.date || '') < OPEN1_FROM || j.series === LONG_SERIES || j.lang === 'en') return;
  const sc = (Array.isArray(j.scenes) ? j.scenes : [])[0] || {}, L = (sc.lines || []).map(x => String(x).trim()).filter(Boolean);
  if (!L.length) return;
  const first = L[0], last = L[L.length - 1], all = L.join('');
  if (OPEN1_LEAD.test(first) || /^.{1,3}也/.test(first) || /什麼關係/.test(first)) errors.push('第 1 場第一句要讓沒看過前面的人也懂（會被剪成精華 1 單獨推給陌生人）：用「誰＋做了什麼」開頭，例：「南韓昨天公布」；不要用「跟…」「這」「其中」「另一邊」「台灣也…」接前文：' + first);
  // ④ 只提醒（2026-12-18 用 65 支精華重驗：停在數字的中位數 181、沒停在數字的 283，不成立，不擋）
  if (!/\d/.test(last) || OPEN1_WHY.test(last)) warns.push('第 1 場最後一句要停在數字，不解釋原因（例：「967.6 億美元」）：' + last);
  if (!OPEN1_RECORD.test(all)) warns.push('第 1 場沒有紀錄級的字（第一次、翻倍、多一倍、連續 N 個月、N 年來最高或最低、史上、新高）：最好換一個有紀錄的事實當第 1 場，真的沒有就在 self_review.open1 第 2 項寫 0');
  if (L.length < 4 || L.length > 5) warns.push('第 1 場寫 4–5 句（約 10–14 秒，12/02 南韓那段 5 句 13.7 秒），現在 ' + L.length + ' 句');
  const o = (j.self_review || {}).open1;
  if (!Array.isArray(o) || o.length !== 4 || o.some(x => x !== 0 && x !== 1)) errors.push('self_review.open1 要寫 4 個 0 或 1：[第一句不用前情提要, 有紀錄級的字, 第 3–4 句有第二個主角, 停在數字]，照實寫，例 [1,1,1,1]');
}
const LONG_SERIES = '深度解說', LIMITS6L = { scenes: [9, 16], chars: [650, 1200] };
// 畫面寬度：中文一個字算 1，英數字算 0.55（「Megaspeed」約 5 個字寬）
const wid = s => [...String(s || '').replace(/[*\s]/g, '')].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.55 : 1), 0);
let COUNTRIES = null;
const countries = () => COUNTRIES || (COUNTRIES = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'explainer', 'countries.json'), 'utf8'))));
function fit6(e, nLines, solo) {
  const W = wid, out = [], bad = m => out.push(m);
  const atOk = a => a == null || (Number.isInteger(Number(a)) && Number(a) >= 0 && Number(a) < nLines);
  const ats = [e.at, e.count_at, e.stamp_at, ...(e.steps || []), ...(e.type === 'quote' && Array.isArray(e.hl) ? e.hl : []).map(x => x[1]), ...(e.type === 'bars' ? (e.items || []).map(x => x[3]) : []),
    ...(e.type === 'checks' ? (e.items || []).map(x => x[2]) : []), ...(e.cols || []).map(x => x[3]), ...(e.groups || []).map(x => x.at), ...(e.labels || []).map(x => x.at), e.arc && e.arc.at];
  if (!ats.every(atOk)) bad('at（第幾句出現）要是 0 到 ' + (nLines - 1));
  const T = e.type;
  if (T === 'quote') {
    if (!e.meta || !e.text) bad('quote 要有 meta（媒體｜日期）和 text（原文）');
    if (String(e.text || '').length > 160) bad('quote 的 text 160 字元內');
    if (W(e.zh) > 44) bad('quote 的 zh（翻譯）44 字內');
    (Array.isArray(e.hl) ? e.hl : []).forEach(([p]) => { if (!String(e.text || '').includes(p)) bad('quote 的 hl「' + p + '」要是 text 裡的原文'); });
  }
  if (T === 'chips') { if (!(e.items || []).length || e.items.length > 4) bad('chips 要 1–4 個'); if ((e.items || []).some(x => W(x) > 8)) bad('chips 每個 8 字內'); if (W(e.label) > 16) bad('chips 的 label 16 字內'); }
  if (T === 'timeline') { const n = (e.nodes || []).length; if (n < 2 || n > 4) bad('timeline 要 2–4 個節點'); if ((e.nodes || []).some(([d, t]) => W(d) > 7 || W(t) > 6)) bad('timeline 日期 7 字寬內、說明 6 字內'); }
  if (T === 'entity') { if (W(e.name) > 14) bad('entity 的 name 14 字寬內'); if (W(e.sub) > 26) bad('entity 的 sub 26 字寬內'); }
  // 漲紅跌綠（2026-12-05）：dir／tone／欄位只能寫 up（漲，紅）或 down（跌，綠）
  if (e.dir != null && !['up', 'down'].includes(e.dir)) bad('dir 只能是 up（漲，紅）或 down（跌，綠）');
  if (T === 'bars') {
    const n = (e.items || []).length;
    if ((e.items || []).some(x => x[4] != null && !['hl', 'dim', 'up', 'down'].includes(x[4]))) bad('bars 每列第 5 欄只能是 hl、dim、up（漲，紅）、down（跌，綠）');
    if (n < 2 || n > 6) bad('bars 要 2–6 列');
    if ((e.items || []).some(x => !(Number(x[1]) >= 0))) bad('bars 每列第 2 個值要是 0 以上的數字');
    if ((e.items || []).some(x => W(x[0]) > (n > 3 ? 9 : 5))) bad('bars 的名稱 ' + (n > 3 ? 9 : 5) + ' 字內');
    if ((e.items || []).some(x => W(x[2]) > 7)) bad('bars 的數字文字 7 字寬內');
  }
  if (T === 'counter') {
    if (!Number.isFinite(Number(e.value))) bad('counter 的 value 要是數字');
    if (W(e.suffix) > 6) bad('counter 的 suffix 6 字內');
    if (W(Number(e.value || 0).toLocaleString('en-US', { maximumFractionDigits: e.decimals || 0 })) + W(e.suffix) > 13) bad('counter 的數字加單位太寬');
  }
  if (T === 'formula') { if (!e.expr || !e.result) bad('formula 要有 expr（算式）和 result'); if (W(e.expr) > 20) bad('formula 的 expr 20 字寬內'); if (W(e.result) > 9) bad('formula 的 result 9 字寬內'); }
  if (T === 'block') { if (W(e.from) > 9 || W(e.to) > 9) bad('block 的 from、to 9 字寬內'); if (W(e.stamp) > 12) bad('block 的 stamp 12 字寬內'); }
  if (T === 'route') { const n = (e.nodes || []).length; if (n < 2 || n > 3) bad('route 要 2–3 站'); if ((e.nodes || []).some(x => W(x) > 6)) bad('route 每站 6 字內'); }
  if (T === 'checks') { const n = (e.items || []).length; if (n < 1 || n > 3) bad('checks 要 1–3 項'); if ((e.items || []).some(x => W(x[0]) > 12 || W(x[1]) > 18)) bad('checks 標題 12 字、說明 18 字內'); }
  if (T === 'note') { if (!e.text || W(e.text) > 24) bad('note 要有 text，24 字內'); }
  if (T === 'split') { if ((e.cols || []).length !== 2) bad('split 要 2 欄'); if ((e.cols || []).some(x => W(x[1]) > 5)) bad('split 的數字 5 字寬內'); }
  if (T === 'datecard') { if (W(e.date) > 16) bad('datecard 的 date 16 字寬內'); if (W(e.text) > 20) bad('datecard 的 text 20 字內'); }
  if (T === 'question') { if (!e.big || !e.hl) bad('question 要有 big 和 hl'); if (W(e.big) > 10 || W(e.hl) > 10) bad('question 的 big、hl 各 10 字內'); }
  if (T === 'map') {
    if (solo && !e.view) {  // 獨立短片的小地圖：範圍自動算（tool/explainer/maps.js buildMini）
      if (!(e.labels || []).length || e.labels.length > 3) bad('小地圖要有 1–3 個 labels（中文名）');
      if ((e.labels || []).some(l => !String(l.text || '').trim())) bad('小地圖每個 label 都要有 text');
      if ((e.labels || []).some(l => l.lonlat && !(Array.isArray(l.lonlat) && l.lonlat.length === 2 && Math.abs(l.lonlat[0]) <= 180 && Math.abs(l.lonlat[1]) <= 72))) bad('小地圖的 lonlat 要是 [經度, 緯度]');
    } else if (!Array.isArray(e.view) || e.view.length !== 4 || e.view.some(v => !Number.isFinite(Number(v)))) bad('map 的 view 要是 [西經, 南緯, 東經, 北緯]');
    const C = countries(), names = [...(e.groups || []).flatMap(g => g.names || []), ...(e.labels || []).filter(l => !l.lonlat).map(l => l.name), ...(e.arc ? [e.arc.from] : [])];
    names.filter(n => !C.has(n)).forEach(n => bad('map 找不到國名「' + n + '」（用 tool/explainer/countries.json 裡的英文名）'));
    if ((e.labels || []).some(l => W(l.text) > 6 || W(l.sub) > 8)) bad('map 標籤 text 6 字、sub 8 字寬內');
  }
  return out;
}
// 吸引力提醒（2026-12-04 使用者：每天兩支寫到最好、最有吸引力、最能讓 FB 追蹤超過 5000）：不擋發文，只印「注意」讓寫稿的人改。
// 依據：12/2–12/3 開頭就是金額的精華 FB 1.1–3.6 萬次（南韓出口那支帶來 59 位追蹤），從日期、人名講起的 368–815 次；
// 精華是從每一場單獨剪出來的（tool/explainer/clips.py），用「不過、所以…」開頭的那場剪出來沒頭沒尾。規則和 clips.py 的 CONNECTIVE、BIG 一樣
const CONNECTIVE6 = /^(其中|而且|而|但是|但|可是|所以|另外|還有|那|這|也|兩邊|因為|不過|接著|然後)/;
const BIG6 = /\d[\d,.]*\s*(%|％|萬|億|兆|元|美元|日圓|倍|成|公升)|\d{1,3}(,\d{3})+/;
// 自動實驗（2026-12-05，tool/experiments.js）：今天這一支排到寫稿實驗的哪一組，short.json 要照寫、加 exp，沒照做的不算進實驗
function hintsExp(j) {
  const out = [], rd = f => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')); } catch (e) { return null; } };
  const live = rd('data/research/experiments-live.json'), db = rd('research/experiments.json');
  const mine = ((((live && live.assign) || {})[j.date] || {})[j.slot === 'b' ? 'b' : 'a'] || []).filter(x => x.kind === 'writing');
  for (const x of mine) {
    const ex = j.exp && j.exp.id === x.id ? j.exp : null, def = ((db && db.items) || []).find(e => e.id === x.id) || {};
    if (!ex) { out.push('今天這支排到自動實驗 ' + x.id + ' 的 ' + x.arm + ' 組（' + x.does + '）：照 data/research/experiments-live.json 的 instruction 寫，short.json 加 "exp": {"id":"' + x.id + '","arm":"' + x.arm + '"}'); continue; }
    if (ex.arm !== x.arm && !(ex.arm === 'A' && ex.skip)) out.push('自動實驗 ' + x.id + '：今天這支排的是 ' + x.arm + ' 組，exp 寫成 ' + ex.arm + '（做不到 B 要寫 skip 原因）');
    if (def.verify && ex.arm === 'B') {
      const sc = (j.scenes || [])[0] || {}, v = def.verify.field === 'first_line' ? String((sc.lines || [])[0] || '') : String(j[def.verify.field] || '');
      if (new RegExp(def.verify.re, def.verify.flags || '').test(v) === !!def.verify.not) out.push('自動實驗 ' + x.id + ' B 組：' + def.verify.field + '「' + v + '」不符合（' + x.does + '），這支不會算進實驗');
    }
  }
  return out;
}
function hintsV6(j) {
  const sc = Array.isArray(j.scenes) ? j.scenes : [], out = hintsExp(j);
  // 後台〈選題〉（2026-12-06）：題目類型和寫之前想過的候選題
  if (!j.kind) out.push('short.json 要寫 "kind"（題目類型：' + TOPIC_KINDS.filter(k => k !== '錢包換算').join('、') + ' 擇一），後台〈選題〉照它算每一類的流量');
  const tp = j.self_review && Array.isArray(j.self_review.topics) ? j.self_review.topics : [];
  // 共鳴與新知（使用者 2026-12-06：「重點是 1 大家要有共鳴 2 影片真的有內容是大家不知道但需要知道或是好奇的」）
  const sr0 = j.self_review || {};
  if (!String(sr0.resonance || '').trim()) out.push('self_review.resonance 要寫一句話：共鳴在哪（他為什麼會覺得跟自己有關）');
  if (!String(sr0.learn || '').trim()) out.push('self_review.learn 要寫一句話：看完他會多知道什麼（原本不知道、需要知道或好奇的事）；寫不出來就換一件');
  // 題目來源（使用者 2026-12-06 同意放寬）：今日重點三件事為主，日報內文、英文亞洲版明顯更強也可以，要寫為什麼
  const FROM = ['今日重點', '日報內文', '英文亞洲版'];
  if (sr0.sequel) { /* 續集不用從三件事挑 */ } else if (!FROM.includes(sr0.from)) out.push('self_review.from 要寫題目從哪裡來：' + FROM.join('、') + ' 擇一');
  else if (sr0.from !== '今日重點' && !String(sr0.why_over_three || '').trim()) out.push('題目不是今日重點三件事：self_review.why_over_three 要寫一句話，為什麼它的共鳴和新知比三件事都強');
  // 開頭先點出情緒（使用者 2026-12-07 同意）：三支爆款背後都有很強的情緒（台股暴跌＝怕、南韓出口翻倍＝比、中油凍漲＝錢包），沒有的題材觸及只有個位數到幾百
  if (!EMOTIONS.includes(sr0.emotion)) out.push('self_review.emotion 要寫這件事讓他有感的是哪一種：' + EMOTIONS.join('、') + ' 擇一（怕＝損失或風險就在身邊、比＝台灣和別人比或今年和以前比、錢包＝他自己口袋多或少）；三種都沒有就換一件，第一句用事實把這個感覺和大數字一起講出來');
  if (!SCOPES.includes(sr0.scope)) out.push('self_review.scope 要寫題目範圍：' + SCOPES.join('、') + ' 擇一（台灣＝台股、台積電、新台幣、台灣出口；全球＝Fed、美股、AI、油價這類全世界都受影響的事；外國本地＝主要是那個國家自己的事，例：澳洲利率、特斯拉併購、日本央行）');
  else if (sr0.scope === '外國本地') out.push('題目是外國本地的事（使用者 2026-12-14：不選）：換今天日報裡台灣或全球的一件');
  else if (FOREIGN_LOCAL.test(String(j.title || '')) && !String(sr0.scope_why || '').trim()) out.push('標題提到外國本地的事（' + String(j.title).match(FOREIGN_LOCAL)[0] + '）：真的是全球或台灣的事，就在 self_review.scope_why 寫一句為什麼；不是就換題（使用者 2026-12-14：外國本地的題目不選）');
  // 別人沒有的角度（使用者 2026-12-14 同意；同類帳號的爆款共同點是別人沒有的角度，不是第一個發）
  const ag = sr0.angle && typeof sr0.angle === 'object' ? sr0.angle : null;
  if (!ag || !String(ag.text || '').trim() || !String(ag.why_unique || '').trim()) out.push('self_review.angle 要寫 {"text":這支的角度,"why_unique":為什麼別人沒有,"searched":[搜過的字],"found":最接近的一則或「沒有」}：把選中的事和另一個事實接起來，變成別人沒講過的說法；只是把新聞換句話再講一遍就換角度');
  else if (!Array.isArray(ag.searched) || ag.searched.filter(s => String(s).trim()).length < 2) out.push('self_review.angle.searched 要列至少 2 次實際搜過的字（先查這個角度過去 7 天有沒有人講過，有就換角度）');
  else if (!String(ag.found || '').trim()) out.push('self_review.angle.found 要寫搜到最接近的一則（標題＋日期），沒有就寫「沒有」');
  if (tp.length < 3) out.push('self_review.topics 要寫 3–5 個寫之前想過的候選題（選中的放第一個）：{"t":"題目","kind":"新聞事件","why":"選它或沒選的原因"}');
  const open = s => { const l = (s && s.lines) || ['']; return String(l[0] || '') + (l.length > 1 && String(l[0] || '').length <= 10 ? String(l[1]) : ''); };
  // 今天這支排到「第一句」實驗的 B 組（例如第一句先講事情、數字放後面）：照實驗寫，不提醒第一句要有大數字
  const expFirst = (() => { try { const db = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'research', 'experiments.json'), 'utf8')); const d = j.exp && j.exp.arm === 'B' && (db.items || []).find(e => e.id === j.exp.id); return !!(d && d.verify && d.verify.field === 'first_line'); } catch (e) { return false; } })();
  if (sc.length && !expFirst && !BIG6.test(open(sc[0]))) out.push('第 1 場的第一句沒有大數字（金額、%、萬／億、倍）：「' + open(sc[0]) + '」。滑到的人前 3 秒沒看到跟錢有關的大數字就滑走（12/2–12/3 開頭就是金額的精華 1.1–3.6 萬次，從日期、人名講起的 368–815 次），把最大的台灣數字移到第一句');
  // 開頭先丟問題、少數字（2026-12-15 起；使用者 2026-12-14「瀏覽數低的可憐」）：12/14 油價那支第 1 場念了 6 句、5 個數字，問題放在第 6 句，
  // FB 觀看退出最多在 0:10，只拿到 9 次。價值股雷達每支第一句就是問題。第 1 場：最多 4 句、前兩句內要有問句、數字最多 3 個（日期不算）
  if (sc.length && String(j.date || '') >= OPEN_FROM) {
    const L = ((sc[0] && sc[0].lines) || []).map(String);
    const nums = new Set(L.join('　').replace(/\d+\s*月\s*\d+\s*日/g, '').match(/\d[\d,.]*/g) || []);
    if (L.length > 4) out.push('第 1 場有 ' + L.length + ' 句：最多 4 句。前 10 秒只講「最意外的數字＋要回答的問題＋答案的線索」，其他數字移到第 2 場以後（12/14 油價那支第 1 場 6 句，0:10 大量滑走，FB 只有 9 次）');
    if (!expFirst && !L.slice(0, 2).some(l => /？|\?/.test(l))) out.push('第 1 場前兩句沒有問句：把這支要回答的問題放進第一或第二句（例：「國際油價一週跌 7.5%，加油怎麼沒便宜？」），不要留到最後一句');
    if (nums.size > 3) out.push('第 1 場有 ' + nums.size + ' 個數字（' + [...nums].join('、') + '）：最多 3 個，一次塞太多數字記不住就滑走，留最意外的那個，其他放後面');
  }
  // 轉傳句（2026-12-15 起，使用者 2026-12-14「好，照 7 點改」；台灣錢包門檻 2026-12-19 使用者刪掉）
  if (isS60(j)) {
    const sr = j.self_review || {};
    const fw = String(sr.forward || '').trim(), body = sc.slice(0, -1).map(x => ((x && x.lines) || []).join('')).join('');
    if (!fw) out.push('self_review.forward 要寫旁白裡那句「值得轉給家人」的實用結論（照抄原句，例：「有美元保單的，換匯前先看這個數字」）；FB 會預測看的人會不會分享給別人。不給買賣建議');
    else if (!body.includes(fw)) out.push('self_review.forward 要是旁白裡的原句（最後一場之前），現在找不到：「' + fw + '」');
  }
  // 台股收盤一定有漲跌數字：沒標 up／down 就是全片萊姆綠，漲的那天台灣人會看成跌
  if (j.series === '台股收盤' && !j.head_dir && !JSON.stringify(sc).match(/"(up|down)"/)) out.push('台股收盤：漲跌數字要標顏色（漲紅跌綠）：head_dir、counter／formula 的 dir、bars 列第 5 欄、split 欄第 3 欄、chips 的 tone 寫 up 或 down');
  // 台股收盤的段落順序（使用者 2026-12-07 照抄豪享生活的結構）：漲跌家數、中段猜一題＋下一場揭曉、接下來看三件事
  if (j.series === CLOSE_SERIES && j.length !== '15s' && String(j.date || '') < MID_FROM) {  // 2026-12-14 起改照價值股雷達的做法，不再要求豪享生活的段落
    const els = s => (s && s.els) || [], txt = s => ((s && s.lines) || []).join('');
    if (!sc.some(s => els(s).some(e => e.type === 'bars'))) out.push('台股收盤：要有一場漲跌家數（bars：上漲、下跌、漲停或跌停），同一場點名兩檔個股');
    const qi = sc.findIndex((s, i) => i > 0 && i < sc.length - 1 && /猜/.test(txt(s)));
    if (qi < 0) out.push('台股收盤：中段要有一場猜一題（旁白有「猜」，例：哪個族群逆勢漲最多？），下一場揭曉答案');
    else if (qi < Math.floor(sc.length / 2) - 1) out.push('台股收盤：猜一題放在中段偏後（約 6 成的位置，8 場的話第 5 場），讓人看到後段');
    const nx = sc.slice(-3, -1).find(s => els(s).some(e => e.type === 'timeline' || e.type === 'datecard'));
    const n = nx ? els(nx).filter(e => e.type === 'timeline').reduce((a, e) => a + (e.nodes || []).length, 0) : 0;
    if (!nx) out.push('台股收盤：倒數第二場要是「接下來看三件事」（timeline 三個節點，或 datecard），不是只有一個日期');
    else if (n && n !== 3) out.push('台股收盤：接下來看的事要剛好三件（現在 ' + n + ' 件）');
  }
  sc.slice(1, -1).forEach((s, i) => { const f = String(((s && s.lines) || [''])[0] || ''); if (CONNECTIVE6.test(f)) out.push('第 ' + (i + 2) + ' 場用「' + f.match(CONNECTIVE6)[1] + '」開頭：這場剪成精華單獨看會沒頭沒尾，第一句改成能自己成立的事實（最好帶數字）'); });
  return out;
}
const THUMB_FROM = '2026-12-13', THUMB_W = 8.5;  // FB 縮圖字 150px、最小縮到 110px，一行約 8.5 個中文字寬
const TOPIC_KINDS = ['新聞事件', '錢包換算', '台股行情', '其他'];
// 題目範圍（使用者 2026-12-14 同意）：只跟外國本地有關的題目不選。12/2–12/13 FB 中文影片裡，澳洲利率與就業、特斯拉和 SpaceX、日本、美國買菜這類 14 支觀看中位數 13 次、8 支不到 50 次、共 4 位追蹤；Fed、美股、油價這類全球大事照常
const SCOPES = ['台灣', '全球', '外國本地'];
const FOREIGN_LOCAL = /澳洲|澳幣|澳央|RBA|特斯拉|SpaceX|馬斯克|日本央行|植田|英國|英格蘭銀行|歐洲央行|加拿大|紐西蘭|美國人買/;
const EMOTIONS = ['怕', '比', '錢包'];  // 和 tool/admin_bundle.js〈選題〉一樣  // 和 tool/admin_bundle.js KINDS 一樣
// 除出來剛好是 2–10 倍的整數，觀眾自己看得出來（使用者 2026-12-29：「這不用換算吧」，那張卡是 200 萬 ÷ 100 萬＝2 倍）
function easyMath(expr) {
  const m = String(expr || '').replace(/,/g, '').match(/^\s*([\d.]+)\s*(\D*?)\s*[÷/]\s*([\d.]+)\s*(\D*?)\s*$/);
  if (!m || (m[2] && m[4] && m[2].trim() !== m[4].trim())) return false;
  const q = Number(m[1]) / Number(m[3]);
  return Number.isInteger(q) && q >= 1 && q <= 10;
}
function checkV6(j, errors) {
  if (j.kind != null && !TOPIC_KINDS.includes(j.kind)) errors.push('kind 只能是 ' + TOPIC_KINDS.join('、'));
  // 使用者 2026-12-30：「不要再出現什麼錢包換算 是一定要的標準」；類型留在清單裡是給舊影片看的
  if (j.kind === '錢包換算' && String(j.date) >= '2026-12-31') errors.push('不做錢包換算的題目（保單、房貸、換匯、配息換成個人的錢），換一件新聞事件');
  const sc = Array.isArray(j.scenes) ? j.scenes : [];
  if (j.lang === 'en') errors.push('v6 is Chinese only for now');
  // 自動實驗 E4（共鳴句）：resonance 要是旁白裡的原句，實驗才算得準
  if (j.resonance != null && !sc.some(s => (s.lines || []).some(l => String(l).includes(String(j.resonance).trim())))) errors.push('resonance 要是旁白裡的原句（照抄那一句）');
  if (j.length != null && j.length !== '15s') errors.push('length 只能是 "15s"（15 秒版）或不寫（原本的長度）');
  const short = j.length === '15s', close = !short && j.series === CLOSE_SERIES, long = !short && j.series === LONG_SERIES;
  const s60 = !short && !long && isS60(j);
  const mid = !short && !long && !s60 && !reverted(j) && String(j.date || '') >= MID_FROM;
  const LIM = j.solo ? Object.assign({}, LIMITS6, LIMITS6SOLO) : short ? Object.assign({}, LIMITS6, LIMITS6S) : long ? Object.assign({}, LIMITS6, LIMITS6L) : s60 ? Object.assign({}, LIMITS6, LIMITS6S60) : mid ? Object.assign({}, LIMITS6, LIMITS6M) : close ? Object.assign({}, LIMITS6, LIMITS6C) : LIMITS6;
  if (j.head_dir != null && !['up', 'down'].includes(j.head_dir)) errors.push('head_dir 只能是 up（漲，紅）或 down（跌，綠）');
  if (!j.head || wid(j.head) + wid(j.head_hl) > 22) errors.push('v6 要寫 head（刊頭：事件）和 head_hl（第二行：可能影響什麼），合計 22 字寬內');
  if (!Array.isArray(j.cover) || j.cover.length !== 2 || j.cover.some(x => !x || wid(x) > 7)) errors.push('cover 要 2 行（片頭大字），每行 7 字內');
  if (j.cover_num != null && (!String(j.cover_num).trim() || wid(j.cover_num) > 5.5)) errors.push('cover_num（封面的大數字，例：「2,404 億」）太寬：數字加單位大約 6 個數字＋1 個中文字以內');  // 封面字 168px，一行約 5.5 個中文字寬
  // FB 縮圖（使用者 2026-12-12 核可，學價值股雷達；tool/explainer/cover.js）：thumb＝[第一行事實, 第二行問句, 數字那行]；
  // 每場 beat 的 thumb＝[兩行短標題]（那一場剪成精華時的縮圖）。2026-12-13 起的稿子一定要寫
  const needThumb = String(j.date || '') >= THUMB_FROM && !reverted(j);
  if (j.thumb != null || needThumb) {
    const t = j.thumb;
    if (!Array.isArray(t) || t.length !== 3 || t.some(x => !String(x || '').trim())) errors.push('thumb 要 3 項：[第一行事實, 第二行問句, 數字那行]（FB 縮圖，例：["營收多 63.5%","股價為什麼跌？","一張一天少 10 萬元"]）');
    else {
      if (wid(t[0]) > THUMB_W || wid(t[1]) > THUMB_W) errors.push('thumb 前兩行每行 ' + THUMB_W + ' 字寬內（數字、英文算半個字）：' + t[0] + '／' + t[1]);
      if (!/？$/.test(String(t[1]).trim())) errors.push('thumb 第二行要是問句，用全形「？」結尾：' + t[1]);
      if (wid(t[2]) > 13) errors.push('thumb 數字那行 13 字寬內：' + t[2]);
    }
  }
  if (j.thumb_dir != null && !['up', 'down'].includes(j.thumb_dir)) errors.push('thumb_dir 只能是 up（漲，紅）或 down（跌，綠）');
  sc.forEach((s, i) => {
    if (s.type === 'question') return;
    if (s.thumb == null && (!needThumb || j.series === LONG_SERIES || (String(j.date || '') >= MID_FROM && !isS60(j)))) return;  // 12/15 起又剪精華，每場要縮圖  // 12/14 起不剪精華，每場不用縮圖  // 深度解說不剪精華，不用每場縮圖
    if (!Array.isArray(s.thumb) || s.thumb.length !== 2 || s.thumb.some(x => !String(x || '').trim() || wid(x) > THUMB_W)) errors.push('第 ' + (i + 1) + ' 場：thumb 要 2 行（這場剪成精華時的 FB 縮圖），每行 ' + THUMB_W + ' 字寬內');
    if (s.thumb_dir != null && !['up', 'down'].includes(s.thumb_dir)) errors.push('第 ' + (i + 1) + ' 場：thumb_dir 只能是 up 或 down');
  });
  if (sc.length < LIM.scenes[0] || sc.length > LIM.scenes[1]) errors.push('scenes 要 ' + LIM.scenes.join('–') + ' 場' + (short ? '（15 秒版）' : '') + '，現在 ' + sc.length);
  let chars = 0;
  sc.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 場', last = i === sc.length - 1;
    if (s.type !== (last ? 'question' : 'beat')) errors.push(at + '：type 要是 ' + (last ? '"question"（最後一場）' : '"beat"'));
    const lines = Array.isArray(s.lines) ? s.lines : [];
    if (lines.length < 1 || lines.length > 6) errors.push(at + '：lines 要 1–6 句');
    lines.forEach(l => {
      chars += String(l).replace(STRIP, '').length;
      if (wid(String(l).replace(STRIP, '')) > LIMITS6.line) errors.push(at + '：這句太長（字幕一行放不下，' + LIMITS6.line + ' 字內）：' + l);
      for (const [re, why] of BANNED) if (re.test(l)) errors.push(at + '：' + why + '：' + l);
      for (const [re, why] of SPEAK) if (re.test(l)) errors.push(at + '：旁白' + why + '：' + l);
    });
    if (!String(s.source || '').trim()) errors.push(at + '：要寫 source（畫面下方的出處：媒體或機構＋日期）');
    const els = Array.isArray(s.els) ? s.els : [];
    if (els.length < LIMITS6.els[0] || els.length > LIMITS6.els[1]) errors.push(at + '：els（畫面元素）要 1–3 個');
    els.forEach(e => {
      if (!TYPES6.includes(e.type)) return errors.push(at + '：元素 type 只能是 ' + TYPES6.join('、'));
      if (e.type === 'formula') {
        if (String(j.date) >= '2026-12-30' && easyMath(e.expr)) errors.push(at + '：「' + e.expr + '」一眼就看得出來，不用「本節目換算」，拿掉這張算式卡（前後對照用 split）');
      }
      fit6(e, lines.length, j.solo).forEach(m => errors.push(at + '（' + e.type + '）：' + m));
    });
    if (last && !els.some(e => e.type === 'question')) errors.push('最後一場要有 question 元素（結尾的問題）');
    if (last && ![BYE9, BYE8, BYE7, BYE6, BYE5].includes(lines.slice(-1)[0])) errors.push('最後一句固定是：' + BYE9);
    // 使用者 2026-12-02（學 Jay超人：結尾請留言、請收藏明天對照）：Facebook 推薦看留言、收藏、分享
    if (last && !short && !lines.slice(0, -1).some(l => /留言/.test(l))) errors.push('最後一場要有一句請留言：問一個好回答的二選一，例：「你猜電子業還是傳產？留言告訴我」');
    if (last && !short && !lines.slice(0, -1).some(l => /收藏/.test(l))) errors.push('最後一場要有一句請收藏，給一個回來對照的日期，例：「先收藏，1 月 25 日拿出來對照」');
  });
  // 2026-12-06 起換算不再每支都要（使用者：「不要著重在台灣」；硬換算成台幣的精華 FB 只有 8 次）
  if (chars < LIM.chars[0] || chars > LIM.chars[1]) errors.push('旁白總共 ' + chars + ' 字，' + (short ? '15 秒版要 ' + LIM.chars.join('–') + ' 字（約 12–15 秒）' : s60 ? '2026-12-15 起要 ' + LIM.chars.join('–') + ' 字（60 秒以內：FB 觀看幾乎都來自陌生人，看不完就不推）' : mid ? '2026-12-14 起要 ' + LIM.chars.join('–') + ' 字（約 2 分到 2 分 45 秒）' : close ? '台股收盤要 ' + LIM.chars.join('–') + ' 字（約 102–121 秒，照豪享生活的 2 分鐘）' : 'v6 要 ' + LIM.chars.join('–') + ' 字（約 60–85 秒）'));
  (j.evidence || []).forEach((x, i) => { if (!x || !/^https?:\/\//.test(x.url || '') || !x.source || !x.fact) errors.push('evidence 第 ' + (i + 1) + ' 項要有 source、url（你打開過的網址）、fact（那一頁寫的事實與數字）'); });
  return chars;
}
const words = s => (String(s).match(/[A-Za-z0-9$%][A-Za-z0-9$%'’.,:–-]*/g) || []).length;
// 畫面放得下的上限（2026-11-21 壓力測試：超過會壓到字幕或擠成一團）。範例 routine/short-example.json 都在範圍內
const len = s => String(s || '').replace(/[*\s]/g, '').length;
const FIT = {
  hook: s => [(String(s.title || '').split('\n').length > 3) && 'title 最多 3 行（用 \\n 換行）', String(s.title || '').split('\n').some(l => len(l) > 9) && 'title 每行 9 字內', (s.chips || []).length > 2 && 'chips 最多 2 個'],
  chart: s => [(s.points || []).length > 4 && 'points 最多 4 個', (s.points || []).some(p => len(p.label) > 8) && 'points 的 label 8 字內', s.total && len(s.kicker) + len(s.total.label) + len(s.total.value) > 20 && 'kicker 加 total 太長（合計 20 字內），會疊在一起', s.badge && len(s.badge.text) > 10 && 'badge 的 text 10 字內'],
  bignumber: s => [len(s.value) + len(s.unit) > 11 && 'value 加 unit 11 字內', (s.bars || []).length > 3 && 'bars 最多 3 條', (s.bars || []).some(b => !(Number(b.value) >= 0)) && 'bars 的 value 要是 0 以上的數字'],
  cards: s => [(s.cards || []).length > 2 && 'cards 最多 2 張', (s.cards || []).some(c => len(c.title) > 13) && '卡片 title 13 字內', (s.cards || []).some(c => len(c.sub) > 26) && '卡片 sub 26 字內'],
  chain: s => [(s.nodes || []).length > 3 && 'nodes 最多 3 個', (s.nodes || []).some(n => len(n.title) > 8) && 'node 的 title 8 字內', (s.nodes || []).some(n => len(n.link) > 14 || len(n.sub) > 14) && 'node 的 link、sub 14 字內'],
  takeaway: s => [(s.points || []).length > 2 && 'points 最多 2 個', (s.points || []).some(p => len(p.title) > 10 || len(p.sub) > 18) && 'point 的 title 10 字內、sub 18 字內', ((s.card || {}).bullets || []).length > 2 && 'card 的 bullets 最多 2 條', ((s.card || {}).bullets || []).some(b => len(b) > 18) && 'bullet 18 字內'],
};

function numbersIn(s) {
  // 數字（含千分位、小數、%）；不算日期（11/16、2026-11-18）、年份、12 以下的整數（「第 2 季」「3 件事」這類）
  // 英文日期（Nov 25、Dec 8–9）也不算
  s = String(s).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? \d{1,2}(\s*[–-]\s*\d{1,2})?\b/g, ' ')
    .replace(/\d{4}-\d{2}(-\d{2})?/g, ' ').replace(/\d{1,2}\/\d{1,2}/g, ' ').replace(/\d{1,2}\s*月\s*\d{1,2}\s*[日號]?/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ');
  const out = [];
  for (const m of s.matchAll(/\d[\d,]*(\.\d+)?\s*%?/g)) {
    const raw = m[0].replace(/\s/g, '');
    const pct = raw.endsWith('%');
    const v = raw.replace(/[,%]/g, '');
    if (!pct && /^\d+$/.test(v) && (Number(v) <= 12 || (/^(19|20)\d\d$/.test(v) && !raw.includes(',')))) continue;
    out.push(v + (pct ? '%' : ''));
  }
  return out;
}

function check(dir, opts) {
  opts = opts || {};
  const errors = [], warns = [];
  const file = path.join(dir, 'short.json');
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return { errors: ['讀不到或不是合法 JSON：' + file + '（' + e.message + '）'], warns }; }
  const en = j.lang === 'en';
  const inEn = path.basename(path.resolve(dir)) === 'en';
  if (en !== inEn) errors.push(en ? '"lang": "en" 的稿子要放在 issues/日期/en/short.json' : 'issues/日期/en/short.json 要寫 "lang": "en"');
  // 傍晚那支中文（2026-12-03）：放 issues/日期/b/short.json、寫 "slot": "b"，兩邊要對得上；只做 v6 中文
  const inB = path.basename(path.resolve(dir)) === 'b', isB = j.slot === 'b';
  if (inB !== isB) errors.push(isB ? '"slot": "b" 的稿子要放在 issues/日期/b/short.json' : 'issues/日期/b/short.json 要寫 "slot": "b"');
  if (j.slot != null && j.slot !== 'b') errors.push('slot 只能是 "b"（傍晚那支）或不寫');
  if (isB && (en || j.style !== 'v6')) errors.push('傍晚那支（slot b）只做中文 v6');
  // 深度解說（2026-12-12）放 issues/日期/long/short.json，寫 "series": "深度解說"
  const inLong = path.basename(path.resolve(dir)) === 'long';
  if (inLong && j.series !== '深度解說') errors.push('issues/日期/long/short.json 要寫 "series": "深度解說"');
  const sub = inEn || inB || inLong;
  const folder = path.basename(sub ? path.dirname(path.resolve(dir)) : path.resolve(dir));
  if (j.date !== folder) errors.push('date 是 ' + j.date + '，但資料夾是 ' + folder);
  if (en ? (!j.title || String(j.title).length > 90) : (!j.title || String(j.title).length > 40)) errors.push(en ? 'title is required, max 90 characters (post title)' : 'title 要有，40 字以內（貼文標題用）');
  if (en) (function cjk(x, key) {
    if (x == null) return;
    if (typeof x === 'object') return Object.keys(x).forEach(k => cjk(x[k], k));
    if (/[　-〿㐀-鿿＀-￯]/.test(String(x))) errors.push('英文版不能有中文字或全形標點（' + key + '）：' + String(x).slice(0, 40));
  })(j, 'short.json');
  const sc = Array.isArray(j.scenes) ? j.scenes : [];
  const v6 = j.style === 'v6';
  let chars = 0;
  // 傍晚的最後一場（問題）不發，不用查
  const bad = v6 ? badBeats(j, path.join(__dirname, '..')).filter(b => !j.solo || b.i < sc.length - 1) : [], drop = [...new Set(bad.map(b => b.i))];
  // 使用者 2026-12-30：「我還是希望維持一樣的量」。寫稿時要先換題目補滿 6 支，drop_tried 記下換過哪些才准少一支；出片（GitHub）時不查這個，免得整批停
  const tried = (Array.isArray(j.drop_tried) ? j.drop_tried : []).filter(x => String(x || '').trim().length >= 6);
  const need = opts.dropBad && opts.writing && j.solo && drop.length && new Set(tried).size < 3 * drop.length;
  if (need) errors.push('一天要維持 6 支，不能直接少一支：先換備用題目，優先用不是台灣上市櫃公司的「世界 × 台灣」；每一支換過 3 個題目都不行，才在最外層寫 drop_tried（換過的題目和為什麼不行，現在 ' + tried.length + ' 個、要 ' + 3 * drop.length + ' 個）');
  const dropOk = opts.dropBad && !need && j.solo && drop.length < sc.length - 1;
  bad.forEach(b => (dropOk ? warns : errors).push('第 ' + (b.i + 1) + (j.solo ? ' 支短片：' : ' 場：') + b.msg + (dropOk ? '。這一支不出片，其他照發' : '')));
  // 一天 2 支嚴格（三關）、4 支寬鬆：寫稿時擋；出片時只提醒，不會因此少一支
  if (v6 && j.solo) { const T = TG.strictBad(j, path.join(__dirname, '..')), to = opts.dropBad && !opts.writing ? warns : errors; T.beats.forEach(b => to.push('第 ' + (b.i + 1) + ' 支短片：' + b.msg)); if (T.count) to.push(T.count); }
  if (v6) { chars = checkV6(j, errors); if (j.solo) soloCheck(j, errors, warns); else open1(j, errors, warns); if (!reverted(j)) { warns.push(...hintsV6(j)); if (!opts.noRepeat) warns.push(...hintsSequel(j, folder, isB)); } }
  else {
  if (sc.length < LIMITS.scenes[0] || sc.length > LIMITS.scenes[1]) errors.push('scenes 要 ' + LIMITS.scenes.join('–') + ' 場，現在 ' + sc.length);
  const v5 = j.style === 'v5';
  const v4 = j.style === 'v4' || v5;  // v5 沿用 v4 的 topic、問句結尾
  if (j.style && !v4) errors.push('style 只能是 "v4"、"v5" 或 "v6"（不寫＝舊版）');
  if (v5 && en) errors.push('v5 is Chinese only for now; use "style": "v4" for the English short');
  if (v4 && (!j.topic || len(j.topic) > (en ? 34 : 18))) errors.push(en ? 'topic is required for v4, max 34 characters (the fixed bar at the top)' : 'v4 要寫 topic（畫面上方固定的主題列），18 字內');
  if (sc.length && !v5 && sc[0].type !== 'hook') errors.push('第一場要是 hook');
  const last = sc[sc.length - 1] || {};
  if (sc.length && v5 && !last.question) errors.push('v5 的最後一場要寫 question（故事的問題）');
  else if (sc.length && !v5 && last.type !== (v4 ? 'question' : 'cta')) errors.push(v4 ? 'v4 的最後一場要是 question' : '最後一場要是 cta');
  if (v4 && sc.length && ![BYE[en ? 'en' : 'zh'], ...BYE_ALT[en ? 'en' : 'zh'], ...(v5 ? [BYE5] : [])].includes((last.lines || []).slice(-1)[0])) errors.push((en ? 'last line of the question scene must be exactly: ' : 'question 的最後一句固定是：') + (v5 ? BYE5 : BYE[en ? 'en' : 'zh']));
  if (!v4 && en && sc.length && ![CTA_EN, CTA_EN_OLD].some(c => JSON.stringify(sc[sc.length - 1].lines) === JSON.stringify(c))) errors.push('cta lines must be exactly: ' + CTA_EN.join(' / '));
  sc.forEach((s, i) => {
    const at = '第 ' + (i + 1) + ' 場（' + s.type + '）';
    const T = v5 ? TYPES5 : v4 ? TYPES4 : TYPES;
    if (!T.includes(s.type)) errors.push(at + '：type 只能是 ' + T.join('、'));
    const lines = Array.isArray(s.lines) ? s.lines : [];
    if (lines.length < 1 || lines.length > 3) errors.push(at + '：lines 要 1–3 句');
    lines.forEach(l => {
      if (en) {
        const w = words(l);
        chars += w;
        if (w > LIMITS_EN.line) errors.push(at + ': line too long (' + w + ' words, max ' + LIMITS_EN.line + '): ' + l);
        for (const [re, why] of BANNED_EN) if (re.test(l)) errors.push(at + ': ' + why + ': ' + l);
        for (const [re, why] of SPEAK_EN) if (re.test(l)) errors.push(at + ': narration ' + why + ': ' + l);
        return;
      }
      const n = String(l).replace(STRIP, '').length;
      chars += n;
      if (n > LIMITS.line) errors.push(at + '：這句太長（' + n + ' 字，上限 ' + LIMITS.line + '）：' + l);
      for (const [re, why] of BANNED) if (re.test(l)) errors.push(at + '：' + why + '：' + l);
      for (const [re, why] of SPEAK) if (re.test(l)) errors.push(at + '：旁白' + why + '：' + l);
    });
    if (s.type !== 'cta' && s.type !== 'question' && !s.question && !String(s.source || '').trim()) errors.push(at + '：要寫 source（畫面下方的資料出處）');
    // 出現時機 at 不能超過句數
    const ats = [s.at, ...(s.chips || []), ...(s.points || []), ...(s.cards || []), ...(s.nodes || []), ...(s.bars || []), s.badge, s.total, s.card, s.from, s.to, s.note_at, s.stat]
      .map(x => x && typeof x === 'object' ? x.at : x).filter(x => x != null);
    if (ats.some(a => !Number.isInteger(Number(a)) || Number(a) < 0 || Number(a) >= lines.length)) errors.push(at + '：at（第幾句出現）要是 0 到 ' + (lines.length - 1));
    const fit = Object.assign({}, en ? FIT_EN : FIT, v4 ? fit4(en ? clen : len, en ? 2.2 : 1) : {});
    if (fit[s.type]) fit[s.type](s).filter(Boolean).forEach(m => errors.push(at + '：畫面放不下：' + m));
    if (v5) fit5(s).filter(Boolean).forEach(m => errors.push(at + '：' + m));
    if (s.type === 'chart' && (!Array.isArray(s.points) || s.points.length < 2 || s.points.some(p => !Number.isFinite(Number(p.value))))) errors.push(at + '：chart 要有 2 個以上 points，value 是數字');
    if (s.type === 'bignumber' && !s.value) errors.push(at + '：bignumber 要有 value');
    if (s.type === 'cards' && !(s.cards || []).length) errors.push(at + '：cards 要有卡片');
    if (s.type === 'chain' && (s.nodes || []).length < 2) errors.push(at + '：chain 要 2 個以上 nodes');
  });
  if (en) { if (chars < LIMITS_EN.words[0] || chars > LIMITS_EN.words[1]) errors.push('narration is ' + chars + ' words, needs ' + LIMITS_EN.words.join('–') + ' (af_heart about 40–52 seconds)'); }
  else if (v5 && (chars < LIMITS5.chars[0] || chars > LIMITS5.chars[1])) errors.push('旁白總共 ' + chars + ' 字，v5 要 ' + LIMITS5.chars.join('–') + ' 字（約 40–50 秒）');
  else if (!v5 && (chars < LIMITS.chars[0] || chars > LIMITS.chars[1])) errors.push('旁白總共 ' + chars + ' 字，要 ' + LIMITS.chars.join('–') + ' 字（放慢後的 Leda 約 46–57 秒）');
  }

  // 數字查證：畫面與旁白的每個數字，都要在最近 7 天的日報（sections、summary、sources；英文版也查 en/ 底下的）出現過，或寫在 derived 說明怎麼算的
  const issues = path.dirname(sub ? path.dirname(path.resolve(dir)) : path.resolve(dir));
  const days = fs.readdirSync(issues).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= folder).sort().slice(-7);
  let corpus = '';
  // 英文地區版（en-asia／en-europe／en-americas，2026-11-25 起；英文短影音從美洲版挑故事）也算
  for (const d of days) for (const f of ['sections.json', 'summary.json', 'sources.json', 'en/sections.json', 'en/summary.json']
    .concat(...['asia', 'europe', 'americas'].map(r => ['en-' + r + '/sections.json', 'en-' + r + '/summary.json', 'en-' + r + '/sources.json']))) {
    const p = path.join(issues, d, f);
    if (fs.existsSync(p)) corpus += fs.readFileSync(p, 'utf8') + '\n';
  }
  const known = new Set(numbersIn(corpus));
  for (const d of j.derived || []) {
    if (!d || !d.value || !String(d.how || '').trim()) { errors.push('derived 每一項要有 value 和 how（怎麼算出來的）'); continue; }
    numbersIn(d.value).forEach(v => known.add(v));
    if (!numbersIn(d.value).length) known.add(String(d.value));
  }
  // v6：另外查證過的事實寫在 evidence（網址＋那一頁的事實），裡面的數字也算查得到
  for (const x of j.evidence || []) if (x && x.fact) numbersIn(x.fact).forEach(v => known.add(v));
  const SKIP = new Set(['care', 'tier', 'drop_tried', 'strict_short', 'lines_source', 'source', 'tag', 'kicker', 'label', 'at', 'type', 'theme', 'date', 'how', 'derived', 'image',
    'meta', 'view', 'steps', 'height', 'dx', 'dy', 'lonlat', 'count_at', 'stamp_at', 'names', 'tone', 'to']);
  const seen = new Set();
  (function walk(x, key) {
    if (x == null || SKIP.has(key)) return;
    // v6 時間線節點 [日期, 說明]：日期（11.25、01.05）不是數字
    if (key === 'nodes' && Array.isArray(x) && x.every(Array.isArray)) return x.forEach(n => walk(n.slice(1), key));
    if (Array.isArray(x)) return x.forEach(v => walk(v, key));
    // v6 長條、跳動數字的數值欄（數字型別）：和查得到的百分比一樣也算（長條 35 對應 35%）
    if (typeof x === 'number') { const v = String(x); if (Math.abs(x) <= 12 && Number.isInteger(x) || known.has(v) || known.has(v + '%')) return; }
    if (typeof x === 'object') return Object.keys(x).forEach(k => walk(x[k], k));
    for (const v of numbersIn(String(x))) {
      const bare = v.replace('%', '');
      if (known.has(v) || (!v.endsWith('%') && known.has(bare))) continue;
      if (!seen.has(v)) { seen.add(v); errors.push('數字 ' + v + ' 在最近 7 天的日報找不到，也沒有寫在 derived（出現在 ' + key + '）'); }
    }
  })(j.scenes, 'scenes');
  if (j.title) for (const v of numbersIn(j.title)) if (!known.has(v) && !known.has(v.replace('%', ''))) errors.push('標題的數字 ' + v + ' 查不到來源，也沒有寫在 derived');
  postText(j, en, known).forEach(([lvl, m]) => (lvl === 'warn' ? warns : errors).push(m));
  // 撞題只在寫稿時擋（routine）；short.yml 產生影片前的複查帶 --no-repeat，已經推上來的稿子照樣做成影片、照樣發（無論如何都要發文）
  if (!opts.noRepeat) repeats(j, issues, folder, en, isB).forEach(m => errors.push(m));
  if (!opts.noRepeat && !en) topicRepeats(j, issues, folder, isB).forEach(m => (m.soft ? warns : errors).push(m.text));
  return { errors, warns, chars, en, drop: dropOk ? drop : [] };
}

// 貼文說明文字（使用者 2026-11-27，學「晶思 Chip Think」：說明文字是一篇小短文，有日期、來源，最後問觀眾一句；不放連結）
// caption：中文 150–320 字、英文 50–110 words；最後一句是問句；不能有網址；每行結尾不加句號（品質準則第 22 條）；套路句和數字查證同旁白
// tags：2–4 個主題標籤（不含 #，品牌標籤 #早上五分鐘／#FiveMinuteDaily 由 short_post.js 自動加）
// 沒寫 caption 只提醒（舊稿子、補發照樣過，發文改用舊格式）；寫了但不合規就擋
// 標題：用兩個具體事實的反差寫成陳述句，「……為什麼……？」只提醒
function postText(j, en, known) {
  const out = [], c = j.caption;
  const t = String(j.title || '');
  if (en ? /^why\b/i.test(t) || /\bwhy\b.*\?$/i.test(t) : /為什麼.*？$/.test(t)) out.push(['warn', en ? 'title: prefer two concrete facts with a twist as a statement over a "Why …?" question (docs/shorts.md)' : '標題：建議寫成兩個具體事實的反差（陳述句），少用「……為什麼……？」（docs/shorts.md）']);
  if (c == null || c === '') { out.push(['warn', en ? 'no caption: the post uses the old format (title only; docs/shorts.md)' : '沒有 caption：貼文會改用舊格式（刊頭＋標題），見 docs/shorts.md「選題、標題、貼文說明文字」']); return out; }
  const s = String(c).trim(), err = m => out.push(['err', m]);
  if (en) {
    const w = words(s);
    if (w < 50 || w > 110) err('caption is ' + w + ' words, needs 50–110');
    if (!/\?\s*$/.test(s)) err('caption must end with a question to the viewer');
    for (const [re, why] of BANNED_EN) if (re.test(s)) err('caption: ' + why);
  } else {
    const n = s.replace(STRIP, '').length;
    if (n < 150 || n > 320) err('caption 是 ' + n + ' 字，要 150–320 字');
    if (!/[？?]\s*$/.test(s)) err('caption 最後一句要問觀眾（以「？」結尾）');
    if (/。\s*(\n|$)/.test(s)) err('caption 每行結尾不加句號（品質準則第 22 條）');
    for (const [re, why] of BANNED) if (re.test(s)) err('caption：' + why);
  }
  if (/https?:\/\/|www\.|\.today\b|\.com\b/i.test(s)) err(en ? 'caption must not contain links (the signup link goes in the Facebook comment)' : 'caption 不能放連結（訂閱連結放在 Facebook 留言）');
  if (/#/.test(s)) err(en ? 'caption: put hashtags in "tags", not in the text' : 'caption 裡不要寫 #標籤，放在 tags');
  for (const v of numbersIn(s)) if (!known.has(v) && !known.has(v.replace('%', ''))) err((en ? 'caption number ' : 'caption 的數字 ') + v + (en ? ' not found in the last 7 days of issues or derived' : ' 在最近 7 天的日報找不到，也沒有寫在 derived'));
  const tags = j.tags;
  if (!Array.isArray(tags) || tags.length < 2 || tags.length > 4 || tags.some(x => !/^[^\s#]{1,20}$/.test(String(x)))) err(en ? 'tags: 2–4 hashtags without "#" or spaces' : 'tags 要 2–4 個標籤（不含 #、不能有空白）');
  return out;
}

// 撞題（使用者 2026-11-27）：同一個粉專最近已經有一支講同一件事的影片，Facebook 幾乎不推送（11/23 中文版和同一天的英文版同一個故事：3 次觀看；
// 11/25 重講 11/24 的大漲：2 次）。用數字判斷是不是同一件事（100 以上的數字或百分比，日期、年份不算）：
// - 英文版對當天的中文版：開場的主要數字出現在中文版，或兩支共用 3 個以上數字 → 同一個故事，要從美洲版另挑一件
//   （11/20–11/27 實測：同一個故事共用 3–11 個，不同故事 0 個）
// - 中英文對前兩天任何一支（中英文都算）：標題或開場大標題的主要數字一樣 → 前幾天講過，沒有新進展就換一件。
//   隔天接著講後續（11/26 跌 1,927 點回顧前一天的大漲）會共用不少數字但表現正常，所以只比開場；其他交給寫稿規則（routine 6.6、6.7）
const big = v => v.endsWith('%') || Number(v) >= 100;
const headNums = s => [...new Set(numbersIn([s.title, ((s.scenes || [])[0] || {}).title].join(' ')).filter(big))];
const bodyNums = s => new Set(numbersIn(JSON.stringify((s.scenes || []).filter(x => x.type !== 'cta').map(x => Object.assign({}, x, { source: '', kicker: '' }))) + ' ' + s.title).filter(big));
// 傍晚那支（b，2026-12-03）：14:00 那次寫（2026-12-05 起，原本 15:00），比今天早上的中文版；英文版（18:00 那次寫）比今天早上和傍晚兩支中文
function repeats(j, issues, folder, en, isB) {
  const out = [], mine = headNums(j), mineAll = [...bodyNums(j)];
  const read = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
  const me = en ? 'en' : isB ? 'b' : 'zh';
  const NAME = { zh: '中文', b: '傍晚中文', en: '英文' }, NAME_EN = { zh: 'Chinese', b: 'evening Chinese', en: 'English' };
  for (let k = 0; k <= 2; k++) {
    const d = new Date(Date.parse(folder + 'T00:00:00Z') - k * 864e5).toISOString().slice(0, 10);
    for (const lang of ['zh', 'b', 'en']) {
      // 同一天只比比自己早寫的：早上中文 → 傍晚中文（15:00）→ 英文（18:00）
      if (k === 0 && !((me === 'b' && lang === 'zh') || (me === 'en' && lang !== 'en'))) continue;
      const o = read(path.join(issues, d, lang === 'zh' ? '' : lang, 'short.json'));
      if (!o || !Array.isArray(o.scenes)) continue;
      let same;
      if (k === 0) {
        const theirs = bodyNums(o), shared = mineAll.filter(v => theirs.has(v));
        same = mine.some(v => theirs.has(v)) || shared.length >= 3 ? shared : [];
      } else {
        const theirs = new Set(headNums(o));
        same = mine.filter(v => theirs.has(v));
      }
      if (!same.length) continue;
      out.push(k === 0
        ? (en ? 'same story as today\'s ' + NAME_EN[lang] + ' short (both use ' + same.join(', ') + '). Facebook barely shows a second video on the same story; pick another of the Americas edition\'s three things'
          : '和今天早上的中文短影音是同一件事（都用到 ' + same.join('、') + '），同一個粉專同一件事的第二支影片 Facebook 幾乎不推送：換一件')
        : (en ? 'same headline number as the ' + d + ' ' + NAME_EN[lang] + ' short (' + same.join(', ') + '). Facebook barely shows repeats; pick another story, or lead with what is new'
          : '和 ' + d + ' 的' + NAME[lang] + '短影音開場是同一個數字（' + same.join('、') + '），Facebook 幾乎不推送重複的題目：沒有新進展就換一件；有新進展就用新的數字開場'));
    }
  }
  return out;
}

// 爆款續集（使用者 2026-12-07：「4 做」，tool/sequel.js）：最近 2 天有一支 FB 觸及破 5,000、還沒做續集，就做它的續集。
//   誰做（使用者 2026-12-07「放早上那支」）：週一到週五早上那支（12/16 起傍晚不再固定收盤，早上沒做時傍晚也可以做，不提醒），週六、週日傍晚那支
// self_review.sequel {"of":"日期|a 或 b","new":"多了什麼"} 指到真的稿子，7 天不撞題就只提醒不擋（見 topicRepeats）；做不到寫 sequel_skip
function hintsSequel(j, folder, isB) {
  const out = [], sr = j.self_review || {}, sq = sr.sequel;
  const S = require('./sequel');
  if (sq) {
    if (!S.validOf(sq.of, folder)) out.push('self_review.sequel.of 要指到最近幾天真的一支稿子（"日期|a" 是早上那支、"日期|b" 是傍晚那支，照 node tool/sequel.js routine 印的寫）');
    if (!String(sq.new || '').trim()) out.push('self_review.sequel.new 要寫一句話：這支續集多了什麼上一支沒有的（新數字、新進展，或看完上一支最想問的那個問題的答案）');
    return out;
  }
  if (String(sr.sequel_skip || '').trim()) return out;
  const dow = new Date((j.date || '') + 'T12:00:00Z').getUTCDay(), weekday = dow >= 1 && dow <= 5;
  if (isB === weekday) return out;  // 平日傍晚（早上優先做續集）、週末早上：不提醒
  const p = S.pending(folder)[0];
  if (p) out.push('最近有一支起來了：' + (+p.posted.slice(5, 7)) + '/' + (+p.posted.slice(8, 10)) + '「' + String(p.hit).slice(0, 24) + '」FB 觸及 ' + p.reach.toLocaleString('en-US') + '，這支要做它的續集（' + (isB ? '6.6b〈續集〉' : '6.6〈平日續集〉') + '）：self_review 加 "sequel": {"of":"' + p.key + '",…}；真的做不到在 self_review.sequel_skip 寫原因');
  return out;
}

// 同一件事 7 天內不再講（使用者 2026-12-06 同意）：12/6 傍晚那支「油價連 12 週凍漲、已吸收 370.7 億」重講 12/3 的「中油連 11 週凍漲、已吸收 363.9 億」，
// 數字都變了（上面的數字比對抓不到），Facebook 只給 12 次。改比用字：標題、topic、開場大標題、標籤裡的中文兩字詞，去掉「台灣」「為什麼」這種到處都有的。
// 11/20–12/6 實測：同一件事共用 10 個詞、3 個標籤；不同的事最多 4 個詞、2 個標籤（「台積電」「台股」這種）。
// 真的有新進展（例如 Fed 前一天預告、今天公布結果）在 self_review.follow_up 寫新在哪裡，就只提醒不擋
const TOPIC_STOP = new Set(['台灣', '美國', '台股', '一天', '今天', '昨天', '億元', '萬元', '元的', '一張', '台幣', '為什', '什麼', '麼一', '漲了', '跌了', '天漲', '天跌', '股一', '大漲', '大跌', '還在', '還沒', '一個', '多少', '個月', '這週', '上週']);
const topicWords = s => {
  const out = new Set();
  String([s.title, s.topic, ((s.scenes || [])[0] || {}).title, (s.tags || []).join(' ')].join(' ')).replace(/\*/g, '').replace(/[^一-鿿]+/g, ' ').split(' ').filter(Boolean)
    .forEach(w => { for (let i = 0; i < w.length - 1; i++) { const b = w.slice(i, i + 2); if (!TOPIC_STOP.has(b)) out.add(b); } });
  return out;
};
function topicRepeats(j, issues, folder, isB) {
  const out = [], mine = topicWords(j), tags = j.tags || [];
  const read = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
  const sr = j.self_review || {}, sq = sr.sequel;
  // 爆款續集（2026-12-07）：sequel 指到真的稿子、寫了新在哪裡，和 follow_up 一樣只提醒
  const follow = String(sr.follow_up || '').trim() || (sq && String(sq.new || '').trim() && require('./sequel').validOf(sq.of, folder) ? '續集：' + String(sq.new).trim() : '');
  for (let k = 0; k <= (folder >= REVERT_FROM ? 2 : 7); k++) {  // 2026-12-17 起回到 12/03 的前兩天
    const d = new Date(Date.parse(folder + 'T00:00:00Z') - k * 864e5).toISOString().slice(0, 10);
    for (const slot of ['', 'b']) {
      if (k === 0 && (!isB || slot === 'b')) continue;  // 同一天：傍晚那支才比早上那支（同一天早上那支的撞題上面的數字比對也會抓）
      const o = read(path.join(issues, d, slot, 'short.json'));
      if (!o || !Array.isArray(o.scenes)) continue;
      const theirs = topicWords(o), words = [...mine].filter(w => theirs.has(w)), tg = tags.filter(t => (o.tags || []).includes(t));
      if (words.length < 6 && tg.length < 3) continue;
      const what = '「' + String(o.title || '').slice(0, 24) + '」';
      out.push(follow
        ? { soft: true, text: '和 ' + d + (slot ? ' 傍晚' : ' 早上') + '那支' + what + '是同一件事（共用 ' + words.slice(0, 6).join('、') + '）；' + (follow.startsWith('續集：') ? '這支是續集' : 'self_review.follow_up 說有新進展') + '，開場要先講新的那件事' }
        : { soft: false, text: '和 ' + d + (slot ? ' 傍晚' : ' 早上') + '那支' + what + '是同一件事（共用 ' + words.slice(0, 6).join('、') + (tg.length ? '，標籤 ' + tg.join('、') : '') + '），' + (folder >= REVERT_FROM ? '前兩天講過的不再講' : '7 天內不再講同一件事') + '：換一件；真的有新進展就在 self_review.follow_up 寫新在哪裡' });
    }
  }
  return out;
}

module.exports = { check, badBeats, numbersIn, topicWords, linkCheck, screenHints, storyCheck, easyMath };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('用法：node tool/check_short.js issues/日期'); process.exit(2); }
  // --drop-bad：傍晚的短片選題不合格時只拿掉那幾支（short.yml 固定用；寫稿時換過 3 個題目還不行才用，要寫 drop_tried）。SOLO_DROP 給 tool/explainer/clips.py 讀
  const r = check(dir, { noRepeat: process.argv.includes('--no-repeat'), dropBad: process.argv.includes('--drop-bad'), writing: !process.env.GITHUB_ACTIONS });
  if (!r.errors.length && (r.drop || []).length && process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'SOLO_DROP=' + r.drop.map(i => i + 1).join(',') + '\n');
  r.warns.forEach(w => console.log('注意：' + w));
  if (r.errors.length) { console.error('short.json 沒通過（' + r.errors.length + ' 項）：\n- ' + r.errors.join('\n- ')); process.exit(1); }
  console.log('short.json 通過檢查（旁白 ' + r.chars + (r.en ? ' words' : ' 字') + '）');
}
