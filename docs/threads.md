# Threads 自動發文

**狀態：停用。** 2026-12-12 起不發文；2026-12-30 起不更新權杖、不抓數字、節日祝福也不發（使用者：「Threads 我就沒用了」）。權杖 2027 年 2 月底過期，要恢復發文就重新授權，再把 `site/admin/rules.js` 的 `SOCIAL_STOP` 拿掉 threads。`THREADS_KEY` 不能刪，Facebook 和 YouTube 的權杖也用它加密。

每期日報寄出時，在 Threads 帳號自動發一則貼文：當期標題、「今日重點」（週日是「本週重點」）的 3 件事和當期網頁連結。目的是讓還沒訂閱的人看到並點進網站訂閱；不需要回覆留言或經營互動。

- 有社群圖卡就發**圖片貼文**（[tool/social_card.js](../tool/social_card.js) 部署時做的 `/issues/<日期>/social.png`，三個版型三天一循環），文字當說明；圖卡沒做成或等不到，就發純文字貼文加連結預覽。
- 只發**中文版**（一個帳號一種語言，和 Telegram、LINE 的原則一樣，見 [quality.md](quality.md) 第 16 條）。
- 貼文標記為 **AI 生成內容**（API 的 `is_made_with_ai`），和網站「關於」頁寫的一致。
- 文字上限 500 字。超過時先把每件事縮成分號前的那一句，還是太長就從最後一件開始拿掉。
- 免費。Threads 每個帳號 24 小時最多 250 則，我們一天一則。

## 怎麼運作

[tool/send_mail.js](../tool/send_mail.js)（mail Action）在正式寄送、亞洲時段那一次，**寄完信之後**呼叫 [tool/threads.js](../tool/threads.js)。先等圖卡：每 15 秒看一次 `https://fiveminute.today/issues/<日期>/social.png`，最多 6 分鐘（網站部署通常 2 分鐘內完成）。然後：

1. `GET /v1.0/me` 取得帳號編號。
2. `GET /v1.0/<編號>/threads` 讀最近 10 則：有一則的開頭是今天這期的刊頭（例如「早上五分鐘｜11/15（日）」）就跳過，**不會重複貼**（補寄、手動重跑都安全）。
3. `POST /v1.0/<編號>/threads` 建立貼文：有圖卡是 `media_type=IMAGE`、`image_url`、`text`；沒有是 `media_type=TEXT`、`text`、`link_attachment`＝當期網址。兩種都帶 `is_made_with_ai=true`。
4. 等一下（圖片 20 秒、文字 5 秒）後 `POST /v1.0/<編號>/threads_publish` 發佈；還沒處理好就再等，最多試 4 次。

貼不出去（權杖失效、Threads 當機）會寫進失敗通知信，不會擋住寄信。測試模式不發。沒設 `THREADS_TOKEN` 時 log 寫「沒有設定 Threads，不貼」，其他照常。

API 的網址與參數依 Meta 官方文件（2026-11-15 讀的版本）：[貼文](https://developers.facebook.com/docs/threads/posts)、[長期權杖](https://developers.facebook.com/docs/threads/get-started/long-lived-tokens)。

## 權杖怎麼保持有效

Threads 的長期權杖 60 天到期，但到期前（且已存在 24 小時以上）可以更新，更新後再有 60 天。

- [threads.yml](../.github/workflows/threads.yml) **每週二**執行 `node tool/threads.js refresh`：呼叫 `GET /refresh_access_token`，把新權杖用 `THREADS_KEY` 加密（AES-256-GCM）後寫進 `state/threads_token.enc`，推上 main。
- GitHub Action 不能改寫自己的 secret，所以新權杖存在檔案裡。檔案內沒有明文權杖；沒有 `THREADS_KEY` 解不開。
- 讀權杖的順序：`state/threads_token.enc` 優先；檔案不存在或解不開，才用 secret `THREADS_TOKEN`。
- 每週更新失敗時，GitHub 會寄 Action 失敗通知；連續失敗超過約 7 週權杖才會過期，過期後要照下面「第一次設定」重新取得權杖。

## GitHub secrets

| 名稱 | 內容 |
|---|---|
| `THREADS_TOKEN` | 第一次設定時取得的長期權杖 |
| `THREADS_KEY` | 加密 `state/threads_token.enc` 用的隨機字串（任意 32 字以上；換掉它之後要重新設定 `THREADS_TOKEN`） |

## 第一次設定

1. 用 fiveminute.brief 的信箱建立 Threads 帳號（需要先有 Instagram 帳號），個人檔案設為**公開**，簡介放 `https://fiveminute.today/`。現在的帳號是 [@fiveminute.brief](https://www.threads.com/@fiveminute.brief)，Meta 應用程式名稱 FiveMinute Daily（2026-11-15 建立）。
2. 到 [Meta for Developers](https://developers.facebook.com/apps/) 建立應用程式，使用案例選「**存取 Threads API**」，勾選權限 `threads_basic`、`threads_content_publish`。
3. 應用程式主控板 → 應用程式角色 → 角色 → 新增用戶 → 「Threads 測試人員」，填 Threads 帳號；再到 Threads 的「設定 → 帳號 → 網站權限 → 邀請」接受。
4. 取得這個帳號的權杖（應用程式主控板 → 使用案例 → 存取 Threads API → 自訂 → 設定 → 用戶權杖產生器），存成 secret `THREADS_TOKEN`；另外產生一個隨機字串存成 `THREADS_KEY`。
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

## 出問題時

失敗通知寫 `Threads /v1.0/me 400 API access blocked` 時，被擋的通常是 Meta 應用程式本身，不是 Threads 的權杖；Facebook 會同時失敗。2026-11-16 發生過一次，原因是應用程式的管理員帳號沒有完成驗證。判斷方法與排除步驟寫在 [facebook.md](facebook.md) 的「出問題時」。

2026-11-16 解除後手動補發當天那一期，是第一則圖片貼文，成功。

## 驗證狀態

- **已驗證**（本機，假的 fetch）：加解密、權杖讀取順序、500 字上限、發文流程的參數與重試、已貼過就跳過、更新後的檔案不含明文。
- **已驗證**（線上，2026-11-15）：threads Action 的 `post` 對真正的 Threads API 發出 11/15 那一期；未登入的瀏覽器看得到貼文、連結與「AI 內容」標示（應用程式未送審、帳號是 Threads 測試人員）。
- **尚未驗證**：mail Action 每天自動發（第一次是 2026-11-16）；更新權杖（權杖要滿 24 小時才能更新，第一次排程是 2026-11-17）；用戶權杖產生器給的是不是 60 天的長期權杖（11/16 還發得出去就代表不是 1 小時的短期權杖）。
