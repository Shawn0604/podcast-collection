# 成長研究與分工（2026-11-28）

← 回到 [總覽](../README.md)

使用者 2026-11-28：後台要有一個研究分頁，做四件事——目前的數據報告總結、觀察市面上成熟的產品（流量高、追蹤數高、更重要的是產品方向差不多）、以新增訂閱和追蹤為目標制定改善計畫、開始執行的按鈕。使用者也擔心這和早上做的值班助理衝突，要先把邏輯梳理好。

## 誰負責哪一個問題

每一個問題只有一個負責的角色，不重複、不互相改對方的東西：

| 問題 | 負責 | 多久一次 | 會動什麼 | 在哪裡看 |
|---|---|---|---|---|
| 系統正常嗎（寄信、社群、短影音、部署） | **值班助理** | 每小時 | 只修壞掉的（補寄、重發、重跑、重新部署）；程式修法先放分支 | Telegram 私訊、後台〈助理〉、〈今天〉 |
| 短影音、貼文怎麼寫比較多人看 | **學習循環** | 每天量、每週一調整 | `routine/playbook-shorts.md` 的規則與實驗 | 後台〈助理〉、Telegram 🧪 |
| 怎麼讓更多人訂閱、追蹤 | **成長研究** | 每週一 | `research/growth-plan.json`（計畫）、`research/peers.json`（成熟產品）；按開始執行後才動東西 | 後台〈研究〉、Telegram 🔎 |
| 這週發生什麼 | **週一週報** | 每週一 | 不動任何東西，只把上面幾份合成一則訊息 | Telegram 私訊、後台〈助理〉 |

原本的「短影音研究員」「成長分析師」併進成長研究（[routine/growth-prompt.txt](../routine/growth-prompt.txt)；看同類型短片那一步還是照 [routine/researcher-prompt.txt](../routine/researcher-prompt.txt) 做）。值班助理不提成長建議，成長研究不修系統；兩邊碰到同一個檔案時，值班助理只修壞掉的，不改計畫內容。

## 成長研究在做什麼

週一週報（routine `trig_01XiH2x42WJB5ZpZzi9HmiYd`，每週一台北 10:00）的第一步：

1. **數據總結**：訂閱（這週加入、退訂、和上週比）、從觀看到造訪到訂閱每一步、訂閱從哪裡來、追蹤人數。資料是 research.yml 每週一凌晨整理的 `data/research/weekly.json`。寫進 `research/growth/summary.json` 的 `headline`、`summary`。
2. **成熟的同類型產品**：每月第一個週一用網路搜尋整份重查 `research/peers.json`（每一個都要有網址、數字從哪裡來、查的日期；查不到寫 null，不估），其他週一補數字；YouTube 頻道的訂閱數每週自動抓（[tool/fetch_shorts.js](../tool/fetch_shorts.js) → `data/research/shorts.json` 的 `channels[].subscribers`）。每一個寫「和我們像在哪裡、為什麼成功、我們可以學的一件事」。這週最值得學的寫進 `summary.json` 的 `benchmark`。
3. **改善計畫**：先收上次的——看效果中的項目過了 `check_on` 就寫結果（`result`）和判斷（`outcome`：有效／沒差／變差）。再提最多 3 項新的，每一項都寫依據的數字、看哪個數字、現在多少、目標多少；同時進行的最多 4 項（一次改太多就看不出是哪個有效）。

完整的報告在 `research/growth/日期.md`。

## 計畫的三種類型與「開始執行」

| 類型 | 例子 | 按「▶ 開始執行」之後 | 你要做的 |
|---|---|---|---|
| 寫稿（`content`） | 中文標題改用「人名＋職稱：原話」 | 那一條規則在 playbook 改成「測試中」（沒有就新增一條），寫進〈進行中的實驗〉；隔天起每天寫短影音照著做，學習循環量效果 | 不用 |
| 網站（`build`） | 短影音落地頁第一屏加訂閱按鈕 | 叫醒雲端的 Claude（值班助理 routine，`mode: growth-task`，照 [routine/growth-task-prompt.txt](../routine/growth-task-prompt.txt)）在分支 `growth/編號` 改程式、跑檢查，Telegram 私訊對話連結 | 打開預覽網址看，回到 Claude 的對話說「合併」才上線 |
| 你做（`manual`） | IG 個人檔案加訂閱連結 | Telegram 私訊步驟 | 照步驟做完，回〈研究〉按「✓ 我做完了」 |

