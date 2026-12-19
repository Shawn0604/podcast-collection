# 信件

← 回到 [總覽](../README.md)

每天的信由 GitHub Actions 寄（[.github/workflows/mail.yml](../.github/workflows/mail.yml) 執行 [tool/send_mail.js](../tool/send_mail.js)），用 fiveminute.brief 的 Gmail 應用程式密碼走 SMTP。確認信、歡迎信、登入連結信（含已訂閱者重新訂閱時的修改連結）由 Apps Script 寄（見 [apps-script/README.md](../apps-script/README.md)）。

## 什麼時候寄

```mermaid
flowchart LR
    R["routine 推<br/>issues/DATE/sections.json"] -->|"push 立刻觸發"| M["mail.yml（live）"]
    C["值班助理（每小時檢查）"] -->|"過了期限還沒寄到：補寄"| M
    H["手動 Run workflow"] -->|"預設 test"| M
    M --> S["send_mail.js"]
    S -->|"api: subscribers"| AS["Apps Script"]
    S -->|"每人一封"| U(["訂閱者"])
    S -->|"api: sent"| AS
```

| 模式 | 寄給誰 | 什麼時候 |
|---|---|---|
| **live** | 所有 `active` 而且今天還沒寄過（`last_sent` 不是今天）的訂閱者 | push 觸發、值班助理補寄、手動選 live |
| **test** | 只寄給 ADMIN（shawn901011@gmail.com），主旨前面加「[測試 HH:MM]」，不回寫 `last_sent` | 手動 Run workflow 的預設 |

- live 只寄「今天」這一期（`sections.json` 的 `date` 要等於今天），避免手動重跑時把舊的一期寄出去。
- 每寄出 20 封就回寫一次 `last_sent`，中途失敗重跑時不會重複寄。
- 只用 LINE 訂閱的人（試算表 `email` 是 `line:U…`）不寄信，只推 LINE 卡片；有綁 LINE 的 Email 訂閱者，寄信成功後再推一張卡片。見 [line.md](line.md)。
- 碰到 Gmail 寄信上限就停，剩下的人下次重跑補寄。

## 確認信提醒

使用者 2026-12-05：「兩天了還沒點確認信，可以自動去提醒他們」。在網站用 Email 訂閱（或 LINE 讀者加 Email）會先收到確認信，按了才開始收；沒按的人（`status`＝`pending`）由 Apps Script 每小時的 `waveTick` 呼叫 `remindPending` 自動再寄一封提醒：

- 時機：按訂閱（試算表 `updated`）滿 24 小時、7 天以內，而且是讀者當地 8–21 點（`tz`，沒有就用台北）
- 次數：每個確認連結只提醒一次（記在指令碼屬性 `confirm_reminded`）；重新訂閱會換新連結，可以再提醒一次。超過 7 天不寄
- 內容：主旨「還差一步：確認訂閱早上五分鐘」（英文「One step left: confirm your FiveMinute Daily subscription」），按鈕和確認信一樣（確認連結不會過期），請讀者在垃圾郵件找到時按「不是垃圾郵件」
- 後台：讀者詳細頁的〈確認信〉卡片顯示提醒寄了沒、每封確認信與提醒信 Brevo 有沒有送達（進了垃圾郵件也算送達，Gmail 不會告訴寄件人；「被擋下」「退信」才是沒寄到）

## 一封信怎麼組成

routine 只寫一次內容，按區塊存在 `sections.json`；`assemble()` 依每個人勾選的區塊組出不同的信。

```mermaid
flowchart TB
    subgraph J["issues/DATE/sections.json"]
        T0["takeaways 今日重點（3 件事）"]
        S1["markets 市場數字"]
        S2["macro 經濟與利率"]
        S3["tw 台股與半導體"]
        S4["ai AI 與科技產業"]
        S5["podcasts Podcast 精選"]
        S6["calendar 接下來要看"]
        EP["episodes、topics<br/>（你追的更新）"]
    end
    A["訂閱者 A：勾全部"] --- MA["刊頭＋3 件事＋6 個區塊＋頁尾"]
    B["訂閱者 B：勾台股、Podcast、追 All-In"] --- MB["刊頭＋3 件事＋你追的更新＋台股＋Podcast＋頁尾"]
    T0 --> MA & MB
    S1 & S2 & S3 & S4 & S5 & S6 --> MA
    S3 & S5 & EP --> MB
```

由上到下：

