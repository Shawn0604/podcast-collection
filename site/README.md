# site：訂閱頁的短網址（Cloudflare Pages）

**網址**：https://fiveminute-5hu.pages.dev（Cloudflare Pages 專案 `fiveminute`，`fiveminute` 已被別人使用，所以 Cloudflare 自動加了 `-5hu`）

Apps Script 的網址很長（`https://script.google.com/macros/s/AKfy…/exec`），而且 repo 是私人的，不能用 GitHub Pages。所以在 Cloudflare 放一個只有外框的 `index.html`，用全版 iframe 嵌入 Apps Script 的訂閱頁。

```mermaid
flowchart LR
    U(["讀者"]) -->|"fiveminute-5hu.pages.dev/?t=abc"| CF["index.html<br/>（Cloudflare）"]
    CF -->|"iframe：/exec?t=abc<br/>網址參數原樣轉過去"| AS["Apps Script 網頁<br/>（Page.html）"]
```

- 網址列一直顯示短網址。
- `?t=`（修改喜好）、`?confirm=`（確認訂閱）等參數會原樣轉給 Apps Script。
- `<head>` 有 `og:title`、`og:description`，傳 LINE 時預覽會顯示「早上五分鐘」和簡介。
- Apps Script 的 `doGet` 要設 `setXFrameOptionsMode(ALLOWALL)` 才能被嵌入（`apps-script/Code.gs` 已經有）。

## 什麼時候要重新上傳

這個頁面裡沒有內容，**幾乎永遠不用再上傳**：

| 改了什麼 | 要重新上傳嗎 |
|---|---|
| 每天的信件內容、Podcast 清單 | ❌ |
| 訂閱頁的文字、區塊、樣式（`apps-script/Page.html`） | ❌（在 Apps Script 發佈新版本即可） |
| LINE 預覽的標題、簡介 | ⭕ |
| Apps Script 的 `/exec` 網址變了 | ⭕ 改 `index.html` 裡的 `APP` |

## 自動部署

`.github/workflows/site.yml`：main 上的 `site/` 一改，GitHub Actions 就自動部署到 Cloudflare Pages 專案 `fiveminute`，不用再手動拖資料夾。也可以到 repo 的 **Actions → deploy site → Run workflow** 手動部署。

需要的 repo secrets（Settings → Secrets and variables → Actions）：

| Secret | 內容 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare 自訂 token，權限只有 Account → Cloudflare Pages → Edit，期限一年（2027-11 到期要換） |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare「Workers & Pages」頁右側的 Account ID |

## 手動上傳步驟（自動部署壞掉時的備案）

1. Cloudflare → **Workers & Pages** → **Create application**。
2. 新版畫面要按最下面的 **「Continue to Pages」**。如果選「Upload your static files」，會變成 Worker，網址是 `*.workers.dev`。
3. **Upload assets** → 專案名稱 `fiveminute` → 拖入這個 `site` 資料夾 → **Deploy site**。
4. 之後更新：進 `fiveminute` 專案 → **Create deployment** → 再拖一次資料夾。

如果網址變了（例如換成自己的網域），要一起改 `apps-script/Code.gs` 的 `PUBLIC_URL`，信裡的連結才會用新網址。
