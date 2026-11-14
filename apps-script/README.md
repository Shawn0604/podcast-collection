# Apps Script：訂閱者資料 API

← 回到 [總覽](../README.md)

這個資料夾是 **fiveminute.brief@gmail.com** 帳號的 Apps Script 專案「早上五分鐘」（scriptId `1MJg79rGwnCoiehbW7ZVIFzboGwligxAJNd8FypndvMhbWtARwLl-cCoI`）。它負責：

- **訂閱者名單**：存在同帳號雲端硬碟的試算表「早上五分鐘 訂閱者」
- **JSON API**（`doPost`）：給網站、寄信的 GitHub Action、LINE webhook、後台讀寫資料
- **個人版、登入號碼、寄送紀錄、後台資料**：見下面的 API 表
- **確認信、歡迎信、登入連結信**：用 Gmail API 寄（每天的信不在這裡寄，見 [docs/email.md](../docs/email.md)）

畫面全部由網站（[site/index.html](../site/index.html)）自己畫，這裡只回傳資料。

**自動部署**：main 上的 `apps-script/` 一改，[apps-script.yml](../.github/workflows/apps-script.yml) 就用 clasp 上傳並更新正式部署（`/exec` 網址不變），不用手動複製貼上。授權在 repo secret `CLASPRC_JSON`；失效時的處理寫在那個 workflow 檔的開頭。**不要在 Apps Script 編輯器裡直接改程式**，下次自動部署會蓋掉。

```mermaid
flowchart LR
    W["網站 index.html"] -->|"page、subscribe、manageLink、savePrefs、<br/>unsubscribe、lineOff、lineAddEmail、comment、<br/>myIssue、loginStart、loginPoll"| D["doPost"]
    M["mail.yml<br/>send_mail.js"] -->|"key＋subscribers、sent、<br/>putIssue、runLog"| D
    L["LINE webhook<br/>（Cloudflare）"] -->|"key＋lineFollow、lineBind、lineUnbind、<br/>lineManage、lineLogin（附名稱、大頭貼）"| D
    A["後台 API<br/>（Cloudflare）"] -->|"key＋adminOverview、adminList、<br/>adminDetail、adminAction、<br/>adminFeedback、adminMenu、adminLog"| D
    D <--> SH[("訂閱者試算表")]
    D -->|"確認信、歡迎信"| GM["Gmail API"]
```

## API（`doPost`）

請求是 POST，內文是 JSON（網站用 `Content-Type: text/plain`，避免跨網域預檢），回傳 JSON。

**公開的**（網站呼叫，用 token、閱讀碼或 session 辨識）：

| `api` | 參數 | 做什麼 |
|---|---|---|
| `page` | `t` 或 `confirm`，評分時加 `rate`、`d` | 回傳畫面狀態：`mode`（signup／invalid／confirmed／rated／manage）、email、keys、status、推薦碼與人數、`line`、`lineCode`（綁定碼）、`lineOnly`、`lineName`、`linePic`、`view`（閱讀碼）。`confirm` 會把 pending 改成 active、寄歡迎信，帶 LINE 的會停掉同一個 LINE 的「只用 LINE」那筆；`rate` 會記評分。只帶 `t` 是唯讀的 |
| `subscribe` | `email`、`keys`、`wish`、`ref` | 新信箱：建立 pending 並寄確認信。**已訂閱**：不透露，只寄修改連結；勾選和現在不同時，連結帶 `&k=新勾選`，打開會先套好、按儲存才生效。同一信箱 10 分鐘內不重寄確認信 |
| `manageLink` | `email` | 網站「登入」頁的 Email 登入：有這個訂閱者就寄登入連結；不論有沒有都回同一句話；同一信箱 10 分鐘一次 |
| `savePrefs` | `token`、`keys`、`wish` | 更新勾選；原本已退訂的恢復成 active |
| `unsubscribe` | `token` | `status = unsubscribed`（只用 LINE 的人回「在 LINE 傳『訂閱』就能恢復」） |
| `lineOff` | `token` | 關掉 LINE 通知（只用 LINE 的人等於取消訂閱） |
| `lineAddEmail` | `token`（LINE 讀者的）、`email`、`keys` | LINE 讀者加上 Email：建立帶這個 LINE userId 的 pending 列並寄確認信；那個 Email 已在訂閱中就只寄設定連結給信箱本人 |
| `myIssue` | `v`（閱讀碼）、`d` | 個人版 HTML（網站 `/issues/日期/?v=` 顯示用）；沒有就回 `ok:false`，網站改顯示共用版 |
| `loginStart` | `mode`（`subscribe` 或空） | 6 位數登入號碼＋32 碼 session（CacheService 10 分鐘） |
| `loginPoll` | `session` | 還在等：`pending`；LINE 那邊確認了：回 token（只給一次）；過期：`expired` |
| `comment` | `token`、`date`、`text` | 評分後的一句意見 |
| `issue`、`archive` | `date` | 舊網頁版的備援：從 GitHub 讀某一期／列出各期 |

