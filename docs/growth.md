# 增加曝光與訂閱：計畫與來源紀錄

← 回到 [總覽](../README.md)

2026-11-16 整理。目標：讓更多人看到「早上五分鐘」並訂閱。前提（使用者定的）：

- 不做需要持續社交的事（社團經營、私訊、互動留言）。只做**設定一次就會自己跑**的管道。
- 免費或很低的成本。
- 主要讀者是台灣以外的台灣人與華人，其次是台灣讀者。
- 專案正在收斂（見 README 的「待驗證清單」）：下面第 3 項以後是新功能，等清單大致清空再開始。

現況（2026-11-16）：寄送紀錄上的讀者約 1 人。Threads、Facebook 每期自動發一則；Telegram 兩個頻道；`/learn/`、`/podcasts/` 長青頁；Search Console、Bing 已驗證；目錄已送 InboxReads、TGStat。

---

## 一、來源紀錄（已上線，2026-11-16）

不知道訂閱者從哪裡來，就無法判斷哪個管道有效，所以這一項先做。

### 記什麼

訂閱者試算表多一欄 `source`，格式是 `來源:落地頁`，例如 `threads:issue`、`google:learn`、`direct:home`。只在**第一次訂閱時**寫入，之後不改。

| 來源（冒號前） | 怎麼判斷 |
|---|---|
| `threads`、`facebook`、`telegram`… | 連結上帶的 `?src=`（我們自己發的貼文都有帶），或 `utm_source` |
| `friend` | 連結帶推薦碼 `?ref=` |
| `google`、`bing`、`yahoo`、`duckduckgo` | 從搜尋引擎點進來（瀏覽器給的來源網址） |
| 其他網域，例如 `vocus.cc` | 從別的網站點進來 |
| `direct` | 直接輸入網址、書籤，或 App 沒有給來源 |
| `line` | 直接在 LINE 加好友訂閱，沒有經過網站 |
| 空白 | 2026-11-16 以前訂閱的人 |

| 落地頁（冒號後） | 第一次到的是哪種頁面 |
|---|---|
| `home` | 首頁 |
| `issue` | 某一期 |
| `learn` | 名詞解釋 |
| `podcast` | 節目頁 |
| `adr` | 台積電 ADR 溢價（`/tsmc-adr/`） |
| `fx` | 新台幣匯率（`/usd-twd/`） |
| `holidays` | 台股休市日（`/twse-holidays/`） |
| `company` | 看懂公司（`/companies/`） |
| `short` | 短影音落地頁（`/v/日期/`，2026-11-27 起） |
| `method` | 編輯原則 |
| `other` | 其他 |

### 怎麼運作

1. 讀者第一次到網站時，`site/index.html` 的 `SRC` 算出來源，記在這台裝置（`localStorage` 的 `fm_src`）。之後再來不會改；唯一例外是原本記的是 `direct`、這次有明確來源，會換成新的。
2. 訂閱時（Email、Google 帳號、LINE 兩步訂閱）隨 API 的 `src` 參數送出，Apps Script 寫進 `source` 欄。
3. 後台 `/admin`「訂閱人數」頁的「訂閱來源」表：每個來源的總人數、有效人數、最近 30 天新增。點開一位讀者也看得到他的來源。

只記來源類別，不記完整的來源網址，也不和瀏覽紀錄連結。隱私權頁有寫。

### 哪些連結帶了標記

