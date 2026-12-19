# 追蹤頻道的新片整理

← 回到 [總覽](../README.md)

使用者 2026-12-20：自己會完整看完的頻道，一發新片就整理成 FB 圖文。先做硅谷101 和滢洁投資圈（「這兩位我最喜歡」）

## 怎麼運作

1. [watch.yml](../.github/workflows/watch.yml) 每 3 小時跑 [tool/watch.js](../tool/watch.js)
2. 讀 [data/watch/channels.json](../data/watch/channels.json) 每個頻道的 YouTube RSS，找 7 天內、還沒處理過的新片；Shorts 和 3 分鐘以下的跳過
3. 一次只整理 1 支（省 Gemini 額度），其他等下次
4. Gemini（`gemini-3.8-flash`，忙線依序換 `gemini-3.5-flash`、`gemini-flash-latest`、`gemini-3.5-flash-lite`，每個重試 3 次）直接看 YouTube 影片，低解析度、每 20 分鐘一段做筆記（10 分鐘約 5.5 萬 token），最多看 2 小時
5. 用筆記寫一則「早晨日報」純文字新聞貼文（使用者 2026-12-20：粉專叫早晨日報，風格像一般財經新聞粉專、和早上五分鐘有區隔、只打文字）：【】標題、一句導言、3–4 個 ◆ 小標＋・列點（使用者同一天：盡量列點、提高美感；FB 不能調字體大小，靠符號和留白），最後「◆ 市場觀察」講對台灣產業的影響；第三人稱、阿拉伯數字、不用 emoji／hashtag，發出前把大陸用語換成台灣用語，經 `tool/no_period.js` 拿掉句號，最後加「資料來源：頻道〈標題〉＋連結」
6. 存成 `notes/watch/日期-影片ID.md`，私訊到使用者的 Telegram；記錄在 `state/watch.json`
7. 同一支失敗 3 次就跳過並私訊原因

## 現在的狀態

- 只產生草稿、不發 FB：使用者要先建新粉專「早晨日報」（不放主粉專，主題不同會打亂主粉專的受眾），授權給現在的權杖後再接自動發文（純文字貼文）
- 抖音沒有 RSS，所以追的是滢洁投資圈的 YouTube 頻道（內容和抖音相同）

## 加一個頻道

在 `data/watch/channels.json` 加一行 `{ "key", "name", "channel_id" }`，然後手動跑一次 `node tool/watch.js seed`（或等排程：7 天內的舊片會被整理，一次一支）

## 手動

- GitHub → Actions → **watch** → Run workflow：`video` 填影片 ID 重做那一支；`dry`＝yes 只印草稿
- 本機：`DRY=1 node tool/watch.js video 影片ID`
