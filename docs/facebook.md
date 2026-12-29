# Facebook 粉絲專頁自動發文

> **每天早上的圖文 2026-12-28 起停發，短影音照常**（使用者 2026-12-27：「停 FB 圖文…後台一起改，短片不動」）。11/15 起發了 45 則，一則中位數 4 次觀看、最多 24 次，看到的人每則不到 10 位。
> 開關在 [site/admin/rules.js](../site/admin/rules.js) 的 `FB_POST_STOP`：寄信流程（send_mail.js）、手動補貼（facebook.js post）、後台〈今天的流程〉〈發文時間表〉、值班助理、AI 助理都看它。圖文的平台全部停了，部署時也不做圖卡（`postsOn`），程式留著。比過把圖卡放進 LINE、Email：內容和現在一樣，但字縮到 8–13、來源不能點，所以兩邊維持現狀（使用者 2026-12-27）。舊貼文沒有刪。要恢復就把它清成 `''`，下面的做法照舊。
> 不要把 `facebook` 加進 `SOCIAL_STOP`：那邊比的是開頭，短影音會一起停。

每期日報寄出時，在 Facebook 粉絲專頁「早上五分鐘」自動發一則貼文：和 [Threads](threads.md) 同一段文字（當期標題、「今日重點」的 3 件事），加上當期網頁的連結預覽。

- 第二個粉專「早晨日報」（2026-12-20 開，2026-12-23 停發，2026-12-30 起供應鏈分析每天晚上發在這裡）：權杖存 `state/morning_token.enc`（facebook.yml 的 `setup-morning`；API 粉專編號 1570946662749111，和網址上的 61597616767658 不同）；`cancel-morning` 取消還沒發出的排程，已發出的貼文不動。見 [watch.md](watch.md)
- 粉專：<https://www.facebook.com/profile.php?id=61596278114949>（2026-11-15 建立，用 fiveminute.brief 的帳號管理）。
- 有社群圖卡（`/issues/<日期>/social.png`）就發**相片貼文**，文字當說明；沒有就發文字貼文加連結預覽。圖卡的等待方式和 [Threads](threads.md) 共用。
- 只發**中文版**（一個通路一種語言，見 [quality.md](quality.md) 第 16 條）。
- 新粉專沒有追蹤者時，貼文幾乎沒有觸及；這個通路的用途是讓習慣用 Facebook 的讀者有地方追蹤與轉分享。

## 怎麼運作

[tool/send_mail.js](../tool/send_mail.js)（mail Action）在正式寄送、亞洲時段那一次，貼完 Threads 之後呼叫 [tool/facebook.js](../tool/facebook.js)：

1. `GET /v27.0/<粉專編號>/published_posts` 讀最近 10 則（不用 `/feed`：它還包含訪客貼文，光有 `pages_read_engagement` 會回錯誤 #10）：有一則的開頭是今天這期的刊頭（例如「早上五分鐘｜11/15（日）」）就跳過，**不會重複貼**。
2. 有圖卡：`POST /v27.0/<粉專編號>/photos`，參數 `url`（圖卡網址）、`caption`（貼文文字）。沒有圖卡：`POST /v27.0/<粉專編號>/feed`，參數 `message`、`link`（當期網址，Facebook 會做成預覽圖卡）。

貼不出去會寫進失敗通知信，不會擋住寄信。測試模式不發。沒有粉專權杖時 log 寫「沒有設定 Facebook 粉專，不貼」，其他照常。

