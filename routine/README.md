# 雲端排程任務

兩個 Claude 雲端排程（claude.ai routine），都掛著這個 repo 當來源。排程本身的指令只有一句：「git pull 後照 `routine/*.txt` 執行」。**要改內容，直接改這個資料夾裡的 txt 並 push 就好**，不用動排程設定。

| | 每日情報＋知識 | 每週複習 |
|---|---|---|
| 指令 | [prompt.txt](prompt.txt) | [weekly-prompt.txt](weekly-prompt.txt) |
| 時間 | 每天台北 08:00（cron `0 0 * * *` UTC） | 每週日台北 07:00（cron `0 23 * * 6` UTC） |
| 產出 | `issues/DATE/` | `weekly/DATE/` |
| 寄信 | Apps Script 09:30 寄「🧠 MM/DD｜…」 | Apps Script 週日寄完每日信後再寄「📚 週複習 MM/DD｜…」 |
| 模型 | `claude-opus-5-5` | `claude-opus-5-5` |
| 工具 | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch | 同左 |

排程 ID 與管理頁：claude.ai → Code → Routines。

## 每期產出（issues/DATE/ 或 weekly/DATE/）

| 檔案 | 內容 |
|---|---|
| `podcast.pdf` | 寄出的 PDF（390×693 手機版，連結可點） |
| `summary.json` | 信件主旨、一句話、3 件要記住的事、頁數、用到的知識庫主題 |
| `report.md` | 完整 Markdown 報告，比 PDF 深 |
| `issue.html` | PDF 的 HTML 原稿 |
| `sources.json` | 每個來源的名稱、機構、日期、網址、類型、支持哪項資訊；延伸閱讀（入門／深入／產業） |

## 品質關卡

`tool/make_pdf.js --strict`（每日）與 `tool/check_issue.js` 在推送前必跑，有錯誤就不准推。make_pdf --strict 檢查超出版面、內部路徑、查證符號、未完成字樣、連結點擊高度與最小字級；check_issue.js 檢查：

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