**要帶 `key` 的**（`key` 要等於指令碼屬性 `SEND_API_KEY`）：

| `api` | 誰呼叫 | 做什麼 |
|---|---|---|
| `subscribers` | send_mail.js | 有效訂閱者：email、keys、token、last_sent、ref、line |
| `sent` | send_mail.js | 把一批 email 的 `last_sent` 設成 `date` |
| `putIssue` | send_mail.js | 存這個人這一期的個人版（`token`、`date`、`html`），回傳閱讀碼 `v` |
| `runLog` | send_mail.js | 寫一筆寄送紀錄（見 [docs/admin.md](../docs/admin.md)） |
| `lineFollow` | LINE webhook | 加好友＝用 LINE 訂閱：建立或恢復 `line:<userId>` 這筆；已用 Email 綁定的人不另建 |
| `lineBind` | LINE webhook | 綁定碼對到訂閱者 → `line` 欄寫入 userId；同一個 LINE 的「只用 LINE」那筆停掉 |
| `lineUnbind` | LINE webhook | 封鎖或傳「取消」：Email 訂閱者清掉 `line`；只用 LINE 的人取消訂閱 |
| `lineManage` | LINE webhook | 「我的設定」「今天這期」：回傳設定頁網址、Email、閱讀碼 `view` |
| `lineLogin` | LINE webhook | 讀者傳了 6 位數號碼：把他的 token 交給等待中的 session；沒有訂閱就建立（訂閱框來的會恢復停掉的） |
| `adminOverview`、`adminList`、`adminDetail`、`adminAction` | 後台 API | 見 [docs/admin.md](../docs/admin.md)。只用閱讀碼，不回傳 token |

LINE webhook 的呼叫會附上 `profile`（顯示名稱、大頭貼），`doPost` 處理完那個 API 後用 `saveLineProfile` 寫進同一個 LINE userId 的所有列。

## 試算表

**「訂閱者」分頁欄位**：

| 欄位 | 內容 |
|---|---|
| `email` | 小寫 Email；只用 LINE 訂閱的人是 `line:<LINE userId>` |
| `sections` | 勾選的項目 key，逗號分隔（見 `site/menu.json`） |
| `token` | 隨機字串，設定頁連結 `/?t=token` 用；也是網站「認得你」時存在瀏覽器的那組 |
| `status` | `pending`（還沒確認）／`active`／`unsubscribed` |
| `created`、`updated` | 時間 |
| `last_sent` | 最後一次寄出的那期日期（YYYY-MM-DD），避免重複寄 |
| `ref` | 這個人的 8 碼推薦碼 |
| `referred_by` | 用誰的推薦碼訂閱的 |
| `line` | 綁定的 LINE userId（`U` 開頭） |
| `line_name`、`line_pic` | LINE 顯示名稱、大頭貼網址（webhook 每次互動時更新） |
| `lang` | 讀者的語言：空白＝中文、`en`＝英文（Email、LINE、選單、回覆都照它） |
| `tz` | 網站偵測到的時區（例如 `America/New_York`） |
| `wave` | 寄送時段：空白＝亞洲、`europe`、`americas`（設定頁可改） |

新增欄位時，第一列的欄名會由程式自己補上（`ensureHeader`）。

其他分頁：

| 分頁 | 欄位 | 誰寫 |
|---|---|---|
| 評分 | time、date、email、rating、comment | 讀者在信末評分、留言 |
| 想追 | time、email、wish | 讀者希望新增的項目 |
| 個人版 | key（`閱讀碼\|日期`）、updated、html（每格 4 萬字切開、前面加 `~` 避免被當成公式） | `putIssue`；只留 60 天 |
| 寄送紀錄 | time、date、mode、total、sent、line、personal_fail、errors | `runLog`（send_mail.js 每次寄完） |
| 後台紀錄 | time、who、action、target、note | 後台每個動作；刪除只留閱讀碼 |

