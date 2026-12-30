# 早上五分鐘 FiveMinute Daily：每日市場與科技精選

每天早上送出一份「早上五分鐘」（週一到週六是日報，週日是一週回顧）：從新聞、官方數據和 Podcast 中只挑真正重要的幾則（沒有固定則數，最多 12 則），每則寫出發生什麼、為什麼重要，以及**對讀者的影響**。核心理念是「少一點資訊，多一點理解」。讀者可以用 **Email、LINE 或 Telegram** 訂閱，**中文、英文兩種版本**（英文版叫 FiveMinute Daily，2026-11-26 起分**亞洲、歐洲、美洲三個地區版**，各自以當地為主），並依所在地區在**當地早上**收到。Email 和 LINE 會照讀者勾選的區塊、追蹤的 Podcast／YouTube／球隊編排，兩邊內容一樣。

| | |
|---|---|
| 網站 | https://fiveminute.today（中文）、https://fiveminute.today/en/（英文）：訂閱、登入、每期網頁版與 PDF、往期內容 |
| 後台 | https://fiveminute.today/admin/ （Cloudflare Access 保護，只有管理者進得去，見 [docs/admin.md](docs/admin.md)） |
| 寄件人 | 早上五分鐘 `brief@fiveminute.today`（Brevo 代寄；讀者回信轉到 fiveminute.brief@gmail.com） |
| LINE 官方帳號 | 早上五分鐘 `@208hbnot`（中英文都有，讀者傳 English／中文 切換） |
| Telegram 頻道 | 中文 [@fiveminute_daily_zh](https://t.me/fiveminute_daily_zh)、英文 [@fiveminute_daily](https://t.me/fiveminute_daily) |
| Threads | [@fiveminute.brief](https://www.threads.com/@fiveminute.brief)（每期自動發一則圖卡貼文） |
| Facebook 粉專 | [早上五分鐘](https://www.facebook.com/profile.php?id=61596278114949)（每天短影音；圖卡貼文 2026-12-28 起停發） |
| Instagram | [@fiveminute.brief](https://www.instagram.com/fiveminute.brief/)（每期自動發一則圖卡貼文） |
| 搜尋 | Google Search Console、Bing Webmaster Tools 已驗證網域並提交 `sitemap.xml`；名詞解釋 `/learn/`、Podcast 摘要 `/podcasts/` |
| 管理者 | shawn901011@gmail.com（測試信、失敗通知、後台、Cloudflare、GitHub） |

這個 repo 是整個系統的中樞：每天撰稿的規則、來源清單、抓資料的程式、信件與網站的程式碼、LINE 機器人、後台，以及每一期的成品都在這裡。改了程式推上 `main`，GitHub Actions 會自動部署到各個地方。

> 最後更新：2026-12-28（日曆會自己提案、日期到了叫醒雲端 Claude 做，見「[後台](docs/admin.md)」〈日曆〉）
>
> 2026-12-27（後台〈研究員〉、每支影片剛發出時的讚、留言、分享，見「[學習紀錄](docs/learning.md)」〈研究員〉；每一版改了什麼看最下面的版本歷史）
>
> 2026-11-28（AI 助理團隊：值班助理、學習紀錄、成長研究、週一週報；寫稿實驗自動跑；後台分成 5 大類，見「[AI 助理團隊](#ai-助理團隊2026-11-2728)」「[後台](#後台admin)」）

---

## 說明文件

| 文件 | 內容 |
|---|---|
| [docs/operations.md](docs/operations.md) | **日常操作**：我想改 X 要動哪裡、帳號與金鑰、出錯時會怎樣、費用與上限、踩過的坑、**分時段寄送** |
| [docs/api.md](docs/api.md) | **API 參考**：每個介面怎麼呼叫、參數怎麼給、會回什麼（Apps Script 40 個 API、Cloudflare 端點、後台 API、靜態 JSON），附呼叫範例與驗證方式 |
| [docs/data.md](docs/data.md) | **資料**：試算表每個分頁與欄位、Apps Script 的暫存與屬性、repo 裡的資料檔格式、瀏覽器儲存、金鑰放在哪裡 |
| [docs/quality.md](docs/quality.md) | **品質準則**：不退步清單（目前 55 條）與每次改動的流程。改任何東西前先讀 |
| [docs/admin.md](docs/admin.md) | **後台**：5 大類（今天、成長、讀者、助理、設定）每一頁的內容、寄信按鈕、值班助理、Cloudflare Access |
| [routine/README.md](routine/README.md) | **內容產生**：Claude 雲端排程、每期產出的檔案、撰稿規則、推送前檢查 |
| [docs/email.md](docs/email.md) | **信件**：一封信怎麼組成、外觀、寄信流程、測試信 |
| [docs/line.md](docs/line.md) | **LINE**：兩步訂閱／登入（加好友＋6 位數號碼）、每天的卡片、圖文選單、指令 |
| [docs/facebook.md](docs/facebook.md) | **Facebook 粉專**：每期自動發一則、不會到期的粉專權杖、第一次設定 |
| [docs/threads.md](docs/threads.md) | **Threads**：每期自動發一則、權杖每週自動更新、第一次設定 |
| [docs/growth.md](docs/growth.md) | **增加曝光與訂閱**：各管道的計畫與順序、訂閱來源怎麼記、連結要帶什麼標記 |
| [docs/growth-system.md](docs/growth-system.md) | **成長研究與分工**：值班助理、學習紀錄、成長研究、週一週報各管什麼；成績單與瓶頸、計畫的三種類型、寫稿實驗自動跑與守門、按「開始執行」之後會發生什麼 |
| [docs/weekly.md](docs/weekly.md) | **週一週報**：每週一的資料（research.yml）、routine 的順序、Telegram 上的各段 |
| [docs/experiments.md](docs/experiments.md) | **自動實驗**（2026-12-05）：每天兩支一支 A 一支 B、每晚自動決定、自動套用、下一個自動開始；參考 YouTube 標題縮圖 A/B、Google Ads 自動套用、OPRO |
| [docs/learning.md](docs/learning.md) | **學習紀錄**：每天的觀看快照、發出後 24 小時／3 天觀看、playbook 規則的證據、調整週期 |
| [docs/reach.md](docs/reach.md) | **曝光數字**：每天抓各平台的觀看數與追蹤人數，後台〈成果〉與〈受眾〉（原「曝光」分頁）；還沒接上的平台要開什麼權限 |
| [docs/google.md](docs/google.md) | **Google 帳號訂閱／登入**：按一下完成訂閱並登入；第一次設定、哪些瀏覽器不顯示 |
| [docs/instagram.md](docs/instagram.md) | **Instagram**：每期自動發一則圖片貼文、沿用粉專權杖、第一次設定 |
| [docs/shorts-v6.md](docs/shorts-v6.md) | **短影音 v6（2026-12-02 起，中文每天）**：仿晶思的動畫解說做法、元素欄位、發布前自我檢查；傍晚獨立短片的立體字卡規格（12/25 起） |
| [docs/shorts.md](docs/shorts.md) | **每日短影音**：稿子格式與寫稿原則、Gemini 語音與額度、自動發到 Threads／Facebook／Instagram Reels／Telegram |
| [docs/telegram.md](docs/telegram.md) | **Telegram**：中英文兩個頻道、每期貼一則並置頂、bot 設定 |
| [docs/english.md](docs/english.md) | **英文版**：三個地區版（亞洲、歐洲、美洲）怎麼寫、怎麼寄、網站怎麼顯示；舊的翻譯版；英文網站（和中文同一份程式）、換語言 |
| [site/README.md](site/README.md) | **網站**：各頁面、網站怎麼認得讀者、個人版、每期靜態頁、PDF、推薦朋友、品牌配色 |
| [apps-script/README.md](apps-script/README.md) | **訂閱者資料**：Apps Script API、試算表欄位與分頁、歡迎信 |
| [functions/README.md](functions/README.md) | **Cloudflare Pages Functions**：LINE webhook、後台 API、分時段寄送、一鍵退訂、舊網址轉址 |
| [tool/README.md](tool/README.md) | **工具程式**：`tool/` 每支程式在做什麼、誰執行 |
| [.github/workflows/README.md](.github/workflows/README.md) | **自動化**：每個 GitHub Action 的觸發條件、參數、需要的金鑰 |
| [research/benchmarks/](research/benchmarks/) | 和成熟日報的比較研究（首輪、每日簡報型、多語多通路） |
| [docs/v6-README.md](docs/v6-README.md) | 舊版（v6 PDF 研究報告）的說明，保留參考 |

### 文件怎麼驗證

文件寫的東西有程式在檢查，不是憑記憶寫的。改了程式或文件之後跑這三個：

| 指令 | 檢查什麼 | 會不會動到正式資料 |
|---|---|---|
| `node tool/check_docs.js` | 文件對程式碼：每個 API 和參數、試算表欄位、Functions、後台路徑、工具、Action 都有寫；文件之間的連結點得到 | 不連網路 |
| `node tool/check_api.js` | 文件對線上：實際呼叫正式站 58 項，確認回應欄位、錯誤訊息、權限、狀態碼和文件一致 | 只讀，不寄信、不改資料 |
| `node tool/test_code_gs.js` | 用假的試算表跑 Apps Script 的訂閱、LINE、分時段等流程 | 不連網路 |

[docs.yml](.github/workflows/docs.yml) 在推上 `main` 後自動跑第一個和第三個（外加所有程式的語法檢查），每週一自動跑第二個；沒過會寄信通知。

推上去之前也可以先擋：每個 clone 跑一次 `git config core.hooksPath .githooks`，之後每次 `git push` 都會先跑 docs.yml 的離線檢查（[tool/pre_push.js](tool/pre_push.js)），沒過就不推；只推 `issues/` 這類 docs.yml 不看的檔案時直接放行。[CLAUDE.md](CLAUDE.md) 叫 Claude（本機 session、雲端排程）開工前先跑這一行，新 clone 不用再手動設。

---

## 系統總覽

```mermaid
flowchart LR
    subgraph SRC["外部來源"]
        RSS["Podcast RSS／YouTube／NBA"]
        FRED["FRED／SEC"]
        WEB["新聞、官方網站"]
    end
    subgraph GH["GitHub：Shawn0604/podcast-collection"]
        DA["data Action"]
        DL["data/latest/"]
        ISS["issues/DATE/<br/>sections.json＋en-asia／en-europe／en-americas"]
        MK["markets Action<br/>市場表換成 Yahoo 當天數字"]
        MAIL["mail Action<br/>send_mail.js"]
        SITE["site Action<br/>build_site／build_pdf"]
    end
    R["Claude 雲端排程<br/>每天台北 08:00、15:00、18:00"]
    YH["Yahoo Finance"]
    subgraph GO["Google（fiveminute.brief）"]
        AS["Apps Script API<br/>＋每小時 waveTick"]
        SH[("試算表：訂閱者、評分、想追、個人版、<br/>寄送紀錄、社群紀錄、曝光紀錄、後台紀錄")]
    end
    BR["Brevo<br/>brief@fiveminute.today"]
    subgraph CF["Cloudflare"]
        WWW["網站 fiveminute.today<br/>（中文 / 英文 /en/）"]
        FN["Functions：/line/webhook、/mail/wave、<br/>/u（一鍵退訂）、/admin/api"]
        ER["Email Routing<br/>brief@ → Gmail"]
    end
    LINE["LINE 官方帳號"]
    TG["Telegram 頻道（中／英）"]
    SOC["Threads、Facebook 粉專、Instagram"]
    RCH["reach Action<br/>每天 23:30 抓觀看數"]
    CFA["Cloudflare Web Analytics"]
    U(["讀者"])

    RSS & FRED --> DA --> DL --> R
    WEB --> R
    R -->|"中文 08:40、英文亞洲 09:20、歐洲 15:50、美洲 19:50 前推送"| ISS
    ISS --> MAIL & SITE & MK
    YH --> MK -->|"推回 sections.json"| ISS
    YH -->|"寄信前再換一次"| MAIL
    MAIL <-->|"名單、個人版、已寄、紀錄"| AS <--> SH
    MAIL -->|"Email（超過額度改用 Gmail）"| BR --> U
    MAIL -->|"卡片（看我的全文＝個人版）"| LINE --> U
    MAIL --> TG --> U
    SITE -->|"社群圖卡 social.png"| WWW
    MAIL -->|"寄完信後貼圖卡"| SOC --> U
    SOC & TG & LINE -->|"觀看數、追蹤人數"| RCH
    CFA -->|"網站造訪、來源"| RCH -->|"曝光紀錄"| AS
    AS -->|"倫敦早上 8 點、紐約早上 7 點"| FN -->|"觸發 wave=europe／americas"| MAIL
    SITE --> WWW
    U -->|"訂閱、登入、改設定"| WWW -->|"fetch API"| AS
    U -->|"加好友、傳號碼、按選單"| LINE --> FN --> AS
    U -->|"回信"| ER
```

| 角色 | 負責 | 為什麼是它 |
|---|---|---|
| **GitHub Actions** | 凌晨抓資料；寄信、推 LINE、貼 Telegram、存個人版；部署網站、Apps Script、LINE 選單 | 免費；push 觸發幾乎不延遲 |
| **Claude 雲端排程（routine）** | 搜尋新聞、挑選、寫摘要與「對你的影響」：一天三次，08:00 寫中文版和英文亞洲版、14:00 寫英文歐洲版和傍晚短影音、18:00 寫英文美洲版。另外兩個 routine：值班助理（異常時叫醒）、週一週報（每週一 10:00，含成長研究；見「AI 助理團隊」） | 只有它能上網研究、判斷、寫作 |
| **Google Apps Script** | 試算表 API（訂閱者、個人版、登入號碼、後台資料）、歡迎信、每小時觸發歐美時段 | 免費、能存試算表；觸發器準時（GitHub 排程常晚 3 小時） |
| **Cloudflare** | 網站與網域 fiveminute.today、Functions、後台登入保護（Access）、收信轉寄（Email Routing）、網站流量統計（Web Analytics，不放 Cookie） | 免費、快；網域也在這裡 |
| **Brevo** | 用 `brief@fiveminute.today` 寄所有讀者信（SMTP 寄日報、API 寄歡迎信） | 自己的網域、寄件驗證（DKIM／SPF／DMARC 通過）；免費每天 300 封，超過自動改用 Gmail |
| **LINE Messaging API** | LINE 讀者每天的卡片、中英文圖文選單、6 位數登入 | 很多讀者不太看 Email |
| **Telegram Bot API** | 中英文頻道每天貼一則並置頂 | 海外讀者常用，不需要留任何資料 |
| **Threads API、Facebook Graph API** | 每期在 Threads、Facebook 粉專、Instagram 各發一則圖卡貼文和一支短影音（短影音中英文都有）；每天讀回每則貼文的觀看數（後台「曝光」） | 讓還沒訂閱的人看到；自己的程式發自己的帳號，不用送審；全自動、不需要經營互動 |

---

## 每天發生什麼事

```mermaid
sequenceDiagram
    autonumber
    participant GA as GitHub Actions
    participant R as Claude routine
    participant G as GitHub main
    participant AS as Apps Script
    participant U as 讀者
    Note over GA: 02:17、05:17（GitHub 排程常延遲，跑兩次）
    GA->>G: data/latest/（FRED、SEC、media.json、follow.json）
    Note over R: 台北 08:00
    R->>G: 08:40 前推中文版 issues/DATE/（通過 check_digest.js）
    G->>GA: mail.yml（亞洲時段）
    GA->>U: Telegram 中文頻道貼文
    loop 亞洲時段的每位讀者
        GA->>AS: 存他的個人版
        GA->>U: Email／LINE（照勾選、照語言）
    end
    GA->>U: Threads、Facebook 粉專、Instagram 貼圖卡（寄完信後；等網站部署好，最多 6 分鐘）
    R->>G: 09:20 前推英文亞洲版 issues/DATE/en-asia/（通過 check_digest_en.js --region asia）
    G->>GA: mail.yml：寄亞洲時段的英文讀者；markets.yml：市場表換成 Yahoo 當天數字
    Note over R: 台北 15:00、18:00
    R->>G: 英文歐洲版 en-europe/（15:50 前）、英文美洲版 en-americas/（19:50 前）＋英文短影音
    Note over AS: 每小時 waveTick
    AS->>GA: 倫敦早上 8 點 → wave=europe（經 /mail/wave）
    AS->>GA: 紐約早上 7 點 → wave=americas（Telegram 英文頻道貼美洲版）
    Note over GA: 每次都回寫 last_sent，不會重複寄；沒寄成由值班助理每小時檢查、補寄
```

每天都出刊：週一到週六是日報，週日寄一週回顧。網站在每次推送後自動更新（每期靜態頁、PDF、分享圖、社群圖卡，以及名詞解釋頁的最新數字與節目頁的新集數）。

---

## AI 助理團隊（2026-11-27～28）

使用者 2026-11-27：電腦不一定在身邊，要有助理定期檢查後台，能修的自己修、不能修的用 Telegram 跟我討論；接著要研究員告訴我哪些同類型的短影片做得好、成長分析、讀者之聲。2026-11-28 說了核心：**靠 AI 讓這個產品曝光好、追蹤高、訂閱高，隨時間不斷迭代，而且真的對讀者有幫助**。

### 誰負責什麼

每一個問題只有一個角色負責，不互相改對方的東西（完整的分工見 [docs/growth-system.md](docs/growth-system.md)）：

| 角色 | 回答的問題 | 什麼時候 | 會動什麼 | 在哪裡看 |
|---|---|---|---|---|
| **值班助理** | 系統正常嗎（寄信、社群、短影音、部署） | 每小時（Apps Script `healthTick` → `/health/tick`）；每天早上一份日報 | 只修壞掉的：補寄、重發社群、重跑短影音、重新部署；修不了就叫醒 Claude（routine `trig_01GEgQ6qALM1MsurYRZZUJKs`），程式修法先放分支 | Telegram 私訊、後台〈助理〉 |
| **學習紀錄** | 短影音、貼文的寫法有沒有效（證據） | 每天記觀看快照（reach.yml）、每週一整理 | `routine/playbook-shorts.md` 每條規則的證據欄；不改狀態 | 後台〈助理〉、Telegram 🧪 |
| **成長研究** | 怎麼讓更多人看到、追蹤、訂閱、留下來 | 每週一 10:00（週一週報裡） | `research/growth-plan.json`（計畫與結果）、`research/peers.json`（成熟產品）；寫稿規則的狀態只經過 `tool/plan_action.js` 改 | 後台〈洞察報告 → 研究〉、Telegram 🔎 |
| **週一週報** | 這週發生什麼 | 每週一 10:00（routine `trig_01XiH2x42WJB5ZpZzi9HmiYd`） | 把學習紀錄、讀者之聲、成長研究合成一則；看未來 4–8 週，最多提 2 個專案（`research/projects.json`），等使用者按「可以做」 | Telegram 私訊 |

原本的「短影音研究員」「成長分析師」在 11/28 併進成長研究。

### 每週一的循環

```mermaid
flowchart LR
    A["00:00 research.yml<br/>YouTube 短片與頻道訂閱數、<br/>這週的訂閱／曝光／評分"] --> B["10:00 週一週報 routine<br/>1 學習紀錄 2 讀者之聲 3 成長研究"]
    B --> C["成績單＋卡在哪一步<br/>summary.json"]
    B --> D["收實驗結果<br/>plan_action close"]
    B --> E["提最多 3 項計畫<br/>至少 2 項處理瓶頸"]
    E -->|"寫稿類"| F["auto_experiment.js<br/>一次一個，自動開始"]
    E -->|"網站類、你做類"| G["後台按「開始執行」<br/>plan.yml"]
    F & G --> H["每天量 14 天<br/>守門：好評、退訂"]
    H --> D
```

研究每週固定回答四件事：**成績單**（曝光、追蹤、訂閱、有幫助，和上週比）→ **卡在哪一步**（看到 → 進站 → 訂閱 → 留下來，最弱的一步是瓶頸）→ **正在試什麼** → **學到什麼**。成熟的同類型產品（Morning Brew、1440、Finimize、志祺七七、數字台灣等 12 個，每月重查）只當計畫的依據。

### 計畫的三種類型

| 類型 | 誰開始 | 開始之後 |
|---|---|---|
| 寫稿（標題寫法、選題） | **自動**（使用者 11/28 同意）：沒有寫稿實驗在跑、而且至少 5 支短影音量到發出後 24 小時，`tool/auto_experiment.js` 開始排隊中效果最高的一項 | 那條規則在 playbook 變「測試中」，隔天起寫短影音照做；14 天後有效→採用、沒差→不採用、變差→改回去。後台可以隨時按「停止，改回去」 |
| 網站（落地頁、訂閱流程） | 你在後台按「▶ 開始執行」 | 雲端的 Claude 在 `growth/編號` 分支改；`preview.yml` 部署預覽站 `https://growth-<編號>.fiveminute.pages.dev/` 並私訊網址；你在 Claude 的對話說「合併」才上線 |
| 你做（平台後台的設定） | 你在後台按「▶ 開始執行」 | Telegram 私訊步驟；做完按「✓ 我做完了」 |

**守門**：好評比例掉到 70% 以下或退訂變多，實驗就停，曝光和訂閱數字再好也停（讀者覺得沒幫助就不算進步）。按鈕走 `POST /admin/api/plan` → plan.yml，處理完會主動重新部署，約 3 分鐘後台更新。

### Telegram 私訊（值班助理 bot）

- **九個按鈕**（三欄三列、可以收起來）：📊 狀況（最上面是需要你做的事）、📋 日報、📈 數據（這週成長、從看到訂閱）、🎬 短影音（最新一支、標題寫法）、🔎 研究（成績單、瓶頸、正在試）、💬 留言、🧪 學習（進度條）、📅 週報、❓ 說明
- **每天早上的日報**：今天 10 項的狀態、寄送、社群、助理做了什麼、訂閱、評分、曝光，附「打開後台」按鈕
- **助理頭像**：和後台助手同一隻招財貓（2026-12-24 起；之前是原創扁平插畫的女助理）
- **直接打字問它**（2026-12-01）：「今天有問題嗎」「英文版為什麼沒寄」「幫我把字幕放大」。它先回現在的狀況，再叫醒 Claude 去查、能修的直接修，約 3–6 分鐘私訊結果；一天最多 30 次（和寫日報共用 Claude 用量）。見 docs/admin.md〈直接問助理〉
- **異常時先處理再通知**：交給 Claude 時只安靜地說一聲，處理完的結果才響

### AI 永遠不做的事

不寄信給讀者、不替使用者發文或回留言、不改已寄出的期數、不動任何金鑰；網站程式一定先放分支，使用者說「合併」才上線。計畫和報告只有加總後的數字，沒有讀者 Email 或名字。

### 檔案

| 檔案 | 內容 |
|---|---|
| [routine/assistant-prompt.txt](routine/assistant-prompt.txt)、[functions/health/](functions/health/)、[tool/health_notify.js](tool/health_notify.js) | 值班助理：每小時檢查與自動修復、叫醒 Claude、Telegram 私訊與日報 |
| [routine/monday-report-prompt.txt](routine/monday-report-prompt.txt) | 週一週報的流程（學習紀錄 → 讀者之聲 → 成長研究 → 自動開始寫稿實驗） |
| [routine/growth-prompt.txt](routine/growth-prompt.txt)、[routine/growth-task-prompt.txt](routine/growth-task-prompt.txt) | 成長研究；網站類計畫交給雲端 Claude 時的做法 |
| [routine/learning-prompt.txt](routine/learning-prompt.txt)、[routine/playbook-shorts.md](routine/playbook-shorts.md)、[tool/learning.js](tool/learning.js) | 學習紀錄；學到的寫稿規則（每天寫短影音前會讀）；觀看快照與 24 小時／3 天觀看 |
| [research/growth-plan.json](research/growth-plan.json)、[research/peers.json](research/peers.json)、`research/growth/` | 計畫與結果、成熟產品、每週的成長研究（`summary.json` 給後台和 Telegram，`auto.json` 是上次自動開始的結果） |
| [tool/plan_action.js](tool/plan_action.js)、[tool/auto_experiment.js](tool/auto_experiment.js) | 開始執行、停止、我做完了、結束；寫稿實驗自動開始 |
| [research/projects.json](research/projects.json)、[tool/calendar.js](tool/calendar.js)、[tool/project_action.js](tool/project_action.js)、[tool/project_run.js](tool/project_run.js)、[lib/project_cards.mjs](lib/project_cards.mjs)、[.github/workflows/project.yml](.github/workflows/project.yml) | 後台〈日曆〉的專案和提案、資料整理、按鈕；每天看輪到誰、Telegram 卡片、叫醒 Claude |
| [routine/project-prompt.txt](routine/project-prompt.txt)、[tool/photos.js](tool/photos.js)、[tool/greeting_image.js](tool/greeting_image.js)、[.github/workflows/photos.yml](.github/workflows/photos.yml) | 雲端 Claude 做日曆專案的步驟：找照片、做賀圖、寫信 |
| [.github/workflows/plan.yml](.github/workflows/plan.yml)、[.github/workflows/preview.yml](.github/workflows/preview.yml)、[.github/workflows/research.yml](.github/workflows/research.yml)、[.github/workflows/health.yml](.github/workflows/health.yml) | 按鈕、網站改動預覽、每週一的資料、私訊 |
| [lib/bot_views.mjs](lib/bot_views.mjs)、[lib/assistant_chat.mjs](lib/assistant_chat.mjs)、[functions/telegram/](functions/telegram/) | Telegram 九個按鈕的內容、AI 助理（直接打字問）與 webhook |

---

## 英文地區版（2026-11-25）

英文版 FiveMinute Daily 從「中文版的翻譯」改成**亞洲、歐洲、美洲三個地區版**，各自以當地為主、在當地早上寫好寄出。中文版不變（一份、以台灣為主）。2026-11-26 起由 routine 每天寫三版。

### 為什麼改

- 自己找上門的陌生讀者都在英語系國家，而且全部訂英文版、用預設區塊（使用者 2026-11-25）。
- 原本的英文版是中文版的翻譯：以台灣為主、時間寫台北時間、有中文來源和中文 Podcast；歐美讀者醒來時，「台股今天可能回吐」這種預測其實已經發生。
- 市場數字表來自 FRED，常晚好幾天（11/25 那期用的是 11/17–11/20 的資料，中文版也一樣）。

### 使用者的決定（2026-11-25）

| 問題 | 決定 |
|---|---|
| 英文版要分什麼 | 依地區分三版，各自以當地為主；全球大事各版共用 |
| 和大媒體比有沒有優勢 | 不用管，先做 |
| 亞洲版寫什麼 | 亞洲經濟、台日韓中股市、半導體 |
| 寫法 | 字不要太多、讀起來不吃力、要有溫度（樣稿從 535 字改到 338 字） |
| 歐洲時段 | 從倫敦 07:00 延到 08:00 |
| 網站顯示哪一版 | 依瀏覽者的時區，抓不到就美洲版 |
| Telegram 英文頻道 | 貼美洲版 |
| 英文短影音 | 從美洲版挑故事 |
| 中文版市場表 | 一樣換成當天的數字 |

### 三個地區版

| | 亞洲版 | 歐洲版 | 美洲版 |
|---|---|---|---|
| 資料夾 | `issues/DATE/en-asia/` | `issues/DATE/en-europe/` | `issues/DATE/en-americas/` |
| 內容 | 亞洲經濟（日、中、韓、台、澳央行與數據）、台日韓中股市、台積電與半導體 | 歐洲央行、英國央行、歐洲與英國的經濟數據、歐洲股市與大公司 | Fed、美國經濟數據、美股、美國大公司與財報 |
| 區塊標題（macro／tw） | Asia economy／Asia markets & chips | Europe economy／Europe markets & companies | US economy／US markets & companies |
| routine 寫稿（台北） | 08:00 那次，中文版之後 | 15:00 那次 | 18:00 那次 |
| 推送期限（台北） | 09:20 | 15:50（英國夏令 14:50） | 19:50（美國夏令 18:50） |
| 寄出 | 推上就寄（亞洲時段） | 倫敦 08:00（Apps Script waveTick） | 紐約 07:00（waveTick），同時貼 Telegram 英文頻道 |
| 時間寫法 | Taipei time | London time | ET |
| 網頁 | `/en/issues/DATE/asia/` | `/en/issues/DATE/europe/` | `/en/issues/DATE/americas/`（也是 `/en/issues/DATE/` 的預設版） |
| 市場表（8 列） | 台灣、日本、韓國、中國、香港＋美股兩列＋美元兌日圓 | 英、德、法＋S&P 500＋日本、台灣＋歐元、油價 | 美股三列＋德、英＋日本＋美國 10 年利率、油價 |

- 區塊 key 和中文版一樣，讀者原本的勾選照舊；英文設定頁的區塊名稱改成通用的（Markets & companies）。
- 全球大事：先寫好的那一版放了，後面的版本沿用同一則（同樣的連結），有新發展才重寫。
- 只用英文來源；亞洲的事找 Focus Taiwan、Nikkei Asia、Korea Herald、SCMP 等；Podcast 只挑英文節目。

### 寫法（品質準則第 43 條，`check_digest_en.js --region` 自動檢查）

- 開頭一句問候（Good morning. 加一句今天大概怎麼了，30 字內）
- 三件事每件 25 字內；每則標題 10 字內、摘要 2 句 35 字內、What it means for you 1 句 20 字內
- 句子平均 15 字左右，一句最多一個數字；口語（you、縮寫）；不用 surge／plummet、In short、It's not X, it's Y、amid、破折號
- 全信 350 字以內（不含市場表）；超過 420 字、少了問候、少了 What it means for you、有中文、連結沒記在 sources.json 都不准推
- 寫稿前已經收盤的市場寫成結果，不寫「可能」

### 每天怎麼跑

```mermaid
sequenceDiagram
    autonumber
    participant R as Claude routine（一天三次）
    participant G as GitHub main
    participant MK as markets.yml
    participant M as mail.yml
    participant AS as Apps Script waveTick
    participant U as 讀者
    Note over R: 台北 08:00
    R->>G: 中文版 issues/DATE/（08:40 前）
    G->>M: 寄亞洲時段中文讀者
    G->>MK: 市場表換成 Yahoo 當天數字，推回去、重新部署網站
    R->>G: 英文亞洲版 en-asia/（09:20 前）
    G->>M: 寄亞洲時段英文讀者
    R->>G: 中文短影音 short.json
    Note over R: 台北 15:00
    R->>G: 英文歐洲版 en-europe/（15:50 前）
    G->>MK: 換市場表
    AS->>M: 倫敦 08:00 → wave=europe（中英文歐洲讀者）
    Note over R: 台北 18:00
    R->>G: 英文美洲版 en-americas/（19:50 前）＋英文短影音 en/short.json
    G->>MK: 換市場表
    AS->>M: 紐約 07:00 → wave=americas（美洲讀者＋Telegram 英文頻道貼美洲版）
    AS->>U: 紐約 08:00 英文短影音發到 Threads、Facebook、Instagram、Telegram
    Note over M: 每次寄信前再把市場表換成寄出當下的數字
```

- **一個 routine 跑三次**：「早上五分鐘（GitHub）」的排程是 `0 0,7,10 * * *`（UTC），`routine/prompt.txt` 開頭依台北時間決定這次寫哪一版。已經推過的版本絕對不重做（推上 main 就會寄出）。
- **英國夏令時間**（3 月底到 10 月底）倫敦 08:00＝台北 15:00，排程要改成 `0 0,6,10 * * *`，10 月底改回來（已排提醒：2027-03-20）。
- **某一版沒推成**：寄信程式依序改寄其他英文版（自己地區 → 舊的 en/ → 其他地區，`send_mail.js` 的 `enCandidates`），照寄並通知管理者，讀者不會收不到。

### 市場數字：改用 Yahoo Finance 當天的數字

雲端排程的對外連線連不到 Yahoo Finance（2026-11-25 實測），所以分兩段：

1. routine 先放 FRED 的表（中文版 `markets_table.js`、地區版先放 `markets_table.js --en`），推上 main。
2. GitHub Actions 連得到 Yahoo：`markets.yml` 一看到 sections.json 推上來，就用 `tool/refresh_markets.js` 換成當天的數字（中文版用 `markets_table.js --yahoo`，同樣 7 列；地區版用 `markets_world.js`，8 列），推回 main 並重新部署網站；`send_mail.js` 寄信前再換一次，讀者收到的是寄出當下的數字。還在交易中的市場標「盤中」／so far today。

### 網站、後台、其他通路

| 地方 | 做了什麼 |
|---|---|
| 網站 | 每個地區版有自己的網頁；`/en/issues/DATE/` 依瀏覽者時區轉到他那一區（抓不到就美洲版），頁面上有 Asia · Europe · Americas 切換（帶 `?r=1` 不再自動轉）。英文 PDF、分享圖用美洲版。英文首頁、常見問題、關於、編輯原則頁、設定頁的語言說明都改成「三個地區版」，不再說是翻譯。搜尋用標題改成 Asia／Europe／US Market Brief |
| 信件與 LINE | 英文讀者收自己時段的那一版；「Read on the web」連到那一版的網頁 |
| 歡迎信 | 新的英文讀者附他那一區最近一期 |
| 後台「今天」 | 英文版方塊分成亞洲版、歐洲版、美洲版三個對象（看 `/en/latest.json`、`/en/archive.json` 的 `regions`）；歐洲寄信時段改成倫敦 8–10 點；排程卡寫三次 |
| Telegram 英文頻道 | 貼美洲版（美洲那一波沒有讀者也照樣觸發，為了貼文） |
| 英文短影音 | 18:00 那次從美洲版挑一件事寫，紐約 08:00 發（品質準則第 41 條） |

### 改了哪些檔案

| 檔案 | 改動 |
|---|---|
| `routine/prompt.txt` | 開頭依時間決定這次做什麼、不重做已推過的版本；第 6.5 節改寫成地區版；第 6.7 節英文短影音改從美洲版挑 |
| `tool/markets_world.js`（新） | 地區版市場表（Yahoo Finance，8 列，依市場分組並標出收盤或盤中） |
| `tool/refresh_markets.js`（新）、`.github/workflows/markets.yml`（新） | 推上來後換成 Yahoo 的數字、推回去、重新部署網站 |
| `tool/markets_table.js` | 加 `--yahoo`：同樣 7 列改用 Yahoo；盤中標示 |
| `tool/en_edition.js`（新） | 英文版用哪個資料夾、預設版、地區版網址 |
| `tool/send_mail.js` | 每個時段寄對應的地區版（含補位）、寄前換市場表、Telegram 英文頻道貼美洲版、網頁連結到地區版 |
| `tool/check_digest_en.js` | 加 `--region`：檢查寫法（問候、字數、句長、數字、禁用字、sources.json） |
| `tool/build_site.js`、`tool/build_pdf.js`、`tool/og_image.py`、`site/index.html` | 地區版網頁、依時區轉頁、切換列、英文文案 |
| `apps-script/Code.gs` | 歐洲時段倫敦 08:00；美洲那一波一定觸發；歡迎信用讀者那一區；英文區塊名稱 |
| `site/admin/index.html`、`functions/admin/api/[[path]].js` | 後台英文版三個對象、歐洲時段、排程卡 |
| `site/menu.json` | 英文區塊名稱與說明改成依地區 |
| `tool/check_short.js` | 數字查證也讀 `en-*/` |
| `tool/check_layout.js` | 也檢查地區版網頁 |
| `docs/quality.md` 等 | 品質準則第 5、13、23、41 條修改，第 43 條新增；english.md、shorts.md、data.md、admin.md、operations.md、routine/README.md、tool 與 workflows 的 README |

### 怎麼驗證過的

- `node tool/test_code_gs.js` 全部通過，新增「倫敦 7 點不寄、8 點寄一次」的測試
- `node tool/check_docs.js` 通過；11/25 那期的 `check_digest.js`、`check_digest_en.js` 照常通過
- 用樣稿做的地區版跑 `check_digest_en.js --region americas` 通過；`refresh_markets.js` 實際把中文、英文、地區版的表都換成 Yahoo 的數字
- 寄信選版：模擬「只有舊 en/」「只有美洲版」「亞洲＋美洲版」三種情況，各時段都拿到正確的一版
- 網站：用樣稿建整站與 30 份 PDF，瀏覽器實測台北時區會轉到亞洲版、`?r=1` 不轉、切換列手機寬度正常；`check_layout.js --quick`（123 個頁面狀態、WebKit 375px、深淺色）嚴重問題 0 個
- `markets.yml` 手動跑過一次成功

### 已知限制

- Claude 建立的排程拿不到 GitHub 權限（沒有 repo、沒有 add_repo），也不能改從網頁建立的排程；排程時間只能由使用者在 claude.ai 改。
- 雲端排程連不到 Yahoo Finance，所以 routine 推上來的市場表一定是 FRED 的，要靠 `markets.yml` 換掉；`markets.yml` 失敗時網站上會留著 FRED 的表（寄信前那次照樣會換）。
- 單期網頁用刊物版面，不顯示信件開頭的問候句。
- 舊的英文期數（11/25 以前）仍是翻譯版，保留在 `/en/issues/DATE/`。

完整說明見 [docs/english.md](docs/english.md)；寫稿樣稿與規則草稿在 handoff 資料夾 `英文國際版樣稿_2026-11-25/`。

---

## 讀者怎麼訂閱

首頁**只有一個訂閱的地方**（最上面），三種方式，中英文網站都一樣。每種方式下面有一句說明收到什麼。**訂閱後才挑內容**：先收到「每日精選」全部，完成訂閱會直接打開設定頁。

| 方式 | 流程 | 收到什麼 |
|---|---|---|
| **Email** | 輸入 Email 就完成，馬上收到歡迎信（附最新一期），信末有設定頁連結 | 每天一封信，照勾選與語言編排；可以 👍／👎 評分；一鍵退訂 |
| **LINE** | 1 加好友（電腦掃 QR code，手機按按鈕）→ 2 傳畫面上的 6 位數號碼 → 打開設定頁。英文網站拿的號碼＝英文版 | 每天一張卡片：今日重點（3 件事）＋「閱讀我的全文」（和 Email 一樣）＋PDF |
| **Telegram** | 加入頻道（中文或英文） | 大家同一份每日精選，不能自選 |

- **寄送時段**：訂閱時網站偵測時區，自動分到亞洲（台北上午 9 點前）、歐洲（倫敦上午 8 點）、美洲（紐約上午 7 點）。設定頁可以改，會顯示換算成讀者自己的時間。
- **語言**：設定頁的「語言」卡片可以換；LINE 傳 English／中文 也能換。Email、LINE、選單、回覆都跟著換。
- **Email 和 LINE 都要**：Email 讀者在設定頁綁 LINE；LINE 讀者在設定頁加上 Email，確認後合併成一份。

### 網站怎麼認得讀者（登入）

沒有密碼。點信裡的「修改訂閱設定」、LINE 選單「我的設定」，或網站右上角「登入」（LINE：傳 6 位數號碼；Email：寄登入連結），這個瀏覽器就記得他：右上角顯示他的名字和頭像、首頁變成個人首頁、每一期網頁自動顯示他的個人版。「在這台裝置登出」只會讓瀏覽器忘記，不會取消訂閱。

### 網站的語言切換

每一頁右上角都有切換（中文網站「🌐 EN」、英文網站「中文」），連到同一頁的另一種語言；瀏覽器語言不同時會提示一次。中英文網站是**同一份** `site/index.html`，外觀與流程永遠一樣。

---

## 讓更多人找到（搜尋與社群）

目標是「免費、不需要經營互動、設定一次之後自己持續運作」。2026-11-15 起有下面這些管道。

### 搜尋：長青頁

每日新聞頁很難帶來搜尋流量（新聞關鍵字被大媒體佔滿、隔天就過期），所以另外做了兩類不會過期、每天自己更新的頁面。由 [tool/seo_pages.js](tool/seo_pages.js) 在部署時產生，中英文各一份（英文在 `/en/` 底下），都寫進 `sitemap.xml`，頁尾有入口。

| 頁面 | 網址 | 內容 | 資料來源 |
|---|---|---|---|
| 名詞解釋 | `/learn/`、`/learn/<slug>/` | 14 個財經名詞的白話解釋（CPI、殖利率、殖利率倒掛、Fed、FOMC、非農就業、VIX、費半、EPS、基點與一碼、鷹派鴿派、軟著陸、資本支出、國安基金）；有對應數據的詞放「最新數字」（附資料日與來源）；列出近期提到這個詞的日報 | [content/glossary.json](content/glossary.json)、`data/latest/`、各期 `sections.json` |
| Podcast 摘要 | `/podcasts/`、`/podcasts/<slug>/` | 一個節目一頁，列出日報介紹過的集數、中文摘要、建議收聽段落；每天隨新一期增加 | [content/podcasts.json](content/podcasts.json)、各期 `sections.json` |

- 節目頁是「一個節目一頁」而不是「一集一頁」：日報的 Podcast 摘要只有兩句、依節目介紹寫，拆成單集頁內容太薄。
- 摘要裡有沒查證說法的集數不放；沒有介紹過任何一集的節目不會有頁面。
- 名詞內容依一般財經知識撰寫，沒有逐條查證來源。
- 要新增名詞或節目簡介，改 `content/` 底下的檔案（中英文都要寫），推上 main 就會重新部署。欄位格式見 [docs/data.md](docs/data.md)。

**搜尋引擎**：Google Search Console（網域資源，用 Cloudflare 的 DNS TXT 記錄驗證）與 Bing Webmaster Tools（從 Search Console 匯入）都已提交 `https://fiveminute.today/sitemap.xml`。收錄與成效在這兩個後台看；SEO 通常要兩三個月才看得出效果。

### 社群：每期自動發文

[tool/send_mail.js](tool/send_mail.js)（mail Action）在亞洲時段的正式寄送裡，**寄完信之後**自動發到下面三個地方。同一期不會重複發（發之前先讀最近的貼文）；失敗會寫進通知信，不會擋住寄信。

| 管道 | 帳號 | 發什麼 | 權杖 | 說明 |
|---|---|---|---|---|
| Threads | @fiveminute.brief | 圖卡＋文字（當期標題、今日重點、全文連結），標記 AI 生成內容 | 60 天到期；[threads.yml](.github/workflows/threads.yml) 每週二自動更新，加密存在 `state/threads_token.enc` | [docs/threads.md](docs/threads.md) |
| Facebook 粉專 | 早上五分鐘 | 圖卡＋文字（同上） | 粉專權杖沒有到期日，加密存在 `state/facebook_token.enc` | [docs/facebook.md](docs/facebook.md) |
| Instagram | @fiveminute.brief | 圖卡（JPEG）＋今日重點與主題標籤；不放單期連結（說明文字的網址不能點） | 沿用粉專權杖，沒有到期日 | [docs/instagram.md](docs/instagram.md) |

- 兩邊共用一個 Meta 應用程式「FiveMinute Daily」，已切到上線模式（不需要送審；開發模式發的 Facebook 貼文只有自己看得到）。
- 只發中文版（一個通路一種語言）。Telegram 頻道（中文、英文各一）也在同一次寄送裡貼，見 [docs/telegram.md](docs/telegram.md)。

#### 無論如何都要發文（2026-11-19）

出問題時**用替代內容照發，再寫進失敗通知**，不會整個不發（使用者 2026-11-19）。起因：當天 routine 把三件事的純文字寫成新格式（多一行「今日重點」、編號用全形空白、句尾「來源 →」），圖卡沒做成、Instagram 沒發，Threads、Facebook、Telegram、LINE 卡片的第 1 件變成「今日重點」、第 3 件不見。

| 出問題的地方 | 現在的做法 |
|---|---|
| 三件事格式不對 | 所有通路共用 [tool/takeaways.js](tool/takeaways.js) 寬鬆解析；不像樣就依序改用 `summary.json` 的三件事 → 湊得到幾件放幾件 → 只放當期標題。routine 的 `check_digest` 平常就擋下格式不對的版本 |
| 社群圖卡 | 同樣的替代內容；只有 1～2 件也照做圖卡 |
| 當期圖卡沒上線（網站部署失敗或太慢） | Threads、Facebook 發純文字加連結預覽；Instagram 用備用圖 [`/social-fallback.jpg`](https://fiveminute.today/social-fallback.jpg)，文字照樣是當期內容 |
| 平台一時出錯 | Telegram、Threads、Facebook、Instagram 各自 30 秒後重試一次（發之前都先查今天貼過沒有，不會重複） |
| 手動補發 | threads.yml、facebook.yml、telegram.yml 用同一套替代內容 |

還是發不出去的只有平台本身擋下來（權杖失效、帳號被限制、超過額度）和當天沒有內容；會寫進失敗通知，照 [docs/operations.md](docs/operations.md) 的故障表處理。測試：`node tool/test_takeaways.js`、`node tool/test_instagram.js`。

### 社群圖卡

> 社群圖文 2026-12-28 起全部停發（Threads、Instagram 12/12，Facebook 12/28），圖卡也不再做（使用者 2026-12-27），程式留著；恢復任何一個平台（`site/admin/rules.js`）部署時會自動再做。

Facebook、Threads、TikTok 共用同一套版面，由 [tool/social_card.js](tool/social_card.js) 在部署時產生（Chrome 截圖），最近 3 期：

| 檔案 | 尺寸 | 用途 |
|---|---|---|
| `/issues/<日期>/social.png` | 1080×1350 | Facebook、Threads 貼文（自動） |
| `/issues/<日期>/social-story.png` | 1080×1920 | TikTok、限時動態（手動下載上傳；上下右留給平台介面） |
| `/issues/<日期>/social.jpg` | 1080×1350 | Instagram（只收 JPEG，從 social.png 轉） |
| `/social-fallback.jpg` | 1080×1350 | Instagram 備用圖：不含日期的品牌圖，當期圖卡沒上線時用（`node tool/social_card.js --brand site/social-fallback.jpg` 重做） |

固定六層，由上到下：

1. 刊頭：標誌、早上五分鐘、日期
2. 小標：今日重點（週日是本週重點）
3. 當期標題（全圖最大的字）
4. 三件事：編號＋事實（粗體）＋說明（淡色）。取自 `sections.json` 的 `text.takeaways`（解析不出 3 件就用 `summary.json`，見上一節），分號前是事實、分號後是說明
5. 整體觀察：一句話把三件事串起來。取自 `sections.json` 的 `observation`（撰稿規則第 3.4 節），沒有就不放
6. 頁尾：「每天早上五分鐘，掌握真正重要的資訊」＋ fiveminute.today

設計規則（[docs/quality.md](docs/quality.md) 第 36 條）：只用墨綠、白、萊姆三色，萊姆只放在墨綠底上；不用漸層、陰影、插圖，只靠字級、粗細、細線分層；字體是思源黑體加 Bricolage Grotesque；內容長就整體縮小（最多到八成），換行落在標點後。

三個版型依日期**三天一循環**（同一天永遠是同一個版型）：

| 版型 | 樣子 |
|---|---|
| A 深綠滿版 | 整張墨綠底、白字、萊姆編號 |
| B 淺底報紙 | 米白底、墨綠刊頭與觀察框 |
| C 上綠下白 | 上半墨綠放標題，下半白底放三件事 |

本機預覽：`CHROME="Chrome 路徑" node tool/social_card.js <輸出資料夾> issues/2026-11-15 a`。

### 看得到的成效：曝光數字（2026-11-26）

後台「曝光」分頁（2026-12-03 起叫〈成果〉，觀眾與追蹤人數搬到〈受眾〉）每天自動抓各平台每則貼文的觀看數、追蹤人數，和網站造訪、新訂閱放在一起看（[docs/reach.md](docs/reach.md)）。第一次的數字（最近 7 到 14 天）：

- **社群貼文觀看 10,749 次 → 網站造訪約 560 次 → 新訂閱 10 位**
- **短影音每則平均 372 次，圖文只有 10 次**。曝光幾乎都來自 Facebook 短影音（每則平均約 1,400 次，11/22 那支 8,490 次）；Instagram 短影音約 78 次；Threads 反而是圖文比較多人看（約 37 次）；Telegram 每則 1–2 次
- 網站訪客的外部來源以 **Facebook** 最多（約 190 次造訪），其次 Instagram、Threads、Google 各約 10 次；直接開啟（書籤、Email、App 內連結）約 500 次

### 其他管道

| 管道 | 狀態 |
|---|---|
| 分享與轉寄 | 信件最上面「朋友轉寄給你的？免費訂閱」、信尾與每期網頁的分享按鈕，連結都帶分享者的推薦碼（2026-11-26，見 [docs/growth.md](docs/growth.md)） |
| RSS 訂閱源 | `/rss.xml`、`/en/rss.xml`（2026-11-26） |
| Telegram 頻道目錄（TGStat） | 中英文頻道都已提交（2026-11-15） |
| 電子報目錄（InboxReads） | 英文版已提交，等審核（2026-11-15） |
| 方格子 | 帳號「早上五分鐘」已建立；沒有發文 API，不做每週貼文 |
| TikTok | **不做自動發文**：官方規定未經審核的程式只能發成僅自己可見，而審核明文不接受只給自己帳號用的上傳工具。直式圖每期都有，要發就手動上傳 |
| YouTube Shorts | 每天的中英文短影音自動上傳到 [@fiveminutetoday](https://www.youtube.com/@fiveminutetoday)（2026-12-02 上線；YouTube 11/02 起不用審核，見 [docs/youtube.md](docs/youtube.md)） |

所有對外帳號都用 `fiveminute.brief@gmail.com` 註冊。

---

## 每一則長什麼樣子

```
新聞｜Bloomberg（via swissinfo）｜約 3 分鐘閱讀
美國 2 年公債利率一天升到 4.74%                      ← 標題（自己寫的中文，可點）
美國 2 年公債利率 11/10 升到 4.74%，是 2025 年 4 月以來最大漲幅
對你的影響：美元可能偏強，要換美元或匯款回台灣的人匯率較有利   ← 新聞類每則一行
〔閱讀原文 →〕
```

每期開頭的區塊叫「**今日重點**」（週日是「本週重點」；2026-11-15 前叫「今天要記住的 3 件事」），固定 3 件，每件是「事實；所以呢」。Podcast 改寫「建議收聽：18:00 起在談資料中心」。「對你的影響」不能給買賣建議（`check_digest.js` 會擋）。撰稿規則見 [routine/prompt.txt](routine/prompt.txt) 與 [docs/quality.md](docs/quality.md)。

---

## 後台（/admin）

2026-12-03 起照 Facebook 商業套件排（v8.27，使用者：「我需要你做的是學習 FB 整個後台，我覺得現在的後台還是很亂」「影片成績這種才更值得放首頁」）。頁首只留品牌、更新時間、深淺色；頁面放在**左邊的選單**（桌機固定在左邊；1000px 以下收進左上角 ☰）；網址還是各頁自己的，舊書籤打得開。2026-12-23 起和〈總覽〉合併成一個後台，最上面切換（[docs/admin.md](docs/admin.md)）。11/28 的「5 大類＋小分頁」由這個選單取代。

| 類別 | 頁面 | 看什麼、做什麼 |
|---|---|---|
| （最上面） | 首頁 | 打開後台的第一頁：今天正常嗎（一句結論＋每一項的狀態點）、待辦事項（失敗項目、需要留意、有平台沒發出去的影片）、最近 7 天成績（影片觀看、新追蹤、每千人追蹤、新訂閱，和前 7 天比＋走勢線）、最近 8 支影片、讀者 |
| **內容** | 影片 | 每支影片發出去了沒、成績、曝光（v8.26，仿 FB 的成果、規劃工具、熱門內容）：成績總表（表現好／一般／偏低／沒被推送／累積中）、數字卡＋每天走勢、週曆（縮圖、各平台觀看，少發的平台標 ✗）、最多人看的 10 支；點影片看各平台細節 |
| | 運作流程：出片流程 | 一支影片從抓資料到看成績的七步：每步做什麼、檢查什麼、沒過怎麼辦；今天這批幾點發哪一支；現在還檢查不到的（v8.63） |
| | 運作流程：策略 | 現在的策略（怎麼做、為什麼、目前成績、哪天決定）、同時在試的、以前每一段時期的做法和成績、為什麼換、已經停掉的 |
| | 運作流程：整個專案（原〈運作方式〉） | 整個系統怎麼運作的說明（流程圖、每個自動工作的時間） |
| **洞察報告** | 成果（原〈曝光〉） | 依期間、平台、類型（短影音／圖文）、語言篩選；數字卡和前一段比；每天觀看柱狀圖、各平台、短影音和圖文比、最多人看的 10 則、從曝光到訂閱、全部貼文表格（含 FB 看到的人、新追蹤）（[docs/reach.md](docs/reach.md)） |
| | 受眾 | Facebook 短影音的觀眾（年齡、性別、地區、台灣以外，最近 14 天以觀看時間算）、各平台追蹤人數（加 30 天走勢）、網站訪客來源與熱門頁面（從〈曝光〉搬來） |
| | 訂閱人數 | 有效訂閱、每天加入與退訂、訂閱來源、訂閱步驟（進站之後）、評分 |
| | 研究 | 成績單（曝光、追蹤、訂閱、有幫助，和上週比）；卡在哪一步；成長清單（照分數排的全部項目，v8.28）；等你決定；正在試；學到的；成熟產品當參考（[docs/growth-system.md](docs/growth-system.md)） |
| **讀者** | 訂閱者 | 搜尋、篩選；看某人的勾選、語言、所在地、預計收到的時間、他收到的那一份；寄登入連結、停用／恢復、重寄、刪除所有資料；訂閱動態 |
| | 讀者意見 | 每期評分與留言、讀者想追的項目 |
| | 主題熱度 | 每個項目有幾位讀者勾選、趨勢 |
| **運作** | 今天的流程（原〈今天〉） | 流程圖：今天這期（中文、英文三版）→ 寄給讀者（亞洲、歐洲、美洲）、貼到社群（圖文、中英文短影音、精華），每個方塊的狀態與細節；需要留意（和首頁待辦共用）；寄測試信、補寄 |
| | 每日紀錄 | 過去 14 天每天同樣的 10 項、所有自動工作最近的結果、寄送紀錄、LINE 用量 |
| **助理** | 助理 | 值班助理最後一次檢查、今天和昨天做了什麼；學到的寫稿規則與進行中的實驗；最新週一週報；同類型短片這週特別成功的 |
| **設定** | 管理者 | 後台人員與角色（擁有者、管理員、客服、檢視者）、訂閱通知信、操作紀錄 |

圖表的做法：顏色跟著平台走、色盲也分得出來（已跑配色檢查），每根柱子都可以點或滑過看數字；手機上提示框在換頁、捲動、點別的地方時會收起來。

**值班助理**（2026-11-27）：每小時用同一套規則檢查今天的每一項，能自己修的就修（補寄、重發社群、重跑短影音、重新部署），其他的叫醒 Claude 查原因，Telegram 私訊你，附上可以直接討論的對話連結。見 [docs/admin.md](docs/admin.md)〈值班助理〉。

**週一週報**（2026-11-27）：每週一早上一則 Telegram——📈 成長研究（成績單、卡在哪一步、實驗結果、新計畫、自動開始了哪個寫稿實驗）、💬 讀者之聲（評分、想追、社群留言，需要回的附建議回覆）、🧪 寫法的證據。見 [docs/weekly.md](docs/weekly.md) 和上面「AI 助理團隊」。

**成長研究**（2026-11-28）：後台〈洞察報告 → 研究〉。目標是曝光、追蹤、訂閱一週比一週好，而且讀者覺得有幫助。詳細見上面「AI 助理團隊」和 [docs/growth-system.md](docs/growth-system.md)。

**學習紀錄**（2026-11-28）：每天記下每則貼文發出後的觀看變化，算出發出後 24 小時、3 天的觀看，對上每支短影音的寫法；週一週報補證據到 `routine/playbook-shorts.md`（每天寫短影音前會讀）。規則狀態不由它改，經過成長研究的寫稿實驗。見 [docs/learning.md](docs/learning.md)。

右上角的「⟳ 更新於 HH:MM」是這一頁資料讀到的時間：按一下重新讀取，畫面開著時每 5 分鐘自動更新（2026-11-26）。詳細見 [docs/admin.md](docs/admin.md)。

---

## 檔案結構

```
podcast-collection/
├── README.md                     ← 總覽（這份）
├── docs/                         ← API 參考、資料、操作、品質準則、後台、信件、LINE、Telegram、Threads、Facebook、英文版
├── routine/                      ← Claude 雲端排程的撰稿規則（改內容規則就改這裡）；值班助理、週一週報、成長研究、學習紀錄的指示；playbook-shorts.md（學到的寫稿規則）
├── content/                      ← 網站的名詞解釋（glossary.json）與節目簡介（podcasts.json），部署時做成 /learn/、/podcasts/
├── site/
│   ├── index.html                ← 讀者看到的所有頁面（中英文同一份，部署時複製成 /en/）
│   ├── admin/index.html          ← 後台畫面
│   └── menu.json                 ← 可以勾選的項目（區塊、Podcast、YouTube、球隊、主題）
├── functions/                    ← Cloudflare Pages Functions
│   ├── _middleware.js            ← 舊網址 fiveminute-5hu.pages.dev、www → fiveminute.today
│   ├── line/webhook.js           ← LINE webhook（中英文回覆、6 位數登入、換語言）
│   ├── mail/wave.js              ← Apps Script 呼叫，觸發歐洲／美洲時段寄信
│   ├── u.js                      ← 一鍵退訂
│   ├── admin/api/[[path]].js     ← 後台 API（含開始執行 POST /admin/api/plan）
│   ├── health/                   ← 值班助理每小時的檢查與自動修復
│   └── telegram/                 ← 值班助理 bot 的 webhook（九個按鈕、同意按鈕）
├── lib/
│   ├── line_card.mjs             ← LINE 卡片（中英文）
│   ├── line_menu.mjs             ← 英文讀者接上英文圖文選單
│   ├── bot_views.mjs             ← 值班助理 bot 九個按鈕的內容
│   ├── assistant_chat.mjs        ← Telegram 的 AI 助理（Gemini 查資料回答、確認按鈕、交給 Claude）
│   └── admin_data.mjs            ← 後台和 bot 共用的資料讀取
├── apps-script/                  ← 試算表 API（自動部署）
├── tool/                         ← 寄信、建站、名詞與節目頁、PDF、分享圖、社群圖卡、檢查、抓資料、市場表、Telegram、Threads、Facebook、LINE 選單、測試
├── .github/workflows/            ← 自動化
├── issues/DATE/（含 en/）         ← 每一期的成品（routine 產生）
├── data/latest/、state/          ← Action 抓的資料快照、已推薦紀錄、加密的 Threads 與 Facebook 權杖（不要手改）
├── data/research/、data/learning/ ← 每週一的研究資料、每天的觀看快照與學習表（自動產生）
├── notes/                        ← 助理和週報要私訊的內容（health.yml 轉到 Telegram）
└── research/                     ← 成長計畫 growth-plan.json、成熟產品 peers.json、每週的成長研究／讀者之聲／學習紀錄報告、比較研究 benchmarks/
```

---

## 帳號與金鑰（GitHub repo secrets）

| Secret | 用途 |
|---|---|
| `SEND_API_KEY` | Apps Script、GitHub、Cloudflare Functions 互相呼叫的共用金鑰 |
| `BREVO_SMTP_USER`、`BREVO_SMTP_KEY` | 每天的日報經 Brevo 寄出（SMTP 金鑰 2027-11-14 到期，連續 90 天沒用也會失效） |
| `BREVO_API_KEY` | 歡迎信、登入連結經 Brevo 寄出（權限只有交易信；部署時存進 Apps Script） |
| `GOOGLE_CLIENT_ID` | 「使用 Google 帳號訂閱／登入」的用戶端 ID（不是機密）；有設網站才顯示 Google 按鈕，見 [docs/google.md](docs/google.md) |
| `GMAIL_USER`、`GMAIL_APP_PASSWORD` | 備用寄信（Brevo 出錯或超過每天 300 封）、失敗通知 |
| `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` | LINE webhook、推播、圖文選單 |
| `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHANNEL`、`TELEGRAM_CHANNEL_ZH` | Telegram bot、英文頻道、中文頻道 |
| `THREADS_TOKEN`、`THREADS_KEY` | Threads 長期權杖、加密權杖檔的金鑰 |
| `FB_APP_ID`、`FB_APP_SECRET`、`FB_USER_TOKEN` | Facebook 粉專第一次設定用（設定完後兩個可刪；`FB_APP_SECRET` 留著的話，facebook Action 的 `check` 可以檢查權杖） |
| `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | 部署網站 |
| `CF_ANALYTICS_TOKEN` | 讀網站流量（只有帳戶分析的讀取權限），後台「曝光」用 |
| `ACCESS_TEAM`、`ACCESS_AUD`、`MAIL_DISPATCH_TOKEN` | 後台登入驗證；後台按鈕與分時段寄送觸發寄信 |
| `TELEGRAM_OWNER_CHAT`、`CLAUDE_ASSISTANT_TOKEN` | 值班助理：私訊你的 Telegram chat id、叫醒 Claude 值班助理 routine 的權杖（見 [docs/admin.md](docs/admin.md)〈值班助理〉） |
| `CLASPRC_JSON` | 部署 Apps Script |

**要記得的到期日**：網域 `fiveminute.today` 和 Brevo 金鑰都是 **2027-11-14**（網域刻意沒開自動續約）。

---

## 目前狀態

| 項目 | 狀態 |
|---|---|
| 每日內容（routine） | ✅ 一天三次（2026-11-26 起）：台北 08:00 中文版（08:40 前）＋英文亞洲版（09:20 前）、14:00 英文歐洲版、18:00 英文美洲版；週一到週六日報、週日一週回顧 |
| 英文地區版 | ✅ 第一天 2026-11-26 驗證：routine 三次都寫出 en-asia、en-europe、en-americas，都通過 `check_digest_en --region`（亞洲、美洲各 1 個字數 WARN）；歐洲時段倫敦 08:14 寄出；美洲時段沒有讀者也照樣觸發，Telegram 英文頻道貼出美洲版；英文短影音從美洲版挑故事（11/26 那支講美國物價）。第一個週日一週回顧 11/29 三版都寫出（標題 Week in review、「3 things from this week」，2026-12-02 確認；2026-12-03 再核對：三版都通過 --region 檢查、市場表是 Yahoo 的一週比較、四個時段都寄出）。網頁依時區轉到地區版也已驗證（見下一列） |
| 市場數字 | ✅ 推上 main 後與寄信前換成 Yahoo Finance 當天的數字（2026-11-25，中英文都是；2026-11-26 第一天驗證：markets 三次成功、表下寫 Yahoo Finance）；routine 連不到 Yahoo，所以先放 FRED 的表 |
| 英文網頁依時區 | ✅ 2026-11-27 在正式網站驗證：台北時區打開 `/en/issues/2026-11-26/` 自動轉到 `/asia/`，切換列有 Asia · Europe · Americas 三版；從切換點過去（`?r=1`）留在選的那一版不再轉 |
| 曝光數字 | ✅ 2026-11-26 上線：後台「曝光」分頁，每天抓 Telegram、Threads、Facebook、Instagram 每則貼文的觀看數與追蹤人數、LINE 好友數、網站造訪與熱門頁面、訪客從哪裡來（[docs/reach.md](docs/reach.md)）。每日排程第一次自動執行 11/27 台北 07:57 成功（排在 23:30，GitHub 晚了 8 個多小時，不影響數字）；後台可按「現在重新抓」。第一次的數字見上面「看得到的成效」 |
| 分享與轉寄、RSS | 🆕 2026-11-26：信件最上面「朋友轉寄給你的？免費訂閱」、信尾與每期網頁的分享按鈕（中文 LINE、WhatsApp、Facebook；英文 WhatsApp、LinkedIn、Facebook）都帶分享者的推薦碼與 `?src=`；歡迎信也有分享按鈕；RSS 訂閱源 `/rss.xml`、`/en/rss.xml`。見 [docs/growth.md](docs/growth.md)「分享與轉寄」、待驗證 19 |
| 每天出刊 | ✅ 週六不再休刊（2026-11-16）；網站、信件、LINE 文案都寫「每天早上」。第一個週六刊 11/21 台北 08:11 推上、照常寄出與發文 |
| 首頁出刊資訊 | ✅ 第一屏寫明出刊頻率與送達時間（2026-11-16，中英文、登入前後都有） |
| 訂閱來源紀錄 | ✅ 上線（2026-11-16）：試算表 `source` 欄、後台「訂閱來源」表；Threads、Facebook、Telegram 的連結帶 `?src=`。2026-12-05 查：11/22 起每位新訂閱者的 `source` 都有值（`direct:home`、`line`、`facebook_clip:short`、`inboxreads.co:home` 等），後台「訂閱來源」表照常顯示。見 [docs/growth.md](docs/growth.md) |
| Google 帳號訂閱／登入 | ✅ 上線並實測成功（2026-11-16）：按一下完成訂閱、不寄確認信；App 內建瀏覽器不顯示。同意畫面是正式版（Google Cloud「目標對象」發布狀態＝實際運作中、使用者類型＝外部，使用者 2026-12-05 截圖確認），別人的帳號也能用。見 [docs/google.md](docs/google.md) |
| 訂閱不用確認 | 🆕 2026-12-23（v8.58）：填 Email 就直接訂閱並寄歡迎信，不寄確認信；以前待確認的人每小時自動開通；網域明顯打錯的請他改。見 [docs/email.md](docs/email.md)〈訂閱不用確認〉 |

| 起號成長排行 | 🆕 2026-12-05（v8.34）：每週模仿檢討的學習對象改成〈起號成長排行〉前 3 名（同類、起號不久、每天增加的追蹤最多），熱門影片只當題材參考；A/B 待測試只收模仿來的（imitate）、使用者同意的、驗收要改回原本的。名單 [research/growth-watch.json](research/growth-watch.json)、排行 `tool/growth_rank.js`、後台〈研究〉。見 [docs/shorts-v6.md](docs/shorts-v6.md)〈每週模仿檢討〉、[docs/experiments.md](docs/experiments.md)、待驗證 34 |
| 開頭情緒、爆款續集 | 🆕 2026-12-07（v8.44）：每支短影音選題先問「怕、比、錢包」哪一種有感，第一句用事實把感覺和大數字一起講（台韓可以直接比就做「台韓比一比」）；最近 2 天有一支 FB 觸及破 5,000，傍晚那支就做它的續集（`tool/sequel.js`）。後台〈選題〉多〈情緒〉〈續集〉。見 [docs/reach.md](docs/reach.md)〈爆款續集〉、待驗證 42、43 |
| 「對你的影響」 | ✅ 規則已上線（2026-11-14）；11/16、11/17 由排程寫出，「整體觀察」也有（2026-11-18 確認） |
| 內容品質 v8 | ✅ 規則已上線（2026-11-14）：先挑事件再挑來源、四個收錄條件、沒有則數下限、來源分級、3 件事依影響排序。11/16、11/17 兩期都在 08:13 推上，`dropped` 每一則都寫了原因（2026-11-18 確認） |
| PDF 與單期網頁 | ✅ 同一套刊物版面（2026-11-14～15）：今日主題、3 件事、帶資料日的市場數字、來源標示。登入讀者的個人版只用模擬資料測過 |
| 編輯原則頁 | ✅ `/method/`（英文 `/en/?method`），公開挑選與查證的規則 |
| 流量統計 | ✅ Cloudflare Web Analytics（2026-11-15，不放 Cookie）；2026-11-26 起每天的造訪、熱門頁面、來源也在後台「曝光」看得到（只能讀數字的權杖 `CF_ANALYTICS_TOKEN`） |
| 文件檢查 | ✅ `check_docs.js`、`check_api.js`（2026-11-15）；推上 main 時另外自動跑程式語法檢查與 `test_code_gs.js`（2026-11-16） |
| 寄信 | ✅ Brevo（`brief@fiveminute.today`，寄件驗證全通過），超過額度改用 Gmail；一鍵退訂 |
| 分時段寄送 | ✅ 亞洲／歐洲／美洲（2026-11-14）；2026-11-26 歐洲時段（倫敦 08:14）、美洲時段（台北 20:14，1 封）都實際寄出 |
| 網站與網域 | ✅ fiveminute.today（2026-11-14 起），舊網址自動轉址 |
| 中英文 | ✅ 網站、Email、LINE、Telegram 都有中英文；英文依地區分三版，網站依瀏覽者時區顯示。英文訂閱的確認信已有 3 位真實讀者走完（11/19、11/23、11/24 確認成為有效訂閱，2026-12-05 查） |
| 看懂公司 | ✅ `/companies/`（2026-11-23，中英文 22 頁，導覽列「看懂公司」／「Companies」）：全球市值前 10 大公司的營收拆分、部門利潤、每 100 元營收的去向、資產負債與現金流。8 家美國申報公司的數字由 `fetch_companies.js` 每天檢查 SEC、有新財報就自動更新；**台積電、沙烏地阿美要每季手動更新** `content/companies.json` 的 `manual`（下一次：台積電 2027 年 1 月中、阿美 2027 年 3 月）；排名與市值是 11/23 的數字，要更新時改 `rank`、`cap`、`asof`。完整故事版目前只有台積電（`content/company_stories.json`），重質不重量，一次做一家、使用者看過再做下一家。不在日報裡 |
| LINE | ✅ 中英文卡片、回覆、圖文選單。11/15「寄出 1 封、LINE 0 則」不是錯誤：當天唯一的訂閱者那一列沒有綁 LINE，只有綁了 LINE 的人才會推（2026-11-18 查過） |
| Telegram | ⏸ 2026-12-12 起停發（使用者決定只留 Email、LINE、FB、YouTube；rules.js SOCIAL_STOP）。以前： 中文、英文頻道（2026-11-14 中文頻道上線）；英文頻道 2026-11-26 起貼美洲版 |
| 值班助理 | ✅ 2026-11-27 上線：每小時檢查、Telegram 私訊、每天早上日報、九個按鈕的 bot 選單（11/28）。已驗證（2026-12-05 查）：11/30、12/02 自己修（後台操作紀錄 auto-fix：補寄、短影音重跑）；12/02、12/04 叫醒 Claude 並私訊回報（`notes/assistant/`）；每天早上的日報照常送出。修法怎麼上線見待驗證 24 |
| 留言回覆 | 🆕 2026-12-03：Facebook 粉專新留言每 15 分鐘看一次，Telegram 私訊附 AI 建議回覆，按「✅ 送出」或直接回覆卡片才用粉專身分回覆（含「訂閱」的留言照舊由 Meta 自動私訊）。見 [docs/admin.md](docs/admin.md)〈留言回覆〉、待驗證 28 |
| 週一週報 | ✅ 2026-11-27 第一份（研究員＋成長分析＋讀者之聲）；11/28 手動跑第一份成長研究（3 項計畫、12 個成熟產品）。新格式第一次排程執行 11/30 成功：學習紀錄 → 讀者之聲 → 成長研究依序寫出，summary.json 有 `bottleneck`、`research/growth-plan.json` 的計畫有 `stage`、`auto.json` 更新（寫稿實驗還在量，3 / 5 支）（2026-12-02 確認） |
| FB 後台數據 | 🆕 2026-12-03（v8.24）：每晚抓 FB 每則貼文看到的人、連結點擊、互動，短影音的新追蹤、留存曲線與觀眾輪廓（用真資料 dry run：12/02 精華 1 看到的人 18,646、新追蹤 52、男性 90%、55 歲以上 70%）；粉專層級人口統計 Meta 已停用，只能從貼文拿 |
| 主指標：每千人追蹤 | 🆕 2026-12-03（v8.25）：主指標是每千位看到的人有幾位追蹤（`learning.js` `follow_rate`）（受眾設定與錢包題 2026-12-19 使用者刪掉）；LINE 中文卡片附前一天 FB 最多人看的短影音 |
| 成長清單 | 🆕 2026-12-03（v8.28）：`research/growth-plan.json` 照分數（ice）排、每週一重打；標 `auto` 的網站項目 Claude 一週做一項、檢查都過直接上線，Telegram 說「撤回」就改回去。第一項「追蹤提示」已上線，12/17 看效果 |
| FB 留言訂閱 | 🆕 2026-12-03（v8.23.1）：使用者在 Meta 設好「留言以傳送訊息」（關鍵字 訂閱／我要訂閱 → 私訊 `/go/line?src=fb_dm`）和粉專「註冊」按鈕（`src=fb_button`）；中文影片說明文字請人留言「訂閱」 |
| 學習紀錄 | ✅ 2026-11-28 開始每天記觀看快照；量到 5 支短影音的 24 小時觀看後寫稿實驗才會自動開始（預計 12/7，待驗證 22） |
| 成長研究與〈研究〉 | 🆕 2026-11-28：成績單、卡在哪一步、正在試、學到的；寫稿實驗自動跑、停止改回去；網站類計畫交給雲端 Claude 並給預覽（待驗證 23）；按鈕後自動重新部署（research.yml 實測會觸發 site.yml） |
| 後台 | ✅ 2026-12-03 照 Facebook 商業套件重排（v8.27）：左邊選單、首頁（今天狀況、待辦、最近 7 天成績、最近的影片）、〈影片〉（v8.26，每支影片發出去了沒與成績）、〈受眾〉；之前是 5 大類（11/28）；流程圖（11/23）、訂閱通知信與後台人員角色（11/25）、曝光（11/26）；右上角「更新於」可手動重讀、每 5 分鐘自動更新（11/26） |
| 區塊名稱「今日重點」 | ✅ 所有通路已改（2026-11-15）；往期網頁與 PDF 也顯示新名稱。**第一期由排程用新名稱寫的是 11/16** |
| 名詞解釋與節目頁 | ✅ 中文 23 頁、英文 22 頁上線（2026-11-15），已進 sitemap。名詞解釋 14 個條目的事實已對過（2026-11-18；CPI 補註 Fed 的 2% 目標用的是 PCE）。節目頁目前每個節目只有 1–3 集，要累積幾週 |
| 搜尋引擎 | ✅ Google Search Console 已驗證、sitemap 已讀取 62 頁；Bing 已匯入（2026-11-15）。首頁已被 Google 收錄，其餘等抓取 |
| Threads 自動發文 | ⏸ 2026-12-12 起停發（rules.js SOCIAL_STOP）。以前： 上線（2026-11-15）。11/16 第一次全自動發文失敗（Meta 應用程式被限制，同日解除並手動補發成功）；11/17 權杖被 Meta 作廢，當晚重新產生 `THREADS_TOKEN` 並補發成功。**11/18 起每天自動發出**（曝光紀錄裡 11/18–11/26 每天都有）；權杖 11/24 第一次自動更新成功。11/26 為了讀觀看數換了新權杖（多了 `threads_manage_insights`） |
| Facebook 粉專自動發文 | ✅ 上線（2026-11-15）：永久粉專權杖、應用程式已切上線模式、未登入看得到貼文。11/16 第一次全自動發文失敗（同上），同日手動補發成功；11/17 全自動發文成功 |
| Instagram 自動發文 | ⏸ 2026-12-12 起停發（rules.js SOCIAL_STOP）。以前： 上線（2026-11-16）：@fiveminute.brief，沿用粉專權杖；手動補發的第一則成功，不重複發已驗證。11/17 第一次全自動發文成功。見 [docs/instagram.md](docs/instagram.md) |
| 社群圖卡 | ✅ 三個版型三天一循環，線上已產生 11/15、11/13 兩期的圖（2026-11-15）。圖片貼文已發到 Threads 與 Facebook（2026-11-16，11/16 那一期） |
| 每日短影音 | ✅ 中文版 11/22 起每天全自動發到 Threads、Facebook、Instagram Reels、Telegram 中文頻道（曝光紀錄裡 11/22–11/26 每天都有）。英文版 11/23、11/26 發出；**11/24、11/25 沒發出**：紐約的發文時段跨過台北半夜，前一晚的觸發用掉了隔天的名額；2026-11-27 修好後 11/27–12/01 每天都由紐約早上 8 點的定時發文貼出（Actions 的 short post 紀錄每天都有「已貼出」，2026-12-02 確認）。中文 v6 第一天 12/02 旁白太長沒做成，改短後補發；以後當天影片沒做成時，改稿推上來就會自動補做補發。v6 排程 12/02 起每天四個平台（Threads、Facebook、Instagram、YouTube）都有發文紀錄；一天兩支 12/03 起：傍晚那支 17 點起發出、精華 1–6 照時段發出（12/04 那天 9、15、16、18 點與隔天 3、4 點，2026-12-05 查後台社群紀錄與 clips 執行紀錄） |
| 獨立短片的畫面 | 🆕 2026-12-25 起（v8.64）：傍晚 6 支改用立體字卡，特效只有立體落定、慢速運鏡、數字滾到定位、長條長出來四種，不發光、不刷新；用 12/19–12/24 的 36 支稿子檢查過，早上那支不變。2026-12-27（v8.74）起字卡全程端正，不轉角度。成效 2027/01/01 看（待驗證 56） |
| 獨立短片的聲音 | 🆕 2026-12-27 起（v8.75）：每天 3 支用 3.8 完整版語音（12/28 那批起每天換時段，v8.90）、語氣有輕重，其餘用輕量版；一支講一條故事線。完整版額度當天用完時全部用輕量版（待驗證 57） |
| 公司大動作雷達 | 🆕 2026-12-27 起（v8.77）：每天凌晨抓上市櫃公司花大錢的決定和營收大增的公司，傍晚 6 支裡挑 1 支。用 12/15–12/25 的公告回測，景碩 146.5 億、長榮航買 16 架飛機都在當天第一名。題材本身沒有證據比較會爆（自己 10 支只爆 1 支），還在試（待驗證 58） |
| 傍晚選題方向 | 🆕 6 支都是「世界 × 台灣」（12/27 起至少 4 支、v8.78；12/30 起 6 支、v10.9），前兩句就講到台灣；湊不到會寫原因，不會整批停發（待驗證 59） |
| 社群發文保底 | ✅ 上線（2026-11-19）：三件事替代內容、Instagram 備用圖、各平台重試一次（見「無論如何都要發文」）。11/19 那期的圖卡已補做、Instagram 已補發；當天已發出的 Threads、Facebook、Telegram、LINE 內容有誤，沒有刪除重發。本機以假接口跑完整寄信流程 9 種情境都有發文。正式執行：11/22 起每天各平台都有發文紀錄、沒有失敗（2026-12-05 查後台社群紀錄） |
| TikTok | 不做自動發文（平台規定，見上面「其他管道」） |
| YouTube Shorts | ✅ 上線（2026-12-02）：頻道 @fiveminutetoday、授權與 check 通過，第一支是 12/02 中文短影音（[docs/youtube.md](docs/youtube.md)） |
| ⚠ LINE 推播額度 | 免費方案每月約 200 則；每天出刊每位 LINE 讀者一個月 30 則，**大約 6 位 LINE 讀者**就會用完（2026-12-03 更正，以前寫 9 位）；中文卡片後面附的短影音在同一次推送裡，不多算；後台看用量 |
| ⚠ Brevo 額度 | 免費每天 300 封；Email 讀者接近 250 人時改用 Amazon SES（每 1,000 封約 US$0.10） |
| 寄件人頭像 | `brief@fiveminute.today` 已開 Google 帳號並設頭像，Gmail 顯示需要幾天 |

### 待驗證清單（2026-11-16 收斂）

功能都已上線，下面這些還沒有經過一次真實執行。**在這張表清空之前不加新功能**；每驗證一項就把它從表上移到上面的狀態表。

| # | 要驗證什麼 | 什麼時候能驗證 | 怎麼看 |
|---|---|---|---|
| 6 | 登入讀者的個人版新版面（真實的追蹤區塊） | 隨時 | 登入後開任一期 |
| 10 | Instagram 真的用備用圖發出一次（只有網站部署出問題那天才會用到） | 遇到時 | 失敗通知寫「已用備用圖發出」、Instagram 帳號 |
| 19 | 分享與轉寄、RSS（使用者 2026-11-26 要求，新功能）：第一位從分享或轉寄連結訂閱的人，試算表 `source` 是 `forward:…` 或 `share_…:issue`、`referred_by` 有值；`/rss.xml`、`/en/rss.xml` 在 Feedly 訂得到（2026-12-05：兩個網址都正常回應，轉寄提示的信 11/26 起照常寄出；Feedly 搜尋還找不到，要有人第一次加入才會收錄） | 下一次寄信；有人用分享連結訂閱時；部署後 | 自己的信箱、後台「訂閱來源」、Feedly 搜尋 fiveminute.today |
| 23 | 第一個網站類計畫：按「開始執行」→ 收到「🔍 預覽好了」私訊、預覽網址打得開 → 說「合併」後上線、計畫變「看效果中」；後台約 3 分鐘更新 | 第一次按網站類的開始執行 | Telegram、預覽網址、後台〈研究員〉 |
| 24 | 值班助理修法的上線方式（使用者 2026-12-01）：（低風險修法自動上線已驗證：12/01 測試、12/02 旁白字數上限的修法自動合併）第一次在 Telegram 按「✅ 合併」上線；第一次按「↩️ 撤回」；第一個含工作流程檔的修法交給 Claude 合併。見 [docs/admin.md](docs/admin.md)〈修法怎麼上線〉 |
| 28 | 留言回覆（使用者 2026-12-03 要求，新功能）：第一張真的卡片（建議回覆像編輯、沒有句號、不給投資建議）；第一次按「✅ 送出」，Facebook 那則留言底下出現粉專的回覆、後台紀錄有 fb-reply；第一次直接回覆卡片用自己的字送出；「🔄 換一個」換得出不同說法 | 部署後第一則新留言（15 分鐘內） | Telegram、Facebook 粉專、後台操作紀錄；health.yml `comments` 看會通知哪些 |
| 36 | 選題回到日報三件事＋候選題（使用者 2026-12-06：「請不要著重在台灣，而是要回到我本來做的，就像我日報的那三大項一樣」）：12/7 起兩支的題目都是當天日報「今日重點」裡的事、刊頭第二行不再硬寫台灣、沒有硬換算成台幣；`short.json` 有 `kind` 和 `self_review.topics` 3–5 個候選題；後台〈選題〉第一關顯示「日報」；12/10 回頭比 FB 觀看與追蹤 | 12/7 早上、12/10 | 後台〈選題〉、`short.json` |
| 37 | 流量警示第一次真的跑（使用者 2026-12-06：「2+8 的流量都很差的時候」就要警覺）：台北 12:07 那次 reach.yml 判斷前一天，沒起來才私訊「📉 流量警示」，有起來就不發；後台首頁待辦和〈選題〉最上面同時出現；cron 常晚幾小時，晚到也算 | 12/7 中午起 | reach.yml 紀錄的〈流量警示〉步驟、Telegram |
| 38 | 警示時自己換方向（使用者 2026-12-06：「如果有警告我覺得你也需要自己去換方向」）：連續沒起來時，成長迭代改 `routine/short-logic.md`〈目前的方向〉和修改紀錄、私訊「📉 換方向：從……換成……」；〈目前的方向〉比沒起來的日子新就等到回頭看那天（12/9）才換；換的是角度，新聞為主的底線不動 | 有警示的隔天 11:00 起 | `short-logic.md` 修改紀錄、`notes/research/growth-*.txt` |
| 41 | 同一件事 7 天內不再講：寫稿 routine 被 `check_short` 擋下時有換題（或寫 `self_review.follow_up`），沒有因此整支沒發 | 遇到時 | short.yml、routine 紀錄 |
| 44 | 傍晚那支收盤要過門檻（2026-12-16 起，使用者：「核心目標是提高流量、追蹤」；12/7–12/15 交易日一律做收盤，五支 FB 主影片 406、191、259、181、56 次，驗收沒過）：12/16 起交易日傍晚那支照選題，沒做收盤的寫 self_review.close_skip；12/23 比 12/16 起傍晚那支和 12/8–12/15 收盤的 FB 觀看、追蹤 | 12/16 起每天 | `issues/DATE/b/short.json`、後台〈選題〉 |
| 51 | 短影音回到 12/03 的設定（v8.51，使用者 2026-12-16：「我的流量還是很差，維持之前那個最好流量的 reels 設定好了，全部都維持一樣」）：12/17 早上那支是 Charon 男聲、12/03 的畫面（沒有小午、沒有片尾追蹤、沒有 FB 問題型縮圖）、5–8 場 220–260 字（約 60–85 秒）；每支剪 3 段；Apps Script 照 12/03 的時段發：精華 1 9 點、2 15 點、3 16 點、傍晚那支 17 點起、精華 5 傍晚那支後 45 分鐘、12/18 凌晨 3、4 點精華 6、7；說明文字沒有追蹤句；FB 走一般 /videos 上傳（會多一則限動）。12/24 比 12/17–12/23 和 12/09–12/15 每天的 FB 觀看與追蹤 | 12/17 起每天 | FB 粉專 Reels、Apps Script 執行紀錄、後台〈發文時間表〉〈影片〉 |
| 52 | 第 1 場的 4 條（v8.52）：12/19 起兩支 `short.json` 第 1 場第一句沒有接前文、最後一句是數字、`self_review.open1` 有寫；精華 1 的旁白就是第 1 場。12/24 起比 open1 全過和沒全過的精華 1 FB 觀看、看完率（12/24 比 51 的時候要把 12/19 起這個改動分開看） | 12/19 起每天；12/24 起 | `issues/DATE/short.json`、`b/short.json`、後台〈影片〉 |
| 53 | 傍晚 6 支獨立短片（v8.54）：12/19 14:00 那次 `b/short.json` 有 `solo`、check_short 通過；short.yml 做出 `日期-b-c1..c6.mp4`、`日期-b-clips.json` 6 筆；17 點傍晚那支完整版「不發」、18、19、20、21 點精華 5、8、9、10 發出，12/20 3、4 點精華 6、7；FB 說明文字是那一支自己的 caption。一週後（12/26）在〈影片品質〉比獨立短片和早上剪的精華 | 12/19 晚上；12/26 | short.yml／clips.yml 紀錄、後台〈發文時間表〉〈影片品質〉 |
| 54 | FB 一天 6 支、隔 3–4 小時（v8.56）：12/21 起 Apps Script 只在台北 3、6、12、16、20 點發精華（9 點完整版照舊），一小時以內不會連發兩支；`日期-b-clips.json` 第 1 支是分數最高的。12/26 比 12/21–12/25 和 12/16–12/20 的死片比例（觀看 <30）與每天 FB 總觀看。**12/27 結果：死片 30% → 17%，每天觀看（扣掉爆款）2,184 → 2,954，一般一支 269 → 379，每天從 7.4 支降到 5.8 支；方向變好，但只有 5 天，以天比還不能確定（p 0.78），後台〈研究員〉每次部署重算，和 55 一起看** | 12/21 起每天；12/26 | Apps Script 執行紀錄、後台〈發文時間表〉、FB 粉專 Reels |
| 55 | 同主題一天最多 2 支（v8.57）：12/21 14:00 那次 `b/short.json` 6 支各有不同 `field`、check_short 通過；12/22 起 16 點發的是前一天的精華 9，沒有發早上那支的精華 1。12/28 比 12/21–12/27 每支「觀看 <30」的比例（和 54 一起看，不要拆開歸因） | 12/21 晚上；12/28 | `issues/DATE/b/short.json`、Apps Script 執行紀錄、FB 粉專 Reels |
| 56 | 獨立短片的立體字卡（v8.64）：12/25 14:00 那次做出的 6 支第 0 秒就有第一張字卡、沒有閃動或突然跳動、沒有字被切掉、運鏡平順。2027/01/01 比 12/25–12/31 和 12/19–12/24 獨立短片的 FB 平均觀看秒數與看完率（觀看數受題材影響大，只當參考；和 54、55 同時在變，不要拆開歸因；12/27 傍晚那批起字卡改成端正，v8.74） | 12/25 晚上；2027/01/01 | `日期-b-c1..c6.mp4`、後台〈影片品質〉 |
| 57 | 獨立短片的聲音和寫法（v8.75）：12/28 14:00 那次的紀錄有「完整版語音：第 … 支」3 支、每場有 `say`、句子接得起來；早上那支仍用 3.8 完整版。2027/01/10 和待驗證 59 一起看第 6 秒留存（12/27 前 62%）和看完率，用 `full` 分兩組比，只算 12/28 那批起（v8.90 起時段和題目順位都輪得平均；之前好聲音固定在台北 20、3、6 點，比不準），和 54–56 同時在變 | 12/28 晚上；2027/01/10 | `日期-b-tts.json` 的 `full`、FB 留存 |
| 59 | 傍晚「世界 × 台灣」（v8.78；12/30 起 6 支都是，同一天沒有對照，1/10 改跑 `node tool/link_report.js 2026-12-21` 和之前的短片比）：12/27 14:00 那次 `b/short.json` 有 4 場以上寫 `link`、台灣在前兩句、關聯和來源一致。2027/01/10 跑 `node tool/link_report.js`，比有 `link` 和沒有的破 5,000 次比例、每支追蹤、看完率；沒有比較好就改回來（和 57、58 同時在變，但兩組是同一批比，v8.80 起時段和聲音每天輪流） | 12/27 晚上；2027/01/10 | `issues/DATE/b/short.json`、`data/learning/early.json` |
| 58 | 公司大動作雷達（v8.77）：12/28 起 data snapshot 有更新 `tw-moves.json`；傍晚那批有一場 `"radar": true`、金額和公告原文一致。2027/01/10 比有 `radar` 的（約 14 支）和同期其他獨立短片的每支新追蹤、破 5,000 次的比例、看完率；沒有比較好就拿掉 | 12/28 晚上；2027/01/10 | `data/latest/tw-moves.json`、`issues/DATE/b/short.json`、FB 洞察 |
| 60 | 傍晚 6 支全發、一天 7 支（v8.88）：12/29 台北 0 點發出 12/28 那批的精華 10，和 20 點、3 點那兩支不連發；YouTube 當天 7 支都成功。2027/01/05 比 0 點和其他時段的「觀看 <30」比例與中位數，以及 12/29–1/4 和 12/21–12/28 每天的死片比例；0 點明顯比較差就拿掉（把 `ALL6_FROM` 改成 9999-12-31，Code.gs、clips.py 兩邊） | 12/29 早上；2027/01/05 | Apps Script 執行紀錄、後台〈發文時間表〉、FB 粉專 Reels |

2026-12-18 收斂：下面這些已被後來的決定取代，不再驗證（細節留在版本歷史）——短影音 12/16 起凍結回 12/03 的設定（第 51 項）、使用者 12/16「動畫比模仿重要，停止模仿別人的風格」：#22 寫稿實驗、#26 每週模仿檢討、#27 一天兩支 1+3（時段改由 51 驗）、#29 出片邏輯每週重算、#30 自動實驗、#31 自動迭代閉環、#32 語速放慢（已回 Charon 男聲）、#34 起號成長排行、#35 精華加量、#39 一天 2+8、#40 發文時段調整、#42 開頭情緒、#43 爆款續集、#45 FB 限時動態（51 接受一般上傳會多一則）、#46 FB 問題型縮圖、#47 2–3 分鐘長版、#48 60 秒以內、#49 精華 3 點起、#50 FB 追蹤入口（短影音部分）。深度訪談 12/18 取消；英文美洲版 12/12 起停做（v8.51.1）。

已知但先不處理：`site/index.html`、`Code.gs` 檔案過大；區塊定義要三處同步（`site/menu.json`、`Code.gs` 的 `SECTIONS`、`routine/prompt.txt`）。增加曝光的後續項目見 [docs/growth.md](docs/growth.md)。

---

## 版本歷史

| 版本 | 日期 | 重點 |
|---|---|---|
| v8.29 | 2026-12-03 | **留言回覆**（使用者：「有新留言但看起來沒有自動回復」，同意「新留言 → Telegram 附建議回覆，按一下送出」）：Apps Script 每 15 分鐘 `commentTick` → `/comments/tick` 讀粉專最近 7 天貼文與影片的新留言（含觀眾回覆我們的訂閱連結留言；不含「訂閱」關鍵字、已回過、只有貼圖的），Gemini 寫 15–60 字的建議（不給投資建議、不編數字、中立），Telegram 卡片「✅ 送出／🔄 換一個／🙈 不回／打開留言」，直接回覆卡片＝用自己的字回覆；送出前確認粉專沒回過、先寫後台紀錄 `fb-reply`。順便修好 `adminLog` 不認得 `chat-action`（AI 助理的「✅ 確認」按了一定會寫「後台紀錄寫不進去」）（[docs/admin.md](docs/admin.md)〈留言回覆〉） |
| v8.30 | 2026-12-04 | **後台發文時間表、澳洲時間**（使用者：「我想要知道所有平台、所有內容發文的時間序」「顯示澳洲時間（台灣時間）」「雪梨時間寫墨爾本時間」）：左邊選單〈內容〉加〈發文時間表〉——所有平台（TG、Threads、FB、IG、YouTube、Email、LINE）的圖文、早上／傍晚影片、精華 1–6、英文影片、三個時段的每日報照時間排成一條時間軸，實際發出時間＋各平台 ✓／✗＋觀看，還沒發的寫「約 HH:MM 預定」，下面一週總覽每一種內容每天幾點發。首頁照 FB 首頁改：最上面各平台追蹤人數，主欄換成今天的發文時間軸，拿掉和〈影片〉〈今天的流程〉重複的「最近的影片」與狀態點。後台的時間一律「墨爾本時間（台北時間）」，可換布里斯本、阿德萊德、伯斯。Apps Script `adminOverview` 的 `social` 多給 `events`（每一次發文一筆）。見 [docs/admin.md](docs/admin.md)〈發文時間表〉 |
| v8.30.1 | 2026-12-04 | **時間都改墨爾本（台北）**：值班助理 Telegram 訊息（下一步、過了幾點還沒收到、最後一次檢查、下一份週報）用 `rules.js` 的 `ownerHm`；Telegram 對話助理回覆時間寫墨爾本、括號附台北；〈運作方式〉一天的時間表照現在的排程重寫（精華 1–6、傍晚影片、YouTube、英文短影音暫停 FB/IG/Threads），時間顯示墨爾本（台北） |
| v8.30.2 | 2026-12-04 | **省 GitHub 執行時間**（使用者看了帳單：這個月 4 天用了 $3.05／$12，照速度 12/16 用完，用完自動工作會停）：網站部署的 PDF 做過的存快取（`tool/build_pdf.js` 的 `PDF_CACHE`＋actions/cache，HTML 沒變就沿用，原本每次 46 份重做 84 秒）；和上一次成功部署比，後台檢查、Pages 金鑰同步、IndexNow 只在相關檔案有改時才跑（手動部署全部照跑；改了 secret 要手動跑一次 site）。曝光數字白天多抓兩次（台北 12:07、18:07，使用者同意），學習快照只在 23:30 記；後台影片成績和「沒被推送」改成發出滿 24 小時才判斷 |
| v8.30.3 | 2026-12-04 | **英文短影音停做、傍晚那支不再重做影片**（使用者：「英文影片現階段我認為可以完全不做了」）：routine 18:00 那次只寫英文美洲版，不寫 en/short.json；short.yml 推上英文稿不觸發；Apps Script 紐約 8 點不再發（`SHORT_EN_ON = false`）；後台、值班助理把英文短影音標成「已停做」（`rules.js` 的 `SHORT_EN_STOP`）。傍晚那支定時發文時，網址上的影片和稿子指紋（`日期-b.sha`）對得上就直接發，不再重做一次（每天省約 5 分鐘；英文每天再省約 5 分鐘）。另修：Cloudflare 讓瀏覽器把 rules.js 存 4 小時，新後台配舊規則檔時發文時間表整頁空白；部署時在 rules.js 網址後面加內容版本號（site.yml Collect files） |
| v8.31 | 2026-12-05 | **學豪享生活：片尾叫人按追蹤、台股收盤系列、有一個人在說話**（使用者看了同類粉專豪享生活 11 月起號到 5,000 追蹤，同意「1、2、5 可以」）：短影音最後一句改成「覺得有用，按個追蹤，明天見。」，念這句時 `tool/explainer/player.html` 的 #outro 蓋上「按讚、分享給朋友、＋追蹤」字卡（0.9 秒手指點追蹤、1.3 秒變「✓ 已追蹤」；短版不出現），`check_short.js` 收新句、舊稿照算（quality #44 改）；題目台股優先：早上那支找開盤前角度，傍晚那支交易日固定「今日台股收盤」（`series` 台股收盤），新工具 `tool/twse_close.js` 從證交所官方 JSON 抓收盤、盤中最高最低（反轉）、漲跌家數、類股、0050／台積電一張多少，直接給 evidence 與 derived（含旁白念的整數），測試 `tool/test_twse_close.js`；旁白第一人稱「我」，名字待使用者定。清晨那 6 支短版和時段照舊（使用者：「3 繼續」） |
| v8.31.1 | 2026-12-05 | **短影音換女聲 Laomedeia**（使用者：「我希望是女生的聲音，請參考豪享生活的女生聲音」）：量了豪享 12/2 收盤 Reel 的旁白（音高中位數 220 Hz、語速和 Charon 差不多），試聽的 8 個女聲裡 Laomedeia 音高、音域、語速最接近；`short_video.py` 的 `GEMINI_VOICE` 從 Charon 改成 Laomedeia。旁白快取的 key 含聲音，不會拿到舊的男聲。試聽檔 handoff/女聲試聽_2026-12-05 |
| v8.31.2 | 2026-12-05 | **女聲改 Despina、人設「小五」、音量調到 -14 LUFS**（使用者聽完女聲試聽：「1 不錯但聲音很低，我會選 4」「小五可以」）：`GEMINI_VOICE` 改 Despina；結尾句改「我是小五，覺得有用，按個追蹤，明天見。」（check_short 的 BYE8，舊句照算），追蹤字卡上方寫「小五｜早上五分鐘」；routine 旁白規則：名字只在結尾自我介紹、中間最多一次「小五幫你算了一下」，第一句不自我介紹。成品原本約 -17 LUFS（比別的短影音小聲），`tool/explainer/voice.py` 的 `loudnorm()` 把接好的旁白用線性增益調到 -14 LUFS、峰值 -1.5 dBTP，主影片和短版都經過；本機整支試做 -14.1 LUFS、長度不變 |
| v8.31.3 | 2026-12-05 | **短影音漲紅跌綠**（使用者問「還有什麼要模仿」，對照豪享生活時發現：我們漲的數字是萊姆綠、跌的用紅色，台灣人會看反；週一第一支台股收盤前修好）：`player.html` 支援 `head_dir`、counter／formula 的 `dir`、bars 列第 5 欄、split 欄第 3 欄、chips 的 tone 寫 up（紅）／down（綠）；`check_short.js` 擋錯的值、「台股收盤」沒標會提醒；routine 6.6b 寫進場次規則；quality #45 |
| v8.32 | 2026-12-05 | **收盤影片早點發、共鳴句實驗**（使用者看了豪享生活的對照清單，選「1、2、4」）：① routine 寫英文歐洲版和傍晚短影音那次從台北 15:00 改 14:00（cron 要改成 `CRON_TZ=Asia/Taipei 0 8,14,18 * * *`，換夏令時間也不用改；只有使用者能在 claude.ai 改，改好前仍 15:00 跑、照樣相容），`tool/twse_close.js` 加 `--wait`（證交所約 14:30 更新完，最多等 25 分鐘）；Apps Script 傍晚那支 15 點起網站有落地頁就發（原本 17 點），那一小時的精華順延；後台、說明同步。交易日收盤影片預計 15–16 點多發，原本 17–18 點。② 自動實驗 E4「加一句共鳴（存股族的心情）」排進待測試，`source: user` 排在驗收之後、其他之前（`experiments.js` PRI），E1、E2 有一個結束就開始；short.json 的 `resonance` 要是旁白原句（check_short） |
| v8.32.1 | 2026-12-05 | **人設名字改「小午」**（使用者看了另外找人畫的主播插畫：「我覺得這個蠻好的，然後改成小午」）：念起來和「小五」一樣，字幕、片尾字卡（`player.html` #outro）、routine 旁白規則改寫「小午」；`check_short.js` 結尾句 `BYE9`＝「我是小午，覺得有用，按個追蹤，明天見。」，`BYE8`（小五）的稿子也算過；`test_clips.js` 補測。大頭貼用使用者找人畫的那張（不在 repo 裡） |
| v8.32.2 | 2026-12-05 | **聲音換年輕女聲 Leda**（使用者：「小五太老了、聽起來有點男生」→ 量了 Despina 會掉到 141 Hz、風格是財經節目主持人；做 4 個年輕女聲試聽，使用者選「1_Leda_年輕」）：`GEMINI_VOICE = 'Leda'`；3.8 的風格 `GEMINI_STYLE_38` 和舊模型的 `V6_STYLE` 都改成「二十出頭的年輕女生，聲音明亮、甜、帶著笑意」。旁白快取的鍵含聲音，換聲音會重念 |
| v8.32.3 | 2026-12-05 | **小午只在片尾出現**（使用者：「我認為片尾就好」「重點還是內容」，看過前後對照圖說可以）：`player.html` 的 #outro 字卡最上面加小午的圓形頭像（`tool/explainer/xiaowu.jpg`，使用者找人畫的主播插畫，照整顆頭置中裁切、萊姆綠框、淡入時輕輕放大），字卡間距縮一點放得下；內容畫面不變。另修正 v8.32.1 把文件裡「從小五改」誤寫成「從小午改」 |
| v8.32.4 | 2026-12-05 | **置頂自我介紹片、短影音語速放慢**（使用者：介紹片「這個速度非常可以，聲音也有高低起伏，之後都用這個設定」）：每日短片兩種語音風格都改「語速比平常慢一點、每句講完稍微停一下」、場間停頓 0.35 → 0.6 秒，旁白超過 86 秒整支加速放進 88 秒上限（`voice.py`）；畫面進度條移到最上緣、長字幕在逗號斷兩行；自我介紹片的稿子與真實截圖在 [tool/explainer/intro/](tool/explainer/intro/make.py)（新聞卡堆 → 一封信、附原始網址、Email／LINE、網站訂閱）。見 [docs/shorts-v6.md](docs/shorts-v6.md)、待驗證 32 |
| v8.33 | 2026-12-05 | **確認信提醒**（使用者：「兩天了還沒點確認信，這種情況我認為可以自動去提醒他們」）：Apps Script `remindPending`（每小時的 `waveTick` 呼叫）對滿 24 小時、7 天內的待確認讀者在當地 8–21 點寄一次提醒（主旨「還差一步：確認訂閱早上五分鐘」，按鈕同確認信，請讀者在垃圾郵件找到時按「不是垃圾郵件」），寄過的記在指令碼屬性 `confirm_reminded`；後台讀者詳細頁新增〈確認信〉卡片（提醒寄了沒、Brevo 送達 `brevo.confirm`），首頁提示補上會自動提醒。`test_code_gs.js` 加提醒測試 |
| v8.33.1 | 2026-12-05 | **待確認的讀者不能從後台恢復訂閱**（使用者同意修）：以前讀者詳細頁對待確認的人也顯示「恢復訂閱」，按下去他沒按確認信就開始每天收信（可能是別人打錯的信箱）。現在待確認的人不顯示這個按鈕，Apps Script `adminAction` 也擋下 `resume`，只留給已取消的人；`test_code_gs.js` 加測試 |
| v8.36 | 2026-12-05 | **E5 改成 15 秒以下對現在的長度、比每支帶來的追蹤；〈自動迭代〉五步都能點**（使用者：「以每支影片來說 97/13 遠遠大於 38/10」「<15 比 30 以上好，這就可以是個 A/B test」「這幾個每個應該都要可以點，我要看到」）：`tool/experiments.js` 新指標 `follows`（每支 72 小時的追蹤數，同一天兩支相減）、`live.proposed`（這 7 天提的）；`check_short.js` 的 `length` 改成 `"15s"`（2 場、38–50 字）；15 秒版那支 `short_video.py` 不另外做短版；E5 排到待測試第一個；後台五步點了展開清單 |
| v8.37 | 2026-12-05 | **精華加量：每支影片剪 4 段、一天 8 支，主影片長度照舊**（使用者：「以每支影片來說 97/13 遠遠大於 38/10」、選「主影片照舊、精華加量」）：clips.py `N` 3→4；Code.gs `CLIP_PER`、`CLIP_PLAN`（一大早 3、4、5 點昨天傍晚那支的精華 6、7、8；9、15、16、17 點早上那支的精華 1–4；傍晚完整版 45 分鐘後精華 5）；short_post.js 5–8＝傍晚那支；clips.yml、wave.js 收 1–8；後台時間表照日期（12/5 以前 6 支的編號照舊顯示）。E5 從「主影片 15 秒 A/B」改成一筆用現有數據決定的已上線紀錄（`design: "data"`）：〈自動迭代〉④ 看得到，⑤ 12/22 驗收看每天帶來的追蹤（新的 `verify_metric: "daily_follows"`；掉兩成以上私訊等使用者決定，不自動改回）。test_code_gs、test_clips（段數五處一致）、test_experiments 16。一天多 2 支精華：Actions 約多 6 分鐘、YouTube 上傳一天約 10 支 |
| v8.37.1 | 2026-12-05 | 後台 ④⑤：用現有數據決定的標「用現有數據決定，已上線」，還沒驗收的寫出驗收日看什麼 |
| v8.37.2 | 2026-12-05 | **用現有數據決定的改成每晚重算**（使用者：「很像是直接寫死的，而不是跑出結果然後還會去再進行回測」）：`tool/experiments.js` `trackData` 每晚寫 `result.track`：依據重算（精華對主影片每支的追蹤、精華比較好的機率、拿掉最多那一支還成不成立）、上線後到今天每天帶來的追蹤（72 小時以上）、新加的第 4 段每支的追蹤；驗收完也繼續算。後台 ④⑤ 列出這三行和最後重算日，機率不到 95% 標「依據還不夠穩」。重算 E5：精華比較好的機率 72%，12/2 那支佔精華追蹤 70%。test_experiments 17 |
| v8.38 | 2026-12-05 | **參考成熟產品：規則先定好、結果只由程式寫、誰決定的看得出來**（使用者：「這樣的結果很明顯是 AI 寫的」「去參考其他別人的成熟產品」，選 1–3 改、精華維持每天 8 支）：實驗開始時鎖住 `protocol`、判定照它（Eppo／GrowthBook）；`result.by` formula／rule／user，你決定的只能用 `experiments.js --decide` 寫、附原話和快照（Statsig Make Decision），E5 改用它重寫；新的 `tool/check_experiments.js`（docs.yml、每晚）擋手寫的結果和開始後改規則；後台五步、每筆結果、時間軸標「公式」「AI 判斷」「你決定」，每一步最上面寫規則、正在測的列出鎖住的規則（Google Ads 修改紀錄）。test_experiments 18 |
| v8.39 | 2026-12-06 | **短影音選題改回新聞為主**（使用者：「目前抓的發文方向改得不太ok」「好，改回新聞為主」）：`routine/prompt.txt` 6.6 選題拿掉「台股優先」，題目是剛發生的新聞（意外的大數字＋台灣會怎樣），錢包換算降成中間一場、能用地圖和對照就不只放數字卡；6.6b 交易日不再固定做收盤，大漲大跌講得出原因才做；`routine/short-logic.md` 第一節、playbook R9、docs/shorts-v6.md 同步。根據：12/2–12/3 新聞題 FB 54,700、29,200 次，12/4–12/5 錢包題與收盤 220–2,300 次 |
| v8.40 | 2026-12-06 | **後台加〈選題〉、左邊選單 16 項合成 12 項**（使用者：「選題在後台也需要一個分頁，因為一天就兩個大的，怎麼選才有流量也是很重要」「但現在分頁又很多」，選「合併＋加選題」）：〈選題〉看今天兩支選了什麼（類型、三關、寫之前想過的候選題和沒選的原因）、哪一類題目有流量、最近 3 週每一支的 FB 觀看與追蹤、之前影片提過還沒到的日子、同類最近特別紅的（`admin_bundle.js` `topics()`、`test_topics.js`）；寫稿多寫 `kind`、`self_review.topics`（check_short 提醒），之前的類型補在 `research/topic-kinds.json`。選單同一類的頁面放在同一項、頁面上方小按鈕切換（自動迭代＋研究、訂閱者＋訂閱人數、讀者意見＋主題熱度、今天的流程＋每日紀錄、管理者＋運作方式），網址不變。`check_admin.js --dark` |
| v8.41 | 2026-12-06 | **流量警示：2 支影片＋8 支精華都沒起來就私訊**（使用者：「如果兩篇影片的流量都很差，就應該要有警覺才對」「就是 2+8 的流量都很差的時候」）：`tool/traffic_alert.js`，沒起來＝那天 FB 沒有一支破 3,000 次、合計不到 5,000 次（12/2、12/3 有起來，12/4、12/5 沒有）；reach.yml 台北 12:07 那次看昨天、私訊「📉 流量警示」（原因：FB 沒推或推了但滑走），後台〈選題〉最上面紅框，寫稿 routine 先跑 `traffic_alert.js routine`，有警示就只挑新聞事件。`test_traffic_alert.js`、docs/reach.md〈流量警示〉 |
| v8.42 | 2026-12-06 | **流量警示時自己換方向**（使用者：「如果有警告我覺得你也需要自己去換方向」）：每天的成長迭代〈〇之零〉看到警示就找沒起來那幾支的共同點、換方向（新聞為主的底線下先換角度，連兩次沒起來才換題目類型），改 `routine/short-logic.md`〈目前的方向〉、私訊換成什麼、3 天後回頭看；寫稿 routine 的警示改成列出沒起來的題目、上一次起來的那支，照〈目前的方向〉寫。精華：設計是每天 2+8，12/6 只有 2+7（12/5 傍晚那支在改成每支 4 段之前剪的，只有 3 段），12/7 起 2+8 |
| v8.42.1 | 2026-12-06 | **流量警示放上首頁待辦、文件補齊**：後台首頁〈待辦事項〉最近一天 2 支影片＋精華都沒起來時多一條紅色「流量警示」（合計觀看、看起來的原因，點「看選題」）；資料和〈選題〉同一份 bot.json，背景抓完再畫。待驗證 36–39 加上表 |
| v8.42.2 | 2026-12-06 | **修好 reach.yml**：v8.41 加流量警示時一行斷掉，整個檔案不能跑（推送時報 workflow file issue），台北 12:07、18:07、23:30 的排程都會停；修好時還沒漏到任何一次，試跑通過。docs.yml 加上所有工作流程檔的格式檢查，以後斷掉推上去就會擋 |
| v8.43 | 2026-12-06 | **影片回到日報三件事、FB 不推的時段改掉、同一件事 7 天內不再講**（使用者：「最近流量還是挺差的，做了這麼多問題在哪」→「照三項改」；「請不要著重在台灣，而是要回到我本來做的，就像我日報的那三大項一樣，現在影片的品質並不好」）。查到的問題：12/4–12/6 FB 23 支影片有 11 支不到 30 次觀看，同一支在 IG 照常 100–170 次＝FB 沒推。① 傍晚那支改回 17 點起（15 點起的兩天各 10、12 次，17 點時 559、827 次）② 精華 1 不再接在完整版後 45 分鐘（開頭一樣，連三天 10–25 次），改成隔天 6 點發 ③ `check_short` 擋 7 天內講過的同一件事（比題目用字，12/6 傍晚重講 12/3 的中油凍漲只有 12 次），有新進展寫 `self_review.follow_up` 只提醒 ④ 寫稿 6.6／6.6b、`short-logic.md`、R9：題目從當天日報「今日重點」三件事裡挑，像日報那樣講（發生什麼→為什麼→可能影響什麼），台灣有實際關聯才講，換算不再每支都要（`check_short` 拿掉 formula 必填）；選題三關第一關「台灣」改「日報」。後台時間表、Apps Script、測試同步。待驗證 36、40、41 |
| v8.43.1 | 2026-12-06 | **選題兩個標準：共鳴、新知**（使用者：「重點是 1 大家要有共鳴 2 影片真的有內容，是大家不知道但需要知道或是好奇的」）：寫稿 6.6 三件裡挑最有共鳴（跟他生活有關：美元定存與保單、存股、退休金、房貸、加油）、最有新知（原因、標題沒寫的數字、矛盾、事情怎麼發生的）的那件；self_review 多寫 `resonance`、`learn` 各一句，沒寫 `check_short` 會提醒；三關 12/7 起改成日報、共鳴、新知，自評四項的後兩項也改成共鳴、新知；後台〈選題〉卡片列出共鳴、新知。`short-logic.md`、R9 同步 |
| v8.43.2 | 2026-12-06 | **選題放寬：三件事為主，日報其他則明顯更強也可以**（使用者：「照建議放寬」）：回看熱門，4 支都同時有共鳴和新知；最大的南韓出口（FB 46,664 次）是英文亞洲版的，不在當天中文三件事裡。寫稿 6.6／6.6b、`short-logic.md`、R9、成長迭代同步；self_review 寫 `from`（今日重點、日報內文、英文亞洲版），不是今日重點要寫 `why_over_three`，`check_short` 會提醒；後台〈選題〉卡片列出來源 |
| v8.55 | 2026-12-19 | **後台〈設定 › 額度〉**（使用者 2026-12-19：要圖示化目前用了多少、百分比、多少以後不建議繼續用）：`lib/quota_live.mjs`（`/admin/api/quota`，打開時即時查）GitHub 今天執行次數、Facebook API 用量 %（回應標頭）、YouTube 從太平洋午夜起上傳數、Gemini 語音這一輪（台北 16:00 起）各模型次數（`tool/short_video.py` 每支寫 `日期[-b]-tts.json`，`short.yml` 帶上）、Email 訂閱數對 Gmail 500；`tool/quota.js` 每項的上限、警戒線、超過怎麼做；Claude 用量讀不到，`data/quota/claude.json` 在 Claude Code 工作時更新。**傍晚獨立短片畫面精緻化**（只有 `solo`，早上那支不動）：每支自己的兩行大標題（`head`／`head_hl`，check_short 擋）、數字卡放大置中＋亮綠光框、字幕裡數字上亮綠色、全部同一套黑體（使用者 12-19：「算了 全部同一套黑體」）；修 `short.yml` 只帶 c1–c4（第 5、6 支會 404） |
| v8.54 | 2026-12-19 | **傍晚改發 6 支獨立短片**（使用者 2026-12-18：「為啥不要直接獨立做更短的影片」→「照這個方式做」；12/02–12/17 FB 精華占觀看 87%、追蹤 84%，破 1,000 的 7 支精華都是 10–13 秒）：早上那支照 12/03（對照組）；傍晚 `b/short.json` 寫 `"solo": true`，6 場 beat 各是一支獨立短片（4–5 句、28–52 字、4 個以上數字、第一句單獨看得懂、自己的 caption、tags；`tool/check_short.js` `soloCheck`）＋最後一場 question（不發）。完整版不發（`tool/short_post.js`），`tool/explainer/clips.py` 6 場全剪（片尾「每天更多在早上五分鐘」），當精華 5、8、9、10（當天 18–21 點）與 6、7（隔天 3、4 點）發（`apps-script/Code.gs` `CLIP_PLAN_SOLO`；`functions/mail/wave.js`、`clips.yml` 收到 10）。後台〈影片品質〉加〈獨立短片 vs 剪出來的精華〉；監控把傍晚完整版標「改發獨立短片」 |
| v8.56 | 2026-12-20 | **FB 一天 6 支、每支隔 3–4 小時**（使用者 2026-12-20「照這個改」，12/21 起）：12/02–12/18 FB 97 支 Reel，跟上一支隔 1 小時以內的 41% 觀看不到 30（FB 沒推），隔 3–4 小時的 0%；一天 8–10 支的日子死片 50%、2–7 支 5%；12/20 一天 9 支一半個位數。台北 3、6、12 點＝昨天傍晚第 2–4 好的獨立短片（精華 6、7、8），9 點早上完整版，16 點精華 1，20 點今天傍晚最好的獨立短片（精華 5）。拿掉精華 2、3、9、10 與完整版後緊接的精華 1。`tool/explainer/clips.py` 獨立短片照分數排；`apps-script/Code.gs` `CLIP_PLAN_SPACED`；後台時間表同步。12/26 比死片比例與每天總觀看 |
| v8.57 | 2026-12-21 | **同一主題一天最多 2 支**（使用者 2026-12-21「照這個改」）：FB 洞察 12/18 完整版「台灣央行升息」1,096 次（99% 非追蹤者），同一件事剪的精華 1、2 只有 3、7 次，三支死片都沒有任何限制提示；Meta Reels 系統卡把「與其他 Reels 的相似度」列為依據（研究報告 handoff/reports/FB Reels 推薦演算法研究.md）。早上那支不再剪精華發，16 點改發昨天傍晚第 5 好的獨立短片（精華 9）；`b/short.json` 每支多寫 `field`（12 個領域之一），6 支各不相同、tags 不能重疊（`tool/check_short.js` `soloCheck`，routine 6.6b） |
| v10.21 | 2026-12-30 | **「供應鏈分析」一律改叫「早晨日報」，標籤照主題色**（使用者：「不要寫供應鏈分析 都改成早晨日報」「早上五分鐘應該要是綠色 早晨日報是橘色」）：後台、網站選單和 `/supply/` 頁面、Telegram 通知、助手都換；網址不變。排程裡網站那篇標早晨日報、項目寫「文章」；〈總覽〉兩列合成一列 |
| v10.22 | 2026-12-30 | **早上的後台報告改成數字放最前面，加澳幣匯率；後台多一格〈匯率〉**（使用者：「我後台東西有點多 所以我需要你每天早上寄前一天的最重要資訊 像是瀏覽量 追蹤數 等等」「包含匯率一起包含在裡面可以嗎」）：主旨就是昨天的觀看、新追蹤、澳幣價格；觀看改算「這 24 小時多了幾次」，舊影片昨天又被看的也算；寄之前先叫 reach.yml 更新數字（`only`，不記學習紀錄、不跑警示和實驗）；匯率在 `lib/aud.mjs`，信、後台、助手同一份，直接讀國泰、玉山官網和台灣銀行歷史牌告，不用 AI 查 |
| v10.23 | 2026-12-30 | **早晨日報的動畫也發到 YouTube，獨立的頻道**（使用者：「我覺得早晨日報也要放到YOTUBE」「YOUTUBE帳號要不一樣 跟fb同一個概念」）：Facebook 那支發出後，同一支自動傳上去；觀看和訂閱另外算，後台、早上的信都看得到；授權只要點一次連結，不用貼金鑰（`tool/morning_youtube.js`，[docs/watch.md](docs/watch.md)） |
| v10.24 | 2026-12-30 | **早上的信重新設計，改叫「昨天的成績」**（使用者：「這個可以改得漂亮一點嗎 然後 後台 這個詞讓我很不想點進去」）：一個大數字和平常比幾倍、最多人看的 3 支放影片封面、早晨日報和澳幣並排、澳幣多一條線看現在在一年的哪個位置；信裡不出現「後台」（`tool/boss_mail.mjs`） |
| v10.25 | 2026-12-30 | **「後台」改名「我的一天」**（使用者：「後台 這個詞讓我很不想點進去」「改成我的一天」）：App 和網頁上看得到的字都換掉，網址 `/admin/`、功能、程式註解和試算表的分頁名稱不動 |
| v10.26 | 2026-12-30 | **左上角改放當天日期，圖示和分頁標題叫「今天」**（使用者：「我是當天日期」）：照墨爾本時間，過了半夜會自己換；〈總覽〉首頁重複的日期拿掉。文件裡的「後台」就是這個網頁 |
| v10.27 | 2026-12-30 | **早晨日報有自己的〈成果〉，YouTube 觀眾放進來，停發的平台整個關掉**（使用者：「早晨日報也應該跟早上五分鐘一樣 有fb YOUTUBE的成果」「ig THREADS用不到的也可以關一關」「Threads 我就沒用了 幹嘛還發」）：早晨日報多一頁〈成果〉（FB 和 YouTube 的觀看、追蹤、每支成績、誰在看）；〈受眾〉的年齡、性別、國家改成 FB 和 YouTube 並排，每天自動抓；排程、日曆、製作方式漏寫 YouTube 的都補上；Threads、Instagram、Telegram 頻道不再抓數字、不再更新權杖、畫面上不列，元旦賀圖也不發 Threads |
| v10.28 | 2026-12-30 | **早上的信「昨天的成績」裡，早晨日報自己一塊**（使用者：「早晨日報是不是也要把成績放上來」）：昨晚那支動畫的觀看（FB、YouTube 各多少）、封面、追蹤和訂閱、前兩支到現在的觀看；澳幣改和 76 人並排，整封還是最多 5 塊。原本半格小字，還跟澳幣擠在一起 |
| v10.29 | 2026-12-30 | **早上的信改成每天墨爾本 9:00（台北 6:00）準時寄**（使用者：「準時每天9點寄好了」）：GitHub 的排程常晚好幾小時（12/29 晚到 10:19），改由 Apps Script 每小時的 waveTick 先叫，等到 9:00 整才寄；GitHub 排程留著當備援，一天還是只寄一封 |
| v10.30 | 2026-12-30 | **早晨日報的 YouTube 準時上**（使用者：「早晨日報 沒有上傳到youtube」）：Facebook 台北 18:00 發了，傳 YouTube 靠 GitHub 的 18:10 排程，18:36 還沒跑（前一天晚 7 小時）。改由 Apps Script 每 15 分鐘的觸發器在 18:03 以後叫（最晚約 18:18），19:00 以後再叫一次補漏（`apps-script/Code.gs` 的 `filmTick`、`functions/mail/wave.js` 的 `film`），GitHub 排程只當備援 |
| v10.20 | 2026-12-30 | **後台標出是哪個粉專發的，補上最近新做的東西**（使用者：「完善目前的後台」「我希望可以標註這個哪個平台發的，早上五分鐘還是早晨日報」）：排程、日曆、首頁、文章每一則都標「早上五分鐘」或「早晨日報」（規則在 `timeline.js` 的 `acctOf`）；開始抓早晨日報每支動畫的觀看和追蹤人數，和早上五分鐘分開算；短片發出前就看得到標題（`tool/clip_titles.js`）；自動工作清單補上短片、追蹤頻道、動畫、英文、總覽信、專案進度，會重複發文的不給重跑。順手修掉三個錯：第 10 支短片的觀看被算到早上影片、昨晚的供應鏈貼文被列在今天凌晨、做好還沒發的動畫數量寫 0 |
| v10.19 | 2026-12-30 | **供應鏈文章改成一件事講到底、口語一點**（使用者：「我實在看不下去」「好一點，但希望稍微口語化一點」）：從一件奇怪的事開始往上下游問，拿掉一定要 4 個小標、2 張表的規定；新文章的查證紀錄要有「去 AI 味清單」（用 sepia 列的毛病），沒有就不能上線；記憶體那篇重寫成美光買銅鑼廠；使用者看完說「這版還不錯喔 我會想讀下去」，當成範本，AI 資料中心的錢也照著重寫成 Meta 的園區 |
| v10.18 | 2026-12-30 | **三關改成一天 2 支**（使用者：「2/6 一天2隻，其他4隻就是較寬鬆的世界X台灣，但後台要註記一下哪些是嚴格哪些是寬鬆」）：每場寫 `tier`（strict 2 支、loose 4 支），只有嚴格的查三關；找過 3 個題目還不行寫 `strict_short`、改做寬鬆的，一樣 6 支。出片時標記不對只提醒，只有錢包換算會拿掉。後台〈選題〉〈發文時間表〉〈出片流程〉、影片清單都有標，〈選題〉比兩種的成績 |
| v10.17 | 2026-12-30 | **規則變嚴，傍晚一樣維持 6 支**（使用者：「我知道變嚴格，但我還是希望維持一樣的量」）：選題時多留 2 件不靠台灣公司的備用題目，不合格就換題目補滿；寫稿時要記下換過的 3 個題目（`drop_tried`），程式才准少一支。12/22–12/29 的 48 支裡只有 7 支在講台灣上市櫃公司，三關只管這些 |
| v10.16 | 2026-12-30 | **打開短片選題三關**（使用者看過名單：「照這 94 家打開」）：傍晚短片講到台灣上市櫃公司，只能做 `research/known-companies.json` 的 94 家，不講股價營收，7 天內不重複同一家，要寫 `care`（看完會改變什麼看法），沒過只拿掉那一支。寫稿前先跑 `node tool/topic_gate.js DATE` 看哪些公司可以做；後台〈選題〉列出每一句 `care` 給使用者抽查。12/22 以來的 7 支舊稿試算，只擋掉欣銓 |
| v10.15 | 2026-12-30 | **選題規則改成程式擋**（使用者：「那你要怎麼讓這兩個規則嚴格執行」→「照這樣做」）：錢包換算由 `tool/topic_gate.js` 查旁白、畫面、貼文說明，傍晚 12/30、早上 12/31 起；傍晚有問題時只拿掉那一支，其他照發，不再 6 支全停。用 12/02 以來的舊稿對過，抓到的都是真的換算，匯率、油價新聞不會誤擋。三關也做好了（公司名單、股價營收、7 天內講過、要寫 `care`），名單在 `research/known-companies.json`，**先關著，等使用者看過名單才打開** |
| v10.14 | 2026-12-30 | **短片選題收緊**（使用者：「我覺得跟現在做法沒有差很多 而是更精準吧」）：公司大動作雷達挑的題目要過三關，買股票的人認得這家公司、知道後會影響他怎麼看手上的錢或股票、還沒聽膩，沒有合格的那天就不挑；早上和傍晚都不能有錢包換算（「是一定要的標準」），`kind` 寫錢包換算會被擋。支數、時段、畫面都沒動。三關是看過舊影片才整理的，還沒驗證，2027/01/10 和「世界 × 台灣」一起看 |
| v10.13 | 2026-12-29 | **〈研究員〉加三級分類、兩平台對照**（使用者：「兩個都加」「每天自動更新」）：Facebook 影片分成爆款、破千、一般、沒被推出去，看每一級帶來多少追蹤；同一支影片在 Facebook 和 YouTube 是不是都破千，和純靠運氣比；改發法前後多一列「破千的比例」。第一次的結果：9 支爆款帶來 90% 的新追蹤，兩邊都破千的 3 支、和運氣差不多。寫稿、發片、規則都沒動 |
| v10.12 | 2026-12-29 | **傍晚短片：每一句都要接上一句**（使用者看台積電 3,650 億那支：「這稿子也太爛 每一句都沒什麼關係」，看過改寫後「好」）：先找觀眾最想問的問題和有來源的答案，找不到就換題目；每場多寫 `story`、`flow`，沒寫會被擋；規則裡原本的兩組範例自己也是把事實排在一起，換掉。12/30 那批起；12/29 那批 6 支改稿重做 |
| v10.11 | 2026-12-29 | **傍晚短片：大數字下面那一塊依題目變**（使用者：「現在的格式有點太單一」「依據現有的風格做得更好 但不是大改」，看過前後對照後「可以 都可以」；12/30 那批起）：同類數字比較加比例線、跟哪國有關放小地圖（第 0 秒就在）、跟哪天有關放時間線，只選一種；標題、大數字卡、顏色、字型不動。地圖範圍和標籤位置自動算。**注意**：和「6 支世界 × 台灣」同一天開始，1/10 的比較分不出是題目還是畫面的影響 |
| v10.10 | 2026-12-29 | **「本節目換算」有需要才放**（使用者看到早上那支「200 萬 ÷ 100 萬 ＝ 2 倍」：「這個很好笑 這不用換算吧」）：原本規定每支至少一場，12/17–12/29 早上每支都有，有些是硬湊的。改成心算不出來才放，整數倍的算式卡會被擋 |
| v10.9 | 2026-12-29 | **傍晚 6 支都用「世界 × 台灣」**（使用者：「我認為我需要有差異性」「現在可以 6 隻都用世界 X 台灣了」）：12/30 那批起，原本至少 4 支。只有台灣公司的名字不算（使用者看欣銓買設備那支：「這個跟台灣基本沒啥關係」），湊不到會寫原因、用平常的題目補，不停發；長度、時間、支數、聲音都不變。1/10 的成績改和 12/21 起的短片比 |
| v10.8 | 2026-12-29 | **供應鏈文章改成看完能懂整條供應鏈**（使用者：「我不需要理解觀眾」「我要藉由這個文章 完整理解這個供應鏈」「關鍵是內容要實用」）：拿掉「不分小標、不列點」，文章分層、有目錄和表格，必答原理、價格怎麼定、什麼數字先動、台灣公司在哪一層；記憶體那篇照這樣重寫，並更正「沒有查到記憶體廠出錢讓晶圓廠擴產」（美光同意支持環球晶 5 億美元）；網站、後台、FB、檢查程式和每天的排程一起改 |
| v10.7 | 2026-12-29 | **供應鏈文章不限字數，先把整條供應鏈弄懂**（使用者：「我希望不要有字數的限制，重點是要完全理解這個供應鏈」）：程式不再檢查字數，指令改成從原料到使用者一層一層查；雷射那篇從銦、基板、磊晶、雷射晶片到光模組重查重寫 |
| v10.6 | 2026-12-29 | **供應鏈文章改照使用者親手改的兩篇寫**（使用者：「還是很AI」）：拿 AI 原稿跟他的版本逐句比，他寫的是完整的書面中文、關係講明白、從現在的事講起，我們一直在裝口語；語氣範本換成他改的鳳凰城和無人車，字數 1000–1500 改成 600–1000，雷射、亞馬遜兩篇重寫 |
| v10.5 | 2026-12-29 | **供應鏈文章的自評分數拿掉，換成讀者檢查**（使用者：「我需要你越做越好 尤其是去AI」）：三篇自評都剛好 48 分及格，等於沒有擋；改成五題要寫得出答案，程式多擋「數字太密」（不帶數字的小句不到 70%）；雷射那篇換成一家美國公司把廠搬去北京、現在賣不回美國的故事，亞馬遜那篇重寫 |
| v10.4 | 2026-12-29 | **供應鏈文章寫完自己評分，過了才上線**（使用者：「你自己去評分好不好」）：程式量翻譯腔，再照六項評分表打分，48 分以上、沒有一項低於 7；語氣範本換成他說「像」的開頭；美光重寫成只講押金一件事，亞馬遜照同一套標準改過 |
| v10.3 | 2026-12-29 | **供應鏈分析裝了開源的去 AI 工具 sepia**（使用者：「我覺得要裝耶」）：放在 `.claude/skills/sepia`，每天的排程寫完會用它抓一次 AI 味再改；指令多三件事：找當事人的原話、刪掉預告句和總結句、不要每段都下結論；亞馬遜那篇用新做法重寫，順便改掉「很賺錢所以撐得過去」這個不嚴密的推論 |
| v10.2 | 2026-12-28 | **供應鏈分析整篇不用句號**（使用者：「句號的問題還是有」）：美光、亞馬遜兩篇拿掉 44 個句號，換一件事的地方改成分段；段落上限改回 180 字，檢查程式和測試看到句號就擋 |
| v10.1 | 2026-12-28 | **供應鏈分析寫得更深**（使用者：「AI 感依然很重」「整體完完全全不夠深入」，看過美光試寫稿後說「可以，照這個改」）：指令砍短重寫，字數 250–600 改成 1000–1500，題目只寫供應鏈，一定要讀財報或公告原文；程式多擋三件事（沒讀原文、查證紀錄少一塊、結尾套公式或跟以前重複）；美光新上線、亞馬遜重寫，鳳凰城和 AI 寫程式兩篇在 Facebook 排到最後當備用 |
| v10.0 | 2026-12-28 | **供應鏈分析每天自動配圖**（使用者：「上線，排程也接上」）：排程照圖文版寫文章和 `draw.json`，推上來以後 watch.yml 在雲端畫圖、存回、部署；有問題的那張拿掉，Telegram 會說。AI 寫程式那篇改成圖文版上線 |
| v9.9 | 2026-12-28 | **供應鏈分析圖文規範改成任何題目都能用**（使用者：「我之後是要排程的，所以你可能要調整一下」）：先分題目類型，每篇回答五個問題；圖改成九種固定版型（`tool/supply_kinds.js`），選版型、放道具、填字就能畫，程式檢查字數、重疊和數字出處；寫明自動跑時遇到問題怎麼辦。排程還沒接上 |
| v9.8 | 2026-12-28 | **供應鏈分析圖文規範＋後台〈製作方式〉**（使用者：「先確立目前這個文章跟圖文的規範，並在後台新增一個分頁」「之後會想要把這個圖文放在 FB 跟 YouTube」）：規範只有一份 `research/supply-style.json`，每條標是誰定的；畫圖程式 `tool/supply_art.js` 進專案，一次輸出網站橫式和社群正方形；〈設定〉裡過時的寫作規範拿掉 |
| v9.7 | 2026-12-28 | **鳳凰城那篇重寫成五段**（使用者：「讓完全不了解資料中心的小白，也能在 5 分鐘內理解」）：開頭先講資料中心是什麼，重複的刪掉，圖換成 7 張（用電 10 到 50 倍、時間軸、市府被兩邊求償是新的），來源 11 個；有配圖的文章可以用小標；使用者親自改的那版另存 `routine/supply-example.md` 當每天排程的範本 |
| v9.6 | 2026-12-28 | **供應鏈分析的文章可以放圖**（使用者：「自己去深入研究，畫出這個分析的邏輯圖」）：鳳凰城那篇配 6 張立體圖，封面不用影片縮圖；「不受新規限制」改寫成市府的說法，補上居民律師 11 月求償，來源多 2 個 |
| v9.5 | 2026-12-28 | **供應鏈分析刪掉解說句**：範本換成使用者第二次改的鳳凰城那篇，「這裡有個問題」「換句話說」這種帶著讀者走的句子不寫，讓事實自己產生衝突，結論不說滿；另一篇照樣刪 |
| v9.4 | 2026-12-28 | **供應鏈分析以使用者改寫的版本當範本**：鳳凰城那篇換成使用者親自改的版本，另一篇照同樣的思考方式重寫；指令加上新舊差在哪；這個專欄段落中間可以用句號，標題和段尾還是不放 |
| v9.3 | 2026-12-28 | **供應鏈分析寧可少寫**（使用者：「寧可少寫，也不要為了完整而塞入不必要的背景和數據」）：字數下限 400 改成 250；兩篇刪掉硬塞和硬接的段落；指令加上「先寫出最明顯的 AI 感在哪、為什麼，再動手改」 |
| v9.2 | 2026-12-28 | **供應鏈分析換成使用者給的寫作原則，更正一篇寫錯的因果**：8 條原則放進排程指令，衝突的舊規則拿掉；資料中心那篇寫「變壓器缺貨所以蓋在住宅區對面」，查證後不成立（地是開發商 2015 年就買的），標題和內文都換；AI 寫程式那篇改用史丹佛 8 月的新發現；指令加上核對主要因果 |
| v9.1 | 2026-12-28 | **供應鏈分析要有主次和自己的看法**（使用者貼來一份分析，說稿子像 AI 整理資訊）：動筆前先定一句「我最想講的是」，照它決定多寫什麼、不寫什麼；情緒用當事人真的說過的話；段落有長有短、可以用問號。兩篇重寫，指令跟著改 |
| v9.0 | 2026-12-28 | **供應鏈分析不要每句開頭都是連接詞**（使用者：「你的語氣很奇怪，每次都是前兩個字，很沒有人性」）：句子開頭放連接詞的比例，真人 14–21%，舊稿 38% 而且連續 6 句；兩篇重寫，指令拿掉叫它多用連接詞的那一行 |
| v8.99 | 2026-12-28 | **供應鏈分析少講重點、多一點補充**（使用者：「人類不會每一句都是重點，而是會有適度的補充」）：一篇最多 3 到 4 個重點，每個重點後面跟一兩句補充（東西長什麼樣、當事人的細節、大家都有的經驗、以前是怎樣），補充的事實也要查得到；兩篇重寫，指令跟著改 |
| v8.98 | 2026-12-28 | **供應鏈分析改用中文的想法寫**（使用者：「你不能用英文翻成中文的方式在寫，而是要用中文的思維在寫」「哪有人一句話這麼快就逗號的」）：一段只講一個主角、時間人事放同一句、講完一件再講下一件；兩篇從頭重寫，指令的換詞對照拿掉，改成動筆前先整篇讀真人文章 |
| v8.97 | 2026-12-28 | **供應鏈分析：前後句要真的有關係**（使用者：「第一句跟第二句根本沒有任何關係」）：毛病是查到的事實用逗號黏在一起，不只是用詞；兩篇逐個逗號重對，沒關係的搬走或刪掉，指令加上這個檢查 |
| v8.96 | 2026-12-28 | **供應鏈分析逐句改成講話的說法**（使用者：「用詞還是像 AI」「逐句挑出最不像人講的再改，結構和事實不動」）：12/26、12/28 兩篇拿掉寫報告的詞和太精確的數字，指令補 6 組改前改後，寫完每句用嘴巴講一次 |
| v8.95 | 2026-12-28 | **日曆會自己提案、自己開工**（使用者：「我需要助理真的告訴我他的提案」「但這樣我每次都要打開claude」）：週一週報順便看未來 4–8 週，最多提 2 個，傳到 Telegram 等他按；按了可以做，日期到了叫醒雲端 Claude 做；輪到他選照片、送出前確認才傳卡片，沒按「可以送」就不會送；祝福送完隔天自動報結果。`tool/project_run.js`、`lib/project_cards.mjs`、`routine/project-prompt.txt`、`photos.yml`，見 [docs/admin.md](docs/admin.md)〈日曆〉 |
| v8.94 | 2026-12-28 | **信件配色：品牌亮綠回來**（使用者：「我感覺色調有點太單一了」「我不是有亮綠色嗎」，看過前後對照圖選「用品牌亮綠」）：12/27 的 Gmail 深色模式修正把萊姆改成白字，連電腦版也一起改掉；改成把萊姆放在漸層裡再混色（`cLime`、`GMAIL_CSS`），電腦和手機、淺色和深色的 Gmail 都是萊姆（使用者手機截圖：「Gmail沒有顏色」）。「對你的影響」「建議收聽」改成萊姆小標籤加淺灰底，手機也看得到。每日信、英文版、網頁個人版、歡迎信同一套。見 [docs/email.md](docs/email.md) |
| v8.93 | 2026-12-28 | **供應鏈分析的用詞改成那一行的人在講的話**（使用者：「你的用詞依然非常 AI」「要去查看人類寫的文章，思考問題出在哪，尤其是供應鏈的」）：讀了 AI 出現以前的 PTT、方格子、今周刊，問題在比喻和轉折詞太多、交期產能營收卻沒講；兩篇重寫，指令附改前改後對照。依據在 docs/watch.md〈文筆的依據〉 |
| v8.92 | 2026-12-28 | **後台補上好聲音和半夜那支**（使用者：「後台也要更新喔」）：〈出片流程〉標出今天哪 3 支排到好聲音（`timeline.js` `fullVoice`，和 `clips.py` 同一張表、測試會比對），〈影片品質〉聲音說明更新，〈策略〉和日曆加「半夜多發 1 支」1/5 看結果 |
| v8.91 | 2026-12-28 | **供應鏈分析改成連著講**（使用者：「都很 AI，你都沒有逗號」「講了一些就換一句講，沒有將故事串聯起來」）：一段連著講、用逗號接，段落裡斷行或沒有逗號就不能上線；12/26、12/28 兩篇重寫，後一句都從前一句接下來 |
| v8.90 | 2026-12-28 | **好聲音每天換時段，1/10 和題材一起看**（使用者：「改成輪流，好聲音每天換時段，一天還是 3 支」）：完整版語音原本固定給台北 20、3、6 點那 3 支，有差也分不出是聲音還是時段。`clips.py` `full_order` 12/28 那批起 12 天一輪，每個題目順位在每個時段都一次完整版、一次輕量版，每天 2 支給世界 × 台灣；驗收從 1/3 延到 1/10（待驗證 57） |
| v8.89 | 2026-12-28 | **供應鏈分析的文筆和推論**（使用者：「我希望你的貼文跟人打的一樣，但因為要分析的是供應鏈，所以也要邏輯嚴密」）：對照 14 篇 ChatGPT 出現以前的真人產業文，舊稿的毛病是一行一個事實、每句一樣長、數字太密，沒有一條推論走到底。排程改成先把推論排成一條線再動筆，拿掉「一行不超過 45 字」的檢查；12/26、12/28 兩篇重寫，補了當地新聞的查證。依據和盲測的限制見 [docs/watch.md](docs/watch.md)〈文筆的依據〉 |
| v8.88 | 2026-12-28 | **傍晚 6 支全發，加台北 0 點，一天 7 支**（使用者：「為啥不是發 6 支」→「6 支全發，加台北 00:00 時段，6 支一起輪流換時段」）：12/21 起一天只排 6 個時段，第 6 支做好沒發；台北 20 點到 3 點空了 7 小時，補在 0 點，前後仍隔 4、3 小時。`Code.gs` `CLIP_PLAN_ALL6`（12/29 起，精華 10）、`clips.py` `solo_order` 12/28 那批起 6 支一起輪流；後台時間表、出片流程、額度同步。7 支是上限（一天 2–7 支的日子死片 5%，8–10 支 50%）；0 點沒有過去的數據，1/5 看（待驗證 60） |
| v8.87 | 2026-12-28 | **供應鏈分析改成先查證再寫**（使用者：「我不僅只是整理重點，而是去真的深入研究」「排程改成這樣的形式，等內容真的穩定了再放到 FB」）：影片只用來找出該研究的問題，Claude 雲端排程每天台北 05:00 左右上網查證、寫成 400–600 字短文，內文不提影片、頁尾列出資料來源，每個數字都要在查證紀錄裡找得到才能上線；12/26 資料中心那篇照新寫法重寫，舊稿「47 項投票都在選舉當天」是錯的，一起換掉。見 [docs/watch.md](docs/watch.md) |
| v8.86 | 2026-12-28 | **日曆改成 Google 日曆的樣子**（使用者：「仿造一下google 日歷」「顏色鮮艷一點」「應該是直接12/31-1/1排專案」）：有格線、彩色長條、〈我的日曆〉可以勾要看哪幾類；元旦祝福只排 12/31–1/1、春節 2/5–2/6，準備和看結果另外佔一天；元旦英文版定案。見 [docs/admin.md](docs/admin.md)〈日曆〉 |
| v8.85 | 2026-12-28 | **獨立短片畫面：一個大數字，最多再加一個對比，一開場就在**（使用者：「畫面資訊不能太多 不然會很亂」「加進去」）：`routine/prompt.txt` 6.6b 改成 `els` 只放 1–2 個 counter，`check_short.js` 太多時提醒、不擋；12/28 14:00 那批開始用 |
| v8.84 | 2026-12-27 | **後台〈總覽〉加日曆**（使用者：「直接在後台直接新增一個日曆如何? 除了既定的排程也可以放上你計畫的專案計畫」）：〈今日排程〉升級成月曆，看得到專案（元旦祝福）、提案（春節祝福）、現在的策略、每個試驗和實驗哪天看成績、到期日；專案點進去有進度，可以取消或點頭。`research/projects.json`、`tool/calendar.js`、`project.yml`，見 [docs/admin.md](docs/admin.md)〈日曆〉 |
| v8.83 | 2026-12-27 | **可以只換一支短片的畫面**（使用者：「重做南亞科 一開場就放大大的 134 億，旁白不動，其他 4 支照發」）：改完 `short.json` 的 `els`，手動跑 short.yml，action 選 build、`only` 寫第幾支（例如 4）；其他支沿用網址上的原檔，旁白沒吃到快取、或少帶一支就停下來不上線 |
| v8.82 | 2026-12-27 | **寫稿說明加兩組第一句改寫範例**（使用者：「兩組改寫範例放進寫稿說明，明天那批開始用，今天的照發」）：12/27 那批有兩支把跟台灣有關的重點放到第二句，`routine/prompt.txt` 6.6b〈最強的事放第一句〉下面放「原本 → 改成」，日期和「公布了什麼」移到後面；12/28 14:00 那批開始用 |
| v8.81 | 2026-12-27 | **節日祝福**（使用者：「放在日報超級奇怪 你單獨寄」「時間一到就發 依照當地時間」）：和日報分開的一封，一張真實照片的賀圖加一句祝福，2027 元旦起每個人在自己當地 0 點收到（Email、LINE），Facebook、Threads 在台北 0 點發。`tool/greeting.js`、`greeting.yml`，見 [docs/email.md](docs/email.md) |
| v8.80 | 2026-12-27 | **獨立短片不再照分數排**：拿 12/19–12/26 的 34 支對過，舊分數（數字多、大圖表多）和觀看沒關係，分數越高看完率反而越低（相關 −0.55，扣掉字數和順位後 −0.47、p=0.007）。改成 6 支發 5 支、不發的從沒有 `link` 的挑，時段和完整版語音每天輪流（`clips.py` `solo_order`），讓 1/3 比聲音、1/10 比題材時兩組條件一樣。要退回把 `ORDER_FROM` 改成 9999-12-31 |
| v8.79 | 2026-12-27 | **後台加〈策略〉**（使用者：「後台記得也要說目前的策略 以前的策略 等等」）：〈運作流程〉多一頁，現在的策略、同時在試的、11/22 起 6 段以前的做法與 FB 成績、為什麼換、已經停掉的。內容在 `research/strategy.json`，成績每次部署由 `tool/quality.js` 重算；〈出片流程〉〈影片品質〉的選題說明一起改成現在的 |
| v8.78 | 2026-12-27 | **傍晚 6 支至少 4 支「世界 × 台灣」**（使用者：「我希望至少研究出一個大方向」→「改成 4 支並上線」「前兩句就講到台灣」）：別人 43 個頻道約 3,700 支，標題有國際大咖又有台灣的比同頻道其他片高 17 分（名次 0–100，11 個頻道有 9 個；扣掉黃仁勳仍高 15 分），只有國際大咖沒台灣的低 6 分；自己 155 支，這類（不含漲跌行情）25 支 4 支爆、272 位追蹤，其他 130 支 4 支爆、197 位。12/19–12/26 的 43 支短片只有 6 支是這樣、32 支完全沒提台灣。稿子多一個 `link`，`check_short.js` 擋台灣沒在前兩句、拿股市漲跌充數；雷達把和國際大廠的交易排前面（多認愛德萬、泰瑞達、杜邦）；`tool/link_report.js` 比成績 |
| v8.77 | 2026-12-27 | **公司大動作雷達**（使用者：「我要的是你在多進行開發 增加我的粉絲數」）：粉絲 89% 來自 8 支爆款，帶最多追蹤的一支是景碩砸 146.5 億（160 位），但一直要等新聞剛好寫到。同日核對：這類題材自己 10 支只有景碩爆，中位 248 次（其他 104 支 278 次）；同類帳號 27 支是自己平常的 1.5 倍（p=0.075），破 5 倍的 4 支、照平常比例也該有 3.4 支。4 支看完率 80% 以上的爆款帶來 379 位追蹤，另外 4 支看完率 52% 以下的只有 41 位。新增 `tool/fetch_moves.js`：每天凌晨讀證交所、櫃買中心的重大訊息和月營收（官方、免費），挑出金額大的、和國際大廠做的交易；傍晚 6 支裡挑 1 支試兩週，沒有比較好就拿掉 |
| v8.76 | 2026-12-27 | **爆款的邀請追蹤放到後台首頁**（使用者：「這個你放到首頁好了」）：FB 中文影片 5,000 人以上看到，〈要你處理〉就多一條，直接打開影片，14 天內都在，按「做完了」收起來；好幾支時用分頁切換，做完自動換下一支（使用者：「直接做一個分頁式邀請」）。Meta 的公開 API 沒有送邀請的功能，要在 FB 裡按。使用者說邀請按鈕有時看得到、有時看不到，所以多給 Business Suite 企劃工具「傳送邀請」這條路；〈研究員〉不再列同一件事 |
| v8.75 | 2026-12-27 | **獨立短片換聲音和寫法**（使用者選「語氣_加強」；「每一句其實沒有什麼關聯性，有點生硬」）：最好的 3 支用 3.8 完整版語音、重點加重，其餘照舊輕量版當保底；一支講一條故事線、最強的事放第一句，數字下限 4 個改 2 個；`say` 寫念稿的標點，字要和字幕一樣。早上那支不變 |
| v8.74 | 2026-12-27 | **獨立短片的字卡改成端正**（使用者：「我希望影片的字卡不要斜斜的」）：拿掉運鏡和開場落定時的轉角度，字卡全程水平；慢慢靠近、依序落定、數字滾到定位、長條長出來都留著。題材、稿子、旁白、發文時間不變，早上那支不變。`tool/test_clips.js` 會擋轉角度 |
| v8.73 | 2026-12-27 | **信件換新外觀**（使用者：「只需要圖卡有深色就好」「字體我希望統一」「深淺都是好看的」）：白底、整封一種黑體，今天一句話＋三件重點放在一張墨綠卡片；手機深色模式在 Gmail、Outlook、Apple 郵件都維持墨綠。每日信、英文版、網頁個人版、歡迎信、登入信同一套。測試信可以只寄信（`mail_only`） |
| v8.72 | 2026-12-27 | **LINE 影片在 iPhone 播得了**（使用者：「手機版 line 沒法播放，但電腦可以」）：影片主機不支援分段傳送，iPhone 拒播；改走 `fiveminute.today/video/日期.mp4`，推送前照 iPhone 的方式檢查，不能分段就不附 |
| v8.71 | 2026-12-27 | **FB 每天早上的圖文停發**（使用者：「停 FB 圖文…後台一起改，短片不動」「不再每天做圖卡，程式留著，LINE 和 Email 維持現狀」）：12/28 起生效。45 則圖文一則中位數 4 次觀看、最多 24 次。開關 `site/admin/rules.js` `FB_POST_STOP`，後台、值班助理、AI 助理一起改成「已停發」；短影音、Email、LINE、網站都沒動。見 [docs/facebook.md](docs/facebook.md) |
| v8.70 | 2026-12-27 | **拿掉後台〈自動迭代〉**（使用者：「整頁拿掉，舊連結帶到研究員，背後資料留著」）：自動實驗 12/18 就暫停了，頁面還顯示過期的結果日。順便修好〈每日紀錄〉〈今天的流程〉展開的說明被同名樣式縮成小圓點 |
| v8.69 | 2026-12-27 | **拿掉後台〈研究〉**（使用者：「這個分頁很有問題吧」）：實驗 12/18 就暫停了還顯示「正在試」、過期的結果日、和〈成果〉重複。「等你決定」搬到〈研究員〉，訂閱每一步搬到〈訂閱人數〉，舊連結自動帶過去；週報、提醒訊息指的位置一起改 |
| v8.68 | 2026-12-27 | **〈研究員〉簡化成結論和行動**（使用者：「所以結論是啥」「你應該要以怎麼真的有用 真的讓流量變好來簡化才對」）：拿掉觀看分布、分享、每支爆款怎麼開始；只留一句結論、12/21 改發法前後有沒有變好、接下來做什麼，論文收起來。同時驗收 12/21 的發法（待驗證 54）。寫稿、發片、規則都沒動 |
| v8.67 | 2026-12-27 | **後台〈研究員〉＋補紀錄**（使用者：「開始補紀錄 把讚、留言、分享存進分析資料，不動製片、不加規則」「你直接在後台加入一個"研究員"吧」）：每次抓曝光數字都把剛發出影片的讚、留言、分享、看完率記進 `data/learning/early.json`，多加台北 06:07 一次；後台〈影片品質 › 研究員〉用爆之前的數字比爆款和一般影片，附論文。第一次的結果：看完率、每小時觀看都看不出差別。寫稿、發片、規則都沒動 |
| v8.66 | 2026-12-26 | **LINE 訊息重做**（使用者：「line 這樣打水準很低」）：影片從「一則文字＋一則影片」合成一張影片卡，聊天室裡直接播、標題用畫面上那一句、「分享給親友」按鈕帶 YouTube 連結，拿掉 emoji 和「長按影片就能轉傳」；只選一分鐘的主影片，不選十幾秒的短版；今日重點每件拆成粗體事實和灰字影響（和 Email 一樣，中英文都是）；新增 `tool/check_line.js`＋line-check.yml，改卡片先過 LINE 的驗證 API。見 [docs/line.md](docs/line.md) |
| v8.65 | 2026-12-24 | **重做置頂說明片**（使用者：「重做一個說明影片 同樣用現在字卡的規格」「在不影響日常其他工作的額度下」）：舊的自我介紹片（12/05）講「一封信」，FB 58 次觀看；新片約 23 秒，語氣溫和有禮貌（使用者：「第一次來？有點太衝了」），講給從短影音點進粉專的人聽：看最多的三支、附資料來源、不收費不報明牌、歡迎追蹤。每念一版只用備用模型 1 次語音額度。稿子 [tool/explainer/pin/make.py](tool/explainer/pin/make.py)，2026-12-24 已在 FB 粉專發成 Reel 並置頂，貼文文字使用者自己改過（開頭是「這裡是早上五分鐘」）。見 [docs/shorts-v6.md](docs/shorts-v6.md) |
| v8.64 | 2026-12-25 | **獨立短片的字卡換成立體字卡＋高級特效**（使用者 2026-12-24：「不改製片邏輯 但我希望提高影片水準」「字卡不要有每隔幾秒就刷新的那種感覺」「數字沒有必要螢光」「可以有特效 但要是高級的特效 可以改回之前的規格」）：字卡第 0 秒就開始排好，之後不換、不閃、不變暗；特效四種：開場立體落定、整支連續的慢速運鏡、數字滾到定位、長條長出來；沒有光暈。同一個數字不出現兩次；最後一句的數字畫面上沒有時多一張卡；修掉 note 沒寫 label 印出 undefined、公式字太長被切。一支影片檔約 0.7 MB 變 4 MB（放在公開專案的 Actions 和 Cloudflare Pages，不花錢）。題材、稿子、旁白、長度、標題、發文時間都不變，早上那支不變。退回原本：`tool/explainer/clips.py` 的 `POLISH_FROM` 改成 9999-12-31。見 [docs/shorts-v6.md](docs/shorts-v6.md)〈獨立短片的版面〉、待驗證 56 |
| v8.63 | 2026-12-24 | **後台加〈出片流程〉、全部頁面檢查一輪**（使用者：「這應該不是精華了吧，不是每個都獨立的嗎」「現在出片的流程應該也要在某一個新的分頁畫出來」「你應該要自動完整全部檢測」）：傍晚那批改叫「獨立短片 1–5」；〈出片流程〉畫出七步各做什麼、檢查什麼、沒過怎麼辦；〈運作方式〉照現在的排程重寫；修側邊選單只畫一半、每日紀錄字疊在一起、停發平台被說成少發等；部署後的後台自動檢查加寬度 923、1100 和版面檢查。見 [docs/admin.md](docs/admin.md) |
| v8.62 | 2026-12-24 | **短影音發布前聽一遍數字**（使用者聽到「10 億美元」念成「1 億」：「加上發布前語音辨識比對數字的檢查」）：配好音後用語音辨識核對每一場的數字，念錯就把數字寫成國字重配，還是不對就私訊。見 [docs/shorts.md](docs/shorts.md)〈旁白數字核對〉 |
| v8.61 | 2026-12-24 | **後台加助手、供應鏈分析照網站的版面**（使用者：「第二張同步也放到後台」「這個後臺可以配一個助手嗎」）：封面文章在後台直接讀全文；右下角〈助手〉三格共用，和 Telegram 的 AI 助理同一個大腦。見 [docs/admin.md](docs/admin.md) |
| v8.60 | 2026-12-24 | **後台切換不用等**（使用者：「改快載入速度」）：三格共用上次讀到的資料，先畫再背景更新；曝光數字存在 Cloudflare 快取；按更新時畫面留著。見 [docs/admin.md](docs/admin.md) |
| v8.59 | 2026-12-23 | **後台合併成一個**（使用者：「我希望我只看一個後台」）：最上面共用一條切換〈總覽〉〈早上五分鐘〉〈供應鏈分析〉（`site/admin/bar.css`、`bar.js`），顏色、字重、版面統一；求職紀錄只回給擁有者。**重複的信箱只留一個**：`mergeSame` 每小時把同一個 Gmail 的不同寫法、網域打錯又重填的收起來 |
| v8.58 | 2026-12-23 | **訂閱不用確認**（使用者：「這個訂閱不要驗證好了，現在沒驗證都直接幫他們訂閱」）：`subscribe`、`lineAddEmail` 填了就 `active` 並寄歡迎信，拿掉確認信和提醒（`remindPending`）；以前的 `pending` 由 `startPending` 每小時自動開通；`TYPO` 擋下打錯的網域（例：`gmaii.com`）；後台待確認的人多了「直接開通」 |
| v8.53 | 2026-12-18 | **後台精簡＋〈影片品質〉**（使用者：「選題、迭代、讀者意見、運作、助理沒有真的很有幫助」「要是我真的會常使用的」「可以把這個因素放在後台嗎」）：左邊選單拿掉這 5 項（頁面程式留著，網址照樣打得開），從 9 項剩 6 項；新增〈影片品質〉（`tool/quality.js`，部署時寫進 bot.json 的 `quality`，只用我們自己的 FB 影片）：5 個大部分（選題、第 1 場、聲音、畫面、發布時段）的設定、數據和結論，第 1 場的 4 條逐支對精華 1 成績，主影片看完率趨勢；首頁右欄最上面〈昨天哪一支最好〉：最好、最差的精華各一支附旁白 |
| v8.52 | 2026-12-18 | **短影音第 1 場的 4 條**（使用者：「依據目前的影片風格、不抄襲別人，如何提升品質」→ 看了 66 支 FB 精華，使用者指定學 12/02 南韓出口那段，「加進去」）：第 1 場會被剪成精華 1 單獨推給陌生人，① 第一句不用前情提要 ② 有紀錄級的字 ③ 第 3–4 句帶出第二個主角 ④ 停在數字。`routine/prompt.txt` 6.6、`tool/check_short.js` `open1`（①④ 擋、②③ 與 4–5 句提醒、`self_review.open1` 必填），2026-12-19 起；畫面、聲音、時段不動。`routine/short-logic.md` 標成停用（12/17 起只照 6.6） |
| v8.51.1 | 2026-12-18 | **英文美洲版停做補齊、repo 公開、深度訪談取消**：① 英文美洲版 12/12 起停做（routine 只跑台北 08:00、14:00），但監控與寄信還在等它，美洲時段寄信每天亮紅燈、值班助理重複開了 5 個修法分支；`site/admin/rules.js` 加 `EN_AMERICAS_STOP`（後台標「已停做」），`tool/send_mail.js` 美洲時段改收歐洲版不再算錯誤，`routine/prompt.txt` 註明停做（dcec4a2b，取代 PR #1）。② GitHub Actions 這個月的額度 12/18 用完、所有工作停擺，使用者決定把 repo 改成公開（公開 repo 的 Actions 免費）；外部 PR 一律要核准，沒有 workflow 由 PR 觸發。**repo 已公開：不要再把讀者 email 等個資寫進 repo**。③ 使用者取消每週六深度訪談（本機排程已刪；ep01 留在頻道上） |
| v8.51 | 2026-12-16 | **短影音回到 12/03 的設定，全部一樣**（使用者：「我的流量還是很差，維持之前那個最好流量的 reels 設定好了，全部都維持一樣」；12/02 FB 5.7 萬、12/03 3 萬觀看，12/04 起每天 3,500 以下）：12/17 起 `tool/explainer/player.html`、`voice.py`、`clips.py` 換回 12/03 的版本（v6 畫面、Charon 男聲、每支 3 段精華）；`short_video.py` 88 秒上限、不做 FB 縮圖、開頭不跟自動實驗；`check_short.js` REVERT_FROM：5–8 場 220–260 字、不要 thumb、不印 12/04 以後的寫稿提醒、不撞題回到前兩天；`routine/prompt.txt` 6.6、6.6b 換回 12/03 原文（要讀的檔案在 `routine/v1203/`）；Apps Script CLIP_PLAN 12/03 時段、傍晚那支 17–20 點；`short_post.js` 說明文字照 12/03、FB 走 /videos；成長迭代不准再改短影音。待驗證 51 |
| v8.50.2 | 2026-12-16 | **推送前檢查自動啟用**：新增根目錄 [CLAUDE.md](CLAUDE.md)，Claude 開工前先跑 `git config core.hooksPath .githooks`，本機 session、雲端排程的新 clone 都會啟用 pre-push 檢查，不用每個 clone 手動設（根目錄沒有 package.json，用 npm prepare 做不到） |
| v8.50.1 | 2026-12-16 | **少一點失敗通知、省 Actions 時間**：① 推送前檢查：`.githooks/pre-push` 跑 `tool/pre_push.js`（docs.yml 的離線檢查，清單從 docs.yml 讀），沒過就不推（12/13 新增檔案沒寫進 README，6 分鐘推 6 次、6 封失敗信）；每個 clone 跑一次 `git config core.hooksPath .githooks` 才會啟用 ② `test_code_gs.js` 改用固定的假時間（2026-12-16 台北 09:00，`FAKE_NOW` 可換），同一份程式不會今天過、明天不過；拿掉 12/14 特例 ③ 拿掉 mail.yml 台北 09:30 的備援排程（每天都被拖 12–19 小時才跑，當不了備援），沒寄成、沒推上改由值班助理每小時檢查（本來就有） |
| v8.50 | 2026-12-16 | **FB 追蹤：每個入口都把「追蹤」擺第一**（使用者看完〈FB 追蹤成長方案〉對照程式的清單說「都做」）：(1) FB 短影音說明文字第一行是追蹤句「按「追蹤」，每天陪你看懂一件跟錢有關的事」（Reels 全螢幕只露出前一兩行），精華的說明文字只留追蹤、不寫「留言訂閱」（主影片照舊寫）；(2) 精華最後 1.4 秒蓋精簡追蹤字卡（只有「＋ 追蹤」和點擊手勢，不配音、不加長，`player.html` `#outro.clip`）；(3) 精華下面的留言改連同一天的主影片（`fb.com/reel/…`，找不到主影片才退回訂閱留言）；(4) 新置頂短片稿 `tool/explainer/pin/make.py`（約 20 秒，結尾請人追蹤，刊頭不放日期 `no_date`），置頂由使用者在 FB 手動換；(5) FB 縮圖下方固定黃色標記「每天看懂一件跟錢有關的事」（`cover.html` `#badge`）；(6) 每天的圖文貼文最後加追蹤句（`facebook.js` FOLLOW）；(7) 中文信尾加「每天的 1 分鐘影片：到 FB 追蹤」，影片頁按鈕改「到 FB 追蹤每天的影片」。後台 FB 標題（`reach.js` titleOf）跳過追蹤句。quality #44、待驗證 50 |
| v8.49 | 2026-12-16 | **精華一天 3 支、改到凌晨 3 點**（使用者：「當然是現在就改！你知道目前流量有多低嗎」）：12/2–12/15 FB 精華按發文時間看，3–4 點中位數約 550 次（最高 14,973），6 點 197，15–16 點不到 40。Apps Script CLIP_PLAN：精華 5（昨天傍晚那支最好的一段）3 點起、沒發到補到 8 點；新增精華 6（傍晚那支第 2 段，clips.py N=2 原本備用）6–8 點；精華 1 照舊 20–22 點。一天 2 支完整版＋3 支精華。後台發文時間表、rules.js、prompt、shorts-v6.md 同步 |
| v8.48 | 2026-12-16 | **傍晚那支不再固定做台股收盤**（使用者問「台股行情流量很低，為啥還這樣選」，同意改：「核心目標是提高流量、追蹤」）：12/7 起交易日一律做收盤（照豪享生活），12/7–12/15 五支 FB 主影片 406、191、259、181、56 次。`routine/prompt.txt` 6.6b 改成照 6.6 選題（含續集，平日早上沒做續集傍晚也可以做），收盤只在〈收盤門檻〉過的時候做：加權指數單日 2% 以上或一週 5% 以上、講得出原因、有別人沒有的角度，日報裡另一件明顯更強就做那件；沒做寫 `self_review.close_skip`。後台〈選題〉的規則說明改成現在的規則，12/7–12/15 的收盤標明「規則指定，候選題沒有拿來比」。quality #48、reach.md、shorts-v6.md、short-logic.md 同步 |
| v8.47 | 2026-12-14 | **大陸讀者也訂得到**（使用者：大陸讀者還有其他方式嗎，同意先修網站與 Email）：網站的訂閱、設定、登入改成先呼叫同網域的 `/api`（[functions/api.js](functions/api.js) 原封不動轉給 Apps Script；大陸連不到 `script.google.com`），連不上才直接呼叫 Apps Script；Google 字型改成不擋畫面（大陸連不到 Google Fonts，原本整頁空白到逾時）。Google 帳號訂閱在大陸本來就不會出現，Email 與 LINE 以外不受影響 |
| v8.35 | 2026-12-05 | **片長實驗：30 秒版對現在的長度**（使用者看了 FB 影片成效問「適不適真的 <15 秒的效果比較好」；27 支的數字：15 秒以下觀看多、看完多，但每千人追蹤主影片比較高）：`check_short.js` 支援 `"length": "short"`（3–4 場、100–125 字、不用請收藏；12/5 傍晚實測 254 字念成 65.2 秒），自動實驗排 E5（使用者同意的，比每千人追蹤，7–14 天），寫稿 routine、`docs/shorts-v6.md`、`docs/experiments.md` 補上；`test_experiments.js` 加片長的 verify |
| v8.34 | 2026-12-05 | **學起號成長最快的同類，不學熱門影片**（使用者：「應該找起號成長最好、類型跟我相似的來做模仿」，豪享生活、晶思都是模仿後影片明顯變好）：新增起號觀察名單 `research/growth-watch.json`（豪享生活、晶思有實際追蹤數，Jay超人、價值股雷達等下週補，我們自己當對照）和 `tool/growth_rank.js`（實測或估計每天增加的追蹤，同類、起號不久才排名，前 3 名是學習對象，`test_growth_rank.js`）；後台〈研究〉新增〈起號成長排行〉；每週模仿檢討排程改成先記追蹤數、找新的起號帳號、從前 3 名學，寫稿差距排 A/B（`source: imitate`、指標每千人追蹤）；`tool/experiments.js` 的待測試只收 imitate、user、verify，其他還沒開始的自動拿掉；`tool/logic_check.js` 不再排實驗（`LOGIC_QUEUE_AB=on` 才排）；成長迭代不再補待測試 |
| v8.28 | 2026-12-03 | **成長清單**（使用者：「把這個專案當成公司在做事，而不是我說一你做一；你要自己列清單」）：`research/growth-plan.json` 新增 9 項，每項 `ice`＝[追蹤影響, 把握, 容易] 打分、照分數排，`after` 讓改同一處的項目排隊；`tool/auto_experiment.js` 照分數挑；週一成長研究每週重打分數、清單保持 6 項以上，標 `auto` 的網站／程式項目 Claude 一週做一項、檢查都過直接上線（說「撤回」就改回去）。第一項上線：**追蹤提示**（G-2026-12-03-1）中文影片第 3 秒起刊頭下方「＋ 追蹤　每天看懂一件事」、精華片尾「追蹤「早上五分鐘」看完整版」、中文 FB／IG 說明文字多一行請追蹤（YouTube、Threads、英文不寫），12/17 看效果；後台〈研究〉多「成長清單」排行（[docs/growth-system.md](docs/growth-system.md)〈成長清單〉） |
| v8.27 | 2026-12-03 | **後台照 Facebook 商業套件重排**（使用者：「我需要你做的是學習 FB 整個後台，我覺得現在的後台還是很亂」「影片成績這種才更值得放首頁」）：左邊選單（手機收進 ☰）：首頁／內容（影片）／洞察報告（成果、受眾、訂閱人數、研究）／讀者／運作（今天的流程、每日紀錄）／助理／設定；新首頁（今天的狀況、待辦事項、最近 7 天成績、最近的影片、讀者）；〈受眾〉從〈曝光〉搬出觀眾年齡地區、各平台追蹤人數、網站來源，〈曝光〉改名〈成果〉；「需要留意」抽成 `todayTips`，首頁待辦和〈今天的流程〉共用（[docs/admin.md](docs/admin.md)〈頁面〉） |
| v8.26 | 2026-12-03 | **後台〈影片〉**（使用者：「參考 FB 是怎麼做的，我要知道我所有發布的影片是否成功，以及曝光度」）：成績總表（表現好／一般／偏低／沒被推送／累積中、有平台沒發出去）、數字卡＋每天走勢（觀看、看到的人、互動、新追蹤、每千人追蹤、連結點擊）、週曆（縮圖、時間、各平台觀看，少發的平台標 ✗）、最多人看的影片；成績和同類影片（完整版／精華、中文／英文）30 天中位數比，同一類不到 5 支就和同語言全部影片比；`reach.js` 抓縮圖與發出時間，`adminReach` 多 `t`、`thumb`、`clip`、`slot`，試算表 `extra` 放寬到 3,000 字（[docs/admin.md](docs/admin.md)〈影片〉） |
| v8.25 | 2026-12-03 | **錢包題、每千人追蹤、LINE 附短影音**（使用者：「核心思想是想辦法越多追蹤 越多訂閱」「台灣男性長輩是我的受眾」「三項都做」）：選題與寫法（`routine/prompt.txt` 6.6、playbook R9 採用）錢包題優先、一個自己算得出來的換算、結尾問一句；主指標改成每千位看到的人追蹤（`learning.js` 的 `fb`／`follow_rate`／`median_per1k`，後台 FB 卡片、學習週報第 0 步）；LINE 中文卡片後面附前一天 FB 最多人看的短影音＋請轉傳（`tool/line_video.js`，同一次推送不多算則數；short.yml 暫存區留 7 天中文影片並做縮圖；quality.md 規則 8 記下這個例外）；LINE 額度更正為約 6 位讀者（[docs/line.md](docs/line.md)、[docs/learning.md](docs/learning.md)） |
| v8.24 | 2026-12-03 | **抓 Facebook 後台的數據**（使用者：「FB 後台的數據蠻有參考意義的，你可以抓出來嗎」）：先用只讀的探測程式實測 Graph API，拿得到的才接：每則 FB 貼文看到的人（不重複）、連結點擊、讚、留言、分享；FB 短影音的重播、看完影片後追蹤粉專的人、留存曲線、男性／55 歲以上／台灣以外 %；新的一列 `fbaud`（最近 14 天 FB 短影音的性別、年齡、地區、國家，以觀看時間算）。粉專層級人口統計 Meta 已停用，只能從貼文 insights 拿。Apps Script `REACH_KINDS` 加 `fbaud`、`extra` 上限 300 → 1,500 字；後台新卡片「Facebook 短影音：誰在看、帶來什麼」、全部貼文多「新追蹤」欄（[docs/reach.md](docs/reach.md)） |
| v8.23.1 | 2026-12-03 | **FB 留言「訂閱」就私訊連結**：使用者在 Meta 商業套件設好「留言以傳送訊息」（關鍵字 訂閱／我要訂閱，私訊 `/go/line?src=fb_dm`）和粉專「註冊」按鈕（`/go/line?src=fb_button`）。長輩習慣留言、不習慣點留言裡的連結，所以中文主影片與精華的 FB 說明文字多一段「在下面留言「訂閱」，Messenger 會收到訂閱連結」（仍然不放網址，品質準則第 44 條），訂閱留言多一句「連結點不開的話，在這裡留言「訂閱」」；後台與機器人認得 `fb_dm`、`fb_button`、`facebook_clip`（[docs/growth.md](docs/growth.md)、[docs/shorts.md](docs/shorts.md)） |
| v8.23 | 2026-12-03 | **訂閱：先建立信任、少走幾步、量每一步**（使用者：FB 追蹤變多但沒有訂閱，「以公司的標準」看；同意先做 A、B1、C）：觀眾 82% 是 45 歲以上，警方一直宣導「加 LINE 談投資＝詐騙」，影片結尾改成「想每天免費收到，連結在下方，明天見。」；FB 留言、落地頁、LINE 歡迎訊息都寫「不報明牌、不收費、不拉群組，也不會私訊叫你投資或匯款」；FB 留言連結改成 `/go/line`（直接開 LINE 加好友，5 步變 3 步）；網站訂閱框記匿名次數（`/ev` → Apps Script `evLog`，試算表「訂閱步驟」），後台〈研究〉多一行「進站之後」；隱私權頁已寫（[docs/api.md](docs/api.md)、成長計畫 G-2026-11-30-1） |
| v8.22.2 | 2026-12-03 | **精華時段：一大早 3 點起、下午 3 點起**（使用者：「一大早應該要是臺灣時間 3 點開始，晚上的話就是臺灣時間下午 3 點開始」）：3、4 點發昨天傍晚那支的精華 5、6，9 點起早上那支的精華 1（完整版 8 點多才做得出來）；15、16 點早上那支的精華 2、3，傍晚那支完整版 17 點起稿子推上來就發，發出 45 分鐘後才發它的精華 4（[docs/shorts-v6.md](docs/shorts-v6.md)〈一天兩支〉） |
| v8.22.1 | 2026-12-03 | **精華改成一大早、晚上兩段發**（使用者：觀眾多是長輩，「可以分為一大早跟晚上發」）：6、7 點發昨天傍晚那支的精華 5、6，9 點起早上那支的精華 1；晚上 19、21 點早上那支的精華 2、3，20 點傍晚那支的精華 4；21 點後不發。Apps Script `CLIP_PLAN` 每一支有自己的時段，網址上有那一段才觸發、過了時段放棄；隔天發的說明文字寫「昨天傍晚」（[docs/shorts-v6.md](docs/shorts-v6.md)〈一天兩支〉） |
| v8.22 | 2026-12-03 | **一天兩支中文短影音，各剪三支精華**（使用者：「那就變成 2+6，就是 1+3 1+3」，時段請我研究）：routine 15:00 那次寫完英文歐洲版接著寫傍晚那支 `issues/日期/b/short.json`（`"slot": "b"`，不能和早上那支同一件事），旁白從 Gemini 3.8 輕量版開始（不搶早上那支的 3.8 額度）；台北 18 點發完整版到 Threads、FB、IG、YouTube（不發 TG），精華改成 12、15、19 點（早上那支）、20、21、22 點（傍晚那支），沒跑到的下一小時補；後台多一列「傍晚短影音」、值班助理會重發、學習循環分開記。時段根據與風險見 [docs/shorts-v6.md](docs/shorts-v6.md)〈一天兩支〉 |
| v8.21.2 | 2026-12-03 | **短版每天三支**（使用者：好，改成 3 支）：12/2 第一支短版（14 秒）FB 9,360 次觀看、看完 68%，同題材 74 秒主影片只有 12 次。clips.py 挑三段（先不相鄰，湊不滿用相鄰的高分段落補，沒內容的段落不硬湊），Apps Script `CLIP_AT` 台北 12、17、21 點各觸發一次，後台〈今天〉期限 23:30；仍不多花語音額度（[docs/shorts-v6.md](docs/shorts-v6.md)〈短版〉、成長計畫 G-2026-12-02-2） |
| v8.21.1 | 2026-12-02 | **短影音換聲音**：Gemini 3.8 Flash TTS＋Charon（男聲，使用者試聽後選 E），Interactions API、風格放獨立欄位（舊寫法把長篇指示塞進文字會讓聲音飄掉）；額度用完依序退回 3.8 輕量版、3.1、2.5（[docs/shorts.md](docs/shorts.md)〈旁白〉） |
| v8.21 | 2026-12-02 | **短版與開頭輪流試**（使用者：先專注短影音、提高曝光）：每支中文 v6 自動剪兩支 10–25 秒短版（不多花語音額度），clips.yml 台北 12:30、20:30 發 FB、IG、YouTube；開頭雙數日直接開始、單數日封面字卡，用留存比較；後台「中文短版」一列、學習循環分開比（[docs/shorts-v6.md](docs/shorts-v6.md)） |
| v8.20.1 | 2026-12-02 | 英文短影音暫停 FB、IG、Threads 兩週（12/2–12/15，使用者同意；英文版在中文粉專平均只看 2 秒）：`rules.js` `SHORT_EN_PAUSE`，YouTube、TG 英文照發；成長計畫 G-2026-12-02-1 在 12/16 看結果。plan.yml 連按兩個計畫不再假裝成功 |
| v8.20 | 2026-12-02 | **短影音留不留得住人**（使用者：先專注短影音、解決曝光太低）：reach.js 每天抓 FB Reels、YouTube 平均看幾秒與看完 %、IG 前 3 秒滑走；後台〈曝光〉新卡片與「平均看」欄；學習循環 `watch`、`median_pct`（[docs/reach.md](docs/reach.md)） |
| v8.19.1 | 2026-12-02 | YouTube 跟上後台：曝光分頁有 YouTube 觀看與訂閱（reach.js，紫色，深淺都驗過）、值班助理只差 YouTube 時自己重發、週報讀 YouTube 留言、機器人與網站來源認得 YouTube；第一支 [12/02 中文](https://www.youtube.com/shorts/ERn1JOrhUs0) 已公開 |
| v8.19 | 2026-12-02 | **YouTube Shorts**：短影音也上傳到 YouTube（使用者：先送 YouTube 審核；查到 YouTube 11/02 起不用審核）。`tool/youtube.js`、short.yml 傳 `YOUTUBE_*`、後台 `YOUTUBE_FROM` 起才列 YouTube；頻道 @fiveminutetoday（[docs/youtube.md](docs/youtube.md)） |
| v8.18.1 | 2026-12-02 | 短影音補發不會再卡住：當天中文影片沒做成（旁白太長等）、改稿推上 main 就自動補做補發（以前修改稿子一律不發，12/02 改短後沒人手動跑 post，一直沒發出去）；早上兩個 Gemini 模型額度都用完時，台北 16:10（額度重置後）排程自動補做補發；值班助理改成用最新的稿子重做並發文，不再重跑舊的那一次；影片暫存網址找不到檔案時會回 200 的首頁，short.yml 改看檔案大小、`short_post.js` 改看檔頭是不是 MP4，也不再把那頁當成另一種語言的影片帶上去，並加 404 頁。待驗證 12、18、21 確認完成，移到狀態表 |
| v8.18 | 2026-12-02 | 使用者同意的三個小修（我提的可修清單 1、2、6）：短影音結尾請留言、請收藏（給回來對照的日期，學 Jay超人）；封面帶單位的台灣大數字蓋在第一個畫面上、上半部透出地圖或證據（學晶思）；後台頁面自動檢查 `tool/check_admin.js`（每次部署後用假資料打開 11 個分頁、電腦和手機寬度） |
| v8.17 | 2026-12-02 | **短影音每天發＋每週模仿檢討**（使用者：「額度夠就把額度用完，可以的話每天都要發」「最重要的就是模仿，你之後該怎麼自己來」「請以最高標準來做」「晶思不會是唯一一個可以學習的」）：v6 改成每天一支（週日從本週重點挑）；寫稿實驗的「量夠了沒」從 12/02 改版後重新算（新舊版不混著比）；使用者電腦上的 Claude 排程每週一用 Facebook 搜尋找同題材、觀看與互動最高的 Reels（不限帳號），逐格拆解、並排比、評分、差距排行，最大差距做成分支樣片等使用者同意；報告推上 main，後台〈研究〉新增「每週模仿檢討」卡片、Telegram 私訊「🎯 每週模仿檢討」。見 [docs/shorts-v6.md](docs/shorts-v6.md)〈每週模仿檢討〉 |
| v8.16.1 | 2026-12-02 | 寄信備援排程被 GitHub 拖到隔天凌晨時不再誤寄「找不到今天的 sections.json」（台北 09:25 前跑到＝前一天那次，`tool/send_mail.js`）；排程同一天較早版本確認過的網址直接沿用、不再重開（減少手機上的「允許」確認，`routine/prompt.txt`） |
| v8.16 | 2026-12-02 | **短影音 v6 動畫解說**（使用者：影片「很不及格」，要完全照晶思的做法模仿、重質不重量；看過兩支樣片後說「主板 ok，變成排程」）：中文短影音改成 v6、每天一支（使用者先定週二、五，同一天改成「額度夠就每天發」），60–85 秒；刊頭寫事件＋台灣角度的問題，每段一個證據（原文引文卡加螢光筆、時間線、地圖、長條、印章），至少一個「本節目換算」，元素跟著旁白出現。`tool/explainer`（逐格截圖＋地圖），`check_short` 的 v6 規則（每個數字要在日報、`evidence` 或 `derived` 找得到），後台的 `SHORT_DAYS` 以後可改成只有某幾天。見 [docs/shorts-v6.md](docs/shorts-v6.md) |
| v8.15 | 2026-12-01 | **短影音大改（v5）**（使用者：重點是提升影片的水平，要大改；學晶思「單個單個來講」）：一支只講一件有主角的事、不做盤勢總結；每場一張維基共享資源的真實照片（自由授權、標作者），慢慢推近；40–50 秒；結尾「加 LINE 好友」。旁白念得出來的檢查（不寫 11/23）。12/02 起每天用 |
| v8.14 | 2026-12-01 | **Telegram 的 AI 助理**（使用者：要一個 AI 助理，不是打關鍵字才撈資料；要免費）：直接打字，Gemini（免費金鑰）自己決定查哪些資料、幾秒內回答、記得最近的對話；補寄、重發、重新部署附「✅ 確認」按鈕，按了才做；要改程式的交給 Claude 值班助理 |
| v8.13 | 2026-12-01 | **值班助理的修法自動上線**（使用者：可以有問題自動修好嗎）：只改說明文件、寫稿說明、內容檢查的修法通過檢查就直接上線，私訊附「撤回」；碰到寄信、網站、排程等的在 Telegram 按「合併」就上線，不用回到對話（`fix.yml`、`tool/fix_branch.js`）。同一天：英文歐洲／美洲版推上時也寄還在等的亞洲英文讀者；中文短影音旁白上限 172 字；每日排程開頭先換到最新版再讀寫稿說明 |
| v8.12 | 2026-11-28 | **後台分成 5 大類**（使用者：分頁太多）：今天、成長、讀者、助理、設定，類別裡用小分頁；頁面 id 與書籤不變、左右滑照順序換頁。〈研究〉最上面加「每週一自動執行」（下一次、上一次、自動開始了哪個實驗、5 支短影音的進度；`research/growth/auto.json`） |
| v8.11 | 2026-11-28 | **研究改成成績單 → 卡在哪一步 → 正在試 → 學到的**（使用者：核心是曝光、追蹤、訂閱一週比一週好而且對讀者有幫助，研究太模糊）：四個數字含「有幫助」（好評比例、退訂）當守門；漏斗瓶頸由成長研究選；**寫稿實驗自動跑**（使用者同意；一次一個、5 支短影音量到 24 小時才開始、停止就改回去、結束時自動改成採用或不採用；`tool/auto_experiment.js`、`plan_action.js close`）；學習紀錄只補證據，不再產生一鍵同意的建議；Telegram 🔎 同一套結構 |
| v8.10.1 | 2026-11-28 | 研究頁字變少（細節收起來）；圖表提示框換頁後卡住修好；每日紀錄的日期改成 11/14 16:27；按鈕處理完主動觸發 site.yml（GitHub 自己推的不會自動部署，以前後台不會更新）；**網站改動預覽** `preview.yml`（`growth/**` 分支部署到 `growth-<編號>.fiveminute.pages.dev` 並私訊）；research.yml 連 Apps Script 卡住時 90 秒逾時、重試 3 次，YouTube 數字照樣推回 |
| v8.10 | 2026-11-28 | **〈研究〉分頁與成長研究**：數據總結、成熟的同類型產品（`research/peers.json`、YouTube 頻道訂閱數）、改善計畫與「▶ 開始執行」（`POST /admin/api/plan` → plan.yml → `tool/plan_action.js`；寫稿、網站、你做三種）；短影音研究員和成長分析師併成成長研究；分工寫在 docs/growth-system.md |
| v8.9 | 2026-11-28 | **後台改版**：曝光移到今天旁邊、依期間／平台／類型／語言篩選、柱狀圖（色盲安全配色、提示框）；新增〈助理〉分頁；手機左右滑換分頁、數字卡與平台列修正。**Telegram bot**：九個按鈕（三欄三列、可收起來、拿掉會擋畫面的指令清單）、每一頁照使用者的用法改；週報建議附「同意／不要」按鈕（approve.yml）。**學習紀錄第一階段**：每天記每則貼文的觀看快照、算發出後 24 小時／3 天、預設調整週期 |
| v8.8 | 2026-11-27 | **值班助理**：每小時用〈今天〉同一套規則檢查，能修的自己修（補寄、重發、重跑、重新部署），其他叫醒 Claude；Telegram 私訊、每天早上日報（圓點狀態、分區、按鈕）、原創女助理頭像。**週一週報**：短影音研究員（每週抓 21 個 YouTube 頻道的 Shorts）、成長分析師、讀者之聲合成一則（每週一 10:00）；社群個人檔案連結加來源標記 |
| v8.7.5 | 2026-11-27 | **短影音**：學晶思 Chip Think（選題、陳述句標題、短說明、FB 不放連結）；v4 版型（固定深綠畫布、主題列、問句結尾）；不撞題；落地頁 `/v/日期/`（看完影片一步就能訂閱）與 FB 自動留言訂閱連結；後台提醒 FB 短影音幾乎沒被推送 |
| v8.7.4 | 2026-11-27 | **英文短影音漏發修正**：Apps Script `waveTick` 只在紐約和台北是同一天時觸發英文短影音，紀錄改名 `wave_shorten_日期`（冬令時間紐約上午 11 點＝台北隔天 00 點，以前會用掉隔天的名額，11/24、11/25 漏發）；test_code_gs 加跨台北半夜的情境（修正前會失敗） |
| v8.7.3 | 2026-11-26 | **後台看得出數字是自動抓的**（使用者：看起來像寫死的）：右上角「⟳ 更新於 HH:MM」顯示這一頁資料讀到的時間，讀取中轉圈，按一下全部重讀，畫面開著每 5 分鐘自動重讀；「曝光」最上面寫上次去各平台抓的時間，可按「現在重新抓」（`POST /admin/api/reach` 觸發 reach.yml，好了自動換上）。「今天」頁內的「重新整理」改用頂端這個；圖示是自己畫的線條箭頭（原本的 ⟳ 字元不好看）；按鈕的 class 一開始和流程圖的 `.fl` 撞名，已改 |
| v8.7.2 | 2026-11-26 | **曝光數字接上網站**（使用者建了只能讀數字的 Cloudflare 權杖 `CF_ANALYTICS_TOKEN`）：Cloudflare Web Analytics 每天的造訪與瀏覽、熱門頁面、訪客來源（不算後台）；後台「從曝光到訂閱」中間那格有數字了，加「網站訪客從哪裡來」「網站最多人看的頁面」 |
| v8.7.1 | 2026-11-26 | **曝光數字接上 Threads、Facebook、Instagram**（使用者開了 Meta 的讀取權限）：每則貼文的觀看數與追蹤人數，權杖沿用發文的；後台「曝光」加「短影音和圖文比一比」、「最多人看的貼文」前 10 則，長條圖遇到特別高的一天截斷顯示 |
| v8.7 | 2026-11-26 | **曝光數字**：後台新增「曝光」分頁（最近 7 天觀看、追蹤人數、從曝光到訂閱、30 天長條圖、各平台、每則貼文）；`tool/reach.js` ＋ reach.yml 每天抓 Telegram 公開網頁的觀看數與頻道人數、LINE 好友數，寫進試算表「曝光紀錄」（`reachLog`、`adminReach`、`GET /admin/api/reach`）。後台頂端放不下一排時先收起右上角的登入帳號，再放不下才把分頁換到第二排（以前分頁多時最後一個會被切掉） |
| v8.6.1 | 2026-11-26 | **網站說的和做的一致**：單期網頁與 PDF 的市場表註腳照表格自己的來源寫（Yahoo Finance 或 FRED，以前寫死 FRED），「怎麼讀這份日報」不再說市場數字來自 FRED；LINE、Telegram 按鈕改用同色系較深的顏色（白字對比 4.5 以上）；舊期數表格註腳的連結看得清楚；英文網址的 404 頁改用英文外框（`en/404.html`）。`check_layout --quick` 只剩刻意測的 404 |
| v8.6 | 2026-11-26 | **讓讀者幫忙帶人**：信件最上面加「朋友轉寄給你的？免費訂閱」；信尾、歡迎信與每期網頁加分享按鈕（中文 LINE、WhatsApp、Facebook，英文 WhatsApp、LinkedIn、Facebook，另有複製連結），分享連結帶分享者的推薦碼與來源；**RSS 訂閱源** `/rss.xml`、`/en/rss.xml`，每頁 `<head>` 可自動找到，頁尾有入口 |
| v8.5 | 2026-11-25 | **英文地區版**：英文改成亞洲、歐洲、美洲三版，各自以當地為主、在當地早上寫好（routine 一天三次）；短句、有溫度、350 字以內（寫法自動檢查）；網站依時區顯示、三版切換；Telegram 英文頻道貼美洲版；英文短影音從美洲版挑；歐洲時段改倫敦 08:00；**市場數字改用 Yahoo Finance 當天數字**（中英文都是，GitHub Action 換表、寄信前再換）；後台英文版分三個對象 |
| v8.4 | 2026-11-23 | **看懂公司**：「財報分析」改名「看懂公司」（英文 Companies），台積電改成完整故事版：1985 年至今的六個章節、圖表與故事對照、護城河、風險、關鍵人物、每季看的四個數字，以及精選影片（點了才載入 YouTube）、紀錄片、書與法說會；故事在 `content/company_stories.json`，一次做一家 |
| v8.3 | 2026-11-23 | **財報分析**：`/companies/` 全球市值前 10 大公司（中英文），營收拆分、部門利潤、每 100 元營收的去向、資產負債與現金流；SEC 申報公司每季自動更新 |
| v8.2.1 | 2026-11-19 | **無論如何都要發文**：三件事共用寬鬆解析與替代內容（`summary.json` → 部分 → 標題）、check_digest 檢查純文字格式、Instagram 備用圖、各平台重試一次、手動補發同一套規則 |
| v8.2 | 2026-11-15 | **讓更多人找到**：名詞解釋與 Podcast 摘要頁（中英文 45 頁）；Google Search Console 與 Bing；Threads 與 Facebook 粉專每期自動發文；社群圖卡（六層版面、三個版型三天一循環）；撰稿規則加「整體觀察」；區塊改名「今日重點／本週重點」；Telegram 與電子報目錄登錄 |
| v8.1 | 2026-11-14～15 | **少一點資訊，多一點理解**：內容流程重寫（事件優先、四個收錄條件、不湊數、來源分級、事實／報導／推論分開、3 件事依影響排序）；PDF 與單期網頁改成刊物版面；網站文案與產品一致、編輯原則頁、真正的 404、www 轉址、canonical、流量統計；API 與資料文件、文件檢查程式 |
| v8 | 2026-11-13～14 | **海外讀者版**：英文版 FiveMinute Daily（網站和中文同一份程式、語言切換、換語言）；Email／LINE／Telegram 三種訂閱中英文都有（LINE 英文卡片與選單、Telegram 中文頻道）；**依時區分三個寄送時段**；**自己的網域 fiveminute.today**；**Brevo 寄信**（寄件人 brief@fiveminute.today、DKIM／SPF／DMARC、一鍵退訂、Cloudflare 收信轉寄）；首頁只有一個訂閱處、訂閱後才挑內容；**「值得點嗎」改成「對你的影響」**；全站、信件、LINE 文案改成專業寫法、不加句號；英文市場表手機不斷行 |
| v7.5 | 2026-11-12 | 網站登入、個人首頁、個人版；LINE 和 Email 內容一樣；LINE 兩步訂閱／登入；後台 /admin |
| v7.4 | 2026-11-11 | LINE 訂閱與卡片、圖文選單；每期 PDF；信件改成 FT 風格配色 |
| v7.3 | 2026-11-10 | 網站重新設計；每期靜態頁、分享圖；推薦朋友；白話規則 |
| v7.2 | 2026-11-09 | 寄信改由 GitHub Actions；網站自己畫頁面；Apps Script 自動部署；追蹤 Podcast／YouTube／球隊／主題 |
| v7.1 | 2026-11-07 | 訂閱版：勾選區塊、每人不同的信；品牌「早上五分鐘」 |
| v7 | 2026-11-06 | 改成 TLDR 式每日精選信 |
| v6 | 2026-11-02 | A4 研究報告，見 [docs/v6-README.md](docs/v6-README.md) |
| v1–v5 | 2026-10-29 起 | 手機版 PDF |
