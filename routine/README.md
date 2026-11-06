# 雲端排程任務

兩個 Claude 雲端排程（claude.ai routine），都掛著這個 repo 當來源。排程本身的指令只有一句：「git pull 後照 `routine/*.txt` 執行」。**要改內容，直接改這個資料夾裡的 txt 並 push 就好**，不用動排程設定。

| | 每日精選（v7） | 每週複習（2026-11-06 起暫停） |
|---|---|---|
| 指令 | [prompt.txt](prompt.txt)＋[sources.md](sources.md) | [weekly-prompt.txt](weekly-prompt.txt) |
| 時間 | 每天台北 08:00（cron `0 0 * * *` UTC） | 每週日台北 07:00（cron `0 23 * * 6` UTC） |
| 產出 | `issues/DATE/` | `weekly/DATE/` |
| 寄信 | routine 自己用 Gmail 寄「📬 MM/DD｜…」HTML 信 | Apps Script 週日寄「📚 週複習 MM/DD｜…」 |
| 模型 | `claude-opus-5-5` | `claude-opus-5-5` |
| 工具 | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch、Gmail；停用 Agent | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch |

排程 ID 與管理頁：claude.ai → Code → Routines。

## 每日精選 v7（2026-11-07 起）

形式模仿 Abnormal Returns（每天挑選、分類列連結）與 TLDR（每則標題＋2–3 句＋長度，讀者自己決定要不要點）。不做 PDF。

1. 台北 07:30 GitHub Actions（`.github/workflows/data.yml`）：`tool/fetch_data.js` 抓 FRED／SEC，`tool/fetch_media.js` 照 `sources.md` 的 Podcast RSS 抓最近 96 小時的新集數，存到 `data/latest/`。
2. 台北 08:00 routine：讀 `data/latest/media.json`，WebSearch＋WebFetch 找新聞與文章，照 `tool/digest-template.html` 寫信，Gmail 寄出，`issues/DATE/`（digest.html、summary.json、sources.json）與 `state/covered.json` 推上 main。

要改內容只改 `prompt.txt`；要加減節目只改 `sources.md`。
雲端 routine 的 WebFetch 只能打開這次搜尋結果裡出現過的網址，其他網址會卡在權限確認、約 5 分鐘後逾時，所以影音來源由 Actions 先抓好。

以下 v6 的說明保留給舊期參考。

## 每期產出（issues/DATE/ 或 weekly/DATE/）

| 檔案 | 內容 |
|---|---|
| `podcast.pdf` | 寄出的 PDF（每日：A4 直式研究報告，約 10 頁；每週複習：390×693 手機版）；連結可點 |
| `summary.json` | 信件主旨、一句話、3 件要記住的事、頁數、用到的知識庫主題 |
| `report.md` | 完整 Markdown 報告，比 PDF 深 |
| `issue.html` | PDF 的 HTML 原稿 |
| `sources.json` | 每個來源的名稱、機構、日期、網址、類型、支持哪項資訊；延伸閱讀（入門／深入／產業） |
| `factcheck.md` | （每日）關鍵數字的查核紀錄：數字、來源 1、來源 2 或官方文件、判定；本報計算的算式與複算；本期刪除的數字與原因 |

## 每日內容規格（v6，2026-11-02 起）

目標：讓 Shawn 真正理解金融市場、經濟與產業，每期都累積長期知識，而不是被大量新聞轟炸。版面參考 JPMorgan、BlackRock、Morningstar 的研究報告。

| 項目 | 規格 |
|---|---|
| 格式 | A4 直式 PDF（794×1123 px），白底、襯線標題、留白；每頁頁首與頁碼 |
| 頁序（約 10 頁） | 封面與重點摘要 → 市場與總經儀表板 → 今日要聞（3–5 則）→ 深度研究（1 個主題，4–5 頁）→ 知識累積區 → 行事曆、來源、方法 |
| 深度研究 | 背景、發生什麼、運作機制、歷史數據、產業與供應鏈、全球經濟與政策、市場共識、情境、風險、觀察指標、本報判斷 |
| 證據標籤 | 每條條列標「事實／共識／分析／風險」；判斷只在分析標籤與「本報判斷」框 |
| 數據 | 每張圖表寫來源（連結）、日期、單位、比較基準、定義（本報計算的指標）；歷史資料用 tool/data.js 抓 FRED 與 SEC EDGAR 官方序列（雲端讀 data/latest/ 快照）；儀表板列一年前、10 年平均與百分位；深度研究固定一張歷史對照表 |
| 來源 | 官方統計與企業申報優先；關鍵數字要官方原始文件或兩個獨立來源 |
| 知識累積 | 今日概念卡、知識地圖（和舊主題的關係）、研究紀錄、複習測驗；同步更新 knowledge/ |

