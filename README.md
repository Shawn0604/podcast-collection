# podcast-collection：每日國際情報＋長期知識系統

每天早上自動收到一封 Gmail，附件是當天的手機版 PDF：今日重要情報、2–3 個一頁式深度主題、知識測驗，以及可以直接點開的資料來源。同一份 PDF 也會存到 Google Drive。每週日另外寄一份週複習，內含 10 題測驗。所有整理過的知識都會累積在 `knowledge/`，之後每天產出前都會先讀。

這個 repo 是整個系統的中樞：排程指令、版型、檢查工具、知識庫和每一期的成品都放在這裡。

---

## 1. 系統總覽

```mermaid
flowchart LR
    subgraph Claude["Claude 雲端（claude.ai routines）"]
        D["每日排程<br/>每天 08:00"]
        W["週複習排程<br/>週日 07:00"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        P["routine/*.txt<br/>指令與寫作規範"]
        T["tool/<br/>版型、PDF、檢查工具"]
        K["knowledge/<br/>長期知識庫"]
        I["issues/DATE/<br/>每日成品"]
        WK["weekly/DATE/<br/>週複習成品"]
    end
    subgraph Google["Google"]
        A["Apps Script<br/>每天 09:30"]
        G["Gmail<br/>附件信"]
        DR["Drive<br/>Podcast 收斂資料夾"]
    end
    P --> D & W
    T --> D & W
    K <--> D & W
    D --> I
    W --> WK
    I --> A
    WK --> A
    A --> G
    A --> DR
```

| 角色 | 負責 | 為什麼這樣分 |
|---|---|---|
| **Claude 雲端排程** | 研究、查證、寫作、產生 PDF、更新知識庫、推上 GitHub | 只有它能上網研究、執行程式產 PDF |
| **GitHub repo** | 存指令、工具、知識庫與每期成品 | 讓 Claude 和 Google 之間能交換檔案，所有內容也有版本紀錄 |
| **Google Apps Script** | 從 GitHub 抓 PDF，寄 Gmail、存 Drive | Claude 的 Gmail／Drive 連接器只能傳文字，無法寄附件或上傳 PDF |

---

## 2. 每日時間軸

```mermaid
sequenceDiagram
    autonumber
    participant R as 每日排程（Claude）
    participant G as GitHub
    participant A as Apps Script
    participant M as Gmail / Drive
    Note over R: 08:00 啟動（實際會晚幾分鐘）
    R->>G: git pull，讀 routine/prompt.txt 與 writing-guide.md
    R->>G: 讀 knowledge/、最近幾期、state/covered.json
    R->>R: 收集 → 查證 → 選題 → 寫作
    R->>R: 產生 PDF → 版面檢查 → 來源與超連結檢查
    R->>G: 推 issues/DATE/、knowledge/、state/（約 08:15–08:30）
    Note over A: 09:30 左右觸發
    A->>G: 抓 issues/DATE/podcast.pdf 與 summary.json
    alt 抓到
        A->>M: 存 Drive、寄附件信
    else 還沒推上來（404）
        A->>A: 15 分鐘後重試，最多 4 次
        A->>M: 4 次都失敗才寄「失敗」信
    end
    opt 週日且有 weekly/DATE/
        A->>M: 再寄一封週複習、存 Drive
    end
```

一般情況下，雲端排程大約 10–15 分鐘跑完，所以 09:30 前早就推上去了。重試機制是為了排程啟動延遲或研究時間較長的情況。

---

## 3. 每日排程內部流程

排程本身的設定只有一句話：「git pull，然後照 `routine/prompt.txt` 執行」。實際的步驟都寫在 repo 裡，**要改內容只要改檔案並 push，隔天就生效**，不用動排程設定。

