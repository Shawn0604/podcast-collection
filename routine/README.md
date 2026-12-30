# 雲端排程任務

兩個 Claude 雲端排程（claude.ai routine），都掛著這個 repo 當來源。排程本身的指令只有一句：「git pull 後照 `routine/*.txt` 執行」。**要改內容，直接改這個資料夾裡的 txt 並 push 就好**，不用動排程設定。

← 回到 [總覽](../README.md)。這裡記排程本身、每期產出和內容規則；信件怎麼組、怎麼寄見 [docs/email.md](../docs/email.md)。

| | 每日（早上五分鐘） | 測試 | 每週複習 |
|---|---|---|---|
| 狀態 | 啟用 | 平常停用 | 2026-11-06 起暫停 |
| 指令 | [prompt.txt](prompt.txt)＋[sources.md](sources.md) | [test-prompt.txt](test-prompt.txt)（覆寫 prompt.txt 的部分規則） | [weekly-prompt.txt](weekly-prompt.txt) |
| ID | `trig_01SWDjN5zW9Jxp8MiEWVJ7sr` | `trig_01KXuvUKsoAtjTr32Z9Cx1Sj` | `trig_01XcUUwtbjTuTw71mihKzngt` |
| 時間 | 每天三次：台北 08:00（中文版＋英文亞洲版＋短影音）、14:00（英文歐洲版＋傍晚短影音；2026-12-05 起，原本 15:00，使用者 2026-12-05 同意「收盤影片早點發」，學豪享生活新聞一出來就發）、18:00（英文美洲版）；cron 應為 `CRON_TZ=Asia/Taipei 0 8,14,18 * * *`（＝UTC `0 0,6,10 * * *`；排程只有使用者能在 claude.ai/code/routines 改，agent 改不了。改好前仍是雪梨時區的 11、18、21 點＝台北 08、15、18 點，prompt 用時段判斷，兩種都能跑。用台北時區或 UTC，英國、美國、雪梨換夏令時間都不用改：倫敦 8 點最早是台北 15:00、紐約 7 點最早是台北 19:00） | 手動執行 | 每週日台北 07:00（cron `0 23 * * 6` UTC） |
| 分支 | `main` | `v7-test` | `main` |
| 產出 | `issues/DATE/` | `test/DATE-v7/`＋`RUN-NOTES.md` | `weekly/DATE/` |
| 寄信 | 不寄（只有失敗時寄通知給 Shawn）；推上 main 時 GitHub Action（mail.yml）依訂閱者組信寄出 | 不寄 | Apps Script（已停） |
| 模型 | `claude-opus-5-5` | 同左 | 同左 |
| 工具 | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch、Gmail；**`disallowed_tools`: Agent、Task** | 同左 | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch |

排程管理頁：claude.ai → Code → Routines。排程的指令只有一句「git pull 後照 `routine/*.txt` 執行」，**要改內容，改這個資料夾的檔案並 push 就好**，不用動排程設定。

另一個排程「供應鏈研究」（2026-12-28，`trig_01NpWP1xsGtH7zK31Zcf92F7`，`claude-opus-5-5`，不接任何連接器）每天台北 05:00 照 [supply-prompt.txt](supply-prompt.txt) 跑：有新片的筆記就查證、寫一篇〈早晨日報〉，沒有就直接結束。流程見 [docs/watch.md](../docs/watch.md)

## 雲端排程的限制（實測）

| 限制 | 影響 | 對策 |
|---|---|---|
| WebFetch 只能打開「這次 WebSearch 結果裡出現過」的網址；其他網址會跳出沒人能回答的權限確認，約 5 分鐘後逾時（`PROVENANCE_REQUIRED`） | 不能直接打開 sources.md 裡的網址、YouTube 頁面，也不能跟著轉址 | 影音由 GitHub Actions 先抓成 `data/latest/media.json`；新聞一律先搜尋再打開；遇到 REDIRECT 換來源。網頁裡的連結也要再搜尋一次才能開。日經亞洲、中央社的頭條改由 [tool/headlines.js](../tool/headlines.js) 讀 RSS（2026-12-30）。[.claude/settings.json](../.claude/settings.json) 放行所有網頁（使用者 2026-12-28 要求），但實測對這種確認沒有作用 |
| 子代理（Agent）的 WebFetch 一樣會卡住 | 整個執行停住 | 排程設定 `disallowed_tools: ["Agent","Task"]` |
| 沙箱連不到 FRED、SEC | 抓不到官方數據 | GitHub Actions 每天凌晨（02:17、05:17）存快照，`tool/data.js` 自動讀快照 |
| FRED 常落後 1–2 個交易日 | 市場數字不是最新 | 表下註明每列的資料日 |

## 每期產出（issues/DATE/）

| 檔案 | 內容 | 誰用 |
|---|---|---|
| `sections.json` | `date`、`subject`、`observation`（整體觀察：一句話，只用在社群圖卡）、`sections.<key>.{title,html}`、`text.<key>`（純文字版）；另有 `episodes`（追蹤節目新集的一句話）、`topics`（追蹤主題的新聞），給「你追的更新」 | 寄信（send_mail.js）、網站每期頁和 PDF、LINE 卡片。**推上 main 就觸發寄信** |
| `summary.json` | 主旨、標題、一句話 headline、3 件事、則數、備註 | 網站首頁「最新一期」（`/latest.json`）、LINE 加好友時的卡片、分享圖 |
| `digest.html` | 全部區塊串成的完整一封信 | 存檔 |
| `sources.json` | 每則的區塊、類型、來源、網址、長度、怎麼確認的（webfetch／media.json） | check_digest.js、日後查證 |

