# podcast-collection

每日國際情報＋長期知識系統：每天早上自動收到一封 Gmail，附件是當天的手機版 PDF（今日情報、2–3 個深入主題、知識測驗、可點的資料來源），同時存一份到 Google Drive。每週日另外寄一份週複習（含 10 題測驗）。所有學過的東西累積在 `knowledge/`。

## 流程

```
每天 08:00  Claude 雲端排程「每日情報＋知識」（掛著這個 repo，照 routine/prompt.txt 執行）
       1. 先讀 knowledge/、最近幾期的 report.md 與 summary.json，避免重複
       2. 收集 AI、半導體、經濟、地緣政治、能源…等領域的重要情報，優先用官方與原始來源
       3. 查證，標記事實／觀點／推論；選 2–3 個主題深入講原理、背景、案例、影響
       4. 寫 report.md、issue.html、sources.json、summary.json；新建或更新 knowledge/ 主題
       5. 產生 PDF → tool/check_issue.js 檢查來源與超連結 → 通過才推上 GitHub
         ↓
每週日 07:00  Claude 雲端排程「每週複習」（照 routine/weekly-prompt.txt）→ weekly/DATE/
         ↓
09:30  Google Apps Script `daily`
       1. 抓 issues/DATE/podcast.pdf 與 summary.json（還沒推上來就每 15 分鐘重試，最多 4 次）
       2. 存 Drive「Podcast 收斂」資料夾，寄附件信
       3. 當天有 weekly/DATE/ 就再存一份、寄一封週複習信
```

任何一步失敗：
- 雲端排程失敗 → Claude 寄「[失敗] 每日情報 MM/DD」或「[失敗] 每週複習 MM/DD」。
- Apps Script 抓不到檔案或出錯 → 寄「[失敗] Podcast 收斂 DATE」（HTTP 404 代表雲端沒推上來）。週日找不到週複習也會寄。

## 結構

```
issues/DATE/        每日一期：podcast.pdf、summary.json、report.md、issue.html、sources.json
weekly/DATE/        每週複習（週日日期），檔案同上
knowledge/          長期知識庫：index.json、log.md、topics/<slug>.md（見 knowledge/README.md）
state/covered.json  已用過的 Podcast 集數與主要文章
notes/              v1 時期的筆記（10/30–10/31）
tool/               make_pdf.js、pdf.css、issue-template.html（v2 版型）、check_issue.js（推送前檢查）
apps-script/Code.gs 貼在 script.google.com 的程式（正本）
routine/            雲端排程的指令全文與設定（見 routine/README.md）
```

`summary.json`（Apps Script 只用前五個欄位）：

```json
{
  "date": "2026-11-01",
  "subject": "🧠 11/01｜今天一句話",
  "headline": "今天一句話。",
  "takeaways": ["…", "…", "…"],
  "pages": 9,
  "topics": ["ai-datacenter-capex", "export-controls"]
}
```

## 各元件在哪裡

| 元件 | 位置 | 備註 |
|---|---|---|
| 每日排程 | claude.ai → Code → Routines「每日情報＋知識（GitHub）」trig_01SWDjN5zW9Jxp8MiEWVJ7sr | 每天 08:00 台北；指令在 routine/prompt.txt |
| 每週複習排程 | claude.ai → Code → Routines「每週複習（GitHub）」trig_01XcUUwtbjTuTw71mihKzngt | 每週日 07:00 台北；指令在 routine/weekly-prompt.txt |
| 舊排程（已停用） | Claude App 排程任務「每日 Podcast 收斂」 | 會傳 PDF 到 Claude App、更新 Artifact，但推不了 GitHub |
| Apps Script | script.google.com「Podcast 收斂」 | 觸發器 `daily`，每天 09:30–10:00 |
| GitHub token | Apps Script → 專案設定 → 指令碼屬性 `GITHUB_TOKEN` | fine-grained，只對這個 repo 有 Contents: Read-only，**每年要換新** |
| Drive 資料夾 | 「Podcast 收斂」 | folder ID `12uhMlol10Gg0YlNbYUhUibKftuNVqhbl`；每日 `Podcast收斂_DATE.pdf`、週複習 `Podcast週複習_DATE.pdf` |
| Artifact 頁面 | https://claude.ai/artifact/4gr2DV9bWZpbp3LdrZpEXy | 只有到 10/29 的舊期數 |

## Apps Script 重新設定（換電腦或重建時）

1. 建 fine-grained token：GitHub → Settings → Developer settings → Fine-grained tokens → Generate。
   Repository access 只選 `podcast-collection`，Permissions → Contents: **Read-only**，期限 1 年。
2. script.google.com 新專案，貼上 `apps-script/Code.gs`；左側「服務」＋ 加入 **Gmail API**（識別碼 `Gmail`）。
3. 專案設定：時區選「(GMT+08:00) 台北」；指令碼屬性新增 `GITHUB_TOKEN`。
4. 執行 `testToday`（第一次會要求授權），確認收到信、有附件、Drive 有檔案。
5. 執行 `installTrigger` 建立每天 09:30–10:00 的觸發器。

註：寄信用 Gmail API 而不是 GmailApp／MailApp，因為後兩者會把主旨的 emoji 變成亂碼。

## 費用

- GitHub 私人 repo、Apps Script、Gmail、Drive：免費。
- Drive 空間：每期約 0.5–1 MB，一年約 300–400 MB，算在 Google 帳號 15 GB 免費空間內。
- Claude：雲端排程用 Claude 訂閱方案的用量，不另外收費；v2 每天研究較深，用量比 v1 多。只有在 claude.ai 開了額外用量（extra usage）時，超過方案額度才會另計。

## 維護

- **改內容方向**：直接改 `routine/prompt.txt` 或 `routine/weekly-prompt.txt` 並 push，隔天生效。
- **token 到期**（建立後一年）：重做「重新設定」第 1 步，更新指令碼屬性即可。
- **暫停**：claude.ai 停用兩個 routine，並在 Apps Script 觸發條件頁刪掉 `daily`。
- **重寄今天**：Apps Script 執行 `testToday`。重寄其他日期：把 `testSample` 的日期改成那天再執行。
