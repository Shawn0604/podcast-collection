# 後台（/admin）

← 回到 [總覽](../README.md)

https://fiveminute.today/admin/ ，只有後台人員進得去（見〈後台人員與權限〉）。每天早上打開看一眼，就知道這一期有沒有寄出去、有沒有出錯、讀者有沒有變多。

| 檔案 | 做什麼 |
|---|---|
| [site/admin/index.html](../site/admin/index.html) | 畫面（今天、曝光、研究、每日紀錄、訂閱者、訂閱人數、讀者意見、主題熱度、助理、管理者、運作方式） |
| [functions/admin/api/[[path]].js](../functions/admin/api/%5B%5Bpath%5D%5D.js) | 後台 API（Cloudflare Pages Function）：驗證身分、依角色擋權限與遮住讀者資料、轉給 Apps Script、讀 LINE 用量、觸發 GitHub 寄信、讀各自動工作最近的執行結果 |
| [apps-script/Code.gs](../apps-script/Code.gs) | `adminOverview`、`adminList`、`adminDetail`、`adminAction`、`adminFeedback`、`adminMenu`、`adminLog`、`adminRole`、`adminTeam`、`adminTeamSave`、`notifyAdmin`、`runLog`、`socialLog`、`reachLog`、`adminReach` |
| [tool/send_mail.js](../tool/send_mail.js) | 每次寄完呼叫 `runLog`，寫進試算表「寄送紀錄」 |
| [tool/social_log.js](../tool/social_log.js) | 每個社群平台貼完呼叫 `socialLog`，寫進試算表「社群紀錄」 |
| [tool/reach.js](../tool/reach.js) | 每天抓各平台的曝光數字，呼叫 `reachLog`，寫進試算表「曝光紀錄」（見 [reach.md](reach.md)） |

## 架構

```mermaid
flowchart LR
    B(["管理者的瀏覽器"]) -->|"/admin"| CA{"Cloudflare Access<br/>只放 shawn901011"}
    CA -->|"寄驗證碼到 Gmail<br/>登入 24 小時"| P["site/admin/index.html"]
    P -->|"/admin/api/*<br/>（帶 Access 簽章）"| F["Pages Function<br/>自己再驗一次簽章"]
    F -->|"SEND_API_KEY"| AS["Apps Script admin*"]
    AS <--> SH[("試算表：訂閱者、評分、想追、<br/>個人版、寄送紀錄、寄送明細、社群紀錄、<br/>曝光紀錄、後台紀錄、菜單紀錄")]
    F -->|"LINE 權杖"| L["LINE API<br/>本月推播用量"]
    F -->|"MAIL_DISPATCH_TOKEN<br/>（先寫後台紀錄）"| GH["GitHub Actions<br/>mail.yml"]
    F --> LJ["/latest.json<br/>今天這期"]
    M["send_mail.js"] -->|"runLog"| AS
```

## 頁面

### 今天

一打開先回答「今天正常嗎、接下來要做什麼」。分頁分成 5 大類（2026-11-28 使用者：分頁太多，都重要但要更好的呈現），頁首一排是大類，類別裡有兩頁以上時，頁首下面多一排小分頁：

| 大類 | 裡面的頁面 |
|---|---|
| 今天 | 今天、每日紀錄 |
| 成長 | 研究、曝光、訂閱人數 |
| 讀者 | 訂閱者、讀者意見、主題熱度 |
| 助理 | 助理 |
| 設定 | 管理者、運作方式 |

點大類回到那一類上次看的頁面；網址還是各頁自己的（`#research`、`#subs`…，舊書籤打得開）。手機上在內容上左右滑就切到前一頁／下一頁（一類裡的頁面滑完接下一類）（2026-11-28 使用者要的）：從螢幕邊緣開始（iPhone 的返回手勢）、在可以左右捲的地方（表格、平台那一排、分頁列、小分頁）、有側欄時、斜著或太慢都不算（2026-11-23 使用者：「成長」「菜單」這種名詞很奇怪，要從使用者的角度命名；分頁的 id 還是 `growth`、`menu`，舊的書籤打得開）。

**2026-11-23 改版兩次**：
1. 使用者：每天看起來都不一樣、沒有嚴謹的邏輯，喜歡紀錄那種固定的表 → 參考 Airflow 的 Grid、GitHub Actions、Statuspage，改成「每天固定 8 項、同一套狀態」。〈今天〉和〈每日紀錄〉用同一份判斷（`dayItems`、`judge`；2026-11-27 起放在 `site/admin/rules.js`，值班助理也用同一份）。
**2026-11-25 英文地區版**：英文分亞洲、歐洲、美洲三版，各自在當地早上前寫好；Telegram 英文頻道改在美洲那一波貼。所以「今天這期」從 2 項變 4 項（英文亞洲版、歐洲版、美洲版各一項，各有自己的時間），「貼到社群」多一項「TG 英文」，一共 10 項；「貼到社群」那一路最多 4 個方塊，「寄給讀者」3 個方塊時第 4 格空著，兩路對齊。2026-11-26 以前的日子：英文歐洲版、美洲版、TG 英文顯示「沒有紀錄」，單一英文版記在「英文亞洲版」那一格；TG 英文那時候算在「圖文」裡。
英文讀者在訂閱者列表的語言欄多一行他收哪一版（＝他的寄送時段）。自動排程卡多「市場表換成當天數字」（markets.yml），失敗時「需要留意」會提醒。寄信時改寄其他英文版的通知用一般說法（「英文歐洲版還沒推上來，歐洲時段的英文讀者改收英文亞洲版」）。

2. 使用者：有時間順序就該像 n8n 那樣畫成流程圖，要一眼看懂在做什麼 → 8 項（2026-11-25 起 10 項）畫成流程圖：左邊「今天這期」（中文版 → 英文版），中文版出刊後分兩路往右：「寄給讀者」（亞洲 → 歐洲 → 美洲）、「貼到社群」（圖文 → 中文短影音 → 英文短影音），每一路依時間由左到右。

**固定的 10 項**（順序不變；時間是台北時間；2026-11-25 前是 8 項）：

| 組 | 方塊 | 對象 | 開始 | 期限 | 前一步 | 開始記錄 |
|---|---|---|---|---|---|---|
| 今天這期 | 中文版 | 中文版 | 08:00 | 09:00 | — | — |
| 今天這期 | 英文亞洲版 | 英文亞洲版（`/en/latest.json`、`/en/archive.json` 的 `regions`）；2026-11-26 以前是單一英文版 | 08:40 | 09:30 | 中文版 | — |
| 今天這期 | 英文歐洲版 | 英文歐洲版 | 倫敦 07:00（台北 15:00） | 倫敦 08:00 | — | 11/26 |
| 今天這期 | 英文美洲版 | 英文美洲版 | 紐約 05:00（台北 18:00） | 紐約 07:00 | — | 11/26 |
| 寄給讀者 | 亞洲 | 亞洲時段每位讀者（今天）；過去的日子看寄送紀錄 | 08:00 | 09:45 | 中文版 | — |
| 寄給讀者 | 歐洲 | 歐洲時段每位讀者 | 倫敦 08:00 | 倫敦 10:00 | 中文版 | — |
| 寄給讀者 | 美洲 | 美洲時段每位讀者 | 紐約 07:00 | 紐約 10:00 | 中文版 | — |
| 貼到社群 | 圖文 | TG 中文、Threads、Facebook、Instagram（2026-11-26 以前也含 TG 英文） | 08:00 | 10:00 | 中文版 | 11/18 |
| 貼到社群 | 中文短影音 | Threads、Facebook、IG Reels、TG 中文 | 08:30 | 10:30 | 中文版 | 11/24 |
| 貼到社群 | 傍晚短影音 | Threads、Facebook、IG Reels、YouTube（傍晚那支，`issues/日期/b`，稿子推上來就發） | 17:00 | 21:00 | — | 12/3 |
| 貼到社群 | 中文短版 | Facebook、IG Reels、YouTube（每天六支：一大早 3、4 點是昨天傍晚那支的精華 5、6，9 點起早上那支的精華 1；下午 15、16 點早上那支的精華 2、3，傍晚那支發出後一小時它的精華 4；看最新一次） | 09:00 | 21:30 | 中文短影音 | 12/3 |
| 貼到社群 | TG 英文 | Telegram 英文頻道貼英文美洲版（美洲那一波寄信時） | 紐約 07:00 | 紐約 10:00 | — | 11/26 |
| 貼到社群 | 英文短影音 | Threads、Facebook、IG Reels、TG 英文 | 紐約 08:00 | 紐約 12:00（台北隔天 01:00） | — | 11/23 |

