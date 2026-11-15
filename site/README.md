# 網站（Cloudflare Pages）

← 回到 [總覽](../README.md)

**網址**：https://fiveminute.today（Cloudflare Pages 專案 `fiveminute`；`fiveminute` 這個名字已被別人用，所以自動加了 `-5hu`）

`index.html` 是讀者看到的整個網站：所有頁面都在這一個檔裡，依網址決定畫哪一頁。後台另外在 `admin/index.html`（見 [docs/admin.md](../docs/admin.md)）。訂閱者資料在 Apps Script（訂閱者試算表），網頁用 `fetch` 呼叫它的 `doPost` JSON API（見 [apps-script/README.md](../apps-script/README.md)）。改了推上 main 就自動部署（[site.yml](../.github/workflows/site.yml)）。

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
| `/` | **沒登入**：訂閱（Email／LINE 切換，LINE 是兩步：加好友＋6 位數號碼）、今天這期預覽、為什麼選我們、怎麼收、勾選項目、常見問題。**已登入**：「早安，○○」個人首頁（你勾了幾項、寄到哪、今天這期、改勾選、過去各期、登出） | `/latest.json`、`menu.json`、`/line.json`；API `subscribe`、`loginStart`／`loginPoll` |
| `/?me` | **登入**：「用 Email 收的」寄登入連結、「用 LINE 收的」兩步號碼；在 LINE 裡打開時 LINE 那塊排前面。已登入就直接到設定頁。`&next=` 登入後回到原本那頁 | API `manageLink`、`loginStart`、`loginPoll` |
| `/?confirm=token` | 確認訂閱 → 「訂閱好了」並顯示設定頁 | API `page`（同時寄歡迎信） |
| `/?t=token` | 你的訂閱：最上面顯示 **Email 和 LINE 帳號（大頭貼、名稱）**、改勾選、LINE 通知、（只用 LINE 的人）也想用 Email 收、推薦給朋友、取消訂閱、在這台裝置登出。`&k=` 會先套上新勾選、按儲存才生效 | API `page`、`savePrefs`、`unsubscribe`、`lineOff`、`lineAddEmail` |
| `/?rate=up\|down&d=日期&t=token` | 信末評分後的感謝頁，可以寫一句意見 | API `page`、`comment` |
| `/issues/日期/` | 某一期的網頁版：上一期／下一期、下載 PDF、分享這期。**已登入的讀者自動看到自己的版本**，沒登入的看到共用版和訂閱框 | 部署時做好的靜態頁；個人版 API `myIssue` |
| `/issues/日期/?v=閱讀碼` | 某人的個人版（LINE「看我的全文」、信裡「在網頁上看」）。只能看；找不到就顯示共用版。分享按鈕分享的是共用版網址 | API `myIssue` |
| `/?issue=日期` | 舊網址：有靜態頁就轉過去，沒有才問 Apps Script | `/issues/日期/issue.json` |
| `/?archive` | 過去各期 | `/archive.json`，沒有才問 Apps Script |
| `/about/`、`/privacy/`、`/method/` | 關於、隱私權、編輯原則（我們怎麼挑新聞、怎麼查證）。英文是 `/en/?about`、`/en/?privacy`、`/en/?method` | 寫在 `index.html`；部署時各做一個檔案 |
| 其他不存在的網址 | 「找不到這個頁面」，狀態碼 404 | `404.html`（部署時做的） |
| `/admin/` | 後台（Cloudflare Access 擋住） | 見 [docs/admin.md](../docs/admin.md) |

訂閱成功後會換成「去信箱按確認」頁：依 Email 網域給「打開 Gmail／Outlook…」按鈕、找不到信時的說明、再寄一次；也說明已訂閱的人會收到修改連結，不會重複訂閱。

**用路徑的頁面要有自己的檔案**（2026-11-15 起）：`tool/build_site.js` 會做出 `404.html`，Cloudflare Pages 對不存在的網址就回 404，不再一律回首頁。所以 `/about/`、`/privacy/`、`/method/` 各有一個檔案（內容都是同一份 `index.html`，只有標題和 canonical 不同）。新增這種頁面時要做三件事：`build_site.js` 的清單加一行、`index.html` 的 `route()` 加判斷並加進「認得的路徑」、sitemap 會自動帶上。每一頁都有 canonical；`www.fiveminute.today` 由 `functions/_middleware.js` 轉到正式網址。

**名詞解釋與節目頁**（2026-11-15 起）：`/learn/`、`/learn/<slug>/`、`/podcasts/`、`/podcasts/<slug>/`（英文在 `/en/` 底下），目的是讓人從 Google 搜尋找到網站再訂閱。內容由 [tool/seo_pages.js](../tool/seo_pages.js) 在部署時直接寫進 `<main>`（`<div id="pg">`），並放一個 `window.__PAGE = { other, cta }`；`index.html` 的 `renderPage()` 只在後面補上訂閱框與頁尾，語言切換連到 `other`（同一頁的另一種語言；另一種語言沒有這一頁時連到首頁）。要新增名詞改 [content/glossary.json](../content/glossary.json)，要新增節目簡介改 [content/podcasts.json](../content/podcasts.json)，中英文都要寫；頁尾有這兩區的入口。

