# 供應鏈分析：追蹤頻道的新片整理

← 回到 [總覽](../README.md)

使用者 2026-12-20：自己會完整看完的頻道，一發新片就整理。先做硅谷101 和滢洁投資圈（「這兩位我最喜歡」）

使用者 2026-12-23：「我覺得不需要有排程的粉絲團了，排程放在早上五分鐘的網站裡面就好」→ 文章改放 <https://fiveminute.today/supply/>，不再發到粉專「早晨日報」

## 怎麼運作

1. [watch.yml](../.github/workflows/watch.yml) 每 3 小時跑 [tool/watch.js](../tool/watch.js)
2. 讀 [data/watch/channels.json](../data/watch/channels.json) 每個頻道的 YouTube RSS，找 7 天內、還沒處理過的新片；Shorts 和 3 分鐘以下的跳過
3. 一次只整理 1 支（省 Gemini 額度），其他等下次
4. Gemini（`gemini-3.8-flash`，忙線依序換 `gemini-3.5-flash`、`gemini-flash-latest`、`gemini-3.5-flash-lite`，每個重試 3 次）直接看 YouTube 影片，低解析度、每 20 分鐘一段做筆記（10 分鐘約 5.5 萬 token），最多看 2 小時
5. 用筆記寫一篇有故事性的文章（使用者 2026-12-20：列點版「還不錯，但缺少故事性」，要有溫度、邏輯嚴密）：先抓整支影片在回答的一個問題，【】直述句標題（不用問句）、反差畫面開場、3–4 個 ◆ 小標像章節、每段第一句接住上一段的疑問、結尾回到開頭的問題；每段 80 字內、段落間空一行，只用筆記裡的事實（不自己補對台灣的影響）。`storyIssues` 檢查小標數、段落長度、列點、問句標題，不合格就把問題丟回去重寫一次。第三人稱、阿拉伯數字、不用 emoji／hashtag，大陸用語換台灣用語，經 `tool/no_period.js` 拿掉句號，最後加「資料來源：頻道〈標題〉＋連結」
6. 配圖用原影片的 YouTube 封面（maxres → sd → hq，存 `notes/watch/日期-影片ID.jpg`）；抓不到就由頁面直接用 YouTube 的縮圖。`settings.image`：`thumbnail`（預設）、`map`＝邏輯圖（[tool/watch_map.js](../tool/watch_map.js)，粉專時期試過，使用者：「還是很 AI、一眼就看得出來」，只留給本機試）、`false`＝不存
7. 存成 `notes/watch/日期-影片ID.md`，排到**下一個還沒排的早上 07:00（台北）**，一天最多一篇，記在 `state/watch.json` 的 `slot`；私訊 Telegram 告訴使用者哪天上線、網址、全文
8. 上線：[tool/supply_pages.js](../tool/supply_pages.js) 在部署網站時把時間到了的文章做成 `/supply/上線日/`，還沒到的不放。誰觸發部署：
   - watch.yml 每次跑完（每 3 小時，另加台北 07:05）執行 `node tool/watch.js due`，拿網站的 `/supply/index.json` 比對上線日和內容指紋，少了或改寫過就觸發 site.yml
   - GitHub 排程常晚 0.5–2 小時；每天 08:15 左右日報的部署會一起帶上，所以最晚大約 08:30 看得到
9. 同一支失敗 3 次就跳過並私訊原因

## 粉專「早晨日報」（停發）

- 2026-12-20 建立，發了 4 篇（12/20–12/23），2026-12-23 起停發；粉專和貼文都留著 <https://www.facebook.com/profile.php?id=61597616767658>
- 權杖還在 `state/morning_token.enc`，只有 facebook.yml 的 `cancel-morning`（取消還沒發出的排程）會用
- 抖音沒有 RSS，所以追的是滢洁投資圈的 YouTube 頻道（內容和抖音相同）

## 加一個頻道

在 `data/watch/channels.json` 加一行 `{ "key", "name", "channel_id" }`，然後手動跑一次 `node tool/watch.js seed`（或等排程：7 天內的舊片會被整理，一次一支）

## 手動

- GitHub → Actions → **watch** → Run workflow：`video` 填影片 ID 重做那一支（排過的留在原本那天、網址不變，已上線的幾分鐘後更新；新稿失敗就保留舊的）；`dry`＝yes 只印草稿
- 本機：`DRY=1 node tool/watch.js video 影片ID`

## 設定與後台

上線時間、一天幾篇、字數、多久找一次新片都在 data/watch/channels.json 的 `settings`，tool/watch.js 讀這一份；後台頁首切到「供應鏈分析」看排程、文章、追蹤頻道和設定（見 docs/admin.md〈供應鏈分析〉），老闆 App 的〈供應鏈分析〉讀同一份資料。

## 補舊片（2026-12-20）

使用者：「如果沒事，可以分析滢洁投資圈之前的」。data/watch/channels.json 的 `backlog` 列要補的舊片（先挑 AI、科技題目：11/28、11/14、11/07、10/25；信託、稅務、保險這類和供應鏈、科技無關的不補）。tool/watch.js 只在這次沒有新片、下一個空的上線日是明天、台北 `backlog_after_hour`（18）點以後才補一支，所以新片永遠優先，也不和早上五分鐘白天的 Gemini 用量搶。後台〈追蹤頻道〉顯示「排隊補寫」