**寄給讀者的「應收」**：今天這個時段寄出以後才訂閱的人（`waves.late`）不算，確認時的歡迎信已經附了最新一期，明天起照常收到（2026-11-23：一位當天傍晚才訂閱的讀者被算成「歐洲 0／1 沒收到」）。寄出的時間：亞洲＝今天第一次正式寄送，歐洲、美洲＝waveTick 觸發的時間；觸發時那個時段沒有讀者的話，之後出現的今天新訂閱都算 late。點開方塊會寫「N 位在寄出後才訂閱」。

**狀態**（每一項只會是其中一個，只由對象的結果和時間算出來）：

| 狀態 | 方塊 | 什麼時候 |
|---|---|---|
| 成功 | 綠 | 每個對象都完成 |
| 部分成功 | 橘 | 有完成的，也有失敗或過了期限還沒完成的；或工作失敗但有些對象已完成 |
| 失敗 | 紅 | 過了期限一個都沒完成；期限內所有對象都失敗；或工作本身失敗（短影音的 GitHub 工作）而且一個都沒完成 |
| 進行中 | 深灰 | 已經開始、還沒到期限，也沒有失敗的對象 |
| 未到時間 | 灰 | 還沒到開始時間，或前一步還沒好（例如還沒出刊就不會寄信） |
| 不適用 | 虛線框 | 這一天本來就不用做：那個時段沒有要寄的讀者；過去的日子歐洲／美洲沒有寄送紀錄 |
| 沒有紀錄 | 虛線框 | 這一項開始記錄之前的日子 |

| 區塊 | 內容 | 資料 |
|---|---|---|
| 結論 | 一天的狀態＝10 項裡最差的：**N 項失敗**（紅）、**N 項部分成功**（橘）、**目前都正常，還有 N 項沒做完**（白）、**全部成功**（綠）。下面一行是**下一步**（「下一步：20:00 寄給美洲讀者（紐約早上 7–10 點）」）或**正在進行**的那一項，都做完寫「今天的工作都做完了」 | 下面的 10 項 |
| 今天的流程 | 流程圖。每個方塊：名稱、狀態、時間（台北，開始–期限）、結果一行（「3／4 位收到」、平台小圓點＋「5／5 個平台」、「已上線・3 則」）。桌機從「中文版」畫線到兩路的第一個方塊（中文版成功時線是綠的）；手機（860px 以下）由上往下排。**點方塊**看細節：每個對象的結果與原因、**還沒收到的讀者名單**（點名字打開他的詳細資料）、寄信出錯的人、寄出後才訂閱的人數、GitHub 執行紀錄、亞洲時段過了期限還有人沒收到時連到「寄信工具」補寄。桌機細節在流程圖下面，手機直接展開在方塊下面。一打開會先選最需要看的那一項（失敗 → 部分成功 → 進行中），都沒有就不展開 | `/latest.json`、`/en/latest.json`、寄送紀錄、社群紀錄、`waves`（含 `unsent`、`late`）、GitHub `short.yml` |
| 需要留意 | 不影響上面狀態的事，沒有就不顯示：今天這期只有 1 則新聞（週日除外）；寄信時和讀者無關的訊息（例如三件事格式、Telegram）；個人版存檔失敗；有人超過一天沒按確認信；LINE 推播快到或會超過上限；Threads 權杖更新失敗；最近 4 天有 FB 短影音幾乎沒被推送（同〈曝光〉，2026-11-27 加）；data／threads／docs／site 最近一次執行失敗 | 寄送紀錄、訂閱者、LINE 用量、GitHub Actions、曝光紀錄 |
| 數字 | 有效訂閱（7 天加入／退訂）、收信管道（Email・LINE・兩個都收）、最近一期評分 | 訂閱者、評分 |
| 寄信工具 | 「寄測試信給我」（可選最近 14 期），和最近 5 次 mail.yml 工作。**補寄按鈕只在需要時出現**：今天這期已出刊、台北 09:45 以後、亞洲時段還有人今天沒收到。見下面〈寄信按鈕〉 | GitHub Actions、`waves.asia` |

寄信數字：每個時段只算自己的正式寄送（亞洲 `live`、歐洲 `live-europe`、美洲 `live-americas`），空跑（0 封）不影響結果。寄送紀錄的錯誤分兩種：開頭是讀者（`信箱：原因`、`line:…：原因`）的算那個時段的「出錯」；其他的放到〈需要留意〉。

### 訂閱人數

有效訂閱、最近 7 天加入／退訂、收信管道、超過一天沒按確認信；最近 30 天每天加入（綠）與退訂（紅）；**訂閱來源**（來源、全部、有效、最近 30 天，不含等待確認中的；2026-11-23 以前算好了卻沒顯示）；最近幾期評分。

### 影片（2026-12-04）

使用者：「參考 FB 是怎麼做的，我要知道我所有發布的影片是否成功，以及曝光度」。和〈曝光〉同一份資料（`adminReach`，每晚 23:30 抓），照 Facebook 後台的「成果」「規劃工具」「熱門內容」排：

| 區塊 | 內容 |
|---|---|
| 篩選 | 7／14／28 天、中英／中文／英文、全部／完整版／精華（記在瀏覽器） |
| 成績總表 | 這段期間幾支影片：表現好、一般、偏低、沒被推送、累積中各幾支，有平台沒發出去的列出來 |
| 數字卡 | 觀看次數（各平台）、看到的人、互動（讚＋留言＋分享）、新追蹤、每千人追蹤（主指標）、連結點擊（後五個只有 Facebook 給）；和前一段同樣長的期間比，下面是每天的走勢線（算在影片發出那天） |
| 每一支影片 | 週曆（週日到週六，可以往前翻到 30 天內）：每支影片一張卡，有縮圖、發出時間、早上／傍晚／精華 n／英文、各平台合計觀看、成績、各平台的觀看標籤；應該發卻沒有的平台標紅色 ✗。手機上一天一排 |
| 最多人看的影片 | 期間內各平台合計觀看最多的 10 支，直的縮圖左右滑 |
| 點影片 | 側欄：成績和原因、少發了哪些平台、各平台的觀看和平均看幾秒（點平台打開貼文），Facebook 的看到的人、新追蹤、每千人追蹤、互動、看完 %、55 歲以上 %、男性 % |

- **一支影片**＝同一個標題貼到各平台的那幾則；發出時間取最早那則
- **應該發到哪些平台**照 `site/admin/rules.js`：早上那支 TG 中文、Threads、FB、IG、YouTube；傍晚那支不發 Telegram；精華只發 FB、IG、YouTube；英文版暫停期間（`SHORT_EN_PAUSE`）只發 TG 英文和 YouTube。發出不到一天、或那個平台上次抓失敗的不算少發
- **成績**：發出不到一天＝累積中；Facebook 觀看不到 20 次（`WEAK_VIEWS`）＝沒被推送；同類影片（完整版／精華、中文／英文分開，最近 30 天已滿一天的）觀看中位數的 2 倍以上＝表現好、不到一半＝偏低；其他＝一般。同一類不到 5 支就和同語言的全部影片比
- **縮圖**：Facebook → Instagram → YouTube 依序試，都打不開就用標題做一張深綠底的（和影片同色）

### 曝光

2026-11-26 加；2026-11-28 改版（使用者：移到今天旁邊；要能依類別分類、要有柱狀圖，以最高標準做）。資料每天台北 23:30 左右更新一次（reach.yml），怎麼抓見 [reach.md](reach.md)。

**篩選列**（一列、放在所有數字和圖的上面，管整頁；桌機黏在頁首下面，手機不黏、平台一排左右滑；選擇存在這台裝置 `localStorage fm_reach_f`）：期間 7／14／30 天、平台（可以多選，全部平台）、類型（全部／短影音／圖文）、語言（中英／中文／英文，看貼文標題有沒有中文字）。

| 區塊 | 內容 |
|---|---|
| 上次抓的時間 | 「各平台的數字每天台北 23:30 自動抓」、上次抓的時間、「現在重新抓」按鈕 |
| 異常 | 上次有平台沒抓到（權杖過期要重新授權）；Facebook 短影音幾乎沒被推送（發文隔天不到 20 次） |
| 數字卡 | 觀看次數（照篩選）、一則的中位數、網站造訪、新訂閱；都和前一段同樣長的期間比（▲▼ 百分比；成長 3 倍以上寫「約 N 倍」；前一段不到 50 不算百分比；30 天沒有更早的資料）。網站造訪、新訂閱不分平台 |
| 每天觀看次數 | 疊起來的柱狀圖，算在發文那天、各平台一種顏色；特別高的一天截斷（有斷線、上面寫實際數字）；只選一個平台時不放圖例 |
| 各平台觀看 | 橫條，期間合計；下面寫幾則、一則的中位數 |
| 短影音和圖文比一比 | 每個平台兩條（實色短影音、淡色圖文），一則的中位數；不管「類型」篩選 |
| Facebook 短影音：誰在看、帶來什麼 | 2026-12-03 加（使用者：FB 後台的數據蠻有參考意義的）。看到的人（不重複）、影片帶來的新追蹤、每千位看到的人追蹤（主指標，看到的人不到 100 不算）、連結點擊、讚、留言、分享（照期間、語言篩選，不管平台篩選）；帶來最多新追蹤的 5 支；年齡、地區橫條和性別、台灣以外比例（最近 14 天、以觀看時間算的 %）。手機上數字排成兩欄 |
| 最多人看的 10 則 | 橫條，顏色＝平台，點標題打開貼文 |
| 從曝光到訂閱 | 社群觀看 → 網站造訪 → 新訂閱，每 100 次造訪幾位訂閱 |
| 追蹤人數 | 各平台現在的人數、比 7 天前 |
| 網站 | 訪客從哪裡來、最多人看的頁面（橫條；最近 14 天，Cloudflare 抽樣估算） |
| 全部貼文 | 表格，照篩選；可以依日期或觀看排序（圖的數字在這裡都查得到）；「新追蹤」欄只有 Facebook 短影音有 |

