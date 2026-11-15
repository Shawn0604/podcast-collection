# 早上五分鐘 FiveMinute Daily：每日市場與科技精選

週一至週五每天早上送出一份「早上五分鐘」：從新聞、官方數據和 Podcast 中只挑真正重要的幾則（沒有固定則數，最多 12 則），每則寫出發生什麼、為什麼重要，以及**對讀者的影響**。核心理念是「少一點資訊，多一點理解」。讀者可以用 **Email、LINE 或 Telegram** 訂閱，**中文、英文兩種版本**（英文版叫 FiveMinute Daily），並依所在地區在**當地早上**收到。Email 和 LINE 會照讀者勾選的區塊、追蹤的 Podcast／YouTube／球隊編排，兩邊內容一樣。

| | |
|---|---|
| 網站 | https://fiveminute.today（中文）、https://fiveminute.today/en/（英文）：訂閱、登入、每期網頁版與 PDF、往期內容 |
| 後台 | https://fiveminute.today/admin/ （Cloudflare Access 保護，只有管理者進得去，見 [docs/admin.md](docs/admin.md)） |
| 寄件人 | 早上五分鐘 `brief@fiveminute.today`（Brevo 代寄；讀者回信轉到 fiveminute.brief@gmail.com） |
| LINE 官方帳號 | 早上五分鐘 `@208hbnot`（中英文都有，讀者傳 English／中文 切換） |
| Telegram 頻道 | 中文 [@fiveminute_daily_zh](https://t.me/fiveminute_daily_zh)、英文 [@fiveminute_daily](https://t.me/fiveminute_daily) |
| 管理者 | shawn901011@gmail.com（測試信、失敗通知、後台、Cloudflare、GitHub） |

這個 repo 是整個系統的中樞：每天撰稿的規則、來源清單、抓資料的程式、信件與網站的程式碼、LINE 機器人、後台，以及每一期的成品都在這裡。改了程式推上 `main`，GitHub Actions 會自動部署到各個地方。

> 最後更新：2026-11-15

---

## 說明文件

| 文件 | 內容 |
|---|---|
| [docs/operations.md](docs/operations.md) | **日常操作**：我想改 X 要動哪裡、帳號與金鑰、出錯時會怎樣、費用與上限、踩過的坑、**分時段寄送** |
| [docs/api.md](docs/api.md) | **API 參考**：每個介面怎麼呼叫、參數怎麼給、會回什麼（Apps Script 33 個 API、Cloudflare 端點、後台 API、靜態 JSON），附呼叫範例與驗證方式 |
| [docs/data.md](docs/data.md) | **資料**：試算表每個分頁與欄位、Apps Script 的暫存與屬性、repo 裡的資料檔格式、瀏覽器儲存、金鑰放在哪裡 |
| [docs/quality.md](docs/quality.md) | **品質準則**：不退步清單（目前 36 條）與每次改動的流程。改任何東西前先讀 |
| [docs/admin.md](docs/admin.md) | **後台**：今天、訂閱者、回饋、菜單、寄信按鈕；Cloudflare Access |
| [routine/README.md](routine/README.md) | **內容產生**：Claude 雲端排程、每期產出的檔案、撰稿規則、推送前檢查 |
| [docs/email.md](docs/email.md) | **信件**：一封信怎麼組成、外觀、寄信流程、測試信 |
| [docs/line.md](docs/line.md) | **LINE**：兩步訂閱／登入（加好友＋6 位數號碼）、每天的卡片、圖文選單、指令 |
| [docs/facebook.md](docs/facebook.md) | **Facebook 粉專**：每期自動發一則、不會到期的粉專權杖、第一次設定 |
| [docs/threads.md](docs/threads.md) | **Threads**：每期自動發一則、權杖每週自動更新、第一次設定 |
| [docs/telegram.md](docs/telegram.md) | **Telegram**：中英文兩個頻道、每期貼一則並置頂、bot 設定 |
| [docs/english.md](docs/english.md) | **英文版**：翻譯流程與檢查、英文網站（和中文同一份程式）、換語言 |
| [site/README.md](site/README.md) | **網站**：各頁面、網站怎麼認得讀者、個人版、每期靜態頁、PDF、推薦朋友、品牌配色 |
| [apps-script/README.md](apps-script/README.md) | **訂閱者資料**：Apps Script API、試算表欄位與分頁、確認信 |
| [functions/README.md](functions/README.md) | **Cloudflare Pages Functions**：LINE webhook、後台 API、分時段寄送、一鍵退訂、舊網址轉址 |
| [tool/README.md](tool/README.md) | **工具程式**：`tool/` 每支程式在做什麼、誰執行 |
| [.github/workflows/README.md](.github/workflows/README.md) | **自動化**：每個 GitHub Action 的觸發條件、參數、需要的金鑰 |
| [research/benchmarks/](research/benchmarks/) | 和成熟日報的比較研究（首輪、每日簡報型、多語多通路） |
| [docs/v6-README.md](docs/v6-README.md) | 舊版（v6 PDF 研究報告）的說明，保留參考 |

### 文件怎麼驗證

文件寫的東西有程式在檢查，不是憑記憶寫的。改了程式或文件之後跑這三個：

| 指令 | 檢查什麼 | 會不會動到正式資料 |
|---|---|---|
| `node tool/check_docs.js` | 文件對程式碼：每個 API 和參數、試算表欄位、Functions、後台路徑、工具、Action 都有寫；文件之間的連結點得到 | 不連網路 |
| `node tool/check_api.js` | 文件對線上：實際呼叫正式站 55 項，確認回應欄位、錯誤訊息、權限、狀態碼和文件一致 | 只讀，不寄信、不改資料 |
| `node tool/test_code_gs.js` | 用假的試算表跑 Apps Script 的訂閱、LINE、分時段等流程 | 不連網路 |

[docs.yml](.github/workflows/docs.yml) 在推上 `main` 後自動跑第一個，每週一自動跑第二個；沒過會寄信通知。

---

## 系統總覽

```mermaid
flowchart LR
    subgraph SRC["外部來源"]
        RSS["Podcast RSS／YouTube／NBA"]
        FRED["FRED／SEC"]
        WEB["新聞、官方網站"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        DA["data Action"]
        DL["data/latest/"]
        ISS["issues/DATE/<br/>sections.json＋en/"]
        MAIL["mail Action<br/>send_mail.js"]
        SITE["site Action<br/>build_site／build_pdf"]
    end
    R["Claude 雲端排程<br/>每天台北 08:00"]
    subgraph GO["Google（fiveminute.brief）"]
        AS["Apps Script API<br/>＋每小時 waveTick"]
        SH[("試算表：訂閱者、評分、想追、<br/>個人版、寄送紀錄、後台紀錄")]
    end
    BR["Brevo<br/>brief@fiveminute.today"]
    subgraph CF["Cloudflare"]
        WWW["網站 fiveminute.today<br/>（中文 / 英文 /en/）"]
        FN["Functions：/line/webhook、/mail/wave、<br/>/u（一鍵退訂）、/admin/api"]
        ER["Email Routing<br/>brief@ → Gmail"]
    end
    LINE["LINE 官方帳號"]
    TG["Telegram 頻道（中／英）"]
    U(["讀者"])

    RSS & FRED --> DA --> DL --> R
    WEB --> R
    R -->|"中文 08:40 前、英文 09:20 前推送"| ISS
    ISS --> MAIL & SITE
    MAIL <-->|"名單、個人版、已寄、紀錄"| AS <--> SH
    MAIL -->|"Email（超過額度改用 Gmail）"| BR --> U
    MAIL -->|"卡片（看我的全文＝個人版）"| LINE --> U
    MAIL --> TG --> U
    AS -->|"歐洲、美洲早上 7 點"| FN -->|"觸發 wave=europe／americas"| MAIL
    SITE --> WWW
    U -->|"訂閱、登入、改設定"| WWW -->|"fetch API"| AS
    U -->|"加好友、傳號碼、按選單"| LINE --> FN --> AS
    U -->|"回信"| ER
```

| 角色 | 負責 | 為什麼是它 |
|---|---|---|
| **GitHub Actions** | 凌晨抓資料；寄信、推 LINE、貼 Telegram、存個人版；部署網站、Apps Script、LINE 選單 | 免費；push 觸發幾乎不延遲 |
| **Claude 雲端排程（routine）** | 搜尋新聞、挑選、寫摘要與「對你的影響」，推中文版再翻英文版 | 只有它能上網研究、判斷、寫作 |
| **Google Apps Script** | 試算表 API（訂閱者、個人版、登入號碼、後台資料）、確認信／歡迎信、每小時觸發歐美時段 | 免費、能存試算表；觸發器準時（GitHub 排程常晚 3 小時） |
| **Cloudflare** | 網站與網域 fiveminute.today、Functions、後台登入保護（Access）、收信轉寄（Email Routing） | 免費、快；網域也在這裡 |
| **Brevo** | 用 `brief@fiveminute.today` 寄所有讀者信（SMTP 寄日報、API 寄確認信） | 自己的網域、寄件驗證（DKIM／SPF／DMARC 通過）；免費每天 300 封，超過自動改用 Gmail |
| **LINE Messaging API** | LINE 讀者每天的卡片、中英文圖文選單、6 位數登入 | 很多讀者不太看 Email |
| **Telegram Bot API** | 中英文頻道每天貼一則並置頂 | 海外讀者常用，不需要留任何資料 |

---

## 每天發生什麼事

```mermaid
sequenceDiagram
    autonumber
    participant GA as GitHub Actions
    participant R as Claude routine
    participant G as GitHub main
    participant AS as Apps Script
    participant U as 讀者
    Note over GA: 02:17、05:17（GitHub 排程常延遲，跑兩次）
    GA->>G: data/latest/（FRED、SEC、media.json、follow.json）
    Note over R: 台北 08:00
    R->>G: 08:40 前推中文版 issues/DATE/（通過 check_digest.js）
    G->>GA: mail.yml（亞洲時段）
    GA->>U: Telegram 中文頻道貼文
    loop 亞洲時段的每位讀者
        GA->>AS: 存他的個人版
        GA->>U: Email／LINE（照勾選、照語言）
    end
    R->>G: 09:20 前推英文版 issues/DATE/en/（通過 check_digest_en.js）
    G->>GA: mail.yml：寄英文讀者、Telegram 英文頻道貼文
    Note over AS: 每小時 waveTick
    AS->>GA: 倫敦早上 7 點 → wave=europe（經 /mail/wave）
    AS->>GA: 紐約早上 7 點 → wave=americas
    Note over GA: 每次都回寫 last_sent，不會重複寄；09:30 排程備援亞洲時段
```

週六休刊，週日寄一週回顧。網站在每次推送後自動更新（每期靜態頁、PDF、分享圖）。

---

## 讀者怎麼訂閱

首頁**只有一個訂閱的地方**（最上面），三種方式，中英文網站都一樣。每種方式下面有一句說明收到什麼。**訂閱後才挑內容**：先收到「每日精選」全部，完成訂閱會直接打開設定頁。

| 方式 | 流程 | 收到什麼 |
|---|---|---|
| **Email** | 輸入 Email → 收確認信 → 點連結 → 打開設定頁，並收到歡迎信（附最新一期） | 每天一封信，照勾選與語言編排；可以 👍／👎 評分；一鍵退訂 |
| **LINE** | 1 加好友（電腦掃 QR code，手機按按鈕）→ 2 傳畫面上的 6 位數號碼 → 打開設定頁。英文網站拿的號碼＝英文版 | 每天一張卡片：3 件事＋「閱讀我的全文」（和 Email 一樣）＋PDF |
| **Telegram** | 加入頻道（中文或英文） | 大家同一份每日精選，不能自選 |

- **寄送時段**：訂閱時網站偵測時區，自動分到亞洲（台北上午 9 點前）、歐洲（倫敦上午 7 點）、美洲（紐約上午 7 點）。設定頁可以改，會顯示換算成讀者自己的時間。
- **語言**：設定頁的「語言」卡片可以換；LINE 傳 English／中文 也能換。Email、LINE、選單、回覆都跟著換。
- **Email 和 LINE 都要**：Email 讀者在設定頁綁 LINE；LINE 讀者在設定頁加上 Email，確認後合併成一份。

### 網站怎麼認得讀者（登入）

沒有密碼。點信裡的「修改訂閱設定」、LINE 選單「我的設定」，或網站右上角「登入」（LINE：傳 6 位數號碼；Email：寄登入連結），這個瀏覽器就記得他：右上角顯示他的名字和頭像、首頁變成個人首頁、每一期網頁自動顯示他的個人版。「在這台裝置登出」只會讓瀏覽器忘記，不會取消訂閱。

### 網站的語言切換

每一頁右上角都有切換（中文網站「🌐 EN」、英文網站「中文」），連到同一頁的另一種語言；瀏覽器語言不同時會提示一次。中英文網站是**同一份** `site/index.html`，外觀與流程永遠一樣。

---

## 每一則長什麼樣子

```
新聞｜Bloomberg（via swissinfo）｜約 3 分鐘閱讀
美國 2 年公債利率一天升到 4.74%                      ← 標題（自己寫的中文，可點）
美國 2 年公債利率 11/10 升到 4.74%，是 2025 年 4 月以來最大漲幅
對你的影響：美元可能偏強，要換美元或匯款回台灣的人匯率較有利   ← 新聞類每則一行
〔閱讀原文 →〕
```

Podcast 改寫「建議收聽：18:00 起在談資料中心」。「對你的影響」不能給買賣建議（`check_digest.js` 會擋）。撰稿規則見 [routine/prompt.txt](routine/prompt.txt) 與 [docs/quality.md](docs/quality.md)。

---

## 後台（/admin）

| 頁面 | 看什麼、做什麼 |
|---|---|
| **今天** | 今天這期有沒有產生、寄了幾封、LINE 推了幾則、錯誤；用量、趨勢、寄送紀錄、評分；寄測試信、補寄 |
| **訂閱者** | 搜尋、篩選；看某人的勾選、語言、時段、評分、他收到的那一份；寄登入連結、停用／恢復、刪除所有資料 |
| **回饋** | 每期評分與留言、讀者想追的項目 |
| **菜單** | 每個項目有幾位讀者勾選、趨勢 |

---

## 檔案結構

```
podcast-collection/
├── README.md                     ← 總覽（這份）
├── docs/                         ← API 參考、資料、操作、品質準則、後台、信件、LINE、Telegram、英文版
├── routine/                      ← Claude 雲端排程的撰稿規則（改內容規則就改這裡）
├── content/                      ← 網站的名詞解釋（glossary.json）與節目簡介（podcasts.json），部署時做成 /learn/、/podcasts/
├── site/
│   ├── index.html                ← 讀者看到的所有頁面（中英文同一份，部署時複製成 /en/）
│   ├── admin/index.html          ← 後台畫面
│   └── menu.json                 ← 可以勾選的項目（區塊、Podcast、YouTube、球隊、主題）
├── functions/                    ← Cloudflare Pages Functions
│   ├── _middleware.js            ← 舊網址 fiveminute-5hu.pages.dev、www → fiveminute.today
│   ├── line/webhook.js           ← LINE webhook（中英文回覆、6 位數登入、換語言）
│   ├── mail/wave.js              ← Apps Script 呼叫，觸發歐洲／美洲時段寄信
│   ├── u.js                      ← 一鍵退訂
│   └── admin/api/[[path]].js     ← 後台 API
├── lib/
│   ├── line_card.mjs             ← LINE 卡片（中英文）
│   └── line_menu.mjs             ← 英文讀者接上英文圖文選單
├── apps-script/                  ← 試算表 API（自動部署）
├── tool/                         ← 寄信、建站、PDF、分享圖、檢查、抓資料、市場表、Telegram、LINE 選單、測試
├── .github/workflows/            ← 自動化
├── issues/DATE/（含 en/）         ← 每一期的成品（routine 產生）
├── data/latest/、state/          ← Action 抓的資料快照、已推薦紀錄（不要手改）
└── research/benchmarks/          ← 比較研究
```

---

## 帳號與金鑰（GitHub repo secrets）

| Secret | 用途 |
|---|---|
| `SEND_API_KEY` | Apps Script、GitHub、Cloudflare Functions 互相呼叫的共用金鑰 |
| `BREVO_SMTP_USER`、`BREVO_SMTP_KEY` | 每天的日報經 Brevo 寄出（SMTP 金鑰 2027-11-14 到期，連續 90 天沒用也會失效） |
| `BREVO_API_KEY` | 確認信、歡迎信、登入連結經 Brevo 寄出（權限只有交易信；部署時存進 Apps Script） |
| `GMAIL_USER`、`GMAIL_APP_PASSWORD` | 備用寄信（Brevo 出錯或超過每天 300 封）、失敗通知 |
| `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` | LINE webhook、推播、圖文選單 |
| `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH` | Telegram bot、英文頻道、中文頻道 |
| `THREADS_TOKEN`、`THREADS_KEY` | Threads 長期權杖、加密權杖檔的金鑰 |
| `FB_APP_ID`、`FB_APP_SECRET`、`FB_USER_TOKEN` | Facebook 粉專第一次設定用（設定完後兩個可刪） |
| `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | 部署網站 |
| `ACCESS_TEAM`、`ACCESS_AUD`、`MAIL_DISPATCH_TOKEN` | 後台登入驗證；後台按鈕與分時段寄送觸發寄信 |
| `CLASPRC_JSON` | 部署 Apps Script |

**要記得的到期日**：網域 `fiveminute.today` 和 Brevo 金鑰都是 **2027-11-14**（網域刻意沒開自動續約）。

---

## 目前狀態

| 項目 | 狀態 |
|---|---|
| 每日內容（routine） | ✅ 台北 08:00 產生；中文 08:40 前、英文 09:20 前推上 main；週六休刊、週日一週回顧 |
| 「對你的影響」 | ✅ 規則已上線（2026-11-14），第一期是 11/16 |
| 內容品質 v8 | ✅ 規則已上線（2026-11-14）：先挑事件再挑來源、四個收錄條件、沒有則數下限、來源分級、3 件事依影響排序。**還沒有實際跑過一期**，第一期要看 `summary.json` 的 `dropped` 合不合理、有沒有趕上 08:40 |
| PDF 與單期網頁 | ✅ 同一套刊物版面（2026-11-14～15）：今日主題、3 件事、帶資料日的市場數字、來源標示。登入讀者的個人版只用模擬資料測過 |
| 編輯原則頁 | ✅ `/method/`（英文 `/en/?method`），公開挑選與查證的規則 |
| 流量統計 | ✅ Cloudflare Web Analytics（2026-11-15，不放 Cookie）；數字在 Cloudflare 後台看 |
| 文件檢查 | ✅ `check_docs.js`、`check_api.js`（2026-11-15） |
| 寄信 | ✅ Brevo（`brief@fiveminute.today`，寄件驗證全通過），超過額度改用 Gmail；一鍵退訂 |
| 分時段寄送 | ✅ 亞洲／歐洲／美洲（2026-11-14）；歐美時段等第一位讀者選了才會實際寄 |
| 網站與網域 | ✅ fiveminute.today（2026-11-14 起），舊網址自動轉址 |
| 中英文 | ✅ 網站、Email、LINE、Telegram 都有中英文 |
| LINE | ✅ 中英文卡片、回覆、圖文選單 |
| Telegram | ✅ 中文、英文頻道（2026-11-14 中文頻道上線） |
| 後台 | ✅ 今天、訂閱者、回饋、菜單、寄信按鈕 |
| ⚠ LINE 推播額度 | 免費方案每月約 200 則，大約 9 位 LINE 讀者就會用完；後台看用量 |
| ⚠ Brevo 額度 | 免費每天 300 封；Email 讀者接近 250 人時改用 Amazon SES（每 1,000 封約 US$0.10） |
| 寄件人頭像 | `brief@fiveminute.today` 已開 Google 帳號並設頭像，Gmail 顯示需要幾天 |

---

## 版本歷史

| 版本 | 日期 | 重點 |
|---|---|---|
| v8.1 | 2026-11-14～15 | **少一點資訊，多一點理解**：內容流程重寫（事件優先、四個收錄條件、不湊數、來源分級、事實／報導／推論分開、3 件事依影響排序）；PDF 與單期網頁改成刊物版面；網站文案與產品一致、編輯原則頁、真正的 404、www 轉址、canonical、流量統計；API 與資料文件、文件檢查程式 |
| v8 | 2026-11-13～14 | **海外讀者版**：英文版 FiveMinute Daily（網站和中文同一份程式、語言切換、換語言）；Email／LINE／Telegram 三種訂閱中英文都有（LINE 英文卡片與選單、Telegram 中文頻道）；**依時區分三個寄送時段**；**自己的網域 fiveminute.today**；**Brevo 寄信**（寄件人 brief@fiveminute.today、DKIM／SPF／DMARC、一鍵退訂、Cloudflare 收信轉寄）；首頁只有一個訂閱處、訂閱後才挑內容；**「值得點嗎」改成「對你的影響」**；全站、信件、LINE 文案改成專業寫法、不加句號；英文市場表手機不斷行 |
| v7.5 | 2026-11-12 | 網站登入、個人首頁、個人版；LINE 和 Email 內容一樣；LINE 兩步訂閱／登入；後台 /admin |
| v7.4 | 2026-11-11 | LINE 訂閱與卡片、圖文選單；每期 PDF；信件改成 FT 風格配色 |
| v7.3 | 2026-11-10 | 網站重新設計；每期靜態頁、分享圖；推薦朋友；白話規則 |
| v7.2 | 2026-11-09 | 寄信改由 GitHub Actions；網站自己畫頁面；Apps Script 自動部署；追蹤 Podcast／YouTube／球隊／主題 |
| v7.1 | 2026-11-07 | 訂閱版：勾選區塊、每人不同的信；品牌「早上五分鐘」 |
| v7 | 2026-11-06 | 改成 TLDR 式每日精選信 |
| v6 | 2026-11-02 | A4 研究報告，見 [docs/v6-README.md](docs/v6-README.md) |
| v1–v5 | 2026-10-29 起 | 手機版 PDF |
