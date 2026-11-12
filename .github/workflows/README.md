# 自動化（GitHub Actions）

← 回到 [總覽](../../README.md)

所有 Action 都可以在 GitHub → **Actions** → 選左邊的名字 → **Run workflow** 手動執行。每個檔的開頭也有說明。

| Action | 檔案 | 什麼時候跑 | 做什麼 | 需要的 secrets |
|---|---|---|---|---|
| **data snapshot** | [data.yml](data.yml) | 每天台北 02:17、05:17；改到 `routine/sources.md`、`site/menu.json`、`tool/fetch_*.js`、`tool/data*.js` 時 | 抓 Podcast RSS、YouTube 頻道、NBA、FRED、SEC → `data/latest/`、`state/follow_seen.json`，推回 main | — |
| **mail** | [mail.yml](mail.yml) | routine 推 `issues/*/sections.json` 到 main 時**立刻**（live）；台北 09:30 備援（live）；手動（預設 test） | `tool/send_mail.js`：存每人的個人版、寄信給訂閱者、推 LINE 卡片、寫寄送紀錄 | `GMAIL_USER`、`GMAIL_APP_PASSWORD`、`SEND_API_KEY`、`LINE_CHANNEL_ACCESS_TOKEN` |
| **deploy site** | [site.yml](site.yml) | main 上的 `site/`、`issues/*/summary.json`、`issues/*/sections.json`、建站程式、`functions/`、`lib/` 有改時；手動 | 分享圖 → PDF → 靜態頁 → `/line.json` → 把 LINE 與後台金鑰寫進 Cloudflare → 部署到 Cloudflare Pages（含 `functions/`：LINE webhook、後台 API）→ 列出最近部署 | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；LINE：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`；後台：`ACCESS_TEAM`、`ACCESS_AUD`（可加 `ADMIN_EMAILS`；寄信按鈕 `MAIL_DISPATCH_TOKEN`） |
| **deploy apps script** | [apps-script.yml](apps-script.yml) | main 上的 `apps-script/` 有改時；手動 | clasp 上傳 `Code.gs` 並更新正式部署（`/exec` 網址不變） | `CLASPRC_JSON` |
| **line rich menu** | [line-richmenu.yml](line-richmenu.yml) | `tool/line_richmenu.*` 有改時；手動 | 畫 LINE 圖文選單、上傳、設成預設（圖也存在那次執行的 Artifacts） | `LINE_CHANNEL_ACCESS_TOKEN` |

## mail 的手動參數

| 參數 | 值 | 說明 |
|---|---|---|
| `mode` | `test`（預設） | 只寄給 ADMIN，主旨加「[測試 HH:MM]」，不回寫 `last_sent` |
| | `live` | 寄給所有今天還沒寄過的訂閱者 |
| `issue` | 例如 `issues/2026-11-10` | 指定某一期（live 只接受今天這期）；留空＝今天 |

## 注意

- **GitHub 的排程常延遲 3 小時以上**（整點附近更嚴重），所以準時的事都靠 push 觸發，排程只當備援。data.yml 排在 02:17、05:17 兩次也是這個原因。
- **改了任何 `issues/*/sections.json` 並推上 main，就會觸發正式寄信**（只是今天已經寄過的人不會重複收到）。改舊期內容要特別小心。
- data.yml 和 routine 都會推到 main，推之前要先 `git pull --rebase`。
- 沒設 LINE secrets 時，site.yml 會跳過 LINE 的步驟，網站不顯示 LINE 選項；mail.yml 不推 LINE。
- GitHub Actions 本身故障時（https://www.githubstatus.com ），排程和 push 觸發都不會跑，恢復後手動 Run workflow 補上。
