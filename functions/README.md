# Cloudflare Pages Functions

← 回到 [總覽](../README.md)

這個資料夾會跟著網站一起部署（[site.yml](../.github/workflows/site.yml) 執行 `wrangler pages deploy` 時，從 repo 根目錄讀 `functions/`）。檔案路徑就是網址：

| 檔案 | 網址 | 做什麼 |
|---|---|---|
| [line/webhook.js](line/webhook.js) | `https://fiveminute.today/line/webhook` | 接收 LINE 官方帳號的事件：驗證 `X-Line-Signature`，再呼叫 Apps Script 處理加好友、綁定、取消、設定、登入、換語言（English／中文），用讀者的語言回覆，並接上對應語言的圖文選單 |
| [api.js](api.js) | `https://fiveminute.today/api` | 網站 API 轉送（2026-12-14）：網站的訂閱、設定、登入先呼叫這裡，原封不動轉給 Apps Script（大陸連不到 `script.google.com`）；這裡連不上時網站再直接呼叫 Apps Script |
| [ev.js](ev.js) | `https://fiveminute.today/ev` | 訂閱每一步的匿名計數（2026-12-03）：網站的訂閱框送來「看到訂閱框、按 LINE／Email／Google／Telegram、訂閱成功」，檢查格式後用 `SEND_API_KEY` 轉給 Apps Script `evLog`；只記次數，不記 Email、不記是誰 |
| [go/line.js](go/line.js) | `https://fiveminute.today/go/line?src=…` | 加 LINE 好友的短連結（2026-12-03）：FB 留言用它，點了直接打開 LINE 的加好友畫面（加好友就完成訂閱），中間記一次「點了加 LINE」（`evLog` 事件 `go_line`） |
| [video/[file].js](video/[file].js) | `https://fiveminute.today/video/日期.mp4` | LINE 影片卡的影片（2026-12-27）：把 fiveminute-shorts.pages.dev 的影片照要求分段給（206），iPhone 才播得了；只接受 `日期.mp4`、`日期-b.mp4` |
| [mail/wave.js](mail/wave.js) | `https://fiveminute.today/mail/wave` | 分時段寄送：Apps Script 每小時的 waveTick 在倫敦早上 8 點、紐約早上 7 點呼叫（帶 `SEND_API_KEY`），這裡觸發 `mail.yml`（wave=europe／americas）；紐約早上 8 點的 `wave=short-en` 觸發 `short.yml` 發英文短影音；墨爾本 07:50–08:50 之間的 `wave=boss` 觸發 `boss_mail.yml`，等到 9:00 整寄早上的信；台北 18:03、19:00 以後的 `wave=film`（Apps Script 每 15 分鐘的 commentTick 叫）觸發 `watch.yml`，把早晨日報的動畫傳到 YouTube |
| [health/tick.js](health/tick.js) | `https://fiveminute.today/health/tick` | 值班助理：Apps Script 每小時的 healthTick 呼叫（帶 `SEND_API_KEY` 和上次的記憶），用後台同一套規則（`site/admin/rules.js`）檢查今天的每一項；能自己修的就修（補寄、重發社群、重跑短影音、重新部署），其他的叫醒 Claude 的值班助理 routine，Telegram 私訊使用者。見 [docs/admin.md](../docs/admin.md)〈值班助理〉。每天墨爾本 9 點後觸發一次 `project.yml`（日曆專案今天輪到誰） |
| [comments/tick.js](comments/tick.js) | `https://fiveminute.today/comments/tick` | 留言回覆：Apps Script 每 15 分鐘的 commentTick 呼叫（帶 `SEND_API_KEY` 和上次的記憶），讀 Facebook 粉專最近 7 天的新留言，每則附 Gemini 寫的建議回覆私訊使用者（Telegram 卡片，按「✅ 送出」或直接回覆卡片才用粉專身分回覆，按鈕在 telegram/webhook.js）。邏輯在 `lib/comment_reply.mjs`。見 [docs/admin.md](../docs/admin.md)〈留言回覆〉 |
| [telegram/webhook.js](telegram/webhook.js) | `https://fiveminute.today/telegram/webhook` | 值班助理 bot 的選單：使用者私訊 bot 按 8 個固定按鈕（助理狀況、昨天日報、數據統計、短影音成效、研究分析、讀者留言、學習進度、最新週報）或打指令就回覆；只理使用者本人，驗證 Telegram 的 secret_token（`lib/tg_secret.mjs`）。內容在 `lib/bot_views.mjs`。見 [docs/admin.md](../docs/admin.md)〈值班助理〉。日曆專案的卡片（`pj:…`，`lib/project_cards.mjs`）按了觸發 `project.yml`，「要改」是直接回覆卡片 |
| [u.js](u.js) | `https://fiveminute.today/u?t=…` | 一鍵退訂：信件標頭的 One-Click 退訂（POST）直接取消訂閱；直接點開（GET）轉到設定頁 |
| [_middleware.js](_middleware.js) | 所有網址 | 舊網址 `fiveminute-5hu.pages.dev` 和 `www.fiveminute.today` 301 轉到 `fiveminute.today`（路徑與參數照帶），只有 `/line/` 不轉 |
| [admin/api/[[path]].js](admin/api/[[path]].js) | `https://fiveminute.today/admin/api/…` | 後台 API：自己驗 Cloudflare Access 簽章，再帶 `SEND_API_KEY` 呼叫 Apps Script；寄信按鈕用 `MAIL_DISPATCH_TOKEN` 觸發 `mail.yml` |
| [admin/api/home.js](admin/api/home.js) | `https://fiveminute.today/admin/api/home` | 後台首頁待辦的「重跑」「收起來」（2026-12-25）：要做什麼由 `site/admin/rules.js` 的 `fixFor` 決定，和值班助理同一套；身分沿用 `[[path]].js` |
| [admin/api/boss.js](admin/api/boss.js) | `https://fiveminute.today/admin/api/boss` | 〈總覽〉自己按過的選擇（勵志讀過、求職放掉、追過了）存進求職試算表的 Apps Script，手機電腦同步；只有擁有者，身分沿用上面那支 |

每個端點的方法、參數、回應與狀態碼：[docs/api.md](../docs/api.md#二cloudflare-pages-functions)。

需要的 Cloudflare Pages secrets：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`、`MAIL_DISPATCH_TOKEN`（後台另有 `ACCESS_TEAM`、`ACCESS_AUD`）。不用手動設，site.yml 每次部署時從 GitHub secrets 寫入。

卡片版面在 [../lib/line_card.mjs](../lib/line_card.mjs)、英文圖文選單接上的方式在 [../lib/line_menu.mjs](../lib/line_menu.mjs)（webhook 和每天寄信共用）。完整說明見 [docs/line.md](../docs/line.md)。

本機測試：把 `webhook.js` 複製成 `.mjs`，用假的 `fetch` 和自己算的簽章呼叫 `onRequestPost`（Node 22 內建 `crypto.subtle`、`Request`）。
