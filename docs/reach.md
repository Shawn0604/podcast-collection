# 曝光數字（後台「曝光」分頁）

← 回到 [總覽](../README.md)

使用者 2026-11-26：「可能要開始思考曝光的數量了……也要放到後台數據裡面」。每天自動抓一次各平台的觀看次數和追蹤人數，放在後台「曝光」分頁，和新訂閱放在一起看，才知道發文、分享、廣告這些做法有沒有用。

| 檔案 | 做什麼 |
|---|---|
| [tool/reach.js](../tool/reach.js) | 抓數字，寫進 Apps Script（`reachLog`） |
| [.github/workflows/reach.yml](../.github/workflows/reach.yml) | 每天台北 06:07、12:07、18:07、23:30 各跑一次（GitHub 實際常晚 4–7 小時；06:07 是 2026-12-27 加的，抓早上那幾支剛發出時的讚、留言、分享，每次都記進 `data/learning/early.json`；中間兩次 2026-12-04 加，讓後台〈發文時間表〉白天就看得到觀看；學習紀錄的快照只在 23:30 那次和手動時記，因為快照 6 小時內只記一次）；也可以手動跑（勾 `dry` 只印出數字，不寫） |
| [apps-script/Code.gs](../apps-script/Code.gs) | `reachLog`（寫）、`adminReach`（後台讀）；試算表「曝光紀錄」 |
| [functions/admin/api/[[path]].js](../functions/admin/api/%5B%5Bpath%5D%5D.js) | `GET /admin/api/reach`：轉給 `adminReach`。只有數字、沒有讀者資料，所有後台角色都能看 |
| [site/admin/index.html](../site/admin/index.html) | 「曝光」分頁（`renderReach`） |

## 哪些平台、抓什麼

分三個階段接上。第一階段不用開任何權限；第二階段（Meta 的讀取權限）、第三階段（Cloudflare 讀數字的權杖）使用者都在 2026-11-26 晚上做好，當天接上。

2026-12-30 起停發的平台（[rules.js](../site/admin/rules.js) 的 `SOCIAL_STOP`：Telegram 頻道、Threads、Instagram）不再抓，`adminReach` 也不給（Code.gs 的 `REACH_OFF`，測試會檢查兩邊一樣）；舊的紀錄留在試算表。下面這幾列是恢復時用的。

