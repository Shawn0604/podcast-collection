# Facebook 粉絲專頁自動發文

每期日報寄出時，在 Facebook 粉絲專頁「早上五分鐘」自動發一則貼文：和 [Threads](threads.md) 同一段文字（當期標題、「今日重點」的 3 件事），加上當期網頁的連結預覽。

- 粉專：<https://www.facebook.com/profile.php?id=61596278114949>（2026-11-15 建立，用 fiveminute.brief 的帳號管理）。
- 有社群圖卡（`/issues/<日期>/social.png`）就發**相片貼文**，文字當說明；沒有就發文字貼文加連結預覽。圖卡的等待方式和 [Threads](threads.md) 共用。
- 只發**中文版**（一個通路一種語言，見 [quality.md](quality.md) 第 16 條）。
- 新粉專沒有追蹤者時，貼文幾乎沒有觸及；這個通路的用途是讓習慣用 Facebook 的讀者（長輩）有地方追蹤與轉分享。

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
| `FB_USER_TOKEN` | 短期用戶權杖（要有 `pages_show_list`、`pages_manage_posts`、`pages_read_engagement`） | 只有 `setup` |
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

## 手動操作

```bash
node tool/facebook.js preview                     # 印出最新一期的貼文，不發
node tool/facebook.js post issues/2026-11-15      # 發某一期（貼過就跳過）
```

或在 GitHub：Actions → facebook → Run workflow。

## 驗證狀態

- **已驗證**（本機，假的 fetch）：`setup` 的三步與加密存檔（檔案不含明文）、多個粉專要指定、沒有發文權限會停、權杖讀取順序、發文的參數、已貼過就跳過。
- **已驗證**（線上，2026-11-15）：`setup` 換到的是粉專權杖、沒有到期日（`check` 顯示類型 PAGE、到期：無）；`post` 發出 11/15 那一期，再跑一次顯示「已貼過，跳過」；應用程式在開發模式時，未登入的瀏覽器看不到這則貼文（粉專顯示「沒有可顯示的貼文」），和官方文件說的一致。
- **已驗證**（線上，2026-11-15）：應用程式不用送審就能切到上線模式（填好隱私政策網址、資料刪除說明網址、類別、圖示後按發佈）；切換後未登入的瀏覽器看得到貼文與連結預覽圖卡，粉專權杖照常有效，Threads 發文也不受影響。
- **尚未驗證**：mail Action 每天自動發（第一次是 2026-11-16）。
