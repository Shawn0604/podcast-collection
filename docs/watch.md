# 追蹤頻道的新片整理

← 回到 [總覽](../README.md)

使用者 2026-12-20：自己會完整看完的頻道，一發新片就整理成 FB 圖文。先做硅谷101 和滢洁投資圈（「這兩位我最喜歡」）

## 怎麼運作

1. [watch.yml](../.github/workflows/watch.yml) 每 3 小時跑 [tool/watch.js](../tool/watch.js)
2. 讀 [data/watch/channels.json](../data/watch/channels.json) 每個頻道的 YouTube RSS，找 7 天內、還沒處理過的新片；Shorts 和 3 分鐘以下的跳過
3. 一次只整理 1 支（省 Gemini 額度），其他等下次
4. Gemini（`gemini-3.8-flash`，忙線依序換 `gemini-3.5-flash`、`gemini-flash-latest`、`gemini-3.5-flash-lite`，每個重試 3 次）直接看 YouTube 影片，低解析度、每 20 分鐘一段做筆記（10 分鐘約 5.5 萬 token），最多看 2 小時
5. 用筆記寫一篇有故事性的貼文（使用者 2026-12-20：列點版「還不錯，但缺少故事性」，要有溫度、邏輯嚴密）：先抓整支影片在回答的一個問題，【】直述句標題（不用問句）、反差畫面開場、3–4 個 ◆ 小標像章節、每段第一句接住上一段的疑問、結尾回到開頭的問題；每段 80 字內、段落間空一行，只用筆記裡的事實（不自己補對台灣的影響）。`storyIssues` 檢查小標數、段落長度、列點、問句標題，不合格就把問題丟回去重寫一次。第三人稱、阿拉伯數字、不用 emoji／hashtag，大陸用語換台灣用語，經 `tool/no_period.js` 拿掉句號，最後加「資料來源：頻道〈標題〉＋連結」
5b. 再叫一次 Gemini（JSON）從筆記抽一條 3–4 步的因果鏈，`tool/watch_map.js` 畫成 1080×1350 PNG，樣式是報紙圖解（使用者同一天：「圖不要這麼像 AI」→ 不用卡片、編號方塊、黑底條；刊頭細線、大標、左欄硃砂大數字、右欄結論與證據、細線分隔），早晨日報米白／墨黑／硃砂，Chrome＋`tool/explainer` 的 playwright-core 截圖），存 `notes/watch/日期-影片ID.png`（使用者同一天：「筆記不一定只能寫字，換成邏輯圖，讓大家真的能快速理解」→ 選了圖文貼文）。畫不出來就只發文字。**2026-12-20 晚改成配影片封面**（使用者：邏輯圖「還是很 AI、一眼就看得出來」→ 選「用影片本身的畫面」）：channels.json `settings.image`＝`thumbnail`（預設）抓原影片的 YouTube 封面（maxres → sd → hq，存 `notes/watch/日期-影片ID.jpg`），`map`＝邏輯圖，`false`＝只發文字
6. 存成 `notes/watch/日期-影片ID.md`；有早晨日報的粉專權杖（`state/morning_token.enc`）就用 FB 的排程發文排到**下一個還沒排的早上 07:00（台北）**，一天最多一篇；有圖就用 `/photos` 上傳圖、文字當說明（圖上傳失敗自動退回 `/feed` 純文字）（`published=false`＋`scheduled_publish_time`，時間由 FB 控制，不靠 GitHub 排程）；私訊 Telegram 告訴使用者排在哪天、先傳邏輯圖再附全文；記錄在 `state/watch.json`（`slot`、`post`、`image`、`map`）
7. 同一支失敗 3 次就跳過並私訊原因

## 現在的狀態

- 粉專「早晨日報」<https://www.facebook.com/profile.php?id=61597616767658>（2026-12-20 建立；頭像、封面、簡介同一天設定，設計在 handoff 的 `早晨日報_品牌設計_2026-12-20/定稿/`）
- 權杖：GitHub secret `FB_USER_TOKEN` 換成授權時有勾早晨日報的短期用戶權杖 → Actions **facebook** 跑 `setup-morning` → 加密存到 `state/morning_token.enc`。沒有這個檔時只私訊草稿
- 抖音沒有 RSS，所以追的是滢洁投資圈的 YouTube 頻道（內容和抖音相同）

## 加一個頻道

在 `data/watch/channels.json` 加一行 `{ "key", "name", "channel_id" }`，然後手動跑一次 `node tool/watch.js seed`（或等排程：7 天內的舊片會被整理，一次一支）

## 手動

- GitHub → Actions → **watch** → Run workflow：`video` 填影片 ID 重做那一支（那支已排程、還沒發出的話，新稿寫好後刪掉舊排程、排回原本那天；新稿失敗就保留舊的）；`dry`＝yes 只印草稿
- 本機：`DRY=1 node tool/watch.js video 影片ID`

## 設定與後台（2026-12-20）

發文時間、一天幾篇、字數、多久找一次新片都在 data/watch/channels.json 的 `settings`，tool/watch.js 讀這一份；後台頁首切到「早晨日報」看排程、貼文、追蹤頻道和設定（見 docs/admin.md〈早晨日報〉）。排程只用 state/morning_token.enc 的權杖（`loadStored`），解不開就只私訊草稿，不會退回早上五分鐘的權杖。

## 補舊片（2026-12-20）

使用者：「如果沒事，可以分析滢洁投資圈之前的」。data/watch/channels.json 的 `backlog` 列要補的舊片（先挑 AI、科技題目：11/28、11/14、11/07、10/25；信託、稅務、保險這類和粉專定位不合的不補）。tool/watch.js 只在這次沒有新片、下一個空的發文日是明天、台北 `backlog_after_hour`（18）點以後才補一支，所以新片永遠優先，也不和早上五分鐘白天的 Gemini 用量搶。後台〈追蹤頻道〉顯示「排隊補發」
