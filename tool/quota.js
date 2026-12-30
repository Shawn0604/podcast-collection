// 後台〈設定 › 額度〉（使用者 2026-12-19：「把目前用到的不同額度放到後台 每天預計會跑多少 備案額度是多少 目前有多少額度」
//   →「應該是當前圖示化那些用了多少額度…要有百分比 然後多少以後不建議繼續用」）
// 這裡是每種額度不會變的說明：用在哪、每天預計、上限、警戒線（warn %，超過就不建議再多用）、超過時怎麼做、用完的備案
// 目前用多少由 lib/quota_live.mjs 打開頁面時即時查（live 對到它的 key）；Claude 查不到，讀 data/quota/claude.json（在 Claude Code 對話裡工作時更新）
// 上限是 2026-12-19 查到的；Google／Meta 會調整，數字變了改這裡
const fs = require('fs');
const path = require('path');

function build(root = path.join(__dirname, '..')) {
  let claude = null;
  try { claude = JSON.parse(fs.readFileSync(path.join(root, 'data/quota/claude.json'), 'utf8')); } catch (e) { /* 沒有 */ }
  const items = [
    { key: 'claude', name: 'Claude Pro（寫稿、成長迭代、修程式）', reset: '每週（週五台北 22:00）',
      use: '雲端排程：台北 08:00、14:00 寫稿，11:00 成長迭代（週二到週日），週一 10:00 週報，值班助理有事才叫；還有在 Claude Code 這裡的對話',
      daily: '每天 3–4 次排程，一週約 25 次；用量大多來自 Claude Code 對話裡的大工程', limit: '每週一個額度、每 5 小時一個額度',
      warn: 70, over: '超過 70%：不做大工程（新功能、長影片、大量重跑），留給每天的寫稿排程；到 100% 排程會停，當天沒有日報（12/09 發生過）',
      backup: '沒有自動備案', static: claude && { used: claude.weekly, limit: 100, unit: '%', pct: claude.weekly, at: claude.at, extra: '5 小時額度 ' + claude.fiveHour + '%' } },
    { key: 'ask', live: 'ask', name: '助手（右下角的貓）', reset: '每天台北 00:00（墨爾本 03:00，冬天 02:00）',
      use: '問右下角的助手；「交給 Claude」是你按了按鈕才算，和 Telegram 助理共用', daily: '看你問幾題', limit: '自己訂的：一天 80 題、交給 Claude 30 次；不花錢，用完只會停下來',
      warn: 80, over: '超過 80%（64 題）：留給影片整理和留言建議，它們用同一把 Google 免費金鑰', backup: '用完當天先不能問，隔天恢復；急的話開 Claude Code' },
    { key: 'tts', live: 'tts', name: 'Gemini 語音（短影音配音）', reset: '每天台北 16:00',
      use: '早上那支 7 場、傍晚 6 支獨立短片＋結尾 7 場',
      daily: '約 17 次（早上用 3.8 約 7 次；傍晚用 3.8 輕量版 7 次，其中 3 支再用 3.8 各 1 次）', limit: '4 個模型各每天 10 次、每分鐘 3 次',
      warn: 60, over: '超過 60%（24 次）：不要在本機另外做影片或重做，留給下一支；單一模型用過 3 次以上，下一支會換到下一個模型（聲音略不同）',
      backup: '一個模型用完自動換下一個整支重做（3.8 → 3.8 輕量 → 3.1 預覽 → 2.5 預覽）；4 個都用完當天不發影片並通知' },
    { key: 'youtube', live: 'youtube', name: 'YouTube 上傳', reset: '每天（太平洋時間午夜＝台北 16:00）',
      use: '早上那支、6 支獨立短片（12/29 起）', daily: '7 支', limit: '每天 10,000 點；12/08 一天 10 支都成功，所以抓 10 支',
      warn: 90, over: '到 10 支：當天不要再手動補發 YouTube；Facebook 照發',
      backup: '上傳失敗 30 秒後重試一次，再失敗就跳過 YouTube、照發 Facebook，並通知' },
    { key: 'facebook', live: 'facebook', name: 'Facebook API（發文、抓數字、留言）', reset: '滾動一小時',
      use: '每天 7 支影片、留言、抓觀看數', daily: '7 支影片＋一天抓三次數字', limit: 'Meta 給的呼叫用量，到 100% 會暫時被擋',
      warn: 75, over: '超過 75%：先不要手動重跑抓數字或補發，等一小時降下來',
      backup: '失敗 30 秒後重試一次，再失敗通知（照「一定要發」：降級、不擋）' },
    { key: 'actions', live: 'actions', name: 'GitHub Actions（做影片、寄信、部署）', reset: '不限',
      use: '做影片、剪短片、發文、寄信、部署網站、抓數字', daily: '約 40–60 次執行', limit: '12/18 起 repo 公開：不限分鐘數、免費',
      warn: null, over: '沒有上限；唯一要注意：repo 公開，不能放訂閱者個資', backup: '不用備案' },
    { key: 'gmail', live: 'gmail', name: 'Gmail 寄信（電子報）', reset: '滾動 24 小時',
      use: '每天一封電子報給 Email 訂閱者、驗證信', daily: 'Email 訂閱人數＋幾封驗證信', limit: '個人 Gmail 每天約 500 位收件人',
      warn: 80, over: '超過 80%（400 人）：換寄信服務（Brevo 等），不然新訂閱者會收不到', backup: '目前沒有第二個寄信服務' },
    { key: 'gemini', name: 'Gemini 文字（助手、Telegram 助理、留言建議）', reset: '每天',
      use: '「我的一天」的助手、你在 Telegram 打字問助理、新留言的回覆建議、供應鏈和英文的影片整理', daily: '看你問幾題，其他通常 10 次以內', limit: '免費金鑰，每個模型每天有次數上限',
      warn: null, over: 'Google 不提供用量查詢；被擋時助理會說「額度用完」', backup: '三個模型輪流用，都用完當天暫停，隔天恢復' },
    { key: 'cloudflare', name: 'Cloudflare（網站、「我的一天」、訂閱 API）', reset: '每天',
      use: '網站、「我的一天」、/mail/wave 觸發、訂閱', daily: '幾千次請求', limit: 'Functions 每天 100,000 次請求',
      warn: null, over: '用量要登入 Cloudflare 看（這裡查不到）', backup: '超過時當天 API 失敗，網站照常顯示' },
    { key: 'appsscript', name: 'Google Apps Script（排程觸發、訂閱表）', reset: '每天',
      use: '每小時 waveTick 決定要不要發短片、寄信', daily: '24 次觸發', limit: '觸發程式每天總共 90 分鐘',
      warn: null, over: 'Google 不提供用量查詢；每次約幾秒，遠低於上限', backup: 'GitHub 自己的排程備援（02:17、05:17 補寄）' },
  ];
  return { at: new Date().toISOString(), items };
}

module.exports = { build };
if (require.main === module) console.log(JSON.stringify(build(), null, 1));
