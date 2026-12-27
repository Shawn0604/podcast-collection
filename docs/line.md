# LINE

← 回到 [總覽](../README.md)

讀者可以只用 LINE 訂閱（不用 Email），也可以在 Email 之外加開 LINE 通知。每天寄信時，同時推一張當期卡片到 LINE。**LINE 收到的內容和 Email 一樣**：卡片放不下整封信，所以「看我的全文」連到這個人自己的版本（照他的勾選、含他追的更新），寄信時存好。

| | |
|---|---|
| 官方帳號 | 早上五分鐘 `@208hbnot`（加好友：https://line.me/R/ti/p/@208hbnot ） |
| 後台 | LINE Developers（provider `fiveminute` → Messaging API channel）、LINE Official Account Manager（manager.line.biz） |
| Webhook | `https://fiveminute.today/line/webhook`（[functions/line/webhook.js](../functions/line/webhook.js)，Cloudflare Pages Function） |
| 卡片版面 | [lib/line_card.mjs](../lib/line_card.mjs)（寄信和 webhook 共用） |
| 卡片格式檢查 | [tool/check_line.js](../tool/check_line.js)：改卡片推上去後由 [line-check.yml](../.github/workflows/line-check.yml) 送 LINE 的驗證 API，不發訊息、不算額度 |
| 圖文選單 | [tool/line_richmenu.py](../tool/line_richmenu.py)（畫圖）＋[tool/line_richmenu.js](../tool/line_richmenu.js)（上傳） |

## 架構

```mermaid
flowchart LR
    U(["讀者的 LINE"]) -->|"加好友、傳訊息、按選單、傳 6 位數號碼"| L["LINE 平台"]
    L -->|"webhook（帶簽章）"| WH["Cloudflare<br/>functions/line/webhook.js"]
    WH -->|"每次先抓 LINE 名稱與大頭貼"| L
    WH -->|"驗簽章後帶 SEND_API_KEY＋名稱／大頭貼<br/>api: lineFollow／lineBind／lineUnbind／lineManage／lineLogin"| AS["Apps Script"]
    AS <--> SH[("訂閱者試算表<br/>line、line_name、line_pic 欄")]
    WH -->|"回覆（不算額度）"| L
    M["mail.yml<br/>send_mail.js"] -->|"先存個人版（putIssue）<br/>再推卡片（算額度）"| L
    M -->|"api: subscribers、putIssue"| AS
    L --> U
```

**為什麼 webhook 放在 Cloudflare，不放 Apps Script**：Apps Script 讀不到 HTTP 標頭，沒辦法檢查 `X-Line-Signature`，等於任何人都能假冒 LINE 送訊息進來。Cloudflare Function 驗過簽章，再帶 `SEND_API_KEY` 呼叫 Apps Script。

## 讀者怎麼用

### 兩步：用 LINE 訂閱，或用 LINE 登入網站

網站上所有「接上 LINE」的地方都是同一塊、同樣兩步（`site/index.html` 的 `lineConnectHTML`／`bindLineConnect`）：

1. **加「早上五分鐘」LINE 好友**：電腦上掃 QR code，手機上按「加入 LINE 好友」。已經是好友就跳過。
2. **把畫面上的 6 位數號碼傳給它**：手機按「打開 LINE 傳送」，訊息「登入 123456」已經打好；電腦就在手機 LINE 打這 6 個數字。

傳出去之後網頁自己完成（每 2.5 秒問一次），不用再按任何東西。

| 出現在哪 | 傳號碼的效果 |
|---|---|
| 首頁「LINE 訂閱」、每一期下面的訂閱框 | 還沒訂閱或之前停過 → **訂閱好**；網站認得你；首頁上**有改過的勾選一起存** |
| 「登入」頁 | 只登入，**不會**偷偷幫停掉的人重新訂閱 |

號碼怎麼運作（Apps Script `loginStart`／`lineLogin`／`loginPoll`）：

