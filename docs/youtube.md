# YouTube Shorts 自動發文

← 回到 [總覽](../README.md)

每天的短影音（中文、英文各一支）除了 Threads、Facebook、Instagram、Telegram，也上傳到「早上五分鐘」YouTube 頻道。使用者 2026-12-02：「先送 YouTube 審核」，查官方文件後發現**已經不用送審核**（見下面）。

**狀態（2026-12-02）：上線。** 頻道 [早上五分鐘 @fiveminutetoday](https://www.youtube.com/@fiveminutetoday)（`UCdvllvRhHr7c32om5NX-O3Q`，fiveminute.brief 帳號）；Google Cloud 專案 `fiveminute-youtube`（同意畫面已發布為正式版、OAuth 用戶端「short-post (GitHub Actions)」電腦版）；`YOUTUBE_*` 三個 secret 已設定，short.yml check 通過。第一支：2026-12-02 中文短影音；後台 `YOUTUBE_FROM = '2026-12-02'`。

## 為什麼不用審核

- YouTube 2020-07-28 起規定：沒通過稽核的程式用 API 上傳的影片一律鎖成私人
- **2026-11-02 取消**（[revision history](https://developers.google.com/youtube/v3/revision_history)：「Videos uploaded through the videos.insert method from unverified API projects are no longer restricted to private viewing mode」）。[稽核說明](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits)也寫明預設額度內上傳公開影片不用稽核
- 預設額度：每個專案每天 **100 次上傳**（videos.insert 有自己的額度），其他讀取每天 10,000 單位。我們每天約 10 支上傳（中文完整版 2、精華 8，2026-12-06 起；英文 12/4 起停做）、幾次讀取，遠低於上限。要超過才需要送稽核表（[YouTube API Services 表單](https://support.google.com/youtube/contact/yt_api_form)）

## 怎麼運作

```
short.yml → short_post.js（其他平台貼完之後）
  → tool/youtube.js：refresh token 換 access token
  → 讀頻道「上傳的影片」最近 15 支的說明：有今天的刊頭「早上五分鐘｜短影音｜M/D（週）」就跳過（不重複上傳）
  → 從 fiveminute-shorts.pages.dev 下載影片 → 續傳式上傳（公開、非兒童內容、標示 AI 合成）
  → 後台社群紀錄 platform youtube-shorts（英文 youtube-shorts-en）
```

- 標題＝short.json 的 `title`（100 字內）；說明＝和 Instagram 同一套（短文、網站網址、標籤、免責聲明、刊頭），Shorts 說明裡的網址不能點，所以只寫網站網址、不放帶來源標記的落地頁
- 分類 25（新聞與政治），語言 `zh-TW`／`en`
- `containsSyntheticMedia: true`：旁白是 AI 語音，和 Threads `is_made_with_ai`、Instagram `is_ai_generated` 一樣主動標示
- 直式 1080×1920、3 分鐘內，YouTube 自動當成 Shorts，不用加 #Shorts
- 失敗會重試一次；YouTube 失敗不影響其他平台，但 Action 會算失敗（和其他平台一樣）
- `node tool/short_post.js issues/日期 preview` 會印出 YouTube 的說明文字；short.yml 的 check 會確認授權有效、找得到頻道（不上傳）

## 頻道門面（2026-12-02 設定）

- **簡介**：中文兩句說明＋免費訂閱（LINE、Email）＋英文一句＋「資訊整理，不構成投資建議」
- **連結**（第一個會顯示在頻道名稱下面）：免費訂閱 `fiveminute.today/?src=youtube_bio`、加 LINE 好友、English edition `/en/?src=youtube_bio`、Telegram 中文頻道、Threads、Facebook 粉專、Instagram。從 YouTube 來的訂閱在後台〈訂閱來源〉是 `youtube_bio`
- **橫幅**：[assets/youtube/banner.html](../assets/youtube/banner.html) 用 Chrome 截成 2560×1440 的 `banner.png`（深綠底＋細格線＋5′ 標誌＋「每天一則財經新聞，五分鐘看懂」，字都在中央 1546×423 的安全區，手機也看得到）。要改就改 HTML 再截圖：`chrome --headless=new --window-size=2560,1440 --screenshot=banner.png assets/youtube/banner.html`，到 YouTube 工作室 → 自訂 → 橫幅圖片上傳
- **頭像**：Google 帳號的 5′ 標誌（建立頻道時自動帶入）
- **聯絡資訊**：fiveminute.brief@gmail.com（使用者 2026-12-02 同意公開在頻道簡介頁）

## 後台與助理

- **今天**：中英文短影音各多一格 YouTube（`rules.js` 的 `YOUTUBE_FROM` 那天起）
- **曝光**：reach.yml 每天抓每支 Shorts 的觀看、按讚、留言、平均看幾秒和看完 %（YouTube Analytics，權杖要有 `yt-analytics.readonly`）和頻道訂閱人數（[reach.md](reach.md)），平台顏色是 dataviz 的紫（淺色 `#6250d6`、深色 `#9085e9`，validate_palette 兩種模式相鄰比較都過）。沒用第 6 色綠：全部一起比時，綠和 Threads 青綠（深色 ΔE 9.8）、FB 黃、TG 英文橘都分不清；紫只和 TG 中文藍接近（TG 中文觀看最少、堆疊在另一端，圖例和數值標籤補足）；網站來源把 youtube.com 算成 YouTube
- **值班助理**：只差 YouTube 時自己重發一次（同一期再跑 post，其他平台會跳過）；其他狀況照舊交給 Claude（[admin.md](admin.md)〈值班助理〉）
- **週一週報**：讀者之聲多讀 YouTube 影片底下的留言（research.yml → tool/weekly_data.js；讀不到記在 `comment_errors`）
- **Telegram 機器人**：數據頁的平台名稱、網站來源認得 YouTube

## 設定（一次）

需要本人操作的部分，全部用 **fiveminute.brief** 帳號：

1. **YouTube 頻道**：用 fiveminute.brief 登入 [YouTube](https://www.youtube.com) → 右上角頭像 → 建立頻道，名稱「早上五分鐘」
2. **Google Cloud 專案**：[console.cloud.google.com](https://console.cloud.google.com) 新增一個專案（例：`fiveminute-youtube`）。不沿用「使用 Google 帳號登入」那個專案：YouTube 上傳是敏感範圍，分開放才不會影響讀者登入的同意畫面
3. **開啟 API**：API 和服務 → 程式庫 → 搜尋「YouTube Data API v3」→ 啟用
4. **同意畫面**：Google Auth Platform → 品牌（應用程式名稱「早上五分鐘發片」、支援信箱 fiveminute.brief）→ 目標對象選「外部」→ **發布應用程式（正式版）**。測試版的 refresh token 7 天就失效。不用送 Google 驗證：只有自己授權，會看到「Google 尚未驗證這個應用程式」，按「進階」→「前往」即可
5. **OAuth 用戶端**：用戶端 → 建立用戶端 → 類型「電腦版應用程式」→ 記下用戶端 ID 和密碼
6. **授權**：在裝了 gh（已登入 GitHub）的電腦，repo 資料夾裡跑

   ```
   node tool/youtube.js setup <用戶端 ID> <用戶端密碼>
   ```

   瀏覽器會打開 Google 登入，選 fiveminute.brief、按允許。程式會印出頻道名稱，並把 `YOUTUBE_CLIENT_ID`、`YOUTUBE_CLIENT_SECRET`、`YOUTUBE_REFRESH_TOKEN` 寫進 repo secrets（畫面上不會印出權杖）
7. **檢查**：Actions → short → Run workflow，action 選 `check`，YouTube 那一項要是 ✓
8. **後台開始算**：第一支 YouTube 發出去那天，把 [site/admin/rules.js](../site/admin/rules.js) 的 `YOUTUBE_FROM` 填成那天的日期，後台「今天」的中英文短影音才會多一格 YouTube

早晨日報是另一個頻道，權杖分開存，設定方法不同，見 [watch.md](watch.md) 的〈YouTube 頻道「早晨日報」〉

## 出問題時

| 現象 | 原因 | 怎麼辦 |
|---|---|---|
| `YouTube 授權 400 invalid_grant` | refresh token 失效：同意畫面還在測試版（7 天到期）、帳號改了密碼或撤銷授權 | 確認同意畫面是正式版，重跑第 6 步 |
| `這個 Google 帳號還沒有 YouTube 頻道` | 授權時選錯帳號，或頻道還沒建立 | 做第 1 步，重跑第 6 步並選 fiveminute.brief |
| `403 quotaExceeded`／`uploadLimitExceeded` | 當天上傳額度或頻道每日上傳數用完 | 隔天自動恢復；手動重跑同一期會先檢查有沒有傳過 |
| 影片變成私人 | 頻道設定或 YouTube 判定（例如版權聲明） | 到 YouTube 工作室看影片的限制說明 |

## 檔案

| 檔案 | 做什麼 |
|---|---|
| [tool/youtube.js](../tool/youtube.js) | 換權杖、讀頻道與最近上傳、續傳式上傳；`setup` 一次性授權 |
| [tool/short_post.js](../tool/short_post.js) | `youtubeShort()`：判斷貼過沒、下載影片、上傳、寫社群紀錄 |
| [tool/test_youtube.js](../tool/test_youtube.js) | 假的接口測上面兩個（docs.yml 會跑） |
