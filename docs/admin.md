# 後台（/admin）

← 回到 [總覽](../README.md)

https://fiveminute-5hu.pages.dev/admin/ ，只有管理者進得去。每天早上打開看一眼，就知道這一期有沒有寄出去、有沒有出錯、讀者有沒有變多。

| 檔案 | 做什麼 |
|---|---|
| [site/admin/index.html](../site/admin/index.html) | 畫面（「今天」「訂閱者」兩頁） |
| [functions/admin/api/[[path]].js](../functions/admin/api/%5B%5Bpath%5D%5D.js) | 後台 API（Cloudflare Pages Function）：驗證身分、轉給 Apps Script、讀 LINE 用量 |
| [apps-script/Code.gs](../apps-script/Code.gs) | `adminOverview`、`adminList`、`adminDetail`、`adminAction`、`runLog` |
| [tool/send_mail.js](../tool/send_mail.js) | 每次寄完呼叫 `runLog`，寫進試算表「寄送紀錄」 |

## 架構

```mermaid
flowchart LR
    B(["管理者的瀏覽器"]) -->|"/admin"| CA{"Cloudflare Access<br/>只放 shawn901011"}
    CA -->|"寄驗證碼到 Gmail<br/>登入 24 小時"| P["site/admin/index.html"]
    P -->|"/admin/api/*<br/>（帶 Access 簽章）"| F["Pages Function<br/>自己再驗一次簽章"]
    F -->|"SEND_API_KEY"| AS["Apps Script admin*"]
    AS <--> SH[("試算表：訂閱者、評分、想追、<br/>個人版、寄送紀錄、後台紀錄")]
    F -->|"LINE 權杖"| L["LINE API<br/>本月推播用量"]
    F --> LJ["/latest.json<br/>今天這期"]
    M["send_mail.js"] -->|"runLog"| AS
```

## 頁面

### 今天

| 區塊 | 內容 | 資料 |
|---|---|---|
| 錯誤（有才出現） | 今天正式寄送的錯誤清單 | 寄送紀錄 |
| 四個燈號 | **今天這期**有沒有產生（週六顯示休刊）、**寄信**寄出幾封與時間、**LINE** 推了幾則、**錯誤**數與個人版存檔失敗數 | `/latest.json`、寄送紀錄 |
| LINE 本月推播 | 已用／上限（直接問 LINE），並算出「依目前 LINE 讀者數每月大約要幾則」，超過上限標紅 | LINE API |
| Gmail 今天寄出 | 今天每日報＋測試信的封數／約 500 | 寄送紀錄 |
| 數字 | 有效訂閱、只用 Email・只用 LINE・兩者、最近 7 天加入／退訂、今天已寄（Email） | 訂閱者 |
| 待確認提醒 | 按了訂閱、超過一天還沒按確認信的人數（信可能進了垃圾郵件） | 訂閱者 |
| 最近 30 天 | 每天加入（綠）與退訂（紅） | 訂閱者的 created／updated |
| 寄送紀錄 | 最近 15 次：時間、期數、正式／測試、應寄、寄出、LINE、錯誤 | 寄送紀錄 |
| 最近幾期評分 | 每期 👍、👎、留言數 | 評分 |

### 訂閱者

- 搜尋 Email 或 LINE 名稱；依狀態（訂閱中／已取消／待確認）、管道（只用 Email／只用 LINE／Email＋LINE）篩選。
- 點一列打開右側資料：狀態、加入日、上次寄送、最後修改、推薦了幾人、勾選的項目、評分與意見、想追。
- 動作：

| 按鈕 | 做什麼 |
|---|---|
| 看他 M/D 收到的 ↗ | 打開他那一期的個人版（`/issues/日期/?v=閱讀碼`，只能看） |
| 寄登入連結 | 寄一封登入連結到他的 Email（只用 LINE 的人沒有 Email，會提示請他在 LINE 按「我的設定」） |
| 停用／恢復訂閱 | `status` 改成 unsubscribed／active |
| 刪除所有資料 | 要輸入「刪除」才會執行。刪掉訂閱者那一列，以及他的評分與意見、想追、所有個人版。**不能復原**。隱私權頁承諾「寫信要求就在 7 天內刪除」，用這個按鈕 |

後台裡代表讀者的都是**閱讀碼**（`viewId`，由 token 算出、反推不回 token），API 從不回傳 token。就算後台畫面被別人看到，也拿不到任何人的設定權限。

## 怎麼擋人（兩層）

