# 日常操作、帳號與出錯處理

← 回到 [總覽](../README.md)

## 我想…要動哪裡

| 我想… | 怎麼做 |
|---|---|
| **改挑選標準、寫法、則數** | 改 [routine/prompt.txt](../routine/prompt.txt)，推上 main，隔天生效 |
| **加減追蹤的 Podcast（給 routine 讀）** | 改 [routine/sources.md](../routine/sources.md) 的「Podcast RSS」段落；推上去 data Action 會立刻重抓 |
| **加讀者可以勾的 Podcast／YouTube／球隊／主題** | 只改 [site/menu.json](../site/menu.json)（格式見 [site/README.md](../site/README.md)） |
| **新增或改名「每天精選」的區塊** | 三個地方一起改：`site/menu.json` 的 core（`tool/send_mail.js` 直接讀這裡）、`apps-script/Code.gs` 的 `SECTIONS`、`routine/prompt.txt` 第 3 節。區塊的 key 一旦有人訂閱就不要改 |
| **改網站的文字或樣式** | 改 `site/index.html`，推上去自動部署 |
| **改信件外觀** | 改 `tool/send_mail.js`（`assemble`、`NEUTRAL`、`masthead`）；登入連結信等在 `apps-script/Code.gs` 的 `note()`。見 [email.md](email.md) |
| **改 LINE 卡片** | 改 `lib/line_card.mjs` |
| **改 LINE 圖文選單** | 改 `tool/line_richmenu.py`（畫圖）和 `tool/line_richmenu.js`（按鈕動作），推上去自動上傳 |
| **寄一封測試信給自己** | GitHub → Actions → **mail** → Run workflow（`mode` 留 test，`issue` 可填 `issues/2026-11-10`）。有綁 LINE 的話也會推一張卡片 |
| **手動補寄今天的信** | 同上，`mode` 選 **live**。已寄過的人不會重複收到 |
| **看今天有沒有寄成功** | 後台 https://fiveminute.today/admin/ 的「今天」頁（流程圖：今天這期 → 寄給讀者、貼到社群，點方塊看每位讀者、每個平台） |
| **看誰訂閱了、看某人收到什麼** | 後台「訂閱者」頁；原始資料在 fiveminute.brief 雲端硬碟的試算表「早上五分鐘 訂閱者」 |
| **幫人退訂、恢復、寄登入連結** | 後台「訂閱者」→ 點那個人 |
| **讀者要求刪除資料（隱私權頁承諾 7 天內）** | 後台「訂閱者」→ 點那個人 →「刪除所有資料」（連同評分、想追、個人版） |
| **看讀者評分與意見** | 後台「讀者意見」頁有每期統計；全文在試算表「評分」分頁；「想追」分頁是讀者希望新增的項目 |
| **看今天 routine 跑得怎樣** | claude.ai → Code → Routines → 每日精選 v7 → 最近一次執行 |
| **重新部署網站** | Actions → **deploy site** → Run workflow |
| 新增或修改名詞解釋 | 改 [content/glossary.json](../content/glossary.json)（中英文都要寫，`slug` 上線後不要改），推上 main 就會重新部署。欄位見 [data.md](data.md) |
| 讓某個 Podcast 有節目頁 | 在 [content/podcasts.json](../content/podcasts.json) 補一筆節目簡介（`source` 要和 `site/menu.json` 一樣）；集數會自動從各期日報收集 |
| 改社群圖卡的樣子、版型輪替 | 改 [tool/social_card.js](../tool/social_card.js)（版面、配色在 `CSS`；輪替在 `variantOf`）。本機先看：`CHROME="Chrome 路徑" node tool/social_card.js 輸出資料夾 issues/日期 a`。規則見 [quality.md](quality.md) 第 36 條 |
| 改 Threads、Facebook 貼文的文字 | 改 [tool/threads.js](../tool/threads.js) 的 `threadsPost()`（兩邊共用同一段文字）。先看結果：Actions → threads → Run workflow，`action` 選 `preview` |
| 補發某一期到 Threads 或 Facebook | Actions → threads（或 facebook）→ Run workflow，`action` 選 `post`，`issue` 填 `issues/日期`。那一期發過就會跳過 |
| 改「整體觀察」怎麼寫 | 改 [routine/prompt.txt](../routine/prompt.txt) 第 3.4 節；檢查在 `tool/check_digest.js` |