```mermaid
sequenceDiagram
    participant W as 網頁
    participant AS as Apps Script
    participant U as 讀者的 LINE
    participant WH as webhook
    W->>AS: loginStart（訂閱框會帶 mode=subscribe）
    AS-->>W: 6 位數號碼＋32 碼 session（存 CacheService 10 分鐘）
    U->>WH: 「登入 123456」
    WH->>AS: lineLogin(code, LINE userId)（帶 SEND_API_KEY）
    AS->>AS: 找這個 LINE 的訂閱（沒有就建立；訂閱框來的會恢復停掉的）
    AS-->>WH: 「網站也認得你了」
    loop 每 2.5 秒
        W->>AS: loginPoll(session)
    end
    AS-->>W: 這位讀者的 token → 瀏覽器記住
```

- 號碼**只能用一次、10 分鐘過期**；過期網頁會自動換新號碼（最多兩次，之後要按「再拿一組」）。
- **光有號碼拿不到 token**，還要網頁手上的 session，所以號碼被別人看到也沒關係。
- 只打 6 個數字（不加「登入」）也可以。
- 先加好友的人會在歡迎訊息看到「網站上有顯示 6 位數號碼的話，直接傳過來」。

### 只用 LINE 訂閱

- 加好友＝訂閱好了，不用確認信。Apps Script 建一筆：`email` 欄是 `line:<LINE userId>`、`status` 是 `active`、先收「每天精選」全部區塊。
- 想選內容、追 Podcast／YouTube／球隊：按選單「我的設定」，或在網站登入後改勾選。**勾選對 LINE 一樣有效**（「看我的全文」照勾選排）。
- 之後每天早上收到卡片，**不會收到信**。

### Email 訂閱者加開 LINE

1. 在「你的訂閱」頁打開「LINE 通知」，按「用 LINE 綁定」：LINE 打開官方帳號，訊息「綁定 xxxxxxxx」已經打好，直接送出。
   - `xxxxxxxx` 由 token 算出（`sha256('line:' + token)` 的前 8 碼），不會洩漏 token。
2. 官方帳號回「綁定好了！」，那一列的 `line` 欄記下 LINE userId。之後 Email 和 LINE 都收，內容一樣。

如果讀者先加好友（變成 LINE 訂閱者）、再綁定 Email，那筆 LINE 訂閱會自動停掉，不會每天收到兩張卡片。

### LINE 訂閱者加上 Email

設定頁的「也想用 Email 收？（可以不用）」填 Email 就完成（2026-12-23 起不寄確認信）：Email 那筆接上這個 LINE、原本的 LINE 訂閱自動停掉，**合成一份**（Apps Script `lineAddEmail`）。那個 Email 如果本來就在訂閱中，不會直接改它，而是寄設定連結給信箱本人，讓他自己按「用 LINE 綁定」。

### 停止

| 讀者做的事 | 結果 |
|---|---|
| 在 LINE 傳「取消」 | 只用 LINE 的人：取消訂閱；有 Email 的人：只關掉 LINE 通知，Email 照常 |
| 封鎖官方帳號 | 同上 |
| 「你的訂閱」頁關掉「LINE 通知」、或按「取消訂閱」 | 同上／取消 |
| 之後再傳「訂閱」、重新加好友、或從網站訂閱框傳號碼 | 恢復訂閱 |

## 指令與圖文選單

| 讀者傳的字 | 回什麼 |
|---|---|
| 「最新」「今天」「今天這期」 | 最近一期的卡片，「看我的全文」連到**他自己的版本** |
| 「訂閱」「開始」 | 開始訂閱（已經訂閱就告訴他） |
| 「取消」「取消訂閱」「停止」 | 停止（見上表） |
| 「設定」「我的設定」 | 他的設定頁連結（選內容、追蹤項目、開關 LINE 通知、停止訂閱；LINE 和 Email 照同一份勾選） |
| 「登入 123456」或只打 6 個數字 | 網站登入／訂閱（見上面的兩步） |
| 「怎麼用」「說明」「?」 | 使用說明 |
| 「綁定 xxxxxxxx」 | 綁定 Email 訂閱 |
| 其他任何字 | 使用說明 |