| 部分 | 內容 |
|---|---|
| 收件匣預覽文字 | 看不見的一段，Gmail 會在主旨下面顯示「3 件事」 |
| 刊頭 | logo＋「早上五分鐘」，右邊「11 月 10 日・週二」，下面一條細線 |
| 資訊列 | 「9 則・約 3 分鐘・你追的 N 項有更新　在網頁上看 →」、本期區塊列表。「在網頁上看」連到**這個人的個人版** `/issues/日期/?v=閱讀碼`（寄信前先存好，和這封信一樣） |
| 今天一句話 | 酒紅小字「今天一句話」＋明體 24px 大字，內容是 `summary.json` 的 `headline`；沒有或有沒查證的字就不放（2026-12-19 起，C 版） |
| 今日重點（3 件事） | 鮭魚色框裡三列：酒紅明體數字、分號前的事實是粗體、分號後的「所以呢」是灰字，最後「來源 →」（2026-12-19 起，C 版＋A 配色） |
| 你追的更新 | 讀者勾的 Podcast、YouTube、球隊、主題有新內容時才出現（`tool/follow_block.js`） |
| 各區塊 | 酒紅小標＋上方細黑線；每則：明體標題（可點）、摘要、酒紅左線「對你的影響」與「接下來看」（Podcast 是「建議收聽」）、最後一行小字「類型・來源・長度　閱讀全文 →」。不放框線按鈕（2026-12-19 起，C 版）。市場數字排在新聞後面、「接下來要看」前面 |
| 評分 | 「今天這期對你有用嗎？」👍 有用／👎 普通 → 網站記錄並可留一句意見 |
| 頁尾 | 「覺得不錯？把你的推薦連結傳給朋友訂閱」、免責聲明、修改喜好或取消訂閱、過去各期 |

## 外觀

**2026-12-19 起是「A 報紙精品」**（使用者從三份配色樣稿選，參考 FT）：米白底 `#FFF9F3`、刊名與每則標題用明體（Noto Serif TC／Songti TC）、刊頭下一粗一細雙線、內文 16px 行距 1.75、酒紅重點。刊頭不放 logo 圖。下表是其餘顏色；程式裡是 `send_mail.js` 的 `A_*` 常數。**信件不用綠色。**

| 用途 | 顏色 |
|---|---|
| 內文 | 暖灰黑 `#33302E` |
| 說明文字 | 暖灰 `#66605C` |
| 分隔線 | `#E6D9CE` |
| 連結、按鈕、標題底線與箭頭 | 酒紅 `#990F3D`（白底對比 9:1，夠暗，不會被當成台股的漲跌紅） |
| 3 件事底框 | 鮭魚粉 `#FFF1E5` |

**每則標題**是暖灰黑粗體，加酒紅底線和「→」，讓讀者知道可以點。

**C 版怎麼做到的**（2026-12-19，使用者選「C 簡單直接」）：`send_mail.js` 的 `cOneLine`／`cTakeaways`／`cItems` 用 `tool/pdf_layout.js` 的 `parseTakeaways`、`parseItems` 讀出 routine 寫的每一則，再照 C 版重排；哪一區讀不出來（則數對不上）就照原本的 HTML 放，不會漏內容。測試：`node tool/test_email_c.js`。

routine 寫的 `sections.json` 仍照 `check_digest.js` 的規定用葉綠色（`#3F8F12`）連結和墨綠框線；**組信時 `neutral()` 把它們全部換成上面的配色**。所以改信件外觀只要改 `send_mail.js`，不用改 routine，也不用動已經寫好的舊期。Apps Script 的 `Code.gs` 有一份相同的 `neutral()`／`masthead()`（確認信、歡迎信用）。

## Gmail 相關的細節

| 問題 | 做法 |
|---|---|
| Gmail 把同一個對話串裡重複的內容折成「•••」 | 每封信最後加一段看不見、每次不同的字（`send()` 的 `unique()`）；測試信主旨加時間，各自成一串 |
| 信太長會被 Gmail 截斷（約 102KB） | 一封約 15–40KB；`check_digest.js` 在各區塊 HTML 超過 80KB 時擋下 |
| 退訂 | 每封信帶 `List-Unsubscribe` 標頭（指向修改喜好頁），Gmail 會在上方顯示「取消訂閱」 |
| 分類 | 目前會進 Gmail 的「更新」分頁；讀者把信拖到「主要」一次，之後就會留在主要 |
| 純文字版 | 每封信同時附純文字版（`sections.json` 的 `text`） |

## 測試信

1. GitHub → Actions → **mail** → Run workflow。
2. `mode` 留 **test**；`issue` 可以指定某一期（例如 `issues/2026-11-10`），留空就是今天。
3. ADMIN 會收到「[測試 HH:MM] 📬 …」，內容照 ADMIN 在試算表裡勾的區塊、帶 ADMIN 自己的推薦連結。ADMIN 有綁 LINE 的話也會收到卡片。

本機只想看樣子、不寄信：

```bash
node -e "const {assemble,KEYS}=require('./tool/send_mail.js');require('fs').writeFileSync('preview.html','<meta charset=utf-8>'+assemble(require('./issues/2026-11-10/sections.json'),KEYS,'tok',{ref:'abcd1234'}).html)"
```
