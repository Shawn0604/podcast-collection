# 曝光數字（後台「曝光」分頁）

← 回到 [總覽](../README.md)

使用者 2026-11-26：「可能要開始思考曝光的數量了……也要放到後台數據裡面」。每天自動抓一次各平台的觀看次數和追蹤人數，放在後台「曝光」分頁，和新訂閱放在一起看，才知道發文、分享、廣告這些做法有沒有用。

| 檔案 | 做什麼 |
|---|---|
| [tool/reach.js](../tool/reach.js) | 抓數字，寫進 Apps Script（`reachLog`） |
| [.github/workflows/reach.yml](../.github/workflows/reach.yml) | 每天台北 23:30 跑一次；也可以手動跑（勾 `dry` 只印出數字，不寫） |
| [apps-script/Code.gs](../apps-script/Code.gs) | `reachLog`（寫）、`adminReach`（後台讀）；試算表「曝光紀錄」 |
| [functions/admin/api/[[path]].js](../functions/admin/api/%5B%5Bpath%5D%5D.js) | `GET /admin/api/reach`：轉給 `adminReach`。只有數字、沒有讀者資料，所有後台角色都能看 |
| [site/admin/index.html](../site/admin/index.html) | 「曝光」分頁（`renderReach`） |

## 哪些平台、抓什麼

分三個階段接上。第一階段不用開任何權限；後面兩階段要使用者先在平台上開權限。

| 平台 | 抓什麼 | 從哪裡抓 | 狀態 |
|---|---|---|---|
| Telegram 中文頻道、英文頻道 | 每則貼文的觀看數、頻道人數 | 頻道的公開網頁 `https://t.me/s/<頻道>`（不用權杖；一頁 20 則，往前翻到 14 天前，最多 5 頁） | ✅ 第一階段（2026-11-26） |
| LINE 官方帳號 | 好友數（加過好友的累計次數 `followers` 減掉封鎖中的 `blocks`）、那天送出的訊息則數 | `GET /v2/bot/insight/followers`、`GET /v2/bot/insight/message/delivery`（現有的 `LINE_CHANNEL_ACCESS_TOKEN`；LINE 約一天後才算好，抓最近 7 天） | ✅ 第一階段 |
| Threads | 每則貼文的觀看、按讚、回覆、轉發 | Threads Insights API（`/{media-id}/insights`，要 `threads_manage_insights`） | 第二階段：要先開權限 |
| Facebook 粉專 | 每則貼文和短影音的觀看數 | Page Insights（要 `read_insights`；Meta 2025-11 起用 `views` 取代 `impressions`） | 第二階段：要先開權限 |
| Instagram | 每則貼文和 Reels 的觀看數、觸及人數 | Media Insights（要 `instagram_manage_insights`） | 第二階段：要先開權限 |
| 網站 | 每天的訪客數、每期網頁的瀏覽數 | Cloudflare Web Analytics（2026-11-15 起已經在統計，隱私權頁也寫了；見品質準則第 34 條）的 GraphQL API | 第三階段：要一個只能讀數字的權杖 |

**不做的**：

- **LINE 每則訊息的開啟次數**：API 有，但未滿 20 人時一律不給數字（保護隱私），現在的好友數用不到。
- **Email 開信率**：Apple 信箱會自動「開信」，數字不準；而且隱私權頁沒有寫要看開信（品質準則第 34 條）。寄出、送達已經在〈每日紀錄〉。

## 怎麼算

- **觀看數算在發文那天**。發文後幾天數字還會增加，所以每天都重抓最近 14 天的貼文，同一則用同一個 key 蓋掉舊的數字。
- **追蹤人數**：Telegram 是頻道人數，每天記一筆（Telegram 不給過去的數字，從 2026-11-26 開始累積）；LINE 是好友數減掉封鎖，每天一筆。
- **比 7 天前**：拿最新一筆和 7 天前（或更早最接近的一天）比；累積不滿 7 天顯示「—」。
- **從曝光到訂閱**：最近 7 天社群貼文觀看 → 網站訪客（第三階段才有）→ 最近 7 天新訂閱（同〈訂閱人數〉的「最近 7 天加入」）。
- 置頂通知那種系統訊息沒有觀看數，不算。標題用貼文的第二行（第一行是刊頭，日期和類型另外有欄位），超過 120 字截斷。