**網站類做完會收到什麼**（通常 10–30 分鐘）：

1. Telegram「🔍 成長計畫 G-… 的預覽好了」＋預覽網址 `https://growth-<編號小寫>.fiveminute.pages.dev/`（[.github/workflows/preview.yml](../.github/workflows/preview.yml)：分支一推上去就部署；只有這個分支的改動，沒有後台，訂閱表單不會真的送出，搜尋引擎不收錄）
2. Telegram「成長計畫 G-…：… 做好了」：改了什麼（3 行內）、要看哪一頁哪裡、Claude 的對話連結
3. 你在手機打開預覽看；可以就打開對話連結說「合併」（要改就直接說哪裡要改，Claude 改完預覽會自動更新）
4. Claude 合併上線，計畫變成「看效果中」，14 天後的週一回報結果；後台〈研究〉的「執行中」也有預覽連結

按鈕走 `POST /admin/api/plan`（擁有者、管理員才能按）→ [.github/workflows/plan.yml](../.github/workflows/plan.yml) → [tool/plan_action.js](../tool/plan_action.js)：改 `growth-plan.json` 那一項的狀態、推回 main、觸發 site.yml（GitHub 自己推的不會自動部署），約 3 分鐘後台更新，私訊結果。「不做」只改狀態成 `dropped`，不動其他東西。編號格式不對、狀態對不上（例如已經開始了）就不改。

## 狀態

```
proposed 提案（等你決定）
  ├─ 不做 → dropped
  └─ 開始執行 → 寫稿：measuring（隔天開始量）
               網站：running（Claude 在做）→ 你說合併 → measuring
               你做：running（等你做）→ 我做完了 → measuring
measuring 看效果（started 起 14 天，check_on）→ 下一次成長研究寫結果 → done（worked／no_effect／worse）
```

結果是「變差」的寫稿實驗，學習循環照它自己的規則改回去（連 2 週變差自動改回，見 [learning.md](learning.md)）；網站改動要不要拿掉，成長研究會提一項新的計畫，一樣等你按。

## 一週的樣子

| 時間 | 誰 | 做什麼 |
|---|---|---|
| 週一 00:00 | research.yml | 抓 YouTube 短片與頻道訂閱數、整理這週的數字 |
| 週一 10:00 | 週一週報 | 成長研究（總結、成熟產品、計畫）、讀者之聲、學習紀錄 → 推回 main → 網站部署 → 後台〈研究〉更新 → Telegram 一則摘要 |
| 你有空時 | 你 | 後台〈研究〉看計畫，按「開始執行」或「不做」 |
| 每天 | 學習循環 | 量寫稿實驗的觀看 |
| 14 天後的週一 | 成長研究 | 寫結果，提下一批 |

## 檔案

| 檔案 | 內容 |
|---|---|
| [research/growth-plan.json](../research/growth-plan.json) | 計畫（每一項的欄位寫在檔案的 `_說明`；顯示用的欄位要短，完整依據放 `why_more`、`metric_note`） |
| [research/peers.json](../research/peers.json) | 成熟的同類型產品 |
| `research/growth/summary.json`、`research/growth/日期.md` | 最新一次的總結、完整報告 |
| [tool/admin_bundle.js](../tool/admin_bundle.js) | 部署時把上面三份和 YouTube 頻道訂閱數整理進 `/admin/data/bot.json`（`plan`、`peers`、`growth`、`channels`） |
| [tool/test_plan.js](../tool/test_plan.js) | 開始執行的測試 |

## 規則

- 符合使用者的偏好：不經營社群、設定一次就自動跑、免費或很低的成本（[growth.md](growth.md)）
- 數字要有來源；樣本小（例如一週只有個位數訂閱）要寫出來，不下結論
- 不寄信、不替使用者發文或回留言、不改已寄出的期數；網站程式一定先放分支
- 隱私：計畫和報告只有加總後的數字，沒有讀者 Email、名字
