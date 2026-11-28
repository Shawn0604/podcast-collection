# 學習紀錄：讓短影音和貼文自己越做越好（2026-11-28）

← 回到 [總覽](../README.md)

使用者 2026-11-28：助理要變成自己不斷迭代的 AI，先以短影音和貼文為核心。參考 YouTube「Test & Compare」（用觀看時間而不是點擊率決定勝負、信心不夠只說「較佳」）、Duolingo 每日提醒（多臂老虎機自動挑文案，看使用者有沒有回來上課）、Netflix 封面圖、Meta 自動素材優化：**人決定可以試什麼、什麼不能碰；系統負責試、量、選。**

## 閉環

```
每天寫稿 ── 讀 routine/playbook-shorts.md（學到的規則）
   ↓
發文（short.yml、send_mail）
   ↓
reach.yml 每天台北 23:30：各平台觀看數 → 試算表（後台「曝光」）
   └→ tool/learning.js snapshot：記成「發出後第幾小時是多少」→ data/learning/views.json
   └→ tool/learning.js table：發出後 24 小時、3 天的觀看＋短影音特徵 → data/learning/table.json
   ↓
週一週報第四段（routine/learning-prompt.txt）
   標新的短影音（data/learning/labels.json）→ 比較 → 補證據到 playbook → 提出建議
   ↓
使用者在對話說「同意」才改規則的狀態 → 下一週寫稿照新規則
```

## 為什麼這樣量

- **觀看數會一直累積**：今天發的和上週發的不能直接比。所以每天記一筆快照（發出後第幾小時、觀看多少），比「發出後 24 小時」和「3 天」的數字；兩次快照之間線性內插，沒有前後兩筆就不算（不外推）
- **不同平台不比**：Facebook 和 Instagram 的觀看定義、觀眾都不同，一律分平台、分中英文看
- **特徵分兩種**：程式算得出來的（標題長度、問句、數字、引號、場數、旁白字數、開場第一句、星期幾、幾點發），和要看內容判斷的（標題類型、題材、有沒有具名人物、台灣角度）。後者由週一週報的 Claude 標，標過就不改，前後才一致
- **樣本小就不下結論**：一天中英各一支，一週約 7 個數字；每組 n < 5 一律寫「樣本太小」
- **最終目標是訂閱，不是觀看**：觀看只是早期訊號；成長分析師看訂閱，兩者一起看，避免越優化越像標題黨

## 規則怎麼變（playbook 的狀態）

| 狀態 | 寫稿時 | 誰能改 |
|---|---|---|
| 採用 | 照做 | 使用者同意 |
| 測試中 | 照實驗指示（第二階段） | 使用者同意開始 |
| 觀察中 | 只參考 | 週報可以新增、補證據 |
| 不採用 | 不要這樣寫、不再提 | 使用者同意 |

永遠不碰：事實查核與品質準則（[quality.md](quality.md)）、「無論如何都要發文」、已經發出的內容。

## 三個階段

1. **第一階段（2026-11-28 起，約一週）：只量、不改**。快照、特徵、playbook、週報第四段。週報只補證據、提建議
2. **第二階段：一次試一件事**。每個實驗兩週、一個變數（第一個候選：R2「人名＋職稱：原話」標題），不同天輪流用；開始前使用者同意
3. **第三階段：在核准的選項裡自動調整比例**（像 Duolingo 的做法：表現好的多用、保留一點機會給其他），連續兩週變差自動退回並通知；使用者只核准新的選項

## 檔案

| 檔案 | 內容 |
|---|---|
| `data/learning/views.json` | 每則貼文的快照 `{ platform, item, date, published, type, title, url, snaps: [{ h, v }] }`；只留 60 天 |
| `data/learning/table.json` | 每則貼文的 `views_24h`、`views_72h`、短影音 `features`、`labels`；`compare` 各特徵的中位數；`coverage` 量到多少 |
| `data/learning/labels.json` | 週一週報替每支短影音標的特徵，key＝`日期|zh`／`日期|en` |
| [routine/playbook-shorts.md](../routine/playbook-shorts.md) | 學到的規則、狀態、證據、改動紀錄 |
| [routine/learning-prompt.txt](../routine/learning-prompt.txt) | 週一週報第四段的做法 |

本機測試：`node tool/test_learning.js`。限制：Telegram 的觀看數是頻道網頁上的數字；發出時間沒有時當作台北 08:30。
