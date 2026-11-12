# 早上五分鐘：每日市場與科技精選

週一到週五早上 9 點前送出一份「早上五分鐘」：從新聞、官方數據和 Podcast 裡挑 10 幾則，每則用一兩句話講完，再告訴讀者原文值不值得點開。讀者可以用 **Email** 或 **LINE** 訂閱，自己勾想看的區塊、想追的 Podcast／YouTube／球隊；**Email 和 LINE 收到的內容一樣**，都照勾選排。

| | |
|---|---|
| 網站 | https://fiveminute-5hu.pages.dev（訂閱、登入、每一期的網頁版和 PDF、過去各期） |
| 後台 | https://fiveminute-5hu.pages.dev/admin/ （只有管理者進得去，見 [docs/admin.md](docs/admin.md)） |
| 寄件信箱 | fiveminute.brief@gmail.com（寄件人「早上五分鐘」） |
| LINE 官方帳號 | 早上五分鐘 `@208hbnot` |
| 管理者 | shawn901011@gmail.com（測試信、失敗通知、後台） |

這個 repo 是整個系統的中樞：每天寫內容的指令、來源清單、抓資料的程式、信件和網站的程式碼、LINE 機器人、後台，以及每一期的成品都在這裡。改了程式推上 `main`，GitHub Actions 會自動部署到各個地方。

> 最後更新：2026-11-12

---

## 說明文件

依類別分開寫，這份是總覽。

| 文件 | 內容 |
|---|---|
| [docs/operations.md](docs/operations.md) | **日常操作**：我想改 X 要動哪裡、帳號與金鑰、出錯時會怎樣、費用與上限、踩過的坑 |
| [docs/admin.md](docs/admin.md) | **後台**：今天／訂閱者兩頁、怎麼擋人（Cloudflare Access）、寄送紀錄、重建步驟 |
| [routine/README.md](routine/README.md) | **內容產生**：Claude 雲端排程、每期產出的檔案、內容規則、推送前檢查 |
| [docs/email.md](docs/email.md) | **信件**：一封信怎麼組成、外觀、寄信流程、測試信 |
| [docs/line.md](docs/line.md) | **LINE**：兩步訂閱／登入（加好友＋6 位數號碼）、每天的卡片、圖文選單、指令、設定 |
| [docs/telegram.md](docs/telegram.md) | **Telegram 頻道**：給國外讀者，每期貼一則（共用版、置頂、不重貼）；bot 和頻道的設定步驟 |
| [docs/english.md](docs/english.md) | **英文版 FiveMinute Daily**：routine 推完中文版接著翻、檢查、英文信／網頁／Telegram |
| [site/README.md](site/README.md) | **網站**：各頁面、網站怎麼認得讀者、個人版、每期靜態頁、PDF、推薦朋友、品牌配色 |
| [apps-script/README.md](apps-script/README.md) | **訂閱者資料**：Apps Script API、試算表欄位與分頁、確認信 |
| [tool/README.md](tool/README.md) | **工具程式**：`tool/` 每支程式在做什麼、誰執行 |
| [.github/workflows/README.md](.github/workflows/README.md) | **自動化**：每個 GitHub Action 的觸發條件、需要的金鑰 |
| [docs/v6-README.md](docs/v6-README.md) | 舊版（v6 PDF 研究報告）的完整說明，保留參考 |

---

## 系統總覽