**改了 `issues/*/sections.json` 會觸發正式寄信。** 不要隨手改舊期的 `sections.json` 並推上 main；要改信件外觀，改組信的程式（`send_mail.js`），不要改內容檔。

---

## 帳號、金鑰與設定位置

| 東西 | 位置 | 帳號 |
|---|---|---|
| GitHub repo | `Shawn0604/podcast-collection`（私人） | Shawn0604 |
| 每日 routine | claude.ai → Code → Routines「每日精選 v7」`trig_01SWDjN5zW9Jxp8MiEWVJ7sr`，台北 08:00 | Shawn 的 Claude |
| 測試 routine | `trig_01KXuvUKsoAtjTr32Z9Cx1Sj`（平常停用，用 `v7-test` 分支） | Shawn 的 Claude |
| 週複習 routine | `trig_01XcUUwtbjTuTw71mihKzngt`（暫停） | Shawn 的 Claude |
| Apps Script 專案「早上五分鐘」 | scriptId `1MJg79rGwnCoiehbW7ZVIFzboGwligxAJNd8FypndvMhbWtARwLl-cCoI` | fiveminute.brief |
| 訂閱者試算表 | fiveminute.brief 的雲端硬碟 | fiveminute.brief |
| Cloudflare Pages 專案 | `fiveminute` → https://fiveminute.today | Shawn 的 Cloudflare |
| LINE 官方帳號 | 早上五分鐘 `@208hbnot`；provider `fiveminute`（LINE Developers） | — |
| Cloudflare Zero Trust（後台登入） | 團隊 `fancy-mode-2c00.cloudflareaccess.com`，Free 方案；Access 應用程式保護 `/admin`，只放 shawn901011 | Shawn 的 Cloudflare |

**GitHub repo secrets**（Settings → Secrets and variables → Actions）

| Secret | 用途 | 誰用 |
|---|---|---|
| `GMAIL_USER`、`GMAIL_APP_PASSWORD` | fiveminute.brief 的 Gmail 應用程式密碼，寄信用 | mail.yml |
| `SEND_API_KEY` | 讀寫訂閱者名單的鑰匙；**和 Apps Script 指令碼屬性 `SEND_API_KEY` 相同** | mail.yml、site.yml（寫進 Cloudflare 給 LINE webhook） |
| `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | 部署網站；token 權限只有 Account → Cloudflare Pages → Edit，**約 2027-11 到期** | site.yml |
| `CF_ANALYTICS_TOKEN` | 讀網站流量（Cloudflare 帳戶權杖 fiveminute-analytics-read，權限只有 Account Analytics → Read，不會到期；2026-11-26 建立） | reach.yml（[reach.md](reach.md)） |
| `CLASPRC_JSON` | fiveminute.brief 的 clasp 登入檔，自動部署 Apps Script | apps-script.yml |
| `LINE_CHANNEL_SECRET` | 驗證 LINE 送來的訊息是真的 | site.yml → Cloudflare |
| `LINE_CHANNEL_ACCESS_TOKEN` | 推 LINE 訊息、回覆、設定圖文選單、後台讀推播用量 | mail.yml、site.yml、line-richmenu.yml、line-check.yml |
| `ACCESS_TEAM`、`ACCESS_AUD` | 後台 API 驗證 Cloudflare Access 簽章用（團隊網域、應用程式 AUD）；可另設 `ADMIN_EMAILS` | site.yml → Cloudflare |
| `MAIL_DISPATCH_TOKEN` | 後台「寄測試信」「補寄」按鈕觸發 mail.yml 用；fine-grained、只有這個 repo 的 Actions: Read and write（見 [admin.md](admin.md)） | site.yml → Cloudflare |
| `YOUTUBE_CLIENT_ID`、`YOUTUBE_CLIENT_SECRET`、`YOUTUBE_REFRESH_TOKEN` | YouTube Shorts 上傳（Google Cloud 專案的電腦版 OAuth 用戶端＋fiveminute.brief 授權的 refresh token；`node tool/youtube.js setup` 寫入，見 [youtube.md](youtube.md)） | short.yml |

**Cloudflare Pages secrets**（不用手動設）：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`、`ACCESS_TEAM`、`ACCESS_AUD`、`MAIL_DISPATCH_TOKEN`（有設才寫），site.yml 每次部署時從 GitHub secrets 寫入。

**Apps Script 指令碼屬性**：`SEND_API_KEY`（同上）、`GITHUB_TOKEN`（讀私人 repo，舊網頁版備援用，2027-11-07 到期）；`SHEET_ID`、`WEB_URL` 程式自己寫入。

