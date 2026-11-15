# Threads 自動發文

每期日報寄出時，在 Threads 帳號自動發一則貼文：當期標題、「今日重點」（週日是「本週重點」）的 3 件事和當期網頁連結。目的是讓還沒訂閱的人看到並點進網站訂閱；不需要回覆留言或經營互動。

- 只發**中文版**（一個帳號一種語言，和 Telegram、LINE 的原則一樣，見 [quality.md](quality.md) 第 16 條）。
- 貼文標記為 **AI 生成內容**（API 的 `is_made_with_ai`），和網站「關於」頁寫的一致。
- 文字上限 500 字。超過時先把每件事縮成分號前的那一句，還是太長就從最後一件開始拿掉。
- 免費。Threads 每個帳號 24 小時最多 250 則，我們一天一則。

## 怎麼運作

[tool/send_mail.js](../tool/send_mail.js)（mail Action）在正式寄送、亞洲時段那一次，貼完 Telegram 之後呼叫 [tool/threads.js](../tool/threads.js)：

1. `GET /v1.0/me` 取得帳號編號。
2. `GET /v1.0/<編號>/threads` 讀最近 10 則：有一則的開頭是今天這期的刊頭（例如「早上五分鐘｜11/15（日）」）就跳過，**不會重複貼**（09:30 備援、手動重跑都安全）。
3. `POST /v1.0/<編號>/threads` 建立文字貼文（`media_type=TEXT`、`link_attachment`＝當期網址、`is_made_with_ai=true`）。
4. 等 5 秒後 `POST /v1.0/<編號>/threads_publish` 發佈；還沒處理好就再等，最多試 4 次。

貼不出去（權杖失效、Threads 當機）會寫進失敗通知信，不會擋住寄信。測試模式不發。沒設 `THREADS_TOKEN` 時 log 寫「沒有設定 Threads，不貼」，其他照常。

API 的網址與參數依 Meta 官方文件（2026-11-15 讀的版本）：[貼文](https://developers.facebook.com/docs/threads/posts)、[長期權杖](https://developers.facebook.com/docs/threads/get-started/long-lived-tokens)。

## 權杖怎麼保持有效

Threads 的長期權杖 60 天到期，但到期前（且已存在 24 小時以上）可以更新，更新後再有 60 天。

- [threads.yml](../.github/workflows/threads.yml) **每週一**執行 `node tool/threads.js refresh`：呼叫 `GET /refresh_access_token`，把新權杖用 `THREADS_KEY` 加密（AES-256-GCM）後寫進 `state/threads_token.enc`，推上 main。
- GitHub Action 不能改寫自己的 secret，所以新權杖存在檔案裡。檔案內沒有明文權杖；沒有 `THREADS_KEY` 解不開。
- 讀權杖的順序：`state/threads_token.enc` 優先；檔案不存在或解不開，才用 secret `THREADS_TOKEN`。
- 每週更新失敗時，GitHub 會寄 Action 失敗通知；連續失敗超過約 7 週權杖才會過期，過期後要照下面「第一次設定」重新取得權杖。

## GitHub secrets

| 名稱 | 內容 |
|---|---|
| `THREADS_TOKEN` | 第一次設定時取得的長期權杖 |
| `THREADS_KEY` | 加密 `state/threads_token.enc` 用的隨機字串（任意 32 字以上；換掉它之後要重新設定 `THREADS_TOKEN`） |

## 第一次設定

1. 用 fiveminute.brief 的 Google 帳號建立 Threads 帳號（需要先有 Instagram 帳號），個人檔案設為**公開**，簡介放 `https://fiveminute.today/`。
2. 到 [Meta for Developers](https://developers.facebook.com/apps/) 建立應用程式，使用案例選「**存取 Threads API**」，勾選權限 `threads_basic`、`threads_content_publish`。
3. 應用程式主控板 → 應用程式角色 → 角色 → 新增用戶 → 「Threads 測試人員」，填 Threads 帳號；再到 Threads 的「設定 → 帳號 → 網站權限 → 邀請」接受。
4. 取得這個帳號的長期權杖，存成 secret `THREADS_TOKEN`；另外產生一個隨機字串存成 `THREADS_KEY`。
5. Actions → threads → Run workflow：先跑 `preview` 看貼文內容，再跑 `post` 實際發一則確認。

應用程式不需要送審：尚未取得進階存取權限的應用程式，可以代表自己的 Threads 測試人員發文（官方文件「權限」一節）。

## 手動操作

```bash
node tool/threads.js preview                     # 印出最新一期的貼文，不發
node tool/threads.js preview issues/2026-11-13   # 指定某一期
THREADS_TOKEN=… node tool/threads.js post        # 發最新一期（貼過就跳過）
THREADS_TOKEN=… THREADS_KEY=… node tool/threads.js refresh
```

或在 GitHub：Actions → threads → Run workflow，`action` 選 `preview`、`post` 或 `refresh`。

## 驗證狀態

- **已驗證**（本機，假的 fetch）：加解密、權杖讀取順序、500 字上限、發文流程的參數與重試、已貼過就跳過、更新後的檔案不含明文。
- **尚未驗證**：對真正的 Threads API 發文與更新權杖（要等帳號與權杖設定好）；測試人員經未送審的應用程式發的貼文，未登入的人是否看得到。