```mermaid
flowchart LR
    subgraph SRC["外部來源"]
        RSS["Podcast RSS<br/>YouTube 頻道"]
        FRED["FRED／SEC"]
        WEB["新聞、官方網站"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        DA["data Action<br/>02:17、05:17"]
        DL["data/latest/"]
        ISS["issues/DATE/<br/>sections.json 等"]
        MAIL["mail Action<br/>send_mail.js"]
        SITE["site Action<br/>build_site／build_pdf"]
    end
    R["Claude 雲端排程<br/>每天 08:00"]
    subgraph GO["Google（fiveminute.brief）"]
        AS["Apps Script API"]
        SH[("試算表：訂閱者、評分、想追、<br/>個人版、寄送紀錄、後台紀錄")]
        GM["Gmail"]
    end
    subgraph CF["Cloudflare Pages"]
        WWW["網站<br/>fiveminute-5hu.pages.dev"]
        WH["LINE webhook<br/>/line/webhook"]
        ADM["後台 /admin<br/>（Cloudflare Access）"]
    end
    LINE["LINE 官方帳號<br/>@208hbnot"]
    U(["讀者"])
    ME(["管理者"])

    RSS & FRED --> DA --> DL --> R
    WEB --> R
    R -->|"08:40 前推送"| ISS
    ISS --> MAIL & SITE
    MAIL <-->|"讀名單、存個人版、回寫已寄、寄送紀錄"| AS <--> SH
    MAIL --> GM --> U
    MAIL -->|"推卡片（看我的全文＝個人版）"| LINE --> U
    SITE --> WWW
    U -->|"訂閱、登入、改勾選、看個人版"| WWW -->|"fetch API"| AS
    U -->|"加好友、傳 6 位數號碼、按選單"| LINE --> WH --> AS
    ME --> ADM -->|"admin API"| AS
```

| 角色 | 負責 | 為什麼是它 |
|---|---|---|
| **GitHub Actions** | 凌晨抓 Podcast／YouTube 新集數與 FRED、SEC 數據；寄信、推 LINE、存個人版；部署網站、Apps Script、LINE 選單 | 免費；push 觸發幾乎不延遲；雲端排程連不到的網站它連得到 |
| **Claude 雲端排程（routine）** | 搜尋新聞、讀快照、挑選、寫摘要，把每個區塊存成 `sections.json` 推上 GitHub | 只有它能上網研究、判斷、寫作 |
| **Google Apps Script** | 試算表的 API（訂閱者、個人版、登入號碼、後台資料）、確認信與登入連結信 | 免費、能用 Gmail、能存試算表 |
| **Cloudflare Pages** | 網站、LINE webhook、後台（含 Access 登入保護） | 免費、快；repo 是私人的不能用 GitHub Pages |
| **Gmail（SMTP）** | 每天寄信 | 用 fiveminute.brief 的應用程式密碼，免費 |
| **LINE Messaging API** | LINE 讀者每天收到卡片；圖文選單；6 位數登入 | 很多讀者（例如長輩）不太看 Email |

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
    Note over R: 08:00
    R->>G: git pull，讀 prompt.txt、快照、covered.json
    R->>R: 搜尋、挑 12–16 則、寫摘要、跑 check_digest.js
    R->>G: 08:40 前推 issues/DATE/（sections.json、summary.json…）
    par 推送立刻觸發
        G->>GA: mail.yml
        GA->>AS: 讀有效訂閱者
        loop 每位訂閱者
            GA->>AS: 存他這期的個人版（照勾選，網頁格式）
            GA->>U: Email（照勾選組信；「在網頁上看」連到個人版）
            GA->>U: LINE 卡片（「看我的全文」連到個人版）
        end
        GA->>AS: 回寫 last_sent（重跑不會重複寄）、寫一筆寄送紀錄
    and
        G->>GA: site.yml
        GA->>GA: 分享圖、每期 PDF、靜態頁
        GA-->>U: 網站更新：/issues/DATE/
    end
    Note over GA: 09:30 備援：push 沒觸發或中途失敗就補寄；今天沒有檔案就寄失敗通知
