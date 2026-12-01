# 成長研究與分工（2026-11-28）

← 回到 [總覽](../README.md)

使用者 2026-11-28：後台要有一個研究分頁，做四件事——目前的數據報告總結、觀察市面上成熟的產品（流量高、追蹤數高、更重要的是產品方向差不多）、以新增訂閱和追蹤為目標制定改善計畫、開始執行的按鈕。使用者也擔心這和早上做的值班助理衝突，要先把邏輯梳理好。

同一天稍晚，使用者說了核心：**靠 AI 讓這個產品曝光好、追蹤高、訂閱高，隨時間不斷迭代，而且真的對讀者有幫助**；第一版的研究太模糊（數字很多但沒有成績單、計畫沒對準問題、沒量「有幫助」、看不到累積）。所以研究改成每週固定回答四件事：

1. **成績單**：曝光、追蹤、訂閱、有幫助，四個數字和上週比（後台有最近 6 週的小柱狀圖）
2. **卡在哪一步**：看到 → 進站 → 訂閱 → 留下來，每一步的比例；成長研究選一步當這週的瓶頸，計畫先處理那一步
3. **正在試什麼**：每個實驗標出處理哪一步，14 天看結果；守門是「有幫助」——好評比例掉到 70% 以下或退訂變多就停，數字再好也停
4. **學到什麼**：每個實驗結束留一行（有效／沒差／變差），一週一週累積

寫稿實驗自動跑（使用者 2026-11-28 同意）：一次只試一個，至少 5 支短影音量到發出後 24 小時才開始（2026-12-02 中文改成 v6 後重新算，只算 12/02 起的，`tool/learning.js` 的 BASELINE），使用者隨時可以按「停止，改回去」。網站改動和要使用者做的事，還是等使用者按。

## 誰負責哪一個問題

每一個問題只有一個負責的角色，不重複、不互相改對方的東西：

| 問題 | 負責 | 多久一次 | 會動什麼 | 在哪裡看 |
|---|---|---|---|---|
| 系統正常嗎（寄信、社群、短影音、部署） | **值班助理** | 每小時 | 只修壞掉的（補寄、重發、重跑、重新部署）；程式修法先放分支 | Telegram 私訊、後台〈助理〉、〈今天〉 |
| 短影音、貼文的寫法有沒有效（證據） | **學習紀錄** | 每天量、每週一整理 | `routine/playbook-shorts.md` 的證據欄；值得試的寫法交給成長研究 | 後台〈助理〉、Telegram 🧪 |
| 怎麼讓更多人看到、追蹤、訂閱、留下來 | **成長研究** | 每週一 | `research/growth-plan.json`（計畫與結果）、`research/peers.json`（成熟產品）；規則狀態只經過 `tool/plan_action.js` 改 | 後台〈研究〉、Telegram 🔎 |
| 這週發生什麼 | **週一週報** | 每週一 | 不動任何東西，只把上面幾份合成一則訊息 | Telegram 私訊、後台〈助理〉 |

原本的「短影音研究員」「成長分析師」併進成長研究（[routine/growth-prompt.txt](../routine/growth-prompt.txt)；看同類型短片那一步還是照 [routine/researcher-prompt.txt](../routine/researcher-prompt.txt) 做）。值班助理不提成長建議，成長研究不修系統；兩邊碰到同一個檔案時，值班助理只修壞掉的，不改計畫內容。

## 成長研究在做什麼

週一週報（routine `trig_01XiH2x42WJB5ZpZzi9HmiYd`，每週一台北 10:00）裡，在學習紀錄、讀者之聲之後（會用到它們）：