圖表的做法（dataviz 方法）：顏色跟著平台走（`--s1`…`--s5`，跟著淺色／深色換；已跑 validate_palette：兩種模式色盲分辨都通過，淺色有三個色對白底對比不到 3:1，所以每張圖都有圖例、數值標籤和全部貼文表格）；柱子最粗 24px、資料端 4px 圓角；區塊之間 2px 空隙；細實線格線；每根柱子、每一列都可以滑過或用鍵盤聚焦看數字（共用提示框，文字用 textContent）。用 HTML 畫（不是固定寬度的 SVG），手機上字不會縮小。元件在 site/admin/index.html 的 `stackedColumns`、`hbars`、`pairBars`。

### 自動檢查（2026-12-02）

[tool/check_admin.js](../tool/check_admin.js) 用假資料打開每一個分頁（電腦、手機寬度），抓程式錯誤、「打不開」、空白頁、畫面上出現 undefined／NaN。site.yml 每次部署之後跑；改後台之後先在自己電腦跑 `node tool/check_admin.js site`。API 加了新欄位要補進 [tool/fixtures/admin-api.json](../tool/fixtures/admin-api.json)，不然檢查會報「undefined」。

### 研究

2026-11-28 加（使用者：要有研究分頁——數據總結、市面上成熟的同類型產品、以訂閱和追蹤為目標的改善計畫、開始執行的按鈕；以最高標準做）。和值班助理、學習循環怎麼分工、按鈕按下去會發生什麼，見 [growth-system.md](growth-system.md)。資料：`/admin/api/reach`、`/admin/api/overview`（即時的數字）、`/admin/data/bot.json`（週一成長研究寫的總結、成熟產品、計畫，和 YouTube 頻道訂閱數）。

| 區塊 | 內容 |
|---|---|
| 每週模仿檢討（2026-12-02） | 使用者：「最重要的就是模仿」，後台要看得到。下一次是哪天（台北週一 11:30）、上一次的一句結論、我們這週的成績、這週最值得學的前 5 支（粉專、標題連結、觀看、讚、分享，🔍＝逐格拆解過，其他收起來）、最大的 3 個差距（附證據）、評分表（收起來）、改進的狀態（⏳ 樣片在分支等你說可以＋「看改了什麼」連到 GitHub 比較頁／✅ 已上線／✗ 不採用）、之前幾次、學習對象怎麼挑（標準與 ★ 固定、☆ 候選）。資料：`research/imitation/日期.json`、`research/benchmarks/shorts-benchmarks.json`（[tool/admin_bundle.js](../tool/admin_bundle.js) 部署時整理進 bot.json 的 `imitation`）。做法見 [shorts-v6.md](shorts-v6.md)〈每週模仿檢討〉 |
| 每週一自動執行 | 下一次是哪天 10:00、一週的流程（00:00 抓數字 → 10:00 AI 成長研究 → 自動開始寫稿實驗 → 14 天看結果）、上一次是哪天（超過一週沒更新會提醒）、上次自動開始了哪個寫稿實驗（`research/growth/auto.json`）；還沒量夠時顯示「5 支短影音量到 24 小時」的進度 |
| 成績單 | 曝光（社群觀看）、追蹤（各平台合計）、訂閱（有效、這週 +／−）、有幫助（最近 14 天好評比例、這週退訂），都和上週比；每張卡有最近 6 週的小柱狀圖（最後一根是這週）；好評低於 70% 或退訂偏多時「有幫助」變橘色；上面一句是成長研究寫的這週重點 |
| 卡在哪一步 | 看到 → 進站 → 訂閱 → 留下來（30 天沒退訂），每一步的數字和上一步的比例；成長研究選的瓶頸框紅色，下面一句話；最下面「誰在看」（`research/audience.json` 最新一筆） |
| 等你決定 | 只有網站類、你做類（寫稿類會自己跑）：標題、處理哪一步、類型、目標（現在 → 目標）、為什麼一句；「怎麼做」點開才看細節；「▶ 開始執行」「不做」（擁有者、管理員才能按，先確認） |
| 正在試 | 每一項：處理哪一步、第幾天／14、哪天看結果、是不是自動開始的；寫稿實驗有「停止，改回去」，網站類有預覽連結，你做類有「✓ 我做完了」；下面是排隊中的寫稿實驗（上一個結束自動開始，可以按「不要試」）和守門規則 |
| 學到的 | 每個結束的實驗一行（✅ 有效、➖ 沒差、↩️ 變差、⏹ 你停掉了＋結果），加上 playbook 裡已經採用或不採用的寫稿規則 |
| 參考：成熟的同類型產品 | 這週在瓶頸那一步值得學的 3 點；同類型產品、YouTube 頻道訂閱數收起來 |

按鈕：`POST /admin/api/plan` → plan.yml（[tool/plan_action.js](../tool/plan_action.js)）→ 觸發 site.yml，約 3 分鐘這一頁更新，Telegram 私訊下一步。2026-11-28 使用者：文字太多 → 每一區只留一眼看得懂的，細節收起來；同一天又說核心是曝光、追蹤、訂閱一週比一週好而且對讀者有幫助、研究太模糊 → 改成成績單、卡在哪一步、正在試、學到的（見 [growth-system.md](growth-system.md)）。資料另外讀 `/admin/api/feedback`（好評比例）。

圖表的提示框（手機上手指碰到柱子就跳出來）：換分頁、捲動、點別的地方都會收起來（使用者 2026-11-28 截圖：研究頁的提示框留在每日紀錄）。

### 助理

2026-11-28 加（使用者：後台也要看得到這兩天加的助理）。資料：`/admin/api/health`（值班助理的記憶，Apps Script `healthState`）、網站部署時整理的 `/admin/data/bot.json`（[tool/admin_bundle.js](../tool/admin_bundle.js)）。

| 區塊 | 內容 |
|---|---|
| 數字卡 | 值班助理最後一次檢查（超過 2.5 小時警告、暫停時說明）、今天自己處理・交給 Claude 幾件、學習進度（幾支短影音量到發出後一整天／5） |
| 等你決定 | 週報的建議，「✅ 同意」「❌ 不要」和 Telegram 同一條路（`POST /admin/api/rules` → approve.yml）；擁有者、管理員才能按；有建議時排在最上面 |
| 值班助理做了什麼 | 今天、昨天每一件：自己處理（做了什麼）、交給 Claude、已恢復的時間 |
| 學到的規則 | 每一條規則和狀態（圖示說明）、進行中的實驗、預設週期 |
| 週一週報 | 最新一份的第一句和各段（成長研究、讀者、學習），網址可以點 |
| 同類型短片 | 觀察名單這週特別成功的（觀看是該頻道平常的幾倍） |

### 每日紀錄

| 區塊 | 內容 | 資料 |
|---|---|---|
| 每一天 | 最近 14 天一天一列，和〈今天〉同一套規則：那天的結果（最差的狀態）、固定 10 項各一格（表頭分三組：今天這期、寄給讀者、貼到社群，和流程圖一樣）（✓ 成功、! 部分成功、✗ 失敗、… 進行中、· 未到時間、– 不適用或沒有紀錄；多個對象的寫完成數，例如 3/4；滑鼠移上去看沒完成的對象）、Email、LINE（當天所有正式寄送的合計）、👍／👎。點一列展開那天每一項的細節。只列寄送紀錄（最近 80 筆）涵蓋到的日子，比最舊那筆還早的不列（不然會被誤判成沒寄）。手機上左右捲動時「期數」留在左邊 | 寄送紀錄（最近 80 筆）、社群紀錄（最近 14 期）、`/archive.json`、`/en/archive.json`、評分 |
| 所有自動工作 | 每個自動工作：什麼時候跑、做什麼、最近一次結果與記錄連結。寫日報（routine）、寄給亞洲讀者與社群圖文（mail.yml）、中文短影音（short.yml）、寄給歐洲與美洲讀者（Apps Script waveTick）、市場資料更新（data.yml）、Threads 權杖更新（threads.yml，附權杖狀態）、曝光數字（reach.yml，2026-11-26 起）、文件檢查（docs.yml）、網站部署（site.yml）。2026-11-23 從〈今天〉搬過來（〈今天〉只留流程圖） | GitHub Actions、社群紀錄 |
| 寄送紀錄 | 時間、期數、模式（正式、正式・歐洲、正式・美洲、單獨重寄、測試）、應寄、寄出、LINE、錯誤。預設不顯示空跑（應寄、寄出、LINE 都是 0），勾選才顯示 | 寄送紀錄 |
| LINE 本月推播 | 已用／上限（直接問 LINE），並算出「依目前 LINE 讀者數每月大約要幾則」（每天出刊，× 30），超過上限標紅 | LINE API |
| Gmail 今天寄出 | 今天每日報＋測試信的封數／約 500 | 寄送紀錄 |

