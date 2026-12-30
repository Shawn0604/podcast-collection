# Instagram 自動發文

**狀態：停用。** 2026-12-12 起不發文，2026-12-30 起不抓數字、畫面上不列；要恢復就把 `site/admin/rules.js` 的 `SOCIAL_STOP` 拿掉 instagram。

← 回到 [總覽](../README.md)

每期在 Instagram 發一則圖片貼文：社群圖卡加上今日重點。由寄信流程在亞洲時段寄完信之後自動發，和 Threads、Facebook 同一批。只發中文版。

**狀態（2026-11-16）：已設定並實測成功。** 帳號 [@fiveminute.brief](https://www.instagram.com/fiveminute.brief/)，第一則是手動補發的 11/16 那一期；每日全自動發文第一次是 11/17。

## 怎麼運作

- **沿用 Facebook 粉專的權杖**。Instagram 專業帳號連結到粉專之後，粉專權杖就能發到那個 Instagram 帳號。粉專權杖沒有到期日，所以不用定期更新。
- `tool/facebook.js` 的 `setup` 發現權杖有 `instagram_basic`、`instagram_content_publish`，而且粉專連結了 Instagram，就把那個帳號的編號一起存進 `state/facebook_token.enc`。沒有這個編號＝還沒設定，`tool/instagram.js` 就不發。
- **一定要有圖，而且只收 JPEG**。`tool/social_card.js` 部署時把 `social.png` 轉一份 `social.jpg`（1080×1350）。寄信流程等不到當期圖卡（網站部署失敗或太慢）時，改用備用圖 [`/social-fallback.jpg`](https://fiveminute.today/social-fallback.jpg)（不含日期的品牌圖，`site/social-fallback.jpg`，用 `node tool/social_card.js --brand` 重做），文字照樣是當期三件事，並寫進失敗通知「已用備用圖發出」。備用圖的檢查讀不到也照樣交給 Instagram 去抓（檢查可能一時失敗）；Instagram 真的抓不到會自動再試一次，還是不行才寫進失敗通知（Instagram 不能發純文字）。手動補貼（`ig-post`）不用備用圖。
- **說明文字**和 Threads、Facebook 同一段重點，結尾不同：Instagram 說明文字裡的網址不能點，所以不放帶參數的單期連結，直接寫「完整內容與免費訂閱：https://fiveminute.today」（看得到、記得住），再加幾個主題標籤。
- **標記為 AI 生成內容**（`is_ai_generated`），和 Threads 一樣。
- **隱藏按讚數做不到自動**：發文接口沒有這個參數（2026-11-16 查過官方文件與更新紀錄）。要隱藏只能在 Instagram App 裡每則貼文的「⋯」→「對其他人隱藏按讚數」手動設定。
- 發文是兩步：先建立容器（Instagram 去抓圖）、等它處理好，再發布。
- 不會重複發：發之前先讀最近 10 則，今天這期貼過就跳過。
- 和 Threads、Facebook 共用 Meta 應用程式 FiveMinute Daily。應用程式被限制時三邊會同時失敗，見 [facebook.md](facebook.md) 的「出問題時」。

## 第一次設定

Instagram 帳號是 Threads 用的那一個（@fiveminute.brief）。

1. **Instagram 改成專業帳號**：Instagram App → 設定 → 帳號類型和工具 → 切換為專業帳號（創作者或商家都可以）。
2. **連結到粉專**：用管理粉專的 Facebook 帳號開粉專「早上五分鐘」→ 設定 → 已連結的帳號 → Instagram → 連結帳號，登入 @fiveminute.brief。
3. **應用程式加權限**：[Meta for Developers](https://developers.facebook.com/apps/) → FiveMinute Daily → 使用案例 → 新增 Instagram 的使用案例（選「透過 Facebook 登入設定 API」那一種），加入 `instagram_basic`、`instagram_content_publish`。
4. **產生新的用戶權杖**：工具 → 圖形 API 測試工具，應用程式選 FiveMinute Daily，權限勾 `pages_show_list`、`pages_manage_posts`、`pages_read_engagement`、`instagram_basic`、`instagram_content_publish`，按「產生存取權杖」，授權畫面要勾選粉專和 Instagram 帳號。
5. **更新 secret**：GitHub repo → Settings → Secrets → `FB_USER_TOKEN` 換成剛才的權杖（`FB_APP_ID`、`FB_APP_SECRET` 要還在）。
6. **重跑設定**：Actions → facebook → Run workflow，`action` 選 `setup`。紀錄出現「Instagram：已連結 @fiveminute.brief」就完成了。Facebook 的權杖會一起換成新的，不影響發文。
7. **個人檔案的連結**：Instagram 個人檔案的網站填 `https://fiveminute.today/?src=instagram`，後台的「訂閱來源」才分得出是從 Instagram 來的（見 [growth.md](growth.md)）。

2026-11-16 實測：

- 應用程式在上線模式、**沒有送審**，可以對自己的 Instagram 帳號發文。
- 第 6 步遇到「這個帳號沒有可管理的粉絲專頁」：新的用戶權杖列不出粉專（`/me/accounts` 是空的；授權時沒勾到粉專，或粉專被收進商家資產管理組合）。`setup` 現在會沿用已經存好的粉專權杖繼續設定 Instagram，因為粉專權杖的權限會跟著這次授權更新，不必重新取得。
- 連結的帳號編號是 17841450517553141。

## 手動操作

Actions → **facebook** → Run workflow：

| `action` | 做什麼 |
|---|---|
| `ig-check` | 不發文：顯示連結的 Instagram 帳號、貼文數、過去 24 小時的發文額度，並試建一個不發布的容器（確認圖片抓得到、參數被接受） |
| `ig-preview` | 只印出說明文字和圖片網址，不發 |
| `ig-post` | 補發一期（`issue` 填 `issues/日期`；貼過會跳過） |

本機：`node tool/instagram.js preview|post [issues/日期]`、`node tool/instagram.js check`。

## 驗證狀態

- **已驗證**（本機，假的接口，`node tool/test_instagram.js`）：說明文字的形狀；讀最近貼文、建容器、等處理、發布的順序；貼過就跳過；沒有圖不發；容器失敗不發布；`setup` 在有權限且有連結時存下帳號、沒有權限或沒有連結時維持只發 Facebook、列不出粉專時沿用已存的權杖。
- **已驗證**（線上，2026-11-16）：部署時轉出 `social.jpg`；`setup` 連結到 @fiveminute.brief；`ig-check` 顯示帳號與額度；`ig-post` 發出 11/16 那一期（貼文數 0 → 1）；再跑一次顯示「已貼過，跳過」。
- **尚未驗證**：mail Action 每天自動發（第一次是 2026-11-17）。
