# 英文版（FiveMinute Daily）

給國外讀者的英文版。

## 地區版（使用者 2026-11-25 決定；2026-11-26 起 routine 每天寫三版）

英文版分三個地區版，各自以當地為主，全球大事各版共用；不再是中文版的翻譯。中文版不變。

| | 亞洲版 | 歐洲版 | 美洲版 |
|---|---|---|---|
| 資料夾 | `issues/DATE/en-asia/` | `issues/DATE/en-europe/` | `issues/DATE/en-americas/` |
| 內容 | 亞洲經濟、台日韓中股市、半導體 | 歐洲央行、英國央行、歐洲股市與公司 | Fed、美國經濟數據、美股與公司 |
| 寫好（台北） | 09:20 前 | 冬令 15:50、夏令 14:50 前 | 冬令 19:50、夏令 18:50 前 |
| 寄出 | 推上就寄（亞洲時段） | 倫敦 08:00（waveTick） | 紐約 07:00（waveTick） |
| 網頁 | `/en/issues/DATE/asia/` | `/en/issues/DATE/europe/` | `/en/issues/DATE/americas/` |

- 每個資料夾有 sections.json、summary.json、sources.json，格式和中文版一樣；區塊 key 也一樣（讀者的勾選照舊），標題各版自己寫。
- 推送前跑 `node tool/check_digest_en.js issues/DATE --region <地區>`（寫法規則見 [quality.md](quality.md) 第 43 條）。市場表用 `node tool/markets_world.js --region <地區>`；雲端排程連不到 Yahoo Finance（2026-11-25 實測），所以 routine 先放 `markets_table.js --en` 的表，推上去後 `markets.yml` 換成 Yahoo 當天的數字並重新部署網站，寄信前 `send_mail.js` 再換一次（`tool/refresh_markets.js`）。
- 寄信（`tool/send_mail.js`）：每個時段的英文讀者收自己地區那一版；那一版還沒推上來就依序改用其他英文版（`enCandidates`：自己地區 → 舊的 en/ → 其他地區），照寄並寫進通知。英文亞洲版沒推成時，亞洲時段的英文讀者先不寄；英文歐洲版或美洲版推上來時 mail.yml 會再跑一次亞洲時段，把他們改寄那一版（2026-11-30 加，之前要等到隔天）。
- 網站（`tool/build_site.js`、`tool/en_edition.js`）：`/en/issues/DATE/` 放預設版（美洲 → en → 歐洲 → 亞洲），並依瀏覽者的時區轉到他那一區（抓不到時區就留在美洲版）；頁面上有 Asia · Europe · Americas 切換（帶 `?r=1` 不再自動轉）。英文 PDF、分享圖用預設版。
- Telegram 英文頻道貼美洲版，在美洲時段那次寄信時貼（Apps Script 的 waveTick 美洲那一波沒有讀者也照樣觸發）。
- 歡迎信（Apps Script `issueJson`）：英文讀者附他那一區最近一期，沒有就舊的 en/，再沒有就美洲版。
- 寫稿規則：`routine/prompt.txt` 第 6.5 節。同一個 routine 每天跑三次（台北 08:00、14:00、18:00，見 [routine/README.md](../routine/README.md)），開頭依台北時間決定這次寫哪一版。

## 舊的單一英文版（還沒有地區版的日子）

**是同一期的翻譯，不是另外挑新聞**：則數、連結和中文版一模一樣，不另外花錢（同一個 routine 接著翻）。

## 每天怎麼產生

1. routine 照常寫中文版，08:40 前推 `issues/DATE/sections.json` → 中文讀者收信（不受英文版影響）。
2. 同一個 routine 接著做第 6.5 節：翻成 `issues/DATE/en/sections.json`＋`en/summary.json`，跑 `node tool/check_digest_en.js issues/DATE` 通過才推（目標 09:20 前）。
3. 英文版一推上 main：
   - `mail.yml` 再跑一次：寄給英文讀者（試算表 `lang` 欄是 `en`；中文讀者已寄過不會重複），並把英文版貼到 Telegram 頻道、置頂。
   - `site.yml` 部署：`/en/issues/DATE/` 網頁、英文 PDF（`fiveminute-DATE-en.pdf`）、英文分享圖。
4. 英文亞洲版過了台北 09:30 還沒推上 → 值班助理（每小時檢查，[admin.md](admin.md)〈值班助理〉）交給 Claude 查、私訊使用者。
5. 英文短影音（2026-11-23）：routine 第 6.7 節寫 `issues/DATE/en/short.json`，紐約早上 8 點貼到同一組 Threads、Facebook、Instagram 和 Telegram 英文頻道。見 [shorts.md](shorts.md)「英文版」。

## 翻譯規則（routine/prompt.txt 第 6.5 節）

- 意思和中文版一樣：數字、日期、誰說的、方向都不能改；不加中文版沒寫的事。
- 平易英文、寫給不懂財經的外國人；台灣特有的東西第一次出現補幾個字（TAIEX、NT$ 附約當 US$）。
- 中文來源標「(in Chinese)」。時間標 Taipei time，美國數據另加 ET。
- 市場數字表用 `node tool/markets_table.js --en`：**綠漲紅跌**（西方習慣，和中文版的紅漲綠跌相反）。