| 平台 | 抓什麼 | 從哪裡抓 | 狀態 |
|---|---|---|---|
| Telegram 中文頻道、英文頻道 | 每則貼文的觀看數、頻道人數 | 頻道的公開網頁 `https://t.me/s/<頻道>`（不用權杖；一頁 20 則，往前翻到 14 天前，最多 5 頁） | ✅ 第一階段（2026-11-26） |
| LINE 官方帳號 | 好友數（加過好友的累計次數 `followers` 減掉封鎖中的 `blocks`）、那天送出的訊息則數 | `GET /v2/bot/insight/followers`、`GET /v2/bot/insight/message/delivery`（現有的 `LINE_CHANNEL_ACCESS_TOKEN`；LINE 約一天後才算好，抓最近 7 天） | ✅ 第一階段 |
| Threads | 每則貼文的觀看（另記按讚、回覆、轉發、引用、分享）、追蹤人數 | `GET /v1.0/me/threads`（最近 14 天）→ 每則 `/{id}/insights?metric=views,likes,replies,reposts,quotes,shares`；`/me/threads_insights?metric=followers_count`。權杖同發文（`threads.js loadToken`），要有 `threads_manage_insights` | ✅ 第二階段（2026-11-26） |
| Facebook 粉專 | 每則貼文和短影音（Reels）的觀看數、粉專追蹤者 | `/{粉專}/published_posts`（最近 14 天）→ 每則 `/{id}/insights?metric=post_media_view`（Meta 2025-11 起用 views 取代 impressions；拿不到才試舊的 `post_impressions`）；`/{粉專}?fields=followers_count`。粉專權杖同發文（`facebook.js loadPage`），要有 `read_insights` | ✅ 第二階段 |
| Facebook 粉專「早晨日報」（2026-12-30） | 每支供應鏈動畫的觀看數、粉專追蹤者 | 同上，權杖用早晨日報自己的（`state/morning_token.enc`）；`platform` 是 `facebook-morning`、`type` 是 `supply`。後台回傳在 `reach.morning`，不混進早上五分鐘的 `posts`，也不進學習紀錄（內容和受眾不同，混在一起會學錯） | ✅ 12/30 起，第一次就讀得到 |
| YouTube 頻道「早晨日報」（2026-12-30） | 每支動畫的觀看數、頻道訂閱人數 | 同早上五分鐘的 YouTube，權杖是 `state/morning_youtube.enc`；`platform` 是 `youtube-morning`，後台回傳在 `reach.morning.yt`，一樣不混進早上五分鐘、不進學習紀錄 | 授權以後開始 |
| Instagram | 每則貼文和 Reels 的觀看數（另記觸及人數）、追蹤人數 | `/{IG 帳號}/media` → 每則 `/{id}/insights?metric=views,reach`；`/{IG 帳號}?fields=followers_count`。同粉專權杖，要有 `instagram_manage_insights` | ✅ 第二階段 |
| YouTube（2026-12-02） | 每支 Shorts 的觀看數（另記按讚、留言）、頻道訂閱人數 | 權杖沿用發片的 `YOUTUBE_*`（[youtube.md](youtube.md)）：`channels?mine=true`（訂閱人數、上傳清單）→ `playlistItems`（最近 14 天）→ `videos?part=statistics`。每次約 3 單位額度（每天 10,000） |
| 網站 | 每天的造訪次數與瀏覽頁數、最近 14 天最多人看的頁面、訪客從哪個網站連過來 | Cloudflare Web Analytics（2026-11-15 起就在統計，隱私權頁也寫了；見品質準則第 34 條）的 GraphQL `rumPageloadEventsAdaptiveGroups`（`count`＝瀏覽、`sum.visits`＝造訪；依小時分組再換成台北日期；不算 `/admin`；站內換頁、後台登入不算來源）。權杖 `CF_ANALYTICS_TOKEN`（只有「帳戶分析：讀取」）＋ `CLOUDFLARE_ACCOUNT_ID`。**數字是 Cloudflare 抽樣估算**，多半是 10 的倍數 | ✅ 第三階段（2026-11-26） |

**短影音留存**（2026-12-02，使用者：先專注短影音、解決曝光太低）：寫在每則短影音的 `extra`，後台〈曝光〉的「短影音留不留得住人」和「全部貼文」的「平均看」欄、學習循環都用它。

| 平台 | 抓什麼 | 來源 |
|---|---|---|
| Facebook Reels | `avg_s` 一次播放平均看幾秒、`len_s` 影片長度、`pct` 看完 %、`plays` 播放次數 | 貼文附件的影片 id → `/{影片}/video_insights?metric=blue_reels_play_count,post_video_avg_time_watched`（毫秒）、`/{影片}?fields=length`；不是 Reels 的改用 `total_video_avg_time_watched` |
| Instagram Reels | `avg_s`、`skip3` 前 3 秒滑走 % | `/{貼文}/insights?metric=ig_reels_avg_watch_time,reels_skip_rate`（文件沒寫單位，超過 600 當毫秒；`reels_skip_rate` 官方標示估算、開發中，抓不到就只記秒數）。IG 不給影片長度，所以沒有 `pct` |
| YouTube Shorts | `avg_s`、`len_s`、`pct` | YouTube Analytics `reports?ids=channel==MINE&metrics=averageViewDuration,averageViewPercentage&dimensions=video`（晚 1–2 天）；權杖要有 `yt-analytics.readonly`，2026-12-02 第一次授權沒有這個範圍，讀不到就略過（重跑 `node tool/youtube.js setup` 補上） |
| Threads、Telegram | 沒有觀看時間 | — |

**Facebook 觸及、互動、觀眾輪廓**（2026-12-03，使用者：FB 後台的數據蠻有參考意義的，你可以抓出來嗎）：先用一支只讀的探測程式在分支上實測（Graph API v27.0、粉專權杖），能拿到的才接進來。