## 出錯時

- 一個平台抓不到，只寫一筆那天的 `status`（失敗和原因），其他平台照寫；後台「曝光」最上面會出現「上次有平台沒抓到」。
- 每個平台都抓不到（例如 Apps Script 寫不進去）才讓 Action 失敗，GitHub 會寄失敗通知。
- Telegram 的公開網頁改版、或頻道改成私人時，會寫「網頁上找不到貼文也找不到人數」。這時要改 `parseTelegram`；本機 `node tool/reach.js --dry` 可以直接看抓到什麼（不用金鑰）。
- 不急：GitHub 排程常晚幾小時，晚一點跑也一樣，因為每次都重抓最近 14 天。

## 試算表「曝光紀錄」

一列一個 `key`（平台|種類|項目），再寫一次同一個 key 就是更新。

| 欄位 | 內容 |
|---|---|
| `key` | 平台、種類、項目用 `\|` 連起來，例如 `telegram-zh\|post\|24` |
| `date` | 發文日（貼文）或那一天（人數、送出則數、狀態），台北日期 |
| `platform` | `telegram-zh`、`telegram-en`、`line`；之後 `threads`、`facebook`、`instagram`、`site` |
| `kind` | `post`（一則貼文）、`audience`（那天的追蹤人數）、`delivered`（那天送出的訊息則數）、`status`（那天最後一次抓的結果） |
| `item` | 貼文編號；其他種類是日期 |
| `title` | 貼文標題；`status` 失敗時是原因 |
| `url` | 貼文網址 |
| `type` | `post`（圖文）、`video`（短影音） |
| `value` | 觀看數、人數或則數；`status` 是 1（成功）或 0（失敗） |
| `extra` | JSON，例如 LINE 的 `{ followers, blocks }` |
| `updated` | 最後寫入時間 |

## 第二階段：開 Meta 的讀取權限（使用者做，約 10 分鐘）

做完後我會把 Threads、Facebook、Instagram 接上 `tool/reach.js`，不用再動設定。

1. **Threads**：[Meta for Developers](https://developers.facebook.com/apps/) → FiveMinute Daily → 使用案例「存取 Threads API」→ 自訂 → 權限加上 `threads_manage_insights`。再到同一頁的用戶權杖產生器產生新權杖，更新 GitHub secret `THREADS_TOKEN`，並刪掉 `state/threads_token.enc`（它會蓋過 secret，見 [threads.md](threads.md)）。
2. **Facebook、Instagram**：同一個應用程式 → 圖形 API 測試工具，權限勾原本那 5 個（見 [instagram.md](instagram.md)）再加 `read_insights`、`instagram_manage_insights`，產生權杖，更新 secret `FB_USER_TOKEN`，然後 Actions → facebook → `setup`。

應用程式不需要送審：開發模式下，應用程式可以讀自己帳號的數字。

## 第三階段：網站訪客（使用者做，約 3 分鐘）

網站流量統計 2026-11-15 就開了（Cloudflare Web Analytics，不放 Cookie，隱私權頁已寫），數字一直都在 Cloudflare 後台，只是後台讀不到。不用改網站，也不用改隱私權頁，只要一個讀數字的權杖：

1. Cloudflare → 我的設定檔 → API 權杖 → 建立權杖 → 自訂：權限只要「帳戶 → 帳戶分析 → 讀取」（Account Analytics: Read），存成 GitHub secret `CF_ANALYTICS_TOKEN`。
2. 現有的 `CLOUDFLARE_API_TOKEN` 只有 Pages 編輯權限，不要拿它加權限（部署用的權杖權限越少越好）。