```mermaid
flowchart TD
    S([08:00 啟動]) --> PULL[git pull<br/>讀 prompt.txt、writing-guide.md、版型]
    PULL --> READ[讀舊資料<br/>knowledge/index.json、log.md<br/>最近 7 天 summary、最近 3 天 report<br/>state/covered.json]
    READ --> COL[收集近 72 小時情報<br/>官方 → 原始研究 → 白皮書 → 可靠新聞 → 專家／Podcast]
    COL --> VER[查證<br/>每個網址都用 WebFetch 打開確認<br/>區分事實／觀點／推論]
    VER --> PICK[選題<br/>4–6 則今日情報<br/>2–3 個深度主題，優先接得上知識庫的]
    PICK --> WRITE[寫作：照 writing-guide.md<br/>report.md、issue.html、sources.json、summary.json]
    WRITE --> KB[更新知識庫<br/>有相近主題就更新，沒有才新建<br/>雙向關聯、log.md]
    KB --> PDF[make_pdf.js 產生 PDF]
    PDF --> LAYOUT{版面檢查<br/>超出頁面或<br/>撞到頁底框？}
    LAYOUT -- 有警告 --> TRIM[刪減內容] --> PDF
    LAYOUT -- 沒有 --> SELF[對照寫作規範自我檢查]
    SELF --> CHK{check_issue.js<br/>來源、連結、知識庫}
    CHK -- 錯誤 --> FIX[修正或刪掉有問題的內容] --> PDF
    CHK -- 通過 --> PUSH[更新 covered.json<br/>git push]
    PUSH --> E([完成，不寄信])
    PUSH -. 推不上去 .-> FAIL[寄「失敗」信<br/>附今天一句話與 3 件事]
```

---

## 4. 每週複習流程

```mermaid
flowchart TD
    S([週日 07:00 啟動]) --> PULL[git pull<br/>讀 weekly-prompt.txt、writing-guide.md]
    PULL --> READ[讀本週資料<br/>7 天的 report、summary、sources<br/>knowledge/log.md 與本週更新的主題]
    READ --> WRITE[整理<br/>本週重要事件 5–7 則<br/>本週知識概念 4–6 個<br/>跨領域關聯、下週待追蹤<br/>10 題測驗＋解析]
    WRITE --> KB[補上本週才看出的跨領域關聯]
    KB --> PDF[產生 PDF → 版面檢查 → check_issue.js]
    PDF --> PUSH[推上 weekly/DATE/]
    PUSH --> MAIL[09:30 由 Apps Script 接在每日信之後寄出]
```

週複習以 repo 內本週的資料為主，不需要重新大量上網研究，所以比每日排程快。

---

## 5. 設計重點

### 5.1 為什麼要繞道 GitHub
Claude 雲端排程寄得了 Gmail，但連接器只能傳文字。一份 PDF 轉成文字（base64）會變成幾十萬到上百萬字元，不實際。所以改成「Claude 推檔案到 GitHub → Google 自己來拿」。Apps Script 用 GitHub API 讀檔，寄信、存 Drive 都在 Google 內部完成。

### 5.2 為什麼指令放在 repo
排程是用 API 建立的，改設定要整份重送。把指令放在 `routine/*.txt`，排程每次都讀最新版。這樣做有三個好處：改內容只要 push、每次修改都有版本紀錄、出問題可以直接回到上一版。

### 5.3 為什麼用 Gmail API 寄信
Apps Script 內建的 `GmailApp` 和 `MailApp` 都會把主旨的 emoji（🧠、📚）變成亂碼。改成自己組信，主旨用 RFC 2047 的 UTF-8 編碼，再透過 Gmail API 寄出。

### 5.4 品質關卡：沒通過就不准推
| 檢查 | 工具 | 抓什麼 |
|---|---|---|
| 版面 | `tool/make_pdf.js` | 內容超出頁面；內容撞到頁底的結論框或頁尾 |
| 寫作 | `routine/writing-guide.md` 第 9 節 | 排程逐項自我檢查：一頁五段、數字有基準、名詞有解釋、沒有口號與重複 |
| 來源與連結 | `tool/check_issue.js` | 每個連結都在 sources.json 裡、每個來源都被引用、`[n]` 編號一致、沒有範本網址、PDF 裡真的有可點的超連結 |
| 網址真實性 | `check_issue.js --online` | 實際連線：404 算錯誤；被網站擋的列為警告，排程要再用 WebFetch 確認 |
| 知識庫 | `check_issue.js` | summary 列的主題都存在，而且有當天的更新紀錄 |

### 5.5 長期知識庫
- `knowledge/index.json` 是所有主題的索引，每天第一步就讀。
- 一個概念一份 `topics/<slug>.md`，內容包括定義、原理、背景、案例、影響、跨領域關聯、待釐清、來源和更新紀錄。
- 遇到相近的主題就**更新舊檔**，不重開新檔。新資訊推翻舊說法時，保留原說法，並註明修正日期和原因。
- 主題之間的 `related` 是雙向連結。週複習負責補上當週才看得出來的跨領域關聯。
- `knowledge/log.md` 每天記一行：新建了什麼、更新了什麼、新增了哪些關聯。

