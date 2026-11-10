# Cloudflare Pages Functions

← 回到 [總覽](../README.md)

這個資料夾會跟著網站一起部署（[site.yml](../.github/workflows/site.yml) 執行 `wrangler pages deploy` 時，從 repo 根目錄讀 `functions/`）。檔案路徑就是網址：

| 檔案 | 網址 | 做什麼 |
|---|---|---|
| [line/webhook.js](line/webhook.js) | `https://fiveminute-5hu.pages.dev/line/webhook` | 接收 LINE 官方帳號的事件：驗證 `X-Line-Signature`，再呼叫 Apps Script 處理加好友、綁定、取消、設定，並回覆訊息 |

需要的 Cloudflare Pages secrets：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`。不用手動設，site.yml 每次部署時從 GitHub secrets 寫入。

卡片版面在 [../lib/line_card.mjs](../lib/line_card.mjs)（webhook 和每天寄信共用）。完整說明見 [docs/line.md](../docs/line.md)。

本機測試：把 `webhook.js` 複製成 `.mjs`，用假的 `fetch` 和自己算的簽章呼叫 `onRequestPost`（Node 22 內建 `crypto.subtle`、`Request`）。
