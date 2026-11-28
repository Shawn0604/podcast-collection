# 週一週報（2026-11-27）

← 回到 [總覽](../README.md)

使用者 2026-11-27：已經有值班助理（系統問題），還要一個研究員告訴我哪些同類型的短影片做得很好；參考成熟產品後（[research/benchmarks/2026-11-27-團隊角色.md](../research/benchmarks/2026-11-27-團隊角色.md)）加上成長分析師、讀者之聲。為了不讓 Telegram 太吵，三份合成一則週一週報。

## 怎麼跑

```
research.yml（每週一台北 00:00；GitHub 排程常晚 3 小時，10:00 前一定好）
  → tool/fetch_shorts.js → data/research/shorts.json（YouTube Shorts 觀看次數、我們自己的短影音）
  → tool/weekly_data.js  → data/research/weekly.json（訂閱、來源、曝光、網站、評分、想追、社群留言）
  → 推回 main

Claude「週一週報（早上五分鐘）」routine trig_01XiH2x42WJB5ZpZzi9HmiYd（每週一台北 10:00，routine/monday-report-prompt.txt）
  1. 短影音研究員  routine/researcher-prompt.txt → research/shorts/日期.md
  2. 成長分析師    routine/growth-prompt.txt     → research/growth/日期.md
  3. 讀者之聲      routine/readers-prompt.txt    → research/readers/日期.md
  4. 學習紀錄      routine/learning-prompt.txt   → research/learning/日期.md（2026-11-28 起，見 learning.md）
  → notes/weekly/日期.txt（三段摘要）→ health.yml 私訊使用者（太長自動分幾則）
```

## 三段在做什麼

| 段落 | 回答的問題 | 依據 |
|---|---|---|
| 🔎 短影片可以學什麼 | 同類型的短影片最近哪些特別成功、我們可以借什麼 | 觀察名單的 YouTube 頻道，觀看是該頻道中位數的幾倍；見 [shorts.md](shorts.md)〈短影音研究員〉 |
| 📈 成長 | 這週什麼帶來訂閱、什麼沒用、上週的實驗結果、下週試一個什麼 | 後台的訂閱來源、每天加入退訂、各平台觀看、網站造訪與來源、追蹤人數 |
| 💬 讀者說了什麼 | 讀者在問什麼、想看什麼、哪裡錯了、哪些要回（附建議回覆） | 評分與留言、想追的項目、Threads／Facebook／Instagram 留言 |
| 🧪 學到什麼 | 我們自己的短影音、貼文，什麼樣的做法發出後 24 小時觀看比較多；playbook 每條規則的證據 | `data/learning/table.json`（每天的觀看快照）；見 [learning.md](learning.md) |

## 規則

- 三個角色都**只提建議**：不回覆留言（不替使用者發言）、不改已寄出的期數、不寄信。使用者回到那次的對話說「照第 N 條改」「照做」才動手：寫稿規則與文件直接改（跑 `node tool/check_docs.js`），程式改動先放分支，說「合併」才上線（和值班助理一樣，見 [admin.md](admin.md)〈值班助理〉）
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