### 訂閱者

- 搜尋 Email 或 LINE 名稱；依狀態（訂閱中／已取消／待確認）、管道（只用 Email／只用 LINE／Email＋LINE）、寄送時段（亞洲／歐洲／美洲）、語言（中文／English）篩選。上方一行是有效訂閱者的分布：各時段、各語言幾位。
- **表上直接看得到**（2026-11-25 使用者：不要點進去才看得到）：語言、所在地（訂閱時網站偵測到的時區換成城市名，下面小字是寄送時段；沒偵測到的寫「—」，照亞洲時段寄）、預計收到（他當地幾點，下面小字是台北時間；在台北或沒有時區的只寫台北時間）。寄出時間的算法：亞洲＝出刊推上就寄，中文 08:40 前、英文 09:20 前（台北）；歐洲＝倫敦 08:00（2026-11-25 起）；美洲＝紐約 07:00（夏令時間自動換算）。已取消、待確認的人那一格變淡。
- 語言和時段都是讀者自己的設定：語言看他從中文站或英文站（/en/）訂閱，之後可在設定頁、LINE 選單的「English／中文」切換；時段由時區自動判斷，可在設定頁的「寄送時段」改。
- 點一列打開右側資料：狀態、加入日、上次寄送、語言、所在地（城市＋時區代碼）、寄送時段、預計收到、最後修改、推薦了幾人、勾選的項目、每天收到的內容、評分與意見、想追。
- **切換分頁不用等**：打開後台時在背景先讀好「今天」和「訂閱者」；之後切回來先畫上次的資料，超過 30 秒（訂閱者 60 秒）才在背景更新、讀好再換上。頂端的「更新於」見下面〈更新於〉。
- **最近訂閱動態**（表格上方）：有人新訂閱、回來訂閱、LINE 讀者加了 Email、取消訂閱，或在後台被停用、恢復，都記一筆（試算表「訂閱動態」，2026-11-25 起）。每筆寫時間、發生什麼、讀者（點名字打開他的資料；刪除的寫「已刪除的讀者」）、在哪裡做的、之後有效幾位。先列 8 筆，可展開到 30 筆。和通知信同一個來源，所以通知信關掉也看得到
- **訂閱通知信**（Apps Script `notifyAdmin`；收信的人在「管理者」頁各自打開或關掉，擁有者用 Gmail 寄，其他人走 Brevo）：
  - 開始收：Email 按了確認信、用 Google 訂閱、LINE 加好友、取消過又從設定頁或 LINE 回來、LINE 讀者加了 Email。寫讀者、方式、管道、語言、時區、寄送時段、勾選幾項、來源和目前有效訂閱人數
  - 取消訂閱（2026-11-25 加）：按信裡或設定頁的取消、只用 LINE 的人封鎖官方帳號或傳「取消」、在設定頁關掉 LINE。寫讀者、方式、管道、語言、時區、加入日、最後收到哪天和目前有效訂閱人數
  - 不通知：管理者自己的 Email、後台按「停用」（你自己做的）、LINE 讀者改用 Email 時停掉的那筆 LINE 訂閱（人還在收）、有 Email 的人只關掉 LINE（還會收到 Email）
  - 收不收：每位後台人員在「管理者」頁的「訂閱通知信」自己勾（擁有者存在指令碼屬性 `NOTIFY_OWNER`，其他人在「管理者」表的 `notify` 欄）；檢視者不能打開，因為信裡有讀者的 Email。指令碼屬性 `NOTIFY_NEW`＝`off` 時誰都不寄
- **每天收到的內容**：從今天往回到加入那天（最多 30 天），每天一列：
  - **寄出**：✓＋寄送服務（Brevo、Gmail、LINE；同時推了 LINE 會寫「＋LINE」）、✗ 失敗（滑鼠移上去看原因），或 —（那天沒寄）。今天還沒寄的有效訂閱者寫「還沒寄」，歐洲、美洲時段的人會加上台北約幾點寄（例如美洲時段台北約 20:00）。來源是試算表「寄送明細」，2026-11-21 起才有；更早的日子只要有他的個人版就打勾
  - **送達**：Brevo 回報收件人的郵件伺服器收下了（✓），或退信、被擋下、被標成垃圾信（✗）。用 Gmail 備援寄的、只用 LINE 的讀者看不到。需要 Pages secret `BREVO_API_KEY`（site.yml 從 GitHub secret 寫入）。只看送達，不看開信與點擊（隱私權頁沒有寫要看個人的開信紀錄；要加先改隱私權頁並問過使用者，品質準則第 34 條）
  - **看內容**：打開他那天的個人版（`/issues/日期/?v=閱讀碼`，只留 60 天）
- 動作：

| 按鈕 | 做什麼 |
|---|---|
| 看他 M/D 收到的 ↗ | 打開他那一期的個人版（`/issues/日期/?v=閱讀碼`，只能看） |
| 寄登入連結 | 寄一封登入連結到他的 Email（只用 LINE 的人沒有 Email，會提示請他在 LINE 按「我的設定」） |
| 停用／恢復訂閱 | `status` 改成 unsubscribed／active |
| 刪除所有資料 | 要輸入「刪除」才會執行。刪掉訂閱者那一列，以及他的評分與意見、想追、所有個人版、寄送明細。**不能復原**。隱私權頁承諾「寫信要求就在 7 天內刪除」，用這個按鈕 |

後台裡代表讀者的都是**閱讀碼**（`viewId`，由 token 算出、反推不回 token），API 從不回傳 token。就算後台畫面被別人看到，也拿不到任何人的設定權限。

### 讀者意見

- 篩選：期數、日期範圍（從／到）、只看 👍／只看 👎／只看有留言。
- **每期評分**：每期 👍、👎、喜歡的比例（👍÷(👍+👎)）、留言數，有合計。點一列就只看那一期。
- **留言**：全文、哪一期、誰寫的；點名字打開那位讀者的資料（已刪除的讀者顯示「已刪除」）。
- **想追**：上面是合併後的計數（用逗號、頓號、換行拆開，忽略空白和大小寫，同一個人寫兩次只算一次，例如「志祺七七 ×2」），下面是全文。想追沒有期數，只看日期範圍。決定加進主題清單就改 `site/menu.json`。
- 資料：試算表「評分」（time、date、email、rating＝up／down、comment）和「想追」（time、email、wish），各取最近 2000 筆。

### 主題熱度

- 每個項目（`site/menu.json` 的每天精選 6 區塊＋`pod:`／`yt:`／`nba:`／`topic:`）有幾位**有效**訂閱者勾選，條狀圖分只用 Email、兩者、只用 LINE，長度＝佔全部有效訂閱者的比例。每組裡依人數排序（每天精選照原順序），沒人追的變灰並在組標題寫「N 項沒人追」。
- 還有人勾、但 `menu.json` 已經拿掉或改名的 key，列在最下面「不在主題清單裡的 key」。
- **趨勢**：寄送紀錄只記總數、不記每個項目，所以從 2026-11-12 起，每天第一次打開這頁時把當天的數字存一列到試算表「菜單紀錄」（date、counts＝JSON：每個 key 的 [只用 Email, 只用 LINE, 兩者]）。滿 7 天後顯示「7 天 +2」，滿 30 天顯示 30 天的增減。哪天沒打開就沒有那天的快照，比較時用那天以前最近的一筆。

### 更新於（頂端）

使用者 2026-11-26：數字看起來像寫死的，要看得出每一頁都是自動抓的。右上角（深淺色按鈕左邊）的「⟳ 更新於 HH:MM」：

