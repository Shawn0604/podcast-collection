# 雲端排程任務：每日 Podcast 收斂（GitHub）

每天產生當期 PDF 並推上這個 repo 的 Claude 雲端排程（claude.ai routine）。推上來之後，Apps Script 會接手寄信、存 Drive（見上層 [README](../README.md)）。

## 設定

| 項目 | 值 |
|---|---|
| 名稱 | 每日 Podcast 收斂（GitHub） |
| ID | `trig_01SWDjN5zW9Jxp8MiEWVJ7sr` |
| 管理頁 | https://claude.ai/code/routines/trig_01SWDjN5zW9Jxp8MiEWVJ7sr |
| 時間 | cron `30 0 * * *`（UTC）＝每天台北 08:30；實際啟動會晚幾分鐘 |
| 模型 | `claude-opus-5-5` |
| 來源 repo | `https://github.com/Shawn0604/podcast-collection`（啟動時自動 clone，靠 Claude GitHub App 的權限推回 main） |
| 工具 | Bash、Read、Write、Edit、Glob、Grep、WebSearch、WebFetch、TodoWrite |
| 連接器 | Gmail（只在失敗時寄「[失敗] Podcast 收斂 MM/DD」） |
| 指令全文 | [prompt.txt](prompt.txt) |

## 每次執行做什麼

1. 讀 `state/covered.json`，往回找 7 天的新集數（固定 10 個節目＋探索 NEW）。
2. 查證（✅／⚠️）、收斂成一期，照 `tool/issue-template.html` 的版型寫 HTML。
3. 用 `tool/make_pdf.js` + `tool/pdf.css` 產生 390×693 的 PDF。
4. 推上 main：`issues/DATE/podcast.pdf`、`summary.json`、`issue.html`、`notes/DATE.md`，並更新 `state/covered.json`。
5. 失敗時用 Gmail 寄失敗信；PDF 做好但推不上去時，信裡附上今天一句話＋帶走 3 件事。

## 修改排程

- **改指令**：在管理頁編輯，或請 Claude Code 用 RemoteTrigger 的 update 改。改完記得同步更新這裡的 `prompt.txt`。
- **API 注意事項**：改 `job_config` 時一定要送完整的 `ccr`（environment_id、session_context、events），不能只送一部分。只改 `enabled`、`name`、`cron_expression` 的話可以單獨送。
- **查執行記錄**：管理頁的歷史記錄，或用 RemoteTrigger 的 `list_runs`／`get_run_log`。
- **重建**：用上表的設定和 `prompt.txt` 建一個新 routine，記得把這個 repo 設為來源，不然推不上去。

## 為什麼不用原本的 Claude App 排程

舊的「每日 Podcast 收斂」（`trig_01UL5HuHHNMvfneCF5uTxRqX`，已停用）是在 Claude App 建的。它能傳 PDF 到 Claude App、更新 Artifact 頁面，但它的介面沒辦法掛 repo，雲端環境裡也沒有 `add_repo` 工具，所以推不了 GitHub。用 API 建的排程可以掛 repo，但沒有 Artifact 工具，所以改成把已收集數清單和筆記都放在這個 repo 裡。
