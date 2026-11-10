# 網站（Cloudflare Pages）

← 回到 [總覽](../README.md)

**網址**：https://fiveminute-5hu.pages.dev（Cloudflare Pages 專案 `fiveminute`；`fiveminute` 這個名字已被別人用，所以自動加了 `-5hu`）

`index.html` 是整個網站：所有頁面都在這一個檔裡，依網址決定畫哪一頁。訂閱者資料在 Apps Script（訂閱者試算表），網頁用 `fetch` 呼叫它的 `doPost` JSON API（見 [apps-script/README.md](../apps-script/README.md)）。改了推上 main 就自動部署（[site.yml](../.github/workflows/site.yml)）。

```mermaid
flowchart LR
    U(["讀者"]) --> CF["index.html<br/>（Cloudflare）"]
    CF -->|"fetch POST {api:'page', t:'abc'}"| AS["Apps Script doPost"]
    AS <--> SH[("訂閱者試算表")]
    CF -->|"讀部署時做好的檔案"| ST["/latest.json、/archive.json<br/>/issues/DATE/、/line.json"]
```

## 頁面

| 網址 | 畫面 | 資料從哪來 |
|---|---|---|
| `/` | 首頁：訂閱（**Email／LINE 切換**）、今天這期預覽、為什麼選我們、怎麼收、勾選項目、常見問題 | `/latest.json`、`menu.json`、`/line.json`；送出時 API `subscribe` |
| `/?confirm=token` | 確認訂閱 → 「訂閱好了」並顯示設定頁 | API `page`（同時寄歡迎信） |
| `/?t=token` | 你的訂閱：改勾選、**LINE 通知**、推薦給朋友、取消訂閱 | API `page`、`savePrefs`、`unsubscribe`、`lineOff` |
| `/?rate=up\|down&d=日期&t=token` | 信末評分後的感謝頁，可以寫一句意見 | API `page`、`comment` |
| `/issues/日期/` | 某一期的網頁版：上一期／下一期、**下載 PDF**、分享這期、訂閱 | 部署時做好的靜態頁 |
| `/?issue=日期` | 舊網址：有靜態頁就轉過去，沒有才問 Apps Script | `/issues/日期/issue.json` |
| `/?archive` | 過去各期 | `/archive.json`，沒有才問 Apps Script |
| `/about`、`/privacy` | 關於、隱私權 | 寫在 `index.html` |

訂閱成功後會換成「去信箱按確認」頁：依 Email 網域給「打開 Gmail／Outlook…」按鈕、找不到信時的說明、再寄一次。

`/about`、`/privacy` 能用，是因為 Cloudflare Pages 找不到檔案時會回傳 `index.html`（沒有 `404.html`），再由 `index.html` 依網址路徑顯示。

## 部署時產生的檔案

[site.yml](../.github/workflows/site.yml) 把 `site/` 複製到 `_site/`，再依序執行：

| 步驟 | 產生 | 說明 |
|---|---|---|
| [tool/og_image.py](../tool/og_image.py) | `/issues/日期/og.png` | 每期的分享預覽圖（1200×630，LINE、FB 分享時顯示）。需要 Pillow＋思源黑體，做不成就用預設圖 |
| [tool/build_pdf.js](../tool/build_pdf.js) | `/issues/日期/fiveminute-日期.pdf` | 每期一份手機尺寸的 PDF（Chrome 列印），最近 60 期。做不成的那期不放下載按鈕 |
| [tool/build_site.js](../tool/build_site.js) | `/issues/日期/index.html`、`issue.json`、`/latest.json`、`/archive.json`、`sitemap.xml`、`robots.txt` | 每期一個靜態頁：自己的標題、摘要、canonical、分享圖、NewsArticle 結構化資料，內容先畫好（沒跑 JS 也看得到、Google 收錄得到） |
| LINE | `/line.json` | 從 LINE 讀官方帳號 ID（`basicId`）。有這個檔，首頁才顯示「LINE 訂閱」、設定頁才顯示「LINE 通知」 |

repo 是私人的，網頁不能直接讀 GitHub，所以這些都在部署時做好。routine 推新一期也會觸發部署。

`functions/line/webhook.js` 會一起部署成 `/line/webhook`（Cloudflare Pages Function），見 [docs/line.md](../docs/line.md)。

