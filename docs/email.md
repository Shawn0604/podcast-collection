# 信件

← 回到 [總覽](../README.md)

每天的信由 GitHub Actions 寄（[.github/workflows/mail.yml](../.github/workflows/mail.yml) 執行 [tool/send_mail.js](../tool/send_mail.js)），用 fiveminute.brief 的 Gmail 應用程式密碼走 SMTP。歡迎信、登入連結信（含已訂閱者重新訂閱時的修改連結）由 Apps Script 寄（見 [apps-script/README.md](../apps-script/README.md)）。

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

## 訂閱不用確認

使用者 2026-12-23：「這個訂閱不要驗證好了，現在沒驗證都直接幫他們訂閱」。在網站填 Email（或 LINE 讀者加 Email）就直接訂閱，馬上寄歡迎信（附最新一期），不再寄確認信，也沒有確認信提醒了：

- 以前留下來、還沒按確認信的人（`status`＝`pending`）：Apps Script 每小時的 `waveTick` 呼叫 `startPending` 改成 `active` 並寄歡迎信。只在讀者當地 8–21 點做（`tz`，沒有就用台北），一次最多 30 位
- 以前寄出去的確認信連結還能按，會打開設定頁
- 打錯信箱：網域明顯打錯的（`gmaii.com`、`gmail.con` 這類，`Code.gs` 的 `TYPO`）送出時就請他改；其他打錯的會退信，後台讀者詳細頁〈每天收到的內容〉的「送達」看得到
- 重複的信箱只留一個（使用者 2026-12-23）：每小時 `waveTick` 在寄信前呼叫 `mergeSame`，把重複的那筆改成 `status`＝`merged`（不寄、後台不列，資料還在試算表，改回 `active` 就恢復）
  - 同一個信箱的不同寫法：Gmail 不分點、`+` 後面不算。再訂一次也不會多一筆（`findMail`）
  - 網域打錯又重填：名字差兩個字以內、同一個時區、一天內加入，留網域正確的那個。網域都正確、只是名字像的不動
  - 舊信裡的設定和取消連結，會作用在留下來的那一筆
- 別人亂填：歡迎信寫了「若非本人訂閱」怎麼取消；設定連結只放在寄去信箱的信裡，網頁拿不到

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
| 刊頭 | 「早上五分鐘」，右邊「11 月 10 日・週二」，下面一粗一細雙線 |
| 資訊列 | 「9 則・約 3 分鐘・你追的 N 項有更新　在網頁上看 →」、本期區塊列表。「在網頁上看」連到**這個人的個人版** `/issues/日期/?v=閱讀碼`（寄信前先存好，和這封信一樣） |
| 今天一句話 | 墨綠卡片最上面：萊姆小字「今天一句話」＋白色 22px 大字，內容是 `summary.json` 的 `headline`；沒有或有沒查證的字就不放（2026-12-19 起，C 版） |
| 今日重點（3 件事） | 同一張墨綠卡片裡三列：萊姆數字、分號前的事實是白色粗體、分號後的「所以呢」是淺灰字，最後「來源 →」（2026-12-27 起） |
| 你追的更新 | 讀者勾的 Podcast、YouTube、球隊、主題有新內容時才出現（`tool/follow_block.js`） |
| 各區塊 | 墨綠小標＋上方細黑線；每則：標題（可點）、摘要、淺灰底框、萊姆小標籤「對你的影響」與「接下來看」（Podcast 是「建議收聽」）、最後一行小字「類型・來源・長度　閱讀全文 →」。不放框線按鈕（2026-12-19 起，C 版）。市場數字排在新聞後面、「接下來要看」前面 |
| 評分 | 「今天這期對你有用嗎？」👍 有用／👎 普通 → 網站記錄並可留一句意見 |
| 頁尾 | 「覺得不錯？把你的推薦連結傳給朋友訂閱」、免責聲明、修改喜好或取消訂閱、過去各期 |

## 外觀

**2026-12-27 起：白底、整封一種黑體，只有重點是墨綠卡片，深淺模式都能看**（使用者：「只需要圖卡有深色就好，這樣大家也會知道那是重點」「字體我希望統一」「適應手機的深淺，只是要做一版深淺都是好看的」，三種圖卡選「整張深綠」）。刊頭雙線、內文 16px 行距 1.75 不變。程式裡是 `send_mail.js` 的 `A_*`、`CARD`、`DARK` 常數。之前是 12/19 的「A 報紙精品」（米白底、酒紅、明體）。

