# podcast-collection

每日 Podcast 收斂：每天早上自動收到一封 Gmail，附件是當天的 9:16 手機版 PDF，同時存一份到 Google Drive。

## 每日流程

```
09:00  Claude 雲端排程「每日 Podcast 收斂」（claude.ai routine，約 5–10 分鐘）
       1. 收集近 7 天科技／AI、投資 Podcast 新集數，查證、收斂成一期
       2. 用 tool/make_pdf.js + pdf.css 產生 PDF
       3. 傳 PDF 到 Claude App
       4. 推 issues/DATE/podcast.pdf + summary.json 到這個 repo（09:30 前）
       5. 更新 Artifact 頁面與完整筆記
         ↓
09:30  Google Apps Script `daily`（觸發時間落在 09:30–10:00 之間）
       1. 用 GitHub API 抓今天的 podcast.pdf 與 summary.json（還沒推上來就每 15 分鐘重試，最多 4 次）
       2. 存到 Drive「Podcast 收斂」資料夾：Podcast收斂_DATE.pdf（同名舊檔丟垃圾桶）
       3. 用 Gmail API 寄信給自己：主旨、今天一句話、帶走 3 件事，PDF 當附件
         ↓
10:00 前  Gmail 收到信，手機直接開 PDF；Drive 也有一份
```

任何一步失敗：
- 雲端排程失敗 → Claude 寄「[失敗] Podcast 收斂 MM/DD」，並在 Claude App 通知。
- Apps Script 抓不到檔案或出錯 → 寄「[失敗] Podcast 收斂 DATE」，內文寫原因（例如 HTTP 404 代表雲端沒推上來）。

## 結構

```
issues/DATE/podcast.pdf     當期 PDF（390×693，一頁一張卡）
issues/DATE/summary.json    信件內容（見下）
tool/make_pdf.js, pdf.css   產生 PDF：node make_pdf.js issue.html pdf.css out.pdf
apps-script/Code.gs         貼在 script.google.com 的程式（正本）
```

`summary.json`：

```json
{
  "date": "2026-10-29",
  "subject": "🎧 10/29｜算力變便宜，蓋機房的先付代價",
  "headline": "算力開始變便宜，蓋機房的人先付代價。",
  "takeaways": ["…", "…", "…"],
  "pages": 8
}
```

## 各元件在哪裡

| 元件 | 位置 | 備註 |
|---|---|---|
| 雲端排程 | claude.ai → Code → Routines「每日 Podcast 收斂」 | 每天 09:00 台北時間，需要 Claude GitHub App 能存取這個 repo |
| Apps Script | script.google.com「Podcast 收斂」 | 觸發器 `daily`，每天 09:30–10:00 |
| GitHub token | Apps Script → 專案設定 → 指令碼屬性 `GITHUB_TOKEN` | fine-grained，只對這個 repo 有 Contents: Read-only，**每年要換新** |
| Drive 資料夾 | 「Podcast 收斂」 | folder ID `12uhMlol10Gg0YlNbYUhUibKftuNVqhbl` |
| Artifact 頁面 | https://claude.ai/artifact/4gr2DV9bWZpbp3LdrZpEXy | 每期內容、完整筆記、已收集數清單 |

## Apps Script 重新設定（換電腦或重建時）

1. 建 fine-grained token：GitHub → Settings → Developer settings → Fine-grained tokens → Generate。
   Repository access 只選 `podcast-collection`，Permissions → Contents: **Read-only**，期限 1 年。
2. script.google.com 新專案，貼上 `apps-script/Code.gs`；左側「服務」＋ 加入 **Gmail API**（識別碼 `Gmail`）。
3. 專案設定：時區選「(GMT+08:00) 台北」；指令碼屬性新增 `GITHUB_TOKEN`。
4. 執行 `testSample`（第一次會要求授權），確認收到信、有附件、Drive 有檔案。
5. 執行 `installTrigger` 建立每天 09:30–10:00 的觸發器。

註：寄信用 Gmail API 而不是 GmailApp／MailApp，因為後兩者會把主旨的 emoji 變成亂碼。

## 費用

- GitHub 私人 repo、Apps Script、Gmail、Drive：免費（一天一封信、一個檔案，遠低於免費額度）。
- Drive 空間：每期約 0.6–1 MB，一年約 250–350 MB，算在 Google 帳號 15 GB 免費空間內。
- Claude：雲端排程用的是 Claude 訂閱方案的用量，不另外收費；只有自己在 claude.ai 開了額外用量（extra usage）時，超過方案額度才會另計。

## 維護

- **token 到期**（建立後一年）：重做「重新設定」第 1 步，更新指令碼屬性即可，程式不用改。
- 要暫停：claude.ai 停用 routine，並在 Apps Script 觸發條件頁刪掉 `daily`。
- 重寄某一天：Apps Script 裡把 `testSample` 的日期改成那天再執行。