API 的網址與參數依 Meta 官方文件（2026-11-15 讀的版本）：[粉絲專頁貼文](https://developers.facebook.com/docs/pages-api/posts)、[長期存取權杖](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived)、[應用程式模式](https://developers.facebook.com/docs/development/build-and-test/app-modes)。

## 權杖

粉專的長期權杖**沒有到期日**（官方文件；改密碼、移除應用程式、失去粉專角色時會失效），所以不像 Threads 要每週更新。

第一次設定由 [facebook.yml](../.github/workflows/facebook.yml) 的 `setup` 完成：

1. 用 `FB_APP_ID`、`FB_APP_SECRET` 把 `FB_USER_TOKEN`（短期用戶權杖，約一小時有效）換成長期用戶權杖。
2. `GET /me/accounts` 取得粉專權杖。帳號只管理一個粉專就用它；有多個時用 `FB_PAGE_ID` 指定。
3. 把 `{ token, id, name }` 用 `THREADS_KEY` 加密（AES-256-GCM），寫進 `state/facebook_token.enc`，推上 main。

讀權杖的順序：`state/facebook_token.enc` 優先；檔案不存在或解不開，才用 secret `FB_PAGE_TOKEN`（想自己貼粉專權杖時用，選用）。

## GitHub secrets

| 名稱 | 內容 | 什麼時候需要 |
|---|---|---|
| `THREADS_KEY` | 加密權杖檔的金鑰（和 Threads 共用） | 一直 |
| `FB_APP_ID`、`FB_APP_SECRET` | Meta 應用程式的編號與密鑰 | 只有 `setup` |
| `FB_USER_TOKEN` | 短期用戶權杖（要有 `pages_show_list`、`pages_manage_posts`、`pages_read_engagement`；短影音的訂閱留言另外要 `pages_manage_engagement`，沒有也能發文） | 只有 `setup` |
| `FB_PAGE_ID` | 粉專編號 | 選用，帳號管理多個粉專時 |
| `FB_PAGE_TOKEN` | 粉專權杖 | 選用，不跑 `setup` 而自己貼權杖時 |

`setup` 成功後，`FB_APP_SECRET`、`FB_USER_TOKEN` 可以刪掉。

## 第一次設定

1. [Meta for Developers](https://developers.facebook.com/apps/) → 應用程式 FiveMinute Daily → 新增使用案例「管理粉絲專頁上的所有內容」，加入權限 `pages_show_list`、`pages_manage_posts`、`pages_read_engagement`。
2. 用圖形 API 測試工具（Graph API Explorer）選這個應用程式，勾上面三個權限，按「Generate Access Token」，授權時勾選粉專「早上五分鐘」。得到的就是短期用戶權杖。
3. 把 `FB_APP_ID`、`FB_APP_SECRET`、`FB_USER_TOKEN` 存成 GitHub secrets（短期權杖約一小時到期，存好就接著做下一步）。
4. Actions → facebook → Run workflow，`action` 選 `setup`。
5. 把應用程式切到**上線模式**（應用程式主控板上方的開關；需要先填隱私政策網址 `https://fiveminute.today/privacy/`）。開發模式發的貼文只有應用程式的角色用戶看得到。
6. Actions → facebook → Run workflow，`action` 選 `post`，再用沒登入的瀏覽器打開粉專確認看得到。

同一次 `setup` 也會設定 Instagram（權杖有 Instagram 權限、粉專有連結 Instagram 專業帳號時），見 [instagram.md](instagram.md)。

## 短影音的訂閱留言（2026-11-27）

短影音貼到粉專後，[tool/short_post.js](../tool/short_post.js) 會用粉專身分在影片下面留言放訂閱連結（見 [shorts.md](shorts.md)）。這要權杖多兩個權限：`pages_manage_engagement`（留言）和 `pages_read_user_content`（讀留言，判斷留過沒；沒有也會留，只是重跑時可能多一則）；沒有的話影片照常貼出，只是不留言，原因寫進後台社群紀錄的備註。加權限的步驟：

1. [Meta for Developers](https://developers.facebook.com/apps/) → FiveMinute Daily → 使用案例「管理粉絲專頁上的所有內容」→ 權限加上 `pages_manage_engagement` 和 `pages_read_user_content`（只在測試工具勾、使用案例沒加，授權時會出現「Invalid Scopes」）。
2. 圖形 API 測試工具：原本勾的權限（見 [reach.md](reach.md) 第二階段）再加這兩個，產生權杖，更新 secret `FB_USER_TOKEN`（一小時內接著做下一步）。
3. Actions → facebook → `setup`，記錄裡「權杖的權限」要看到 `pages_manage_engagement=granted`。
4. Actions → short → `check`（issue 填 example）：看到「Facebook 可以在影片下面留言」就好了。

沒驗證過：在上線模式、沒經過 App Review 的應用程式能不能用這個權限留言（自己的粉專、自己是管理員，發文權限是可以的）。

## 短影音改用 Reels 上傳（2026-12-12）

使用者：「FB 還是會無限分享」。查 Business Suite →〈內容〉→〈限時動態〉：用 `/videos` 上傳的每支影片（每天的主影片、精華、深度訪談），Facebook 都在同一分鐘自動多發一則「相片 · 6 秒」的限時動態（Reel 分享卡，0 人看）。粉專設定「一律將貼文分享到限時動態」是關的也一樣；帳號管理中心沒有連其他個人檔案；從 IG 同步過來的 Reel 沒有。

所以 [tool/short_post.js](../tool/short_post.js) 的 Facebook 短影音改用官方 [Reels 發佈 API](https://developers.facebook.com/documentation/video-api/guides/reels-publishing)：

1. `POST /v27.0/<粉專>/video_reels`，`upload_phase=start` → `video_id`
2. `POST https://rupload.facebook.com/video-upload/v27.0/<video_id>`，header `Authorization: OAuth <權杖>`、`file_url: <影片網址>`
3. 等 `GET /<video_id>?fields=status` 的 `uploading_phase` 變 `complete`
4. `POST /v27.0/<粉專>/video_reels`，`upload_phase=finish`、`video_state=PUBLISHED`、`title`、`description`
5. 等 `publishing_phase` 變 `complete`；明確失敗才算失敗，等太久還在處理就當作發了（不重複貼）

任何一步失敗就再讀一次最近的影片（`/videos`＋`/video_reels`），沒貼出去才退回舊的 `/videos` 上傳，影片照發（[always post](shorts.md)）。訂閱留言、成效統計、留言通知（`functions/comments/tick.js` 也讀 `/video_reels`）不變。

深度訪談的長片和直式切片還是 `/videos`（Reels 最長 90 秒；一週一次）。

待驗證：改完後第一支 Facebook 短影音，到 Business Suite〈限時動態〉看同一分鐘還有沒有多一則；還有就加「發完刪掉同一分鐘的限時動態」。

## 手動操作

```bash
node tool/facebook.js preview                     # 印出最新一期的貼文，不發
node tool/facebook.js post issues/2026-11-15      # 發某一期（貼過就跳過）
```

或在 GitHub：Actions → facebook → Run workflow。

## 出問題時：「API access blocked」

Threads 和 Facebook 共用一個 Meta 應用程式（FiveMinute Daily，編號 1152968634350389），所以應用程式被限制時**兩邊會同時失敗**。寄信、Telegram、網站不受影響；發文失敗只會出現在失敗通知裡。

### 2026-11-16 發生過一次

| | |
|---|---|
| 現象 | 第一次全自動發文，失敗通知寫 `Threads /v1.0/me 400 API access blocked` 和 `Facebook …/published_posts 400 … permission(s) must be granted before impersonating a user's page` |
| 怎麼判斷不是權杖的問題 | Actions → facebook → `action` 選 `check`：連用應用程式自己的編號與密鑰查 `/debug_token` 都回 `API access blocked`。這一步不經過粉專或 Threads 的權杖，所以被擋的是應用程式本身 |
| 原因 | Meta 開發者後台的應用程式主控板上方有紅色橫幅：「API 存取權限遭到限制：請先確保此應用程式的所有管理員都已確認自己的開發人員入口網站帳號」。應用程式唯一的管理員是 Facebook 帳號 Tsai Shawn（`fiveminute.brief` 只是 Threads 測試人員，不算管理員），那個帳號還沒完成驗證。11/15 手動發文成功，是因為限制是之後才生效 |
| 怎麼解決 | 用管理員帳號完成帳號驗證（手機號碼、雙重驗證），橫幅消失後 API 就恢復，不用重新設定權杖 |
| 恢復後 | `check` 顯示權杖類型 PAGE、有效、沒有到期日；手動補發 11/16 那一期，兩邊都是圖片貼文 |

### 再遇到時照這個順序查

1. Actions → **facebook** → Run workflow，`action` 選 `check`（唯讀，不發文）。
   - `/debug_token` 就回 `API access blocked`：應用程式被限制，往下看第 2 步。
   - `/debug_token` 正常但顯示權杖無效：是權杖的問題，Facebook 重跑 `setup`，Threads 見 [threads.md](threads.md) 的權杖一節。
2. 開 https://developers.facebook.com/apps/ → FiveMinute Daily，看主控板最上方的橫幅和左側「必要動作」。清單裡找不到這個應用程式，表示登入的不是管理員那個 Facebook 帳號。
3. 「應用程式設定」→「應用程式角色」：確認管理員有哪些帳號，**每一個**都要通過驗證。
4. 管理員帳號的狀態：https://www.facebook.com/accountquality ；手機號碼與雙重驗證在 https://accountscenter.facebook.com/ 。
5. 恢復後補發當天那一期：Actions → **threads** 和 **facebook** 各跑一次，`action` 選 `post`，`issue` 填 `issues/日期`（貼過會自動跳過）。

## 驗證狀態

- **已驗證**（本機，假的 fetch）：`setup` 的三步與加密存檔（檔案不含明文）、多個粉專要指定、沒有發文權限會停、權杖讀取順序、發文的參數、已貼過就跳過。
- **已驗證**（線上，2026-11-15）：`setup` 換到的是粉專權杖、沒有到期日（`check` 顯示類型 PAGE、到期：無）；`post` 發出 11/15 那一期，再跑一次顯示「已貼過，跳過」；應用程式在開發模式時，未登入的瀏覽器看不到這則貼文（粉專顯示「沒有可顯示的貼文」），和官方文件說的一致。
- **已驗證**（線上，2026-11-15）：應用程式不用送審就能切到上線模式（填好隱私政策網址、資料刪除說明網址、類別、圖示後按發佈）；切換後未登入的瀏覽器看得到貼文與連結預覽圖卡，粉專權杖照常有效，Threads 發文也不受影響。
- **已驗證**（線上，2026-11-16）：圖片貼文（手動補發 11/16 那一期）。
- **尚未驗證**：mail Action 每天自動發。2026-11-16 第一次因為應用程式被 Meta 限制而失敗（見上面「出問題時」），已解除；下一次是 2026-11-17。
