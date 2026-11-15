# Apps Script：訂閱者資料 API

← 回到 [總覽](../README.md)

這個資料夾是 **fiveminute.brief@gmail.com** 帳號的 Apps Script 專案「早上五分鐘」（scriptId `1MJg79rGwnCoiehbW7ZVIFzboGwligxAJNd8FypndvMhbWtARwLl-cCoI`）。它負責：

- **訂閱者名單**：存在同帳號雲端硬碟的試算表「早上五分鐘 訂閱者」
- **JSON API**（`doPost`）：給網站、寄信的 GitHub Action、LINE webhook、後台讀寫資料
- **個人版、登入號碼、寄送紀錄、後台資料**：見下面的 API 表
- **確認信、歡迎信、登入連結信**：有 `BREVO_API_KEY` 就經 Brevo 以 `brief@fiveminute.today` 寄出，出錯改用 Gmail API（每天的信不在這裡寄，見 [docs/email.md](../docs/email.md)）

畫面全部由網站（[site/index.html](../site/index.html)）自己畫，這裡只回傳資料。

**自動部署**：main 上的 `apps-script/` 一改，[apps-script.yml](../.github/workflows/apps-script.yml) 就用 clasp 上傳並更新正式部署（`/exec` 網址不變），不用手動複製貼上。授權在 repo secret `CLASPRC_JSON`；失效時的處理寫在那個 workflow 檔的開頭。**不要在 Apps Script 編輯器裡直接改程式**，下次自動部署會蓋掉。

```mermaid
flowchart LR
    W["網站 index.html"] -->|"page、subscribe、googleAuth、manageLink、savePrefs、<br/>unsubscribe、lineOff、lineAddEmail、comment、<br/>myIssue、loginStart、loginPoll"| D["doPost"]
    M["mail.yml<br/>send_mail.js"] -->|"key＋subscribers、sent、<br/>putIssue、runLog"| D
    L["LINE webhook<br/>（Cloudflare）"] -->|"key＋lineFollow、lineBind、lineUnbind、<br/>lineManage、lineLogin（附名稱、大頭貼）"| D
    A["後台 API<br/>（Cloudflare）"] -->|"key＋adminOverview、adminList、<br/>adminDetail、adminAction、<br/>adminFeedback、adminMenu、adminLog"| D
    D <--> SH[("訂閱者試算表")]
    D -->|"確認信、歡迎信"| GM["Gmail API"]
```

## API（`doPost`）

每個 `api` 的參數、回應、錯誤和呼叫範例都寫在 **[docs/api.md](../docs/api.md)**（唯一的一份，`node tool/check_docs.js` 會確認它和 `doPost` 一致）。這裡只留概念：

- 請求是 `POST`，內文是 JSON，`Content-Type: text/plain`；回傳 JSON，成功與否看 `ok`。
- **公開的**（網站呼叫）：`page`、`subscribe`、`googleAuth`、`manageLink`、`savePrefs`、`unsubscribe`、`lineOff`、`lineAddEmail`、`myIssue`、`loginStart`、`loginPoll`、`comment`、`issue`、`archive`。用 token、閱讀碼或 session 辨識讀者。
- **要帶 `key` 的**（`key` 等於指令碼屬性 `SEND_API_KEY`）：寄信程式用的 `subscribers`、`sent`、`putIssue`、`runLog`；LINE webhook 用的 `lineFollow`、`lineBind`、`lineUnbind`、`lineManage`、`lineLogin`、`lineSetLang`；部署用的 `ensureTriggers`、`waveStatus`、`setSecret`；後台用的 `adminOverview`、`adminList`、`adminDetail`、`adminAction`、`adminFeedback`、`adminMenu`、`adminLog`。
- LINE webhook 的呼叫會附上 `profile`（顯示名稱、大頭貼），`doPost` 處理完那個 API 後用 `saveLineProfile` 寫進同一個 LINE userId 的所有列。

## 試算表

每個分頁、每一欄、狀態怎麼變，都寫在 **[docs/data.md](../docs/data.md)**。欄位順序以 `Code.gs` 的 `COLS` 為準；新增欄位時第一列的欄名由程式自己補上（`ensureHeader`）。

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