## 可以勾選的項目：menu.json

`menu.json` 是唯一的選單，訂閱頁、`tool/fetch_follow.js`、`tool/send_mail.js`、routine 共用。要加 YouTube 頻道、Podcast、球隊或主題，只改這個檔：

- `core`：「每天精選」的區塊，要和 `apps-script/Code.gs` 的 `SECTIONS` 一致
- Podcast：`source` 要和 `routine/sources.md` 的節目名稱一樣（RSS 網址寫在 sources.md）
- YouTube：`handle` 是頻道網址 `youtube.com/@xxx` 的 `@xxx`
- NBA：`espn` 是 ESPN 的球隊代號
- 主題：`search` 是給 routine 的搜尋關鍵字
- key 的格式是 `pod:`、`yt:`、`nba:`、`topic:` 加小寫英數；**一旦有人訂閱就不要改**

讀者在「清單上沒有你想看的？」填的內容，存在試算表的「想追」分頁。

## 推薦朋友

- 每位訂閱者有一組 8 碼推薦碼（試算表 `ref` 欄，和 token 分開）。
- `/?ref=推薦碼` 會記在瀏覽器（localStorage `fm_ref`），之後訂閱時一起送出；Apps Script 只接受存在、而且不是自己的推薦碼，記在新訂閱者的 `referred_by`。
- 「你的訂閱」頁顯示推薦連結和已確認的推薦人數；每封信頁尾的連結也是讀者自己的推薦連結。

## 外觀與品牌

- **網站**：iOS 式玻璃（`backdrop-filter`）、會飄動的晨光色塊背景，支援深色模式與「減少動態效果」。所有區塊同寬（960px）。
- **品牌色**：墨綠 `#0F3D2E`（文字、按鈕、深色區塊）；萊姆 `#C6F432` **只能放在墨綠或黑底上**；淺色底上的強調色用葉綠（文字用調深的 `#367C10`，對比度才夠）。
- **圖示**：`icons/`（`favicon.svg` 為主）、`favicon.ico`、`site.webmanifest`（手機「加到主畫面」的名稱、圖示、顏色）。
- **每期的網頁版**用的是信件的 HTML（配色是信件的 FT 風格，見 [docs/email.md](../docs/email.md)），放在白紙卡片裡。
- **文字**：要白話、不像 AI 寫的，讓不懂財經的人也看得懂。

`APP`（`index.html` 開頭）是 Apps Script 的 `/exec` 網址；換部署網址時要一起改，`functions/line/webhook.js` 裡也有一份。網址如果換成自己的網域，要一起改 `apps-script/Code.gs` 的 `PUBLIC_URL`、`tool/send_mail.js` 的 `PUBLIC_URL`、`tool/build_site.js` 的 `SITE`、`lib/line_card.mjs` 的 `SITE`。

## 本機預覽

`.claude/launch.json` 有兩個設定：

- `site`：用 `python -m http.server 8787` 直接看 `site/`（首頁、about 等）
- `built-site`：先在本機建好 `_site/`，再用有 SPA fallback 的伺服器在 8788 看（每期靜態頁、PDF）

```bash
rm -rf _site && cp -r site _site && python tool/og_image.py _site && node tool/build_pdf.js _site && node tool/build_site.js _site
```

本機做 PDF 要指定 Chrome：`CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node tool/build_pdf.js _site`。

## 自動部署

`.github/workflows/site.yml`：main 上的 `site/`、每期內容、建站程式、`functions/`、`lib/` 一改就自動部署；也可以在 Actions → **deploy site** → Run workflow 手動部署。最後一步會列出最近幾次部署，確認正式版是哪一次。

需要的 repo secrets：`CLOUDFLARE_API_TOKEN`（權限只有 Account → Cloudflare Pages → Edit，2027-11 到期要換）、`CLOUDFLARE_ACCOUNT_ID`；LINE 功能另外需要 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`。

### 手動上傳（自動部署壞掉時的備案）

1. Cloudflare → **Workers & Pages** → `fiveminute` 專案 → **Create deployment**。
2. 拖入本機建好的 `_site` 資料夾。注意：手動上傳不會包含 `functions/`，LINE webhook 會暫時失效，修好自動部署後再部署一次。
