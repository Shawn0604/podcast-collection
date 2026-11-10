# LINE

← 回到 [總覽](../README.md)

讀者可以只用 LINE 訂閱（不用 Email），也可以在 Email 之外加開 LINE 通知。每天寄信時，同時推一張當期卡片到 LINE。

| | |
|---|---|
| 官方帳號 | 早上五分鐘 `@208hbnot`（加好友：https://line.me/R/ti/p/@208hbnot ） |
| 後台 | LINE Developers（provider `fiveminute` → Messaging API channel）、LINE Official Account Manager（manager.line.biz） |
| Webhook | `https://fiveminute-5hu.pages.dev/line/webhook`（[functions/line/webhook.js](../functions/line/webhook.js)，Cloudflare Pages Function） |
| 卡片版面 | [lib/line_card.mjs](../lib/line_card.mjs)（寄信和 webhook 共用） |
| 圖文選單 | [tool/line_richmenu.py](../tool/line_richmenu.py)（畫圖）＋[tool/line_richmenu.js](../tool/line_richmenu.js)（上傳） |

## 架構

```mermaid
flowchart LR
    U(["讀者的 LINE"]) -->|"加好友、傳訊息、按選單"| L["LINE 平台"]
    L -->|"webhook（帶簽章）"| WH["Cloudflare<br/>functions/line/webhook.js"]
    WH -->|"驗簽章後<br/>api: lineFollow／lineBind／lineUnbind／lineManage"| AS["Apps Script"]
    AS <--> SH[("訂閱者試算表<br/>line 欄")]
    WH -->|"回覆（不算額度）"| L
    M["mail.yml<br/>send_mail.js"] -->|"每天推卡片（算額度）"| L
    M -->|"api: subscribers"| AS
    L --> U
```

**為什麼 webhook 放在 Cloudflare，不放 Apps Script**：Apps Script 讀不到 HTTP 標頭，沒辦法檢查 `X-Line-Signature`，等於任何人都能假冒 LINE 送訊息進來。Cloudflare Function 驗過簽章，再帶 `SEND_API_KEY` 呼叫 Apps Script。

## 讀者怎麼用

### 只用 LINE 訂閱

1. 網站首頁切到「LINE 訂閱」：電腦上顯示 QR code，手機上是「加入 LINE 好友」按鈕。
2. 加好友＝訂閱好了，不用確認信。Apps Script 建一筆訂閱者：`email` 欄是 `line:<LINE userId>`、`status` 是 `active`、收「每天精選」全部區塊。
3. 官方帳號立刻回：歡迎訊息＋最近一期的卡片。
4. 之後週一到週五早上，跟 Email 同時收到當期卡片，**不會收到信**。

### Email 訂閱者加開 LINE

1. 在「你的訂閱」頁（每封信底部「修改喜好或取消訂閱」）打開「LINE 通知」。
2. 按「用 LINE 綁定」：LINE 打開官方帳號，訊息已經打好「綁定 xxxxxxxx」，直接送出。
   - `xxxxxxxx` 是由這位訂閱者的 token 算出來的 8 碼（`sha256('line:' + token)` 的前 8 碼），不會洩漏 token。
   - 在電腦上看的話，頁面會顯示要加的帳號和要傳的文字。
3. 官方帳號回「綁定好了！」，試算表那一列的 `line` 欄記下 LINE userId。
4. 之後 Email 和 LINE 都收。

如果讀者先加好友（變成 LINE 訂閱者）、再綁定 Email，那筆 LINE 訂閱會自動停掉，不會每天收到兩張卡片。

### 停止

| 讀者做的事 | 結果 |
|---|---|
| 在 LINE 傳「取消」 | 只用 LINE 的人：取消訂閱；有 Email 的人：只關掉 LINE 通知，Email 照常 |
| 封鎖官方帳號 | 同上 |
| 「你的訂閱」頁關掉「LINE 通知」 | 同上 |
| 之後再傳「訂閱」或重新加好友 | 恢復訂閱 |

## 指令與圖文選單

| 讀者傳的字 | 回什麼 |
|---|---|
| 「最新」「今天」「今天這期」 | 最近一期的卡片 |
| 「訂閱」「開始」 | 開始訂閱（已經訂閱就告訴他） |
| 「取消」「取消訂閱」「停止」 | 停止（見上表） |
| 「設定」「我的設定」 | 他的「你的訂閱」頁連結（調整內容、開關 LINE 通知、停止訂閱） |
| 「怎麼用」「說明」「?」 | 使用說明 |
| 「綁定 xxxxxxxx」 | 綁定 Email 訂閱 |
| 其他任何字 | 使用說明 |

