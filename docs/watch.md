# 供應鏈分析：追蹤頻道的新片整理

← 回到 [總覽](../README.md)

使用者 2026-12-20：自己會完整看完的頻道，一發新片就整理。先做硅谷101 和滢洁投資圈（「這兩位我最喜歡」）

使用者 2026-12-23：「我覺得不需要有排程的粉絲團了，排程放在早上五分鐘的網站裡面就好」→ 文章改放 <https://fiveminute.today/supply/>，不再發到粉專「早晨日報」

使用者 2026-12-28：「我不僅只是整理重點，而是去真的深入研究」→ 影片只用來找出該研究的問題，答案另外上網查證，寫成短文。先放後台和網站，「等內容真的穩定了再放到 FB」

## 怎麼運作

1. [watch.yml](../.github/workflows/watch.yml) 每 3 小時跑 [tool/watch.js](../tool/watch.js)
2. 讀 [data/watch/channels.json](../data/watch/channels.json) 每個頻道的 YouTube RSS，找 7 天內、還沒處理過的新片；Shorts 和 3 分鐘以下的跳過
3. 一次只看 1 支（省 Gemini 額度），其他等下次
4. Gemini（`gemini-3.8-flash`，忙線依序換 `gemini-3.5-flash`、`gemini-flash-latest`、`gemini-3.5-flash-lite`，每個重試 3 次）直接看 YouTube 影片，低解析度、每 20 分鐘一段做筆記（10 分鐘約 5.5 萬 token），最多看 2 小時。筆記存 `notes/watch/raw/日期-影片ID.md`，包含「還沒回答的問題」；`state/watch.json` 記 `todo`，後台顯示「查證撰稿中」
5. Claude 雲端排程「供應鏈研究」每天台北 05:00 左右照 [routine/supply-prompt.txt](../routine/supply-prompt.txt) 跑，一次最多一篇：挑一個問題 → 上網查證，記在 `notes/watch/research/日期-影片ID.md` → 寫成 `notes/watch/日期-影片ID.md`。沒有要寫的就直接結束
   - 為什麼不用 Gemini 查：2026-12-28 實測，免費金鑰一般請求會通，加上 `googleSearch` 四個模型都回 429
6. [tool/supply_draft.js](../tool/supply_draft.js) 檢查：字數、標題、一行的長度、沒有小標和列點、不提影片、至少 2 個不同網站的來源、內文每個數字都在查證紀錄裡。沒過就不能排。檢查只看得出格式和數字有沒有出處，看不出文筆和推論對不對
7. 通過的排到**下一個還沒排的早上 07:00（台北）**，一天最多一篇，記在 `state/watch.json` 的 `slot`；重寫的留在原本那天、網址不變。推上 main 時 watch.yml 的 `tell` 私訊 Telegram 全文；筆記放超過 2 天還沒寫成文章會提醒一次
8. 配圖用原影片的 YouTube 封面（maxres → sd → hq，存 `notes/watch/日期-影片ID.jpg`）；抓不到就由頁面直接用 YouTube 的縮圖。`settings.image`：`thumbnail`（預設）、`map`＝邏輯圖（[tool/watch_map.js](../tool/watch_map.js)，使用者：「還是很 AI、一眼就看得出來」，只留給本機試）、`false`＝不存
9. 上線：[tool/supply_pages.js](../tool/supply_pages.js) 在部署網站時把時間到了的文章做成 `/supply/上線日/`，還沒到的不放。誰觸發部署：
   - watch.yml 每次跑完（每 3 小時，另加台北 07:05）執行 `node tool/watch.js due`，拿網站的 `/supply/index.json` 比對上線日和內容指紋，少了或改寫過就觸發 site.yml
   - GitHub 排程常晚 0.5–2 小時；每天 08:15 左右日報的部署會一起帶上，所以最晚大約 08:30 看得到
10. 同一支影片做筆記失敗 3 次就跳過並私訊原因

`state/watch.json` 有 watch.yml 和雲端排程兩邊會改，git 照 `.gitattributes` 用 `node tool/watch.js merge` 逐支影片合併（2026-12-28 第一次試跑時撞到衝突，筆記沒存進去還顯示成功）；要先跑 `git config merge.watch.driver 'node tool/watch.js merge %O %A %B'`，沒跑就是一般的文字合併。watch.yml 推不回 main 會變紅

2026-12-28 以前的文章是 Gemini 照筆記寫的整理版，頁尾寫「未另行查證」；第一行資料有 `"style":"research"` 的才是查證版，頁尾列出資料來源

## 粉專「早晨日報」（停發）

- 2026-12-20 建立，發了 4 篇（12/20–12/23），2026-12-23 起停發；粉專和貼文都留著 <https://www.facebook.com/profile.php?id=61597616767658>
- 權杖還在 `state/morning_token.enc`，只有 facebook.yml 的 `cancel-morning`（取消還沒發出的排程）會用
- 抖音沒有 RSS，所以追的是滢洁投資圈的 YouTube 頻道（內容和抖音相同）

## 加一個頻道

在 `data/watch/channels.json` 加一行 `{ "key", "name", "channel_id" }`，然後手動跑一次 `node tool/watch.js seed`（或等排程：7 天內的舊片會被整理，一次一支）

## 手動

- GitHub → Actions → **watch** → Run workflow：`video` 填影片 ID 重做那一支的筆記，隔天早上的研究排程會重寫（留在原本那天、網址不變，寫好之前舊的照樣在）；`dry`＝yes 只印筆記
- 本機：`DRY=1 node tool/watch.js video 影片ID`

## 設定與後台

上線時間、一天幾篇、字數、多久找一次新片都在 data/watch/channels.json 的 `settings`，tool/watch.js 讀這一份；後台頁首切到「供應鏈分析」看排程、文章、追蹤頻道和設定（見 docs/admin.md〈供應鏈分析〉），老闆 App 的〈供應鏈分析〉讀同一份資料。

## 補舊片（2026-12-20）

使用者：「如果沒事，可以分析滢洁投資圈之前的」。data/watch/channels.json 的 `backlog` 列要補的舊片（先挑 AI、科技題目：11/28、11/14、11/07、10/25；信託、稅務、保險這類和供應鏈、科技無關的不補）。tool/watch.js 只在這次沒有新片、下一個空的上線日是明天、台北 `backlog_after_hour`（18）點以後才補一支，所以新片永遠優先，也不和早上五分鐘白天的 Gemini 用量搶。後台〈追蹤頻道〉顯示「排隊補寫」
