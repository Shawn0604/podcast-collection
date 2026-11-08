# 早上五分鐘：每日市場與科技精選

每天早上 9 點前寄出一封電子報：從新聞、官方數據與 Podcast 裡挑 10 幾則值得看的，每則只寫 2–3 句和「值得點嗎」，要不要點開由讀者自己決定。親友可以在網頁上訂閱，只勾選自己想收的區塊。

- **訂閱頁**：https://fiveminute-5hu.pages.dev
- **寄件信箱**：fiveminute.brief@gmail.com（寄件人名稱「早上五分鐘」）
- **形式模仿**：[Abnormal Returns](https://abnormalreturns.com/)（每天挑選、分類列連結）＋ [TLDR](https://tldr.tech/)（每則標題、2–3 句、長度，訂閱時勾選版本）

這個 repo 是整個系統的中樞：排程指令、來源清單、抓資料的程式、信件版型、訂閱網站的程式碼，以及每一期的成品都放在這裡。

---

## 目錄

1. [目前狀態](#1-目前狀態)
2. [系統總覽](#2-系統總覽)
3. [每天發生什麼事](#3-每天發生什麼事)
4. [訂閱流程](#4-訂閱流程)
5. [一封信怎麼組成](#5-一封信怎麼組成)
6. [內容規則](#6-內容規則)
7. [為什麼這樣設計](#7-為什麼這樣設計)
8. [日常操作](#8-日常操作)
9. [檔案結構](#9-檔案結構)
10. [帳號、排程與設定位置](#10-帳號排程與設定位置)
11. [失敗時會怎樣](#11-失敗時會怎樣)
12. [費用與上限](#12-費用與上限)
13. [版本歷史](#13-版本歷史)

---

## 1. 目前狀態

> 最後更新：2026-11-07

| 項目 | 狀態 |
|---|---|
| **v7.1 訂閱版**（`main`） | ✅ 2026-11-07 起上線。routine 每天產生 `sections.json`，Apps Script 08:45 依訂閱者寄出 |
| **發刊日** | 週一到週五日報；**週六休刊**；**週日「本週精選」**（2026-11-08 起） |
| **讀者功能**（2026-11-08 起） | 刊頭有則數、閱讀時間、目錄、「在網頁上看」；信末有 👍／👎 評分與轉寄；確認訂閱後立刻寄歡迎信附最近一期；網頁版 `?issue=日期`、過去各期 `?archive` |
| **推送前檢查** | `tool/check_digest.js`：區塊、則數、連結樣式、重複推薦、來源紀錄，不通過不准推 |
| 訂閱網站（Apps Script＋Cloudflare Pages） | ✅ https://fiveminute-5hu.pages.dev |
| fiveminute.brief 寄信 | ✅ 已確認能送達（11/07） |
| data snapshot Action | ✅ 2026-11-07 起改成台北 02:17、05:17 各跑一次（原本 07:30 會被 GitHub 延到 11 點） |
| 每週複習 | ⏸ 2026-11-06 起暫停（v6 的 PDF 複習，和 v7 內容不搭） |
| 舊的 Apps Script「Podcast 收斂」（Shawn 帳號） | ⏹ 觸發器應刪除，已由 fiveminute.brief 帳號的新專案取代 |
| `v7-test` 分支 | 🧪 之後改版先在這裡測試（見第 8 節） |

**開放親友訂閱前**：確認 Shawn 收到第一封由 Apps Script 依訂閱區塊寄出的「早上五分鐘」，再分享訂閱網址。

---

## 2. 系統總覽

```mermaid
flowchart LR
    subgraph GA["GitHub Actions（免費）"]
        DA["data snapshot<br/>每天 02:17、05:17"]
    end
    subgraph SRC["外部來源"]
        RSS["13 個 Podcast RSS"]
        FRED["FRED／SEC EDGAR"]
        WEB["新聞、官方網站、研究"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        CFG["routine/<br/>prompt.txt、sources.md"]
        DL["data/latest/<br/>media.json、FRED、SEC"]
        ISS["issues/DATE/<br/>sections.json 等"]
        ST["state/covered.json<br/>已推薦過的"]
    end
    subgraph CL["Claude 雲端排程"]
        R["每日 routine<br/>每天 08:00"]
    end
    subgraph GO["Google（fiveminute.brief 帳號）"]
        AS["Apps Script<br/>網頁＋每天 08:45 寄信"]
        SH["試算表<br/>訂閱者名單"]
        GM["Gmail"]
    end
    CF["Cloudflare Pages<br/>fiveminute-5hu.pages.dev"]
    U(["訂閱者"])

    RSS --> DA
    FRED --> DA
    DA --> DL
    CFG --> R
    DL --> R
    WEB --> R
    ST <--> R
    R --> ISS
    ISS --> AS
    AS <--> SH
    AS --> GM --> U
    U -->|訂閱／修改喜好| CF
    CF -->|iframe 嵌入| AS
```

| 角色 | 負責 | 為什麼是它 |
|---|---|---|
| **GitHub Actions** | 每天凌晨（02:17、05:17）抓 Podcast RSS 的新集數、FRED／SEC 官方數據，存成快照 | Claude 雲端排程打不開 YouTube／Podcast 頁面、連不到 FRED，GitHub 可以 |
| **Claude 雲端排程（routine）** | 搜尋新聞、讀快照、挑選、寫摘要，把每個區塊存成 `sections.json` 推上 GitHub | 只有它能上網研究、判斷、寫作 |
| **GitHub repo** | 存指令、來源清單、快照、每期成品、已推薦清單 | 各方透過它交換檔案；所有改動都有版本紀錄 |
| **Google Apps Script** | 訂閱網頁（訂閱、確認、修改、取消）、訂閱者名單、每天依每人勾選的區塊組信寄出 | 免費、能用 Gmail 寄信、能存試算表，而且能當網站 |
| **Cloudflare Pages** | 短網址，用 iframe 把 Apps Script 的網頁包起來 | Apps Script 的網址太長，repo 是私人的不能用 GitHub Pages |

---

## 3. 每天發生什麼事

```mermaid
sequenceDiagram
    autonumber
    participant GA as GitHub Actions
    participant G as GitHub
    participant R as Claude routine
    participant AS as Apps Script
    participant U as 訂閱者
    Note over GA: 02:17、05:17（GitHub 可能延遲數小時）
    GA->>G: fetch_data.js → data/latest/fred-*、sec-*
    GA->>G: fetch_media.js → data/latest/media.json（最近 96 小時的新集數）
    Note over R: 08:00（實際約 08:07 開始）
    R->>G: git pull，讀 prompt.txt、sources.md、covered.json、版型
    R->>R: 讀 media.json、跑 data.js 取市場數字
    R->>R: WebSearch → WebFetch 搜尋結果裡的網址（新聞、官方、文章）
    R->>R: 挑 12–16 則，分到 6 個區塊，每則寫摘要＋值得點嗎
    R->>G: 推 issues/DATE/sections.json、digest.html、summary.json、sources.json、state/covered.json
    Note over AS: 08:45
    AS->>G: 抓 issues/DATE/sections.json
    alt 抓到
        loop 每位 active 訂閱者
            AS->>AS: 依勾選的區塊組信
            AS->>U: 用 fiveminute.brief 的 Gmail 寄出
        end
    else 還沒推上來
        AS->>AS: 每 15 分鐘重試，最多 4 次
        AS->>U: 仍失敗 → 只寄「[失敗] 早上五分鐘」給 Shawn
    end
```

**時間預算**：測試時 routine 從開始到推送約 10–15 分鐘，比 08:40 的期限早很多。

---

## 4. 訂閱流程

```mermaid
sequenceDiagram
    autonumber
    actor U as 讀者
    participant CF as fiveminute-5hu.pages.dev
    participant AS as Apps Script 網頁
    participant SH as 訂閱者試算表
    participant M as 讀者信箱
    U->>CF: 打開短網址
    CF->>AS: iframe 載入訂閱頁（參數原樣轉過去）
    U->>AS: 勾選區塊、填 email、按「訂閱」
    AS->>SH: 新增一列：status = pending、新 token
    AS->>M: 寄「請確認訂閱」信（連結 ?confirm=token）
    U->>CF: 點確認連結
    CF->>AS: ?confirm=token
    AS->>SH: status = active
    AS-->>U: 「訂閱完成！明天早上開始寄給你」
    Note over U,M: 之後每封信底部都有「修改喜好或取消訂閱」（?t=token）
    U->>CF: 點修改喜好
    CF->>AS: ?t=token → 顯示目前勾選
    U->>AS: 改勾選 → 儲存，或按取消訂閱
    AS->>SH: 更新 sections 或 status = unsubscribed
```

**訂閱者狀態**

```mermaid
stateDiagram-v2
    [*] --> pending: 在訂閱頁送出
    pending --> active: 點確認信連結
    pending --> pending: 10 分鐘後再送出 → 重寄確認信
    active --> active: 修改勾選的區塊
    active --> unsubscribed: 按取消訂閱
    unsubscribed --> active: 從舊信的連結重新勾選並儲存
```

**保護機制**
- **雙重確認**：一定要點信裡的連結才會開始寄，別人無法幫你亂訂閱。
- **不透露誰訂閱了**：已訂閱的信箱再送出一次，只會收到「修改喜好」連結，頁面不會顯示「已訂閱」。
- **防洗信**：同一個信箱 10 分鐘內不重寄確認信。
- **一鍵退訂**：每封信都有連結，也帶 `List-Unsubscribe` 標頭，Gmail 會在信件上方顯示「取消訂閱」。

---

## 5. 一封信怎麼組成

routine 只寫一次內容，按區塊分開存；Apps Script 依每個人勾選的區塊組出不同的信。這就是 TLDR 的做法：個人化到「選區塊」這一層。

```mermaid
flowchart TB
    subgraph J["issues/DATE/sections.json"]
        T0["takeaways<br/>今天要記住的 3 件事"]
        S1["markets 市場數字"]
        S2["macro 總經與央行"]
        S3["tw 台股與半導體"]
        S4["ai AI 與科技產業"]
        S5["podcasts Podcast 精選"]
        S6["calendar 接下來要看"]
    end
    A["訂閱者 A<br/>勾全部"] --- MA["刊頭＋3 件事＋6 個區塊＋頁尾"]
    B["訂閱者 B<br/>勾 tw、podcasts"] --- MB["刊頭＋3 件事＋台股＋Podcast＋頁尾"]
    T0 --> MA & MB
    S1 & S2 & S3 & S4 & S5 & S6 --> MA
    S3 & S5 --> MB
```

| 區塊 key | 名稱 | 內容 | 則數 |
|---|---|---|---|
| `takeaways` | 今天要記住的 3 件事 | 每人都會收到；每件一句、帶一個數字、連到來源 | 3 |
| `markets` | 市場數字 | S&P 500、Nasdaq、美國 10 年債、VIX、Brent、美元兌台幣、澳幣兌美元：最新、前一日、一年前、資料日 | 7 列 |
| `macro` | 總經與央行 | Fed、RBA、通膨、就業、利率與匯率、全球市場大事 | 2–4 |
| `tw` | 台股與半導體 | 台股、台積電與供應鏈、全球半導體與記憶體 | 2–4 |
| `ai` | AI 與科技產業 | AI 公司與模型、雲端與資料中心、大型科技、創投 | 2–4 |
| `podcasts` | Podcast 精選 | `media.json` 裡過去 72 小時的新集數，附建議收聽段落 | 3–6 |
| `calendar` | 接下來要看 | 未來幾天的重要數據與事件，連到官方行事曆 | 2–3 |

**每一則長這樣**（TLDR 格式）

```
Podcast｜All-In｜82 分鐘｜依節目介紹          ← 類型｜來源｜長度
選後資料中心會不會被叫停？四位矽谷投資人吵起來   ← 中文標題（藍色加底線，整行是連結）
民主黨大勝後，各州可能收緊資料中心審批。         ← 摘要 1–2 句
值得點嗎：18:00–31:00 在吵資料中心，其他可以跳過。 ← 點進去會多得到什麼
[ 收聽 → ]                                    ← 藍框按鈕（新聞、文章是「閱讀原文 →」）
```

**可以點的地方一律藍色**：標題藍字加底線、每則最後一個藍框按鈕、「3 件事」句尾的「來源 →」、行事曆的「〇〇行事曆 →」。讀者一眼就知道哪裡能點（2026-11-07 依使用者回饋加上）。

區塊的 key 與名稱寫在兩個地方，要改必須一起改：`routine/prompt.txt` 第 3 節，和 `apps-script/Code.gs` 的 `SECTIONS`。

---

## 6. 內容規則

完整規則在 [routine/prompt.txt](routine/prompt.txt)，重點如下：

- **寫得像人，不像 AI**（2026-11-08 起）：標題自己寫中文（12–22 字，講結論）；摘要 1–2 句、70 字內、最多 2 個數字；「值得點嗎」25 字內，寫點進去會多得到什麼，每則換說法；不寫「本報」「值得注意的是」「意味著」「一塊拼圖」這類用語。prompt 第 3.5 節附改寫前後範例，`check_digest.js` 會擋英文標題和黑名單用語。

- **只挑選和說明，不寫研究報告**：寫到「讓讀者知道值不值得點」就停。
- **挑選三問**：跟市場、總經、科技產業有關而且是新的？看完能學到東西？來源可信？
- **每個新聞連結都要實際打開過**，內容要符合摘要；不編造、不猜網址、不用首頁充數。
- **Podcast 只根據節目說明寫**，摘要開頭寫「依節目說明：」，不假裝聽過整集。說明欄只有廣告的（例如股癌）就寫「本集主題未在說明欄列出」。
- **數字寫明誰說的、什麼時候**；預測寫成「X 預估」；只有單一二手來源就寫「據 X 報導」。
- **市場數字只能從 FRED 快照取**，FRED 常落後 1–2 個交易日，表下註明資料日。
- **不重複推薦**：`state/covered.json` 有的不再放；同一個事件全信只放 1 則。
- **更正**：發現前幾期寫錯，就在當天「3 件事」最後加一行「更正：…」。
- **週日本週精選**：不另外找新聞，從本週各期重新挑，寫成一週的角度；市場表改成和一週前比。
- **不給買賣建議。**

---

## 7. 為什麼這樣設計

這些決定都是實際測試踩過坑之後定下的。

```mermaid
flowchart TD
    Q1{"Claude routine 能直接<br/>打開 YouTube 頁面嗎？"} -->|"不行：沒在搜尋結果出現過的網址<br/>會卡在沒人能回答的權限確認，5 分鐘後逾時"| D1["影音改由 GitHub Actions 先抓好"]
    D1 --> Q2{"用 YouTube Data API？"}
    Q2 -->|"要建 API key、多一步設定"| D2["改用每個節目的 Podcast RSS<br/>13 個節目都有，免金鑰"]
    Q3{"用電子報平台<br/>（beehiiv、Kit、Buttondown）？"} -->|"API 寄信要付費，<br/>也做不到每人不同區塊"| D3["Apps Script 自己組信、自己寄"]
    Q4{"訂閱網站放哪？"} -->|"repo 是私人的，不能用 GitHub Pages"| D4["Apps Script 當網站<br/>＋ Cloudflare Pages 短網址"]
    Q5{"從誰的 Gmail 寄？"} -->|"不想用個人信箱寄給親友"| D5["另開 fiveminute.brief<br/>失敗通知仍寄 Shawn"]
```

| 決定 | 原因 |
|---|---|
| **不做 PDF，改寄 HTML 信** | 使用者想要「提供部分資訊，讓讀者自己決定要不要點」，不是把全部內容塞進 PDF。參考的 TLDR、Abnormal Returns 和多個個人自動化專案都是寄信，沒有人做 PDF |
| **routine 不用子代理（Agent）** | 子代理的 WebFetch 同樣會卡在權限確認；排程設定裡已用 `disallowed_tools` 停用 |
| **WebFetch 不跟著轉址** | 轉址後的新網址沒在搜尋結果出現過，一樣會卡住 |
| **Podcast 用 RSS，不用 YouTube** | YouTube 官方 RSS 目前回 404；從 GitHub 解析 YouTube 網頁常被擋；YouTube API 要金鑰。RSS 公開、穩定，有標題、長度、說明、時間軸 |
| **分區塊輸出，Apps Script 組信** | 內容只寫一次，訂閱者再多也不增加 Claude 的工作量 |
| **雙重確認＋token 連結** | 不用帳號密碼也能安全地修改喜好與退訂 |
| **Cloudflare 頁面只是外框** | 訂閱頁的文字、選項都在 Apps Script 裡改，Cloudflare 幾乎永遠不用重新上傳 |

---

## 8. 日常操作

| 我想… | 怎麼做 |
|---|---|
| **加減追蹤的 Podcast** | 改 [routine/sources.md](routine/sources.md) 的「Podcast RSS」段落，一行「- 名稱：RSS 網址」。推上 GitHub 後 Action 會立刻重抓 |
| **改挑選標準、寫法、則數** | 改 [routine/prompt.txt](routine/prompt.txt)，推上 main，隔天生效 |
| **新增或改名區塊** | 同時改 `routine/prompt.txt` 第 3 節和 `apps-script/Code.gs` 的 `SECTIONS`，Apps Script 要發佈新版本 |
| **改訂閱頁的文字或樣式** | 改 `apps-script/Page.html`，貼到 Apps Script → 部署 → 管理部署作業 → 編輯 → 版本選「新版本」 |
| **看讀者評分與意見** | 打開「早上五分鐘 訂閱者」試算表的「評分」分頁（時間、期數、email、👍／👎、意見） |
| **看某一期的網頁版** | https://fiveminute-5hu.pages.dev/?issue=2026-11-09 ；過去各期：https://fiveminute-5hu.pages.dev/?archive |
| **看誰訂閱了** | 打開 fiveminute.brief 雲端硬碟裡的「早上五分鐘 訂閱者」試算表 |
| **手動幫人退訂** | 在試算表把那一列的 `status` 改成 `unsubscribed` |
| **寄一封樣本給自己** | Apps Script 函式選單選 `testToMe` → 執行（讀 `v7-test` 分支的測試期） |
| **測試新的 prompt** | 推到 `v7-test` → 啟用測試排程、執行、看結果、停用（見下方） |
| **看今天 routine 跑得怎樣** | claude.ai → Code → Routines → 每日精選 v7 → 最近一次執行 |

**改版流程：先測試再上線**

```mermaid
flowchart LR
    A["改 v7-test 分支"] --> B["啟用測試排程<br/>trig_01KXuv…"] --> C["執行一次<br/>產出 test/DATE-v7/"] --> D{"看 RUN-NOTES、<br/>預覽信件"}
    D -->|有問題| A
    D -->|沒問題| E["停用測試排程"] --> F["帶到 main"]
```

測試排程用 [routine/test-prompt.txt](routine/test-prompt.txt) 覆寫部分規則：只在 `v7-test` 工作、產出放 `test/`、不寄信、另外寫 `RUN-NOTES.md`。

---

## 9. 檔案結構

```
podcast-collection/
├── README.md                  ← 你正在看的這份
├── routine/
│   ├── prompt.txt             ← 每日 routine 的完整指令（內容規則都在這）
│   ├── sources.md             ← 追蹤的 Podcast RSS、文章與研究來源
│   ├── test-prompt.txt        ← 測試排程的覆寫規則
│   ├── README.md              ← 排程設定與 v6 舊規格
│   └── weekly-prompt.txt      ← 每週複習（已暫停）
├── apps-script/               ← 貼到 fiveminute.brief 的 Apps Script 專案
│   ├── Code.gs                ← 訂閱 API、每天組信寄信、setup、testToMe
│   ├── Page.html              ← 訂閱／修改喜好頁
│   └── README.md              ← 部署步驟
├── site/                      ← 上傳到 Cloudflare Pages
│   ├── index.html             ← 短網址外框，iframe 嵌入 Apps Script
│   └── README.md
├── tool/
│   ├── fetch_media.js         ← Action：Podcast RSS → data/latest/media.json
│   ├── fetch_data.js          ← Action：FRED、SEC → data/latest/
│   ├── data.js                ← routine 讀 FRED／SEC 快照的工具
│   ├── data-series.json       ← 要抓哪些 FRED 系列與 SEC 公司
│   ├── digest-template.html   ← 信件各區塊的 HTML 版型
│   └── （其餘為 v6 的 PDF 工具，保留給舊期）
├── .github/workflows/data.yml ← 每天凌晨 02:17、05:17 的 data snapshot Action
├── data/latest/               ← Action 產生的快照（不要手改）
├── issues/DATE/               ← 每期成品
│   ├── sections.json          ← Apps Script 讀這個組信
│   ├── digest.html            ← 完整一封信（存檔用）
│   ├── summary.json           ← 主旨、3 件事、則數、備註
│   └── sources.json           ← 每則的來源、網址、怎麼確認的
├── state/covered.json         ← 已推薦過的集數與文章（避免重複）
├── test/                      ← （v7-test）測試期的成品與 RUN-NOTES
├── docs/v6-README.md          ← v6（PDF 研究報告）時期的完整說明
├── knowledge/、research/、weekly/、samples/  ← v6 時期的知識庫、標竿研究、週複習、範例（保留）
```

---

## 10. 帳號、排程與設定位置

| 東西 | 位置 | 帳號 |
|---|---|---|
| GitHub repo | `Shawn0604/podcast-collection`（私人） | Shawn0604 |
| data snapshot Action | `.github/workflows/data.yml`，cron `17 18 * * *`、`17 21 * * *` UTC＝台北 02:17、05:17（GitHub 排程常延遲，避開整點、跑兩次）；改到 `sources.md`、`tool/fetch_*.js` 時也會自動跑 | — |
| 每日 routine | claude.ai → Code → Routines「每日精選 v7（GitHub）」`trig_01SWDjN5zW9Jxp8MiEWVJ7sr`，cron `0 0 * * *` UTC＝台北 08:00，停用 Agent／Task | Shawn 的 Claude |
| 測試 routine | 「每日精選 v7 測試（一次性）」`trig_01KXuvUKsoAtjTr32Z9Cx1Sj`，平常停用 | Shawn 的 Claude |
| 週複習 routine | `trig_01XcUUwtbjTuTw71mihKzngt`，暫停 | Shawn 的 Claude |
| Apps Script 專案「早上五分鐘」 | script.google.com；指令碼屬性 `GITHUB_TOKEN`、`SHEET_ID`、`WEB_URL`；服務 Gmail API；觸發器 `daily` 每天 08:45 | fiveminute.brief |
| 訂閱者試算表「早上五分鐘 訂閱者」 | fiveminute.brief 的雲端硬碟（`setup` 建立） | fiveminute.brief |
| GitHub token | fine-grained `fiveminute-apps-script`，只能讀這個 repo，2027-11-07 到期 | Shawn0604 |
| Cloudflare Pages 專案 | `fiveminute` → https://fiveminute-5hu.pages.dev | Shawn 的 Cloudflare |
| 失敗通知、測試信收件人 | `Code.gs` 的 `ADMIN`＝shawn901011@gmail.com | — |

> ⚠️ **GitHub token 會在 2027-11-07 到期。** 到期前到 GitHub → Settings → Developer settings → Fine-grained tokens 重新產生，貼到 Apps Script 的指令碼屬性 `GITHUB_TOKEN`。

---

## 11. 失敗時會怎樣

| 狀況 | 系統會怎麼做 | 你會看到 |
|---|---|---|
| Podcast RSS 某個節目抓不到 | `media.json` 的 `failed` 記下來，routine 略過那個節目 | 那天少了該節目，信照常寄 |
| 某個新聞網頁打不開 | routine 換來源或刪掉那則 | 信照常寄，則數可能少一點 |
| routine 沒推出 `sections.json` | Apps Script 每 15 分鐘重試，最多 4 次 | 仍失敗：Shawn 收到「[失敗] 早上五分鐘 DATE」，訂閱者當天沒信 |
| `check_digest.js` 不通過 | routine 修正後重跑；08:40 前修不好就刪掉出問題的幾則 | 信照常寄，則數可能少一點 |
| routine 本身出錯 | routine 寄「[失敗] 早上五分鐘 MM/DD」給 Shawn | 失敗原因與已找到的連結 |
| 寄給某位訂閱者失敗 | 跳過那位，繼續寄其他人；碰到每日上限就停 | Shawn 收到失敗清單；沒寄到的人隔天不會補寄 |
| Apps Script 重跑 | 用試算表的 `last_sent` 判斷，同一天不會重複寄 | — |

---

## 12. 費用與上限

| 項目 | 費用 | 上限 |
|---|---|---|
| GitHub 私人 repo＋Actions | 免費 | Action 每天約 1 分鐘 |
| Claude 雲端排程 | 包含在 Claude 訂閱方案 | 每天約 10–15 分鐘 |
| Apps Script、Gmail、試算表 | 免費 | 一般 Google 帳號用 Apps Script 寄信，每天約 100 位收件人（未查證的估計），適合親友圈規模 |
| Cloudflare Pages | 免費 | 遠低於免費額度 |
| Podcast RSS | 免費 | 不用金鑰 |

訂閱者超過約 100 人時，要換成專門的寄信服務（例如 Resend、Amazon SES），只需要改 `Code.gs` 的 `send()`。

---

## 13. 版本歷史

```mermaid
timeline
    title 早上五分鐘的演進
    2026-10-29 : v1–v5 手機版 PDF
               : Podcast 收斂、Apps Script 寄附件
    2026-11-02 : v6 A4 研究報告
               : 深度研究、證據標籤、知識庫、FRED／SEC 快照
    2026-11-06 : v7 每日精選
               : 不做 PDF，改寄 TLDR 式 HTML 信
               : Podcast 改由 Action 抓 RSS
               : 週複習暫停
    2026-11-07 : v7.1 訂閱版上線
               : 訂閱網站、勾選區塊、每人不同的信
               : 改名「早上五分鐘」、專用寄件帳號、Cloudflare 短網址
```

| 版本 | 日期 | 重點 |
|---|---|---|
| v7.1 | 2026-11-07 | 訂閱版：Apps Script 訂閱網站（雙重確認、修改喜好、退訂）、依勾選區塊組信、品牌「早上五分鐘」、寄件帳號 fiveminute.brief、Cloudflare Pages 短網址。11/07 切換到 main |
| v7 | 2026-11-06 | 方向改變：從「把全部內容放進 PDF」改成「提供部分資訊＋連結，讀者自己決定要不要點」。模仿 Abnormal Returns＋TLDR；routine 直接寄 HTML 信；Podcast 由 Action 抓 RSS；不再需要 Apps Script 寄 PDF |
| v6 | 2026-11-02 | A4 直式研究報告，約 11 頁：儀表板、要聞、4–5 頁深度研究、知識累積區、證據標籤。完整說明見 [docs/v6-README.md](docs/v6-README.md) |
| v1–v5 | 2026-10-29 起 | 390×693 手機版 PDF，Podcast 收斂 |