---

## 出錯時會怎樣

| 狀況 | 系統會怎麼做 | 你會看到 |
|---|---|---|
| routine 08:40 前沒推出今天的 `sections.json` | 09:30 備援排程發現沒有檔案 | 收到「[失敗] 早上五分鐘」，訂閱者當天沒信 |
| GitHub 排程晚到，09:30 備援拖到隔天凌晨才跑 | 台北 09:25 前跑到的備援一律當成前一天那次，只記一行紀錄就結束（2026-12-02 凌晨 01:48 曾因此誤寄「找不到 12-02」） | 不會再誤寄失敗通知；前一天的信早已寄出 |
| `check_digest.js` 不通過 | routine 修正後重跑；修不好就刪掉出問題的幾則 | 信照常寄，則數可能少一點 |
| 寄給某位訂閱者失敗 | 跳過，繼續寄其他人；碰到 Gmail 每日上限就停 | 收到失敗清單；沒寄到的人下次重跑會補寄（用 `last_sent` 判斷） |
| LINE 推送失敗（例如超過每月額度） | 記下來，Email 照常寄 | 失敗通知裡列出哪些人的 LINE 沒推到 |
| GitHub Actions 整個掛掉 | 什麼都不會跑 | 看 https://www.githubstatus.com ；恢復後手動 Run workflow 補寄 |
| 網站部署成功但正式網址沒更新 | 曾發生過一次（Cloudflare 的問題） | site.yml 最後一步會列出最近部署；再部署一次通常就好 |
| 分享圖或 PDF 做不出來 | 跳過，網站照常部署 | 那一期用預設分享圖、沒有「下載 PDF」按鈕 |
| Threads 和 Facebook 同時發不出去，錯誤是 `API access blocked` | 信照常寄，錯誤寫進失敗通知 | Meta 應用程式被限制（2026-11-16 發生過：管理員帳號沒驗證）。照 [facebook.md](facebook.md) 的「出問題時」處理，恢復後手動補發 |
| 社群圖卡做不出來，或網站 6 分鐘內沒部署好 | Threads、Facebook 改發純文字貼文加連結預覽 | 貼文沒有圖；mail Action 紀錄寫「沒有社群圖卡，發純文字貼文」 |
| 當期社群圖卡沒有上線（網站部署失敗或太慢） | Threads、Facebook 發純文字貼文；Instagram 用備用圖 `/social-fallback.jpg` 發，文字是當期內容 | 失敗通知寫「Instagram：…已用備用圖發出」。不用補發；想換成當期圖卡就刪掉那則再用 facebook.yml `ig-post` |
| 三件事的純文字（`text.takeaways`）解析不像樣（不是 3 件、第 1 件是「今日重點」、留著「來源 →」） | **照發**：信照常寄；LINE、Telegram、Threads、Facebook、Instagram 和社群圖卡改用 summary.json 的三件事；也不完整就湊得到幾件放幾件，再不行只放當期標題 | 失敗通知寫「中文版三件事：…（貼文照發）」。不用補發；routine 的 check_digest 平常就會擋下格式不對的版本。2026-11-19 發生過：解析錯的貼文發出去、圖卡沒做成，才加了這幾層 |
| Threads 或 Facebook 的圖片貼文被拒絕 | 同一次執行改發純文字貼文 | 失敗通知寫「圖片貼文發不出去，已改發純文字」，原因在 mail Action 紀錄 |
| 某個平台一時出錯（網路、平台 500） | 30 秒後自動再試一次（發之前都會先查今天貼過沒有，不會重複） | 第二次也失敗才寫進失敗通知，再用手動 Action 補發 |
| Threads 權杖過期（每週更新連續失敗約 7 週） | 發不出去，信照常寄 | 失敗通知寫 Threads 的錯誤；照 [threads.md](threads.md)「第一次設定」第 4 步重新取得權杖，更新 secret `THREADS_TOKEN` 並刪掉 `state/threads_token.enc` |
| Facebook 粉專權杖失效（改密碼、移除應用程式、失去粉專角色） | 發不出去，信照常寄 | 失敗通知寫 Facebook 的錯誤；照 [facebook.md](facebook.md)「第一次設定」重新產生 `FB_USER_TOKEN` 再跑 `setup` |
| routine 沒寫「整體觀察」 | 圖卡照做，少那一塊 | `check_digest.js` 的 WARN；圖卡下方比較空 |
| 某人的個人版存不進去 | 照常寄信；他的 LINE「看我的全文」改連共用版 | 後台寄送紀錄的「個人版失敗」 |
| 後台寫「沒有權限」 | Cloudflare Access 或 `ACCESS_*` secret 沒設好 | 見 [admin.md](admin.md) 疑難排解 |
| Apps Script 授權失效（`invalid_grant`） | apps-script.yml 失敗 | 照 `.github/workflows/apps-script.yml` 開頭的步驟重新登入 clasp |