**圖文選單**（打開聊天室自動展開，配色和網站一樣）：

| 格子 | 按下去 |
|---|---|
| 今天這期（左邊大格） | 幫讀者傳「最新」→ 回最近一期的卡片 |
| 過去各期 | 打開 https://fiveminute-5hu.pages.dev/?archive |
| 分享給朋友 | 打開 LINE 的分享畫面，訊息已經寫好附上網站連結 |
| 我的設定 | 傳「設定」→ 回他的設定頁連結 |
| 怎麼用 | 傳「怎麼用」→ 回使用說明 |

改選單：改 `tool/line_richmenu.py`（格子位置寫在 `TILES`，畫圖時一起輸出成 `richmenu.json`）和 `tool/line_richmenu.js`（每格的動作寫在 `ACTIONS`），推上 main 後 [line-richmenu.yml](../.github/workflows/line-richmenu.yml) 會畫圖、上傳、設成預設，並刪掉舊選單。也可以在 Actions 頁手動執行。

## 每天的卡片

配色和網站一樣：墨綠刊頭、萊姆日期與編號（萊姆只放在墨綠上）、淺綠灰底、墨綠「看全文」按鈕。

```
┌──────────────────────────────┐
│ 早上五分鐘           11/10（二）│  ← 墨綠底、白字、萊姆日期
├──────────────────────────────┤
│ 今天要記住的 3 件事             │
│ ① 台股 11/9 大漲 1,960 點…     │  ← 淺綠灰底
│ ② 美股 11/9 反彈…              │
│ ③ Anthropic 據報準備上市…      │
├──────────────────────────────┤
│ [  看全文  ]  [ 下載 PDF ]      │  ← 連到 /issues/DATE/ 和那期的 PDF
└──────────────────────────────┘
```

LINE 機器人不能直接傳 PDF 檔，所以用按鈕連到網站上的 PDF（部署時 `tool/build_pdf.js` 做好，手機尺寸）。

- 每天推送：`send_mail.js` 從 `sections.json` 的 `text.takeaways` 取 3 件事。
- 加好友、傳「最新」：webhook 讀網站的 `/latest.json`。

## 第一次設定（已完成，換帳號重建時參考）

1. **建官方帳號並開 Messaging API**：LINE Developers → provider `fiveminute` → Create a Messaging API channel（會先帶你建 LINE 官方帳號）→ 到 LINE Official Account Manager → 設定 → Messaging API → 啟用，選 provider `fiveminute`。隱私權政策填 `https://fiveminute-5hu.pages.dev/privacy`。
2. **把兩把金鑰存成 GitHub secrets**（網頁：repo → Settings → Secrets and variables → Actions → New repository secret）：
   - `LINE_CHANNEL_SECRET`：Developers → Basic settings → Channel secret
   - `LINE_CHANNEL_ACCESS_TOKEN`：Developers → Messaging API → Channel access token（long-lived，按 Issue）
3. **重新部署網站**（Actions → deploy site → Run workflow）：會把金鑰寫進 Cloudflare，並產生 `/line.json`（官方帳號 ID）。網站看到 `/line.json` 才顯示 LINE 選項。
4. **設定 Webhook**：Developers → Messaging API → Webhook URL 填 `https://fiveminute-5hu.pages.dev/line/webhook` → Verify → 打開 Use webhook。
5. **關掉內建回覆**：LINE Official Account Manager → 設定 → 回應設定：聊天關閉、加入好友的歡迎訊息關閉、**自動回應訊息關閉**、Webhook 開啟。
6. **設定圖文選單**：Actions → line rich menu → Run workflow。

## 額度與費用

- 免費方案**每月推播 200 則**。每天推給每位 LINE 讀者算 1 則，一個月約 22 則，所以**大約夠 9 位 LINE 讀者**。
- 回覆（加好友的歡迎訊息、按選單、傳指令）**不算**額度。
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

只存 LINE 給我們的使用者 ID（`U` 開頭的一串代碼），看不到名字、電話或聊天內容；只用來每天推送。網站的隱私權頁已寫明。
