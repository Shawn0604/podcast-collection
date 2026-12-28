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
| 採用 | 照做 | 寫稿實驗結果有效時自動改（2026-11-28 起，見 [growth-system.md](growth-system.md)） |
| 測試中 | 照實驗指示 | 一次一條，自動開始或使用者按開始執行；使用者可以按停止 |
| 觀察中 | 只參考 | 週報可以新增、補證據 |
| 不採用 | 不要這樣寫、不再提 | 實驗結果沒差或變差時自動改 |

永遠不碰：事實查核與品質準則（[quality.md](quality.md)）、「無論如何都要發文」、已經發出的內容。

## 調整週期（預設，使用者 2026-11-28）

使用者要有一個固定的自動調整週期，寫在 [routine/playbook-shorts.md](../routine/playbook-shorts.md)〈調整週期〉，週報照它走：每週評估一次（不每天調：一天只有一支，每天調只會追雜訊）；一個實驗 14 天；每組至少 5 支有 24 小時數字才判斷，不到就延長、最多 4 週；同平台同語言的中位數差 20% 以上才算有差，而且訂閱不能變少；第三階段每週一調一次比例、每次最多 20 個百分點、每個選項至少保留 20%；新規則連續 2 週比之前 4 週低 20% 以上自動退回；每月第一個週一回顧。改週期＝改那張表（使用者同意）。

## 一鍵同意（2026-11-28，同一天改成經過成長計畫，不再產生新的建議；見 [growth-system.md](growth-system.md)）

使用者：沒有對話連結的話，手機上不方便點頭，循環會卡在「只分析、不改」。所以：

```
週一週報（routine/learning-prompt.txt）→ 建議寫進 data/learning/proposals.json（一週最多 2 條，只改某一條規則的狀態）
  → health.yml 私訊週報後，每條建議一則訊息，附「✅ 同意」「❌ 不要」
  → 使用者按 → functions/telegram/webhook.js 觸發 approve.yml
  → tool/approve_rule.js：狀態從 from 改成 to（from 要和現在一樣），測試中寫進〈進行中的實驗〉，記進〈改動紀錄〉→ 推上 main → 私訊結果
  → 隔天寫稿就照新規則
```

安全：只套用建議裡寫好的那一件事；同一條按兩次、狀態已經被改過、規則不存在都不會改；不改程式、不寄信、不發文。不用開 Claude 對話，也不花 Claude 額度。也可以在週報的 Claude 對話裡說「同意」，或手動執行 approve.yml。

## 三個階段

1. **第一階段（2026-11-28 起，約一週）：只量、不改**。快照、特徵、playbook、週報第四段。週報只補證據、提建議
2. **第二階段：一次試一件事**。每個實驗兩週、一個變數（第一個候選：R2「人名＋職稱：原話」標題），不同天輪流用；開始前使用者同意
3. **第三階段：在核准的選項裡自動調整比例**（像 Duolingo 的做法：表現好的多用、保留一點機會給其他），連續兩週變差自動退回並通知；使用者只核准新的選項

## 研究員（2026-12-27）

使用者：「你直接在後台加入一個"研究員"吧」，同一天看過第一版：「你應該要以怎麼真的有用 真的讓流量變好來簡化才對」。後台〈影片品質 › 研究員〉，程式 [tool/researcher.js](../tool/researcher.js)，部署時算進 `bot.json`。**只回報，不改寫稿規則、不改發片、不接自動實驗。** 頁面只有三塊：結論（發法改動前後）、接下來做什麼、依據（收起來）。

- **發法改動有沒有變好**（README 待驗證 54）：12/21 起一天 6 支、隔 3–4 小時（12/29 起加台北 0 點，一天 7 支），和改之前的 12/16–12/20 比（比哪幾天是改動當下定的）。看沒被推出去的比例（不到 30 次）、一般一支的觀看、每天觀看（扣掉爆款）。以天為單位檢定，同一天的影片會互相影響；兩個都變好、p 小於 0.05 才寫「有效」，不然寫「有變好，還不確定」。12/21 同時改成題目不重複，分不出是哪一個的功勞
- 12/27 查過、分不出差別的（FB 中文 149 支）：題目講不講台灣、有沒有「新高」「N 年來」這種字、同一個主角 72 小時內講過、開頭接不接前文、完整版或短片。唯一有關的是發片密度：前 24 小時已經發 8 支以上的，51% 沒被推出去，不到 8 支的是 19%（保留日期順序的位移檢定 p 0.013）
- 爆款＝Facebook 觀看 5,000 次以上（中文影片，2026-12-02 起、滿一天）。2,029 到 6,922 次之間一支都沒有，門檻往上往下調都不影響誰是爆款
- 爆之前看不看得出來：看完率、讚會跟著推送一起變，所以只拿「還沒爆之前」的第一筆數字比，不用最後的數字倒推
- 比的是 30 秒以內的短片、發出 6 小時內的第一筆、那時候還沒到 5,000 次。最後不到 30 次的不比：平台幾乎沒推是另一個問題，放進去每小時觀看會看起來有差（p 0.011，拿掉後 0.071）
- 兩邊各滿 5 支才比；用名次做隨機重排檢定，p 小於 0.05 除以項數（5 項）才寫「看得出差別」，介於中間寫「有跡象，還不確定」。看不出差別不等於沒有關係，也可能是支數太少
- 論文清單在 [research/papers.json](../research/papers.json)，只放讀過原文的，每一篇都寫不能直接套用的地方

