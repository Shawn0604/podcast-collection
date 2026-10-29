# podcast-collection

每日 Podcast 收斂的 PDF 存放處。雲端排程每天 09:30 前推一期上來，Google Apps Script 09:30–10:00 抓下來寄 Gmail（PDF 當附件）並存 Drive「Podcast 收斂」資料夾。

## 結構

```
issues/DATE/podcast.pdf     當期 PDF（390×693，一頁一張卡）
issues/DATE/summary.json    信件內容：date、subject、headline、takeaways[3]、pages
tool/make_pdf.js, pdf.css   產生 PDF：node make_pdf.js issue.html pdf.css out.pdf
apps-script/Code.gs         貼到 script.google.com 的程式
```

## Apps Script 設定

1. 建 fine-grained token：GitHub → Settings → Developer settings → Fine-grained tokens → Generate。
   Repository access 只選 `podcast-collection`，Permissions → Contents: **Read-only**，期限 1 年。
2. script.google.com 新專案，貼上 `apps-script/Code.gs`；左側「服務」＋ 加入 **Gmail API**（識別碼 `Gmail`）。
3. 專案設定：時區選「(GMT+08:00) 台北」；指令碼屬性新增 `GITHUB_TOKEN`。
4. 執行 `testSample`（第一次會要求授權 Gmail、Drive、外部連線），確認收到信、有附件、Drive 有檔案。
5. 執行 `installTrigger` 建立每天 09:30–10:00 的觸發器。

任何一步失敗都會寄「[失敗] Podcast 收斂 DATE」。token 到期前記得換新。