每次收到讀者的事件，webhook 會先問 LINE 這個人的**顯示名稱和大頭貼**，一起帶給 Apps Script（`saveLineProfile`，有變才寫入；大頭貼只接受 `*.line-scdn.net` 的網址）。網站右上角、設定頁、後台就是用這個顯示「這是哪個 LINE 帳號」。

**圖文選單**（打開聊天室自動展開，配色和網站一樣）：

| 格子 | 按下去 |
|---|---|
| 今天這期（左邊大格） | 幫讀者傳「最新」→ 回最近一期的卡片（他的版本） |
| 過去各期 | 打開 https://fiveminute.today/?archive |
| 分享給朋友 | 打開 LINE 的分享畫面，訊息已經寫好附上網站連結 |
| 我的設定 | 傳「設定」→ 回他的設定頁連結 |
| 怎麼用 | 傳「怎麼用」→ 回使用說明 |

改選單：改 `tool/line_richmenu.py`（格子位置寫在 `TILES`，畫圖時一起輸出成 `richmenu.json`）和 `tool/line_richmenu.js`（每格的動作寫在 `ACTIONS`），推上 main 後 [line-richmenu.yml](../.github/workflows/line-richmenu.yml) 會畫圖、上傳、設成預設，並刪掉舊選單。也可以在 Actions 頁手動執行。

## 每天的卡片

配色和網站一樣：墨綠刊頭、萊姆日期與編號（萊姆只放在墨綠上）、淺綠灰底、墨綠主按鈕。

```
┌──────────────────────────────┐
│ 早上五分鐘           11/12（四）│  ← 墨綠底、白字、萊姆日期
├──────────────────────────────┤
│ 今日重點                        │
│ ① …                          │  ← 淺綠灰底
│ ② …                          │
│ ③ …                          │
│ 你追的 3 項有更新，在全文裡      │  ← 他有追的項目有新東西才出現
├──────────────────────────────┤
│ [ 看我的全文 ]  [ 下載 PDF ]    │
└──────────────────────────────┘
```

- **看我的全文**：`/issues/日期/?v=閱讀碼`，這個人的個人版，和他的 Email 內容一樣。閱讀碼由 token 算出（`sha256('view:' + token)` 前 8 bytes），反推不回 token：連結被轉傳，別人也只能看這一期，改不了設定、不能評分。
- 個人版在寄信時由 `send_mail.js` 存到 Apps Script（`putIssue`，試算表「個人版」分頁，留 60 天）。存不了就退回共用版 `/issues/日期/`，LINE 照常推送，記在寄送紀錄的 `personal_fail`。
- **下載 PDF**：部署時 `tool/build_pdf.js` 做好的「每日精選」共用版（手機尺寸，方便轉給家人）；網頁上標成「下載 PDF（每日精選）」。LINE 機器人不能直接傳檔案，所以用按鈕連到網站上的 PDF。
- 每天推送：`send_mail.js` 從 `sections.json` 的 `text.takeaways` 取 3 件事。加好友、傳「最新」：webhook 讀網站的 `/latest.json`。

## 第一次設定（已完成，換帳號重建時參考）

1. **建官方帳號並開 Messaging API**：LINE Developers → provider `fiveminute` → Create a Messaging API channel（會先帶你建 LINE 官方帳號）→ 到 LINE Official Account Manager → 設定 → Messaging API → 啟用，選 provider `fiveminute`。隱私權政策填 `https://fiveminute.today/privacy`。
2. **把兩把金鑰存成 GitHub secrets**（網頁：repo → Settings → Secrets and variables → Actions → New repository secret）：
   - `LINE_CHANNEL_SECRET`：Developers → Basic settings → Channel secret
   - `LINE_CHANNEL_ACCESS_TOKEN`：Developers → Messaging API → Channel access token（long-lived，按 Issue）
