# 資料：存在哪裡、長什麼樣子

← 回到 [總覽](../README.md)　｜　怎麼讀寫這些資料：[docs/api.md](api.md)

系統沒有傳統的資料庫。資料分在四個地方：

| 地方 | 放什麼 | 誰能讀寫 |
|---|---|---|
| [Google 試算表](#一google-試算表讀者資料) | 讀者資料：訂閱者、評分、想追、個人版、寄送紀錄、寄送明細、社群紀錄、曝光紀錄、後台紀錄、菜單紀錄 | 只有 Apps Script（[apps-script/Code.gs](../apps-script/Code.gs)） |
| [Apps Script 的暫存與屬性](#二apps-script-的暫存與屬性) | 登入號碼、金鑰、當天的觸發紀錄 | 只有 Apps Script |
| [這個 repo 的檔案](#三repo-裡的資料檔) | 每一期的內容、抓回來的原始資料、推薦過的清單、訂閱菜單 | 排程、GitHub Actions、人 |
| [讀者的瀏覽器](#四讀者的瀏覽器localstorage) | 讓網站「認得你」的 token 和顯示用的資料 | 網站的程式 |

`node tool/check_docs.js` 會確認這份文件列出了 `Code.gs` 裡每一個試算表分頁和「訂閱者」的每一欄。

---

## 一、Google 試算表（讀者資料）

試算表「早上五分鐘 訂閱者」在 `fiveminute.brief@gmail.com` 的雲端硬碟。ID 存在指令碼屬性 `SHEET_ID`。**所有讀寫都經過 Apps Script 的 API**，其他程式不直接碰試算表。新增欄位時，第一列的欄名由程式自己補上（`ensureHeader`）。

### 分頁「訂閱者」

一列一位讀者。欄位順序就是 `Code.gs` 的 `COLS`。

| 欄位 | 型別 | 內容 |
|---|---|---|
| `email` | 文字 | 小寫 Email。只用 LINE 訂閱的人是 `line:<LINE userId>` |
| `sections` | 文字 | 勾選的項目 key，逗號分隔（key 的清單見 [site/menu.json](../site/menu.json)） |
| `token` | 32 位十六進位 | 讀者的密碼等級代號：設定頁連結 `/?t=`、網站登入後存在瀏覽器 |
| `status` | 文字 | `pending`（2026-12-23 以前還沒點確認信的人，每小時自動改成 active）、`active`、`unsubscribed`、`merged`（重複的信箱，收起來不寄） |
| `created` | 時間 | 建立時間 |
| `updated` | 時間 | 讀者最後一次改設定或狀態的時間（寄信不會動它） |
| `last_sent` | 日期 | 最後寄出的那一期（`YYYY-MM-DD`），用來避免重複寄 |
| `ref` | 8 碼 | 這位讀者的推薦碼（第一次需要時才產生） |
| `referred_by` | 8 碼 | 用誰的推薦碼訂閱的 |
| `line` | 文字 | 綁定的 LINE userId（`U` 開頭） |
| `line_name` | 文字 | LINE 顯示名稱（webhook 每次互動時更新，最多 60 字） |
| `line_pic` | 網址 | LINE 大頭貼（只接受 `*.line-scdn.net`） |
| `lang` | 文字 | 空白＝中文、`en`＝英文 |
| `tz` | 文字 | 網站偵測到的時區，例如 `America/New_York` |
| `wave` | 文字 | 寄送時段：空白＝亞洲、`europe`、`americas` |
| `source` | 文字 | 訂閱來源「來源:落地頁」，例如 `threads:issue`、`google:learn`、`direct:home`；直接在 LINE 加好友是 `line`；空白＝2026-11-16 以前訂閱。只在第一次訂閱時寫入。見 [growth.md](growth.md) |

狀態怎麼變：

```mermaid
stateDiagram-v2
    [*] --> active: 網站送出 Email（subscribe，不用確認）
    [*] --> active: 加 LINE 好友、或訂閱框傳 6 位數號碼
    pending --> active: 以前留下來的，每小時自動開通（startPending）
    active --> active: 改設定、綁定或關掉 LINE、加上 Email
    active --> unsubscribed: 取消訂閱、封鎖 LINE、後台停用
    active --> merged: 重複的信箱，每小時收起來（mergeSame）
    unsubscribed --> active: 重新儲存設定、重新加好友、後台恢復
    active --> [*]: 後台「刪除所有資料」
    unsubscribed --> [*]: 後台「刪除所有資料」
```

### 其他分頁

| 分頁 | 欄位 | 誰寫 | 保留多久 |
|---|---|---|---|
| 評分 | `time`、`date`、`email`、`rating`（`up`／`down`）、`comment` | 讀者在信末評分（`page` + `rate`）、留言（`comment`） | 一直留著 |
| 想追 | `time`、`email`、`wish` | 讀者在訂閱或設定頁填的建議 | 一直留著 |
| 個人版 | `key`（`閱讀碼\|日期`）、`updated`、`html`（每格 4 萬字切開，前面加 `~` 避免被當成公式） | 寄信時 `putIssue` | 60 天 |
| 寄送紀錄 | `time`、`date`、`mode`、`total`、`sent`、`line`、`personal_fail`、`errors` | 寄信程式每次寄完 `runLog` | 一直留著 |
| 寄送明細 | `time`、`date`、`id`（閱讀碼，不存 Email）、`channel`（email、email+line、line）、`via`（brevo、gmail、line）、`status`（sent、failed）、`note` | 寄信程式每批寄完 `sent` 的 `items`（2026-11-21 起） | 一直留著；刪除讀者時一起刪 |
| 社群紀錄 | `time`、`date`、`platform`、`status`、`note`、`source` | 每個社群平台貼完 `socialLog`（[tool/social_log.js](../tool/social_log.js)） | 一直留著 |
| 曝光紀錄 | `key`、`date`、`platform`、`kind`、`item`、`title`、`url`、`type`、`value`、`extra`、`updated`（一列一個 key，再寫一次是更新；欄位說明見 [reach.md](reach.md)） | reach Action 每天 `reachLog`（[tool/reach.js](../tool/reach.js)，2026-11-26 起） | 一直留著 |
| 後台紀錄 | `time`、`who`、`action`、`target`、`note` | 後台每個動作；刪除讀者時只留閱讀碼 | 一直留著 |
| 菜單紀錄 | `date`、各項目的人數（JSON） | 後台「主題熱度」頁每天第一次開啟時 | 一直留著 |
| 訂閱動態 | `time`、`kind`（new、back、email、left、stopped、resumed）、`id`（閱讀碼，不存 Email）、`how`（在哪裡做的）、`active`（寫入時的有效訂閱人數） | 有人開始收或取消時 `notifyAdmin`，後台停用、恢復時 `adminAction`（2026-11-25 起） | 一直留著 |
| 管理者 | `email`、`role`（admin、support、viewer）、`name`、`added`、`added_by`、`notify`（on、off） | 後台「管理者」頁（`adminTeamSave`，只有擁有者能改）；擁有者不在表上 | 移除時刪掉那一列 |

「刪除所有資料」會把這位讀者在訂閱者、評分、想追、個人版的列都刪掉。

---

## 二、Apps Script 的暫存與屬性

| 位置 | 名稱 | 內容 | 多久 |
|---|---|---|---|
| CacheService | 登入號碼 → session | `loginStart` 產生的 6 位數號碼 | 10 分鐘 |
| CacheService | session → `pending` 或 token | `loginPoll` 讀；token 讀一次就清掉 | 10 分鐘 |
| CacheService | 同一信箱的寄信限制 | `subscribe`、`manageLink` 用 | 10 分鐘 |
| 指令碼屬性 | `SEND_API_KEY` | 內部 API 的金鑰，和 GitHub、Cloudflare 的同名 secret 一樣 | |
| 指令碼屬性 | `BREVO_API_KEY` | 寄歡迎信、登入連結用；部署時由 `setSecret` 寫入 | |
| 指令碼屬性 | `GOOGLE_CLIENT_ID` | `googleAuth` 查驗 Google 憑證是不是發給我們的；部署時由 `setSecret` 寫入，沒有就一律拒絕 | |
| 指令碼屬性 | `GITHUB_TOKEN` | 只能讀這個 repo（`issue`／`archive` 備援用） | 2027-11-07 到期 |
| 指令碼屬性 | `NOTIFY_NEW` | 設成 `off` 就不寄訂閱、取消訂閱的通知信給任何人（`notifyAdmin`；訂閱動態照記）；沒設＝要寄 | |
| 指令碼屬性 | `NOTIFY_OWNER` | 擁有者自己的「訂閱通知信」開關（後台「管理者」頁改，`off`＝不寄給擁有者）；其他人員的開關在「管理者」表的 `notify` 欄 | |
| 指令碼屬性 | `SHEET_ID`、`WEB_URL` | 程式自己寫入 | |
| 指令碼屬性 | `greet_<日期>` | 那一天的節日祝福送過誰（代號，不是 Email），`greetLog` 寫入 | |
| 指令碼屬性 | `wave_europe_<日期>`、`wave_americas_<日期>` | 今天這個時段已經觸發寄信的時間，避免同一天觸發兩次 | |

---

## 三、repo 裡的資料檔

### 每一期：`issues/<日期>/`

排程每天寫入。**`sections.json` 一推上 `main` 就會寄信**，推上去之後不要再改。

| 檔案 | 內容 | 誰讀 |
|---|---|---|
| `sections.json` | `{ date, subject, sections: { <區塊 key>: { title, html } }, text: { <區塊 key>: 純文字 }, episodes: { <集數網址>: 一句話 }, topics: { <主題 key>: { html, text } } }` | 寄信、網站、PDF |
| `summary.json` | `{ date, subject, headline, takeaways: [3 句], takeaway_events: [3 個事件名], items, dropped: [ { title, why } ], notes }` | 網站首頁（只公開前五個欄位，見 [/latest.json](api.md#latestjson)）、LINE 卡片、檢查程式 |
| `sources.json` | `{ date, items: [ { section, type, source, title, url, length, verified, event, published, tier, confirm, why } ] }` | 檢查程式、PDF 與網頁的來源標示 |
| `digest.html` | 所有區塊串成一封完整的信（存檔用） | 人 |
| `en/sections.json`、`en/summary.json` | 同一期的英文翻譯，結構相同（舊的單一英文版；有地區版後不再寫） | 英文讀者的信、英文網站、英文 PDF |
| `en-asia/`、`en-europe/`、`en-americas/`（各有 `sections.json`、`summary.json`、`sources.json`） | 英文地區版（2026-11-25 起），各自選題，結構和中文版相同 | 那個時段的英文讀者的信、`/en/issues/日期/<地區>/`；美洲版也是英文網站預設版、PDF、Telegram 英文頻道 |

區塊 key 固定七個：`takeaways`、`markets`、`macro`、`tw`、`ai`、`podcasts`、`calendar`。`sources.json` 的欄位：

| 欄位 | 說明 |
|---|---|
| `event` | 事件短名。同一個 `event` 的新聞只能有一則；Podcast 的 `event` 和某則新聞一樣時，PDF 與網頁會把它排在那則新聞下面 |
| `published` | 原文發布日（`YYYY-MM-DD`）。新聞超過 2 天（週一 4 天）會被擋 |
| `tier` | `一手`、`原始報導`、`轉述` |
| `confirm` | 第二個來源的網址，沒有就空字串 |
| `why` | 一句話：為什麼這則值得佔讀者的時間 |
| `verified` | `webfetch`（這次打開過）或 `media.json`（Podcast） |

每個欄位的規則和檢查見 [routine/README.md](../routine/README.md) 與 `node tool/check_digest.js issues/<日期>`。

### 抓回來的原始資料：`data/latest/`

[data.yml](../.github/workflows/data.yml) 每天台北 02:17、05:17 更新，排程直接讀，不自己上網抓。

| 檔案 | 內容 |
|---|---|
| `media.json` | `{ fetched_at, window_hours, podcasts: [ 節目與新集數 ], failed }`。來源清單在 [routine/sources.md](../routine/sources.md) |
| `headlines.json` | `{ outlets: [ { outlet, fetched_at, items: [ { title, published } ] } ] }`：日經亞洲、中央社財經 RSS 的最新標題（`tool/headlines.js --save`）。排程執行 `node tool/headlines.js` 時先直接抓，抓不到才讀這份 |
| `adr-tsm.json` | `{ fetched_at, name, ratio, columns, sources: { tw, adr, fx }, errors, series }`；`series` 每筆 `[日期, 溢價（%）, ADR 收盤（美元）, 台股收盤（新台幣）, 美元兌新台幣]`。[tool/fetch_adr.js](../tool/fetch_adr.js) 寫入，網站 `/tsmc-adr/` 用 |
| `fx-twd.json` | `{ fetched_at, name, unit, source, usd: { code, date, rate, prev, prev_date, year_ago, year_ago_date, series }, others: [ 同 usd 但沒有 series ], errors }`；匯率都是「1 單位外幣＝多少新台幣」，`series` 每筆 `[日期, 匯率]`（近 2 年）。[tool/fetch_tw.js](../tool/fetch_tw.js) 寫入，網站 `/usd-twd/` 用 |
| `aud-twd.json` | `{ fetched_at, name, unit, source, series: [[日期, 即期賣出]] }`：台灣銀行每天的澳幣即期賣出價，最近一年多（FinMind，`tool/fetch_tw.js`）。後台〈匯率〉和早上的後台報告讀這份（`lib/aud.mjs`） |
| `twse-holidays.json` | `{ fetched_at, name, source, years: { <西元年>: [ { date, name, note, en } ] } }`：證交所公告的開休市日期（今年與明年）。`name` 有「開始交易日」「最後交易日」的是照常交易的日子；`en` 是英文版的說明（英文版沒有的交易日是空字串）。tool/fetch_tw.js 寫入，網站 `/twse-holidays/` 用 |
| `tw-moves.json` | `{ fetched_at, source, moves: [ { date, code, name, title, yi, raw, with, global } ], revenue: [ { code, name, industry, month, yi, yoy, note } ], errors }`：公司大動作雷達。`yi` 台幣億元（程式從公告內文讀的，用之前要再核對）、`with` 交易對象、`global` 對象是國際大廠；`moves` 留 5 天、最多 12 件；`revenue` 只有每月 1–14 日有（單月 20 億以上、年增 50% 以上） |
| `companies.json` | `{ fetched, source, companies: { <slug>: { v, acc, form, filed, url, doc, fy, fp, cur, period: { start, end, days }, is, is_prev, bs, cf, dims, quarters } } }`（[tool/fetch_companies.js](../tool/fetch_companies.js)）。`is`／`is_prev` 是這一期與去年同期的 `{ revenue, cost, rnd, op, pretax, tax, net }`（美元，缺的項目不寫）；`bs` 是期末 `{ date, assets, liabilities, equity, cash }`；`cf` 是這一期結束時今年以來（亞馬遜是最近 12 個月）的 `{ start, end, ocf, capex }`；`dims` 的鍵是「維度=成員」（兩個維度用 `\|` 連接），值是 `{ rev, op }`；`quarters` 每筆 `[季末, 營收, 淨利]`。網站 `/companies/` 用 |
| `follow.json` | `{ fetched_at, date, active: { <菜單 key>: 人數 }, podcasts, youtube, nba, failed }`。讀者追蹤的項目有沒有新東西 |
| `fred-<代號>.json` | 一個經濟數列：`{ series_id, name, url, freq, series, stats, recent, fetched_at, … }`。市場數字表從這裡算 |
| `sec-<公司>-<項目>.json` | 公司財報數字（美國證管會） |
| `index.json` | `{ fetched_at, fred, sec, failed }`：上面有哪些檔、哪些抓失敗 |

### 狀態：`state/`

| 檔案 | 內容 |
|---|---|
| `facebook_token.enc` | Facebook 粉專權杖與粉專編號（AES-256-GCM 加密，金鑰是 secret `THREADS_KEY`）：`{ v, iv, tag, data, updated }`。[facebook.yml](../.github/workflows/facebook.yml) 的 `setup` 寫入；還沒設定時這個檔不存在 |
| `threads_token.enc` | Threads 長期權杖（AES-256-GCM 加密，金鑰是 secret `THREADS_KEY`）：`{ v, iv, tag, data, updated, expires }`。[threads.yml](../.github/workflows/threads.yml) 每週更新；還沒更新過時這個檔不存在 |
| `covered.json` | 陣列，每筆 `{ date, show, title, url }`：推薦過的 Podcast 與文章，不再重複推薦 |
| `follow_seen.json` | 追蹤項目「第一次看到」的時間，用來判斷什麼算新的 |

### 成長研究：`research/`

| 檔案 | 內容 |
|---|---|
| `research/growth-plan.json` | 成長計畫與結果（欄位寫在檔案的 `_說明`；見 [growth-system.md](growth-system.md)） |
| `research/projects.json` | 〈總覽 › 日曆〉的專案、提案和到期日（欄位寫在檔案的 `_說明`；見 [admin.md](admin.md)〈日曆〉） |
| `research/peers.json` | 成熟的同類型產品（每月重查） |
| `research/audience.json` | 平台上看得到、API 抓不到的觀眾資料（年齡、性別、怎麼看到的），使用者截圖提供後手動記錄；只有比例，沒有個人資料。後台〈研究〉顯示最新一筆 |
| `research/growth/summary.json`、`research/growth/auto.json` | 最新一次成長研究的總結、上次自動開始寫稿實驗的結果 |

### 名詞解釋與節目簡介：`content/`

網站上名詞解釋（`/learn/`）與節目頁（`/podcasts/`）的內容，[tool/seo_pages.js](../tool/seo_pages.js) 在部署時做成靜態網頁。改了推上 main 就會重新部署。

| 檔案 | 內容 |
|---|---|
| [content/glossary.json](../content/glossary.json) | `terms` 陣列，每筆 `{ slug, series?, related, zh, en }`。`slug` 是網址（上線後不要改）；`zh`／`en` 各有 `term`（名稱）、`h1`（頁面標題）、`short`（一句話說明，也是搜尋結果的摘要）、`match`（在各期日報裡找這些字，列出近期提到的日報）、`parts`（`[小標, 內文]` 的陣列）；`series` 是 `{ file, fmt, zh, en }`：`file` 是 `data/latest/` 的檔名（不含 `.json`），`fmt` 是 `pct`（百分比）、`num`（數值）、`pp`（百分點）、`range`（利率區間，下限＝上限減 0.25）、`jobs`（和前一個月的差，單位千人）；`related` 是其他詞的 `slug` |
| [content/podcasts.json](../content/podcasts.json) | `shows` 陣列，每筆 `{ source, slug, name, en_name?, lang, zh, en }`。`source` 要和 [site/menu.json](../site/menu.json) 的 podcast `source` 完全一樣；`zh`／`en` 是節目簡介；`lang` 是節目本身的語言。集數不寫在這裡，從各期 `sections.json` 的 podcasts 區塊收集；沒有介紹過任何一集的節目不會有節目頁 |
| [content/companies.json](../content/companies.json) | 看懂公司 `/companies/` 的名單：`{ asof, rank_source, companies }`，每家 `{ slug, ticker, cik?, source: sec\|manual, rank, cap, name, country, fy_note?, one, views?, points, learn, words?, index_view?, related_page?, manual? }`。`slug` 是網址（上線後不要改）；`rank`、`cap` 是 `asof` 當天的市值排名（美元）；`views` 是要顯示的拆分，`members` 每筆 `[dims 的鍵, 中文, 英文]`；`one`、`points` 只寫不隨季度變的說明。`manual`（台積電、沙烏地阿美）照官方季報手動填：`{ cur, fx?, label, period, filed, is, is_prev, bs, cf, views, sources, terms?, fx_note }`，金額單位是元，`views.members` 每筆 `[代號, 中文, 英文, 營收或百分比, 營業利益?]`，每季財報公布後更新 |
| [content/company_stories.json](../content/company_stories.json) | 看懂公司的完整故事版：`{ stories: { <slug>: { updated, zh, en, videos, reading, sources } } }`，`<slug>` 要和 `content/companies.json` 一樣，有這筆的公司頁改成故事版（總表標「完整故事」）。`zh`／`en` 各有 `h1`、`lead`、`read`、`tldr`（30 秒看懂，3 句）、`chapters`（一章一頁：`{ yr, tab（上方切換鈕的名稱）, h, key（一句重點）, stat: [數字, 說明], pts: [最多 3 個短要點] }`）、`book_hint`（分頁下方的操作提示）、`numbers_h`、`fig`（`flow`：金流圖上方的一句、`views`：各張拆分圖上方的一句，依 `views` 順序）、`moat_h`／`moat`、`risk_h`／`risks`（`[標題, 內文]`）、`people_h`／`people`（`[名字, 職稱, 內文]`）、`watch_h`／`watch_lead`／`watch`、`res_h`／`res_lead`。`videos` 每筆 `{ yt（YouTube 影片 ID）, by, year, len, lang: en\|zh\|en-zh, t, why }`；`reading` 每筆 `{ kind, t, meta, why, url? }`（`url` 可以是字串或 `{ zh, en }`）；`sources` 是故事的查證來源 `{ name, url }`。只寫不會隨季度過期的內容，中文每句結尾不加句號；`updated` 是最後查證故事的日期，顯示在頁尾 |

### 訂閱菜單：`site/menu.json`

所有可以勾選的項目，是唯一的清單（網站、寄信、Apps Script、檢查程式都讀它）。

```json
{ "groups": [
  { "id": "core", "label": "每日精選", "items": [ { "key": "markets", "label": "市場數字", "en": "Markets", "desc": "…", "en_desc": "…" } ] },
  { "id": "podcast", "items": [ { "key": "pod:gooaye", "label": "股癌 Gooaye", "en": "Gooaye (Chinese)", "source": "股癌 Gooaye" } ] }
] }
```

`key` 的前綴：沒有前綴＝每日精選的區塊；`pod:` Podcast、`yt:` YouTube、`nba:` 球隊、`topic:` 主題。

---

## 四、讀者的瀏覽器（localStorage）

網站用這四個值「認得你」。清掉瀏覽器資料就等於登出，資料本身還在試算表裡。

| key | 內容 | 什麼時候寫 |
|---|---|---|
| `fm_t` | 讀者的 token | 開過設定頁、或用 LINE 號碼登入之後 |
| `fm_p` | 顯示用的資料：名稱、LINE 大頭貼、狀態、勾選數、閱讀碼、推薦碼（`ref`，每期網頁的分享按鈕用） | 同上；每次回到網站會重新確認 |
| `fm_ref` | 朋友的推薦碼 | 從 `/?ref=` 進站時，訂閱時一起送出 |
| `fm_src` | 訂閱來源「來源:落地頁」（第一次到網站時算的；原本是 `direct`、之後有明確來源才會換） | 訂閱時隨 `src` 送出，見 [growth.md](growth.md) |
| `fm_theme` | 網站外觀：`light` 或 `dark`（讀者在頁尾選的；選「自動」就刪掉，跟著系統）。`<head>` 一開始讀，設成 `<html data-theme>` | 不送出，只在這個瀏覽器 |
| `fm_langhint` | 已經關掉「這頁有另一種語言」的提示 | 按下關閉時 |

網站不使用 Cookie。流量統計用 Cloudflare Web Analytics（不放 Cookie、不辨識個人），見隱私權頁。

---

## 五、金鑰放在哪裡

不寫值，只寫名稱和位置。改金鑰的步驟見 [docs/operations.md](operations.md)。

| 名稱 | GitHub secret | Cloudflare Pages secret | Apps Script 屬性 | 用途 |
|---|---|---|---|---|
| `SEND_API_KEY` | ✓ | ✓ | ✓ | 內部 API 的金鑰，三邊要一樣 |
| `BREVO_API_KEY`、`BREVO_SMTP_USER`、`BREVO_SMTP_KEY` | ✓ | | 只有 `BREVO_API_KEY` | 用 `brief@fiveminute.today` 寄信 |
| `GMAIL_USER`、`GMAIL_APP_PASSWORD` | ✓ | | | Brevo 寄不出去時的備援 |
| `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` | ✓ | ✓ | | LINE 官方帳號 |
| `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH` | ✓ | | | Telegram 頻道 |
| `FB_APP_ID`、`FB_APP_SECRET`、`FB_USER_TOKEN`、`FB_PAGE_ID`、`FB_PAGE_TOKEN` | ✓ | | | Facebook 粉專自動發文：前三個只有第一次設定用，後兩個選用（見 [facebook.md](facebook.md)） |
| `THREADS_TOKEN`、`THREADS_KEY` | ✓ | | | Threads 自動發文：長期權杖、加密 `state/threads_token.enc` 的金鑰（見 [threads.md](threads.md)） |
| `MAIL_DISPATCH_TOKEN` | ✓ | ✓ | | 後台寄信按鈕、分時段寄送觸發 `mail.yml` |
| `ACCESS_TEAM`、`ACCESS_AUD` | ✓ | ✓ | | 後台驗證 Cloudflare Access |
| `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | ✓ | | | 部署網站 |
| `CLASPRC_JSON` | ✓ | | | 部署 Apps Script |