另外更新 `state/covered.json`（已推薦過的網址，不再重複推薦）。

## 區塊

| key | 名稱 | 內容 | 則數 |
|---|---|---|---|
| `takeaways` | 今日重點（3 件事；週日是本週重點） | 每人都會收到；不是挑三則新聞，是「只看這三行要帶走什麼」：每件一句（50 字內，事實＋所以呢），三件不同的事，句尾「來源 →」 | 3 |
| `markets` | 市場數字 | S&P 500、Nasdaq、美國 10 年公債利率、VIX 恐慌指數、布蘭特油價、美元兌台幣、澳幣兌美元：最新、前一日、一年前、資料日 | 7 列 |
| `macro` | 經濟與利率 | 美國和澳洲的升降息、物價、就業，還有全球市場大事 | 0–3 |
| `tw` | 台股與半導體 | 台股、台積電和供應鏈、全球晶片產業 | 0–3 |
| `ai` | AI 與科技產業 | AI 公司與新產品、雲端、科技大廠、新創募資 | 0–3 |
| `podcasts` | Podcast 精選 | `media.json` 裡的新集數，只放聽了會比看新聞多懂一層的，附建議收聽段落 | 0–3 |
| `calendar` | 接下來要看 | 未來幾天的重要數據與事件，連到官方行事曆 | 2–3 |

沒有則數目標（2026-11-14 起，v8）：全信最多 12 則，寧願少發一則。區塊沒有夠重要的內容時只寫一行「今天這個主題沒有夠重要的新消息」。

區塊的 key 和名稱在三個地方要一致：`prompt.txt` 第 3 節、`site/menu.json` 的 core、`apps-script/Code.gs` 的 `SECTIONS`。

每一則長這樣：

```
新聞｜Motley Fool｜約 3 分鐘閱讀          ← 類型｜來源｜長度
美國股市大反彈，標普指數一天漲 2.4%       ← 中文標題（自己寫，講結論；整行是連結）
上週是 2025 年 4 月以來最慘的一週…        ← 摘要 2 句：發生什麼＋為什麼
對你的影響：有買台股 ETF 的人，帳面上這週大概回吐了漲幅  ← 這件事對讀者有什麼影響
[ 閱讀原文 → ]                          ← 按鈕（Podcast 是「收聽 →」）
```

routine 照 [tool/digest-template.html](../tool/digest-template.html) 寫：連結用葉綠色（`#3F8F12`）加底線、按鈕是葉綠框。這是給 `check_digest.js` 檢查用的固定格式；**讀者實際看到的顏色由寄信程式統一換掉**（信件是 FT 風格的酒紅），所以改外觀不用改這裡。

## 內容規則

完整規則在 [prompt.txt](prompt.txt)，重點如下：

- **少一點資訊，多一點理解**（2026-11-14 起，v8）：先挑事件再挑來源；每個事件要過四關（新、重要、有增量、可信）才放，不湊數。每則在 `sources.json` 記 `event`（事件短名）、`published`（原文發布日）、`tier`（一手／原始報導／轉述）、`why`（為什麼值得佔讀者的時間）；差一點沒放的記在 `summary.json` 的 `dropped`。前後對照見 [research/quality-v8-前後對照.md](../research/quality-v8-前後對照.md)。
- **事實、報導、推論分開寫**：事實直接寫；匿名消息或獨家寫「據 X 報導」；推論寫「可能」「X 認為」，只放在摘要第二句或「對你的影響」。沒查證到的說法整則不放。
- **白話**（2026-11-10 起）：讀者大多不是財經背景。第 3.6 節有對照表（例如「殖利率」寫成「公債利率」、「FOMC」寫成「Fed 開會」），每則最多解釋 1 個名詞；`check_digest.js` 看到術語會警告，也要修掉。
- **寫得像人，不像 AI**：標題自己寫中文（12–22 字，講結論）；摘要 2 句（發生什麼＋為什麼）、70 字內、最多 2 個數字；「對你的影響」35 字內，寫對讀者的錢、工作或生活有什麼影響（不給買賣建議）；Podcast 寫「建議收聽」，從哪一段開始聽。原本「值得點嗎」寫點進去會多得到什麼，每則換說法；不寫「本報」「值得注意的是」「意味著」「一塊拼圖」這類用語。第 3.5 節有改寫前後的範例。
- **只挑選和說明，不寫研究報告**：寫到「讀者知道發生什麼、跟自己有什麼關係」就停。
- **每個新聞連結都要實際打開過**，內容要符合摘要；不編造、不猜網址、不用首頁充數。
- **Podcast 只根據節目說明寫**，不假裝聽過整集。
- **數字寫明誰說的、什麼時候**；預測寫成「X 預估」；放進標題、3 件事、主旨的數字要有一手來源或兩個獨立來源；只有轉述來源就寫「據 X 報導」，而且不能進 3 件事。
- **市場數字只能從 FRED 快照取**，FRED 常落後 1–2 個交易日，表下註明資料日。
- **不重複推薦**：`state/covered.json` 有的不再放；同一個事件全信只放 1 則。
- **更正**：發現前幾期寫錯，就在當天「3 件事」最後加一行「更正：…」。
- **週一到週六日報；週日「本週精選」**：從本週各期重新挑，寫成一週的角度；市場表改成和一週前比。
- **不給買賣建議。**

## 推送前檢查

`node tool/check_digest.js issues/DATE`（週日加 `--weekly`）。有 ERROR 不准推；WARN（例如看不懂的術語）也要修掉。檢查項目見 [tool/README.md](../tool/README.md)。08:40 前修不好就刪掉出問題的幾則，讓信照常寄出。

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