1. **成績單與瓶頸**：四個數字和上週比；漏斗每一步的比例，選一步當瓶頸，寫進 `research/growth/summary.json` 的 `headline`、`summary`、`bottleneck`（`step`＋一句話）。資料是 research.yml 每週一凌晨整理的 `data/research/weekly.json`（含評分）。
2. **成熟的同類型產品**（計畫的依據，重點是它們在我們的瓶頸那一步怎麼做）：每月第一個週一用網路搜尋整份重查 `research/peers.json`（每一個都要有網址、數字從哪裡來、查的日期；查不到寫 null，不估），其他週一補數字；YouTube 頻道的訂閱數每週自動抓（[tool/fetch_shorts.js](../tool/fetch_shorts.js) → `data/research/shorts.json` 的 `channels[].subscribers`）。每一個寫「和我們像在哪裡、為什麼成功、我們可以學的一件事」。這週最值得學的寫進 `summary.json` 的 `benchmark`。
3. **正在試什麼**：先收結果——看效果中的項目過了 `check_on`，用 `node tool/plan_action.js <編號> close worked|no_effect|worse "結果"` 結束（寫稿類同時改規則：有效→採用、變差→改回開始前、沒差→不採用）；守門數字變差的寫稿實驗不等 14 天直接結束。再提最多 3 項新的，至少 2 項處理瓶頸那一步，每一項寫 `stage`、依據的數字、看哪個數字、現在多少、目標多少；同時在試的最多 4 項。
4. **寫稿實驗自動開始**：週報最後跑 [tool/auto_experiment.js](../tool/auto_experiment.js)——playbook 沒有「測試中」的規則、而且至少 5 支短影音有 24 小時觀看時，自動開始排隊中效果最高的寫稿計畫（和按「開始執行」一樣，改動紀錄寫「自動開始」）；寫錯的那一項（例如規則不存在）跳過，換下一個。

完整的報告在 `research/growth/日期.md`。

## 計畫的三種類型與「開始執行」

| 類型 | 例子 | 按「▶ 開始執行」之後 | 你要做的 |
|---|---|---|---|
| 寫稿（`content`） | 中文標題改用「人名＋職稱：原話」 | 不用按：排隊，上一個寫稿實驗結束就自動開始（也可以按開始執行插隊，前提是現在沒有寫稿實驗在跑）。那一條規則改成「測試中」（沒有就新增一條），寫進〈進行中的實驗〉；隔天起每天寫短影音照著做 | 不用；不想試就按「不要試」，試到一半想停就按「停止，改回去」（規則改回開始前的狀態） |
| 網站（`build`） | 短影音落地頁第一屏加訂閱按鈕 | 叫醒雲端的 Claude（值班助理 routine，`mode: growth-task`，照 [routine/growth-task-prompt.txt](../routine/growth-task-prompt.txt)）在分支 `growth/編號` 改程式、跑檢查，Telegram 私訊對話連結 | 打開預覽網址看，回到 Claude 的對話說「合併」才上線 |
| 你做（`manual`） | IG 個人檔案加訂閱連結 | Telegram 私訊步驟 | 照步驟做完，回〈研究〉按「✓ 我做完了」 |

**網站類做完會收到什麼**（通常 10–30 分鐘）：

1. Telegram「🔍 成長計畫 G-… 的預覽好了」＋預覽網址 `https://growth-<編號小寫>.fiveminute.pages.dev/`（[.github/workflows/preview.yml](../.github/workflows/preview.yml)：分支一推上去就部署；只有這個分支的改動，沒有後台，訂閱表單不會真的送出，搜尋引擎不收錄）
2. Telegram「成長計畫 G-…：… 做好了」：改了什麼（3 行內）、要看哪一頁哪裡、Claude 的對話連結
3. 你在手機打開預覽看；可以就打開對話連結說「合併」（要改就直接說哪裡要改，Claude 改完預覽會自動更新）
4. Claude 合併上線，計畫變成「看效果中」，14 天後的週一回報結果；後台〈研究〉的「執行中」也有預覽連結