---

## 費用與上限

| 項目 | 費用 | 上限 |
|---|---|---|
| GitHub 私人 repo＋Actions | 免費 | 每月 2,000 分鐘，目前每天用不到 10 分鐘 |
| Claude 雲端排程 | 包含在 Claude 訂閱方案 | 每天約 10–15 分鐘 |
| Brevo 寄信（brief@fiveminute.today） | 免費 | 每天 300 封；超過自動改用 Gmail（下一列）。Email 讀者接近 250 人時改用 Amazon SES（每 1,000 封約 US$0.10） |
| Gmail SMTP（備用寄信） | 免費 | 一般 Gmail 帳號每天約 500 位收件人（Google 公布的上限，實際可能更嚴）；訂閱者變多要換 Resend、Amazon SES 等，只要改 `send_mail.js` 的 `send()` |
| Apps Script、試算表 | 免費 | 遠低於上限 |
| Cloudflare Pages（含 Function） | 免費 | Function 每天 10 萬次請求（登入號碼頁每 2.5 秒問一次，10 分鐘內約 240 次，遠低於上限） |
| Cloudflare Zero Trust（後台登入） | 免費（Free 方案，50 人內） | 綁了信用卡，只有超過 50 位登入者或開付費功能才會收費 |
| LINE 官方帳號 | 免費方案 | **每月推播 200 則**（台灣輕用量方案）。每天推給每位 LINE 讀者算 1 則，一個月約 22 則，**免費方案大約夠 9 位 LINE 讀者**；回覆訊息（加好友、按選單）不算。超過要升級付費方案 |

---

## 踩過的坑

- **Facebook 讀粉專最近的貼文要用 `/published_posts`**：`/feed` 還包含訪客貼文，權杖只有 `pages_read_engagement` 時會回錯誤 #10，訊息卻說缺的就是這個權限（2026-11-15）。
- **Meta 應用程式在開發模式發的 Facebook 貼文只有自己看得到**：要切到上線模式（填隱私政策網址、資料刪除說明網址、類別、圖示後發佈；發自己的粉專不用送審）。Threads 沒有這個限制。
- **Google Search Console 的網域資源，提交 sitemap 要填完整網址**（`https://fiveminute.today/sitemap.xml`），只填 `sitemap.xml` 會說位址無效。
- **TikTok 不能用自己的程式自動公開發文**：未審核的程式只能發成僅自己可見，審核又不接受只給自己帳號用的上傳工具（2026-11-15 查官方文件）。
- **YouTube 已經可以**：2026-11-02 起未審核的專案上傳不再鎖成私人，每天 100 支內不用稽核（[youtube.md](youtube.md)）。同意畫面要發布成正式版，測試版的 refresh token 7 天失效。
- **GitHub 排程常延遲 3 小時以上**，所以準時的事一律用 push 觸發，排程只當備援。
- **雲端排程的 WebFetch 只能打開搜尋結果裡出現過的網址**，其他網址會卡住逾時，所以 Podcast、YouTube 由 data Action 先抓好。
- **Google 會擋 fiveminute.brief 從無痕視窗登入**（「無法驗證帳戶屬於您本人」），要用平常已登入的瀏覽器。
- **瀏覽器同時登入多個 Google 帳號時，Apps Script 的網頁常打不開**，所以網站改成自己畫畫面、用 `fetch` 呼叫 Apps Script。
- **Gmail 會把同一個對話串裡重複的內容折成「•••」**：每封信尾加了一段看不見、每次不同的字；測試信主旨加時間，各自成一串。
- **Apps Script 讀不到 HTTP 標頭**，沒辦法驗證 LINE 簽章，所以 LINE webhook 放在 Cloudflare。
- **LINE 官方帳號預設開著「自動回應訊息」**，要到 LINE Official Account Manager → 回應設定 關掉，不然每則訊息都會多一則罐頭回覆。
- **Windows 上 bash heredoc 會把中文變亂碼**：寫中文的修改用檔案，再用 `python -X utf8` 執行。
- **Windows 上 Python 寫檔預設是 CRLF**：git 提交時會轉回 LF（`core.autocrlf`），但本機跑 `build_site.js` 會因為找不到 `<script>\nconst APP` 而失敗；寫檔時用 `newline='\n'`。
- **Cloudflare Pages 的「Restrict previews」只保護預覽網址**：正式的 `*.pages.dev` 要到 Zero Trust 編輯那個 Access 應用程式，把 Subdomain 的 `*` 拿掉、填 Path（見 [admin.md](admin.md)）。
- **讀者在網站上的動作要從頭想到尾**：每做一個畫面，先列出「讀者狀態（新、待確認、訂閱中、已取消、只用 LINE、Email＋LINE）× 從哪裡進來（信、LINE、網站、換裝置）」，每一種都走一次，包括成功訊息說的話是不是真的。同一件事（例如「接上 LINE」）在每個地方的步驟要一樣。


