# Telegram 頻道

兩個公開頻道：**中文頻道 [@fiveminute_daily_zh](https://t.me/fiveminute_daily_zh)**（`TELEGRAM_CHANNEL_ZH`，中文版推上來就貼）、**英文頻道 [@fiveminute_daily](https://t.me/fiveminute_daily)**（`TELEGRAM_CHANNEL`，英文版推上來才貼，見 [english.md](english.md)）。中英文網站的 Telegram 選項各自連到自己語言的頻道。每期在公開頻道貼**一則**：標題、今天要記住的 3 件事，加上「看全文」「下載 PDF」兩個按鈕。

- 讀者自己按「加入」就訂閱、按「退出」就退訂。不經過報名頁、試算表、Apps Script，**不用管理名單**。
- 頻道裡大家看到同一則，所以「看全文」連到**共用版** `/issues/DATE/`，不是個人版（沒有勾選、沒有你追的更新）。想要個人版的讀者用 Email 或 LINE 訂閱。
- 免費，沒有則數上限。

## 讀者從哪裡加入

網站首頁和每期下面的訂閱框，訂閱方式會多一個「**Telegram**」（Email 訂閱｜LINE 訂閱｜Telegram）。點了顯示說明和「加入 Telegram 頻道」按鈕（連到 `t.me/頻道帳號`），並寫清楚頻道不照勾選排。

`site.yml` 部署時用 secret `TELEGRAM_CHANNEL` 寫出 `/telegram.json`（`{"channel":"@xxx"}`），網頁讀得到才顯示這個選項；沒設就跟以前一樣只有 Email／LINE。設好 secret 之後要**重新部署一次網站**（Actions → site → Run workflow，或等下一次自動部署）。

退訂：讀者自己退出頻道。常見問題「怎麼退訂？」有寫。

## 怎麼運作

`tool/send_mail.js`（mail Action）在 live 模式、確認是今天這期之後，**先**呼叫 `tool/telegram.js` 貼文，再寄信。它跟訂閱者名單無關，名單讀不到也照貼。

**不會重複貼**：貼完把那則置頂。09:30 備援排程或手動重跑時，先看頻道置頂的是不是今天這期（今天貼的、開頭是「早上五分鐘」），是就跳過。

貼不出去（token 錯、bot 沒權限、置頂失敗）會寫進失敗通知信，不會擋住寄信。

## 第一次設定

1. **建 bot**：Telegram 搜尋 `@BotFather` → 傳 `/newbot` → 取名（例如「早上五分鐘」）→ 取帳號（要以 `bot` 結尾）。它回的那串 `123456:ABC…` 就是 token。
2. **建頻道**：Telegram → 新增頻道 → 名稱「早上五分鐘」→ 選**公開**，設連結（例如 `t.me/fiveminute_daily`）。
3. **把 bot 加成頻道管理員**：頻道資訊 → 管理員 → 新增 → 搜尋你的 bot → 至少打開「**發佈訊息**」和「**編輯其他人的訊息**」（置頂要用）。
4. **GitHub secrets**（repo → Settings → Secrets and variables → Actions）：
   - `TELEGRAM_BOT_TOKEN`：步驟 1 的 token
   - `TELEGRAM_CHANNEL`：`@` 加頻道帳號，例如 `@fiveminute_daily`

設好之後，下一次 live 寄信就會貼。沒設 secrets 時會在 log 寫「沒有設定 Telegram，不貼」，其他照常。

## 測試

mail Action 的 test 模式**不會**貼到正式頻道。想試貼：

1. 另外建一個**私人**頻道當測試用，一樣把 bot 加成管理員。
2. 在測試頻道隨便傳一則訊息，轉傳給 `@userinfobot`（或 `@RawDataBot`），它會告訴你頻道 id（`-100` 開頭的數字）。
3. 設 secret `TELEGRAM_TEST_CHAT` = 那個 id。
4. Actions → mail → Run workflow（mode: test），或後台「寄測試信」。測試頻道會收到一則（不置頂）。

## 改版面

手動貼一期（試貼、補貼）：Actions → **telegram** → Run workflow（空白＝最新一期；已置頂就跳過）。

貼文內容在 `tool/telegram.js` 的 `telegramPost()`（Telegram HTML：只能用 `<b> <i> <a>` 等少數標籤）。本機檢查格式：

```bash
node -e "const t=require('./tool/telegram');const j=require('./issues/2026-11-12/sections.json');console.log(t.telegramPost({date:j.date,subject:j.subject,takeaways:j.text.takeaways.split('\n')}).text)"
```