- 時間＝這一頁用到的資料最舊是什麼時候讀的（例如「曝光」看 `reach` 和 `overview` 兩個）；超過 1 分鐘加「（N 分鐘前）」。手機只顯示時間
- 任何資料正在讀時轉圈、寫「更新中…」
- **按一下**：清掉所有暫存，重讀這一頁，捲動位置不變
- **自動**：畫面開著時每 5 分鐘重讀一次；從別的瀏覽器分頁切回來、已經超過 5 分鐘也會馬上重讀。有對話框、讀者側欄打開或正在打字時不動；「訂閱者」「管理者」有自己的背景更新，不自動重讀
- 「運作方式」沒有資料，不顯示
- 2026-11-26 起取代「今天」頁內原本的「更新於／重新整理」

「曝光」的數字分兩層：打開頁面時讀的是試算表「曝光紀錄」（上面的「更新於」）；試算表裡的數字是 reach.yml 每天 23:30 去各平台抓的。所以「曝光」最上面另有一列寫「上次抓的是 M/D HH:mm（N 小時前）」，有寄信權限的人（`full`）可以按「**現在重新抓**」：`POST /admin/api/reach` 觸發 reach.yml（已經在跑就不再觸發），畫面每 20 秒看一次，寫入時間變了就自動換上新數字，最多等 5 分鐘。

### 深淺色

使用者 2026-11-26：後台一直沒有切換深淺色的地方。右上角的按鈕依序切換「◐ 自動」（跟手機或電腦的設定）→「☀ 淺色」→「☾ 深色」；選了淺色或深色就記在這台裝置（`localStorage` 的 `fm_admin_theme`，和網站的 `fm_theme` 分開），重新整理後照舊。顏色都用 `:root` 的變數，深色定義在 `@media (prefers-color-scheme: dark)` 的 `:root:not([data-theme="light"])` 和 `:root[data-theme="dark"]` 兩處，新加的顏色兩處都要寫。

### 運作方式

使用者 2026-11-25：「在後台寫一下整個專案大概是怎麼跑，就是流程圖」。分頁 id `how`（`site/admin/index.html` 的 `renderHow`），靜態說明、不讀任何資料：

- **整體流程**：① 材料（新聞與官方資料、Podcast／YouTube／NBA、市場數字）→ ② 寫稿（Claude 一天三次、照規則挑與寫、推上前檢查）→ ③ 自動處理（GitHub 存每一期、推上就換市場數字／做網頁 PDF 分享圖短影音／照時段寄信）→ ④ 讀者收到（Email、LINE、網站、Telegram 與社群）；下面一排是背後的服務（Google 試算表＋Apps Script、Cloudflare、Brevo）。桌機由左到右，手機由上到下。
- **一天的時間表**（台北時間）：02:17／05:17 抓資料 → 08:00 中文版 → 08:40 寄亞洲、社群圖文 → 09:20 英文亞洲版 → 10:00 中文短影音 → 03:00、04:00 昨天傍晚那支的精華 → 09:00 起精華 1 → 15:00 英文歐洲版＋傍晚短影音稿、精華 2 → 16:00 精華 3 → 16:00 寄歐洲 → 17:00 起發傍晚短影音、一小時後精華 4 → 18:00 英文美洲版＋英文短影音稿 → 20:00 寄美洲、Telegram 英文 → 21:00 英文短影音。顏色分 Claude 寫稿、送到讀者手上、抓資料。
- **出問題時看哪裡**：沒出刊、有人沒收到、社群沒貼、市場數字不是當天的、想看某人收到什麼，各自到哪個分頁看。

系統改了（時間、通路、服務），這一頁要和 README「系統總覽」一起改。

## 寄信按鈕

在「今天」頁。Pages Function 用 GitHub 權杖觸發 [.github/workflows/mail.yml](../.github/workflows/mail.yml)（workflow_dispatch），跟在 Actions 頁按 Run workflow 一樣。

| 按鈕 | 送給 mail.yml | 結果 |
|---|---|---|
| 寄測試信給我 | `mode=test`，`issue` 空白（今天）或選的那期 `issues/日期` | 只寄給 ADMIN，主旨有［測試］，不回寫 last_sent。可以選最近 14 期 |
| 重寄今天這期給他（讀者頁「動作」） | `mode=live`，`only`＝閱讀碼 | 正式寄送，只寄給這一位（Email，有綁 LINE 也推）。不看時段、今天收過也再寄一次，回寫 last_sent（晚一點的時段不會再寄）；不貼社群。要輸入「重寄」，後台紀錄 action＝`mail-resend`、target＝閱讀碼 |
| 補寄今天沒收到的人 | `mode=live`，`issue` 空白 | 正式寄送。`send_mail.js` 只寄今天這期、只給 `last_sent` 不是今天的有效訂閱者，已收到的不會重複。今天這期還沒產生時按鈕不能按 |

補寄的保護：

1. 畫面上要先在對話框輸入「補寄」，「寄出」才按得下去。
2. API 自己再檢查一次：沒帶 `confirm: "補寄"`、或 `issue` 不是今天，一律拒絕；也要帶 `X-Admin: 1` 和 Access 簽章（跟其他動作一樣）。
3. **先寫後台紀錄、才觸發**：每次按（測試或補寄）都在「後台紀錄」寫一列（action＝`mail-test`／`mail-live`，note＝哪一期）。寫不進去就不寄。
4. mail.yml 本來就是同時只跑一個（concurrency: mail），和 push、09:30 備援不會同時寄。

為什麼不能補寄舊的一期：`send_mail.js` 的正式模式只寄今天這期（避免手動重跑把舊的一期寄出去）。舊的一期只能寄測試信給自己看。

### 設定 MAIL_DISPATCH_TOKEN（一次）

沒設的話按鈕是灰的，寄信卡片會寫「要先設定 MAIL_DISPATCH_TOKEN」，其他功能照常。

1. GitHub → 右上頭像 → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token。
2. Token name：`fiveminute-admin-mail`；Expiration：1 年（到期前 GitHub 會寄信提醒，到時重做這幾步）。
3. Repository access：**Only select repositories** → `Shawn0604/podcast-collection`。
4. Permissions → Repository permissions → **Actions：Read and write**（Metadata：Read-only 會自動勾）。其他都不要給。
5. Generate token，複製（只會顯示一次）。
6. 存成 repo secret：repo → Settings → Secrets and variables → Actions → New repository secret，Name `MAIL_DISPATCH_TOKEN`，貼上。或在終端機 `gh secret set MAIL_DISPATCH_TOKEN -R Shawn0604/podcast-collection`（貼上後按 Enter）。
7. Actions → deploy site → Run workflow（site.yml 會把它寫進 Cloudflare Pages 的 secrets）。

這個權杖只能對這個 repo 觸發／查看 Actions，不能讀程式碼、不能改檔案、不能推 commit。外洩的話最壞是有人能觸發 mail.yml，而 mail.yml 只會寄今天這期給還沒收到的人（不會重複寄）；發現就到同一頁 Revoke。

## 後台人員與權限

2026-11-25 使用者：之後可能有其他管理者，要分權限，自己一定是最高權限。參考 Ghost（Owner／Administrator／Editor／Author／Contributor）、Mailchimp（Owner／Admin／Manager／Author／Viewer）、Shopify（店主＋員工權限）：都是**擁有者只有一位**，往下依「能不能動讀者資料、能不能大量寄信、能不能管人」分層。這個後台沒有編輯內容的功能（內容由 routine 寫），所以分成擁有者＋三種角色：

| 能做的事 | 擁有者 | 管理員 | 客服 | 檢視者 |
|---|---|---|---|---|
| 看今天、每日紀錄、訂閱人數、主題熱度 | ✓ | ✓ | ✓ | ✓ |
| 看讀者完整的 Email、LINE 名稱、個人版 | ✓ | ✓ | ✓ | 遮住 |
| 寄登入連結、停用、恢復訂閱 | ✓ | ✓ | ✓ | — |
| 重寄今天這期給單一讀者 | ✓ | ✓ | ✓ | — |
| 刪除讀者的所有資料 | ✓ | ✓ | — | — |
| 寄測試信、補寄給還沒收到的人 | ✓ | ✓ | — | — |
| 收訂閱通知信 | ✓ | ✓ | ✓ | — |
| 新增、移除後台人員，看操作紀錄 | ✓ | — | — | — |