| 用途 | 顏色 |
|---|---|
| 底色 | 白 `#FFFFFF` |
| 標題、內文 | 深灰 `#1B1F1D`、`#333836` |
| 說明文字 | `#4A6257` |
| 分隔線 | `#DDE4E0` |
| 連結、小標 | 墨綠 `#0F3D2E`（和網站、LINE 同一個，白底對比 12:1）。紅綠只留給市場漲跌 |
| 重點卡片 | 墨綠 `#0F3D2E` 底、白字、萊姆 `#C6F432` 編號與連結 |
| 對你的影響、建議收聽 | 萊姆 `#C6F432` 小標籤配深綠字、淺灰底 `#F3F6F4`（2026-12-28 起，使用者：「我感覺色調有點太單一了」） |

**深色模式**（實機截圖 2026-12-27：什麼都不做的話，Gmail 把卡片變薄荷綠、Outlook 變灰綠）。樣式在 `mailDoc()` 的兩個 `<style>`，信件內文只放 class：

| 信箱 | 它怎麼改色 | 我們怎麼做 |
|---|---|---|
| Gmail（iPhone） | 每個顏色明暗反轉，單色漸層不改 | 卡片底色用漸層固定，白字用兩層混色轉回來；萊姆字和萊姆標籤再和萊姆漸層相乘（`cLime`、`GMAIL_CSS`，2026-12-28 起，使用者手機截圖：「Gmail沒有顏色」）。[做法出處](https://www.hteumeuleu.com/2021/fixing-gmail-dark-mode-css-blend-modes/) |
| Outlook（手機） | 白底變黑、深色調淺 | 一樣用漸層固定（`data-ogsb`） |
| Apple 郵件 | 照 `prefers-color-scheme` | 換成 `DARK` 那組顏色：近黑底、淺字、漲跌色調亮 |
| 不吃 `<style>` 的（例：Gmail App 加別家帳號） | 自己改色 | 都不套用，字照樣讀得到 |

改外觀時先寄測試信（mail → test，勾 `mail_only` 就只寄信），用手機的 Gmail 和 Outlook 深色模式各看一次。

**C 版怎麼做到的**（2026-12-19，使用者選「C 簡單直接」）：`send_mail.js` 的 `cOneLine`／`cTakeaways`／`cItems` 用 `tool/pdf_layout.js` 的 `parseTakeaways`、`parseItems` 讀出 routine 寫的每一則，再照 C 版重排；哪一區讀不出來（則數對不上）就照原本的 HTML 放，不會漏內容。測試：`node tool/test_email_c.js`。

routine 寫的 `sections.json` 仍照 `check_digest.js` 的規定用葉綠色（`#3F8F12`）連結和墨綠框線；**照原樣放的那幾塊由 `neutral()` 換成上面的配色**。所以改信件外觀只要改 `send_mail.js`，不用改 routine，也不用動已經寫好的舊期。Apps Script 的 `Code.gs`（歡迎信、登入信、確認信）有一份一字不差的外觀程式，`tool/test_email_c.js` 會比對，改一邊沒改另一邊會不過。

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
3. ADMIN 會收到「[測試 HH:MM] 📬 …」，內容照 ADMIN 在試算表裡勾的區塊、帶 ADMIN 自己的推薦連結。ADMIN 有綁 LINE 的話也會收到卡片。只想看信件外觀就勾 `mail_only`：只寄信，不推 LINE、不貼 Telegram 測試頻道、不更新個人版。

**節日祝福信**（使用者 2026-12-27：「放在日報超級奇怪 你單獨寄」「時間一到就發 依照當地時間」）：和日報分開的一封，只有一張賀圖和一句祝福，每個人在自己當地那一天的 0 點收到；有綁 LINE 的也收到同一張圖，Facebook、Threads 在台北 0 點發。程式是 [tool/greeting.js](../tool/greeting.js)，由 [greeting.yml](../.github/workflows/greeting.yml) 跑。

- 新增一個節日：先在 `research/projects.json` 加一筆專案（後台〈日曆〉看得到、能取消），圖放 `site/greetings/`（1080×1350，真實照片加節日名稱和 icon），內容寫進 `content/greetings.json`（`live` 是 `false`），日期加進 `apps-script/Code.gs` 的 `GREET_DAYS`，推上 main。平常這些由雲端 Claude 照日曆專案做（[admin.md](admin.md)〈日曆〉）：測試信自動寄，他在 Telegram 按「可以送」才把 `live` 改 `true`；手動做就自己跑 greeting → `test`
- 臨時不寄：`live` 改 `false` 推上 main
- 送之前先登記，送失敗取消登記、下一個小時補，最晚補到 0 點後 3 小時；登記過的不會再收到

本機只想看樣子、不寄信：

```bash
node -e "const {assemble,KEYS}=require('./tool/send_mail.js');require('fs').writeFileSync('preview.html','<meta charset=utf-8>'+assemble(require('./issues/2026-11-10/sections.json'),KEYS,'tok',{ref:'abcd1234'}).html)"
```