## 檢查（tool/check_digest_en.js，有 ERROR 不准推）

和中文版逐區塊比對：區塊、則數（標題連結數）、「What it means for you:」「Where to start:」的行數、連結要一模一樣；內文不能留中文；按鈕不能留中文；英文的句子和連結、標籤和後面的字之間要有空格；市場表要是 `--en` 的輸出；大小 < 80KB。

## 程式裡的英文

| 地方 | 檔案 |
|---|---|
| 信件外框（刊頭、頁尾、評分、推薦）| `tool/send_mail.js` 的 `L.en`；英文名 `EN_NAME`（FiveMinute Daily）|
| 你追的更新（NBA 用美東時間）| `tool/follow_block.js` 的 `makeEn` |
| 節目、球隊、主題、區塊的英文名 | `site/menu.json` 的 `en`、`en_desc` |
| 英文網站（首頁、設定、每期、過去各期）| 和中文同一份 `site/index.html`：`L('中文', 'English')` 依網址（`/en/`）挑字；`tool/build_site.js` 複製成 `/en/index.html`、`/en/issues/…`，換英文 `<head>` 和刊頭 |
| Telegram 貼文 | `tool/telegram.js`（`lang: 'en'`）|

## 測試

- 寄英文測試信給 ADMIN：Actions → mail → Run workflow，mode `test`、lang `en`，region 選地區版（那一期要有 `en-<地區>/sections.json`；沒有地區版就寄 `en/`）。
- 本機看英文信：`node -e "const {assemble}=require('./tool/send_mail');console.log(assemble(require('./issues/DATE/en/sections.json'),['markets','macro','tw','ai','podcasts','calendar'],'',{lang:'en'}).html)" > en.html`

## 英文讀者怎麼訂閱、管理（第二階段，2026-11-13）

原則：**語言是讀者的設定，通路只是送法**。中英文網站都有三種訂閱方式。

| 通路 | 中文 | 英文 |
|---|---|---|
| Email（照勾選）| ✅ | ✅ |
| LINE（照勾選）| ✅ | ✅：卡片、回覆、圖文選單都是英文（英文網站拿的號碼、或在 LINE 傳 English）|
| Telegram 頻道（大家同一份）| ✅ 中文頻道 `TELEGRAM_CHANNEL_ZH` | ✅ 英文頻道 `TELEGRAM_CHANNEL` |
| 網頁／PDF | `/issues/日期/` | `/en/issues/日期/` |

- LINE：同一個官方帳號。預設是中文圖文選單；英文讀者由 `lib/line_menu.mjs` 個別接上英文選單（webhook 換語言時、每天推送前）。`tool/line_richmenu.py out.png en` 畫英文選單，`tool/line_richmenu.js` 兩個一起上傳。在 LINE 傳「English」「中文」就換語言（Email 也一起換）。
- Telegram 中文頻道：要先建好頻道、把 bot 加成管理員（發佈、編輯訊息），再設 GitHub secret `TELEGRAM_CHANNEL_ZH`（例如 `@fiveminute_daily_zh`）。沒設之前中文網站不顯示 Telegram 選項。
- 英文網站和中文網站是**同一份** `site/index.html`（外觀、流程永遠一樣，改一邊兩邊都變）：`/en/` 首頁、`/en/issues/` 過去各期、`/en/issues/日期/` 每期、`/en/?t=` 設定、`/en/?rate=` 評分、`/en/?me` 登入、`/en/?about`、`/en/?privacy`。英文只提供 Email＋Telegram，中文 Email＋LINE。加新畫面或新字時兩種語言都要寫（`L('…', '…')`）。
- 試算表多一欄 `lang`（第 13 欄）：空白＝中文，`en`＝英文。只用 LINE 的讀者永遠是中文。
- Apps Script：`subscribe(…, lang)` 記下語言；確認信、歡迎信（附最近的英文版）、登入連結、各種回覆都照語言（`MSG`）。英文信寄件人名稱是 FiveMinute Daily，連結都到 `/en/`。
- 寄信（`tool/send_mail.js`）：`lang=en` 的讀者收英文版；有綁 LINE 的英文讀者，LINE 卡片照樣是中文、連到共用的中文版（個人版那格存的是他的英文版）。

### 換語言
- 在英文網站訂閱、但這個 Email 已經在收中文版 → 寄「Switch to English」連結（`/en/?t=…&l=en`），按 Save 才換。反過來從中文網站訂閱 → 寄「改收中文版」連結（`/?t=…&l=zh`）。
- 英文設定頁有「Language」選項；選中文按 Save 會換成中文並跳回中文設定頁。中文設定頁最下面有「想改收英文版？」連結。
- 英文讀者打開中文設定頁（例如從中文網站登入）會自動轉到 `/en/?t=`；只用 LINE 的讀者打開英文設定頁會轉回中文。
- 中文網站平常存設定不帶 `lang`，不會動到語言。

### 本機測試
`node tool/test_code_gs.js`（含英文訂閱、換語言、LINE 讀者維持中文的測試）。
