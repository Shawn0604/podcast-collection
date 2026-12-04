# 自動實驗：每天兩支輪流試、每晚自動決定、自動套用（2026-12-05）

← 回到 [總覽](../README.md)

使用者 2026-12-05：「沒有感受到你有自動在研究，或研究完會自動去改進；參考市面上成熟的產品怎麼讓 AI 自動迭代」

## 為什麼之前感受不到

- 12/4 前一週的每一個改動，都是使用者在對話裡要求才做的；自動的部分（寫稿實驗、一鍵同意的提案、每天的成長迭代）還沒有真的改過任何一條規則
- 太慢：週一才判斷一次、每個實驗 14 天、改規則要連兩週，最快也要兩三週才看得到第一個改動
- 太多關卡：寫稿實驗要先量到 5 支、提案要按同意；格式一改（12/2 換 v6），計數就歸零重來
- 看不到：改動寫在 md 檔裡，後台〈研究〉最上面是「每週一會做什麼」，不是「做了什麼、結果如何」

## 參考的成熟產品

| 產品 | 做法 | 我們借什麼 |
|---|---|---|
| YouTube 標題、縮圖 A/B（Test & Compare） | 同時給兩三個版本，用觀看時間自動選贏家；有統計把握才叫「勝出」，沒有明顯贏家就用第一個（原本的） | 每晚用固定的指標自動決定；分不出來留原本；標籤分「勝出」「可能比較好」「看不出來」 |
| Netflix 封面、Duolingo 提醒 | 系統自己分配版本、自己挑贏家，不等人開會 | 每天兩支自動排 A、B，不用人按開始 |
| Google Ads 自動套用建議 | 自動改，但每一筆都留在異動紀錄、30 天內可以撤回 | 決定了就自動改規則，每一筆寫進〈修改紀錄〉、後台〈AI 最近自己做了什麼〉、Telegram 私訊 |
| DeepMind OPRO | 把試過的做法和分數攤給模型看，再想下一個更好的 | 每天的成長迭代讀試過的結果，再補下一個要試的（不重複試過的） |
| Meta Advantage+ 素材 | 自動組合、自動送最好的；Meta 自己說它不能取代拆組測試 | 前後比、星期比只當參考，不自動改；會自動改的只有同一天兩支一 A 一 B 的 |

## 怎麼運作

```
成長迭代（每天，Claude）── 補排隊：research/experiments.json status queued（A＝現在的做法、B＝要試的、證據、怎麼寫）
   ↓
tool/experiments.js（reach.yml 每天台北 23:30，學習紀錄之後）
   ├ queued 的自動開始（隔天起）：同一種輪法一次一個；排好今天、明天早上、傍晚各排 A 還是 B（days，排了不改）
   ├ data/research/experiments-live.json：assign（寫稿照做）、正在比的即時數字、排隊
   ↓
寫稿 routine（routine/prompt.txt 6.6、6.6b）照 assign 寫，short.json 加 exp；影片做法（visual）由 tool/short_video.py 照 days 做
   ↓
發文 → 隔天 24 小時觀看、留存進 data/learning/table.json
   ↓
tool/experiments.js 每晚重算：同一天的兩支比（B − A），bootstrap 算 B 比 A 好的機率
   ├ ≥95% 而且量到 min_n 天 → B 勝出：照 apply.B 自動改（hooks.json 固定、或在 routine/short-logic.md〈自動實驗採用的做法〉加一條）
   ├ ≤5% → A 比較好：留原本
   ├ 量到 max_n 天還分不出來 → 留原本
   └ 每個決定：short-logic.md〈修改紀錄〉一行、成長清單結案、notes/research/exp-日期.txt 私訊、後台〈研究〉最上面
```

- **同一天兩支一 A 一 B**：當天新聞大小、粉專成長、FB 推送的起伏，兩支都一樣，相減就抵掉；早上、傍晚每天（或每兩天）換，時段的差也抵掉
- **兩個實驗同時跑**：一個每天換（pattern 1）、一個每兩天換（pattern 2），四天一輪，彼此的影響會抵掉
- **指標**：會不會停下來看、會不會被推 → 24 小時觀看（取 log 相減）；開頭類 → 3 秒還在看（留存曲線第 3 秒）
- **誠實的限制**：一天只有一組，最快 5 天、最晚 10–12 天決定；只抓得到大的差（大約 1.5–2 倍以上），小的差會判「分不出來」並留原本
- **沒照排的不算**：寫稿排 B 卻沒照做（verify 對不上）、排 A 卻寫成 B，都不算進去；check_short 寫稿時就會提醒
- **觀察型**（kind observe）：改版前後比、週六對平日，不是隨機分組，只到期記結果，不自動改

## 檔案

| 檔案 | 內容 |
|---|---|
| [research/experiments.json](../research/experiments.json) | 每個實驗：A、B、怎麼分組、指標、min_n／max_n、B 贏了要改什麼（apply）、每天排到哪一組（days）、結果（result） |
| [tool/experiments.js](../tool/experiments.js) | 每晚重算、自動決定、自動套用、自動開始下一個；`--dry` 只印、`--date` 指定日期 |
| [tool/test_experiments.js](../tool/test_experiments.js) | 測試：排班、3 秒留存、找得回已知的差、決定與套用、分不出來留原本、沒照排的不算、觀察型不自動改 |
| `data/research/experiments-live.json` | 每晚的結果：assign（今天、明天每一支排哪一組、怎麼寫）、running（即時數字）、decided、queue |
| [tool/explainer/hooks.json](../tool/explainer/hooks.json) | 開頭版本；實驗決定後寫 fixed（fixed_from 起每一支都用它） |
| [routine/short-logic.md](../routine/short-logic.md) | 〈自動實驗採用的做法〉（B 勝出時自動加）、〈修改紀錄〉 |

後台〈研究〉最上面〈AI 自動改進〉：每晚、每週的自動工作上一次什麼時候跑、正在比的 A／B 即時數字和預計哪天決定、AI 最近自己做了什麼（實驗、出片邏輯修改、每週重算、成長清單、模仿檢討）
