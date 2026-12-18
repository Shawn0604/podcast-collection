// 後台〈設定 › 額度〉（使用者 2026-12-19：「把目前用到的不同額度放到後台 每天預計會跑多少 備案額度是多少 目前有多少額度」）
// 每一種額度一列：用在哪、每天預計用多少、上限、用完的備案、目前（能從資料算的就算，算不到就寫去哪裡看）
// 上限是 2026-12-19 查到的；Google／Meta 會調整，數字變了改這裡
const fs = require('fs');
const path = require('path');

const tpDate = (d = new Date()) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);

function posts(root) {
  // 昨天各平台發了幾支（學習紀錄 data/learning/table.json；今天的還沒抓）
  let rows = [];
  try { const t = JSON.parse(fs.readFileSync(path.join(root, 'data/learning/table.json'), 'utf8')); rows = Array.isArray(t) ? t : t.rows || []; } catch (e) { /* 沒有 */ }
  const y = tpDate(new Date(Date.now() - 86400e3));
  const n = p => rows.filter(r => r.date === y && r.platform === p).length;
  return { date: y, youtube: n('youtube'), facebook: n('facebook') };
}

function build(root = path.join(__dirname, '..')) {
  const p = posts(root);
  const items = [
    { key: 'claude', name: 'Claude Pro（寫稿、成長迭代、修程式）', risk: 'high',
      use: '雲端排程：台北 08:00、14:00 寫稿（每天 2 次）、11:00 成長迭代（週二到週日）、週一 10:00 週報、值班助理有事才叫；加上你和我在這裡的對話',
      daily: '每天 3–4 次排程，一週約 25 次', limit: '每 5 小時一個額度、每週一個額度（週五台北 22:00 重置）',
      backup: '沒有自動備案：週額度用完排程會停（12/09 發生過，12/10–11 沒有日報）。要先看用量，大工程放在重置後做',
      now: '後台讀不到，看 claude.ai › 設定 › 用量（12/19 凌晨：每週 3%）' },
    { key: 'tts', name: 'Gemini 語音（短影音配音）', risk: 'mid',
      use: '早上那支 7 場、傍晚 6 支獨立短片＋結尾共 7 場；剪精華沿用同一段配音，不另外用',
      daily: '14 次（早上用 3.8、傍晚用 3.8 輕量版，各 7 次）', limit: '每個模型每天 10 次、每分鐘 3 次，4 個模型各自計算，台北下午 4 點重置',
      backup: '用完自動換下一個模型整支重做（3.1 預覽版、2.5 預覽版），共 40 次；都用完當天不發影片並通知',
      now: '每天 40 次裡預計用 14 次；本機測試只用最後一個模型，不跟每天的影片搶' },
    { key: 'gemini', name: 'Gemini 文字（Telegram 助理、留言建議）', risk: 'low',
      use: '你在 Telegram 打字問助理、新留言的回覆建議', daily: '看有幾則留言、問幾次，通常 10 次以內',
      limit: '免費金鑰，每個模型每天有次數上限（Google 依模型訂）', backup: '三個模型輪流用（3.8 flash → flash-lite → 3.5 flash），都用完當天助理和留言建議暫停，隔天恢復', now: '—' },
    { key: 'youtube', name: 'YouTube 上傳', risk: 'mid',
      use: '早上那支＋3 段精華、傍晚 6 支獨立短片（傍晚完整版不發）', daily: '10 支', limit: '每天 10,000 點（太平洋時間午夜重置）；12/08 一天 10 支都上傳成功',
      backup: '上傳失敗 30 秒後重試一次，還是失敗就跳過 YouTube、照發 Facebook，並通知', now: '昨天（' + p.date.slice(5) + '）上傳 ' + p.youtube + ' 支' },
    { key: 'facebook', name: 'Facebook 粉專發文', risk: 'low',
      use: '同上 10 支短片＋留言', daily: '10 支', limit: '依粉專互動量的每小時呼叫上限，一天 10 支遠低於上限',
      backup: '失敗 30 秒後重試一次，再失敗通知（照「一定要發」：降級、不擋）', now: '昨天（' + p.date.slice(5) + '）發了 ' + p.facebook + ' 支' },
    { key: 'actions', name: 'GitHub Actions（做影片、寄信、部署）', risk: 'low',
      use: '做影片、剪精華、發文、寄信、部署網站、抓數字', daily: '約 40–60 次執行', limit: '12/18 起 repo 公開：一般機器不限分鐘數、免費（原本每月 2,000 分鐘，12/18 用完）',
      backup: '不用備案；唯一要注意：repo 公開，不能放訂閱者個資', now: 'live' },
    { key: 'gmail', name: 'Gmail 寄信（電子報）', risk: 'low',
      use: '每天一封電子報、驗證信', daily: '訂閱人數＋幾封驗證信', limit: '個人 Gmail 每天約 500 位收件人',
      backup: '訂閱者破 400 人前要換寄信服務（目前遠低於）', now: '看〈讀者 › 訂閱者〉人數' },
    { key: 'cloudflare', name: 'Cloudflare（網站、後台、訂閱 API）', risk: 'low',
      use: '網站、後台、/mail/wave 觸發、訂閱', daily: '幾千次請求、部署數次', limit: 'Functions 每天 100,000 次請求', backup: '超過時當天 API 失敗，網站照常顯示；目前遠低於', now: '—' },
    { key: 'appsscript', name: 'Google Apps Script（排程觸發、訂閱表）', risk: 'low',
      use: '每小時 waveTick 決定要不要發精華、寄信', daily: '24 次觸發', limit: '觸發程式每天總共 90 分鐘、網址請求每天 20,000 次', backup: 'GitHub 自己的排程備援（02:17、05:17 補寄）', now: '—' },
  ];
  return { at: new Date().toISOString(), items };
}

module.exports = { build };
if (require.main === module) console.log(JSON.stringify(build(), null, 1));