| 檔案 | 用途 |
|---|---|
| [prompt.txt](prompt.txt) | 每日排程指令（研究流程、資料、查證、產出） |
| [writing-guide.md](writing-guide.md) | 寫作規範（第 0 節是 v6 每日規則；第 1–9 節給每週複習） |
| [team.md](team.md) | 小組分工：7 個角色（含資料分析師）、各自能改的檔案與通過標準；標竿研究員 |
| [test-prompt.txt](test-prompt.txt) | 測試排程（平常停用）的覆寫規則：在 v6-test 跑一期、產出放 test/、不寄信 |
| [../tool/issue-template-v6.html](../tool/issue-template-v6.html) | 每日版型範本（11/02 實際一期） |
| [../tool/pdf-v6.css](../tool/pdf-v6.css) | 每日樣式與元件：.kpis、.keybox、ul.ev＋.tg、.news、figure.chart／table、ol.flow、.view、.concept、.kmap、.tl |
| [../tool/charts.js](../tool/charts.js) | 圖表引擎：make_pdf 自動注入，把 data-spec 畫成 SVG（line、column、stack、bar） |
| [../tool/data.js](../tool/data.js) | 官方歷史資料：FRED 時間序列與統計、SEC EDGAR 財報（單季、曆年、近 12 個月） |

v5（390×693 手機版，tool/issue-template-v5.html、pdf-v5.css）保留供舊期重建，不再用於新的一期。
每週複習仍用 `tool/issue-template.html` 與 `tool/pdf.css`。

## 品質關卡

`tool/make_pdf.js --strict`（每日）與 `tool/check_issue.js` 在推送前必跑，有錯誤就不准推。make_pdf --strict 檢查超出版面、內部路徑、查證符號、未完成字樣與最小字級；v6 另外檢查每張圖表的來源連結、日期與單位（有「本報計算」就要有「定義」）、圖內文字有沒有超出圖框或重疊、證據標籤、判斷句是否有分析標籤、要聞則數與頁數、封面「接下來要看」2–3 項、深度研究有「歷史對照」表（v5 另查連結點擊高度）；check_issue.js 檢查：

- 每個連結都是 http(s)，而且都在 `sources.json` 裡；每個來源都有被引用；`[n]` 與來源編號一致。
- 不能有範本網址（example.com）；來源欄位完整、日期格式正確。
- PDF 裡每個連結都真的有可點的超連結註解。
- `summary.json` 欄位齊全；`report.md` 有資料來源段落。
- `summary.topics` 的每個知識庫主題都存在，而且有當天的更新紀錄。
- `--online` 會實際連線檢查網址（404 算錯誤；被擋的列為警告，排程要再用 WebFetch 確認）。

## API 注意事項

- 改 `job_config` 時要送完整的 `ccr`（environment_id、session_context、events），不能只送一部分；只改 `enabled`、`name`、`cron_expression` 可以單獨送。
- 查執行記錄：管理頁的歷史記錄，或 RemoteTrigger 的 `list_runs`／`get_run_log`。
- 重建時記得把這個 repo 設為來源，不然推不上去。

## 歷史

- 2026-10-29：從 Claude App 排程（不能掛 repo、推不了 GitHub）改成 API 建立的排程。
- 2026-10-31：v2 升級，從 Podcast 摘要改成「每日國際情報＋長期知識庫」，新增來源規範、連結檢查、知識庫、每週複習。
- 2026-10-31：v4 寫作規範（routine/writing-guide.md）：一頁五段、短句條列；make_pdf.js 加上版面重疊檢查。舊版指令與版型保留在 git 歷史與 tool/issue-template-v1.html。
- 2026-11-01：v5 每日版型（tool/issue-template-v5.html、tool/pdf-v5.css）：PDF 拿掉 ✅⚠️ 與 [n]，出處寫進句子做成連結；新增「對你的影響」「未來 7 天」、頁碼與進度條；make_pdf.js 加 --strict 檢查；小組分工見 routine/team.md。每週複習維持 pdf.css。
- 2026-11-01：v5.1 內容規格：情報約 5 則、深度主題 2 個各 2 頁（背景／發生什麼／原因／原理／關鍵數據／產業影響／結論＋可以這樣問）；固定官方來源清單與關鍵數字交叉驗證（issues/DATE/factcheck.md）；pdf-v5.css 新增比較表、流程圖、名詞解釋；篇幅放寬到約 10–13 頁。
- 2026-11-02：v6 每日 A4 研究報告上線（tool/issue-template-v6.html、pdf-v6.css、charts.js、data.js）：證據標籤、一個深度研究十一項、官方歷史資料；GitHub Action 每天 07:30 抓 FRED／SEC 快照到 data/latest/；測試排程與 v6-test 分支。
- 2026-11-02：v6.1 標竿研究員（.claude/agents/market-report-researcher.md、research/benchmarks/）；採用首輪建議：圖表來源列加「定義」、歷史對照表、封面「接下來要看」。
