# podcast-collection：每日市場研究＋長期知識系統

每天早上自動收到一封 Gmail，附件是當天的**每日市場研究**：一份約 10 頁的 A4 研究報告，版面參考 JPMorgan、BlackRock、Morningstar。內容有市場與總經儀表板、3–5 則要聞、一個深度研究主題和知識累積區；每個數字都寫明來源、日期、單位和比較基準。同一份 PDF 也會存到 Google Drive。每週日另外寄一份週複習，內含 10 題測驗。

目標是讓 Shawn 真正理解金融市場、經濟與產業，每期都累積長期知識，而不是被大量新聞轟炸。

這個 repo 是整個系統的中樞：排程指令、版型、檢查工具、官方數據快照、知識庫、標竿研究和每一期的成品都放在這裡。

---

## 1. 系統總覽

```mermaid
flowchart LR
    subgraph GA["GitHub Actions"]
        DA["data snapshot<br/>每天 07:30"]
    end
    subgraph Claude["Claude 雲端（claude.ai routines）"]
        D["每日排程<br/>每天 08:00"]
        W["週複習排程<br/>週日 07:00"]
        TR["測試排程<br/>平常停用"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        P["routine/<br/>指令、寫作規範、分工"]
        T["tool/<br/>版型、圖表、PDF、檢查、資料工具"]
        DL["data/latest/<br/>FRED、SEC 快照"]
        K["knowledge/<br/>長期知識庫"]
        I["issues/DATE/<br/>每日成品"]
        WK["weekly/DATE/<br/>週複習成品"]
        RB["research/benchmarks/<br/>標竿研究"]
    end
    subgraph Google["Google"]
        A["Apps Script<br/>每天 09:30"]
        G["Gmail<br/>附件信"]
        DR["Drive<br/>Podcast 收斂資料夾"]
    end
    DA --> DL
    DL --> D
    P --> D & W & TR
    T --> D & W & TR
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
| **GitHub Actions** | 每天抓 FRED、SEC EDGAR 官方數據，存成快照 | 雲端排程的沙箱連不到 FRED、SEC（proxy 403），GitHub 連得到 |
| **Claude 雲端排程** | 研究、查證、寫作、做圖、產 PDF、更新知識庫、推上 GitHub | 只有它能上網研究、執行程式產 PDF |
| **GitHub repo** | 存指令、工具、數據、知識庫與每期成品 | Claude 和 Google 透過它交換檔案；所有內容都有版本紀錄 |
| **Google Apps Script** | 從 GitHub 抓 PDF，寄 Gmail、存 Drive | Claude 的 Gmail／Drive 連接器只能傳文字，無法寄附件或上傳 PDF |

---

## 2. 每日時間軸（台北時間）

```mermaid
sequenceDiagram
    autonumber
    participant GA as GitHub Actions
    participant R as 每日排程（Claude）
    participant G as GitHub
    participant A as Apps Script
    participant M as Gmail / Drive
    Note over GA: 07:30
    GA->>G: tool/fetch_data.js → data/latest/*.json
    Note over R: 08:00 啟動（實際會晚幾分鐘）
    R->>G: git pull，讀 routine/prompt.txt、writing-guide.md、team.md、範本
    R->>G: 讀 knowledge/、最近幾期、state/、data/latest/
    R->>R: A 掃描 → B 選題 → C 深度研究 → D 查核 → E 寫作排版 → F 驗收
    R->>R: make_pdf --strict → check_issue.js --online
    R->>G: 推 issues/DATE/、knowledge/、state/（09:15 前）
    Note over A: 09:30 左右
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

---

## 3. 每日排程怎麼做

排程本身的設定只有一句：「git pull，然後照 `routine/prompt.txt` 執行」。實際的步驟都寫在 repo 裡，**要改內容只要改檔案並 push，隔天就生效**，不用動排程設定。

### 3.1 七個角色

由同一個 Claude 依序換成 7 個角色的視角來做（時間夠時，②③⑦ 可以開子代理並行）。一個檔案只有一個角色可以改。詳見 [routine/team.md](../routine/team.md)。

| 角色 | 做什麼 | 交出 |
|---|---|---|
| ① 主編 | 掃新聞，選 3–5 則要聞＋1 個深度主題，定「今日研究問題」 | 選題單、summary.json、知識庫更新 |
| ② 來源查核 | 打開每個網址，逐句核對數字、日期、口徑；檢查證據標籤 | sources.json、factcheck.md |
| ③ 資料分析 | 用 `tool/data.js` 取官方歷史資料，算一年前、5／10 年平均、百分位；做圖表 spec；複算本報計算的數字 | 圖表資料與算式 |
| ④ 研究撰稿 | 寫深度研究十一項、要聞、知識累積區 | issue.html、report.md |
| ⑤ 版面設計 | A4 版型、圖表選型、留白 | 通過 make_pdf --strict 的版面 |
| ⑥ 讀者體驗 | 用 Shawn 的角度讀一遍 | 卡住的地方與前 3 個改進 |
| ⑦ 測試 | 自動檢查＋逐頁目視 | PASS／FAIL 表 |

### 3.2 研究流程

```mermaid
flowchart TD
    S([08:00 啟動]) --> ENV[環境自檢、git pull<br/>讀指令、規範、範本、知識庫、最近幾期]
    ENV --> A[A 掃描 20 分<br/>固定官方來源清單＋WebSearch<br/>列約 10 個候選事件]
    A --> B[B 選題 5 分<br/>3–5 則要聞＋1 個深度主題＋今日研究問題]
    B --> C[C 深度研究 35 分<br/>十一項；data.js 取 FRED／SEC 歷史資料<br/>找歷史上相似的時期]
    C --> D[D 查核 15 分<br/>逐句查核、複算本報計算的數字<br/>寫 factcheck.md]
    D --> E[E 寫作與排版 25 分<br/>照 writing-guide.md 第 0 節]
    E --> PDF[make_pdf.js --strict]
    PDF --> OK1{0 ERROR<br/>0 WARNING？}
    OK1 -- 否 --> FIX1[退回負責角色修正] --> PDF
    OK1 -- 是 --> CHK{check_issue.js --online}
    CHK -- 錯誤 --> FIX2[修正或刪掉有問題的內容] --> PDF
    CHK -- 通過 --> KB[更新 knowledge/、state/]
    KB --> PUSH[git push，09:15 前]
    PUSH --> E2([完成，不寄信])
    PUSH -. 推不上去 .-> FAIL[寄「失敗」信]
```

深度研究的十一項：背景、發生什麼、運作機制、歷史數據、產業與供應鏈、全球經濟與政策、市場共識、情境、風險、觀察指標、本報判斷。

### 3.3 官方數據

- `tool/data.js` 取 FRED 時間序列與 SEC EDGAR XBRL 財報，回傳最新值、一年前、5／10 年平均、10 年區間與百分位。SEC 的年初至今累計會換算成單季，並算出曆年合計與近 12 個月。
- 雲端排程連不到 FRED、SEC，所以 GitHub Action（`.github/workflows/data.yml`）每天 07:30 先跑 `tool/fetch_data.js`，存到 `data/latest/`。`data.js` 連不上時會自動改讀快照；`DATA_OFFLINE=1` 可強制只讀快照。
- 追蹤的系列在 `tool/data-series.json`：32 個 FRED 指標（股指、VIX、各天期殖利率與利差、實質殖利率、通膨預期、期限溢價、Fed 利率、高收益債利差、美元與匯率、油氣、CPI／PCE、就業、GDP、工業生產、零售、房貸利率、Fed 資產負債表），以及 12 家公司（AMZN、MSFT、GOOGL、META、NVDA、AAPL、TSLA、ORCL、AVGO、AMD、INTC、MU）的資本支出、營業現金流、營收、營業利益、淨利、研發費用。
- 要追蹤新指標，在 `data-series.json` 加一行並 push，Action 會立刻重抓一次。
- 抓不到可靠的歷史資料就不畫那張圖；不用新聞裡的零碎數字拼時間序列。

---

## 4. 每期 PDF 架構（v6）

A4 直式（794×1123 px），白底、襯線標題、留白；每頁有頁首與頁碼。範本是 [tool/issue-template-v6.html](../tool/issue-template-v6.html)（11/02 實際一期），排版結果在 `samples/template-v6.pdf`。

| 頁 | 內容 | 讀者帶走什麼 |
|---|---|---|
| 1 | 封面：標題、導言、今天要記住的三件事、今日研究問題、**接下來要看**（2–3 個即將公布的事件與要看的數字）、4 個指標卡、目錄、閱讀時間、標籤說明 | 4 分鐘版的全部重點，以及下一個要等的數字 |
| 2 | 市場與總經儀表板：最新值、一年前、10 年平均、10 年百分位＋1 張長期圖 | 今天的數字在 10 年裡處於哪裡 |
| 3–4 | 今日要聞 3–5 則：分類、地區與日期、標籤條列、為什麼重要 | 發生什麼、為什麼重要 |
| 5–9 | 深度研究（一個主題）：十一項；歷史頁固定一張**歷史對照表**；最後是「本報判斷」與「可以這樣問」 | 背景、機制、歷史、產業、政策、情境、風險、判斷 |
| 10 | 知識累積區：今日概念卡、知識地圖、研究紀錄、自我測驗（含複習舊期） | 能長期用的概念 |
| 11 | 行事曆、資料來源、方法、聲明 | 之後要看什麼、資料從哪裡來 |

不為了湊頁數加內容：新聞少就 3 則，深度研究資料不夠就 4 頁。

---

## 5. 研究品質規則

詳見 [routine/writing-guide.md](../routine/writing-guide.md) 第 0 節。

### 5.1 證據標籤
要聞與深度研究的每一條條列，開頭都有一個標籤：

| 標籤 | 用在 | 例 |
|---|---|---|
| **事實** | 有出處、已發生；包括「某人或某機構說了什麼」 | 「據 ABS，9 月 CPI 年增 4.3%」 |
| **共識** | 市場定價、調查中位數、多家機構一致的預期、公司指引 | 「四大銀行都預期升息；市場定價約八到九成」 |
| **分析** | 本報的推論與判斷 | 「我們認為」只能出現在這裡或「本報判斷」框 |
| **風險** | 可能讓判斷出錯的因素、資料限制、反方論點 | 「相關不等於因果：…還可能是…」 |

單一機構的看法不算共識，寫成事實（「XTB 認為…」）。「本報判斷」框寫判斷、前提，以及什麼數據出現時要修正。

### 5.2 數字
- 每個重要數字寫清楚**來源、日期、單位、比較基準**。圖表的來源列固定格式：
  `資料來源：<連結>，資料期間或發布日。單位：…。比較基準：…。定義：…。本報計算（如有）。`
- **定義**：本報自己算的指標（百分位、比例、加總、近 12 月、差額）要在來源列寫一句算式，讓讀者不看內文也能重算。有「本報計算」就一定要有「定義」。
- 不只給當日數字：至少和一年前比，重要指標再和 5 或 10 年平均、區間或百分位比。深度研究至少一張涵蓋 5 年以上的圖。
- 口徑不同要說明（例如「Microsoft 為全公司商用 RPO，Alphabet 為 Cloud 積壓訂單」）。
- 關鍵數字要有官方原始文件，或兩個不同母公司的來源一致；查核紀錄寫進 `factcheck.md`。

### 5.3 歷史比較
- 找出過去相似的時期，寫出這次「相同」與「不同」之處，以及差異對結論的影響。
- **歷史對照表**：深度研究的歷史頁固定放一張表，標題以「歷史對照：」開頭。欄是 2–3 個過去相似的時點加上今天，列是同一組 3–5 個官方指標，最後一列寫「這次不同」。同一主題下次沿用同一組指標，方便累積。
- 相關不等於因果：兩件事同時發生時寫「同時」，再寫還有哪些可能原因；只有機制清楚、有證據時才寫「因為」。

### 5.4 圖表
- 用 `<figure class="chart" data-spec='…'>` 填資料，由 `tool/charts.js` 畫成 SVG（line、column、stack、bar）；不手畫、不放圖片。
- 圖表標題就是結論句。一張圖一個軸、最多 4 組資料，顏色依序固定。
- 多條線的終點標籤會自動錯開；數值為 0 的直條畫成細線。

### 5.5 文字
- 標題用描述句：主詞＋發生什麼＋關鍵數字。不用問句、押韻、對仗、口號。
- 段落短，條列每條一個重點，盡量 50 字內，重點放句首。
- 專業名詞第一次出現附 15 字內白話解釋。

---

## 6. 品質關卡：沒通過就不准推

| 檢查 | 工具 | 抓什麼 |
|---|---|---|
| 版面 | `make_pdf.js --strict` | 內容超出頁面或壓到頁尾；最小字級；未完成字樣；內部路徑 |
| 圖表 | `make_pdf.js --strict` | 圖表沒畫出來；圖內文字超出圖框（錯誤）或互相重疊（警告） |
| 數字出處 | `make_pdf.js --strict` | 每張圖表都有來源連結、資料日期、單位；有「本報計算」就要有「定義」 |
| 證據標籤 | `make_pdf.js --strict` | 標籤 class 與文字一致；判斷句有分析標籤或在判斷框；深度研究頁都有標籤；每頁至少一個圖、表或圖解 |
| 結構 | `make_pdf.js --strict` | 要聞 3–5 則；全期 8–12 頁；有深度研究頁與知識頁；封面「接下來要看」2–3 項；深度研究有歷史對照表 |
| 來源與連結 | `check_issue.js` | 每個連結都在 sources.json；每個來源都被引用；來源與延伸閱讀都標記已確認；PDF 裡真的有可點的超連結；有 factcheck.md |
| 網址真實性 | `check_issue.js --online` | 實際連線：404 算錯誤；被網站擋的列為警告（已確認過的不再警告） |
| 知識庫 | `check_issue.js` | summary 列的主題都存在，而且有當天的更新紀錄 |

自動檢查抓不到內容錯誤，所以⑥讀者體驗和⑦測試還要逐頁看圖、對照數字方向（例如「高於／低於」有沒有寫反）。

---

## 7. 長期知識庫

- `knowledge/index.json` 是所有主題的索引，每天第一步就讀。
- 一個概念一份 `topics/<slug>.md`：定義、原理、背景、案例、影響、跨領域關聯、待釐清、來源和更新紀錄。
- 遇到相近的主題就**更新舊檔**，不重開新檔。新資訊推翻舊說法時，保留原說法並註明修正日期和原因。
- 主題之間的 `related` 是雙向連結；週複習負責補上當週才看得出來的跨領域關聯。
- `knowledge/log.md` 每天記一行：新建了什麼、更新了什麼、新增了哪些關聯。
- 報告的「知識累積區」（概念卡、知識地圖、研究紀錄、複習測驗）就是從這裡來的。

---

## 8. 標竿研究員：看別人怎麼做

`.claude/agents/market-report-researcher.md` 是一個 Claude Code 子代理，專門研究市面上的每日財經報告怎麼做、讀者體驗如何，再提出本報可以落地的改進建議。

- **研究對象**：機構研究（JPMorgan、BlackRock、Morningstar、Goldman…）、官方刊物（Fed、IMF、BIS、RBA）、媒體晨報（Reuters、Bloomberg、FT、WSJ、Axios…）、台灣投顧晨報、獨立電子報。清單與研究紀錄在 [research/benchmarks/catalog.md](../research/benchmarks/catalog.md)。
- **每個對象看七個面向**：基本資料、結構、版面與視覺、研究品質、讀者體驗、留存設計、讀者評價。
- **規則**：每個描述附網址與查看日期；付費牆或沒看到全文就明寫；不登入、不訂閱、不填表單；引用原文每處少於 15 字。
- **產出**：`research/benchmarks/YYYY-MM-DD-<主題>.md`，內容是一句話結論、比較表、各對象筆記、本報差距，以及最多 5 條依「價值 ÷ 成本」排序的建議。
- **只提建議，不改** `tool/`、`routine/`、`issues/`、`knowledge/`。採用哪些由 Shawn 決定，採用後照第 9 節先測試再上線。
- 不會自動跑。要跑時，在 Claude Code 開一個獨立 session 執行，過程看得到。

| 日期 | 研究 | 採用 |
|---|---|---|
| 2026-11-02 | [首輪標竿](../research/benchmarks/2026-11-02-首輪標竿.md)：JPMorgan Guide to the Markets、BlackRock 週評、Reuters Morning Bid、統一證券晨訊、Apricitas Economics | 建議 1–3（來源列加「定義」、歷史對照表、封面「接下來要看」）已上線；4（圖表區分實際值與預估值）、5（判斷追蹤表）尚未做 |

---

## 9. 改版流程：先測試再上線

改版型、圖表、檢查程式或規範時，不直接改正式版：

1. 在 `v6-test` 分支改 `tool/`、`routine/`，本機跑 `make_pdf --strict`（範本與一份週複習），確認每週複習（`pdf.css`）沒有受影響。
2. 改 `routine/test-prompt.txt`，寫明這次要測什麼、產出放 `test/DATE-rN/`。
3. 測試排程平常停用：啟用 → 執行一次 → 立刻停用。它照 `test-prompt.txt` 在 `v6-test` 跑一期完整報告，**不寄信、不碰 main**，並寫 `RUN-NOTES.md`（各階段耗時、檢查輸出、問題與建議）。
4. 看 RUN-NOTES、逐頁看 PDF、抽查數字。
5. 沒問題才把 `tool/`、`routine/`、`samples/` 的改動複製到 main。`test/`、`knowledge/`、`state/` 是測試產物，不帶上 main。

本機排版需要 `playwright-core`；沒有內建瀏覽器時加 `PW_CHANNEL=msedge`（或 `chrome`）：

```bash
node tool/make_pdf.js tool/issue-template-v6.html tool/pdf-v6.css out.pdf --strict
```

---

## 10. 每週複習流程

```mermaid
flowchart TD
    S([週日 07:00 啟動]) --> PULL[git pull<br/>讀 weekly-prompt.txt、writing-guide.md 第 1–9 節]
    PULL --> READ[讀本週資料<br/>7 天的 report、summary、sources<br/>knowledge/log.md 與本週更新的主題]
    READ --> WRITE[整理<br/>本週重要事件 5–7 則<br/>本週知識概念 4–6 個<br/>跨領域關聯、下週待追蹤<br/>10 題測驗＋解析]
    WRITE --> KB[補上本週才看出的跨領域關聯]
    KB --> PDF[產生 PDF → 版面檢查 → check_issue.js]
    PDF --> PUSH[推上 weekly/DATE/]
    PUSH --> MAIL[09:30 由 Apps Script 接在每日信之後寄出]
```

週複習以 repo 內本週的資料為主，不需要大量上網研究。版面仍是 390×693 手機版（`tool/issue-template.html`、`tool/pdf.css`）。

---

## 11. 設計重點

### 11.1 為什麼要繞道 GitHub
Claude 雲端排程寄得了 Gmail，但連接器只能傳文字。一份 PDF 轉成文字（base64）會變成幾十萬到上百萬字元，不實際。所以改成「Claude 推檔案到 GitHub → Google 自己來拿」。Apps Script 用 GitHub API 讀檔，寄信、存 Drive 都在 Google 內部完成。

### 11.2 為什麼指令放在 repo
排程是用 API 建立的，改設定要整份重送。把指令放在 `routine/`，排程每次都讀最新版：改內容只要 push、每次修改都有版本紀錄、出問題可以直接回到上一版。

### 11.3 為什麼數據要先存快照
雲端排程的沙箱擋掉 FRED 和 SEC。GitHub Action 在 07:30 先把資料抓好存進 repo，08:00 的排程直接讀，研究時就能用官方時間序列，而不是新聞轉述的數字。

### 11.4 為什麼用 Gmail API 寄信
Apps Script 內建的 `GmailApp` 和 `MailApp` 都會把主旨的 emoji（🧠、📚）變成亂碼。改成自己組信，主旨用 RFC 2047 的 UTF-8 編碼，再透過 Gmail API 寄出。

---

## 12. 檔案結構

```
issues/DATE/            每日一期
  podcast.pdf             寄出的 PDF（A4 研究報告，連結可點）
  summary.json            信件主旨、一句話、3 件要記住的事、頁數、用到的知識庫主題
  report.md               完整 Markdown 版，條列前加【事實】【共識】【分析】【風險】
  issue.html              PDF 的 HTML 原稿
  sources.json            來源（名稱、機構、日期、網址、類型、支持哪項資訊、verified）＋延伸閱讀
  factcheck.md            關鍵數字查核表、本報計算的算式與複算、本期刪除
weekly/DATE/            週複習（DATE 是週日），檔案同上（沒有 factcheck.md）
knowledge/              長期知識庫（見 knowledge/README.md）
  index.json  log.md  topics/<slug>.md
state/covered.json      已用過的來源與主題，避免重複
data/latest/            GitHub Action 每天抓的 FRED、SEC 快照（index.json＋每個系列一檔）
routine/                雲端排程的指令（見 routine/README.md）
  prompt.txt              每日指令（研究流程、資料、查證、產出）
  weekly-prompt.txt       週複習指令
  writing-guide.md        寫作規範（第 0 節是每日 v6；第 1–9 節給週複習）
  team.md                 7 個角色的分工與通過標準
  test-prompt.txt         測試排程的覆寫規則
tool/
  make_pdf.js             HTML → PDF；--strict 版面、圖表、出處、標籤、結構檢查
  pdf-v6.css              每日 A4 研究報告樣式
  issue-template-v6.html  每日版型範本（11/02 實際一期）
  charts.js               圖表引擎（data-spec → SVG）
  data.js                 官方歷史資料：FRED、SEC EDGAR（連不上自動讀快照）
  fetch_data.js           GitHub Action 用：照 data-series.json 抓資料存到 data/latest/
  data-series.json        追蹤的 FRED 系列、公司與財報科目
  check_issue.js          推送前的來源、連結、查核表、知識庫檢查
  pdf.css                 每週複習樣式
  issue-template.html     每週複習版型範本
  issue-template-v5.html、pdf-v5.css、issue-template-v1.html   舊版型（保留供舊期重建）
.github/workflows/data.yml   每天 07:30 的數據快照
.claude/agents/market-report-researcher.md   標竿研究員
research/benchmarks/    標竿研究報告與研究對象清單
apps-script/Code.gs     貼在 script.google.com 的程式（正本）
samples/                版型排版測試輸出（template-v6.pdf 是現行範本）
test/                   （只在 v6-test 分支）測試排程的產出與 RUN-NOTES
notes/                  v1 時期的筆記（10/30–10/31）
```

`summary.json`（Apps Script 只用前五個欄位，這五個欄位不能改名）：

```json
{
  "date": "2026-11-03",
  "subject": "🧠 11/03｜描述式的今天一句話",
  "headline": "描述式的今天一句話",
  "takeaways": ["…", "…", "…"],
  "pages": 11,
  "topics": ["free-cash-flow", "capex-lease-accounting"]
}
```

---

## 13. 失敗處理

```mermaid
flowchart TD
    A{哪裡出錯？} --> D[數據快照<br/>GitHub Action 失敗]
    A --> B[雲端排程<br/>研究、PDF、檢查或推送]
    A --> C[Apps Script<br/>抓不到檔案或寄信出錯]
    D --> D1[data.js 讀前一天的快照<br/>報告照常產出，日期寫實際資料日]
    B --> B1[09:15 前還過不了檢查<br/>→ 刪掉有問題的段落，推出通過的部分]
    B --> B2["推不上 GitHub<br/>→ 寄失敗信，附今天一句話＋3 件事"]
    C --> C1[HTTP 404<br/>→ 每 15 分鐘重試，最多 4 次]
    C1 --> C2["還是沒有<br/>→ 寄「［失敗］Podcast 收斂 DATE」"]
    C --> C3[週日找不到週複習<br/>→ 另寄失敗信，不影響每日信]
```

收到失敗信時，把信件內容交給 Claude Code。它可以用 RemoteTrigger 的 `list_runs` 和 `get_run_log` 查排程的執行記錄；數據快照的狀態看 GitHub → Actions → data snapshot。修好之後，在 Apps Script 執行 `testToday` 補寄。

---

## 14. 各元件位置

| 元件 | 位置 | 備註 |
|---|---|---|
| 每日排程 | claude.ai → Code → Routines「每日情報＋知識（GitHub）」`trig_01SWDjN5zW9Jxp8MiEWVJ7sr` | cron `0 0 * * *` UTC＝每天台北 08:00 |
| 週複習排程 | claude.ai → Code → Routines「每週複習（GitHub）」`trig_01XcUUwtbjTuTw71mihKzngt` | cron `0 23 * * 6` UTC＝每週日台北 07:00 |
| 測試排程 | claude.ai → Code → Routines「每日市場研究 v6 測試（一次性）」`trig_01KXuvUKsoAtjTr32Z9Cx1Sj` | **平常停用**；用法見第 9 節 |
| 數據快照 | GitHub → Actions → data snapshot（`.github/workflows/data.yml`） | cron `30 23 * * *` UTC＝每天台北 07:30；改資料工具時也會自動跑 |
| 標竿研究員 | `.claude/agents/market-report-researcher.md` | 手動執行；報告在 `research/benchmarks/` |
| 舊排程（已停用） | Claude App 排程任務「每日 Podcast 收斂」 | 無法掛 repo，推不了 GitHub；設定保留 |
| Apps Script | script.google.com「Podcast 收斂」 | 觸發器 `daily`，每天 09:30–10:00；需啟用 Gmail API 服務 |
| GitHub token | Apps Script → 專案設定 → 指令碼屬性 `GITHUB_TOKEN` | fine-grained，只對這個 repo 開 Contents: Read-only，**每年要換新** |
| Drive 資料夾 | 「Podcast 收斂」 | folder ID `12uhMlol10Gg0YlNbYUhUibKftuNVqhbl`；檔名 `Podcast收斂_DATE.pdf`、`Podcast週複習_DATE.pdf` |
| Artifact 頁面 | https://claude.ai/artifact/4gr2DV9bWZpbp3LdrZpEXy | 只有 10/29 以前的舊期數 |

---

## 15. 日常操作

| 想做的事 | 怎麼做 |
|---|---|
| 平常收信 | 什麼都不用做，每天 09:30 左右自動寄 |
| 改內容方向、寫法 | 改 `routine/prompt.txt`、`writing-guide.md` 或 `team.md`，push 後隔天生效 |
| 追蹤新的經濟指標或公司 | 在 `tool/data-series.json` 加一行，push 後 Action 立刻重抓 |
| 改版型、圖表或檢查規則 | 照第 9 節：先在 `v6-test` 測試，再上 main |
| 看別人怎麼做 | 跑標竿研究員（第 8 節），看完報告再決定採用哪些建議 |
| 重寄今天的信 | Apps Script 執行 `testToday`（如果今天有週複習，也會一起寄） |
| 重寄其他日期 | 把 `testSample` 裡的日期改成那天，再執行 |
| 暫停 | claude.ai 停用每日與週複習 routine，Apps Script 觸發條件頁刪掉 `daily`；數據 Action 可在 GitHub → Actions 停用 |
| 換 GitHub token | 照下方第 16 節第 1 步建新 token，更新指令碼屬性即可 |

---

## 16. Apps Script 重新設定（換帳號或重建時）

1. 建 fine-grained token：GitHub → Settings → Developer settings → Fine-grained tokens → Generate。Repository access 只選 `podcast-collection`，Permissions → Contents 設為 **Read-only**，期限 1 年。
2. 到 script.google.com 開新專案，貼上 `apps-script/Code.gs`。左側「服務」按＋，加入 **Gmail API**（識別碼 `Gmail`）。
3. 專案設定：時區選「(GMT+08:00) 台北」，指令碼屬性新增 `GITHUB_TOKEN`。
4. 執行 `testToday`（第一次會要求授權），確認收到信、有附件、Drive 有檔案。
5. 執行 `installTrigger`，建立每天 09:30–10:00 的觸發器。

---

## 17. 費用

- **GitHub 私人 repo、GitHub Actions、Apps Script、Gmail、Drive**：免費，用量遠低於免費額度（數據快照每天約 1–2 分鐘 Actions 時間）。
- **Drive 空間**：每期約 1–3 MB，一年約 0.5–1 GB，算在 Google 帳號的 15 GB 免費空間內。
- **Claude**：雲端排程用的是 Claude 訂閱方案的用量，不另外收費。只有在 claude.ai 開了額外用量（extra usage），而且超過方案額度時，才會另外計費。

---

## 18. 版本歷史

| 日期 | 版本 | 變更 |
|---|---|---|
| 2026-10-28 | v0 | Claude App 排程：PDF 傳到 Claude App，另寄一封純文字精華信 |
| 2026-10-29 | v1 | 改由 API 建立、掛著這個 repo 的排程，推 PDF 到 GitHub；Apps Script 寄附件信、存 Drive |
| 2026-10-31 | v2 | 從 Podcast 摘要升級成「國際情報＋長期知識」：來源規範、連結檢查、知識庫、每週複習 |
| 2026-10-31 | v3 | 寫作改成段落式短文（已被 v4 取代） |
| 2026-10-31 | v4 | 一頁五段、短句條列、資訊密度優先；make_pdf.js 加上版面重疊檢查（現在只用於週複習） |
| 2026-11-01 | v5 | 手機版每日版型：出處寫進句子做成連結、「對你的影響」「未來 7 天」、頁碼；make_pdf --strict；小組分工；factcheck.md |
| 2026-11-02 | v6 | 現行版：A4 研究報告（約 10 頁）；證據標籤（事實／共識／分析／風險）；一個深度研究十一項；圖表引擎 charts.js；FRED／SEC 官方歷史資料（data.js）與每天 07:30 的數據快照 Action；7 個角色（新增資料分析師）；測試排程 |
| 2026-11-02 | v6.1 | 標竿研究員與首輪標竿研究；採用其中三項：圖表來源列加「定義」、深度研究固定歷史對照表、封面「接下來要看」，並納入 make_pdf --strict 檢查 |
