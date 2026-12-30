# API 參考：怎麼呼叫、參數怎麼給、會回什麼

← 回到 [總覽](../README.md)　｜　資料存在哪裡、欄位是什麼：[docs/data.md](data.md)

這份文件列出系統裡**每一個可以呼叫的介面**。內容不是憑記憶寫的，有兩支程式在看著它：

| 檢查 | 指令 | 檢查什麼 |
|---|---|---|
| 文件對程式碼 | `node tool/check_docs.js` | `apps-script/Code.gs` 的每個 `api`、每個參數、試算表每一欄、`functions/` 的每個檔案、後台的每個路徑，這裡都有寫；這裡寫的，程式裡也都有。文件之間的連結都點得到 |
| 文件對線上 | `node tool/check_api.js` | 實際呼叫正式站 58 項：公開 API 的回應欄位、錯誤訊息、要 key 的 API 會被擋、各端點的狀態碼、靜態 JSON 的欄位。只做不改資料、不寄信的呼叫 |

每個 API 標題後面的標記：
**［線上驗證］** `check_api.js` 每次都會實際呼叫。**［本機測試］** `node tool/test_code_gs.js` 用假的試算表跑過。**［未自動驗證］** 會寄信、改資料或需要金鑰，只能照下面的說明手動試。

目錄：[三層介面](#三層介面) · [Apps Script：呼叫方式](#一apps-script-api) · [公開的 API](#公開的-api讀者的瀏覽器呼叫) · [要帶 key 的 API](#要帶-key-的-api只有自己的程式呼叫) · [Cloudflare 端點](#二cloudflare-pages-functions) · [後台 API](#後台-apiadminapi) · [靜態 JSON](#三靜態-json網站部署時產生) · [代號格式](#代號格式) · [驗證紀錄](#驗證紀錄)

---

## 三層介面

```mermaid
flowchart LR
    B["讀者的瀏覽器<br/>site/index.html"]
    A["後台 /admin"]
    L["LINE 平台"]
    G["GitHub Action<br/>send_mail.js"]
    subgraph CF["Cloudflare Pages（fiveminute.today）"]
        ST["靜態 JSON<br/>latest／archive／menu／issue"]
        FN["Functions<br/>/line/webhook、/mail/wave、/health/tick、/comments/tick、/telegram/webhook、/u、/ev、/go/line、/video/*、/admin/api/*"]
    end
    AS["Apps Script doPost<br/>（唯一能讀寫試算表的地方）"]
    SH[("Google 試算表")]
    B -->|GET| ST
    B -->|"POST 公開 API"| AS
    A -->|"GET／POST（Cloudflare Access）"| FN
    L -->|"POST（X-Line-Signature）"| FN
    FN -->|"POST 帶 key"| AS
    G -->|"POST 帶 key"| AS
    AS <--> SH
```

| 層 | 位置 | 誰可以呼叫 | 驗證方式 |
|---|---|---|---|
| 一、Apps Script API | `https://script.google.com/macros/s/…/exec` | 公開的：任何人。其他：自己的程式 | 公開的用 token／閱讀碼／session 辨識讀者；其他要帶 `key` |
| 二、Pages Functions | `https://fiveminute.today/…` | LINE 平台、Apps Script、後台、信箱的退訂按鈕 | 各自不同，見下面 |
| 三、靜態 JSON | `https://fiveminute.today/*.json` | 任何人 | 不用，都是公開內容 |

**前端沒有自己的後端伺服器**：`site/index.html` 是一個單頁程式，資料全部來自上面三層。

---

## 一、Apps Script API

程式：[apps-script/Code.gs](../apps-script/Code.gs) 的 `doPost`。

### 呼叫方式

- **網址**：寫在 [site/index.html](../site/index.html) 的 `const APP`（結尾是 `/exec`）。部署新版時網址不變。網站本身先呼叫同網域的 [`/api`](#api網站-api-轉送) 轉送，連不上才直接呼叫這個網址（大陸連不到 `script.google.com`）。
- **方法**：一律 `POST`。
- **內文**：一個 JSON 物件，`api` 欄位決定做什麼，其他欄位是參數。
- **標頭**：`Content-Type: text/plain`。不要用 `application/json`：瀏覽器會先送跨網域預檢，Apps Script 不回應預檢。
- **轉址**：Apps Script 會回 `302` 到 `script.googleusercontent.com`，要跟著轉過去才拿得到 JSON。瀏覽器的 `fetch` 會自動跟；`curl` 要加 `-L`，而且**不要**加 `-X POST`（加了會在轉址後再 POST 一次，得到 `411`）。
- **回應**：一律 HTTP 200，內容是 JSON；成功與否看 `ok`。

```bash
APP=$(grep -o 'https://script.google.com/macros/s/[A-Za-z0-9_-]*/exec' site/index.html | head -1)
curl -sL -H 'Content-Type: text/plain' -d '{"api":"archive"}' "$APP"
```

```js
const r = await fetch(APP, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ api: 'archive' }) });
const data = await r.json();   // { ok: true, items: [ { date, title }, … ] }
```

### 錯誤的樣子

| 情況 | 回應 |
|---|---|
| 內文不是 JSON | `{ "ok": false, "error": "bad json" }` |
| `api` 不認得 | `{ "ok": false, "error": "unknown api" }` |
| 要帶 key 的 API 沒帶或帶錯 | `{ "ok": false, "error": "unauthorized" }` |
| 參數不對、找不到讀者（給讀者看的） | `{ "ok": false, "msg": "給讀者看的一句話" }` |
| 程式出錯 | `{ "ok": false, "error": "錯誤訊息", "msg": "系統發生錯誤，請稍後再試" }` |

`msg` 是照讀者語言寫好的句子，網站直接顯示；`error` 是給程式看的代碼。

### 公開的 API（讀者的瀏覽器呼叫）

#### `page`
**［線上驗證］** 取得設定頁要顯示的狀態。確認訂閱、評分也走這裡。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `t` | 三選一 | token | 讀者的 token。只帶這個是**唯讀**的 |
| `confirm` | 三選一 | token | 2026-12-23 以前寄出的確認信裡的連結（現在不寄了）。還是 `pending` 就改成 `active` 並寄歡迎信，已經開通的直接打開設定頁 |
| `rate` | 否 | `up`／`down` | 評分，要同時帶 `d` 和 `t` |
| `d` | 評分時必填 | 日期 | 評的是哪一期 |

都不帶：回 `mode: "signup"` 和預設的區塊。

回應欄位（每次都有這 19 個）：

| 欄位 | 說明 |
|---|---|
| `ok` | 一定是 `true`（找不到 token 也是，看 `mode`） |
| `mode` | `signup`（沒帶 token）、`invalid`（token 不存在）、`confirmed`（剛確認成功）、`rated`（剛評分）、`manage`（設定頁） |
| `token`、`email`、`keys`、`status` | 讀者的 token、Email（只用 LINE 的人是空字串）、勾選的項目、訂閱狀態 |
| `rating`、`date` | 剛評的分數與期數（`mode: rated` 時） |
| `ref`、`refCount` | 推薦碼、已推薦幾個人 |
| `line`、`lineCode`、`lineOnly`、`lineName`、`linePic` | 有沒有綁 LINE、綁定碼、是不是只用 LINE、LINE 顯示名稱與大頭貼 |
| `view` | 閱讀碼（看個人版用） |
| `lang`、`wave`、`tz` | 語言（`zh`／`en`）、寄送時段（`asia`／`europe`／`americas`）、時區 |

```bash
curl -sL -H 'Content-Type: text/plain' -d '{"api":"page","t":"00000000000000000000000000000000"}' "$APP"
# {"ok":true,"mode":"invalid","token":"","email":"","keys":["markets","macro","tw","ai","podcasts","calendar"],…,"wave":"asia","tz":""}
```

#### `subscribe`
**［線上驗證：只驗 Email 格式錯誤］［本機測試］** 用 Email 訂閱。**會寄信**。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `email` | 是 | Email | 會轉成小寫 |
| `keys` | 是 | 字串陣列 | 勾選的項目，見 [/menu.json](#menujson)；空的會被拒絕 |
| `wish` | 否 | 字串 | 希望新增的項目，記到「想追」分頁 |
| `ref` | 否 | 推薦碼 | 朋友的推薦碼 |
| `lang` | 否 | `en` 或不帶 | 不帶是中文 |
| `tz` | 否 | 時區 | 例如 `America/New_York`，用來決定寄送時段 |
| `src` | 否 | `來源:落地頁` | 訂閱來源，網站算好帶上（見 [growth.md](growth.md)）；只在第一次訂閱時寫進 `source` 欄，格式不對就忽略 |

回應：`{ ok, msg }`。填了就直接訂閱（`active`）並寄歡迎信，不用確認（2026-12-23 起）；**已訂閱的信箱回應完全一樣**（不透露有沒有訂閱，也不回 token），只是寄的是設定連結。同一信箱 10 分鐘內送出一樣的內容不重寄。網域明顯打錯（例如 `gmaii.com`、`gmail.con`，見 `Code.gs` 的 `TYPO`）回 `{ ok: false, msg }` 請他改。

#### `manageLink`
**［線上驗證：只驗 Email 格式錯誤］［本機測試］** 網站「登入」頁用 Email 登入。**會寄信**。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `email` | 是 | Email | |
| `lang` | 否 | `en` 或不帶 | 回應用哪種語言 |

回應：`{ ok, msg }`。有沒有這位訂閱者都回同一句話；同一信箱 10 分鐘一次。

#### `googleAuth`
**［本機測試］** 使用 Google 帳號訂閱或登入（網站的 Google 按鈕）。**會改資料、會寄歡迎信**。沒有對正式站測：需要 Google 簽發的憑證。設定見 [google.md](google.md)。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `credential` | 是 | Google ID token | 按鈕回傳的那一串；向 Google 的 tokeninfo 查驗：`aud` 等於指令碼屬性 `GOOGLE_CLIENT_ID`、信箱已驗證、未過期 |
| `mode` | 否 | `subscribe` 或其他 | `subscribe`：沒訂閱就訂閱；其他值一律當登入，不會替人訂閱 |
| `keys` | 否 | 字串陣列 | 訂閱時勾選的項目；空的就用全部「每日精選」 |
| `wish` | 否 | 字串 | 希望新增的項目 |
| `ref` | 否 | 推薦碼 | 朋友的推薦碼 |
| `lang` | 否 | `en` 或不帶 | 不帶是中文 |
| `tz` | 否 | 時區 | 用來決定寄送時段 |
| `src` | 否 | `來源:落地頁` | 訂閱來源，網站算好帶上（見 [growth.md](growth.md)）；只在第一次訂閱時寫進 `source` 欄，格式不對就忽略 |

回應：成功 `{ ok, token }`，另有 `joined: true`（這次才訂閱或重新訂閱）或 `already: true`（本來就訂閱，等於登入）；網站把 `token` 記下來就是登入。查驗不過 `{ ok: false, msg }`；登入模式找不到訂閱 `{ ok: false, none: true, msg }`。**不寄確認信**：新信箱與等待確認中的信箱直接變 `active`（換新 token，舊確認連結失效），取消過的信箱恢復並沿用原本勾的。只取 Email，不存姓名與大頭貼。

#### `savePrefs`
**［線上驗證：只驗 token 不存在］［本機測試］** 儲存設定。**會改資料**。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `token` | 是 | token | |
| `keys` | 是 | 字串陣列 | 新的勾選；空的會被拒絕 |
| `wish` | 否 | 字串 | |
| `lang` | 否 | `zh`／`en` | 換語言 |
| `wave` | 否 | `asia`／`europe`／`americas` | 換寄送時段 |
| `tz` | 否 | 時區 | |

回應：`{ ok, lang, msg }`。原本已退訂的人會恢復成 `active`。

#### `unsubscribe`
**［線上驗證：只驗 token 不存在］［本機測試］** 取消訂閱。**會改資料**。

| 參數 | 必填 | 格式 |
|---|---|---|
| `token` | 是 | token |

回應：`{ ok, msg }`。信件標頭的一鍵退訂走 [`/u`](#u一鍵退訂)，最後也是呼叫這個。

#### `lineOff`
**［線上驗證：只驗 token 不存在］［本機測試］** 關掉 LINE 通知（只用 LINE 的人等於取消訂閱）。**會改資料**。

| 參數 | 必填 | 格式 |
|---|---|---|
| `token` | 是 | token |

回應：`{ ok, msg }`。

#### `lineAddEmail`
**［本機測試］** 只用 LINE 的讀者加上 Email。**會寄信**。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `token` | 是 | token | LINE 讀者自己的 token |
| `email` | 是 | Email | |
| `keys` | 是 | 字串陣列 | |

回應：`{ ok, msg, token }`。直接建立（或恢復）帶著同一個 LINE 帳號的 `active` 列並寄歡迎信，原本「只用 LINE」那筆停掉，免得每天收到兩次；`token` 是合併後那筆的，網站換成它的設定頁。這個 Email 本來就在訂閱中時不改它、不回 `token`，寄綁定連結給信箱本人。

#### `myIssue`
**［線上驗證：閱讀碼不存在、格式不對］** 這位讀者這一期的個人版。

| 參數 | 必填 | 格式 |
|---|---|---|
| `v` | 是 | 閱讀碼 |
| `d` | 是 | 日期 |

回應：有的話 `{ ok: true, html }`；沒有或格式不對 `{ ok: false, msg: "" }`，網站改顯示共用版。`html` 是寄信時存的 Email 版面，2026-12-19 起網站直接放這個版面（和信件一樣）；更早的期數用 `personalize()` 換成網頁版面（見 [site/README.md](../site/README.md)）。

#### `loginStart`
**［本機測試］** LINE 登入或 LINE 訂閱的第一步：取得 6 位數號碼。

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `mode` | 否 | `subscribe` 或不帶 | `subscribe`：沒訂閱的人傳號碼後會直接訂閱；不帶：只登入，不會幫人訂閱 |
| `lang` | 否 | `en` 或不帶 | 新訂閱者的語言 |
| `tz` | 否 | 時區 | |
| `src` | 否 | `來源:落地頁` | 訂閱來源，網站算好帶上（見 [growth.md](growth.md)）；只在第一次訂閱時寫進 `source` 欄，格式不對就忽略 |

回應：`{ ok, code, session }`。`code` 是讀者要在 LINE 傳給官方帳號的 6 位數；`session` 拿去問 `loginPoll`。兩者存在 CacheService，10 分鐘後失效。

#### `loginPoll`
**［線上驗證：session 不存在、格式不對］［本機測試］** 問「讀者在 LINE 傳號碼了沒」。網站每幾秒問一次。

| 參數 | 必填 | 格式 |
|---|---|---|
| `session` | 是 | session |

| 回應 | 意思 |
|---|---|
| `{ ok: true, pending: true }` | 還在等 |
| `{ ok: true, token }` | 讀者傳了，這是他的 token（**只給一次**） |
| `{ ok: false, expired: true, msg? }` | 過期或不存在，請重新取號 |

#### `comment`
**［線上驗證：只驗 token 不存在］** 評分後留一句話。**會改資料**。

| 參數 | 必填 | 格式 |
|---|---|---|
| `token` | 是 | token |
| `date` | 是 | 日期 |
| `text` | 是 | 字串，空的會被拒絕 |

回應：`{ ok, msg }`。

#### `issue`
**［線上驗證］** 備援：直接從 GitHub 讀某一期（平常網站讀的是靜態頁）。

| 參數 | 必填 | 格式 |
|---|---|---|
| `date` | 是 | 日期 |

回應：`{ ok: true, date, title, html }`，或 `{ ok: false, msg }`（沒有這一期）。

#### `archive`
**［線上驗證］** 備援：列出各期（平常網站讀 [/archive.json](#archivejson)）。不用參數。

回應：`{ ok: true, items: [ { date, title } ] }`，新的在前。

### 要帶 key 的 API（只有自己的程式呼叫）

內文多帶一個 `key`，值是 `SEND_API_KEY`（GitHub secret、Cloudflare Pages secret、Apps Script 指令碼屬性三邊同一個值）。`key` 放在內文，不放網址。這些 API **全部［線上驗證］會擋下沒帶 key 的呼叫**；帶 key 的行為由 `tool/test_code_gs.js` 在本機測。

```bash
curl -sL -H 'Content-Type: text/plain' -d "{\"key\":\"$SEND_API_KEY\",\"api\":\"waveStatus\"}" "$APP"
```

**寄信程式（[tool/send_mail.js](../tool/send_mail.js)）用的：**

#### `subscribers`
有效的訂閱者。不用參數。回應：`{ ok, subscribers: [ { email, keys, token, last_sent, ref, line, lang, wave, tz } ] }`。

#### `greetLog`
節日祝福送過誰（[tool/greeting.js](../tool/greeting.js)，2026-12-27）。參數：`date`（節日那天）、`add`（送之前登記的代號，例如 `閱讀碼-m`、`閱讀碼-l`、`facebook`）、`remove`（沒送成，取消登記）；都不帶就只讀。回應：`{ ok, ids, added }`，`added` 是這次新登記到的，已經登記過的不會再出現，所以同一份不會送兩次。

#### `sent`
把一批讀者的 `last_sent` 設成某一期，避免重複寄。

| 參數 | 必填 | 格式 |
|---|---|---|
| `date` | 是 | 日期 |
| `emails` | 是 | 字串陣列（寄成功的人，可以是空陣列） |
| `items` | 否 | 陣列，每筆 `{ email, via?, line?, status?, note? }`：這批每個人的結果，寫進試算表「寄送明細」。`via` 是 `brevo`、`gmail`、`line`；`line: true` 表示同時推了 LINE；`status: "failed"` 是寄失敗（`note` 是原因），其他算寄出。不認得的 Email 不記，一次最多 500 筆 |

回應：`{ ok, updated, logged }`（改了幾列 `last_sent`、寫了幾筆寄送明細）；格式不對回 `{ ok: false, error: "bad args" }`。

#### `putIssue`
存這位讀者這一期的個人版。

| 參數 | 必填 | 格式 |
|---|---|---|
| `token` | 是 | token |
| `date` | 是 | 日期 |
| `html` | 是 | 字串 |

回應：`{ ok, v }`（閱讀碼）；`{ ok: false, error: "unknown token" | "bad args" }`。只留 60 天。

#### `runLog`
寫一筆寄送紀錄（後台「今天」頁看得到）。

| 參數 | 格式 | 說明 |
|---|---|---|
| `date` | 日期 | 寄的是哪一期 |
| `mode` | 字串 | `live`、`test` 等 |
| `total`、`sent`、`line`、`personalFail` | 數字 | 應寄、已寄、LINE 推播、個人版存檔失敗 |
| `errors` | 字串陣列 | 錯誤訊息 |

回應：`{ ok: true }`。

#### `socialLog`
寫一筆社群發文結果（後台「今天」的「社群發文」卡片看得到）。[tool/social_log.js](../tool/social_log.js) 呼叫：寄信時每個平台貼完一筆、手動補貼一筆、Threads 每週更新權杖一筆。

| 參數 | 格式 | 說明 |
|---|---|---|
| `date` | 日期 | 哪一期；權杖更新是那天的日期 |
| `platform` | 字串 | `telegram-zh`、`telegram-en`、`threads`、`facebook`、`instagram`、`threads-token`；短影音 `threads-video`、`facebook-video`、`instagram-reels`、`telegram-zh-video`；英文短影音 `threads-video-en`、`facebook-video-en`、`instagram-reels-en`、`telegram-en-video`；YouTube `youtube-shorts`、`youtube-shorts-en`（2026-12-02）（2026-11-23 才加進允許清單，之前短影音的紀錄都被擋下） |
| `status` | 字串 | `posted`（這次貼出）、`skipped`（之前已貼過）、`text`（圖片失敗改發純文字）、`failed`（沒貼出） |
| `note` | 字串 | 失敗原因或備註，最多 500 字 |
| `source` | 字串 | 哪個 Action 寫的（`mail`、`threads`、`telegram`、`facebook`） |

回應：`{ ok: true }`；參數不對 `{ ok: false, error: "bad socialLog" }`。

#### `healthState`
值班助理的記憶（2026-11-28）。不用參數。回應：`{ ok, state, hide, paused }`：`hide` 是後台首頁待辦收起來的（`homeHide`），`state` 是 healthTick 存的 `health_state`（`last` 最後一次檢查的時間戳、`items` 今天和昨天處理過的問題、`sum` 最後一次日報的日期），`paused`＝指令碼屬性 `HEALTH` 是 `off`。Telegram「📊 助理狀況」按鈕（[functions/telegram/webhook.js](../functions/telegram/webhook.js)）用。

#### `homeHide`
後台首頁〈待辦事項〉收起來、放回（2026-12-25）。參數：`k` 編號（英數字、`.`、`:`、`-`，3–60 字）、`on`（true 收起來、false 放回）。存在指令碼屬性 `home_hide`，35 天後自動丟掉、最多 120 個。回應：`{ ok, hide }`。

#### `reachLog`
寫各平台的曝光數字（後台「曝光」分頁）。[tool/reach.js](../tool/reach.js)（reach Action）每天呼叫一次。見 [reach.md](reach.md)。

| 參數 | 格式 | 說明 |
|---|---|---|
| `rows` | 陣列，最多 800 筆 | 每筆 `{ kind, platform, item, date, title?, url?, type?, value, extra? }`。`kind`：`post`、`audience`、`delivered`、`status`、`visits`、`page`、`ref`、`fbaud`（FB 短影音最近 14 天的觀眾輪廓，2026-12-03）；`extra` 存成 JSON，最多 1,500 字；`platform`：`telegram-zh`、`telegram-en`、`line`、`threads`、`facebook`、`instagram`、`site`；`item`：貼文編號或日期（英數字、`.`、`:`、`-`）；`date`：台北日期。格式不對的那一筆略過 |

同一組平台、種類、項目再寫一次是更新那一列（觀看數會增加）。回應：`{ ok: true, added, updated }`；`rows` 不是陣列或超過 800 筆 `{ ok: false, error: "bad reachLog" }`。

#### `evLog`
記一次訂閱步驟（2026-12-03，成長計畫 G-2026-11-30-1）。[functions/ev.js](../functions/ev.js)（網站訂閱框）和 [functions/go/line.js](../functions/go/line.js)（FB 留言的加 LINE 連結）轉進來。寫到試算表「訂閱步驟」：每天每種「事件｜頁面｜來源」一列，只加次數。

| 參數 | 格式 | 說明 |
|---|---|---|
| `e` | `box`、`line`、`email`、`google`、`tg`、`ok`、`go_line` | 看到訂閱框、按 LINE、按 Email 訂閱、按 Google、按 Telegram、網站上訂閱成功、點了 FB 留言的加 LINE 連結 |
| `p` | `home`、`issue`、`v`、`learn`、`podcast`、`company`、`tool`、`other`、`en`、`go` | 哪一種頁面（`go`＝`/go/line`） |
| `s` | 1–30 個英數字 `_ . -`，小寫 | 來源類別（`?src=` 冒號前，例：`facebook_comment`、`direct`） |

回應：`{ ok: true }`；格式不對 `{ ok: false, error: "bad evLog" }`；同時太多人寫 `{ ok: false, error: "busy" }`。不記 Email、不記是誰。

#### `adminFunnel`
後台〈訂閱人數〉「訂閱走到哪一步」的資料。不用參數。回應：`{ ok, today, rows: [ { date, event, page, src, count } ] }`（最近 14 天；來源 `check…`、`test…` 是上線驗證、測試時自己點的，不列）。

#### `adminReach`
後台「曝光」分頁的資料。不用參數。回應：`{ ok, today, updated, updatedAt, posts, audience, delivered, visits, pages, refs, status, fbaud }`：`posts` 是最近 30 天的貼文 `[ { date, platform, item, title, url, type, views, at, t, thumb, clip, slot, watch, fb } ]`（`t`＝發出時間（台北 `HH:MM`，沒有是空字串）、`thumb`＝縮圖網址（只收 https，沒有是空字串）、`clip`＝精華第幾支（不是精華是 0）、`slot`＝傍晚那支是 `'b'`，其他空字串；`watch`＝短影音留存 `{ avg_s, len_s, pct, skip3 }`；`fb`＝Facebook 的 `{ reach, link, likes, cm, sh, replays, follows, ret, male, o55, abroad }`，其他平台是 `null`；欄位見 reach.md），`fbaud` 是最新一列 FB 觀眾輪廓 `{ date, n, hours, g, age, region, abroad, country }`（沒有是 `null`），`audience`、`delivered`、`visits` 是最近 60 天每天的人數、送出則數、網站造訪 `[ { date, platform, value, extra } ]`（新的在前），`pages`、`refs` 是網站最近一次算的熱門頁面與來源 `[ { date, title, url, value, extra } ]`（由多到少），`status` 是每個平台最後一次抓的結果 `{ 平台: { date, ok, note, at } }`，`updated` 是最後寫入時間（`MM/dd HH:mm`，沒有資料是空字串），`updatedAt` 是同一個時間的毫秒數（沒有資料是 0）。

**LINE webhook（[functions/line/webhook.js](../functions/line/webhook.js)）用的。** 這幾個可以多帶 `profile`（`{ name, pic }`），處理完會把 LINE 顯示名稱與大頭貼存起來：

#### `lineFollow`
加好友或傳「訂閱」：用 LINE 訂閱。

| 參數 | 必填 | 格式 |
|---|---|---|
| `userId` | 是 | LINE userId |
| `lang` | 否 | `en` 或不帶 |

回應：`{ ok, created? , already?, lang, manage, msg }`。`manage` 是設定頁網址（回應裡不含 token）。

#### `lineBind`
Email 訂閱者傳「綁定 xxxxxxxx」：把 LINE 接到他的訂閱上。

| 參數 | 必填 | 格式 |
|---|---|---|
| `code` | 是 | 綁定碼 |
| `userId` | 是 | LINE userId |

回應：`{ ok, lang, msg }`。

#### `lineUnbind`
封鎖官方帳號或傳「取消」。

| 參數 | 必填 | 格式 |
|---|---|---|
| `userId` | 是 | LINE userId |

回應：`{ ok, n, lang, msg }`（`n`：影響幾筆）。

#### `lineManage`
「我的設定」「今天這期」要用的資料。

| 參數 | 必填 | 格式 |
|---|---|---|
| `userId` | 是 | LINE userId |

回應：`{ ok, lang, manage, email, view }`；沒訂閱 `{ ok: false, lang, msg }`。

#### `lineLogin`
讀者在 LINE 傳了 6 位數號碼：把他的 token 交給等待中的 session。

| 參數 | 必填 | 格式 |
|---|---|---|
| `code` | 是 | 登入號碼 |
| `userId` | 是 | LINE userId |

回應：`{ ok, joined, lang, msg }`（`joined`：這次順便訂閱了）。

#### `lineSetLang`
讀者在 LINE 傳「English」或「中文」。

| 參數 | 必填 | 格式 |
|---|---|---|
| `userId` | 是 | LINE userId |
| `lang` | 是 | `zh`／`en` |

回應：`{ ok, lang, msg }`。

**部署與分時段寄送用的：**

#### `ensureTriggers`
確認每小時的 `waveTick` 觸發器存在，沒有就建立。[apps-script.yml](../.github/workflows/apps-script.yml) 每次部署後呼叫。不用參數。回應：`{ ok, created }`。

#### `waveStatus`
看分時段寄送的狀態。不用參數。回應：`{ ok, trigger, today, europe, americas, shortEn, readers }`（`trigger`：觸發器在不在；`europe`／`americas`：今天這個時段觸發的時間；`shortEn`：今天觸發英文短影音發文的時間；`readers`：各時段人數）。

#### `setSecret`
部署時把金鑰存進指令碼屬性。

| 參數 | 必填 | 格式 |
|---|---|---|
| `name` | 是 | 只接受 `BREVO_API_KEY`、`GOOGLE_CLIENT_ID` |
| `value` | 是 | `BREVO_API_KEY`：20–200 個英數、底線或連字號；`GOOGLE_CLIENT_ID`：`….apps.googleusercontent.com` |

回應：`{ ok: true }`，或 `{ ok: false, error: "bad secret" }`。

**後台用的**（由 [後台 API](#後台-apiadminapi) 轉呼叫，讀者一律用閱讀碼代表，不回傳 token）：

#### `adminOverview`
不用參數。回應：`{ ok, today, sources: [ { source, total, active, new30 } ], active, byChannel: { email, line, both }, new7, left7, sentToday, days: [ { date, joined, left } ], runs, ratings, social, waves }`。`sources` 是訂閱來源統計（不含還停在待確認的；`source` 空字串＝沒有紀錄）。`runs` 是寄送紀錄最近 80 筆（`{ time, date, mode, total, sent, line, personalFail, errors }`）。`social` 是社群紀錄最近 14 期（`{ days: [ { date, p: { 平台: { status, ok, time, note } } } ], token, events: [ { at, date, platform, status, note } ] }`；`events` 是每一筆原樣，`at` 是寫入時間 ISO（UTC），2026-12-04 起）。`waves` 的每個時段另外有 `unsent`：今天還沒收到的讀者 `[ { id, name } ]`（最多 30 位，後台點開寄信那一項時列出），和 `late`：今天這個時段寄出以後才訂閱的人數（不算在 `active`，確認時的歡迎信已附最新一期；寄出時間＝亞洲今天第一次 `live` 寄送、歐洲美洲 `dispatched`，`none` 時今天新訂閱的都算）。`waves` 是每個寄送時段的有效讀者數與今天已寄幾位：`{ asia: { active, sent }, europe: { active, sent, dispatched }, americas: { active, sent, dispatched } }`，`dispatched` 是 waveTick 今天觸發的時間（ISO）、`none`（那個時段沒有讀者）或空字串（還沒觸發）。

#### `adminList`
不用參數。回應：`{ ok, subscribers: [ … ], activity: [ { time, kind, id, how, active } ] }`，新訂閱的在前；`activity` 是最近 30 筆訂閱動態（新的在前，見 data.md「訂閱動態」）。subscribers 每筆 `{ id, email, lineName, linePic, channel, status, keys, created, updated, lastSent, referredBy, ref, lang, wave, tz, source }`：`lang` 是 `zh`／`en`，`wave` 是 `asia`／`europe`／`americas`，`tz` 是訂閱時網站偵測到的時區（空字串＝沒有偵測到）。

#### `adminDetail`

| 參數 | 必填 | 格式 |
|---|---|---|
| `id` | 是 | 閱讀碼 |

回應：`{ ok, sub, ratings, wishes, referrals, deliveries }`。`deliveries` 是最近 60 天，新的在前，每筆 `{ date, status?, channel?, via?, note?, personal? }`：`status` 等欄位來自寄送明細（2026-11-21 起才有），`personal: true` 表示有那天的個人版。

#### `adminAction`

| 參數 | 必填 | 格式 | 說明 |
|---|---|---|---|
| `id` | 是 | 閱讀碼 | |
| `act` | 是 | `link`／`stop`／`resume`／`delete` | 寄登入連結、停用、恢復、刪除所有資料；待確認（`pending`）的讀者按 `resume` 就是直接開通 |
| `who` | 是 | Email | 誰按的（寫進後台紀錄） |

回應：`{ ok, msg, deleted? }`。

#### `adminFeedback`
不用參數。回應：`{ ok, ratings: [ { time, date, v, text, id, name, channel } ], wishes: [ { time, date, text, id, name, channel } ] }`。

#### `adminMenu`
不用參數。回應：`{ ok, today, active, counts, history }`（各菜單項目有幾位有效訂閱者；第一次開啟當天會寫一筆「菜單紀錄」）。

#### `adminLog`
寄信按鈕按下時先寫一筆紀錄。

| 參數 | 必填 | 格式 |
|---|---|---|
| `who` | 是 | Email |
| `act` | 是 | `mail-test`／`mail-live`／`mail-resend`／`auto-fix`（值班助理自己修之前記的，`who`＝「值班助理」，見 [docs/admin.md](admin.md)〈值班助理〉）／`chat-action`（Telegram AI 助理的「✅ 確認」，`who`＝「AI 助理」）／`fb-reply`（Telegram 留言卡片送出 Facebook 回覆，`who`＝「Telegram」，見〈留言回覆〉） |
| `note` | 否 | 字串 |
| `id` | `mail-resend` 時必填 | 閱讀碼（16 碼）；要是有效訂閱者，否則不寫紀錄、回 `ok: false`。紀錄的 target 欄存閱讀碼，不存 Email |

回應：`{ ok: true }`。

#### `adminRole`
後台 API 查一位登入者的角色（每位每 60 秒最多問一次）。

| 參數 | 必填 | 格式 |
|---|---|---|
| `email` | 是 | Cloudflare Access 驗證過的 Email |

回應：`{ ok: true, role, name, notify }`。`role` 是 `owner`（`ADMIN`）、`admin`、`support`、`viewer`，不在「管理者」表上是空字串。

#### `adminTeam`
後台「管理者」頁的資料。

| 參數 | 必填 | 格式 |
|---|---|---|
| `who` | 是 | 登入者 Email |

回應：`{ ok: true, team: [ { email, role, name, added, addedBy, notify } ], audit: [ { time, who, act, target, note } ] }`。擁有者拿到全部人員（第一筆是擁有者自己）和最近 100 筆後台紀錄；其他人只拿到自己那一筆，`audit` 是空的。

#### `adminTeamSave`
新增、修改、移除後台人員，或改自己的通知信開關。每次都寫一筆後台紀錄（`team-add`／`team-update`／`team-remove`／`team-notify`）。

| 參數 | 必填 | 格式 |
|---|---|---|
| `who` | 是 | 登入者 Email；`add`／`update`／`remove` 只有擁有者能做（這裡和後台 API 各擋一次） |
| `op` | 是 | `add`／`update`／`remove`／`notify` |
| `email` | `add`／`update`／`remove` 必填 | 對象的 Email；不能是擁有者 |
| `role` | `add`／`update` 必填 | `admin`／`support`／`viewer` |
| `name` | 否 | 顯示名稱，最多 40 字 |
| `notify` | 否 | `true`／`false`；`notify` 時改的是 `who` 自己的開關。檢視者不能打開 |

回應：`{ ok, msg }`。

---

## 二、Cloudflare Pages Functions

程式在 [functions/](../functions/)，跟著網站一起部署。檔案路徑就是網址。

### `/line/webhook`
[functions/line/webhook.js](../functions/line/webhook.js)　**［線上驗證：沒簽章回 401］**

LINE 平台把官方帳號收到的事件 `POST` 到這裡。

- **驗證**：標頭 `X-Line-Signature` 要等於用 `LINE_CHANNEL_SECRET` 對內文算的 HMAC-SHA256（base64）。不對回 `401`。
- **內文**：LINE 的 webhook 格式 `{ "events": [ … ] }`。
- **處理**：加好友、封鎖、文字訊息（訂閱、設定、最新、取消、English／中文、6 位數號碼、`綁定 xxxxxxxx`、怎麼用）。對應到上面的 `lineFollow`、`lineUnbind`、`lineManage`、`lineLogin`、`lineBind`、`lineSetLang`。指令表見 [docs/line.md](line.md)。

### `/mail/wave`
[functions/mail/wave.js](../functions/mail/wave.js)　**［線上驗證：沒 key 回 401、GET 回 200］**

Apps Script 每小時的 `waveTick` 在倫敦、紐約早上呼叫，這裡再觸發 `mail.yml`；紐約早上 8 點的 `short-en` 觸發 `short.yml` 發今天的英文短影音（`action=post`、`issue=issues/日期/en`、`scheduled=yes`）；台北 17–20 點（稿子推上來後）的 `short-b` 觸發 `short.yml` 發傍晚那支中文短影音（`issue=issues/日期/b`）；`clip`（`n`＝1–6，1–3 早上那支、4–6 傍晚那支；一大早 3、4 點（昨天傍晚那支的精華 5、6）、9 點起（早上那支的精華 1），下午 3 點起：15 點精華 2、16 點精華 3、傍晚那支完整版發出後一小時精華 4，隔天 3、4 點那兩支的 `date` 是昨天）觸發 `clips.yml` 發精華。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | `{ "key": SEND_API_KEY, "wave": "europe" \| "americas" \| "short-en" \| "short-b" \| "clip" \| "greeting", "date": "YYYY-MM-DD", "n": 1–8 }`（`date` 只有 `short-en`、`short-b`、`clip`、`greeting` 要；`n` 只有 `clip` 要），`Content-Type: application/json` | `200 { ok: true, wave }`；`401 unauthorized`；`400 bad wave`／`bad date`／`bad n`／`bad json`；`502`（GitHub 拒絕） |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/api`（網站 API 轉送）
[functions/api.js](../functions/api.js)　**［線上驗證：轉送 page、格式不對回 400、GET 回 200］**

網站呼叫 Apps Script 的中繼站（2026-12-14）：大陸連不到 `script.google.com`，訂閱框、設定頁、登入原本都直接呼叫它，大陸讀者按了沒反應。`site/index.html` 的 `api()` 改成先呼叫這裡，這裡把內文原封不動轉給 Apps Script、回應原封不動傳回；這裡連不上或回非 200 時，網站再直接呼叫 Apps Script。不加任何金鑰，能做的事和直接呼叫 Apps Script 一樣。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | 和〈一、Apps Script API〉完全一樣的 JSON（純文字），最多 64 KB | `200`，Apps Script 的 JSON 原樣；`400 { ok:false, msg:"bad json" }`；`413 too large`；`502 upstream`（Apps Script 連不上或回的不是 JSON） |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/ev`
[functions/ev.js](../functions/ev.js)

網站訂閱框的匿名計數（2026-12-03）：`site/index.html` 的 `ev()` 用 `navigator.sendBeacon` 送來，每次開頁每種最多一次。檢查格式後用 `SEND_API_KEY` 轉給 Apps Script `evLog`（背景送，不等它）。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | `{ "e": "box" \| "line" \| "email" \| "google" \| "tg" \| "ok", "p": 頁面種類, "s": 來源類別 }`（純文字 JSON） | `204`；格式不對 `400 bad event`／`bad json` |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/go/line`
[functions/go/line.js](../functions/go/line.js)

加 LINE 好友的短連結（2026-12-03）：FB 影片留言用它（`tool/short_post.js` 的 `commentOf`）。點了先記一次 `evLog`（事件 `go_line`、頁面 `go`、來源 `src`），再轉到 LINE 加好友畫面（加好友就完成訂閱）。

| 方法 | 參數 | 回應 |
|---|---|---|
| `GET` | `src`：來源類別（例：`facebook_comment`、`facebook_clip`）；`v`：哪一支影片（日期，傍晚那支多 `b`，只給發文程式判斷留言貼過沒） | `302` 到 `https://line.me/R/ti/p/@<LINE 帳號>`；讀不到 `/line.json` 就 `302` 到首頁 `/?src=` |

### `/video/日期.mp4`
[functions/video/[file].js](../functions/video/[file].js)

LINE 影片卡的影片（2026-12-27）。iPhone 只播能分段給的影片，fiveminute-shorts.pages.dev 的靜態檔不理 `Range`，所以由這裡分段回。

| 方法 | 參數 | 回應 |
|---|---|---|
| `GET`、`HEAD` | 檔名 `YYYY-MM-DD.mp4` 或 `YYYY-MM-DD-b.mp4`；標頭 `Range`（選用） | 有 `Range`：`206` 那一段；沒有：`200` 整支；超出範圍 `416`；檔名不對或影片過期（只留 7 天）`404` |

### `/health/tick`
[functions/health/tick.js](../functions/health/tick.js)　**［線上驗證：沒 key 回 401、GET 回 200］**

值班助理（2026-11-27）。Apps Script 每小時的 `healthTick` 呼叫，帶上次的 `state`；這裡用後台同一套規則（`site/admin/rules.js`）檢查今天的每一項，能自己修的就修、其他的叫醒 Claude 的值班助理 routine，Telegram 私訊使用者，回傳新的 `state` 讓 Apps Script 存回去。詳見 [docs/admin.md](admin.md)〈值班助理〉。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | `{ "key": SEND_API_KEY, "state": {…} }` | `200 { ok, state, fixed, escalated, recovered, problems, messages, sent }`；`401 unauthorized`；`500`（沒設 `TELEGRAM_OWNER_CHAT`：沒辦法通知就不動手） |
| `POST` | `{ "key", "dry": true }` | 只判斷、回傳「會做什麼」，不修、不私訊、不叫 Claude |
| `POST` | `{ "key", "test": "dm" }` | 送一則測試私訊 |
| `POST` | `{ "key", "test": "report", "date"? }` | 現在私訊一份日報（預設昨天），回傳 `{ ok, text }` |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/comments/tick`
[functions/comments/tick.js](../functions/comments/tick.js)　**［線上驗證：沒 key 回 401、GET 回 200］**

留言回覆（2026-12-03）。Apps Script 每 15 分鐘的 `commentTick` 呼叫，帶上次的 `state`；這裡讀 Facebook 粉專最近 7 天貼文和影片的新留言，每則附 Gemini 寫的建議回覆私訊使用者（Telegram 卡片，按鈕在 `/telegram/webhook`），回傳新的 `state` 讓 Apps Script 存回 `comment_state`。詳見 [docs/admin.md](admin.md)〈留言回覆〉。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | `{ "key": SEND_API_KEY, "state": { since, seen } }` | `200 { ok, posts, sent, waiting, failed, errors, state }`；`401 unauthorized`；沒有粉專權杖 `200 { ok: false, error: "no FB_PAGE_TOKEN", state }`；Facebook 讀不到 `200 { ok: false, error, state }`（state 照舊）；沒設 `TELEGRAM_OWNER_CHAT` `500` |
| `POST` | `{ "key", "dry": true, "suggest"?: true }` | 只回傳 `{ ok, dry, posts, errors, waiting, would: [{ post, text, at, toOurs, reply?, note?, model? }] }`（不含留言者名字；`suggest` 時附 Gemini 的建議），不私訊、不改記憶。health.yml `comments` 用（帶 `suggest`） |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/telegram/webhook`
[functions/telegram/webhook.js](../functions/telegram/webhook.js)　**［線上驗證：沒帶驗證碼回 403、GET 回 200］**

值班助理 bot 的按鈕（2026-11-28）。Telegram 收到使用者私訊 bot 的訊息或按鈕時呼叫這裡。

| 方法 | 內文 | 回應 |
|---|---|---|
| `POST` | Telegram 的 Update（`message`、`callback_query`），標頭 `X-Telegram-Bot-Api-Secret-Token`＝`lib/tg_secret.mjs` 由 `SEND_API_KEY` 算出的值 | `200 ok`（先回、背景處理）；驗證碼不對 `403`；沒設定 `500`。只回覆 `TELEGRAM_OWNER_CHAT`：直接打字 → AI 助理（`lib/assistant_chat.mjs`，Gemini 查資料回答；要改程式的叫醒 Claude 值班助理 `mode: chat`）；AI 助理提議的「✅ 確認」（`ai:m:<時段>`、`ai:p:<平台>`、`ai:s`）→ 先寫 `adminLog`，再觸發 `mail.yml`、`threads.yml`／`facebook.yml`／`telegram.yml` 或 `site.yml`；Facebook 留言卡片（`/comments/tick` 發的）的「✅ 送出」「🔄 換一個」「🙈 不回」（`cm:s:`／`cm:r:`／`cm:x:`＋留言編號）、直接回覆卡片＝用打的字回覆 → 送出前確認粉專還沒回過、先寫 `adminLog`（`fb-reply`），再用粉專身分回覆；8 個選單按鈕或指令（`/status`、`/report`、`/stats`、`/shorts`、`/research`、`/readers`、`/learning`、`/weekly`、`/help`，見 [lib/bot_views.mjs](../lib/bot_views.mjs)）；「🔄 重新整理」改寫原來那則狀況；週報建議的「✅ 同意」「❌ 不要」（`ap:`／`rj:`＋建議編號）→ 觸發 `approve.yml`；值班助理修法的「✅ 合併」「❌ 不要」「↩️ 撤回」（`fx:m:`／`fx:n:`＋分支名稱、`fx:r:`＋合併的 commit）→ 觸發 `fix.yml`；其他 → 說明 |
| `GET` | 無 | `200`，一行字（確認端點存在） |

### `/u`（一鍵退訂）
[functions/u.js](../functions/u.js)　**［線上驗證：GET 轉址、POST 格式不對回 400］**

| 方法 | 網址 | 做什麼 |
|---|---|---|
| `POST` | `/u?t=<token>` | 信箱的「取消訂閱」按鈕（`List-Unsubscribe-Post: One-Click`）。呼叫 `unsubscribe`。回 `200 unsubscribed`；token 格式不對 `400` |
| `GET` | `/u?t=<token>` | 有人直接點開：`302` 轉到設定頁 `/?t=<token>`，讓他自己按（避免信箱的連結掃描器誤觸退訂） |

### `_middleware.js`（所有網址）
[functions/_middleware.js](../functions/_middleware.js)　**［線上驗證：www 轉址］**

`fiveminute-5hu.pages.dev`（舊網址）和 `www.fiveminute.today` 一律 `301` 轉到 `https://fiveminute.today`，路徑與參數照帶；只有 `/line/` 不轉。

### 後台 API（`/admin/api/*`）
[functions/admin/api/[[path]].js](../functions/admin/api/[[path]].js)　**［線上驗證：沒登入被擋］**

- **驗證**：兩層。Cloudflare Access 先擋（沒登入 `302` 到登入頁）；程式再自己驗一次標頭 `Cf-Access-Jwt-Assertion` 的簽章與收件對象，不過回 `403`。
- **寫入類**（`POST`）還要帶標頭 `X-Admin: 1`，內文是 JSON。
- **角色**：擁有者是 Pages secret `ADMIN_EMAILS`（沒設＝程式裡的預設），其他人看 `adminRole`；不在名單上回 `403`。每個路徑、每個動作依角色擋（沒權限回 `403`，`msg` 寫是哪個角色），檢視者拿到的讀者 Email 只留前兩個字和網域（`ju***@gmail.com`）、LINE 名稱只留第一個字、沒有大頭貼和 Brevo 送達。權限表見 [admin.md〈後台人員與權限〉](admin.md#後台人員與權限)。

| 方法與路徑 | 參數 | 轉呼叫 | 回應 |
|---|---|---|---|
| `GET /admin/api/me` | 無 | `adminRole` | `{ ok, who, role, name, perms }`；`perms` 是這個角色能做的事（`full`、`act:link`、`act:stop`、`act:resume`、`act:delete`、`mail:test`、`mail:live`、`mail:resend`、`team`） |
| `GET /admin/api/team` | 無 | `adminTeam` | 同 `adminTeam` |
| `POST /admin/api/team` | `{ op, email?, role?, name?, notify? }` | `adminTeamSave` | `{ ok, msg }`；`notify` 以外只有擁有者能做 |
| `GET /admin/api/overview` | 無 | `adminOverview`，加上 LINE 用量、最新一期、最新英文版 | 同 `adminOverview`，多 `who`、`lineQuota`、`latest: { date, subject, items }`、`en: { date, subject }`（讀不到是 `null`） |
| `GET /admin/api/subscribers` | 無 | `adminList` | `{ ok, subscribers }` |
| `GET /admin/api/subscriber?id=<閱讀碼>` | `id` | `adminDetail` | `{ ok, sub, ratings, wishes, referrals, deliveries, brevo }`；`brevo` 是 `{ byDate: { 日期: { delivered?, problem?, deferred? } } }`、`{ error }`，或沒有 Email／沒設 `BREVO_API_KEY` 時是 `null`（只看主旨以 📬 開頭的日報，不回傳開信與點擊） |
| `GET /admin/api/feedback` | 無 | `adminFeedback` | `{ ok, ratings, wishes }` |
| `GET /admin/api/menu` | 無 | `adminMenu` | `{ ok, today, active, counts, history }` |
| `GET /admin/api/reach` | 無 | `adminReach` | 同 `adminReach`（只有數字，所有角色都能看） |
| `GET /admin/api/funnel` | 無 | `adminFunnel` | 同 `adminFunnel`（訂閱每一步的匿名次數，所有角色都能看） |
| `POST /admin/api/reach` | `{}` | GitHub：觸發 `reach.yml`（要 `full` 權限；最近一次還沒跑完就不再觸發） | `{ ok, msg, running? }` |
| `GET /admin/api/health` | 無 | `healthState` | 值班助理的記憶 `{ ok, state, hide, paused }`（〈助理〉分頁、首頁待辦；沒有讀者資料，所有角色都能看） |
| `POST /admin/api/home` | `{ op: 'fix', key: 今天的哪一項（例如 short）}`、`{ op: 'hide', k: 編號, on }` | 首頁待辦的重跑（要 `full` 權限，寄信那幾項還要 `mail:live`；重新看一次狀態，好了或正在跑就不動，先寫後台紀錄 `home-fix` 再觸發 GitHub）、收起來（Apps Script `homeHide`）；[functions/admin/api/home.js](../functions/admin/api/home.js) | `{ ok, msg }`、`{ ok, hide }` |
| `GET /admin/api/career` | — | 「求職投遞紀錄」試算表的 Apps Script（只有擁有者；帶 Pages secret `CAREER_KEY` 才有每一筆紀錄 `rows`，沒設只有數字）；老闆 App〈求職〉 | `{ ok, total, week, lastWeek, month, lastDate, byStatus, byChannel, daily, rows?, app? }` |
| `POST /admin/api/boss` | `{ ops: [{ t: 'seen' \| 'drop' \| 'ask' \| 'day' \| 'card' \| 'note', k: 編號, v: 1 \| 0，card 和 note 是內容 }] }`（最多 300 筆） | 求職試算表的 Apps Script（只有擁有者）；〈總覽〉勵志讀過、求職放掉、追過了、英文考過的卡片和寫的一句話，手機電腦同步，讀的時候在 `career` 的 `app`。獨立一檔 [functions/admin/api/boss.js](../functions/admin/api/boss.js) | `{ ok, msg? }` |
| `POST /admin/api/plan` | `{ id: 計畫編號（G-日期-序號）, action: 'start' \| 'drop' \| 'done' }` | GitHub：觸發 `plan.yml`（要 `rules` 權限；〈研究員〉的開始執行、不做、我做完了；見 docs/growth-system.md） | `{ ok, msg }` |
| `POST /admin/api/project` | `{ id: 專案 id（research/projects.json）, action: 'ok' \| 'no' \| 'cancel' \| 'resume' \| 'pick' \| 'redo' \| 'go' \| 'edit' \| 'did', n: 第幾張（pick）, note: 要改什麼（edit） }` | GitHub：觸發 `project.yml`（只有擁有者；〈總覽 › 日曆〉的可以做、不做、取消祝福、恢復） | `{ ok, msg }` |
| `POST /admin/api/rerun` | `{ wf: 排程檔名（例如 short.yml）}` | GitHub：那個排程最近一次失敗的工作重跑（`rerun-failed-jobs`；只有擁有者；文件檢查、核准、計畫不接受；正在跑或沒失敗就不動）；老闆 App〈待決定〉的「重跑」 | `{ ok, msg }` |
| `GET /admin/api/english` | — | GitHub 上的 `state/english.json`（`tool/english.js` 每天產生）：老闆 App〈英文〉的每日短聽力（前三支，第一支是今天）和想聽久一點的長節目（`long: true`），公開 YouTube 影片，沒有讀者資料 | `{ ok, updated, date, picks: [{ id, channel, tag, title, zh, why, start, seg, minutes, published, sec, long, notes: { who, before, quiz: [{ q, o, a, t, x }], ph: [{ k, en, zh, t, ex, exzh }], hear } }], feedback: { 影片ID: { v, at, channel, title, tag } } }` |
| `GET /admin/api/aud` | — | 國泰、玉山官網的牌告，歷史是台灣銀行（FinMind），存 10 分鐘（`lib/aud.mjs`）：〈匯率〉1 澳幣要付多少台幣、和 30 天／90 天／一年平均比、各家銀行的價格。公開資料，沒有讀者資料 | `{ ok, price, bank, at, sig, label, why, pos, per, banks, series }` |
| `POST /admin/api/english` | `{ id: YouTube 影片 ID, v: 1（喜歡）／-1（不對味）／0（取消）}` | GitHub：觸發 english.yml 記下回饋（只有擁有者；不對味的是今天這段就重挑）；老闆 App〈英文〉 | `{ ok, msg }` |
| `POST /admin/api/rules` | `{ id: 建議編號, decision: 'approve' \| 'reject' }` | GitHub：觸發 `approve.yml`（要 `rules` 權限＝擁有者、管理員；和 Telegram 的同意按鈕同一條路） | `{ ok, msg }` |
| `GET /admin/api/runs` | 無 | GitHub：最近 8 次 `mail.yml` | `{ ok, ready, runs: [ { id, event, status, conclusion, created, url, title } ] }` |
| `GET /admin/api/jobs` | 無 | GitHub：`mail.yml`、`short.yml`、`markets.yml`、`data.yml`、`threads.yml`、`reach.yml`、`docs.yml`、`site.yml` 各最近 5 次（同一個 `MAIL_DISPATCH_TOKEN`，只讀） | `{ ok, ready, jobs: { 檔名: [ { id, event, status, conclusion, created, url, title } ] 或 { error } } }`；沒設權杖時 `ready: false`、`jobs: {}` |
| `GET /admin/api/quota` | 無 | `lib/quota_live.mjs`（2026-12-19）：助手今天問了幾題、交給 Claude 幾次（12-24，Cloudflare 快取計數）、GitHub 今天的執行次數（`MAIL_DISPATCH_TOKEN`，只讀）、Facebook API 用量 %（`FB_PAGE_TOKEN` 查粉專 id，讀回應標頭）、Apps Script `adminOverview`（發文紀錄、Email 訂閱數）、`fiveminute-shorts.pages.dev/日期[-b]-tts.json`（語音用量） | `{ at, items: { tts: { used, limit, unit, pct, videos, since, models: [{ m, used, limit }] }, actions: { used, limit: null }, facebook: { used, limit: 100, pct }, youtube, fbPosts: { used }, gmail } }`；查不到的項目是 `{ err }` |
| `POST /admin/api/assistant` | 擁有者、`X-Admin: 1` | 後台右上角的助手：`{ text, history, view }`、`{ act }`、`{ claude, text }`。見 [admin.md](admin.md)〈後台的助手〉 |
| `GET /admin/api/morning` | 無 | `lib/morning_data.mjs`：〈早晨日報〉（2026-12-23 起文章在網站 /supply/，路徑沿用 morning）。GitHub 上的 data/watch/channels.json 與 state/watch.json、網站的 /supply/index.json（真的上線的）、YouTube RSS、watch.yml 執行紀錄（`MAIL_DISPATCH_TOKEN`） | `{ site, total, posts: [{ id, slot, at, url, head, channel, file, live }], scheduled: [{ 同 posts, late, message }], settings, channels: [{ key, name, url, videos: [{ id, title, published, state, slot, why, tries }] }], runs: [{ at, status, conclusion, event, url }], errors: [] }` |
| `POST /admin/api/action` | `{ id, act }`，`act` 是 `link`／`stop`／`resume`／`delete` | `adminAction` | `{ ok, msg }` |
| `POST /admin/api/mail` | `{ mode: "test" \| "live" \| "resend", issue?, id?, confirm? }` | 先 `adminLog`，再觸發 `mail.yml` | `{ ok, msg }` |

`/admin/api/mail`：`test` 只寄給管理者，`issue` 可以是任何一期（`issues/YYYY-MM-DD`）；`live` 是補寄，只能寄今天這期、只寄給今天還沒收到的人，而且 `confirm` 要等於「補寄」。`resend` 是單獨重寄：今天這期只寄給閱讀碼 `id` 那一位（mail.yml `only`），今天收過也再寄，`confirm` 要等於「重寄」。後台紀錄寫不進去就不會寄。

完整說明：[docs/admin.md](admin.md)。

---

## 三、靜態 JSON（網站部署時產生）

由 [tool/build_site.js](../tool/build_site.js) 和 [site.yml](../.github/workflows/site.yml) 在部署時寫好，任何人都能 `GET`。**［全部線上驗證］**

#### `/latest.json`
首頁「最新一期」卡片。英文版在 `/en/latest.json`。

```json
{ "date": "2026-11-13", "subject": "📬 11/13｜…", "headline": "", "takeaways": ["…", "…", "…"], "items": 8 }
```

只放給讀者看的欄位：`summary.json` 的 `notes`、`dropped` 不會出現；`headline` 有沒查證的說法或超過 90 字會變成空字串；`items` 是從各區塊數出來的（新聞加 Podcast）。

#### `/archive.json`
往期列表。英文版在 `/en/archive.json`。`{ "ok": true, "items": [ { "date": "2026-11-13", "title": "11/13｜…" } ] }`，新的在前。

#### `/issues/<日期>/issue.json`
`{ "date", "title" }`。舊網址 `/?issue=日期` 用它判斷有沒有靜態頁。英文版在 `/en/issues/<日期>/issue.json`。

#### `/menu.json`
訂閱菜單（來源檔 [site/menu.json](../site/menu.json)）。`{ "groups": [ { "id", "label", "en", "desc", "items": [ { "key", "label", "desc", … } ] } ] }`。第一組 `core` 是每日精選的區塊；其他是 `pod:`、`yt:`、`nba:`、`topic:` 開頭的追蹤項目。`subscribe`、`savePrefs` 的 `keys` 就是這裡的 `key`。

#### `/line.json`、`/telegram.json`、`/google.json`
部署時從金鑰產生：`{ "basicId": "@208hbnot", "displayName": "早上五分鐘" }`、Telegram 頻道名稱、Google 用戶端 ID（`{ "client_id": "….apps.googleusercontent.com" }`）。檔案不存在時，網站不顯示那個訂閱方式（沒有 `/google.json` 就沒有 Google 按鈕）。

其他：`/sitemap.xml`、`/robots.txt`、RSS 訂閱源 `/rss.xml` 與 `/en/rss.xml`（RSS 2.0，最近 30 期）**［線上驗證 2026-11-26］**、名詞解釋 `/learn/`、`/learn/<slug>/` 與節目頁 `/podcasts/`、`/podcasts/<slug>/`（網頁，英文在 `/en/` 底下；slug 見 [content/glossary.json](../content/glossary.json)、[content/podcasts.json](../content/podcasts.json)）**［線上驗證］**、每期的 `/issues/<日期>/`（網頁）、`/issues/<日期>/fiveminute-<日期>.pdf`、`/issues/<日期>/og.png`（分享圖）、`/issues/<日期>/social.png` 與 `social-story.png`（社群圖卡，最近 3 期才有）。不存在的網址回 `404`（`404.html`；`/en/` 底下是英文外框的 `en/404.html`）。

---

## 代號格式

| 名稱 | 格式 | 從哪來 | 能做什麼 |
|---|---|---|---|
| token | 32 個十六進位字元 | 訂閱時隨機產生，存在試算表 | **等於讀者的密碼**：能看、能改、能退訂。出現在設定頁網址 `/?t=`，網站記在瀏覽器的 `fm_t` |
| 閱讀碼（`v`、`view`、`id`） | 16 個十六進位字元 | `sha256("view:" + token)` 的前 8 個位元組 | 只能看這位讀者的個人版。後台用它代表讀者，拿到也改不了設定 |
| 綁定碼（`lineCode`） | 8 個十六進位字元 | `sha256("line:" + token)` 的前 8 碼 | Email 訂閱者在 LINE 傳「綁定 xxxxxxxx」 |
| 推薦碼（`ref`） | 8 碼 | 第一次需要時產生 | 推薦連結 `/?ref=` |
| 登入號碼（`code`） | 6 位數字 | `loginStart` | 10 分鐘內在 LINE 傳給官方帳號 |
| session | 32 個十六進位字元 | `loginStart` | `loginPoll` 用，10 分鐘 |
| LINE userId | `U` 加 32 個十六進位字元 | LINE 平台 | 只在 webhook 和試算表之間用，不出現在網站 |
| 日期 | `YYYY-MM-DD` | | 台北時間的日期 |

---

## 驗證紀錄

| 日期 | 做了什麼 | 結果 |
|---|---|---|
| 2026-11-15 | `node tool/check_api.js`（正式站） | 55 項通過 |
| 2026-11-15 | `node tool/check_docs.js` | 通過 |
| 2026-11-15 | `node tool/test_code_gs.js` | 通過 |

**沒有自動驗證、要知道的限制：**

- 會寄信的（`subscribe`、`manageLink`、`lineAddEmail` 的成功路徑）和會改資料的成功路徑，沒有對正式站測；只在本機用假的試算表測。要實測請用自己的信箱訂閱一次。
- 帶 key 的 API 在正式站只驗了「沒帶 key 會被擋」。回應欄位是照程式碼寫的，並由 `check_docs.js` 確認每個 API 和參數都有寫到。
- 後台 API 登入後的回應沒有自動測（需要 Cloudflare Access 的登入）。
- `/line/webhook` 的指令處理沒有對正式站測（需要 LINE 平台的簽章）。

改了任何 API、端點或欄位：先改這份文件，跑上面三個指令，全部通過再推上去。[docs.yml](../.github/workflows/docs.yml) 會在推上 `main` 後自動再跑一次 `check_docs.js`。