| 管道 | 連結 |
|---|---|
| Threads 貼文 | `/issues/日期/?src=threads` |
| Facebook 貼文 | `/issues/日期/?src=facebook` |
| Telegram 貼文 | `/issues/日期/?src=telegram`（英文頻道在 `/en/` 底下） |
| 短影音貼文（Threads、Facebook） | Threads 說明文字連到落地頁 `/v/日期/?src=threads_short`；Facebook 說明文字不放連結，影片下面粉專的留言 `/v/日期/?src=facebook_comment`（落地頁還沒上線就連 `/issues/日期/`，標記相同）。`facebook_short` 只用在 2026-11-27 當天（說明文字還有連結）。2026-12-03 起中文留言改連 `/go/line?src=facebook_comment`（精華 `facebook_clip`） |
| FB 留言「訂閱」的自動私訊（2026-12-03） | `/go/line?src=fb_dm`（Meta 商業套件的「留言以傳送訊息」，Instagram 的留言也用同一則，所以也記成 `fb_dm`） |
| FB 粉專的「註冊」按鈕（2026-12-03） | `/go/line?src=fb_button` |
| 短影音貼文（Telegram） | `/issues/日期/?src=telegram_short`（頻道的人多半已經訂閱，照舊連當期）；Instagram 說明文字的網址不能點，靠個人檔案連結 |
| 英文短影音貼文 | `/en/v/日期/?src=threads_short_en`、Facebook 留言 `facebook_comment_en`；Telegram `/en/issues/日期/?src=telegram_short_en` |
| 信件最上面「朋友轉寄給你的？免費訂閱」 | `/?ref=推薦碼&src=forward`（英文 `/en/?…`） |
| 分享按鈕（信尾、歡迎信、每期網頁） | `/issues/日期/?ref=推薦碼&src=share_line`、`share_whatsapp`、`share_facebook`、`share_linkedin`；網頁的「複製連結」是 `share_link`，上方「分享本期」（手機的系統分享選單）是 `share`；信尾「你的推薦連結」是 `/?ref=推薦碼&src=share_mail` |
| RSS 訂閱源 | `/issues/日期/?src=rss`（英文 `/en/issues/日期/?src=rss`） |
| 個人檔案連結（2026-11-27 週一週報的第一個實驗，使用者在各平台後台手動改一次） | Facebook 粉專「網站」欄 `/?src=facebook_page`、Instagram 個人檔案 `/?src=instagram_bio`、Threads 個人檔案 `/?src=threads_bio`；YouTube 頻道連結（2026-12-02）`/?src=youtube_bio`、英文 `/en/?src=youtube_bio`；落地頁都是 `home` |

之後新增任何管道（Podcast 節目說明、目錄、方格子文章…）時，連結一律加 `?src=名稱`（小寫英數，30 字以內）。

---

## 二、把已經在做的做對

### 1. Threads 發文格式（未做）

台灣是 Threads 最活躍的市場之一，是目前最有機會的管道。現在的發法有四個問題（`tool/threads.js` 的 `threadsPost`）：

| 問題 | 改法 |
|---|---|
| 連結放在貼文裡（「閱讀全文：…」），平台普遍降低帶外部連結貼文的觸及 | 主貼文只放內容，連結放在自己的第一則回覆（API 的 `reply_to_id`） |
| 一天只發一則 | 三個重點拆成三則，分早、午、晚發；晚上加一則「明天要看」 |
| 沒有主題標籤 | 每則加一個主題（台股、美股、AI…） |
| 第一行是刊頭和日期 | 第一行直接寫當天最重要的那句話 |

等 11/16 第一次全自動發文驗證完再改。

### 2. Facebook（未做）

連結移到留言。粉專的自然觸及本來就低，不期待太多。

### 3. Instagram（✅ 2026-11-16）

2026-11-16 上線：沿用 Facebook 粉專的權杖（沒有到期日），每期自動發一則圖卡貼文，第一則已發出。見 [instagram.md](instagram.md)。個人檔案的連結用 `https://fiveminute.today/?src=instagram`。

---

## 三、還沒開的大管道

### 4. 語音版 Podcast（未做，預期最大）

每天把當期內容用語音合成轉成 3–5 分鐘音檔，產生 Podcast 訂閱源，一次性提交 Apple Podcasts、Spotify、KKBOX。

- 這些平台本身是搜尋引擎加排行榜，會推薦給聽財經節目的人。
- 海外台灣人通勤聽 Podcast 的比例高。
- 每集結尾與節目說明放訂閱連結（`?src=podcast`）。
- 要先查證：語音合成的免費額度與中文品質；YouTube 能不能直接吃 Podcast 訂閱源。

### 5. 搜尋：每週都有人搜的頁面（未做）

| 頁面 | 為什麼 | 資料從哪來 |
|---|---|---|
| 財經行事曆 | 「Fed 開會時間 台灣時間」「非農公布時間」每週都有人搜；海外讀者要自己換算時區 | 每期的「接下來要看」 |
| 事件頁（懶人包） | 大新聞發生時搜尋量最高 | `sources.json` 的 `event`，同一事件跨多期彙整成時間軸 |
| 名詞解釋擴充到 50–100 個 | 現在只有 14 個 | 等 Search Console 累積幾週，照實際搜尋字詞補 |

### 6. RSS 訂閱源（✅ 2026-11-26）

