# 深度訪談

2026-12-12 開始。每週六台北 20:00 一集（使用者 2026-12-12）：使用者電腦的排程「深度訪談・每週製作」每週五早上做好，`yt`／`fb` 都填週六 20:00 排程公開。每週一集，拿別人的公開訪談精選、逐句翻譯、單字解說，版面仿 YouTube 頻道「一句英文」。發在主頻道（YouTube @fiveminutetoday、Facebook 粉專）。

## 版權與停播規則

- 使用者知道這是用別人的影片，接受版權風險（2026-12-12）
- 只挑風險低的來源，不用電視台、Bloomberg、CNBC 這類會積極申訴的
- **停播規則**（使用者 2026-12-12 確認）：第一次被版權申訴、下架或封鎖，就自動暫停，之後的集數都不發，直到使用者決定
- 監測：[reach.yml](../.github/workflows/reach.yml) 每天台北 23:30 跑 `node tool/interview.js check`，YouTube 看影片還在不在、狀態、地區封鎖；Facebook 看影片還查不查得到。有問題就把 `state/interview.json` 的 `paused` 寫成原因並私訊
- API 看不到 Content ID 版權聲明和寄到信箱的版權通知，這兩種要使用者自己留意
- 恢復：把 `state/interview.json` 的 `paused` 改回 `null`

## 製作（在使用者電腦）

影片在本機做（Whisper 聽寫、Gemini 斷句與翻譯、ffmpeg 合成），工具不在這個 repo。做好的一集有四個檔：

| 檔案 | 內容 |
|---|---|
| `episode.mp4` | 成片（1080p，約 25 分鐘，500 MB 上下） |
| `thumbnail.jpg` | 縮圖 1280×720 |
| `youtube.txt` | 第一行是標題，其餘是說明（章節時間、原片連結、版權說明） |
| `facebook.txt` | 粉專貼文 |
| `site.json` | 網站 /videos/ 的資料（n、duration、guest、title、title_en、desc、desc_en、source、chapters、words），發完自動加進 `content/interviews.json` |

## 發布

1. 四個檔放到 GitHub Release：`gh release create interview-ep01 episode.mp4 thumbnail.jpg youtube.txt facebook.txt`（Release 附件不算儲存額度）
2. Actions → interview → Run workflow，填 `tag`、`ep`、`yt`、`fb`。Facebook 可以排程（`fb` 填 ISO 時間，10 分鐘到 30 天內）
3. 發完私訊連結。YouTube 結束畫面（訂閱＋下一支影片）API 不能設定，要在 YouTube Studio 手動加，片尾留了 20 秒
4. 頻道要先驗證手機（youtube.com/verify）：沒驗證的頻道影片上限 15 分鐘，超過會被 YouTube 直接移除（ep01 第一次上傳 2026-12-12 就是這樣），自訂縮圖也不能換

一集大約用 5 分鐘 Actions。

## 統計

說明和貼文最後一定有「早上五分鐘｜深度訪談」。[tool/reach.js](../tool/reach.js) 靠它把這類影片記成 `type: interview`：不算進短影音的成績、流量警報、學習紀錄、自動實驗（那些都只看 `type: video`），後台「短影音和圖文比一比」也不算進圖文。

## 網站

刊頭的「影片」分頁 /videos/（英文 /en/videos/）由 [tool/video_pages.js](../tool/video_pages.js) 在部署時做：最新一集深度訪談當主打（16:9 縮圖、片長），下面是最近 30 支短影音（直式縮圖，讀 `data/learning/views.json`，精華片段不放）。不嵌入播放器，點了到 YouTube

## 紀錄

`state/interview.json`：`{ paused, episodes: [{ ep, youtube, youtube_at, facebook, facebook_at }] }`
