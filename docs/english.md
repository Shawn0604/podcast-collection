# 英文版（FiveMinute Daily）

給國外讀者的英文版。**是同一期的翻譯，不是另外挑新聞**：則數、連結和中文版一模一樣，不另外花錢（同一個 routine 接著翻）。

## 每天怎麼產生

1. routine 照常寫中文版，08:40 前推 `issues/DATE/sections.json` → 中文讀者收信（不受英文版影響）。
2. 同一個 routine 接著做第 6.5 節：翻成 `issues/DATE/en/sections.json`＋`en/summary.json`，跑 `node tool/check_digest_en.js issues/DATE` 通過才推（目標 09:20 前）。
3. 英文版一推上 main：
   - `mail.yml` 再跑一次：寄給英文讀者（試算表 `lang` 欄是 `en`；中文讀者已寄過不會重複），並把英文版貼到 Telegram 頻道、置頂。
   - `site.yml` 部署：`/en/issues/DATE/` 網頁、英文 PDF（`fiveminute-DATE-en.pdf`）、英文分享圖。
4. 09:30 備援排程時英文版還沒來、又有英文讀者在等 → 失敗通知信寄給 ADMIN。

## 翻譯規則（routine/prompt.txt 第 6.5 節）

- 意思和中文版一樣：數字、日期、誰說的、方向都不能改；不加中文版沒寫的事。
- 平易英文、寫給不懂財經的外國人；台灣特有的東西第一次出現補幾個字（TAIEX、NT$ 附約當 US$）。
- 中文來源標「(in Chinese)」。時間標 Taipei time，美國數據另加 ET。
- 市場數字表用 `node tool/markets_table.js --en`：**綠漲紅跌**（西方習慣，和中文版的紅漲綠跌相反）。

## 檢查（tool/check_digest_en.js，有 ERROR 不准推）

和中文版逐區塊比對：區塊、則數（`Worth clicking?` 的數量）、連結要一模一樣；內文不能留中文；按鈕不能留中文；英文的句子和連結、`Worth clicking?` 和後面的字之間要有空格；市場表要是 `--en` 的輸出；大小 < 80KB。

## 程式裡的英文

| 地方 | 檔案 |
|---|---|
| 信件外框（刊頭、頁尾、評分、推薦）| `tool/send_mail.js` 的 `L.en`；英文名 `EN_NAME`（FiveMinute Daily）|
| 你追的更新（NBA 用美東時間）| `tool/follow_block.js` 的 `makeEn` |
| 節目、球隊、主題、區塊的英文名 | `site/menu.json` 的 `en`、`en_desc` |
| 英文網頁外框 | `tool/en-page.html`（`tool/build_site.js` 用）|
| Telegram 貼文 | `tool/telegram.js`（`lang: 'en'`）|

## 測試

- 寄英文測試信給 ADMIN：Actions → mail → Run workflow，mode `test`、lang `en`（那一期要有 `en/sections.json`）。
- 本機看英文信：`node -e "const {assemble}=require('./tool/send_mail');console.log(assemble(require('./issues/DATE/en/sections.json'),['markets','macro','tw','ai','podcasts','calendar'],'',{lang:'en'}).html)" > en.html`

## 還沒做（第二階段）

讀者在網站上選語言訂閱（試算表 `lang` 欄、Apps Script 英文確認信／歡迎信）、英文首頁與設定頁（`/en`、`/en?t=…`）。在那之前，英文讀者只能從 Telegram 頻道看；英文信的「修改喜好」連結會開到中文設定頁。