**單期頁的版面**（2026-11-15 起）和 PDF 是同一套（[tool/pdf_layout.js](../tool/pdf_layout.js) 的 `webIssue()`）：今日主題（H1）、3 件事、帶資料日的市場數字、每則的來源與「媒體報導・官方未證實」標示。樣式都限定在 `.fmx` 底下。已登入的讀者看到的個人版由 `index.html` 的 `personalize()` 處理：保留同一套版面，拿掉他沒勾的區塊（用區塊標題比對 `.sec[data-t]`），把「你追蹤的更新」放在 3 件事後面；認不得格式時退回寄信時存的 Email 版面。

**首頁的內容項目**：每日精選在最上面；Podcast、YouTube、球隊、主題收在一個「訂閱後可另外追蹤（選用）」裡。

**流量統計**：Cloudflare Web Analytics，在 Pages 專案設定裡開啟，部署時自動加到每一頁（`404.html` 除外）。不放 Cookie；隱私權頁有寫明。數字在 Cloudflare 後台 → Analytics & Logs → Web Analytics。

## 網站怎麼認得讀者

沒有帳號密碼。讀者打開過任何帶 token 的頁面（信裡的連結、LINE 回的設定連結、評分頁），或在「登入」頁完成登入，瀏覽器就記下：

| localStorage | 內容 |
|---|---|
| `fm_t` | token |
| `fm_p` | 顯示用：名稱（LINE 名稱或 Email）、大頭貼、是否只用 LINE、有沒有綁 LINE、狀態、勾選數、閱讀碼 `v` |

記下之後：

- **右上角**：頭像＋名字（點了到設定頁）；不認得時是「登入」＋「免費訂閱」。手機上名字太長會截斷。
- **首頁**：訂閱中 → 個人首頁；已取消 → 一般首頁加「歡迎回來，到設定頁重新開始」。
- **每一期**：用 `fm_p.v` 自動顯示個人版；不再出現訂閱框。
- **背景更新**：每次開頁面再問一次 Apps Script（`page`，唯讀），名稱、狀態、勾選數保持最新；token 失效（例如換了 Email）就自動忘記。
- **登出**：清掉 `fm_t`、`fm_p`，不會取消訂閱。
- 在 LINE 裡打開的網頁和手機的 Chrome 是不同的瀏覽器，各自要登入一次（LINE 選單「我的設定」回的連結點開就算登入）。

## 部署時產生的檔案

[site.yml](../.github/workflows/site.yml) 把 `site/` 複製到 `_site/`，再依序執行：

| 步驟 | 產生 | 說明 |
|---|---|---|
| [tool/social_card.js](../tool/social_card.js) | `/issues/日期/social.png`、`social-story.png` | 社群圖卡（Facebook、Threads 貼文用；直式給 TikTok、限時動態），最近 3 期。做不成那一期就發純文字貼文 |
| [tool/og_image.py](../tool/og_image.py) | `/issues/日期/og.png` | 每期的分享預覽圖（1200×630，LINE、FB 分享時顯示）。需要 Pillow＋思源黑體，做不成就用預設圖 |
| [tool/build_pdf.js](../tool/build_pdf.js) | `/issues/日期/fiveminute-日期.pdf` | 每期一份手機尺寸的 PDF（Chrome 列印），最近 60 期。做不成的那期不放下載按鈕 |
| [tool/build_site.js](../tool/build_site.js) | `/issues/日期/index.html`、`issue.json`、`/latest.json`、`/archive.json`、`sitemap.xml`、`robots.txt` | 每期一個靜態頁：自己的標題、摘要、canonical、分享圖、NewsArticle 結構化資料，內容先畫好（沒跑 JS 也看得到、Google 收錄得到） |
| [tool/seo_pages.js](../tool/seo_pages.js)（由 build_site.js 呼叫） | `/learn/…`、`/podcasts/…`、`/en/learn/…`、`/en/podcasts/…` | 名詞解釋與節目頁，見上面「名詞解釋與節目頁」 |
| LINE | `/line.json` | 從 LINE 讀官方帳號 ID（`basicId`）。有這個檔，首頁才顯示「LINE 訂閱」、設定頁才顯示「LINE 通知」 |

repo 是私人的，網頁不能直接讀 GitHub，所以這些都在部署時做好。routine 推新一期也會觸發部署。

`functions/` 會一起部署成 Cloudflare Pages Functions：`/line/webhook`（見 [docs/line.md](../docs/line.md)）、`/admin/api/*`（見 [docs/admin.md](../docs/admin.md)）。`robots.txt` 擋掉 `/admin`。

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

需要的 repo secrets：`CLOUDFLARE_API_TOKEN`（權限只有 Account → Cloudflare Pages → Edit，2027-11 到期要換）、`CLOUDFLARE_ACCOUNT_ID`；LINE 功能另外需要 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`；後台需要 `ACCESS_TEAM`、`ACCESS_AUD`（可加 `ADMIN_EMAILS`；寄信按鈕要 `MAIL_DISPATCH_TOKEN`）。這些在部署時寫進 Pages secrets。

### 手動上傳（自動部署壞掉時的備案）

1. Cloudflare → **Workers & Pages** → `fiveminute` 專案 → **Create deployment**。
2. 拖入本機建好的 `_site` 資料夾。注意：手動上傳不會包含 `functions/`，LINE webhook 和後台 API 會暫時失效，修好自動部署後再部署一次。