按鈕走 `POST /admin/api/plan`（擁有者、管理員才能按）→ [.github/workflows/plan.yml](../.github/workflows/plan.yml) → [tool/plan_action.js](../tool/plan_action.js)：改 `growth-plan.json` 那一項的狀態、推回 main、觸發 site.yml（GitHub 自己推的不會自動部署），約 3 分鐘後台更新，私訊結果。「不做／取消」只改狀態成 `dropped`；寫稿實驗進行中按「停止，改回去」會把規則改回開始前（新規則改成不採用），記進 playbook 的〈改動紀錄〉。編號格式不對、狀態對不上（例如已經開始了）就不改。

## 狀態

```
proposed 提案
  ├─ 不做 → dropped
  ├─ 寫稿：排隊 → 自動開始（或你按開始執行）→ measuring → 停止 → dropped（outcome stopped，規則改回去）
  ├─ 網站：你按開始執行 → running（Claude 在做）→ 你說合併 → measuring
  └─ 你做：你按開始執行 → running（等你做）→ 我做完了 → measuring
measuring 看效果（14 天，check_on；守門數字變差就提早）→ 成長研究 close → done（worked／no_effect／worse）
```

寫稿實驗的結果直接決定規則狀態（close 時改），不用另外同意；網站改動要不要拿掉，成長研究會提一項新的計畫，一樣等你按。

## 一週的樣子

| 時間 | 誰 | 做什麼 |
|---|---|---|
| 週一 00:00 | research.yml | 抓 YouTube 短片與頻道訂閱數、整理這週的數字 |
| 週一 10:00 | 週一週報 | 學習紀錄、讀者之聲、成長研究（成績單、瓶頸、收結果、新計畫）→ 自動開始下一個寫稿實驗 → 推回 main → 網站部署 → 後台〈研究〉更新 → Telegram 一則摘要 |
| 你有空時 | 你 | 後台〈研究〉看成績單；網站類、你做類按「開始執行」或「不做」 |
| 每天 | 學習紀錄 | 量寫稿實驗的觀看 |
| 14 天後的週一 | 成長研究 | 寫結果，提下一批 |

## 檔案

| 檔案 | 內容 |
|---|---|
| [research/growth-plan.json](../research/growth-plan.json) | 計畫（每一項的欄位寫在檔案的 `_說明`；顯示用的欄位要短，完整依據放 `why_more`、`metric_note`） |
| [research/peers.json](../research/peers.json) | 成熟的同類型產品 |
| [research/audience.json](../research/audience.json) | 誰在看：平台上看得到、API 抓不到的觀眾資料（使用者截圖提供）。2026-11-28 第一筆：最多人看的 FB 短影音 45 歲以上占 82%、男性較多、81% 從 Reels 推薦看到 → 落地頁 LINE 優先、字幕放大旁白放慢（playbook R7）、選題與片尾兩個寫稿實驗排隊 |
| `research/growth/summary.json`、`research/growth/日期.md` | 最新一次的總結、完整報告 |
| [tool/admin_bundle.js](../tool/admin_bundle.js) | 部署時把上面三份和 YouTube 頻道訂閱數整理進 `/admin/data/bot.json`（`plan`、`peers`、`growth`、`channels`） |
| [tool/auto_experiment.js](../tool/auto_experiment.js) | 寫稿實驗自動開始（一次一個、量得夠準才開始）；結果寫進 `research/growth/auto.json`，後台〈研究〉最上面的「每週一自動執行」顯示 |
| [tool/test_plan.js](../tool/test_plan.js) | 開始執行、停止、結束、自動開始的測試 |

## 規則

- 符合使用者的偏好：不經營社群、設定一次就自動跑、免費或很低的成本（[growth.md](growth.md)）
- 有幫助是守門：曝光和訂閱變好、但好評或退訂變差，不算進步
- 數字要有來源；樣本小（例如一週只有個位數訂閱）要寫出來，不下結論
- 不寄信、不替使用者發文或回留言、不改已寄出的期數；網站程式一定先放分支
- 隱私：計畫和報告只有加總後的數字，沒有讀者 Email、名字
