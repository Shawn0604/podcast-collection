# 工具程式（tool/）

← 回到 [總覽](../README.md)

每支程式的開頭都有用法和說明，這裡是索引。「誰執行」寫的是平常自動跑的地方；全部都可以在本機手動跑。

## 寄信與 LINE

| 程式 | 誰執行 | 做什麼 |
|---|---|---|
| [send_mail.js](send_mail.js) | [mail.yml](../.github/workflows/mail.yml) | 依時段（WAVE）與語言挑讀者（ONLY＝閱讀碼時只寄那一位，後台單獨重寄用），經 Brevo（備用 Gmail）以 brief@fiveminute.today 寄出，附一鍵退訂；讀 `issues/DATE/sections.json`，向 Apps Script 要訂閱者名單，依每人勾選的區塊組信（`assemble`），先存這個人的個人版（Apps Script `putIssue`，信裡「在網頁上看」和 LINE「看我的全文」都連到它），用 Gmail SMTP 寄出，回寫 `last_sent`；有 LINE 的人推卡片；寄完寫一筆寄送紀錄（`runLog`，後台「今天」頁看）。也被 `build_site.js`、`build_pdf.js` 拿來組網頁版。見 [docs/email.md](../docs/email.md) |
| [follow_block.js](follow_block.js) | send_mail.js | 組「你追的更新」：讀者勾的 Podcast／YouTube／NBA／主題有新東西時才出現。NBA：每天都寫（休賽期除外）：上一場（今天／昨天／日期＋比分）→ 戰績 → 下一場（今天／明天／日期），組信時已開打的寫「已開打，比分下一期告訴你」 |
| [facebook.js](facebook.js) | send_mail.js、[facebook.yml](../.github/workflows/facebook.yml) | 每期在 Facebook 粉絲專頁發一則（和 Threads 同一段文字＋連結預覽，只有中文版）；貼過就跳過。`setup` 把短期用戶權杖換成不會到期的粉專權杖並加密存到 `state/facebook_token.enc`。見 [docs/facebook.md](../docs/facebook.md) |
| [instagram.js](instagram.js) | send_mail.js、[facebook.yml](../.github/workflows/facebook.yml)（`ig-` 開頭的動作） | 每期在 Instagram 發一則圖片貼文（社群圖卡的 JPEG＋今日重點，只有中文版）；貼過就跳過，沒有圖不發。沿用 Facebook 粉專的權杖，`facebook.js setup` 時有連結 Instagram 才會啟用。見 [docs/instagram.md](../docs/instagram.md) |
| [test_takeaways.js](test_takeaways.js) | 手動 | 測 `takeaways.js` 的解析（標準格式、2026-11-19 的格式、英文標題、更正行）、四層備援與說明，以及 `send_mail.js` LINE 卡片用備援；不連網路 |
| [test_instagram.js](test_instagram.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 用假的接口測 `instagram.js` 的發文流程與 `facebook.js setup` 的 Instagram 部分；不連網路、不發文 |
| [test_clips.js](test_clips.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 短版與開頭輪流試：clips.py 挑段（Python）、hook_of 和 learning.js openingOf 一樣、短版刊頭與說明文字、reach.js 認得短版、後台「中文短版」那一列；不連網路、不做影片 |
| [test_voice_check.js](test_voice_check.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 短影音旁白數字核對：真的念錯過的 3 段要抓到、同音字不誤判、重配次數與失敗時照常出片（不裝語音辨識、不連網路） |
| [greeting.js](greeting.js) | [greeting.yml](../.github/workflows/greeting.yml)（經 send_mail.js） | 節日祝福：每個人當地 0 點送一張賀圖和一句祝福，Facebook、Threads 在台北 0 點發 |
| [test_greeting.js](test_greeting.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 用假時鐘把跨年前後每小時跑一遍：每個人剛好在自己的 0 點收到一次、失敗會補、退訂不寄 |
| [clip_titles.js](clip_titles.js) | [site.yml](../.github/workflows/site.yml)（經 admin_bundle.js、calendar.js）、手動 | 後台時間表上每支短片的標題，照稿子和發片順序整理；測試在 test_clips.js |
| [calendar.js](calendar.js) | [site.yml](../.github/workflows/site.yml)（經 admin_bundle.js）、手動 | 後台〈日曆〉的資料：專案、提案、策略、試驗、實驗、到期日；直接跑會印出來 |
| [project_action.js](project_action.js) | [project.yml](../.github/workflows/project.yml) | 〈日曆〉的按鈕（可以做、不做、選照片、重找、可以送、要改、做好了、取消、恢復）和每天看輪到誰（`advance()`） |
| [project_run.js](project_run.js) | [project.yml](../.github/workflows/project.yml) | 先改 `research/projects.json`，推上 main 之後才傳 Telegram 卡片、寄測試信、叫醒雲端 Claude；直接跑會改到檔案，測試用 test_project.mjs |
| [photos.js](photos.js) | [photos.yml](../.github/workflows/photos.yml) | 替連不到圖片網站的雲端 Claude 抓照片，只收 Unsplash、Pexels |
| [greeting_image.js](greeting_image.js) | 雲端 Claude（[project-prompt.txt](../routine/project-prompt.txt)）、手動 | 把照片做成節日賀圖：裁成 1080×1350、加字和 icon |
| [test_project.mjs](test_project.mjs) | 手動、[docs.yml](../.github/workflows/docs.yml) | 日曆專案從提案走到報結果，一天一天模擬；沒按「可以送」就不會送；Telegram 按鈕；不連網路 |
| [test_calendar.js](test_calendar.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 日曆的資料完整、每個節日祝福都有專案、按鈕只改該改的那一個字；不連網路 |
| [test_email_c.js](test_email_c.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 信件 C 版（2026-12-19）：今天一句話、三張卡片、每則重排（對你的影響＋接下來看）、市場數字移到新聞後面、按鈕拿掉；解析不出來照原樣放；用 issues/2026-12-19，不連網路 |
| [no_period.js](no_period.js) | send_mail、pdf_layout、telegram、facebook、short_post | 中文句尾不放句號（使用者 2026-12-19）：每段、每行最後的「。」拿掉，段落中間改成逗號，英文句點不動 |
| [test_no_period.js](test_no_period.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 句尾句號：no_period 本身、信件、網頁、PDF、短影音說明文字、LINE 卡片；不連網路 |
| [test_admin_nav.js](test_admin_nav.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 後台左邊選單：每一頁都要在選單的某一項裡、只出現一次、有名字，最多 8 項（2026-12-25，之前有 8 頁只能打網址才到得了）；不連網路 |
| [test_admin_find.js](test_admin_find.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 後台三格共用的搜尋（`site/admin/find.js`）：每一頁都搜得到、名字和選單一樣、影片合併成一支、權限、搜尋的字和讀者名單不送出去也不存起來（2026-12-25）；不連網路 |
| [test_headlines.js](test_headlines.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | `headlines.js`：兩種 RSS 格式、抓不到用存好的、超過 24 小時不用、不印網址 |
| [test_admin_sure.js](test_admin_sure.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 後台確認和復原（`site/admin/sure.js`）：時間到才送、復原就沒送、不會送兩次、離開頁面馬上送，後台不能再用瀏覽器的確認視窗或自己直接送（2026-12-25）；不連網路 |
| [test_line_video.js](test_line_video.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 用假的網址和檔案測 `line_video.js` 怎麼挑影片、打不開就跳下一支、推送的影片卡、當期卡片怎麼拆事實和影響；不連網路 |
| [test_youtube.js](test_youtube.js) | 手動、[docs.yml](../.github/workflows/docs.yml) | 用假的接口測 `youtube.js` 的換權杖、讀上傳、上傳送出的資料，和 short_post.js 的 YouTube 說明文字；不連網路、不上傳 |
| [threads.js](threads.js) | send_mail.js、[threads.yml](../.github/workflows/threads.yml) | 每期在 Threads 發一則（3 件事＋當期連結，只有中文版，標記 AI 生成）；貼過就跳過。`refresh` 更新 60 天的長期權杖並加密存到 `state/threads_token.enc`。`preview` 只印出貼文。見 [docs/threads.md](../docs/threads.md) |
| [takeaways.js](takeaways.js) | send_mail.js、threads.js、facebook.js、instagram.js、social_card.js、[telegram.yml](../.github/workflows/telegram.yml) | 三件事的純文字（Threads、Facebook、Instagram、Telegram、LINE 卡片、社群圖卡共用）。寬鬆解析 `text.takeaways`（只收有編號的行，去掉編號、網址、「來源 →」）；解析不像樣就依序改用 summary.json 的 takeaways（`withSummary` 讀進來）、湊得到幾件放幾件、當期標題，**一定給得出東西可發**（使用者 2026-11-19：無論如何都要有發文）。`takeawaysNote` 說明用了哪一層，寄信流程寫進失敗通知。標準格式由 check_digest 把關 |
| [reach.js](reach.js) | [reach.yml](../.github/workflows/reach.yml) | 每天抓各平台的曝光數字（Telegram 公開網頁上每則貼文的觀看數與頻道人數、LINE 好友數與送出則數、Threads／Facebook／Instagram 每則貼文的觀看數與追蹤人數，權杖沿用發文的；網站的造訪、熱門頁面、來源，Cloudflare Web Analytics），寫進 Apps Script「曝光紀錄」（`reachLog`），後台「曝光」分頁讀它。每次重抓最近 14 天；一個平台抓不到只記失敗原因。`--dry` 只印出來（本機不用金鑰）。見 [docs/reach.md](../docs/reach.md) |
| [interview.js](interview.js) | [interview.yml](../.github/workflows/interview.yml)、[reach.yml](../.github/workflows/reach.yml) | 深度訪談（每週一集長片）：`publish DIR` 從 Release 下載的檔案發 YouTube（立即公開＋自訂縮圖）和 Facebook 粉專影片（立即或排程）；`check` 版權監測，已發的集數被下架、封鎖就自動暫停（`state/interview.json` 的 `paused`）並私訊。見 [docs/interview.md](../docs/interview.md) |
| [video_pages.js](video_pages.js) | [build_site.js](build_site.js)（經 seo_pages.js） | 影片分頁 /videos/、/en/videos/：深度訪談（`content/interviews.json`）主打卡＋格狀、最近 30 支短影音（`data/learning/views.json`），縮圖＋標題＋日期，點了到 YouTube。見 [docs/interview.md](../docs/interview.md) |
| [social_log.js](social_log.js) | send_mail.js、threads.js、facebook.js、instagram.js、[telegram.yml](../.github/workflows/telegram.yml) | 每個社群平台貼完（或貼不出去）寫一筆到 Apps Script「社群紀錄」（`socialLog`），後台「今天」的社群發文卡片讀它；Threads 每週更新權杖也寫。沒有 `SEND_API_KEY` 就不寫，寫不進去不影響發文；每次最多等 30 秒，同一次執行連續 2 次連不上就跳過之後的紀錄（2026-12-04，省 GitHub 執行時間）。見 [docs/admin.md](../docs/admin.md) |
| [short_video.py](short_video.py) | [short.yml](../.github/workflows/short.yml) | 每日短影音：讀 `issues/DATE/short.json`（英文版 `issues/DATE/en/short.json`，Kokoro 語音、輸出 `DATE-en.mp4`），Gemini 語音（每場整段念）＋Chrome 截圖每一句的畫面＋FFmpeg 合成 9:16 MP4 與 SRT。七種版型（hook、chart、bignumber、cards、chain、takeaway、cta），內容全來自 short.json。旁白快取在輸出資料夾的 work/。本機預覽 `TTS_ENGINE=edge`（只能自己聽）。見 [docs/shorts.md](../docs/shorts.md)；short.json 寫 `"style": "v4"` 用新版型（固定深綠畫布、主題列、grid／flow／quote／say／question，同一場換句直接切換），見 docs/shorts.md「v4 版型」；`"style": "v5"`（2026-12-01，現在中文每天用）每場一張真實照片（tool/short_images.py 自動找）、慢慢推近、標出處，見「v5 版型」；`"style": "v6"`（2026-12-02 起中文每天）交給 `tool/explainer`，見 [docs/shorts-v6.md](../docs/shorts-v6.md) |
| [voice_check.py](voice_check.py) | [short.yml](../.github/workflows/short.yml)（由 short_video.py 呼叫） | 短影音旁白核對數字（2026-12-24）：配好音後用 faster-whisper 轉回文字和稿子比，念錯就用國字寫法重配。見 [docs/shorts.md](../docs/shorts.md)〈旁白數字核對〉。手動：`python3 tool/voice_check.py 聲音檔 "稿子文字"` |
| [explainer/cover.js](explainer/cover.js)、[explainer/cover.html](explainer/cover.html) | [short.yml](../.github/workflows/short.yml)（由 short_video.py 呼叫）、[thumb.yml](../.github/workflows/thumb.yml) | FB 縮圖（2026-12-12）：照 short.json 的 `thumb`（每場 beat 的 `thumb`）畫問題型封面 `日期[-b]-cover.jpg`、`-cN-cover.jpg`，short_post.js 發 Facebook 後上傳成縮圖。見 [docs/shorts-v6.md](../docs/shorts-v6.md) |
| [fb_thumb.js](fb_thumb.js) | [thumb.yml](../.github/workflows/thumb.yml)（手動） | 把某一天已經發出去的 FB 主影片、精華換成問題型封面；稿子沒有 thumb 的那天，標題寫在 `research/thumbs/日期.json` |
| [fb_stories.js](fb_stories.js) | [stories.yml](../.github/workflows/stories.yml)（手動） | 查粉專限時動態：每則限動跟在哪支影片後面、是哪裡發的（12/13：Reel 自動冒出的相片限動是 Facebook 自己做的，API 刪不掉，clean 只會報錯） |
| [post_long.js](post_long.js) | [long.yml](../.github/workflows/long.yml)（手動） | 深度解說長版（學價值股雷達，約 4 分鐘）發到 FB：影片先放 GitHub Release `long-日期`，稿子在 `issues/日期/long/short.json`，換問題型封面＋留言 |
| [watch.js](watch.js) | [watch.yml](../.github/workflows/watch.yml) | 追蹤頻道的新片整理（2026-12-20）：`data/watch/channels.json` 的頻道發新片 → Gemini 直接看影片做筆記，存 `notes/watch/raw/` 等查證撰稿（2026-12-28 起文章由雲端排程寫，見 supply_draft.js）；`tell` 私訊剛排好的文章，`due` 檢查該上線的上了沒。見 [docs/watch.md](../docs/watch.md) |
| [supply_fb.js](supply_fb.js) | [watch.yml](../.github/workflows/watch.yml) | 每天一支供應鏈動畫排進「早晨日報」粉專，台北 18:00 發（2026-12-30 起只發動畫，文章只放網站；`settings.fb.film`），發出後補上資料來源的留言；`next` 印今天要發哪一篇，雲端排程先核對有沒有過期 |
| [morning_video.js](morning_video.js) | [watch.yml](../.github/workflows/watch.yml)、[morning_video.yml](../.github/workflows/morning_video.yml)（手動） | 供應鏈動畫的影片上傳（supply_fb.js 用），還有列出、取消「早晨日報」的排程 |
| [morning_youtube.js](morning_youtube.js) | [watch.yml](../.github/workflows/watch.yml)、[morning_youtube.yml](../.github/workflows/morning_youtube.yml)（第一次授權） | 早晨日報的動畫在 Facebook 發出後，同一支傳到獨立的 YouTube 頻道「早晨日報」；`listen` 在使用者的電腦等他按允許（2026-12-30）；測試在 test_morning_youtube.js |
| [film.js](film.js) | [film.yml](../.github/workflows/film.yml) | 供應鏈動畫：共用的零件、換場、字幕和輸出，每一支的畫面寫在 `notes/watch/film/影片ID/film.js`；`stills` 截圖看畫面 |
| [film_voice.py](film_voice.py) | [film.yml](../.github/workflows/film.yml) | 動畫的旁白：微軟免費的台灣男聲（edge-tts），一段一段做、連不上就重試，不用 Gemini |
| [film_audio.py](film_audio.py) | [film_render.sh](film_render.sh) | 動畫的底音和音效，程式合成的，旁白的時候變小聲 |
| [film_render.sh](film_render.sh) | [film.yml](../.github/workflows/film.yml) | 配音做好以後輸出影片和封面，檢查長度 |
| [test_film.js](test_film.js) | [docs.yml](../.github/workflows/docs.yml) | 動畫的檢查：旁白和畫面對得上、字不會超出去、數字在文章裡、沒有壞掉的畫面 |
| [supply_draft.js](supply_draft.js) | Claude 雲端排程「供應鏈研究」（[routine/supply-prompt.txt](../routine/supply-prompt.txt)） | 早晨日報的撰稿工具（2026-12-28）：`next` 印下一支要寫的、`check` 檢查格式、數字出處、查證紀錄的四塊和第一手原文、結尾有沒有重複、`done` 檢查通過才排上線日 |
| [supply_art.js](supply_art.js) | [watch.yml](../.github/workflows/watch.yml)、本機手動 | 早晨日報的畫圖工具（2026-12-28）：照 `notes/watch/pics/影片ID/draw.json` 畫，一次輸出網站的橫式、文章封面和 FB、YouTube 的正方形（`social/`）；字太多、字疊在一起、數字查不到出處就停下來。加 `--out 資料夾` 只看樣子。要用 Chrome 和 Noto Serif TC、Noto Sans TC（雲端是 fonts-noto-cjk） |
| [supply_kinds.js](supply_kinds.js) | supply_art.js | 九種固定版型和 24 種道具，寫法在檔案開頭；示範圖在 `notes/watch/pics/_kinds/`，後台〈製作方式〉看得到 |
| [supply_pages.js](supply_pages.js) | [build_site.js](build_site.js)（經 seo_pages.js）、[watch.js](watch.js) | 早晨日報 /supply/ 與每篇 /supply/上線日/（2026-12-23，只有中文）：讀 `notes/watch/` 和 `state/watch.json`，到了上線時間才做成網頁；另寫 `/supply/index.json`（現在網站上有哪幾篇） |
| [test_supply.js](test_supply.js) | [docs.yml](../.github/workflows/docs.yml) | 早晨日報的離線測試：文章解析、上線時間、一天一篇的排程、頁面內容 |
| [test_supply_fb.js](test_supply_fb.js) | [docs.yml](../.github/workflows/docs.yml) | supply_fb.js 的離線測試：順序、排程、換稿、留言、不重複發 |
| [test_supply_style.js](test_supply_style.js) | [docs.yml](../.github/workflows/docs.yml) | 早晨日報圖文規範的離線測試：`research/supply-style.json` 每條有依據、配色和尺寸跟畫圖工具一樣、範本的圖都在 |
| [watch_map.js](watch_map.js) | [watch.js](watch.js)（watch.yml） | 「一張圖看懂」邏輯圖（2026-12-20，粉專時期用的；現在配影片封面，沒有在用）：Gemini 從影片筆記抽 3–4 步因果鏈（JSON）→ 品牌樣式 HTML → Chrome 截成 1080×1350 PNG。本機試：`node tool/watch_map.js 筆記.json 輸出.png`。見 [docs/watch.md](../docs/watch.md) |
| [english.js](english.js) | [english.yml](../.github/workflows/english.yml) | 老闆 App〈英文〉每日推薦（2026-12-22）：`data/english/channels.json` 的英文節目 → YouTube RSS 近 30 天、20 分鐘以上的影片 → Gemini 照使用者口味和按過的喜歡／不對味挑 4 支，寫中文標題、推薦理由、從哪一段開始聽 → `state/english.json`；`fb 影片ID 1\|-1\|0` 記回饋（不對味就重挑今天這段） |
| [english_notes.js](english_notes.js) | [english.yml](../.github/workflows/english.yml) | 替還沒整理的短聽力寫背景、三題英文聽力和 4 個用得到的說法（2026-12-24）：Gemini 聽影片，題目不給答案重新作答一次、說法切出那幾秒重聽一次，對得上才留 → 存回 `data/english/listen.json`，輪到那天進 `state/english.json` 的 `phrases`（〈英文〉複習的句子）；前 20 支是先整理好的。測試 `node tool/test_english_notes.js` |
| [must_know.js](must_know.js) | [english.yml](../.github/workflows/english.yml) | 〈總覽〉的「不得不知道」（2026-12-24）：供應鏈文章和短聽力各濃縮成一句結論、關鍵人物、關鍵數字、關鍵觀念，人名和數字要在原文找得到，再請另一個模型核對，對不上的那一項不放 → `data/must_know.json`。測試 `node tool/test_must_know.js` |
| [push_english.sh](push_english.sh) | [english.yml](../.github/workflows/english.yml) | 〈英文〉每一步做完就把 `state/english.json` 和片單推回 main，後面的步驟慢或失敗不影響今天這支 |
| [explainer/voice.py](explainer/voice.py)、[explainer/render.js](explainer/render.js)、[explainer/player.html](explainer/player.html)、[explainer/maps.js](explainer/maps.js) | [short.yml](../.github/workflows/short.yml)（由 short_video.py 呼叫） | 短影音 v6 動畫解說：voice.py 每場念一段旁白（Gemini，沿用 short_video 的快取與換模型）、算每句時間；render.js 用 playwright-core＋Chrome 把 player.html 一格一格截圖（畫面只由秒數決定）接上旁白；maps.js 用 world-atlas 國界算地圖。套件在 `explainer/package.json`（short.yml 只在 v6 時 `npm install`）。內容太高的場會自動縮小並提醒。見 [docs/shorts-v6.md](../docs/shorts-v6.md) |
| [short_images.py](short_images.py) | [short.yml](../.github/workflows/short.yml)（由 short_video.py 呼叫） | 短影音 v5 的照片：照 short.json 每一場的 image（file → 英文維基條目主圖 → 關鍵字搜尋，檔名要含關鍵字）到維基共享資源找自由授權的照片，下載、記作者與授權；找不到回傳 None（那一場改圖卡）。見 [docs/shorts.md](../docs/shorts.md)「v5 版型」 |
| [short_post.js](short_post.js) | [short.yml](../.github/workflows/short.yml) | 短影音發文：等 `fiveminute-shorts.pages.dev/DATE.mp4` 上線後貼到 Threads（影片）、Facebook（影片）、Instagram（Reels）、Telegram 中文頻道、YouTube Shorts（設定好才發）；開頭「早上五分鐘｜短影音｜M/D」用來判斷貼過沒。英文版（`issues/DATE/en`）貼 `DATE-en.mp4` 到同一組帳號和 Telegram 英文頻道，開頭「FiveMinute Daily | Short | Nov 23 (Mon)」。沿用每天圖片貼文的權杖。說明文字＝標題＋short.json 的 caption 短文＋標籤＋免責聲明＋刊頭（沒有 caption 用舊格式）；Facebook 不放連結，影片下面自動留言放落地頁 `/v/DATE/`（要 `pages_manage_engagement`，失敗只記備註），Threads 放在說明文字。`preview` 只印出貼文與留言 |
| [line_video.js](line_video.js) | send_mail.js；手動 `node tool/line_video.js DATE` 看會附哪一支 | LINE 每天中文卡片後面附前一天 Facebook 最多人看的中文短影音（只選主影片，用標題對上 views.json），做成一張影片卡，附「分享給親友」按鈕；影片和縮圖都打得開才附（2026-12-03） |
| [check_line.js](check_line.js) | [line-check.yml](../.github/workflows/line-check.yml)；`--json` 只看內容 | 用最新一期組出每天推的 LINE 訊息，送 LINE 的驗證 API 檢查格式；不發訊息、不算額度 |
| [youtube.js](youtube.js) | short_post.js；手動 `node tool/youtube.js setup <用戶端 ID> <密碼>` | YouTube Shorts：換權杖、讀頻道最近上傳（判斷貼過沒）、續傳式上傳；`setup` 一次性授權並把 `YOUTUBE_*` 寫進 repo secrets（[docs/youtube.md](../docs/youtube.md)） |
| [telegram.js](telegram.js) | send_mail.js、[telegram.yml](../.github/workflows/telegram.yml) | 把一期貼到 Telegram 頻道並置頂（中文、英文各一個頻道）；同一天已經貼過就跳過。見 [docs/telegram.md](../docs/telegram.md) |
| [health_notify.js](health_notify.js) | [health.yml](../.github/workflows/health.yml) | 值班助理的 Telegram 私訊（`notes/imitation/*.txt`＝每週模仿檢討的摘要，開頭「🎯 每週模仿檢討」，2026-12-02）：把 Claude 值班助理推上來的回報（`notes/assistant/*.txt`）私訊給使用者；`ACTION=chat-id` 找使用者的 chat id、`ACTION=test` 送測試私訊。見 [docs/admin.md](../docs/admin.md)〈值班助理〉 |
| [experiments.js](experiments.js) | [reach.yml](../.github/workflows/reach.yml) | 自動實驗（使用者 2026-12-05：研究完要自動改進；同一天閉環：照做率、追蹤護欄、上線 17 天驗收、沒過排改回原本、待測試用完私訊、成績單 kpi、贏了接著細修 refine，見 [docs/experiments.md](../docs/experiments.md)〈閉環〉）：每晚重算 `research/experiments.json` 每個實驗（同一天早上、傍晚兩支一 A 一 B，bootstrap 算 B 比 A 好的機率），夠把握就自動套用（`tool/explainer/hooks.json` 固定、或 `routine/short-logic.md` 加一條）並記修改紀錄、成長清單結案、私訊；排隊的自動開始，寫 `data/research/experiments-live.json`（assign 給寫稿 routine、即時數字給後台）。`hookFor` 給 short_video.py、learning.js 決定開頭版本。`--dry` 只印。見 [docs/experiments.md](../docs/experiments.md) |
| [logic_check.js](logic_check.js) | [research.yml](../.github/workflows/research.yml) | 每週重算出片邏輯（使用者 2026-12-05）：只用同類（`research/shorts-watchlist.json` 標 `peer`、90 秒內）。同類頻道的 Shorts 頁往前翻，YouTube 官方 API 查發片日、長度、觀看（沒有授權時改用播放器資料，被要求確認不是機器人就停），存 `data/research/shorts-archive.json`；用發片 7–35 天的影片重算 `research/logic-rules.json` 每一條的倍數（多變數迴歸＋bootstrap），和同類基準、我們自己的 FB 追蹤比，寫 `data/research/logic-check.json`（verdict、action、變熱的題材、警訊）。只出題不直接改（使用者 2026-12-05：「改成只排實驗」）：同類和我們自己的 FB 不一致的規則、連兩週變熱的題材，照 `test`／`topic_test` 排進 `research/experiments.json` 最前面，兩邊都同意的才標 soften／revise 給週報改。`--baseline-days 90` 重建基準、`--dry` 只印。見 [routine/short-logic.md](../routine/short-logic.md) 第七節、[docs/experiments.md](../docs/experiments.md) |

| [growth_rank.js](growth_rank.js) | 每週模仿檢討（使用者電腦上的 Claude 排程）、[admin_bundle.js](admin_bundle.js) | 起號成長排行（使用者 2026-12-05）：讀 `research/growth-watch.json`，算每個帳號每天增加的追蹤（兩次紀錄相隔 5 天以上用實測，不然用追蹤數 ÷ 開始發片天數估計），同類、起號不久的才排名，前 3 名是這週的學習對象。`node tool/growth_rank.js` 印排行、`--json` 印 JSON；後台〈研究〉〈起號成長排行〉 |
| [fetch_shorts.js](fetch_shorts.js) | [research.yml](../.github/workflows/research.yml) | 短影音研究員的資料：抓 `research/shorts-watchlist.json` 每個 YouTube 頻道最新的 Shorts 和觀看次數，算出比該頻道中位數好 2.5 倍以上的，附上我們自己最近 14 天的短影音數字，寫進 `data/research/shorts.json`；`--check` 只印不寫。見 [docs/shorts.md](../docs/shorts.md)〈短影音研究員〉 |
| [weekly_data.js](weekly_data.js) | [research.yml](../.github/workflows/research.yml) | 週一週報的資料：後台的訂閱、來源、曝光、網站造訪、評分、想追，加上 Threads／Facebook／Instagram 貼文底下的留言（只有文字，沒有讀者名字或帳號），寫進 `data/research/weekly.json`；`--print` 只印摘要。見 [docs/weekly.md](../docs/weekly.md) |
| [learning.js](learning.js) | [reach.yml](../.github/workflows/reach.yml) | 學習紀錄：`snapshot` 把每則貼文這次的觀看數記成「發出後第幾小時」的快照（`data/learning/views.json`）；`table` 整理成發出後 24 小時、3 天的觀看＋短影音特徵與中位數比較（`data/learning/table.json`）；`early` 每次抓完都記剛發出那幾次的讚、留言、分享、看完率（`data/learning/early.json`，2026-12-27）。見 [docs/learning.md](../docs/learning.md) |
| [auto_experiment.js](auto_experiment.js) | 週一週報 routine | 寫稿實驗自動開始：playbook 沒有測試中的規則、至少 5 支短影音有 24 小時觀看時，開始排隊中效果最高的寫稿計畫（寫錯的跳過）；結果寫進 `research/growth/auto.json` 給後台看。見 [docs/growth-system.md](../docs/growth-system.md) |
| [plan_action.js](plan_action.js) | [plan.yml](../.github/workflows/plan.yml)、週一週報 routine | 成長計畫的「開始執行」「不做／停止」「我做完了」，和成長研究用的 `close worked|no_effect|worse`（寫稿類一次只試一個；停止改回開始前的狀態；結束時改成採用或不採用）：改 `research/growth-plan.json` 那一項的狀態；寫稿類把規則寫進 `routine/playbook-shorts.md` 成測試中，網站類輸出要叫醒 Claude 的任務，你做類輸出步驟。見 [docs/growth-system.md](../docs/growth-system.md) |
| [fix_branch.js](fix_branch.js) | [fix.yml](../.github/workflows/fix.yml) | 值班助理的修法（`assistant/` 分支）：照白名單分成自動上線、等使用者按合併、不能用按鈕三類；合併前在合併後的版本跑全部檢查；合併、放棄、撤回（只撤回自己做的合併）；GitHub 權杖推的不會觸發部署，所以合併後自己觸發 docs.yml、需要時 site.yml、apps-script.yml、line-richmenu.yml。見 [docs/admin.md](../docs/admin.md)〈值班助理〉 |
| [approve_rule.js](approve_rule.js) | [approve.yml](../.github/workflows/approve.yml) | 一鍵同意：照 `data/learning/proposals.json` 的一條建議改 `routine/playbook-shorts.md` 那一條規則的狀態（和〈進行中的實驗〉），記進〈改動紀錄〉；狀態對不上、已處理過、找不到都不改。見 [docs/learning.md](../docs/learning.md)〈一鍵同意〉 |
| [traffic_alert.js](traffic_alert.js) | [reach.yml](../.github/workflows/reach.yml)（台北 12:07）、寫稿 routine、admin_bundle.js | 流量警示（2026-12-06）：`reach <REACH_OUT>` 看昨天的 2+8 有沒有起來（沒有一支破 3,000 次、合計不到 5,000 次），沒起來寫 notes/research/traffic-日期.txt 給 health_notify 私訊；`routine` 印給寫稿看的結論。見 docs/reach.md〈流量警示〉 |
| [viral_alert.js](viral_alert.js) | [reach.yml](../.github/workflows/reach.yml)（每次） | 爆量提醒（2026-12-26，成長清單 G-2026-12-25-1）：`reach <REACH_OUT>` 最近 3 天的 FB 中文影片第一次被 5,000 人以上看到，寫 notes/research/viral-日期.txt 給 health_notify 私訊去邀請按讚的人追蹤；提醒過的記在 data/viral_alert.json，同一支只提醒一次 |
| [sequel.js](sequel.js) | 寫稿 routine（6.6b）、check_short.js | 爆款續集（2026-12-07）：`routine` 印最近 2 天 FB 觸及破 5,000、還沒做續集的那支（原稿路徑、`self_review.sequel` 要寫的 of）；`validOf` 給 check_short 判斷 sequel 有沒有指到真的稿子。見 docs/reach.md〈爆款續集〉 |
| [admin_bundle.js](admin_bundle.js) | [site.yml](../.github/workflows/site.yml) | 值班助理 bot 選單的資料（2026-12-02 加 `imitation`：最新一份 `research/imitation/*.json`、之前幾次的結論、學習對象標準與清單，後台的卡片 2026-12-27 拿掉）：部署時把最新的週一週報（切成四段）、研究的特別成功短片、學習紀錄的進度、`routine/playbook-shorts.md` 的規則整理成 `_site/admin/data/bot.json`（在 Cloudflare Access 後面，`functions/telegram/webhook.js` 用 `env.ASSETS` 讀） |
| [quality.js](quality.js) | [admin_bundle.js](admin_bundle.js) | 後台〈影片品質〉、首頁〈昨天哪一支最好〉（2026-12-18）：只用 `data/learning/table.json` 我們自己的 FB 影片（12/02 起），算 5 個大部分（選題、第 1 場、聲音、畫面、發布時段）各組的精華觀看中位數、看完率、破 1,000 支數；12/19 起每支稿子第 1 場的 `self_review.open1` 對上它的精華 1；主影片和精華每天的看完率。`node tool/quality.js` 印摘要 |
| [researcher.js](researcher.js) | [admin_bundle.js](admin_bundle.js) | 後台〈研究員〉（2026-12-27）：用 `data/learning/early.json` 算 12/21 改發法前後有沒有變好、爆款占多少觀看和追蹤、三級分類和兩平台對照（2026-12-29）、爆之前看不看得出來，加上論文清單（[research/papers.json](../research/papers.json)）。只回報，不改寫稿和發片。見 [docs/learning.md](../docs/learning.md)〈研究員〉 |
| [quota.js](quota.js) | [admin_bundle.js](admin_bundle.js) | 後台〈設定 › 額度〉（2026-12-19）：Claude、Gemini 語音／文字、YouTube、Facebook、GitHub Actions、Gmail、Cloudflare、Apps Script 每天用多少、上限、用完的備案、目前；上限是 12/19 查的，變了改這個檔 |
| [../lib/line_card.mjs](../lib/line_card.mjs) | send_mail.js、LINE webhook | LINE 卡片版面（3 件事＋你追的更新數＋看我的全文＋下載 PDF） |
| [line_richmenu.py](line_richmenu.py) | [line-richmenu.yml](../.github/workflows/line-richmenu.yml) | 畫 LINE 圖文選單（2500×1686），同時輸出每格的位置 `richmenu.json` |
| [line_richmenu.js](line_richmenu.js) | line-richmenu.yml | 上傳圖文選單到 LINE、設成預設、刪掉舊的；每格按下去做什麼寫在 `ACTIONS`。見 [docs/line.md](../docs/line.md) |

## 網站

| 程式 | 誰執行 | 做什麼 |
|---|---|---|
| [build_site.js](build_site.js) | [site.yml](../.github/workflows/site.yml) | 每期做成靜態頁 `/issues/DATE/`（標題、摘要、分享圖、結構化資料、上一期／下一期、下載 PDF），另外產生 `latest.json`、`archive.json`、`sitemap.xml、news-sitemap.xml（Google 新聞，最近 2 天的期數）`、RSS 訂閱源 `rss.xml`、`en/rss.xml`（最近 30 期）、`404.html` 與英文的 `en/404.html`、`robots.txt` |
| [short_pages.js](short_pages.js) | build_site.js | 短影音落地頁 `/v/DATE/`、`/en/v/DATE/`（使用者 2026-11-27）：標題和影片一樣、旁白整理成文字、出處，訂閱框放在標題下面（和首頁同一個）；只用 `short.json`，noindex、不進 sitemap |
| [seo_pages.js](seo_pages.js) | build_site.js | 長青頁（讓 Google 搜尋得到）：名詞解釋 `/learn/`、`/learn/<slug>/`、節目頁 `/podcasts/`、`/podcasts/<slug>/` 、台積電 ADR 溢價 `/tsmc-adr/`（資料 `data/latest/adr-tsm.json`，不到 5 筆不做，超過 7 天沒更新會寫明）、新台幣匯率 `/usd-twd/`（`fx-twd.json`）與台股休市日 `/twse-holidays/`（`twse-holidays.json`，10 月起以明年為主），中英文各一份（英文在 `/en/` 底下）。名詞內容在 [content/glossary.json](../content/glossary.json)，有 `series` 的詞會放 `data/latest/` 的最新數字（附資料日，超過 100 天不放）並列出近期提到的日報；節目簡介在 [content/podcasts.json](../content/podcasts.json)，集數從各期 `sections.json` 的 podcasts 區塊收集（同一集只留最早那次，有沒查證說法的不放）。每頁有 canonical、hreflang、結構化資料，並寫進 `sitemap.xml` |
| [company_pages.js](company_pages.js) | seo_pages.js | 看懂公司 `/companies/`、`/companies/<slug>/`（中英文）：全球市值前 10 大公司的金流圖（營收來源 → 成本、費用、稅與淨利）、營收拆分柱狀圖（部門／產品／地區，含部門營業利益）、每季營收、資產負債與現金流、三個重點；`content/company_stories.json` 有資料的公司改成完整故事版（30 秒看懂、故事章節、圖表上方的對照句、護城河、風險、關鍵人物、每季看什麼、精選影片與書，影片按下播放才載入 YouTube，見 `site/index.html` 的 `.st-th`）。名單與文字在 `content/companies.json`，SEC 公司的數字在 `data/latest/companies.json`；拆分項目加總和總營收差超過 3% 的圖不顯示（建置紀錄會印出來） |
| [company_charts.js](company_charts.js) | company_pages.js | 看懂公司頁的圖（內嵌 SVG）：金流圖（文字是固定大小的 HTML，流帶是只橫向拉伸的 SVG，標籤依字數預留高度）、柱狀圖、每季直條圖、圓環圖與色塊清單；配色 `--c1`～`--c5`、`--c0`（灰）淺色深色各一組，經 dataviz 的 validate_palette.js 檢查過；前 5 項各一色，第 6 項起灰色或併成「其他」 |
| [build_pdf.js](build_pdf.js) | site.yml | 每期一份手機尺寸 PDF（120×213mm，Chrome 列印）：`/issues/DATE/fiveminute-DATE.pdf`，最近 60 期。本機用 `CHROME=Chrome 路徑` 指定瀏覽器 |
| [pdf_layout.js](pdf_layout.js) | build_pdf.js | PDF 專用版型：首頁＝今日主題＋3 件事＋市場數字（漲跌長條、每列資料日）；內頁每則標來源、發布日、「媒體報導・官方未證實」；同一事件的 Podcast 併在新聞下面（看 `sources.json` 的 `event`）。只排版、不改文字；解析不出來的區塊照原樣放，整份做不出來時 build_pdf.js 退回 Email 版面 |
| [social_card.js](social_card.js) | site.yml | 社群圖卡：每期 `/issues/DATE/social.png`（1080×1350，Facebook、Threads 貼文）與 `social-story.png`（1080×1920，TikTok、限時動態），最近 3 期。固定六層版面，三個版型依日期三天一循環；整體觀察取自 `sections.json` 的 `observation`。Chrome 截圖，本機用 `CHROME=Chrome 路徑`。`--brand <輸出.jpg>` 做 Instagram 的備用圖 `site/social-fallback.jpg`（不含日期） |
| [og_image.py](og_image.py) | site.yml | 每期的分享預覽圖 `/issues/DATE/og.png`（1200×630，Pillow＋思源黑體；本機用微軟正黑體） |

`build_site.js` 另外做：`404.html`（不存在的網址回 404）、`/about/`、`/privacy/`、`/method/` 各自的檔案與 canonical、只含公開欄位的 `latest.json`。單期網頁的內容由 `pdf_layout.js` 的 `webIssue()` 產生，和 PDF 同一套版面；做不出來就退回 Email 的版面。

## 內容檢查（routine 推送前）

| 程式 | 誰執行 | 做什麼 |
|---|---|---|
| [check_digest.js](check_digest.js) | routine（推送前一定要過） | `node tool/check_digest.js issues/DATE [--weekly]`。有 ERROR 就不准推 |
| [check_digest_en.js](check_digest_en.js) | routine（推英文版前一定要過） | `node tool/check_digest_en.js issues/DATE`：舊的單一英文版 `en/`，拿來和同一天的中文版比，區塊、則數、連結要一模一樣，內文不能留中文，市場表要用 `--en` 產生。`--region asia\|europe\|americas`：英文地區版 `en-<地區>/`，不比中文版，改查寫法（開頭問候、全信 350 字、三件事每件 25 字、句長、一句一個數字、禁用字、What it means for you、sources.json） |
| [en_edition.js](en_edition.js) | send_mail、build_site、build_pdf | 英文版在哪個資料夾：地區版 `en-asia`／`en-europe`／`en-americas`、舊的 `en`；網站與 PDF 的預設版（美洲 → en → 歐洲 → 亞洲）、地區版網址 `/en/issues/日期/<地區>/` |
| [check_admin.js](check_admin.js) | [site.yml](../.github/workflows/site.yml)（部署之後）、改後台後在自己電腦跑 | `--dark` 用深色模式看一次（2026-12-06）；`node tool/check_admin.js [網站資料夾] [--shots 截圖資料夾]`（2026-12-02）：用假資料（[fixtures/admin-api.json](fixtures/admin-api.json)，日期 `D-1` 跟著今天走）和真的 bot.json 打開 /admin 每一個分頁（電腦、手機寬度），抓程式錯誤、「打不開」、空白頁、畫面上出現 undefined／NaN、左右超出；有問題結束碼 1。後台加了新欄位就要補進假資料。要 playwright-core（tool/explainer 裡 npm install）和 Chrome |
| [check_experiments.js](check_experiments.js) | docs.yml（推上 main 時）、每晚 experiments.js 也檢查一次 | `node tool/check_experiments.js [檔案]`：`research/experiments.json` 每一筆結果都要標誰決定的（`formula` 公式判定、`rule` 規則自動拿掉、`user` 你決定），你決定的只能用 `node tool/experiments.js --decide E5 --winner B --quote "原話"` 寫（附原話和決定當下程式算的快照）；正在測的開始後改了 metric、天數也擋。手寫的結果結束碼 1 |
| [check_short.js](check_short.js) | routine（推 short.json 前一定要過）、short.yml | `node tool/check_short.js issues/DATE`（英文版 `issues/DATE/en`：100–140 個英文字、不能有中文字、固定的結尾兩句）：短影音稿的格式、長度（旁白 150–195 字）、AI 套路句、每個數字要在最近 7 天日報找得到或寫在 `derived`；貼文說明文字 caption、tags（2026-11-27：長度、問句結尾、沒有連結與 #，沒寫只提醒）；撞題（英文版和當天中文版同一件事、開場數字和前兩天一樣，2026-11-27；short.yml 複查帶 `--no-repeat` 不檢查）；`"style": "v6"`（2026-12-02）：5–8 場、每句 16 字內、全支 220–260 字（`"length": "15s"`＝15 秒版：2 場、38–50 字、不用請留言和請收藏，2026-12-05 自動實驗 E5）、每場要有出處和 1–3 個元素、至少一個 formula、地圖國名要在 `explainer/countries.json`，數字也可以在 `evidence`（打開過的網址＋事實）找到 |
| [digest-template.html](digest-template.html) | routine 照著寫 | 每個區塊的 HTML 版型（每則的結構、連結和按鈕的樣式） |

`check_digest.js` 擋下（ERROR）：

- 日期、主旨格式（`📬 ` 開頭；週日要有「本週精選」）
- 缺少區塊、各區塊和全部的則數不在範圍內
- 每則的標題連結、按鈕數量和樣式不對；連結不是 http(s)
- 標題放英文原文、用了不要用的寫法（「值得注意的是」「意味著」…）
- 同一個網址出現兩次、已經推薦過（`state/covered.json`）、沒記在 `sources.json`
- 3 件事不是 3 件或沒附「來源 →」；三件都是同一個事件（`summary.json` 的 `takeaway_events`）；行事曆少於 2 項
- 每區塊超過 3 則、全信超過 12 則；區塊沒有內容卻沒寫「沒有夠重要的新消息」那一行（沒有則數下限）
- `sources.json` 每則缺 `event`、`why`、`published`、`tier`；同一個事件放了兩則新聞或兩集 Podcast；新聞超過 2 天（週一 4 天）
- 轉述來源的摘要沒寫「據 X 報導」，或沒有第二個來源卻放進 3 件事
- 信裡出現「還沒查證」「未經證實」「網傳」這類沒查證到的說法
- 各區塊 HTML 超過 80KB（Gmail 約 102KB 會截斷）
- `episodes`、`topics` 格式不對

提醒（WARN，routine 也要修）：不懂財經的人可能看不懂的術語（FOMC、殖利率、非農、bp、EPS…）、標題太長、摘要太長、「對你的影響」太長或每則都用同一種說法、純文字版是空的、3 件事只有事實沒有「所以呢」、3 件事和前 3 天幾乎一樣、3 件事有兩件是同一個事件。

## 抓資料（給 routine 讀的快照）

| 程式 | 誰執行 | 做什麼 |
|---|---|---|
| [fetch_media.js](fetch_media.js) | [data.yml](../.github/workflows/data.yml) | 讀 `routine/sources.md` 的 Podcast RSS，抓最近的新集數 → `data/latest/media.json` |
| [headlines.js](headlines.js) | 每日排程（[routine/prompt.txt](../routine/prompt.txt)）、[data.yml](../.github/workflows/data.yml) | 印出日經亞洲、中央社財經的最新頭條（官方 RSS，只有標題），排程不用開首頁、不會跳「允許」；`--save` 存成 `data/latest/headlines.json` 當備援 |
| [fetch_adr.js](fetch_adr.js) | data.yml | 台積電 ADR 溢價：證交所 2330 收盤（官方）、Yahoo Finance 的 TSM 收盤（抓不到改用 Nasdaq）與美元兌新台幣，三個都有的交易日算一筆 → `data/latest/adr-tsm.json`（最多 500 筆，最近幾天每次覆寫）。數字超出合理範圍就略過那一天；失敗不影響其他資料 |
| [fetch_tw.js](fetch_tw.js) | data.yml | 新台幣匯率（Yahoo Finance：美元近 2 年日線，歐元、日圓、澳幣、加幣、英鎊、港幣、新加坡幣的最新、前一日與一年前）→ `data/latest/fx-twd.json`；台灣銀行澳幣歷史牌告 → `data/latest/aud-twd.json`；臺灣證券交易所今年與明年的開休市日期（中英文）→ `data/latest/twse-holidays.json`。兩份各自獨立，抓不到的保留上一次的檔案 |
| [fetch_moves.js](fetch_moves.js) | data.yml | 公司大動作雷達（2026-12-27）：上市櫃公司花大錢的決定（每日重大訊息）和營收大增的公司，證交所、櫃買中心 OpenAPI，免費不用金鑰；存 `data/latest/tw-moves.json`，傍晚獨立短片每天挑 1 支。`--dry` 只印不存。測試 [test_moves.js](test_moves.js)（docs.yml） |
| [topic_gate.js](topic_gate.js) | [check_short.js](check_short.js) | 短片選題的硬性檢查（2026-12-30）：錢包換算（6 支都查）、一天 2 支嚴格的三關（名單 [research/known-companies.json](../research/known-companies.json)，`on` 是 true 才擋，2026-12-30 打開）。`node tool/topic_gate.js DATE` 列出那天可以做的公司。錢包換算要先換題目補滿 6 支，寫了 `drop_tried`（換過的 3 個題目）才能用 `--drop-bad` 只拿掉那一支；嚴格的不夠寫 `strict_short`，`SOLO_DROP` 傳給 `explainer/clips.py` |
| [link_report.js](link_report.js) | 手動 | 傍晚獨立短片「世界 × 台灣」（稿子有 `link`）和其他短片的 FB 成績對照（2026-12-27 起），另列用公司大動作雷達的；`node tool/link_report.js [起始日]`。測試 [test_link.js](test_link.js)（docs.yml） |
| [twse_close.js](twse_close.js) | routine（傍晚那支，交易日） | `node tool/twse_close.js DATE [--out issues/DATE/b/twse.json]`（2026-12-05，「今日台股收盤」系列）：臺灣證券交易所官方 JSON 抓加權指數收盤、盤中最高最低（盤中反轉）、漲跌家數、類股漲跌最多、0050／0056／00878／台積電一張多或少多少元，印出可以直接貼進 short.json 的 evidence、derived；沒開盤 exit 2、抓不到 exit 1 |
| [fetch_companies.js](fetch_companies.js) | data.yml | 看懂公司頁的數字：讀 SEC 的 submissions 找各公司最新 10-Q／10-K（跟上次同一份就跳過），從申報文件的 inline XBRL 讀這一期與去年同期的損益、期末資產負債、現金流與營收拆分，從 companyfacts 算最近 8 季營收與淨利，寫到 `data/latest/companies.json`。只處理 `content/companies.json` 裡 `source` 為 `sec` 的公司；抓不到的沿用上次資料；設定的拆分項目這期找不到會印 warning |
| [indexnow.js](indexnow.js) | site.yml | 部署後通知 Bing、Yahoo 等搜尋引擎有網頁更新（IndexNow；Google 不參加）：最新 2 期、首頁與每天會變的長青頁。金鑰檔是 `site/<金鑰>.txt`（公開的，不是密碼）；失敗不影響部署 |
| [fetch_follow.js](fetch_follow.js) | data.yml | 依 `site/menu.json` 抓讀者追蹤的 Podcast、YouTube 頻道、NBA 球隊的新東西 → `data/latest/follow.json`、`state/follow_seen.json` |
| [fetch_data.js](fetch_data.js) | data.yml | 照 `data-series.json` 抓 FRED、SEC EDGAR 官方數據 → `data/latest/` |
| [data.js](data.js) | routine | 讀 FRED／SEC（雲端連不到時自動改讀快照）：`node tool/data.js fred DGS10 --from 2025-01-01` |
| [markets_table.js](markets_table.js) | routine | 產生「市場數字」表 HTML（漲跌箭頭、紅漲綠跌）：`DATA_OFFLINE=1 node tool/markets_table.js`，週日加 `--week` |
| [refresh_markets.js](refresh_markets.js) | markets.yml、send_mail | 英文地區版的市場表換成 Yahoo Finance 的最新數字：`node tool/refresh_markets.js issues/DATE`（只換還不是 Yahoo 的，`--all` 全部重抓）。雲端排程連不到 Yahoo（2026-11-25 實測），所以由 GitHub Actions 換 |
| [markets_world.js](markets_world.js) | routine（英文地區版） | 英文地區版的市場表：`node tool/markets_world.js --region asia\|europe\|americas`（週日加 `--week`）。Yahoo Finance 當天收盤或盤中，每版 8 列、依市場分組、綠漲紅跌；一半以上抓不到就失敗（改用 `markets_table.js --en`） |
| [data-series.json](data-series.json) | fetch_data.js | 要抓哪些 FRED 系列和 SEC 公司 |

## 文件與 API 檢查

| 程式 | 誰執行 | 做什麼 |
|---|---|---|
| [check_docs.js](check_docs.js) | [docs.yml](../.github/workflows/docs.yml)（推上 main 後）、改文件或 API 時手動 | 文件對程式碼：`Code.gs` 的每個 `api` 與參數、試算表欄位與分頁、`functions/` 每個檔案、後台路徑、`tool/` 每支程式、每個 Action 都有寫進文件；品質準則編號連續；所有 `.md` 的相對連結點得到。不連網路 |
| [pre_push.js](pre_push.js) | git pre-push hook（[.githooks/pre-push](../.githooks/pre-push)，每個 clone 先跑一次 `git config core.hooksPath .githooks`）、手動 `--all` | 推上去之前先跑 [docs.yml](../.github/workflows/docs.yml) 的離線檢查（文件對程式碼、實驗結果、程式語法、工作流程格式、所有離線測試；清單直接從 docs.yml 讀），沒過就不推。這次推的檔案都不在 docs.yml 的 `paths` 裡（例如只推 `issues/`）就直接放行。不連網路；`git push --no-verify` 跳過 |
| [check_api.js](check_api.js) | docs.yml（每週一）、手動 | 文件對線上：對正式站做 58 項不改資料、不寄信的呼叫，確認 [docs/api.md](../docs/api.md) 寫的回應欄位、錯誤訊息、權限與狀態碼是真的。`--verbose` 印出每個回應 |
| [check_layout.js](check_layout.js) | 手動（改網站畫面後、上線前；需要 `playwright-core` 與 WebKit，裝法寫在檔案開頭） | 全站版面檢查：86 個頁面狀態（首頁、設定頁各種訂閱狀態、登入、每一期、名詞解釋、404，中英文）× 手機到桌機寬度 × 深色／淺色 × WebKit 與 Chrome；抓文字重疊、對比不足、超出畫面、短連結拆行、程式錯誤。Apps Script 用假資料，不碰線上；截圖與 `summary.txt` 放在 `layout-report/`（不進版控）。有嚴重問題時結束碼 1 |

## 測試

| 程式 | 做什麼 |
|---|---|
| [test_code_gs.js](test_code_gs.js) | `node tool/test_code_gs.js`：用假的試算表載入 `apps-script/Code.gs`，驗證 LINE 訂閱、綁定、取消、設定頁等流程，不碰真的資料（試算表現在 12 欄，含 `line_name`、`line_pic`） |
| [test_health.mjs](test_health.mjs) | `node tool/test_health.mjs`：值班助理（`functions/health/tick.js`）的情境測試，假的 Apps Script、GitHub、Telegram、Claude，不連網路：全部正常不出聲、補寄→沒好交給 Claude→恢復、社群各平台重發、英文版沒推上、網站部署重來一次、短影音重跑、寄信還在跑不補寄、dry、每天的總結、讀不到資料、記憶不會一直長大 |
| [test_experiments.js](test_experiments.js) | `node tool/test_experiments.js`：自動實驗的測試（排班、3 秒留存、bootstrap 找得回已知的差、自動決定與套用、分不出來留原本、寫稿沒照排的不算、觀察型不自動改、下一個自動開始），不連網路 |

| [test_growth_rank.js](test_growth_rank.js) | `node tool/test_growth_rank.js`：起號成長排行的測試（實測與估計、相隔不到 5 天改用估計、老帳號和不同類不排名、我們只當對照、35 天前的紀錄不算、正式名單每筆都有出處） |
| [test_logic_check.js](test_logic_check.js) | `node tool/test_logic_check.js`：每週重算出片邏輯的測試（存檔、同類篩選、迴歸找得回已知倍數、判斷與改規則的條件、同一週重跑、該改沒改的警告、被擋就停、翻頁解析），不連網路 |
| [test_social_log.js](test_social_log.js) | `node tool/test_social_log.js`：社群紀錄連不上 Apps Script 時每次最多等設定的秒數、連續 2 次就跳過，用本機假伺服器 |
| [test_learning.js](test_learning.js) | `node tool/test_learning.js`：學習紀錄的測試（內插、6 小時內不重複記、沒有發出時間的預設、對上短影音與標籤、中位數比較、60 天清掉），不連網路 |
| [test_researcher.js](test_researcher.js) | `node tool/test_researcher.js`：後台〈研究員〉的計算（不到 5 支不下結論、哪些影片不能拿來比、改發法前後怎麼比、分級邊界、兩平台對照不把整天一起好當成題目的功勞），不連網路 |
| [test_twse_close.js](test_twse_close.js) | `node tool/test_twse_close.js`：今日台股收盤的計算（用 `fixtures/twse-2026-12-04.json` 真實回應：收盤、盤中反轉、漲跌家數用股票欄、類股、一張 0050 少 2,800 元、週六回 null），不連網路 |
| [test_traffic_alert.js](test_traffic_alert.js) | `node tool/test_traffic_alert.js`：流量警示的門檻、原因判斷、私訊稿和寫稿 routine 看到的字（docs.yml） |
| [test_viral_alert.js](test_viral_alert.js) | `node tool/test_viral_alert.js`：爆量提醒挑哪幾支、同一支只提醒一次、私訊稿（docs.yml） |
| [test_flow_page.js](test_flow_page.js) | 後台〈出片流程〉頁的數字（`FLOW_N`）和 `check_short.js`、`short_video.py`、`Code.gs` 一樣；獨立短片的叫法、停發平台判斷 |
| [test_strategy.js](test_strategy.js) | 後台〈策略〉的內容（`research/strategy.json`）：每段時期日期接得起來、規則和 `check_short.js` 一致、成績算得出來（docs.yml） |
| [test_topic_gate.js](test_topic_gate.js) | `node tool/test_topic_gate.js`：錢包換算要擋和不能擋的句子、三關、只拿掉一支，不連網路 |
| [test_solo_order.py](test_solo_order.py) | 獨立短片的順序（`explainer/clips.py` `solo_order`）：有 `link` 的都會發、時段每天輪流、舊稿照舊（`test_clips.js` 會一起跑，docs.yml） |
| [test_sequel.js](test_sequel.js) | `node tool/test_sequel.js`：續集的門檻、同一支稿子只算一次、做過不再做、sequel 要指到真的稿子（docs.yml） |
| [test_topics.js](test_topics.js) | `node tool/test_topics.js`：後台〈選題〉的資料（`admin_bundle.js` `topics()`）：補標的題目類型、只看最近 21 天、結尾 datecard 的日子（docs.yml） |
| [test_plan.js](test_plan.js) | `node tool/test_plan.js`：成長計畫的測試（寫稿用現有規則、一次只試一個、停止改回去、新增規則、結束改成採用或不採用、自動開始的條件與排序、寫錯的跳過、網站、你做、不做、我做完了、規則不存在、編號與狀態不對），用暫存的計畫和 playbook，不連網路 |
| [test_approve.js](test_approve.js) | `node tool/test_approve.js`：一鍵同意的測試（同意、不要、再按一次、狀態對不上、規則不存在、格式不對、測試中改走），用真的 playbook 複製一份，不連網路 |
| [test_fix.js](test_fix.js) | `node tool/test_fix.js`：值班助理修法的測試：分類規則、按鈕資料，並在暫存資料夾建假的 GitHub 實際走一次自動上線、撤回、等你決定、不要、交給 Claude、不能用按鈕、檢查沒過，不連網路 |
| [test_assistant_chat.mjs](test_assistant_chat.mjs) | `node tool/test_assistant_chat.mjs`：Telegram AI 助理（`lib/assistant_chat.mjs`）的測試：遮個資、純文字、確認按鈕、自己查資料、提議動作、交給 Claude、額度用完換模型、失敗處理，用假的 Gemini，不連網路 |
| [test_bot_views.mjs](test_bot_views.mjs) | `node tool/test_bot_views.mjs`：bot 選單（`lib/bot_views.mjs`）的測試：每個按鈕、指令對到頁面，數據統計、短影音成效、研究分析、讀者留言、學習進度、最新週報的內容，不連網路 |

## 舊版（v1–v6 的 PDF 報告，保留給舊期）

`make_pdf.js`、`check_issue.js`、`charts.js`、`issue-template*.html`、`pdf*.css`。現在每天的內容不再用這些，說明見 [docs/v6-README.md](../docs/v6-README.md) 和 [routine/README.md](../routine/README.md) 的舊版段落。
