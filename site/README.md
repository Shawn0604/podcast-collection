# site：訂閱網站（Cloudflare Pages）

**網址**：https://fiveminute-5hu.pages.dev（Cloudflare Pages 專案 `fiveminute`，`fiveminute` 已被別人使用，所以 Cloudflare 自動加了 `-5hu`）

`index.html` 是整個訂閱網站的畫面：訂閱、確認訂閱、修改喜好、取消訂閱、評分後的意見、網頁版、過去各期。資料都在 Apps Script（訂閱者試算表），網頁用 `fetch` 呼叫 Apps Script 的 `doPost` JSON API。

```mermaid
flowchart LR
    U(["讀者"]) -->|"fiveminute-5hu.pages.dev/?t=abc"| CF["index.html<br/>（Cloudflare，畫面）"]
    CF -->|"fetch POST {api:'page', t:'abc'}"| AS["Apps Script doPost<br/>（資料、確認信）"]
    AS <--> SH[("訂閱者試算表")]
```

**為什麼不再用 iframe 包 Apps Script 的網頁**：瀏覽器同時登入多個 Google 帳號時，Google 會在 iframe 裡顯示「很抱歉，目前無法開啟這個檔案」，時好時壞。改成 `fetch` 之後，跨網域請求不帶 Google 的 cookie，跟登入幾個帳號無關。

| 網址 | 畫面 | 呼叫的 API |
|---|---|---|
| `/` | 訂閱表單 | 送出時 `subscribe` |
| `/?confirm=token` | 確認訂閱（寄歡迎信）→ 修改喜好 | `page` |
| `/?t=token` | 修改喜好、取消訂閱 | `page`；`savePrefs`、`unsubscribe` |
| `/?rate=up\|down&d=日期&t=token` | 記評分、寫一句意見 | `page`；`comment` |
| `/?issue=日期` | 網頁版 | `issue` |
| `/?archive` | 過去各期 | `archive` |

- 可勾選的項目都在 `menu.json`（訂閱頁、`tool/fetch_follow.js`、`tool/send_mail.js`、routine 共用）。要加 YouTube 頻道、Podcast、球隊或主題，只改這個檔：
  - Podcast：`source` 要和 `routine/sources.md` 的節目名稱一樣（RSS 網址寫在 sources.md）
  - YouTube：`handle` 是頻道網址 `youtube.com/@xxx` 的 `@xxx`
  - NBA：`espn` 是 ESPN 的球隊代號
  - 主題：`search` 是給 routine 的搜尋關鍵字
  - key 一旦有人訂閱就不要改；格式是 `pod:`、`yt:`、`nba:`、`topic:` 加小寫英數
- `menu.json` 的 `core` 要和 `apps-script/Code.gs` 的 `SECTIONS` 一致（兩邊都要改）。
- 讀者在「我還想追」填的內容存在訂閱者試算表的「想追」分頁。
- `APP` 是 Apps Script 的 `/exec` 網址；換部署網址時要一起改。
- 品牌色：墨綠 `#0F3D2E`（文字、按鈕、深色區塊）；萊姆 `#C6F432` 只能放在墨綠或黑底上，淺色底上的強調色用葉綠 `#3F8F12`。圖示在 `icons/` 和 `favicon.ico`。
- 外觀是 iOS 式玻璃（`backdrop-filter`）加上會飄動的晨光色塊背景，支援深色模式與「減少動態效果」。信件 HTML 的顏色是寫死的，所以網頁版放在白紙卡片裡。
- 部署時 `tool/build_site.js` 會：把每一期做成靜態網頁 `/issues/日期/`（內容和信件一樣，用 `tool/send_mail.js` 的 `assemble`；有自己的標題、摘要、canonical，Google 收錄得到），並產生 `/latest.json`（首頁「今天這期」）、`/archive.json`（過去各期）、`sitemap.xml`、`robots.txt`。repo 是 private，網頁不能直接讀 GitHub，所以在部署時做好。routine 推新一期也會觸發部署。
- 每期頁面下方有上一期／下一期。部署時 `tool/og_image.py`（Pillow＋思源黑體）先畫好每期的分享預覽圖 `/issues/日期/og.png`，`build_site.js` 看到就放進 `og:image`；做不成就用 `icons/social-green-1024.png`。
- 推薦朋友：每位訂閱者在試算表有 `ref`（8 碼推薦碼，和 token 分開）和 `referred_by`。`/?ref=推薦碼` 會記在瀏覽器（localStorage `fm_ref`），訂閱時一起送出；Apps Script 只接受存在、而且不是自己的推薦碼。「你的訂閱」頁顯示推薦連結和已確認的推薦人數；每日信頁尾的連結也是讀者自己的推薦連結。
- 每期頁面有「下載 PDF」：部署時 `tool/build_pdf.js` 用 Chrome 把每期印成手機尺寸的 PDF（`/issues/日期/fiveminute-日期.pdf`），方便用 LINE 傳給家人。做不成的那期就不放按鈕。
- LINE 通知：「你的訂閱」頁勾「LINE 通知」→ 按「用 LINE 綁定」，LINE 帶好訊息「綁定 xxxxxxxx」（由 token 算出的 8 碼）送給官方帳號 → `functions/line/webhook.js`（Cloudflare Pages Function，驗 LINE 簽章）請 Apps Script `lineBind` 把 LINE userId 寫進試算表 `line` 欄。傳「取消」或封鎖官方帳號就解除。每天寄信成功後 `tool/send_mail.js` 推一張卡片（3 件事＋看全文＋下載 PDF）。
  - 需要 GitHub secrets：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`（LINE Developers → 你的 Messaging API channel）。部署時寫進 Pages secrets，並產生 `/line.json`（官方帳號 ID）；沒有 `/line.json` 網頁就不顯示 LINE 選項。
  - LINE 後台要設 Webhook URL `https://fiveminute-5hu.pages.dev/line/webhook`、開啟 Use webhook、關掉自動回應訊息。
  - 免費方案每月推播訊息數有限（台灣輕用量方案 200 則），超過會寫進寄信失敗通知。
- `site.webmanifest`：手機「加到主畫面」時的名稱、圖示和顏色。
- 舊網址 `/?issue=日期`（信裡的「在網頁上看」）會先找 `/issues/日期/issue.json`，有就轉到靜態頁，沒有才問 Apps Script。
- `/about`（關於）和 `/privacy`（隱私權）也在 `index.html` 裡，依網址路徑顯示。Cloudflare Pages 找不到檔案時會回傳 `index.html`（因為沒有 404.html），所以這兩個網址可以用。
- 訂閱成功後會換成「去信箱按確認」頁：依 Email 網域給「打開 Gmail／Outlook…」按鈕、找不到信的說明、再寄一次。
- 改這個檔案、推上 main 就會自動部署（見下面）。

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