```mermaid
stateDiagram-v2
    [*] --> pending: 網站送出 Email
    [*] --> active: 加 LINE 好友、或從訂閱框傳 6 位數號碼
    pending --> active: 點確認信連結
    active --> active: 修改勾選、綁定或關掉 LINE、加上 Email
    active --> unsubscribed: 取消訂閱、（只用 LINE 的人）封鎖或傳「取消」、後台停用
    unsubscribed --> active: 重新勾選並儲存、重新加好友、訂閱框傳號碼、後台恢復
    active --> [*]: 後台「刪除所有資料」
    unsubscribed --> [*]: 後台「刪除所有資料」
```

## 設定值

| 位置 | 名稱 | 值 |
|---|---|---|
| `Code.gs` 常數 | `ADMIN` | `shawn901011@gmail.com`：失敗通知與測試信的收件人，`setup` 也會把它加成訂閱者 |
| | `PUBLIC_URL` | `https://fiveminute.today`：信裡連結用的網址 |
| | `SECTIONS` | 「每天精選」的區塊；要和 `site/menu.json` 的 core、`routine/prompt.txt` 第 3 節一致 |
| | `COLS` | 試算表欄位順序 |
| 指令碼屬性 | `SEND_API_KEY` | 和 GitHub repo secret `SEND_API_KEY` 相同 |
| | `GITHUB_TOKEN` | fine-grained token，只能讀這個 repo（`issue`／`archive` 備援用），2027-11-07 到期 |
| | `SHEET_ID`、`WEB_URL` | 程式自己寫入 |
| 服務 | Gmail API | 識別碼 `Gmail`（用 Gmail API 寄，主旨的 emoji 才不會變亂碼） |

## 其他函式

| 函式 | 用途 |
|---|---|
| `setup()` | 第一次建立試算表、把 `ADMIN` 加成訂閱者、刪掉所有觸發器。在編輯器手動執行一次 |
| `daily()` | 備案：GitHub 寄信壞掉時，可以在編輯器手動執行，寄給今天還沒寄過的人 |
| `testToMe()` | 把 `v7-test` 分支的測試期寄給 `ADMIN` |
| `assemble()`、`note()` | 歡迎信（附最近一期）、確認信的版面，配色和每天的信相同（`neutral()`、`masthead()`） |

## 本機測試

`node tool/test_code_gs.js`：用假的 `SpreadsheetApp`、`Utilities` 等載入 `Code.gs`，呼叫 `doPost` 驗證 LINE 訂閱、綁定、取消、設定頁等流程，不會動到真的試算表、也不寄信。改了 `Code.gs` 先跑一次（目前 15 欄：2026-11-13 加 `lang`，11-14 加 `tz`、`wave`；也測英文訂閱、LINE 換語言、分時段、setSecret）。

## 疑難排解

| 狀況 | 原因 | 解法 |
|---|---|---|
| apps-script.yml 出現 `invalid_grant` | clasp 授權失效 | 照 workflow 檔開頭：重新 `npx @google/clasp@2.4.2 login`（選 fiveminute.brief），再更新 secret `CLASPRC_JSON` |
| 寄信 Action 說 `unauthorized` | GitHub 和 Apps Script 的 `SEND_API_KEY` 不一樣 | 兩邊設成同一個值 |
| 新帳號寄出的確認信對方沒收到 | Google 暫時扣住新帳號的大量寄信 | 等幾小時；用網頁版 Gmail 手動寄幾封普通信建立正常紀錄 |
| 用無痕視窗登入 fiveminute.brief 被擋 | Google 的安全檢查 | 用平常已經登入的瀏覽器 |


## 2026-11-13～14 新增

- **語言**：`subscribe`、`savePrefs`、`manageLink`、`loginStart` 都可以帶 `lang`；回覆、確認信、歡迎信、LINE 訊息都照讀者的語言（`MSG`、`LMSG`）。`lineSetLang`：LINE 傳 English／中文 換語言。
- **分時段**：`waveOf(tz)` 決定時段；`waveTick`（每小時觸發器，部署時由 `ensureTriggers` 建立）在倫敦、紐約早上 7–10 點呼叫 `https://fiveminute.today/mail/wave`；`waveStatus` 看觸發器與各時段人數。
- **寄信**：`send()` 有指令碼屬性 `BREVO_API_KEY` 就用 Brevo API，以 `brief@fiveminute.today` 寄出，出錯改用 Gmail；寄給 ADMIN 的失敗通知照舊用 Gmail。`BREVO_API_KEY` 由部署 Action 經 `setSecret`（帶 SEND_API_KEY、只收白名單名稱）存進來。