1. **Cloudflare Access**（Zero Trust Free）擋在 `fiveminute-5hu.pages.dev/admin` 前面：只放 `shawn901011@gmail.com`，登入方式是 One-time PIN（寄驗證碼到 Gmail），登入一次 24 小時。
2. **後台 API 自己再驗一次** Access 給的簽章（`Cf-Access-Jwt-Assertion`）：RS256 簽章要對得上團隊的公鑰、`aud` 要是這個 Access 應用程式、`iss` 是這個團隊、沒過期、Email 在 `ADMIN_EMAILS`（預設只有 Shawn）裡。**少了設定就一律拒絕**，所以 Access 哪天被改壞，資料也不會外洩。
3. 動作（POST）另外要帶 `X-Admin: 1` 標頭，別的網站沒辦法趁你登入時替你送出。
4. 每個動作都記在試算表「後台紀錄」（時間、誰、做什麼、讀者代號）；刪除只留代號，不留 Email。

上線前用真的 RSA 簽章測過：沒登入、偽造的簽章、別的 Access 應用程式、別人的 Email、過期、發行者不對、沒設定，全部被擋，只有管理者能進。上線後也確認過：沒登入打開 `/admin` 或 `/admin/api/*` 都會被轉到 Cloudflare 登入頁。

## 設定（2026-11-12 完成）

| 東西 | 值 |
|---|---|
| Cloudflare Zero Trust 團隊 | `fancy-mode-2c00.cloudflareaccess.com`（Free 方案，50 人內免費；綁了卡但不會收費） |
| Access 應用程式 | 「fiveminute - Cloudflare Pages」：Destination `fiveminute-5hu.pages.dev` / `admin`，Policy `shawn_admin`（Allow、Emails = shawn901011@gmail.com），登入方式 One-time PIN |
| GitHub secrets | `ACCESS_TEAM`、`ACCESS_AUD`（site.yml 部署時寫進 Pages）；`ADMIN_EMAILS` 可不設 |

**重建步驟**（換帳號或刪掉重來時）：

1. Cloudflare → Workers & Pages → `fiveminute` → Settings → Preview access → **Restrict previews**（會自動建一個 Access 應用程式，但只保護預覽網址）。
2. Zero Trust → Access → Applications → 編輯那個應用程式：Destinations 的 Subdomain 清空（拿掉 `*`）、Domain `fiveminute-5hu.pages.dev`、Path `admin`。
3. Policies：Create new policy → Allow、Include Emails 填管理者 → 加進這個應用程式；刪掉自動產生的「Allow Members」。
4. Authentication：勾 One-time PIN。存檔。
5. AUD 和團隊網域：用 `curl -sI https://fiveminute-5hu.pages.dev/admin/` 看轉址網址，`https://<團隊>.cloudflareaccess.com/...?kid=<AUD>`。
6. `gh secret set ACCESS_TEAM`、`gh secret set ACCESS_AUD`，再 Actions → deploy site → Run workflow。

## 寄送紀錄（試算表「寄送紀錄」）

`send_mail.js` 每次寄完寫一筆（寫不進去不影響寄信）：

| 欄位 | 內容 |
|---|---|
| `time` | 寫入時間 |
| `date` | 期數 |
| `mode` | `live`（正式）／`test` |
| `total` | 這次要處理的人數（今天還沒寄過的有效訂閱者） |
| `sent` | 寄出的 Email 封數 |
| `line` | 推出的 LINE 則數 |
| `personal_fail` | 個人版存檔失敗的人數（他們的 LINE 會改連共用版） |
| `errors` | 錯誤，一行一個 |

只有「寄完」才會寫。今天這期不存在、或檔案缺欄位時不會寫，燈號會停在「還沒寄」，你也會收到失敗通知信。

## 疑難排解

| 狀況 | 原因 | 解法 |
|---|---|---|
| 打開 /admin 沒有要你登入，直接看到頁面但寫「沒有權限」 | Access 應用程式沒有涵蓋正式網址（只保護預覽） | 照「重建步驟」第 2 步 |
| 登入後寫「沒有權限」 | `ACCESS_TEAM`／`ACCESS_AUD` 沒設、設錯，或登入的 Email 不在 `ADMIN_EMAILS` | 對照轉址網址裡的值，重設 secret 後重新部署 |
| 收不到驗證碼 | Cloudflare 的信進了垃圾郵件 | 搜尋寄件人 cloudflareaccess.com |
| LINE 用量顯示「讀不到」 | Pages 上的 `LINE_CHANNEL_ACCESS_TOKEN` 失效 | 重設 GitHub secret 後重新部署 |
| 寄送紀錄一直是空的 | mail.yml 還沒跑過新版，或 `SEND_API_KEY` 不對 | 看 mail.yml 記錄裡有沒有「寄送紀錄寫入失敗」 |

## 之後可以加

- **回饋**頁：每期留言全文、「想追」合併計數（例如 5 人想要志祺七七）。
- **菜單熱度**：每個項目幾人追、沒人追的、最近都沒新內容的（`data/latest/follow.json` 的 `active` 已經有人數）。
- **寄測試信給我**、**補寄失敗的人**按鈕：需要一組只能觸發 mail.yml 的 GitHub 權杖（fine-grained，Actions: write）。