- **擁有者**＝Pages secret `ADMIN_EMAILS`（沒設＝程式預設的 Shawn），和 Apps Script 的 `ADMIN` 同一位。不在「管理者」表上，不能被刪、被降級，所以不會把自己鎖在外面。
- **其他人**寫在試算表「管理者」。後台 API 每位每 60 秒問一次 `adminRole`（同一個 isolate 記住），角色改了最多 1 分鐘後生效；擁有者改人員時會立刻清掉。
- **權限在伺服器擋**（functions/admin/api 的 `PERMS`），畫面只是不顯示按鈕；沒權限回 `403`。檢視者拿到的讀者 Email 只留前兩個字和網域（`ju***@gmail.com`）、LINE 名稱只留第一個字、沒有大頭貼、沒有 Brevo 送達、沒有「看他收到的」。
- 寄測試信只會寄到擁有者信箱（`mail.yml` 測試模式寄給 ADMIN），管理員按的按鈕寫「寄測試信（寄到擁有者信箱）」。
- **「管理者」頁**：每個人都看得到自己的帳號、角色和「訂閱通知信」開關，和角色與權限表。擁有者另外看得到全部人員（改角色、移除、新增）和最近 100 筆**操作紀錄**（試算表「後台紀錄」：時間、誰、做了什麼、對象；對象是讀者時點名字打開他的資料）。
- **新增一位**要兩步：(1) 後台「管理者」頁填 Email、名稱、角色按加入；(2) Cloudflare Zero Trust → Access → Applications →「fiveminute - Cloudflare Pages」的 policy `shawn_admin` 加上這個 Email，他才通得過第一層登入。移除時兩邊都拿掉（只拿掉後台這邊，他登入後也只會看到「不在後台人員名單上」）。
- 本機測試：scratchpad 的 test_fn_roles.mjs 用真的 RS256 簽章、假的 Apps Script 回應，測過擁有者、管理員、客服、檢視者、不在名單上的人每個路徑和動作（26 項），不在 repo 裡。

## 怎麼擋人（兩層）

1. **Cloudflare Access**（Zero Trust Free）擋在 `fiveminute.today/admin` 前面：policy 列出放行的 Email（目前只有 `shawn901011@gmail.com`），登入方式是 One-time PIN（寄驗證碼到 Gmail），登入一次 24 小時。
2. **後台 API 自己再驗一次** Access 給的簽章（`Cf-Access-Jwt-Assertion`）：RS256 簽章要對得上團隊的公鑰、`aud` 要是這個 Access 應用程式、`iss` 是這個團隊、沒過期；再看這個 Email 是擁有者（`ADMIN_EMAILS`）或在「管理者」表上，**都不是就拒絕**。少了設定也一律拒絕，所以 Access 哪天被改壞，資料也不會外洩。
3. 動作（POST）另外要帶 `X-Admin: 1` 標頭，別的網站沒辦法趁你登入時替你送出。
4. 每個動作都記在試算表「後台紀錄」（時間、誰、做什麼、讀者代號）；刪除只留代號，不留 Email。

上線前用真的 RSA 簽章測過：沒登入、偽造的簽章、別的 Access 應用程式、別人的 Email、過期、發行者不對、沒設定，全部被擋，只有管理者能進。上線後也確認過：沒登入打開 `/admin` 或 `/admin/api/*` 都會被轉到 Cloudflare 登入頁。

## 設定（2026-11-12 完成）

| 東西 | 值 |
|---|---|
| Cloudflare Zero Trust 團隊 | `fancy-mode-2c00.cloudflareaccess.com`（Free 方案，50 人內免費；綁了卡但不會收費） |
| Access 應用程式 | 「fiveminute - Cloudflare Pages」：Destination `fiveminute.today` / `admin`，Policy `shawn_admin`（Allow、Emails = shawn901011@gmail.com），登入方式 One-time PIN |
| GitHub secrets | `ACCESS_TEAM`、`ACCESS_AUD`（site.yml 部署時寫進 Pages）；`ADMIN_EMAILS` 可不設；`MAIL_DISPATCH_TOKEN`（寄信按鈕用，見上面） |

**重建步驟**（換帳號或刪掉重來時）：

1. Cloudflare → Workers & Pages → `fiveminute` → Settings → Preview access → **Restrict previews**（會自動建一個 Access 應用程式，但只保護預覽網址）。
2. Zero Trust → Access → Applications → 編輯那個應用程式：Destinations 的 Subdomain 清空（拿掉 `*`）、Domain `fiveminute.today`、Path `admin`。
3. Policies：Create new policy → Allow、Include Emails 填管理者 → 加進這個應用程式；刪掉自動產生的「Allow Members」。
4. Authentication：勾 One-time PIN。存檔。
5. AUD 和團隊網域：用 `curl -sI https://fiveminute.today/admin/` 看轉址網址，`https://<團隊>.cloudflareaccess.com/...?kid=<AUD>`。
6. `gh secret set ACCESS_TEAM`、`gh secret set ACCESS_AUD`，再 Actions → deploy site → Run workflow。

## 寄送紀錄（試算表「寄送紀錄」）

`send_mail.js` 每次寄完寫一筆（寫不進去不影響寄信）：

| 欄位 | 內容 |
|---|---|
| `time` | 寫入時間 |
| `date` | 期數 |
| `mode` | `live`（正式）／`test` |
| `total` | 這次要處理的人數（今天還沒寄過的有效訂閱者） |
| `sent` | 寄出的 Email 封數 |
| `line` | 推出的 LINE 則數 |
| `personal_fail` | 個人版存檔失敗的人數（他們的 LINE 會改連共用版） |
| `errors` | 錯誤，一行一個 |

只有「寄完」才會寫。今天這期不存在、或檔案缺欄位時不會寫，燈號會停在「還沒寄」，你也會收到失敗通知信。

## 社群紀錄（試算表「社群紀錄」）

[tool/social_log.js](../tool/social_log.js) 寫，從 2026-11-18 開始記：

- mail Action 正式寄送時，Telegram 兩個頻道、Threads、Facebook、Instagram 各寫一筆（測試模式不寫）
- 手動補貼（Actions 的 threads、telegram、facebook）也寫，`note` 是「手動補貼」
- threads Action 每週二更新權杖寫一筆，`platform` 是 `threads-token`
- short Action（短影音）每個平台寫一筆，`platform` 是 `threads-video`、`facebook-video`、`instagram-reels`、`telegram-zh-video`、`youtube-shorts`（英文版加 `-en`、Telegram 是 `telegram-en-video`）。YouTube 從 `rules.js` 的 `YOUTUBE_FROM` 那天起才列進〈今天〉，`source` 是 `short`

| 欄位 | 內容 |
|---|---|
| `time` | 寫入時間 |
| `date` | 期數 |
| `platform` | `telegram-zh`、`telegram-en`、`threads`、`facebook`、`instagram`、`threads-token`；短影音 `threads-video`、`facebook-video`、`instagram-reels`、`telegram-zh-video`；英文短影音 `threads-video-en`、`facebook-video-en`、`instagram-reels-en`、`telegram-en-video`；YouTube `youtube-shorts`、`youtube-shorts-en`（2026-12-02）；中文短版 `facebook-clip`、`instagram-clip`、`youtube-clip`；傍晚那支 `threads-video-b`、`facebook-video-b`、`instagram-reels-b`、`youtube-shorts-b`（2026-12-03） |
| `status` | `posted`、`skipped`（之前已貼過，也算成功）、`text`（改發純文字）、`failed` |
| `note` | 失敗原因或備註 |
| `source` | 哪個 Action 寫的 |

卡片怎麼合併同一期、同一平台的多筆：貼成功過就顯示成功，之後重跑失敗（例如 09:30 備援時權杖剛好失效）只在下面註明「之後重跑失敗」；從來沒成功才顯示最後一次的失敗。寫不進去不影響發文。

## 值班助理（2026-11-27）

### 直接問助理（2026-12-01）

使用者：Telegram 應該是一個智能體，不只是 9 個按鈕；出問題時問它哪裡出問題，它要能說、提出解決方案，最好自己解完再跟我說。同一天：「我要的是一個 AI 助理，不是我打關鍵字才去後端撈資料」，要免費 → 第一線改成 Gemini（AI Studio 免費金鑰），Claude 只做要改程式、深入查的事。

**AI 助理**（[lib/assistant_chat.mjs](../lib/assistant_chat.mjs)）：

```
你在 Telegram 打字（不是按鈕、不是指令；打招呼也算）
  → functions/telegram/webhook.js → Gemini（GEMINI_API_KEY，免費金鑰；模型依序 gemini-3.8-flash → gemini-flash-lite-latest → gemini-3.5-flash，額度用完、忙線或第一次呼叫 6 秒沒回就換下一個；免費額度下 3.8-flash 常忙線，實際多半由 flash-lite 回答）
     自己決定查哪些資料（可以一次查好幾份，最多 4 輪、22 秒內）：
       today_status、yesterday_report、growth_stats、subscribers、shorts_performance、reader_feedback、research、learning、weekly_report、automation_runs
       （和按鈕、後台同一份資料；送出前遮掉 Email、拿掉 LINE 名稱與頭像、權杖）
     幾秒內回答：先講結論，3–8 行，純文字
     要補寄、重發社群、重新部署 → 只在回覆下面放「✅ 確認」按鈕（ai:m:<時段>、ai:p:<平台>、ai:s）
       你按了 → 先寫後台紀錄（AI 助理／chat-action，寫不進去就不做）→ 觸發 mail.yml（只寄還沒收到的人）、threads.yml／facebook.yml／telegram.yml（已貼過會跳過）、site.yml
     要改程式、改設定、查 GitHub 紀錄找原因 → hand_to_claude：交給下面的 Claude（回覆最後附「約 3–6 分鐘回你」＋對話連結）
  記得最近 12 則對話（Cloudflare 快取，6 小時；只是讓「那個」「剛剛」接得上）
  Gemini 全部不能用（三個模型額度都用完、沒設金鑰）→ 整個問題照原本的做法交給 Claude，並說明原因
```