## 檔案

| 檔案 | 內容 |
|---|---|
| `data/learning/views.json` | 每則貼文的快照 `{ platform, item, date, published, type, title, url, snaps: [{ h, v }] }`；`audience`（2026-12-04）：各平台每天的追蹤人數 `{ facebook: { 日期: 人數 } }`（reach.js 的 audience 列，23:30 那次記）；都只留 60 天 |
| `data/learning/table.json` | 每則貼文的 `views_24h`、`views_72h`、短影音 `features`、`labels`、`watch`（2026-12-02：平均看幾秒、看完 %、IG 前 3 秒滑走；2026-12-04 起 FB 影片多 `ret` 留存曲線，每個點還剩幾 %，平均分在 `len_s` 上）；`fb`（2026-12-03：Facebook 看到的人 `reach`、看了影片後追蹤 `follows`、每千人追蹤 `per1k`，看到的人不到 100 不算）；`compare` 各特徵的觀看中位數、看完 % 中位數（`median_pct`）和每千人追蹤中位數（`median_per1k`）；`follow_rate` 最近 7、14 天 FB 短影音的每千人追蹤（合計除合計，key `7d|zh|all`、`main`、`clip`；**2026-12-03 起的主指標**）；`followers`（2026-12-04）：各平台追蹤人數 `{ latest, date, d1 比前一天, d7 比 7 天前, d28, series 最近 30 天 }`，`followers.facebook` 是成長清單的北極星；`coverage` 量到多少 |
| `data/learning/early.json` | 每支影片剛發出時的數字（2026-12-27，每次抓完都記）：`{ platform, date, published, title, url, len, clip, early: [{ h, v, pct, reach, follows, likes, comments, shares }], last }`；`early` 是發出 24 小時內每次抓到的，`last` 是最近一次；平台沒給的欄位不寫，不當成 0；不刪舊的。12/27 以前的從 `views.json` 的歷史補進來，沒有讚、留言、分享 |
| `data/learning/labels.json` | 週一週報替每支短影音標的特徵，key＝`日期|zh`／`日期|en` |
| [routine/playbook-shorts.md](../routine/playbook-shorts.md) | 學到的規則、狀態、證據、改動紀錄 |
| [research/experiments.json](../research/experiments.json)、[docs/experiments.md](experiments.md) | 2026-12-05 起的自動實驗：每天兩支一 A 一 B，[tool/experiments.js](../tool/experiments.js) 每晚自動決定、自動套用（取代週一才判斷、14 天才結束的寫稿實驗） |
| [routine/short-logic.md](../routine/short-logic.md) | 核心出片邏輯（2026-12-04，同類成功影片統計；2026-12-05 同類改成「90 秒內、畫面＋配音」並重驗）；self_review 的 gates、open 拿來對照自己的追蹤，14 天後修正 |
| [research/logic-rules.json](../research/logic-rules.json)、`data/research/logic-check.json` | 每週一自動重算出片邏輯（[tool/logic_check.js](../tool/logic_check.js)）：每條規則怎麼量、同類基準；這週的結果；同類和我們自己的資料都同意才由週報第一段照 [routine/logic-check-prompt.txt](../routine/logic-check-prompt.txt) 直接改（記在 short-logic.md〈修改紀錄〉），不一致的排進 A/B 實驗（[experiments.md](experiments.md)） |
| [routine/learning-prompt.txt](../routine/learning-prompt.txt) | 週一週報第四段的做法 |

本機測試：`node tool/test_learning.js`、`node tool/test_researcher.js`。限制：Telegram 的觀看數是頻道網頁上的數字；發出時間沒有時當作台北 08:30。