### 5.6 寫作規範（v4）
詳見 [routine/writing-guide.md](routine/writing-guide.md)。重點如下：
- 每個深度主題只占 **PDF 一頁**，固定五段：**發生什麼 → 原因 → 原理 → 產業影響 → 核心結論**。
- 短句條列，全頁約 7–8 條，每條 40 字以內，重點寫在句首。
- 數字要有比較基準並說明意義；專業名詞第一次出現時附白話解釋。
- 事實附可點的來源 `[n]`；推論加「推論」標籤，或寫進結論框。
- 不寫比喻、口號或問句標題，同一件事不重複講。以資訊密度為優先，不以字數為準。

### 5.7 每期 PDF 架構
| 頁 | 內容 |
|---|---|
| 1 | 封面：今天一句話、情報數／主題數／來源數、標示說明 |
| 2 | 今日重要情報 4–6 則（領域標籤＋1–2 條短句＋來源） |
| 3–5 | 深度主題，每個一頁（五段＋核心結論框） |
| 接著 | 新舊知識關聯：今天的主題怎麼接上知識庫 |
| 接著 | 今日知識測驗 3–5 題 → 答案與解析 |
| 最後 | 資料來源（機構、日期、類型、支持哪項資訊）→ 延伸閱讀（入門／深入／產業） |

---

## 6. 檔案結構

```
issues/DATE/            每日一期
  podcast.pdf             寄出的 PDF（每日 A4 研究報告；每週 390×693 手機版；連結可點）
  summary.json            信件主旨、一句話、3 件要記住的事、頁數、用到的知識庫主題
  report.md               完整 Markdown 版
  issue.html              PDF 的 HTML 原稿
  sources.json            來源（名稱、機構、日期、網址、類型、支持哪項資訊）＋延伸閱讀
weekly/DATE/            週複習（DATE 是週日），檔案同上
knowledge/              長期知識庫（見 knowledge/README.md）
  index.json  log.md  topics/<slug>.md
state/covered.json      已用過的 Podcast 集數與主要文章，避免重複
routine/                雲端排程的指令（見 routine/README.md）
  prompt.txt              每日指令
  weekly-prompt.txt       週複習指令
  writing-guide.md        寫作規範
tool/
  make_pdf.js             HTML → PDF，含版面檢查（頁面大小取自 .page）
  pdf-v6.css              每日 A4 研究報告樣式
  issue-template-v6.html  每日版型範本（11/02 實際一期）
  charts.js               v6 圖表引擎（data-spec → SVG）
  data.js                 官方歷史資料：FRED、SEC EDGAR
  pdf.css                 每週複習樣式
  issue-template.html     每週複習版型範本
  issue-template-v1.html  v1 舊版型（保留參考）
  check_issue.js          推送前的來源、連結、知識庫檢查
apps-script/Code.gs     貼在 script.google.com 的程式（正本）
samples/                版型排版測試輸出
notes/                  v1 時期的筆記（10/30–10/31）
research/benchmarks/    標竿研究：別人的每日財經報告怎麼做（由 .claude/agents/market-report-researcher.md 產出）
```

`summary.json`（Apps Script 只用前五個欄位，這五個欄位不能改名）：

```json
{
  "date": "2026-11-01",
  "subject": "🧠 11/01｜描述式的今天一句話",
  "headline": "描述式的今天一句話",
  "takeaways": ["…", "…", "…"],
  "pages": 10,
  "topics": ["free-cash-flow", "capex-lease-accounting"]
}
```

---

## 7. 失敗處理

```mermaid
flowchart TD
    A{哪裡出錯？} --> B[雲端排程<br/>研究、PDF、檢查或推送]
    A --> C[Apps Script<br/>抓不到檔案或寄信出錯]
    B --> B1[09:15 前還過不了檢查<br/>→ 刪掉有問題的段落，推出通過的部分]
    B --> B2["推不上 GitHub<br/>→ 寄「［失敗］每日情報 MM/DD」<br/>附今天一句話＋3 件事"]
    C --> C1[HTTP 404<br/>→ 每 15 分鐘重試，最多 4 次]
    C1 --> C2["還是沒有<br/>→ 寄「［失敗］Podcast 收斂 DATE」"]
    C --> C3[週日找不到週複習<br/>→ 另寄失敗信，不影響每日信]
```