| 存在哪 | 欄位 | 來源 |
|---|---|---|
| 每則 FB 貼文的 `extra` | `reach` 看到的人（不重複）、`link` 連結點擊、`likes`、`cm` 留言、`sh` 分享 | `/{貼文}/insights?metric=post_media_view,post_total_media_view_unique,post_clicks_by_type,post_activity_by_action_type`（和觀看數同一次呼叫；拿不到就退回原本只拿觀看數） |
| FB 短影音的 `extra` | `replays` 重播次數、`follows` 看了這支影片後追蹤粉專的人、`ret` 留存曲線：每個點還剩幾 % 的人（陣列；實測短影片約一秒一點，例：10 秒 13 個點、13.7 秒 17 個點；68.6 秒的影片是 41 個點平均分在影片長度上，要配 `len_s` 換算成秒） | `/{影片}/video_insights?metric=fb_reels_replay_count,post_video_followers,post_video_retention_graph`（另一次呼叫，拿不到不影響觀看秒數） |
| FB 短影音的 `extra` | `male` 男性 %（不含沒填性別）、`o55` 55 歲以上 %、`abroad` 台灣以外 % | 同一次貼文 insights 加 `post_video_view_time_by_age_bucket_and_gender,post_video_view_time_by_region_id,post_video_view_time_by_country_id` |
| 一列 `kind: fbaud`（item＝抓的那天） | 最近 14 天每支 FB 短影音加總：`g` 性別 %、`age` 七個年齡層 %、`region` 前 8 個地區 %（台灣縣市寫中文）、`abroad` 台灣以外 %、`country` 台灣以外前 8 國 %（占全部的 %）、`n` 幾支、`hours` 總觀看小時 | 同上三個指標加總 |
| 一列 `kind: ytaud`（2026-12-30） | YouTube 頻道最近 28 天的觀眾：`age`、`g`（`viewerPercentage`）、`abroad`、`country`（觀看次數）、`subs` 訂閱者占觀看時間 %；人太少時 YouTube 不給年齡性別，`age`、`g` 是 null | YouTube Analytics `reports`，`dimensions=ageGroup,gender`、`country`、`subscribedStatus`。早晨日報的兩種觀眾放在 `morning.fbaud`、`morning.yt.ytaud` |

實測結果與限制：
- 年齡性別、地區、國家**只能從貼文拿**（`/{貼文}/insights`）；從影片拿（`/{影片}/video_insights`）回 `unknown error`。三個都是**觀看時間**的分布（年齡性別、地區是毫秒，國家是分鐘），所以只看比例，不是人數；FB 後台畫面是「看 3 秒以上的次數」，比例接近但數字不同
- 粉專層級的人口統計（`page_fans_country`、`page_fans_gender_age`、`page_impressions_by_age_gender_unique`）Meta 已經停用；`page_follows_country`、`page_follows_city` 回空的
- `page_media_view` 等粉專每日指標沒有算進 Reels 的播放（12/02 精華 3 萬次觀看，那天粉專的數字只有幾百），所以不用
- 12/02 精華 1（13.7 秒）：觀看 29,905＝第一次播放 18,610＋重播 11,295；看到的人 18,646；帶來 51 個追蹤；連結點擊 3；男性 90%、55 歲以上 70%、台灣以外約 9%

**後台〈影片〉用的欄位**（2026-12-03，使用者：參考 FB 後台，要知道每支影片成功了沒、曝光度）：

| 存在哪 | 欄位 | 來源 |
|---|---|---|
| 每則貼文的 `extra` | `t` 發出時間（台北 `HH:MM`），週曆排先後 | 各平台貼文的發出時間（`stamp()`，寫進試算表前補上；試算表沒有發出時間這一欄） |
| FB、IG、YouTube 短影音的 `extra` | `thumb` 縮圖網址（只收 https） | FB：`/{影片}?fields=length,picture`（拿不到縮圖就只拿長度）；IG：貼文列表加 `thumbnail_url`；YouTube：`https://i.ytimg.com/vi/{id}/hqdefault.jpg` |

Facebook、Instagram 的縮圖網址過幾天會失效，每晚只重抓最近 14 天，所以更早的影片後台改用下一個平台的縮圖，都打不開就用標題做一張。

試算表 `extra` 欄最多 3,000 字（2026-12-03 從 300 放寬到 1,500，放得下留存曲線和觀眾輪廓；同一天加縮圖網址再放寬到 3,000）。

**不做的**：