- 免費額度：每個模型每天有次數上限（Google 依模型訂，可能調整），三個模型輪流用；短影音配音用的是另外的語音模型，額度分開。免費版的對話內容 Google 可能用來改進產品，所以讀者個資先遮掉。看現在能用哪些模型：health.yml 手動執行 `gemini`
- 測試：[tool/test_assistant_chat.mjs](../tool/test_assistant_chat.mjs)（假的 Gemini）；線上試問：health.yml `ask`

**交給 Claude**（Gemini 判斷要改程式或深入查、或 Gemini 不能用時）：

```
  → 讀現在的狀況（和〈今天〉同一套規則：tick.js 的 snapshot）
  → 叫醒 Claude 值班助理（routine，payload mode chat：要它做的事、你的原話、最近的對話、快照）
  → Claude 查原因、能修的直接修（規則同下面的 A、B、C；修法照〈修法怎麼上線〉自動上線或給你合併按鈕）
  → 推 notes/assistant/chat-日期-時間.txt（💬 開頭，12 行內）＋ notes/chat/log.jsonl（問答紀錄，下一次接得上「那個」）
  → health.yml 私訊給你
```

- 能問的：「今天有問題嗎」「英文版為什麼沒寄」「這週訂閱怎麼樣」「幫我把字幕再放大」。小改動（寫稿說明、文件）會自動上線；網站、寄信、排程的改動給你合併按鈕；大的改動先說打算怎麼做，問你要不要做
- 不認得的 `/指令` 只回說明；按鈕照舊馬上回固定的資料
- 交給 Claude 一次＝一次 Claude 雲端工作，和每天寫日報共用用量；一天最多 30 次（`CHAT_LIMIT`，用 Cloudflare 快取計數）。Gemini 回答不算次數
- 想接著討論：點「過程 👉 打開對話」，在 Claude App 裡繼續（routine/assistant-prompt.txt〈五〉）

**異常時先處理、處理完再通知**（同一天改）：每小時的檢查遇到自己修不了的，交給 Claude 時只安靜地傳一則「🔍 發現異常，助理正在處理」（不響），Claude 處理完的回報（修好了、或需要你做什麼）才會響；叫不醒 Claude 才大聲傳「⚠️ 需要看一下」。


使用者：電腦不一定在身邊，要有助理定期檢查後台；發現異常能自己修的就修，不能修的跟我討論。通知用 Telegram 私訊。

**怎麼運作**

```
Apps Script healthTick（每小時，準時）
  → functions/health/tick.js：讀後台同一份資料、用同一套規則（site/admin/rules.js）判斷今天的每一項
      全部正常 → 不出聲
      失敗／部分成功：
        能自己修 → 先寫後台紀錄（auto-fix）→ 觸發 GitHub Action → 私訊「🔧 自己處理了」
                   40 分鐘後還沒好 → 交給 Claude
        不能自己修 → 叫醒 Claude 的「值班助理」routine → 私訊「⚠️ 需要看一下」＋對話連結
      恢復了 → 私訊「✅ 已恢復」
  → Claude 值班助理（routine/assistant-prompt.txt）查原因、處理或提出修法
      → 回報寫成 notes/assistant/日期-時間.txt 推上 main → health.yml 私訊使用者
```

**自己修的範圍**（已知、安全、重來也不會重複；每一項每天最多一次）

| 狀況 | 怎麼修 | 為什麼安全 |
|---|---|---|
| 某個時段過了期限，還有讀者沒收到 | 觸發 `mail.yml` 補寄那個時段 | `send_mail.js` 只寄今天還沒收到的人；寄信 Action 還在跑就先不動 |
| 社群圖文 Threads／Facebook／Instagram／TG 中文 失敗或過了期限沒有紀錄 | 觸發那個平台的手動發文（`threads.yml`、`facebook.yml`、`telegram.yml`） | 各工具會跳過今天已經貼過的 |
| 中文短影音的工作失敗、一個平台都沒發出去 | 用 main 上最新的稿子重做一次並發文（2026-12-02 起；以前是重跑那一次，會用當時的舊稿，稿子改短後還是失敗） |
| 中英文短影音只差 YouTube（其他平台都發了，YouTube 失敗或過了期限沒紀錄） | 同一期再跑一次 short.yml post（英文版 `issues/日期/en`、傍晚那支 `issues/日期/b`）；其他平台讀最近貼文或社群紀錄會跳過，YouTube 讀最近上傳也會跳過（2026-12-02） | 一個平台都還沒發，不會重複；已貼過的平台會跳過 |
| 網站部署失敗（多半是 Cloudflare 暫時故障） | 從 main 重新部署（每天最多一次） | 部署本身可以重來 |

其他的（中文版或英文地區版沒推上、英文短影音、TG 英文、文件檢查、市場資料、Threads 權杖、自己修了還是不行）都交給 Claude。

**Claude 值班助理**（routine「值班助理（早上五分鐘）」`trig_01GEgQ6qALM1MsurYRZZUJKs`，沒有排程，只由上面叫醒）：照 [routine/assistant-prompt.txt](../routine/assistant-prompt.txt) 做。拿到的資料有每一項哪裡不對、試過什麼、失敗那次 Action 的最後幾十行紀錄。分三種處理：
- 直接處理：今天的中文版或英文地區版沒推上、還沒到推送時限 → 照 routine/prompt.txt 補寫推上（過了時限、讀者已改收別版就不補寫，只回報原因）；文件檢查只是文件和程式對不上 → 改文件
- 改程式、設定、檢查、寫稿說明 → 改好推到分支 `assistant/…`，由 `fix.yml` 決定怎麼上線（下面〈修法怎麼上線〉）
- 只有使用者能做：權杖、帳號、平台審核 → 寫清楚步驟

**修法怎麼上線**（使用者 2026-12-01：「可以有問題自動修好嗎」。之前每個修法都要回到對話說「合併」，11/30 兩個修法因此等了一整天）：分支推上來 → [.github/workflows/fix.yml](../.github/workflows/fix.yml) → [tool/fix_branch.js](../tool/fix_branch.js) 照白名單分三類，白名單由程式把關，不靠 Claude 自己判斷：

| 修法改到 | 怎麼上線 | 私訊 |
|---|---|---|
| 只有說明文件（`docs/*.md`、各資料夾的 `README.md`）、寫稿說明（`routine/prompt.txt`、`routine/short-example*.json`）、內容檢查（`tool/check_digest*.js`、`check_short.js`、`check_issue.js`），加起來 120 行內 | 在合併後的版本跑 docs.yml 的全部檢查，通過就直接合併上線 | 🔧 已自動修好＋「↩️ 撤回」 |
| 其他（寄信、發文、訂閱者資料、網站、自動排程、其他程式、值班助理自己的規則） | 先跑一次檢查，通過才問；使用者按「✅ 合併」約 1 分鐘上線，「❌ 不要」刪掉分支 | 🛠 修法等你決定＋兩個按鈕 |
| 已經推過的期數（`issues/`）、`state/`、`data/`，或刪檔 | 不合併 | ⛔ 請到 Claude 的對話處理 |

- 撤回：只撤回 fix.yml 自己做的合併（commit 訊息開頭「fix: 合併 assistant/」），撤回後一樣跑檢查
- 含 `.github/workflows/` 的修法：GitHub 不讓 Actions 的權杖推工作流程檔，按「合併」會叫醒 Claude 值班助理（payload `mode: merge`）合併，約 5 分鐘
- GitHub 權杖推的 commit 不會觸發其他工作流程，所以合併、撤回後 fix_branch.js 自己觸發 docs.yml，需要時再觸發 site.yml、apps-script.yml、line-richmenu.yml
- 檢查沒過、和 main 衝突：不合併，私訊原因，分支留著
- 按鈕：`functions/telegram/webhook.js` 收到 `fx:m:`／`fx:n:`／`fx:r:` 就用 `MAIL_DISPATCH_TOKEN` 觸發 fix.yml
- 永遠不自動：密鑰、刪資料、改已經寄出的期數、強制覆蓋

使用者從私訊的「打開對話」連結（或 Claude App → Code）進到那次的對話，就能直接和它討論。

**私訊**：台北晚上 11 點到早上 7 點一律靜音（照送、不響）。連續 3 次讀不到後台資料會私訊。