```

---

## 讀者怎麼訂閱

| 方式 | 流程 | 收到什麼 |
|---|---|---|
| **Email** | 首頁輸入 Email → 收確認信 → 點連結 → 立刻收到歡迎信（附最近一期） | 每天一封信，照勾選的區塊組成；可以 👍／👎 評分 |
| **LINE** | 首頁切到「LINE 訂閱」→ **1 加好友**（電腦掃 QR code，手機按按鈕）→ **2 傳畫面上的 6 位數號碼**。加好友就訂閱好了；傳號碼之後網站也認得你，首頁勾過的內容會一起存好 | 每天一張卡片：3 件事＋「看我的全文」（照勾選，和 Email 一樣）＋「下載 PDF」 |
| **兩個都要** | Email 讀者：設定頁打開「LINE 通知」並綁定。LINE 讀者：設定頁「也想用 Email 收？」填 Email、按確認信，兩份會合成一份 | Email 和 LINE 都收，內容一樣，每天不會收兩份 |

細節見 [docs/email.md](docs/email.md)、[docs/line.md](docs/line.md)、[apps-script/README.md](apps-script/README.md)。

### 網站怎麼認得讀者（登入）

沒有密碼。讀者用下面任一種方式進來一次，這個瀏覽器就記得他（每一頁、每個分頁都認得）：

| 方式 | 適合 |
|---|---|
| 點信裡的「修改喜好」或任何個人連結 | Email 讀者 |
| LINE 選單「我的設定」回來的連結 | LINE 讀者在手機上 |
| 網站右上角「登入」→ **LINE：拿 6 位數號碼傳給「早上五分鐘」**（和 LINE 訂閱同一套兩步）；**Email：寄登入連結** | 換電腦、換瀏覽器 |

認得之後：右上角是他的 LINE 大頭貼和名字（或 Email）、首頁變成「早安，○○」的個人首頁（不再叫他訂閱）、每一期網頁自動顯示他的個人版、設定頁顯示 Email 和 LINE 帳號。「在這台裝置登出」只是讓瀏覽器忘記，不會取消訂閱。細節見 [site/README.md](site/README.md)。

---

## 後台（/admin）

https://fiveminute-5hu.pages.dev/admin/ ，Cloudflare Access 擋在前面，只有 shawn901011@gmail.com 用 Gmail 驗證碼登入得了。

| 頁面 | 看什麼、做什麼 |
|---|---|
| **今天** | 今天這期有沒有產生、寄了幾封、LINE 推了幾則、錯誤名單；**LINE 本月推播用量**、Gmail 今天寄出量；有效訂閱、7 天加入／退訂、卡在待確認的人；30 天趨勢；寄送紀錄；最近幾期評分 |
| **訂閱者** | 搜尋、篩選；看某人的勾選、評分、想追、推薦人數、**他收到的那一份**；寄登入連結、停用／恢復、**刪除所有資料** |

詳見 [docs/admin.md](docs/admin.md)。

---

## 檔案結構

```
podcast-collection/
├── README.md                     ← 你正在看的這份（總覽）
├── docs/
│   ├── operations.md             ← 日常操作、帳號金鑰、出錯處理、費用
│   ├── admin.md                  ← 後台
│   ├── email.md                  ← 信件
│   ├── line.md                   ← LINE
│   └── v6-README.md              ← 舊版說明
├── routine/                      ← Claude 雲端排程的指令（改內容規則就改這裡）
│   ├── prompt.txt、sources.md、weekly-prompt.txt、test-prompt.txt
│   └── README.md
├── site/                         ← 網站（Cloudflare Pages）
│   ├── index.html                ← 讀者看到的所有頁面都在這一個檔
│   ├── admin/index.html          ← 後台畫面
│   ├── menu.json                 ← 可以勾選的項目（區塊、Podcast、YouTube、球隊、主題）
│   ├── icons/、favicon.ico、site.webmanifest
│   └── README.md
├── functions/                    ← Cloudflare Pages Functions
│   ├── line/webhook.js           ← LINE webhook（訂閱、6 位數登入、指令、抓 LINE 名稱與大頭貼）
│   └── admin/api/[[path]].js     ← 後台 API（自己驗 Access 簽章）
├── lib/line_card.mjs             ← LINE 卡片版面（寄信和 webhook 共用）
├── apps-script/                  ← 試算表的 API（自動部署到 Apps Script）
│   ├── Code.gs、appsscript.json
│   └── README.md
├── tool/                         ← 寄信、建站、PDF、分享圖、檢查、抓資料、LINE 選單、Code.gs 本機測試
│   └── README.md
├── .github/workflows/            ← 自動化（每個 Action 的說明在裡面的 README.md）
├── issues/DATE/                  ← 每一期的成品（routine 產生）
├── data/latest/                  ← Action 抓的資料快照（不要手改）
├── state/                        ← 已推薦過的內容、追蹤項目的已看紀錄
└── knowledge/、research/、weekly/、samples/、notes/  ← v6 時期的資料（保留）
```

---

## 目前狀態

| 項目 | 狀態 |
|---|---|
| 每日內容（routine） | ✅ 每天台北 08:00 產生，08:40 前推上 main；週六休刊、週日「本週精選」 |
| Email 寄送（GitHub Actions＋Gmail SMTP） | ✅ 推送後立刻寄；09:30 備援 |
| 網站（Cloudflare Pages） | ✅ 自動部署；每期靜態頁、PDF、分享圖 |
| LINE（官方帳號＋webhook＋圖文選單） | ✅ 2026-11-11 上線；2026-11-12 起內容和 Email 一樣（個人版）、兩步訂閱／登入 |
| 網站登入、個人首頁、個人版 | ✅ 2026-11-12 上線（個人版從 11/12 之後寄出的期數開始有） |
| 後台 /admin | ✅ 2026-11-12 上線（寄送紀錄從下一次寄信開始記） |
| Apps Script | ✅ 只做資料 API 與確認信，改了自動部署 |
| ⚠ LINE 推播額度 | 免費方案每月約 200 則，**大約 9 位 LINE 讀者就會用完**；後台「今天」頁看實際用量，快滿時要決定升級或調整 |
| 每週複習 | ⏸ 暫停 |
| 自訂網域 | ⏸ 暫不處理 |

---

## 版本歷史

| 版本 | 日期 | 重點 |
|---|---|---|
| v7.5 | 2026-11-12 | **讀者自助與一致性**：網站「登入」（LINE 6 位數號碼／Email 登入連結），認得讀者後右上角顯示 LINE 大頭貼與名字、個人首頁、每期自動顯示個人版、登出。**LINE 和 Email 內容一樣**：寄信時存每人的個人版，LINE「看我的全文」和信裡「在網頁上看」都連到它。**LINE 訂閱與登入同一套兩步**（加好友＋傳號碼），首頁勾選會一起存。LINE 讀者可在設定頁加上 Email（確認後合併成一份）。已訂閱的人在首頁重勾，信裡的連結會帶著新勾選。**後台 /admin**（今天、訂閱者；Cloudflare Access＋自驗簽章；寄送紀錄、後台紀錄、刪除所有資料） |
| v7.4 | 2026-11-11 | **LINE**：首頁可選 Email／LINE 訂閱、加好友就訂閱、Email 訂閱者可綁 LINE、每天推卡片、圖文選單。**每期 PDF**（手機尺寸）。**信件改成成熟日報外觀**（FT 配色：暖灰黑字、酒紅連結、鮭魚粉重點框，綠色只在 logo）；Gmail 不再把內文折成「•••」 |
| v7.3 | 2026-11-10 | 網站重新設計（iOS 玻璃質感、墨綠＋萊姆品牌）；每期靜態頁、分享預覽圖、sitemap；推薦朋友；白話規則（`check_digest.js` 擋術語）；收件匣預覽文字 |
| v7.2 | 2026-11-09 | 寄信改由 GitHub Actions（push 觸發，不再靠 Apps Script 08:45 排程）；網站自己畫所有頁面，Apps Script 只當 API；Apps Script 自動部署；追蹤 Podcast／YouTube／球隊／主題 |
| v7.1 | 2026-11-07 | 訂閱版：訂閱網站、勾選區塊、每人不同的信；品牌「早上五分鐘」、寄件帳號 fiveminute.brief |
| v7 | 2026-11-06 | 不做 PDF 研究報告，改成 TLDR 式每日精選信 |
| v6 | 2026-11-02 | A4 研究報告，見 [docs/v6-README.md](docs/v6-README.md) |
| v1–v5 | 2026-10-29 起 | 手機版 PDF，Podcast 收斂 |