- **LINE 每則訊息的開啟次數**：API 有，但未滿 20 人時一律不給數字（保護隱私），現在的好友數用不到。
- **Threads、Instagram 的按讚、觸及**：先存在 `extra`，後台還沒顯示（現在幾乎都是 0）。
- **Email 開信率**：Apple 信箱會自動「開信」，數字不準；而且隱私權頁沒有寫要看開信（品質準則第 34 條）。寄出、送達已經在〈每日紀錄〉。

## 第一次的數字（2026-11-26，最近 14 天）

- **短影音每則平均 372 次，圖文每則平均 10 次**。Facebook 短影音每則平均約 1,400 次（11/22 那支 8,490 次），Instagram 短影音約 78 次；Threads 反而是圖文比較多人看（每則約 37 次，短影音約 8 次）；Telegram 每則 1–2 次。
- 追蹤人數：Facebook 35、Instagram 3、Threads 2、Telegram 各 2、LINE 3。
- 網站最近 7 天約 560 次造訪（瀏覽約 660 頁，不含後台）；最近 14 天的來源：直接開啟約 500、Facebook 約 190、Instagram、Threads、Google 各約 10。同一段時間新訂閱 10 位。

## 怎麼算

- **觀看數算在發文那天**。發文後幾天數字還會增加，所以每天都重抓最近 14 天的貼文，同一則用同一個 key 蓋掉舊的數字。
- **追蹤人數**：Telegram 是頻道人數，每天記一筆（Telegram 不給過去的數字，從 2026-11-26 開始累積）；LINE 是好友數減掉封鎖，每天一筆。
- **比 7 天前**：拿最新一筆和 7 天前（或更早最接近的一天）比；累積不滿 7 天顯示「—」。
- **從曝光到訂閱**：最近 7 天社群貼文觀看 → 網站訪客（第三階段才有）→ 最近 7 天新訂閱（同〈訂閱人數〉的「最近 7 天加入」）。
- 長條圖有一天比第二高的一天多 3 倍以上時，那一條截斷顯示，上面寫實際數字（不然其他天都看不見）。
- 置頂通知那種系統訊息沒有觀看數，不算。標題用貼文的第二行（第一行是刊頭，日期和類型另外有欄位），超過 120 字截斷。

## 出錯時

- 一個平台抓不到，只寫一筆那天的 `status`（失敗和原因），其他平台照寫；後台「曝光」最上面會出現「上次有平台沒抓到」。
- 每個平台都抓不到（例如 Apps Script 寫不進去）才讓 Action 失敗，GitHub 會寄失敗通知。
- Telegram 的公開網頁改版、或頻道改成私人時，會寫「網頁上找不到貼文也找不到人數」。這時要改 `parseTelegram`；本機 `node tool/reach.js --dry` 可以直接看抓到什麼（不用金鑰）。
- 不急：GitHub 排程常晚幾小時，晚一點跑也一樣，因為每次都重抓最近 14 天。
- 想馬上看最新的：後台「曝光」最上面按「現在重新抓」（觸發 reach.yml，約 1–2 分鐘，好了自動換上；見 [admin.md](admin.md)〈更新於〉）。

## 試算表「曝光紀錄」

一列一個 `key`（平台|種類|項目），再寫一次同一個 key 就是更新。

| 欄位 | 內容 |
|---|---|
| `key` | 平台、種類、項目用 `\|` 連起來，例如 `telegram-zh\|post\|24` |
| `date` | 發文日（貼文）或那一天（人數、送出則數、狀態），台北日期 |
| `platform` | `telegram-zh`、`telegram-en`、`line`；之後 `threads`、`facebook`、`instagram`、`site`；2026-12-02 加 `youtube` |
| `kind` | `post`（一則貼文）、`audience`（那天的追蹤人數）、`delivered`（那天送出的訊息則數）、`status`（那天最後一次抓的結果）；網站：`visits`（那天的造訪次數，`extra.views`＝瀏覽頁數）、`page`（最近 14 天某一頁的瀏覽次數）、`ref`（最近 14 天從某個網站連過來的造訪次數）。`page`、`ref` 每天整批重算，後台只看最近一次那批 |
| `item` | 貼文編號；`page` 是路徑、`ref` 是網站（換成英數字）；其他種類是日期 |
| `title` | 貼文標題；`page` 是路徑、`ref` 是來源網站（空白＝直接開啟）；`status` 失敗時是原因 |
| `url` | 貼文網址 |
| `type` | `post`（圖文）、`video`（短影音） |
| `value` | 觀看數、人數或則數；`status` 是 1（成功）或 0（失敗） |
| `extra` | JSON，例如 LINE 的 `{ followers, blocks }` |
| `updated` | 最後寫入時間 |