`/rss.xml`（中文）、`/en/rss.xml`（英文，每天一則，連到 `/en/issues/日期/`，讀者打開時依時區看到他那一區）。部署時由 `tool/build_site.js` 產生，放最近 30 期：標題、今日主題、今日重點，全文連回網站（`?src=rss`）。每個網頁的 `<head>` 都有 `<link rel="alternate" type="application/rss+xml">`，在 Feedly、Inoreader 輸入網址就找得到；頁尾有「RSS 訂閱」入口。也是其他平台自動發文的基礎。

---

## 四、讓現有讀者帶人

### 7. 分享與轉寄（✅ 2026-11-26）

讀者少的時候效果有限，但它是倍數，越早放越好。

| 位置 | 內容 | 程式 |
|---|---|---|
| 每天的信最上面（刊頭下一行） | 「朋友轉寄給你的？免費訂閱，每天早上送達」（英文 “Forwarded by a friend? Subscribe free…”）。被轉寄的人看不到信尾，所以放最上面；訂閱者自己也會看到這一行，成熟日報都這樣放。純文字版也有 | `tool/send_mail.js` `assemble` |
| 每天的信尾、歡迎信 | 「覺得實用？分享給朋友：LINE・WhatsApp・Facebook・你的推薦連結」（英文 WhatsApp · LinkedIn · Facebook） | `send_mail.js` `SHARE_NETS`；歡迎信是 `apps-script/Code.gs` 的 `SHARE_NETS` |
| 每期網頁（內容下面） | 「分享本期」：同上三個按鈕＋「複製連結」；上方原本的「分享本期」改用同一個網址 | `site/index.html` `shareBar`、`shareUrl` |

規則：

- 分享出去的是這一期的**共用網頁**（不帶個人閱讀碼）。英文地區版分享 `/en/issues/日期/`，朋友打開時依他的時區看到他那一區。
- 連結帶分享者的推薦碼 `ref`（網頁上要登入過，`fm_p` 記了推薦碼才有），朋友訂閱後算他的推薦；`src` 讓後台「訂閱來源」看得出是哪個按鈕。
- 只是一般網址，**不載入任何社群平台的程式**，按了才離開網站，符合隱私權頁的承諾（不放其他追蹤工具）。
- 三處的網址組法一樣（`send_mail.js`、`Code.gs`、`site/index.html`），改一處要改另外兩處。
- 還沒做：推薦獎勵（推薦幾位解鎖什麼）、「你已推薦 N 位」的進度提醒。等讀者多一點、看得出分享有沒有帶來訂閱再決定。

---

## 五、便宜的補充管道

| 管道 | 狀態 |
|---|---|
| Bluesky、Mastodon | 未做；接法簡單，量不大 |
| 噗浪 | 未做；台灣使用者多，有官方接口 |
| Matters | 未做；香港、台灣、海外華人寫作社群 |
| X | 免費方案能不能發文未查證 |
| 其他電子報目錄 | InboxReads 已送；其餘照 `登錄資料包` 的方式逐一提交 |
| 方格子每週精選 | 帳號已建立；沒有發文接口，要手動 |

---

## 六、定位上的選擇（待使用者決定）

英文版 FiveMinute Daily 的市場可能不是「不讀中文的台灣人後代」，而是**全世界關心台積電與台灣半導體的投資人**。用白話英文每天整理台股與晶片供應鏈的免費電子報很少。改這個角度不用改內容，只要改英文版的標語、首頁文案與目錄說明。

## 七、需要出面的（可選）

海外台灣同學會、同鄉會的通訊，以及寫「電子報推薦」清單的部落客。一次性的信，寄出後不需要後續經營。

---

## 建議順序

| 順序 | 項目 | 狀態 |
|---|---|---|
| 1 | 來源紀錄 | ✅ 2026-11-16 |
| 2 | Threads 發文格式 | 等 11/16 自動發文驗證後 |
| 3 | 語音版 Podcast | 待驗證清單清空後 |
| 4 | 財經行事曆頁、RSS | RSS ✅ 2026-11-26；行事曆頁未做 |
| 5 | 分享按鈕、轉寄訂閱 | ✅ 2026-11-26（推薦獎勵未做） |

期待值：搜尋要兩三個月才看得到量；Threads 可能較快但不穩定；Podcast 要累積幾十集。短期內訂閱數不會跳升。每兩週看一次後台的「訂閱來源」，把工夫放在有帶來訂閱的管道。
