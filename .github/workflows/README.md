# 自動化（GitHub Actions）

← 回到 [總覽](../../README.md)

所有 Action 都可以在 GitHub → **Actions** → 選左邊的名字 → **Run workflow** 手動執行。每個檔的開頭也有說明。

| Action | 檔案 | 什麼時候跑 | 做什麼 | 需要的 secrets |
|---|---|---|---|---|
| **data snapshot** | [data.yml](data.yml) | 每天台北 02:17、05:17；改到 `routine/sources.md`、`site/menu.json`、`tool/fetch_*.js`、`tool/data*.js` 時 | 抓 Podcast RSS、YouTube 頻道、NBA、FRED、SEC、台積電 ADR 溢價、新台幣匯率、台股休市日 → `data/latest/`、`state/follow_seen.json`，推回 main | — |
| **mail** | [mail.yml](mail.yml) | routine 推 `issues/*/sections.json`（中文）、`issues/*/en/sections.json`（舊的英文版）或 `issues/*/en-asia/sections.json`（英文亞洲版）到 main 時**立刻**；沒寄成由值班助理過了期限觸發補寄（2026-12-16 拿掉 09:30 備援排程）；歐洲、美洲時段由 Apps Script 經 `/mail/wave` 觸發；手動（預設 test） | `tool/send_mail.js`：依時段（wave）挑讀者、存個人版、經 Brevo 寄信（超過額度改用 Gmail）、推 LINE 卡片、貼 Telegram 中英文頻道（英文頻道有地區版時貼美洲版，在美洲時段那次）、寫寄送紀錄 | `BREVO_SMTP_USER`、`BREVO_SMTP_KEY`、`GMAIL_USER`、`GMAIL_APP_PASSWORD`、`SEND_API_KEY`、`LINE_CHANNEL_ACCESS_TOKEN`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH` |
| **greeting** | [greeting.yml](greeting.yml) | 節日前後由 Apps Script 的 `waveTick` 每小時觸發（`content/greetings.json` 的日期）；手動（`date`、`mode`：test 只寄給 ADMIN、dry 只印人數、live 正式送） | `tool/greeting.js`：每個人當地 0 點送節日祝福（Email、LINE），台北 0 點發 Facebook、Threads。見 [docs/email.md](../../docs/email.md) | 沿用 mail 的 |
| **markets** | [markets.yml](markets.yml) | 英文地區版（`issues/*/en-*/sections.json`）推上 main 時；手動 | `tool/refresh_markets.js`：把市場表換成 Yahoo Finance 當天的數字（routine 連不到 Yahoo），推回 main 後觸發 site.yml 重新部署 | 無（`GITHUB_TOKEN`） |
| **deploy site** | [site.yml](site.yml) | main 上的 `site/`、`issues/*/summary.json`、`issues/*/sections.json`、建站程式、`content/`（名詞解釋與節目簡介）、`functions/`、`lib/` 有改時；手動 | 分享圖 → PDF → 社群圖卡 → 靜態頁 → `/line.json` → 把 LINE 與後台金鑰寫進 Cloudflare → 部署到 Cloudflare Pages（含 `functions/`：LINE webhook、後台 API）→ 通知搜尋引擎（IndexNow）→ 列出最近部署 | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；LINE：`LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`SEND_API_KEY`；後台：`ACCESS_TEAM`、`ACCESS_AUD`（可加 `ADMIN_EMAILS`；寄信按鈕 `MAIL_DISPATCH_TOKEN`） |
| **deploy apps script** | [apps-script.yml](apps-script.yml) | main 上的 `apps-script/` 有改時；手動 | clasp 上傳 `Code.gs` 並更新正式部署（`/exec` 網址不變）；把 `BREVO_API_KEY`、`GOOGLE_CLIENT_ID`（有設才存）存進指令碼屬性；建立每小時的 waveTick 觸發器 | `CLASPRC_JSON`、`SEND_API_KEY`、`BREVO_API_KEY`、`GOOGLE_CLIENT_ID` |
| **facebook** | [facebook.yml](facebook.yml) | 手動（`action`：preview、post、setup、setup-morning（早晨日報粉專）、cancel-morning（取消早晨日報還沒發出的排程）、check，以及 Instagram 的 ig-preview、ig-post、ig-check） | 第一次設定粉專權杖（加密後推上 main；有連結 Instagram 就一起設定）；補貼一期或只看貼文內容；檢查權杖 | `THREADS_KEY`；setup 另需 `FB_APP_ID`、`FB_APP_SECRET`、`FB_USER_TOKEN` |
| **threads** | [threads.yml](threads.yml) | 每週二（更新權杖）；手動（`action`：refresh、post、preview） | 更新 Threads 長期權杖並把加密後的檔案推上 main；手動可補貼一期或只看貼文內容 | `THREADS_TOKEN`、`THREADS_KEY` |
| **interview** | [interview.yml](interview.yml) | 手動（`tag`：Release、`ep`：集數、`yt`：now／skip、`fb`：now／skip／排程時間） | `tool/interview.js publish`：下載 Release 的影片、縮圖、標題說明，發 YouTube 和 Facebook，記進 `state/interview.json` 推回 main。暫停中不發。見 [docs/interview.md](../../docs/interview.md) | 沿用 `YOUTUBE_*`、`THREADS_KEY`／`FB_PAGE_TOKEN`、`TELEGRAM_BOT_TOKEN`＋`TELEGRAM_OWNER_CHAT` |
| **reach** | [reach.yml](reach.yml) | 每天台北 06:07、12:07、18:07、23:30；手動（`dry`：只印出數字） | `tool/reach.js`：抓 Telegram 兩個頻道每則貼文的觀看數與頻道人數、LINE 好友數與送出則數、Threads／Facebook／Instagram 每則貼文的觀看數與追蹤人數、網站造訪與熱門頁面、來源，寫進試算表「曝光紀錄」給後台「曝光」分頁。見 [docs/reach.md](../../docs/reach.md) （2026-11-28 起另外記學習紀錄的快照 `data/learning/`，推回 main；2026-12-27 起每次都把剛發出影片的讚、留言、分享記進 `data/learning/early.json`）| `SEND_API_KEY`、`LINE_CHANNEL_ACCESS_TOKEN`、`THREADS_TOKEN`、`THREADS_KEY`（解開 `state/` 的 Threads、粉專權杖）、`FB_PAGE_TOKEN`（備援）、`CF_ANALYTICS_TOKEN`＋`CLOUDFLARE_ACCOUNT_ID`（網站流量）；`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH`（沒設用預設頻道） |
| **telegram** | [telegram.yml](telegram.yml) | 手動 | 補貼某一期到 Telegram（參數 `lang`：en＝英文頻道、zh＝中文頻道） | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH` |
| **health** | [health.yml](health.yml) | Claude 值班助理推 `notes/assistant/**`、週一週報推 `notes/weekly/**`、每週模仿檢討推 `notes/imitation/**` 到 main；手動 | 把值班助理的回報私訊到使用者的 Telegram（`tool/health_notify.js`）；手動 `chat-id` 找使用者的 chat id、`test` 送測試私訊。每小時的檢查本身在 `functions/health/tick.js`（Apps Script 準時呼叫） | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT` |
| **research** | [research.yml](research.yml) | 每週一台北 00:00；手動 | 週一週報的資料：`tool/fetch_shorts.js`（觀察名單 YouTube 頻道的 Shorts 觀看次數、我們自己的短影音數字）→ `data/research/shorts.json`；`tool/weekly_data.js`（訂閱、曝光、讀者意見、社群留言）→ `data/research/weekly.json`；推回 main，給 Claude 的「週一週報」10:00 寫報告 | `SEND_API_KEY`、`THREADS_TOKEN`、`THREADS_KEY`、`FB_PAGE_TOKEN` |
| **preview** | [preview.yml](preview.yml) | 推到 `growth/**` 分支（成長計畫的網站改動，雲端的 Claude 推的） | 部署分支預覽站 `https://growth-<編號小寫>.fiveminute.pages.dev/`（不含後台、沒有金鑰），私訊網址；正式站不受影響。見 [docs/growth-system.md](../../docs/growth-system.md) | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT` |
| **plan** | [plan.yml](plan.yml) | 後台〈研究員〉按「開始執行」「不做」「我做完了」（`POST /admin/api/plan`）；手動 | `tool/plan_action.js` 改計畫狀態（寫稿類順便改 playbook），推回 main，觸發 site.yml 讓後台更新；網站類叫醒 Claude 值班助理 routine（`mode: growth-task`）；私訊結果與下一步。見 [docs/growth-system.md](../../docs/growth-system.md) | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT`、`CLAUDE_ASSISTANT_TOKEN` |
| **project** | [project.yml](project.yml) | 後台〈總覽 › 日曆〉或 Telegram 卡片的按鈕；每天墨爾本 9 點後由 [health/tick.js](../../functions/health/tick.js) 觸發（`tick`）；`research/projects.json` 推上 main；手動 | `tool/project_run.js`：改 `research/projects.json` 或 `content/greetings.json`，推回 main，觸發 site.yml，再傳 Telegram 卡片、寄測試信給自己、叫醒雲端 Claude 做到期的步驟（`mode: project`）；沒存進去也會講 | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT`、`CLAUDE_ASSISTANT_TOKEN`、`SEND_API_KEY` |
| **photos** | [photos.yml](photos.yml) | 雲端 Claude 把 `photos.json` 推到 `photos/` 開頭的分支 | `tool/photos.js` 抓 Unsplash、Pexels 的照片，推回同一個分支給它看 | 無（`GITHUB_TOKEN`） |
| **fix** | [fix.yml](fix.yml) | Claude 值班助理推到 `assistant/**` 分支；使用者在 Telegram 按「✅ 合併」「❌ 不要」「↩️ 撤回」（webhook 觸發）；手動 | `tool/fix_branch.js`：只改說明文件、寫稿說明、內容檢查（120 行內）且檢查全過 → 自動合併上線、私訊附撤回；其他 → 私訊合併／不要按鈕；改到期數、狀態檔、資料 → 不合併。含工作流程檔的合併交給 Claude 值班助理（`mode: merge`）。見 [docs/admin.md](../../docs/admin.md)〈值班助理〉 | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT`、`CLAUDE_ASSISTANT_TOKEN` |
| **approve** | [approve.yml](approve.yml) | 使用者在 Telegram 週報建議下按「✅ 同意」「❌ 不要」（webhook 觸發）；手動 | `tool/approve_rule.js`：只改那一條規則的狀態，推回 main，私訊結果 | `TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT` |
| **clips** | [clips.yml](clips.yml) | Apps Script `waveTick`：一大早 3、4、5 點（昨天傍晚那支的精華 6、7、8）、9 點起（早上那支的精華 1），下午 3 點起：15、16、17 點精華 2、3、4，傍晚那支完整版發出後一小時精華 5（2026-12-06 起每支 4 段）（網址上有那一段才觸發）（經 `functions/mail/wave.js` wave=clip）；手動（`n`＝第幾支、`date`） | 發當天中文短影音的短版（`tool/short_post.js clip 1..8`：1–4 早上那支、5–8 傍晚那支 `issues/日期/b`）到 Facebook、Instagram、YouTube；沒有短版就跳過（[docs/shorts-v6.md](../../docs/shorts-v6.md)〈開頭輪流試與短版〉） |
| **thumb** | [thumb.yml](thumb.yml) | 手動（`date`） | 把那天已經發出去的 FB 主影片、精華換成問題型封面（`tool/fb_thumb.js`，2026-12-12） | 沿用 `THREADS_KEY`、`FB_PAGE_TOKEN` |
| **stories** | [stories.yml](stories.yml) | 手動（`mode` list／clean／who、`hours`） | 查 FB 跟著 Reel 自動冒出來的限時動態（`tool/fb_stories.js`，2026-12-13）；API 刪不掉，見待驗證 45 | 沿用 `THREADS_KEY`、`FB_PAGE_TOKEN` |
| **long** | [long.yml](long.yml) | 手動（`date`） | 把 Release `long-日期` 的深度解說長版發到 FB（`tool/post_long.js`，2026-12-13） | 沿用 `THREADS_KEY`、`FB_PAGE_TOKEN` |
| **watch** | [watch.yml](watch.yml) | 每 3 小時，另加台北 07:05；台北 18:03、19:00 以後由 Apps Script 的 filmTick 各叫一次（傳 YouTube、補留言，2026-12-30）；推 `notes/watch/*.md` 時；手動（`video`：指定影片 ID 重做、`dry`） | `tool/watch.js`：追蹤頻道（硅谷101、滢洁投資圈）有新片就請 Gemini 看完做筆記；雲端排程「供應鏈研究」查證、寫成文章推上來時（`notes/watch/*.md`）把全文私訊到 Telegram，`state/watch.json`、`notes/watch/` 推回 main；最後檢查該上線的上了沒，還沒有就觸發 site.yml。見 [docs/watch.md](../../docs/watch.md) | `GEMINI_API_KEY`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_OWNER_CHAT` |
| **morning video** | [morning_video.yml](morning_video.yml) | 手動（`action`：list、cancel），沒有排程 | `tool/morning_video.js`：列出或取消「早晨日報」還沒發出的排程，不寫回 repo（2026-12-30） | 沿用 `THREADS_KEY` |
| **morning youtube** | [morning_youtube.yml](morning_youtube.yml) | 手動（`action`：link、save），由 `node tool/morning_youtube.js listen` 自動叫 | 「早晨日報」YouTube 頻道的第一次授權：寄授權連結給自己、把權杖加密存成 `state/morning_youtube.enc` 推回 main（2026-12-30）。平常發片在 watch.yml | 沿用 `YOUTUBE_CLIENT_ID`、`YOUTUBE_CLIENT_SECRET`、`THREADS_KEY`、`GMAIL_USER`、`GMAIL_APP_PASSWORD`；`MORNING_YT_CODE` 是一次性的授權碼，listen 會寫 |
| **film** | [film.yml](film.yml) | 推 `notes/watch/film/*/` 時；每 6 小時（沒有要做的幾秒結束）；手動 | 供應鏈動畫：配音（微軟免費男聲，連不上就重試）→ `tool/film.js` 輸出 → Release `film-影片ID-指紋` → 寫 `ready.json` 推回 main → 觸發 watch.yml 排進「早晨日報」（2026-12-30） | 沒有 |
| **english** | [english.yml](english.yml) | 每天墨爾本 00:23、02:23、04:23 各試一次，今天換過就跳過（GitHub 半夜常晚幾小時，提早排才趕得上起床）；手動（`fb`：`影片ID:1`／`:-1`／`:0`，老闆 App 按喜歡、不對味時由後台觸發） | `tool/english.js`：從 data/english/listen.json 的片單換今天這支短聽力（不用 AI），再用 Gemini 從長節目挑 3 支放在「想聽久一點」；`tool/english_notes.js` 維持兩週份：挑出最值得聽的 1 分鐘，出全英文的題目和說法；`tool/must_know.js` 把供應鏈文章濃縮成「不得不知道」（`data/must_know.json`）。結果在 `state/english.json` 和片單，推回 main；〈總覽〉的〈英文〉顯示。`only` 填 `notes` 或 `notes 影片ID`＝只整理 | `GEMINI_API_KEY` |
| **boss mail** | [boss_mail.yml](boss_mail.yml) | 每天墨爾本 9:00 寄（Apps Script 的 bossTick 先叫，等到 9:00 整；GitHub 排程只當備援，一天只寄一封）；手動 | 每天早上的信「昨天的成績」（昨天的觀看和追蹤、澳幣匯率、要處理的事、今天的英文、76 人的比賽），只寄給 Shawn 自己（`tool/boss_mail.mjs`），和訂閱者的日報無關 | `GMAIL_USER`、`GMAIL_APP_PASSWORD`、`CAREER_KEY`、`SEND_API_KEY` |
| **short** | [short.yml](short.yml) | routine 推了新的 `issues/*/short.json`（今天那一期才發）或 `issues/*/en/short.json`、`issues/*/b/short.json`（傍晚那支，2026-12-03 起；都只產生影片）；Apps Script 紐約早上 8 點觸發英文版發文、台北 17 點起觸發傍晚那支發文（`scheduled=yes`）；手動（`action`：build、post、check；`issue` 可填 `example`、`example-en`） | 每日短影音：檢查稿子 → 語音（中文 Gemini、英文 Kokoro）＋畫面合成 MP4 → 放上 Pages 專案 fiveminute-shorts → 貼到 Threads、Facebook、Instagram Reels、Telegram（中文版中文頻道、英文版英文頻道）。見 [docs/shorts.md](../../docs/shorts.md) | `GEMINI_API_KEY`；沿用 `CLOUDFLARE_*`、`THREADS_*`、`TELEGRAM_*`、`SEND_API_KEY` |
| **line rich menu** | [line-richmenu.yml](line-richmenu.yml) | `tool/line_richmenu.*` 有改時；手動 | 畫中英文兩個圖文選單、上傳；中文設成預設，英文由 `lib/line_menu.mjs` 個別接給英文讀者 | `LINE_CHANNEL_ACCESS_TOKEN` |
| **line check** | [line-check.yml](line-check.yml) | LINE 卡片的程式有改時（任何分支）；手動 | 把每天推的卡片送 LINE 驗證 API 檢查格式，不發訊息 | `LINE_CHANNEL_ACCESS_TOKEN` |
| **docs** | [docs.yml](docs.yml) | main 上的文件、`apps-script/Code.gs`、`functions/`、`site/index.html`、`tool/`、`research/experiments.json` 有改時；每週一台北 10:00；手動 | 推上來時跑 `node tool/check_docs.js`（文件對程式碼）、`node tool/check_experiments.js`（實驗結果只能由程式寫）、程式語法檢查、`node tool/test_code_gs.js`（Apps Script 流程測試）、`node tool/test_instagram.js`；每週一和手動時另外跑 `node tool/check_api.js`（對正式站做 55 項唯讀檢查） | 不需要 |

## mail 的手動參數

| 參數 | 值 | 說明 |
|---|---|---|
| `mode` | `test`（預設） | 只寄給 ADMIN，主旨加「[測試 HH:MM]」，不回寫 `last_sent` |
| | `live` | 寄給所有今天還沒寄過的訂閱者 |
| `issue` | 例如 `issues/2026-11-10` | 指定某一期（live 只接受今天這期）；留空＝今天 |
| `lang` | `zh`（預設）、`en` | test 模式寄哪個語言 |
| `wave` | `asia`（預設）、`europe`、`americas` | live 模式寄哪個時段的讀者 |

## 注意

- **GitHub 的排程常延遲 3 小時以上**（整點附近更嚴重），所以準時的事都靠 push 觸發，排程只當備援。data.yml 排在 02:17、05:17 兩次也是這個原因。
- 有 `push:` 觸發的工作流程都要寫 `branches`：沒寫的話推 tag（建 Release）也會觸發，而且 `paths` 對 tag 不算（2026-12-12 data.yml 因 interview-ep01 失敗）
- **改了任何 `issues/*/sections.json` 並推上 main，就會觸發正式寄信**（只是今天已經寄過的人不會重複收到）。改舊期內容要特別小心。
- data.yml 和 routine 都會推到 main，推之前要先 `git pull --rebase`。
- 沒設 LINE secrets 時，site.yml 會跳過 LINE 的步驟，網站不顯示 LINE 選項；mail.yml 不推 LINE。
- GitHub Actions 本身故障時（https://www.githubstatus.com ），排程和 push 觸發都不會跑，恢復後手動 Run workflow 補上。