## 分時段寄送（亞洲／歐洲／美洲，2026-11-14）

讀者在哪裡，就在他當地的早上收到。試算表多兩欄：`tz`（網站偵測到的時區）、`wave`（空白＝亞洲、`europe`、`americas`）。

| 時段 | 什麼時候寄 | 誰觸發 |
|---|---|---|
| 亞洲（預設） | routine 推上 `sections.json` 就寄（台北上午 9 點前，英文版 9:30 前後）；台北 09:30 排程備援 | GitHub push |
| 歐洲 | 倫敦上午 8 點（台北約 16:00，夏令 15:00；2026-11-25 前是 7 點） | Apps Script `waveTick`（每小時）→ `functions/mail/wave.js` → `mail.yml`（wave=europe） |
| 美洲 | 紐約上午 7 點（台北約 20:00，夏令 19:00） | 同上（wave=americas） |
| 英文短影音（不是寄信） | 紐約上午 8 點（台北約 21:00，夏令 20:00） | 同一個 `waveTick` → `functions/mail/wave.js`（wave=short-en）→ `short.yml`（發 `issues/DATE/en`）。見 [shorts.md](shorts.md) |
| 傍晚那支中文短影音（不是寄信） | 台北 17 點起（網站有 `/v/日期/b/` 才觸發，到 20 點為止） | 同一個 `waveTick` → `functions/mail/wave.js`（wave=short-b）→ `short.yml`（發 `issues/DATE/b`）。見 [shorts-v6.md](shorts-v6.md)〈一天兩支〉 |
| 中文短版（不是寄信） | 台北一大早 3、4、5 點（昨天傍晚那支的精華 6、7、8）、9 點起（早上那支的精華 1），下午 3 點起：15、16、17 點精華 2、3、4，傍晚那支完整版發出後一小時精華 5（2026-12-06 起每支 4 段、一天 8 支）；網址上有那一段才觸發，沒有就下一小時再看、過了時段放棄；一小時一支 | 同一個 `waveTick` → `functions/mail/wave.js`（wave=clip、n=1–8）→ `clips.yml`。見 [shorts-v6.md](shorts-v6.md)〈一天兩支〉 |
| 節日祝福（和日報分開） | 每個人當地那一天的 0 點整；Facebook、Threads 在台北 0 點 | 節日前後每小時 `waveTick` → `functions/mail/wave.js`（wave=greeting）→ `greeting.yml`，程式等到 0 點才送。見 [email.md](email.md) |

- 訂閱時（Email、LINE 號碼）網站把瀏覽器時區送給 Apps Script，自動分到最近的時段；設定頁有「寄送時段」可以改，會顯示換算成讀者自己的時間。舊讀者沒有時區紀錄，打開設定頁時若偵測到在別的時段，會先選好並提示按「儲存」。
- 不用 GitHub 排程觸發歐洲、美洲：GitHub 排程常晚 3 小時。Apps Script 觸發器由 `apps-script.yml` 部署後呼叫 `ensureTriggers` 自動建立；`waveStatus`（帶 SEND_API_KEY）可以看觸發器在不在、今天觸發了沒、各時段幾位讀者。
- 當地 7–10 點之間只要還沒觸發就會補觸發；那個時段沒有讀者就不觸發。Telegram 只在亞洲時段貼一次。已寄過的人（last_sent）不會重複收到。
