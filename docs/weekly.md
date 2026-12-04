# 週一週報（2026-11-27）

← 回到 [總覽](../README.md)

使用者 2026-11-27：已經有值班助理（系統問題），還要一個研究員告訴我哪些同類型的短影片做得很好；參考成熟產品後（[research/benchmarks/2026-11-27-團隊角色.md](../research/benchmarks/2026-11-27-團隊角色.md)）加上成長分析師、讀者之聲。為了不讓 Telegram 太吵，三份合成一則週一週報。2026-11-28 使用者要後台〈研究〉分頁後，短影音研究員和成長分析師併成**成長研究**（數據總結、成熟的同類型產品、改善計畫；計畫在後台按「開始執行」）。分工見 [growth-system.md](growth-system.md)。

## 怎麼跑

```
research.yml（每週一台北 00:00；GitHub 排程常晚 3 小時，10:00 前一定好）
  → tool/fetch_shorts.js → data/research/shorts.json（YouTube Shorts 觀看次數、我們自己的短影音）
  → tool/logic_check.js  → data/research/logic-check.json（只用同類影片重算出片邏輯；2026-12-05 起）＋ research/experiments.json（排實驗）
  → tool/weekly_data.js  → data/research/weekly.json（訂閱、來源、曝光、網站、評分、想追、社群留言）
  → 推回 main

Claude「週一週報（早上五分鐘）」routine trig_01XiH2x42WJB5ZpZzi9HmiYd（每週一台北 10:00，routine/monday-report-prompt.txt）
  0. 出片邏輯      routine/logic-check-prompt.txt → 同類和我們自己的資料都同意的才直接改 routine/short-logic.md（記在〈修改紀錄〉）；
                   不一致的 logic_check.js 已經放進 research/experiments.json 的待測試（docs/experiments.md）；週報〈🎯 出片邏輯〉
  1. 學習紀錄      routine/learning-prompt.txt   → research/learning/日期.md（2026-11-28 起，見 learning.md）
  2. 讀者之聲      routine/readers-prompt.txt    → research/readers/日期.md
  3. 成長研究      routine/growth-prompt.txt     → research/growth/日期.md、summary.json、research/peers.json、research/growth-plan.json
                   （成績單、瓶頸、收結果、新計畫；看同類型短片那一步照 routine/researcher-prompt.txt）
  4. 自動迭代      a. 補待測試（週一沒有成長迭代，照 growth-daily-prompt.txt〈四之一〉）b. 迭代成績單（experiments-live.json 的 kpi，對照標準，
                   沒達標寫原因和改法）→ 週報〈🔁 自動迭代〉c. node tool/auto_experiment.js（舊的寫稿實驗）
  → notes/weekly/日期.txt（各段摘要）→ health.yml 私訊使用者（太長自動分幾則）
  → 推回 main → 網站部署 → 後台〈研究〉〈助理〉更新
```

## 各段在做什麼

| 段落 | 回答的問題 | 依據 |
|---|---|---|
| 🔁 自動迭代 | 這週提了幾個、測完幾個、上線幾個、驗收結果；照做率、FB 數字有進來、北極星（每千位看到的人帶來的追蹤）這週和上週；沒達標的原因和改法（2026-12-05 閉環，見 [experiments.md](experiments.md)〈閉環〉） | `data/research/experiments-live.json` 的 kpi、running、decided |
| 📈 成長研究 | 成績單（曝光、追蹤、訂閱、有幫助和上週比）、卡在哪一步、實驗結果、新計畫（寫稿類自動排隊，網站和你做的到後台〈研究〉按開始執行）、自動開始了哪個寫稿實驗 | 後台的訂閱來源、每天加入退訂、各平台觀看、網站造訪與來源、追蹤人數；觀察名單的 YouTube 頻道（觀看是該頻道中位數的幾倍、訂閱數）；網路搜尋（`research/peers.json`）。見 [growth-system.md](growth-system.md) |
| 💬 讀者說了什麼 | 讀者在問什麼、想看什麼、哪裡錯了、哪些要回（附建議回覆） | 評分與留言、想追的項目、Threads／Facebook／Instagram 留言 |
| 🧪 學到什麼 | 我們自己的短影音、貼文，什麼樣的做法發出後 24 小時觀看比較多；playbook 每條規則的證據 | `data/learning/table.json`（每天的觀看快照）；見 [learning.md](learning.md) |

## 規則

- 各角色都**只提建議**（成長研究的計畫要在後台按「開始執行」才動，見 [growth-system.md](growth-system.md)）：不回覆留言（不替使用者發言）、不改已寄出的期數、不寄信。使用者回到那次的對話說「照第 N 條改」「照做」才動手：寫稿規則與文件直接改（跑 `node tool/check_docs.js`），程式改動先放分支，說「合併」才上線（和值班助理一樣，見 [admin.md](admin.md)〈值班助理〉）
- 成長建議要符合使用者的偏好：不經營社群、設定一次就自動跑
- 隱私：`data/research/weekly.json` 只有加總後的數字和留言文字，沒有讀者 Email、LINE 名稱、社群帳號名稱
- 讀不到的資料寫在報告裡（例如 Facebook 留言要 `pages_read_user_content`，見 [facebook.md](facebook.md)），其他段照做

## 看得到、看不到

- 看得到：YouTube Shorts 標題與觀看次數；後台所有的數字；三個平台貼文底下的留言（權限夠的話）
- 看不到：別人的 Instagram／TikTok／Facebook 數字（要登入）、影片內容；Email 回信與 LINE 訊息（還沒存下來，之後可以加）

## 手動

- 現在就抓資料：GitHub Actions → research → Run workflow
- 現在就寫週報：claude.ai/code/routines → 週一週報 → 立即執行
- 本機看資料摘要：`SEND_API_KEY=… node tool/weekly_data.js --print`
