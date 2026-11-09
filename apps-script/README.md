# Apps Script：訂閱網站與每日寄信

這個資料夾是 **fiveminute.brief@gmail.com** 帳號的 Apps Script 專案「早上五分鐘」（scriptId 在 `.clasp.json`）。

**自動部署**：main 上的 `apps-script/` 一改，`.github/workflows/apps-script.yml` 就用 clasp 把 `Code.gs`、`Page.html`、`appsscript.json` 上傳，並更新正式部署（`/exec` 網址不變）。不用再手動複製貼上。授權在 repo secret `CLASPRC_JSON`；失效時的處理寫在那個 workflow 檔的開頭。要在 Apps Script 編輯器裡直接改程式的話，記得把改動也放回這裡，否則下次自動部署會蓋掉。

它同時是：

- **訂閱網站**：訂閱、確認、修改喜好、取消訂閱（`doGet`＋`Page.html`）
- **訂閱者名單**：存在同帳號雲端硬碟的試算表「早上五分鐘 訂閱者」
- **名單 API**：給 GitHub Actions 讀訂閱者、回寫 `last_sent`（`doPost`）

**每天的信不在這裡寄**，改由 GitHub Actions 寄（`.github/workflows/mail.yml`＋`tool/send_mail.js`，用 fiveminute.brief 的 Gmail 應用程式密碼走 SMTP）：routine 一把 `issues/DATE/sections.json` 推上 main 就立刻寄；台北 09:30 的排程當備援。確認信、歡迎信、修改喜好連結信仍由這裡的 Gmail API 寄。

訂閱者看到的網址是 Cloudflare 的短網址（見 [../site/README.md](../site/README.md)），裡面用 iframe 嵌入這個網頁應用程式。

## 架構

```mermaid
flowchart LR
    subgraph Page["Page.html（瀏覽器）"]
        P1["訂閱表單"]
        P2["修改喜好／取消訂閱"]
    end
    subgraph Code["Code.gs（Google 伺服器）"]
        G["doGet<br/>依 ?t=、?confirm= 顯示不同畫面"]
        S1["subscribe()"]
        S2["savePrefs()"]
        S3["unsubscribe()"]
        D["doPost<br/>名單 API"]
        A["assemble()<br/>依勾選組信"]
        SD["send()<br/>Gmail API"]
    end
    SH[("訂閱者試算表")]
    GH[("GitHub<br/>issues/DATE/sections.json")]
    P1 -- google.script.run --> S1
    P2 -- google.script.run --> S2 & S3
    S1 & S2 & S3 <--> SH
    S1 --> SD
    GA["GitHub Actions<br/>mail.yml"] -- "POST {key, api}" --> D
    D <--> SH
    GA --> GH
```

## 主要函式

| 函式 | 誰呼叫 | 做什麼 |
|---|---|---|
| `setup()` | 你在編輯器手動執行一次 | 建立試算表、把 `ADMIN` 加成全區塊訂閱者、刪掉所有觸發器（不再排 `daily`） |
| `doGet(e)` | 有人打開網址 | 沒參數：訂閱頁；`?confirm=token`：確認並顯示「訂閱完成」；`?t=token`：修改喜好頁 |
| `subscribe(email, keys)` | 訂閱頁的按鈕 | 新信箱：建立 pending 並寄確認信；已訂閱：只寄修改喜好連結；10 分鐘內不重寄 |
| `savePrefs(token, keys)` | 修改頁的「儲存」 | 更新勾選；如果原本已退訂，就恢復成 active |
| `unsubscribe(token)` | 修改頁的「取消訂閱」 | `status = unsubscribed` |
| `doPost(e)` | GitHub Actions（`tool/send_mail.js`） | 內文 JSON 的 `key` 要等於指令碼屬性 `SEND_API_KEY`。`api: 'subscribers'` 回傳有效訂閱者（email、keys、token、last_sent）；`api: 'sent'` 把一批 email 的 `last_sent` 設成 `date` |
| `daily()` | 手動備案（沒有觸發器） | GitHub 寄信壞掉時，可以在編輯器手動執行：寄給今天還沒寄過的人 |
| `doGet` 的 `?issue=日期`／`?archive` | 有人打開網頁版 | 從 GitHub 讀那一期的 `sections.json`（快取 6 小時）組成完整一期；`?archive` 列出 2026-11-07 以後各期 |
| `?rate=up\|down&d=日期&t=token` | 信末的 👍／👎 | 記到試算表「評分」分頁（同一人同一期只留一筆），顯示感謝頁，可再寫一句意見（`saveComment`） |
| `sendWelcome(r)` | 確認訂閱時 | 寄歡迎信，附最近一期（照他勾選的區塊） |
| `testToMe()` | 你在編輯器手動執行 | 把 `v7-test` 分支的測試期寄給 `ADMIN`，標題加「[測試]」 |

## 設定值