**選單**（使用者 2026-11-28：選單太少，至少要有數據統計、研究分析，參考成熟產品；同一天：兩欄四列會擋到訊息 → 改成三欄三列、短名稱、可以收起來）：和 bot 的私訊下方 9 個按鈕（按輸入框旁的鍵盤圖示收起來），也可以直接打指令。不登記 Telegram 的指令清單：登記了左下會多一個「選單」鍵，跳出來的清單和按鈕重複、會擋住畫面（使用者 2026-11-28）。參考 Shopify、Stripe、Google Analytics 手機 App：每頁只放幾個關鍵數字，都是「最近 7 天，和前 7 天比」，細節連到後台。內容在 [lib/bot_views.mjs](../lib/bot_views.mjs)，資料來自 Apps Script（和後台同一份）與部署時整理的 `/admin/data/bot.json`（[tool/admin_bundle.js](../tool/admin_bundle.js)）。

| 按鈕 | 指令 | 內容 |
|---|---|---|
| 📊 狀況 | `/status` | 最上面「🙋 需要你做的事」（等你決定的建議、曝光數字抓不到的平台），沒有就不顯示；其他見下面「📊 助理狀況」 |
| 📋 日報 | `/report` | 昨天的日報 |
| 📈 數據 | `/stats` | 先回答這週訂閱成長多少（和上週比）；從看到訂閱：社群觀看 → 網站造訪 → 新訂閱、每 100 次造訪幾位訂閱；社群觀看（Telegram 中英文合併）；網站從哪裡來（Facebook 各網址合併）；新訂閱從哪裡來（白話名稱，「直接打開」過半時說明原因）；追蹤 |
| 🎬 短影音 | `/shorts` | 最新一支各平台的觀看；這週合計（上週沒有短影音就不比）與各平台一支的中位數；這週最多人看的 3 支；標題寫法（FB 中文：問句對陳述句的中位數）；學習進度（幾支量到發出後一整天） |
| 🔎 研究 | `/research` | 最新週報的研究段＋觀察名單這週特別成功的 3 支（不列新聞台） |
| 💬 留言 | `/readers` | 近 7 天評分與留言、讀者想追的、最新週報的社群留言整理 |
| 🧪 學習 | `/learning` | 第幾階段、進度條（滿 5 支開始比）、等你決定的建議（另外各一則帶同意／不要按鈕）、規則與狀態（附圖示說明）、進行中的實驗、預設週期 |
| 📅 週報 | `/weekly` | 最新一份週一週報全文 |
| ❓ 說明 | `/help` | 每個按鈕在做什麼、按鈕擋到時怎麼收起來 |

各頁怎麼排（使用者 2026-11-28：照我們的對話做成最符合我用的）：先放結論和需要使用者做的事，數字都和上週比、用白話名稱，分不出意義的（Telegram 個位數的中位數）合併或拿掉。改選單：改 `lib/bot_views.mjs`，推上去部署後，health.yml 手動執行 `webhook` 讓 Telegram 換上新的按鈕和指令。

**「📊 助理狀況」**（使用者 2026-11-28）：「📊 助理狀況」（或 `/status`）隨時回覆現在的情況：今天每一項的狀態、有問題的、下一步、助理最後一次檢查的時間（超過 2.5 小時沒檢查會警告）、今天自己處理和交給 Claude 的件數、下一份週一週報；訊息下的「🔄 重新整理」直接更新那一則。「📋 昨天日報」（或 `/report`）回覆昨天的日報。只回使用者本人。做法：Telegram webhook → [functions/telegram/webhook.js](../functions/telegram/webhook.js)；設定一次：health.yml 手動執行 `webhook`。設了 webhook 之後 `chat-id` 不能用（getUpdates），要先 `unhook`。

**每天的日報**（使用者 2026-11-27：助理要每天傳報告）：每天早上 7 點後第一次檢查，私訊昨天的日報，也證明助理還在跑。內容：10 項的結論（有問題的列出哪一項、哪裡不對）、今天這期四版、三個時段寄了多少（Email＋LINE）、社群各項發了幾個平台、值班助理自己處理和交給 Claude 的件數、有效訂閱與昨天／近 7 天的加入退訂、讀者評分、昨天貼文的觀看次數與網站造訪（每天 23:30 抓的，之後還會增加）。想現在看一份：health.yml 手動執行 `report`。

**記憶**：哪些問題通知過、修過，存在 Apps Script 的指令碼屬性 `health_state`（tick.js 回傳、healthTick 存回；只留昨天以後）。指令碼屬性 `HEALTH=off` 可以暫停。

**設定（一次）**
1. 在 Telegram 打開 bot（和頻道同一個）按「開始」→ GitHub Actions → health → Run workflow `chat-id`，紀錄裡印出使用者的 chat id → 設成 repo secret `TELEGRAM_OWNER_CHAT`
2. claude.ai/code/routines → 值班助理 → 加一個 API 觸發 → Generate token → 設成 repo secret `CLAUDE_ASSISTANT_TOKEN`（沒設的話只私訊、不叫 Claude）
3. 重新部署網站（site.yml 把兩個 secret 寫進 Cloudflare Pages）、部署 Apps Script（建立 healthTick 觸發器）
4. 確認：health.yml 手動執行 `test`（測試私訊）、`dry`（線上判斷一次、只印結果）、`report`（現在私訊一份日報）

**頭像**（2026-11-27）：bot 私訊裡的頭像是 `assets/assistant-avatar/` 的其中一張。使用者要女助理（看了心情比較好）：`f-long`（長髮）、`f-bob`（短髮）、`f-bun`（包頭），原創扁平插畫，戴萊姆色耳麥、胸前 5′ 徽章，`female.py` 畫的；另外有品牌 5′＋徽章的 `a-check`、`b-pulse`、`c-clock`（`make.py`）。換頭像：health.yml 手動執行 `avatar` 選一張（`setMyProfilePhoto`；這個 bot 也負責貼頻道，但頻道有自己的頭像，不受影響）。

**改規則**：判斷在 `site/admin/rules.js`（後台和助理共用，改一次兩邊一起變）；自己修的範圍在 `functions/health/tick.js` 的 `planFix`；Claude 的做法在 `routine/assistant-prompt.txt`。改完跑 `node tool/test_health.mjs`。

## 疑難排解

| 狀況 | 原因 | 解法 |
|---|---|---|
| 打開 /admin 沒有要你登入，直接看到頁面但寫「沒有權限」 | Access 應用程式沒有涵蓋正式網址（只保護預覽） | 照「重建步驟」第 2 步 |
| 登入後寫「沒有權限」 | `ACCESS_TEAM`／`ACCESS_AUD` 沒設、設錯，或登入的 Email 不在 `ADMIN_EMAILS` | 對照轉址網址裡的值，重設 secret 後重新部署 |
| 收不到驗證碼 | Cloudflare 的信進了垃圾郵件 | 搜尋寄件人 cloudflareaccess.com |
| LINE 用量顯示「讀不到」 | Pages 上的 `LINE_CHANNEL_ACCESS_TOKEN` 失效 | 重設 GitHub secret 後重新部署 |
| 寄送紀錄一直是空的 | mail.yml 還沒跑過新版，或 `SEND_API_KEY` 不對 | 看 mail.yml 記錄裡有沒有「寄送紀錄寫入失敗」 |
| 寄信按鈕是灰的、寫要先設定 | Pages 上沒有 `MAIL_DISPATCH_TOKEN` | 照〈設定 MAIL_DISPATCH_TOKEN〉 |
| 按了寫「GitHub 拒絕了（401／403／404）」 | 權杖過期、被撤銷，或沒選到這個 repo、沒給 Actions: Read and write | 重做權杖，更新 secret，重新部署 |
| 按了寫「後台紀錄寫不進去，沒有寄」 | Apps Script 出錯或 `SEND_API_KEY` 不對 | 看 Apps Script 的執行紀錄；這時候可以到 GitHub Actions 頁手動 Run workflow |
| 菜單熱度沒有 7 天變化 | 「菜單紀錄」還不滿 7 天 | 等；每天打開一次這頁就會多一筆 |

## 之後可以加

- 菜單熱度加「最近都沒新內容的」項目（`data/latest/follow.json`）。
- 回饋頁標記「已讀／已處理」。

## 本機測試

- `node tool/test_code_gs.js`：Code.gs 的 LINE 流程和後台 v2（回饋、菜單快照一天一筆、寄信紀錄、沒帶 key 一律拒絕）。
- `node tool/test_health.mjs`：值班助理的 11 個情境（假的 Apps Script、GitHub、Telegram、Claude）。
- 後台 v2 上線前也用真的 RSA 簽章在本機跑過 Pages Function：沒登入、偽造簽章、別人的 Email、別的 AUD、過期、沒設定，六個 GET 和寄信 POST 全部 403；補寄沒輸入「補寄」、期數不是今天、沒帶 X-Admin 都被拒絕；後台紀錄寫不進去時不會觸發 GitHub。