收到失敗信時，把信件內容交給 Claude Code。它可以用 RemoteTrigger 的 `list_runs` 和 `get_run_log` 查排程的執行記錄。修好之後，在 Apps Script 執行 `testToday` 補寄。

---

## 8. 各元件位置

| 元件 | 位置 | 備註 |
|---|---|---|
| 每日排程 | claude.ai → Code → Routines「每日情報＋知識（GitHub）」`trig_01SWDjN5zW9Jxp8MiEWVJ7sr` | cron `0 0 * * *` UTC＝每天台北 08:00 |
| 週複習排程 | claude.ai → Code → Routines「每週複習（GitHub）」`trig_01XcUUwtbjTuTw71mihKzngt` | cron `0 23 * * 6` UTC＝每週日台北 07:00 |
| 舊排程（已停用） | Claude App 排程任務「每日 Podcast 收斂」 | 無法掛 repo，推不了 GitHub；設定保留 |
| Apps Script | script.google.com「Podcast 收斂」 | 觸發器 `daily`，每天 09:30–10:00；需啟用 Gmail API 服務 |
| GitHub token | Apps Script → 專案設定 → 指令碼屬性 `GITHUB_TOKEN` | fine-grained，只對這個 repo 開 Contents: Read-only，**每年要換新** |
| Drive 資料夾 | 「Podcast 收斂」 | folder ID `12uhMlol10Gg0YlNbYUhUibKftuNVqhbl`；`Podcast收斂_DATE.pdf`、`Podcast週複習_DATE.pdf` |
| Artifact 頁面 | https://claude.ai/artifact/4gr2DV9bWZpbp3LdrZpEXy | 只有 10/29 以前的舊期數 |

---

## 9. 日常操作

| 想做的事 | 怎麼做 |
|---|---|
| 平常收信 | 什麼都不用做，每天 09:30 左右自動寄 |
| 改內容方向、領域、寫法 | 改 `routine/prompt.txt`、`weekly-prompt.txt` 或 `writing-guide.md`，然後 push |
| 重寄今天的信 | Apps Script 執行 `testToday`（如果今天有週複習，也會一起寄） |
| 重寄其他日期 | 把 `testSample` 裡的日期改成那天，再執行 |
| 暫停 | claude.ai 停用兩個 routine，Apps Script 觸發條件頁刪掉 `daily` |
| 換 GitHub token | 照下方第 10 節第 1 步建新 token，更新指令碼屬性即可 |

---

## 10. Apps Script 重新設定（換帳號或重建時）

1. 建 fine-grained token：GitHub → Settings → Developer settings → Fine-grained tokens → Generate。Repository access 只選 `podcast-collection`，Permissions → Contents 設為 **Read-only**，期限 1 年。
2. 到 script.google.com 開新專案，貼上 `apps-script/Code.gs`。左側「服務」按＋，加入 **Gmail API**（識別碼 `Gmail`）。
3. 專案設定：時區選「(GMT+08:00) 台北」，指令碼屬性新增 `GITHUB_TOKEN`。
4. 執行 `testToday`（第一次會要求授權），確認收到信、有附件、Drive 有檔案。
5. 執行 `installTrigger`，建立每天 09:30–10:00 的觸發器。

---

## 11. 費用

- **GitHub 私人 repo、Apps Script、Gmail、Drive**：免費，用量遠低於免費額度。
- **Drive 空間**：每期約 0.5–1 MB，一年約 300–400 MB，算在 Google 帳號的 15 GB 免費空間內。
- **Claude**：雲端排程用的是 Claude 訂閱方案的用量，不另外收費。只有在 claude.ai 開了額外用量（extra usage），而且超過方案額度時，才會另外計費。

---

## 12. 版本歷史

| 日期 | 版本 | 變更 |
|---|---|---|
| 2026-10-28 | v0 | Claude App 排程：PDF 傳到 Claude App，另寄一封純文字精華信 |
| 2026-10-29 | v1 | 改由 API 建立、掛著這個 repo 的排程，推 PDF 到 GitHub；Apps Script 寄附件信、存 Drive |
| 2026-10-31 | v2 | 從 Podcast 摘要升級成「國際情報＋長期知識」：來源規範、連結檢查、知識庫、每週複習 |
| 2026-10-31 | v3 | 寫作改成段落式短文（已被 v4 取代） |
| 2026-10-31 | v4 | 現行版：一頁五段、短句條列、資訊密度優先；make_pdf.js 加上版面重疊檢查 |