3. **重新部署網站**（Actions → deploy site → Run workflow）：會把金鑰寫進 Cloudflare，並產生 `/line.json`（官方帳號 ID）。網站看到 `/line.json` 才顯示 LINE 選項。
4. **設定 Webhook**：Developers → Messaging API → Webhook URL 填 `https://fiveminute.today/line/webhook` → Verify → 打開 Use webhook。
5. **關掉內建回覆**：LINE Official Account Manager → 設定 → 回應設定：聊天關閉、加入好友的歡迎訊息關閉、**自動回應訊息關閉**、Webhook 開啟。
6. **設定圖文選單**：Actions → line rich menu → Run workflow。

## 額度與費用

- 免費方案**每月推播約 200 則**。每天推給每位 LINE 讀者算 1 則（2026-11-16 起每天出刊，一個月 30 則），所以**大約夠 6 位 LINE 讀者**，再多就要升級方案。
- 同一次推送裡多幾個對話框不會多算（LINE 照「推給幾個人」計費）：2026-12-03 起中文卡片後面多附前一天最多人看的短影音（12-26 起是一張影片卡：聊天室裡直接播、標題、「分享給親友」按鈕，只選一分鐘的主影片，[tool/line_video.js](../tool/line_video.js)），一樣算 1 則。影片和縮圖放在 fiveminute-shorts.pages.dev（short.yml 留 7 天），影片網址走 `fiveminute.today/video/日期.mp4`（[functions/video/[file].js](../functions/video/[file].js)，2026-12-27）：iPhone 只播能分段給的影片，pages.dev 靜態檔不行，手機會打開一片黑。影片能分段、縮圖打得開才附；LINE 不收影片就改成只推卡片。實際上限和已用量看後台「今天」頁（直接問 LINE 的 quota API）。
- 回覆（加好友的歡迎訊息、按選單、傳指令、傳登入號碼）**不算**額度。
- 超過額度時推送會失敗，Email 不受影響，ADMIN 會收到失敗通知。要更多就到 LINE Official Account Manager 升級方案。

## 疑難排解

| 狀況 | 原因 | 解法 |
|---|---|---|
| 每則訊息都多一則「感謝您的訊息！很抱歉，本帳號無法個別回覆…」 | 內建的自動回應訊息還開著 | Official Account Manager → 回應設定 → 自動回應訊息關閉 |
| 加好友、傳訊息都沒反應 | Webhook 沒開或網址錯 | Developers → Messaging API → Use webhook 打開、按 Verify |
| Verify 失敗（401） | Cloudflare 上的 `LINE_CHANNEL_SECRET` 和後台不一致 | 重設 GitHub secret 後重新部署網站 |
| 網站沒有 LINE 選項 | `/line.json` 不存在（部署時讀不到官方帳號） | 檢查 `LINE_CHANNEL_ACCESS_TOKEN`，重新部署網站 |
| 選單沒出現 | 還沒跑 line-richmenu.yml，或後台自己設的選單蓋掉 | 跑一次 workflow；在 Official Account Manager 停用自建的圖文選單；關掉聊天室再打開 |
| 卡片沒出現、只有文字 | Flex Message 格式不被接受 | 看 mail.yml 的記錄或失敗通知裡 LINE 回的錯誤，修 `lib/line_card.mjs` |

## 隱私

存 LINE 給我們的使用者 ID（`U` 開頭的一串代碼）、**顯示名稱和大頭貼網址**（只用來在網站和後台顯示「這是你的帳號」）；看不到電話或聊天內容。網站的隱私權頁已寫明。讀者要求刪除時，用後台「刪除所有資料」。