## 第二階段：開 Meta 的讀取權限（2026-11-26 完成）

使用者照下面做完後，Actions → facebook → `setup`（權杖的權限：`read_insights`、`instagram_manage_insights` 都 granted），並刪掉 `state/threads_token.enc` 改用新的 secret `THREADS_TOKEN`。以後權杖失效要重做時照這裡：

1. **Threads**：[Meta for Developers](https://developers.facebook.com/apps/) → FiveMinute Daily → 使用案例「存取 Threads API」→ 自訂 → 權限加上 `threads_manage_insights`。再到同一頁的用戶權杖產生器產生新權杖，更新 GitHub secret `THREADS_TOKEN`，並刪掉 `state/threads_token.enc`（它會蓋過 secret，見 [threads.md](threads.md)）。
2. **Facebook、Instagram**：同一個應用程式 → 圖形 API 測試工具，權限勾原本那 5 個（見 [instagram.md](instagram.md)）再加 `read_insights`、`instagram_manage_insights`，產生權杖，更新 secret `FB_USER_TOKEN`，然後 Actions → facebook → `setup`。

**權限是整個應用程式共用的**：替別的粉專授權時少勾，主粉專也會一起失去。2026-12-19 設定「早晨日報」時 6 項沒給，主粉專的觀看數、IG 數字、訂閱留言就停了（12/24 才找到原因）。要重做時照上面第 2 步，並加上 `pages_manage_engagement`、`pages_read_user_content`，共 9 項全部勾選。追蹤人數不用 `read_insights`，2026-12-24 起觀看數抓不到也照寫。

應用程式不需要送審：開發模式下，應用程式可以讀自己帳號的數字。

## 第三階段：網站訪客（2026-11-26 完成）

網站流量統計 2026-11-15 就開了（Cloudflare Web Analytics，不放 Cookie，隱私權頁已寫），數字一直都在 Cloudflare 後台，只是後台讀不到。不用改網站，也不用改隱私權頁，只要一個讀數字的權杖：

1. Cloudflare → 我的設定檔 → API 權杖 → 建立權杖 → 自訂：權限只要「帳戶 → 帳戶分析 → 讀取」（Account Analytics: Read），存成 GitHub secret `CF_ANALYTICS_TOKEN`。
2. 現有的 `CLOUDFLARE_API_TOKEN` 只有 Pages 編輯權限，不要拿它加權限（部署用的權杖權限越少越好）。

## 流量警示（2026-12-06）

使用者：「如果兩篇影片的流量都很差，就應該要有警覺才對」「就是 2+8 的流量都很差的時候」。`tool/traffic_alert.js`（測試 `tool/test_traffic_alert.js`）：

- **沒起來＝**這天（台北的發文日）的全部影片（12/21 起是早上 1 支＋短片 5 支，12/29 起短片 6 支），FB 沒有一支破 3,000 次，而且加起來不到 5,000 次。依據：12/2、12/3 起來的幾支 9,000–45,600 次；12/4、12/5 最高 1,032、1,186 次。置頂的自我介紹片這類不是那天稿子的影片不算
- **私訊：**reach.yml 台北 12:07 那次（和手動跑）看昨天，沒起來就寫 `notes/research/traffic-日期.txt`（不推回 repo）、`health_notify.js` 私訊「📉 流量警示」：合計、最高那支、上一次起來是哪天、兩支的題目和類型、看起來的原因（精華每支看到的人大多不到 100 位＝FB 沒推；精華看完中位數不到 65%＝推了但滑走）、接下來怎麼做
- **後台：**〈選題〉最上面紅框，連幾天沒起來也寫
- **自己換方向**（使用者 2026-12-06：「如果有警告我覺得你也需要自己去換方向」）：每天的成長迭代（台北 11:00，週一除外）`routine/growth-daily-prompt.txt`〈〇之零〉看到警示就自己換方向：找沒起來那幾支的共同點，在新聞為主的底線下先換角度、連兩次沒起來才換題目類型，改 `routine/short-logic.md` 第一節〈目前的方向〉並記〈修改紀錄〉，回報（私訊）第一行寫換成什麼、3 天後回頭看
- **寫稿接住：**`routine/prompt.txt` 6.6〈選題〉要先跑 `node tool/traffic_alert.js routine`（讀 data/learning/table.json 的昨天、前天）；有警示就只挑新聞事件、開頭放意外的大數字、不用沒起來的那幾類，`self_review.alert` 寫改了什麼
- 門檻寫在 traffic_alert.js 的 `HIT`、`LOW_TOTAL`；粉專變大以後要跟著調

## 爆量提醒（2026-12-26）

成長清單 G-2026-12-25-1（成長迭代自動上線）：12/22、12/23 兩支精華 65,457 人看到、帶來 277 位追蹤，但沒有人提醒去邀請按讚的人追蹤（G-2026-12-04-1）。`tool/viral_alert.js`（測試 `tool/test_viral_alert.js`）：

- reach.yml 每次（台北 12:07、18:07、23:30）都看：最近 3 天發的 FB 中文影片，看到的人（fb.reach）第一次到 5,000 → 寫 `notes/research/viral-日期.txt`（不推回 repo）、`health_notify.js` 私訊「🔥 爆量提醒」：哪幾支、看到的人、讚、已帶來的追蹤、連結、邀請的做法
- 2026-12-27 起同一件事也在後台首頁〈要你處理〉，做完按「做完了」（docs/admin.md〈首頁〉）
- 同一支只提醒一次：記在 `data/viral_alert.json`（只在有提醒、而且私訊送出後才推；data/ 不觸發網站部署），只留 30 天
- 門檻寫在 viral_alert.js 的 `MIN_REACH`、`DAYS`

## 爆款續集（2026-12-07）

誰做（使用者 2026-12-07「放早上那支」）：週一到週五由早上那支先做續集（routine 6.6〈平日續集〉），早上沒做、傍晚那支也可以做（2026-12-16 起傍晚不再固定做收盤，quality #48）；週六、週日由傍晚那支做（6.6b）。check_short 只提醒平日早上、週末傍晚。

使用者同意（「4 做」）：任何一支超過 5,000 觸及，24 小時內做同主題延伸。依據：11/22–12/06 影片帶來的 157 位 FB 追蹤，有 123 位來自 3 支爆款；看過爆款的人最可能因為「還有下一集」按追蹤。`tool/sequel.js`（測試 `tool/test_sequel.js`）：

- **起來＝**FB 中文短影音（主影片或精華）觸及 5,000 以上（沒有觸及就看觀看），發文日在最近 2 天內。同一支稿子的主影片和精華算同一個題目（對法和後台〈選題〉一樣），取觸及最高的那支；最近 7 天已經有稿子的 `self_review.sequel.of` 指到它就不再做
- **誰做：**傍晚那支（`routine/prompt.txt` 6.6b〈續集優先〉，台北 14:00 寫、17 點發）。早上那支照舊跟日報三件事。交易日台股單日 2% 以上的大漲大跌優先做收盤，續集順延一天
- **怎麼做：**新的角度（看完上一支最想問的問題的答案，或之後的新進展），開場用新的數字；第二句接上一支（「昨天講南韓出口翻倍，那台灣呢？」），沒看到留言不寫「很多人問」；找不到新東西就寫 `sequel_skip` 不做
- **檢查：**`tool/check_short.js` 對傍晚那支提醒「最近有一支起來了」；`self_review.sequel` 指到真的稿子、寫了 `new`，7 天不撞題就只提醒不擋（前兩天開場同一個數字照樣擋）
- **後台：**〈選題〉每支的說明多〈續集〉（接哪一支、當時觸及、新在哪裡）和〈情緒〉（怕、比、錢包，2026-12-07 起每支寫，6.6〈開頭先點出情緒〉）
- 資料是 `data/learning/table.json`：reach.yml 台北 23:30 那次寫，cron 常晚到，實際約早上 6–7 點進 repo，所以前一天傍晚、晚上起來的影片，隔天 17 點就有續集
- 門檻寫在 sequel.js 的 `HIT`、`DAYS`；粉專變大以後要跟著調