| 位置 | 名稱 | 值 |
|---|---|---|
| `Code.gs` 常數 | `REPO` | `Shawn0604/podcast-collection` |
| | `ADMIN` | `shawn901011@gmail.com`：失敗通知與測試信的收件人，`setup` 也會把它加成訂閱者 |
| | `PUBLIC_URL` | `https://fiveminute-5hu.pages.dev`：信裡連結用的短網址；留空就用 Apps Script 原網址 |
| | `SECTIONS` | 可勾選的區塊；key 要和 `routine/prompt.txt` 第 3 節一致 |
| 指令碼屬性 | `GITHUB_TOKEN` | fine-grained token，只能讀這個 repo（`github_pat_…`），2027-11-07 到期 |
| | `SEND_API_KEY` | 一長串隨機字，和 GitHub repo secret `SEND_API_KEY` 相同；GitHub 用它讀名單 |
| | `SHEET_ID` | `setup` 自動寫入 |
| | `WEB_URL` | 第一次從 `/exec` 打開網頁時自動寫入 |
| 服務 | Gmail API | 識別碼 `Gmail`（用 Gmail API 寄信，主旨的 emoji 才不會變亂碼） |

**試算表欄位**：`email`｜`sections`（逗號分隔的 key）｜`token`｜`status`（pending／active／unsubscribed）｜`created`｜`updated`｜`last_sent`（YYYY-MM-DD）

## 第一次部署（或換帳號重建）

全程用 **fiveminute.brief** 帳號。建議用**無痕視窗**只登入這一個帳號，同時登入多個 Google 帳號時，Apps Script 的對話框常常打不開。

```mermaid
flowchart TD
    A["1 建新專案「早上五分鐘」"] --> B["2 貼 Code.gs、新增 HTML 檔 Page"]
    B --> C["3 加 Gmail API 服務<br/>時區設台北"]
    C --> D["4 指令碼屬性加 GITHUB_TOKEN"]
    D --> E["5 執行 setup，授權"]
    E --> F["6 部署 → 網頁應用程式<br/>執行身分：我／存取：所有人"]
    F --> G["7 打開 /exec 網址一次"]
    G --> H["8 執行 testToMe<br/>確認 ADMIN 收到信"]
```

1. https://script.google.com/ → **新專案**，命名「早上五分鐘」。
2. 把 `Code.gs` 的內容貼進預設的 code.gs；左側「檔案」**＋ → HTML**，檔名 `Page`，貼上 `Page.html`。儲存。
3. 左側「服務」**＋ → Gmail API → 新增**。如果 ＋ 沒反應，到「專案設定」勾選「在編輯器中顯示 appsscript.json」，把內容換成：
   ```json
   {
     "timeZone": "Asia/Taipei",
     "dependencies": {
       "enabledAdvancedServices": [
         { "userSymbol": "Gmail", "serviceId": "gmail", "version": "v1" }
       ]
     },
     "exceptionLogging": "STACKDRIVER",
     "runtimeVersion": "V8"
   }
   ```
4. 「專案設定」→ 時區 **(GMT+08:00) 台北** →「指令碼屬性」新增 `GITHUB_TOKEN`。token 在 GitHub → Settings → Developer settings → Fine-grained tokens 建立：只選 `podcast-collection`，Contents 設 **Read-only**。
5. 函式選單選 `setup` → 執行。授權時看到「Google 尚未驗證這個應用程式」，按「進階 → 前往（不安全）」，這是自己寫的程式，屬於正常情況。
6. **部署 → 新增部署作業 → 網頁應用程式**：執行身分「我」、存取「所有人」→ 部署，複製 `/exec` 網址。
7. 用瀏覽器打開 `/exec` 網址一次，程式會記下 `WEB_URL`。
8. 函式選單選 `testToMe` → 執行，`ADMIN` 應該收到「[測試] 📬 …」。

**`/exec` 網址如果換了**（例如不小心「新增部署作業」），要一起改 [../site/index.html](../site/index.html) 的 `APP` 並重新上傳 Cloudflare。

## 之後更新程式

1. 把新的 `Code.gs`、`Page.html` 貼進專案，儲存。
2. **部署 → 管理部署作業 → 點那筆 → 鉛筆（編輯）→ 版本選「新版本」→ 部署。**

⚠️ 一定要「編輯現有部署、發佈新版本」，不要「新增部署作業」，這樣 `/exec` 網址才不會變。只改 `daily`、`assemble` 這類背景程式時，觸發器會直接用最新儲存的程式碼，但網頁（`doGet`、`Page.html`）一定要發佈新版本才會更新。

## 疑難排解

| 狀況 | 原因 | 解法 |
|---|---|---|
| 「服務」的 ＋ 按了沒反應 | 瀏覽器同時登入多個 Google 帳號 | 無痕視窗只登入 fiveminute.brief，或改用上面的 appsscript.json 方法 |
| `testToMe` 出現「下列引數無效：id」 | 還沒跑 `setup`，沒有 `SHEET_ID` | 先執行 `setup`（新版程式會直接顯示「請先執行 setup」） |
| `找不到 sections.json` | `GITHUB_TOKEN` 沒設好，或那天的檔案還沒推上 GitHub | 檢查指令碼屬性；確認 repo 裡有 `issues/DATE/sections.json` |
| 短網址頁面空白或「拒絕連線」 | 網頁還是舊版，沒有允許 iframe 嵌入 | 發佈新版本（新版 `doGet` 有 `setXFrameOptionsMode(ALLOWALL)`） |
| 執行成功、寄件備份有信，但收件人沒收到 | 新帳號第一次大量寄信，Google 可能暫時扣住 | 等幾小時；用網頁版 Gmail 手動寄幾封普通信，建立正常紀錄 |
| 頁面上方有一條灰字「此應用程式由 Google Apps Script 使用者建立」 | Google 對一般帳號強制顯示 | 無法移除，不影響使用 |
