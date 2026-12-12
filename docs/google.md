# 使用 Google 帳號訂閱／登入

> **2026-12-12 起暫停顯示**（使用者要求簡化訂閱框）：`site/index.html` 的 `SUB_GOOGLE = false`，訂閱框和登入頁都不顯示 Google 按鈕；用 Google 訂閱的讀者改用 Email 登入（輸入同一個 Email、點信中連結）。要恢復把它改成 `true`。Telegram 同樣由 `SUB_TG` 關掉

← 回到 [總覽](../README.md)

讀者在訂閱框按「使用 Google 帳號繼續」，選好帳號就完成訂閱，不必輸入 Email，也不必去信箱點確認信（Google 已經驗證過那個信箱）。登入頁也有同一個按鈕。這是**多一個選項**，Email 輸入框永遠保留。

## 讀者看到什麼

| 位置 | 按鈕 | 結果 |
|---|---|---|
| 首頁訂閱框、各期下方的訂閱區塊（Email 分頁） | 使用 Google 帳號繼續 | 沒訂閱：直接訂閱（預設全部「每日精選」），寄歡迎信，開啟設定頁。已訂閱：等於登入 |
| 登入頁 `/?me` 的 Email 卡片 | 使用 Google 帳號登入 | 這個信箱有訂閱就登入；沒有就提示先訂閱，**不會替人訂閱** |

各種狀態：

| 這個信箱原本的狀態 | 用 Google 訂閱後 |
|---|---|
| 沒有紀錄 | 新增一列，直接 `active` |
| 等待確認中（`pending`） | 直接 `active`，換新 token（舊的確認連結失效） |
| 已取消（`unsubscribed`） | 恢復訂閱，沿用原本勾的項目 |
| 訂閱中（`active`） | 不改任何設定，只登入 |

## 什麼時候不顯示按鈕

- 還沒設定 `GOOGLE_CLIENT_ID`（沒有 `/google.json`）。
- **App 內建瀏覽器**：從 LINE、Facebook、Instagram、Threads、微信點連結開啟的網頁。Google 不允許在這種環境登入，按了只會失敗，所以不顯示，讀者照舊輸入 Email。判斷在 `site/index.html` 的 `IN_APP`。
- Google 的按鈕程式載入失敗（被擋廣告的外掛擋掉等）。

## 怎麼運作

1. 網站載入 Google Identity Services（`accounts.google.com/gsi/client`），用 `/google.json` 的用戶端 ID 畫出按鈕。畫面上看到的白色按鈕是網站自己畫的（和 Email 輸入框同寬、同圓角，樣式在 `site/index.html` 的 `.gsi`）；Google 官方按鈕透明疊在上面接收點擊（`bindGsi` 的 `fit()` 負責蓋滿），所以登入流程仍由 Google 的按鈕觸發。Google 的按鈕沒畫出來時整組不顯示。
2. 讀者選帳號後，Google 給網頁一張 ID token。
3. 網頁呼叫 Apps Script 的 [`googleAuth`](api.md)，Apps Script 向 Google 查驗這張 token：是發給我們的（`aud` 等於指令碼屬性 `GOOGLE_CLIENT_ID`）、信箱已驗證、未過期。
4. 通過就回傳 token，網站記下來（和 Email 連結、LINE 登入相同的機制）。

只取 Email。不存姓名、大頭貼，也拿不到密碼或 Google 帳號裡的其他資料。隱私權頁有寫（中英文）。

## 第一次設定（約 5 分鐘）

用 **fiveminute.brief@gmail.com** 登入 Google。

1. 開 https://console.cloud.google.com/ ，上方建立一個新專案（名稱例如 `fiveminute`）。
2. 左側選單 → **API 和服務** → **OAuth 同意畫面**（新版介面叫 **Google Auth Platform**）：
   - 應用程式名稱：`早上五分鐘`；使用者支援電子郵件：`fiveminute.brief@gmail.com`
   - 目標對象：**外部**
   - 聯絡電子郵件：`fiveminute.brief@gmail.com`
   - 建立後，在「品牌」填首頁 `https://fiveminute.today`、隱私權政策 `https://fiveminute.today/privacy/`、已授權網域 `fiveminute.today`
   - 在「目標對象」把發布狀態改成**正式版**（只用 Email 這種基本資料，不需要 Google 審查）
3. **用戶端** → **建立用戶端**：
   - 應用程式類型：**網頁應用程式**；名稱：`fiveminute.today`
   - **已授權的 JavaScript 來源**：`https://fiveminute.today`（要本機測試再加 `http://localhost:8794` 和 `http://localhost`）
   - 「已授權的重新導向 URI」留空
   - 建立後複製**用戶端 ID**（`數字-英數.apps.googleusercontent.com`）。用戶端密鑰用不到。
4. GitHub repo → Settings → Secrets and variables → Actions → New repository secret：名稱 `GOOGLE_CLIENT_ID`，值貼上用戶端 ID。
5. 重新部署兩個地方：Actions → **deploy apps script** → Run workflow；Actions → **deploy site** → Run workflow。
6. 開 https://fiveminute.today ，訂閱框下方出現 Google 按鈕就完成了。用自己的帳號按一次確認。

用戶端 ID 不是機密（網頁原始碼裡本來就看得到），放在 secret 只是讓網站和 Apps Script 用同一個值。

## 出問題時

| 狀況 | 原因 |
|---|---|
| 沒有出現按鈕 | 沒設 secret、設完沒重新部署網站，或正在 App 內建瀏覽器裡 |
| 按鈕出現，選完帳號顯示「Google 帳號驗證失敗」 | Apps Script 沒有同一個用戶端 ID：重跑 deploy apps script |
| 彈出視窗顯示 `origin_mismatch` 或按鈕是灰的 | 「已授權的 JavaScript 來源」沒有 `https://fiveminute.today` |
| 只有自己的帳號能用 | 同意畫面還在「測試中」，改成正式版 |

## 測試

`node tool/test_code_gs.js` 的「google sign-in」一段：假的 tokeninfo，驗證別人的用戶端、未驗證信箱、過期、發行者不對都會被拒絕，以及上表四種狀態。正式站要用真的 Google 帳號按一次才算驗證。
