> 12/03 當時的版本（使用者 2026-12-16：短影音回到流量最好時的設定，routine/prompt.txt 6.6 讀這份）。只改了連結路徑，內容照 12/03 的原文，不要更新。

# 短影音 v6：動畫解說（仿晶思 Chip Think 的做法）

2026-12-02 使用者：現在的影片「很不及格」，要「完全依照晶思的製作方式模仿，優點照抄，缺點補齊」、「重質不重量」。
看過兩支樣片後說「目前主板 ok，變成排程」，同一天補充「額度夠就把額度用完，可以的話每天都要發」：中文短影音 **2026-12-02 起每天一支**（週日從本週重點挑）；**2026-12-03 起每天兩支**（早上那支＋傍晚那支，各剪三支精華，見〈一天兩支〉）。英文短影音還是每天、v4。

額度：Gemini 語音每個模型每天 10 次，一支 v6 約 6–7 次（一場一次），第一個模型不夠就整支換第二個模型。排程和使用者平常用 Claude 共用 5 小時用量上限；短影音是早上那次的最後一步，撞到上限只影響影片，不影響日報。後台 `site/admin/rules.js` 的 `SHORT_DAYS` 可以改成只有某幾天做。

## 晶思的做法（照抄）

| 項目 | 做法 |
|---|---|
| 長度 | 60–85 秒，一個主題講透 |
| 刊頭 | 整支片固定：系列名＋「事件＋台灣角度的問題」（例：美國點名 14 個經濟體｜台灣要多付多少？） |
| 封面 | 第 0–1 秒：兩行大字蓋在第一個畫面上，當縮圖 |
| 每一段 | 一個證據：原文引文卡（原文＋中文、螢光筆標重點）、時間線、地圖＋金額、各方數字、規定或豁免、誰說的 |
| 出現時機 | 元素在旁白念到那一句時出現，同一場裡往下疊，不整頁換 |
| 自己的分析 | 標「本節目換算」，把算式寫出來（例：7,582.9 億 × 31.7% → 約 2,404 億美元） |
| 出處 | 每場下方一行：媒體或機構＋日期 |
| 字幕 | 一次一小句（16 字內），白色粗體，畫面 72% 高度 |
| 結尾 | 下一個要看的日期＋一個問題；最後三句：請留言（好回答的二選一）、請收藏（回來對照的日期）、固定的 LINE 道別（2026-12-02 學 Jay超人，check_short 會檢查） |

## 我們補的（缺點補齊）

- 英文原文一定附中文翻譯（讀者多數不是財經背景）
- 估算寫明算式和假設，不把估算講成事實；判斷用 note 標「本節目判斷」
- 結尾固定一句「想每天免費收到，連結在下方，明天見。」（2026-12-03 起；原本是「想每天收到，加 LINE 好友，明天見。」，警方一直宣導「加 LINE 談投資＝詐騙」，所以影片裡不說加 LINE，不做什麼寫在 FB 留言和落地頁）
- 顏色用我們的品牌（深綠底、萊姆色強調），不用晶思的金色

## short.json（`"style": "v6"`）

範例：[routine/short-example.json](../../routine/short-example.json)。和其他版型共用 `date`、`lang`、`title`（貼文標題）、`caption`、`tags`、`derived`。

| 欄位 | 說明 |
|---|---|
| `head`、`head_hl` | 刊頭：事件＋台灣角度的問題（萊姆色），合計 22 字寬內 |
| `series` | 刊頭上方的小字（例：「新聞解說｜關稅」） |
| `cover` | 片頭兩行大字，每行 7 字內 |
| `cover_num` | 選用：封面上的台灣大數字（約 6 個數字＋1 個中文字以內，例：「2,404 億」），蓋在第一個畫面的下半部，上半部透出第一場的地圖或證據（2026-12-02，學晶思） |
| `scenes` | 5–8 場。每場 `type`（`beat`，最後一場 `question`）、`lines`（旁白，每句 16 字內，全支 220–260 字；2026-12-02 一支 290 字用 gemini-2.5 念成 92.2 秒、超過 88 秒上限）、`source`（出處）、`els`（1–3 個元素） |
| `evidence` | 另外查證的事實：`{source, date, url, fact}`；`fact` 裡的數字算查得到 |

元素（`els`）共同欄位 `type`、`at`（旁白第幾句出現，從 0 算）：

| type | 欄位 |
|---|---|
| `quote` | `meta`（媒體｜日期）、`text`（原文）、`hl`（[[要標的原文, 第幾句], …]）、`zh`（翻譯） |
| `timeline` | `nodes`（[[日期, 說明], …] 2–4 個）、`steps`（每個節點第幾句亮；全部一樣＝第一句內依序亮） |
| `map` | `view`（[西經, 南緯, 東經, 北緯]）、`height`、`groups`（[{names, at, tone: red｜acc}]，國名見 [tool/explainer/countries.json](../../tool/explainer/countries.json)）、`labels`（[{name, text, sub, at, big, dx, dy}]，big＝主角加圈）、`arc`（選用） |
| `counter` | `label`、`value`（數字）、`decimals`、`suffix`、`count_at`（數字開始跳的句子） |
| `bars` | `label`、`items`（[[名稱, 數值, 顯示文字, 第幾句, hl｜dim], …] 2–6 列） |
| `formula` | `label`（「本節目換算」）、`expr`（算式）、`result` |
| `checks` | `items`（[[標題, 說明, 第幾句], …] 1–3 項） |
| `entity` | `name`、`sub`、`link`（接在上一個下面） |
| `split` | `cols`（[[標籤, 數字, warn?, 第幾句], …] 2 欄） |
| `block` | `from`、`to`、`stamp`（紅色印章字）、`stamp_at` |
| `route` | `nodes`（2–3 站）、`steps` |
| `chips` | `items`（1–4 個）、`label`、`tone: warn` |
| `note` | `label`、`text` |
| `datecard` | `date`、`text` |
| `question` | `small`、`big`、`hl`（最後一場一定要有） |

## 程式（tool/explainer）

short.yml 照原本的流程跑 `tool/short_video.py`；看到 `"style": "v6"` 就交給 tool/explainer（只有 v6 才在 tool/explainer `npm install`）：

1. `voice.py`：每場念成一段（Gemini，沿用 short_video 的快取、每分鐘額度、整支換模型；語速用正常解說節奏），算出每句的開始時間
2. `render.js`：用 playwright-core＋runner 內建的 Chrome，把 `player.html` 一格一格截圖（畫面只由秒數決定，每格都能重現），接上旁白做成 MP4；`maps.js` 預先算好地圖
3. 超過 88 秒就不發（Facebook Reels 上限 90 秒）；內容太高的場會自動縮小並在紀錄裡提醒

本機試做：`cd tool/explainer && npm install`，再 `TTS_ENGINE=edge python3 tool/short_video.py issues/日期 輸出資料夾`（edge 的聲音只能自己聽）；只截幾格：`node tool/explainer/render.js 稿子.json 工作資料夾 x.mp4 --stills 1,5,12.5`。

## 開頭輪流試與短版（2026-12-02，使用者：先專注短影音、提高曝光）

為什麼：12/2 第一次抓到留存（[reach.md](../../docs/reach.md)）——FB 中文短影音大多只被看 6–7.5 秒（12–17%），觀看最多的 8,531 次那支 15.6 秒（32%）；Instagram 77% 的人前 3 秒就滑走。平台先推給一小群人試看，看得久才再推，所以開頭的 3 秒決定曝光。

**開頭輪流試**（[tool/explainer/hooks.json](../../tool/explainer/hooks.json)）：12/3 起台北日期的「日」雙數用 `direct`、單數用 `cover`
- `cover`（原本）：封面字卡蓋 1.35 秒，0.5 秒才開口，封面在時不出字幕
- `direct`：不放封面，第 0 秒就是第一段畫面、第一句字幕，0.15 秒開口
- `tool/short_video.py` 的 `hook_of()` 決定當天版本（稿子有 `"hook"` 就照稿子）；`tool/learning.js` 的 `openingOf()` 同一套規則，`compare` 的 `opening` 一組比觀看與看完 %。test_clips.js 確認兩邊一樣
- 是畫面的差別、不是寫稿規則，所以不佔〈一次只試一個寫稿實驗〉的名額

**短版**（[tool/explainer/clips.py](../../tool/explainer/clips.py)）：中文主影片做好後，自動挑三段做成 10–25 秒的短版 `日期-c1.mp4`、`-c2.mp4`、`-c3.mp4`（和 `日期-clips.json`）。2026-12-03 起從兩支改三支（使用者：好，改成 3 支；12/2 第一支短版 FB 9,360 次觀看、看完 68%，同題材 74 秒主影片 FB 12 次）放上 fiveminute-shorts.pages.dev
- 旁白直接拿主影片每一場的 wav（`timing.json` 的 `wavs`），**不多花語音額度**
- 挑法：不剪最後一場（問題）；旁白 7–26 秒；句子裡的數字多、有計數器／長條／公式／對比的優先；「其中、所以、但是…」這種單獨看沒頭沒尾的開頭扣分；先挑不相鄰的，湊不滿三段才用分數高的相鄰段落補；沒內容的段落（分數 0 以下）不硬湊第三支，那天就只發兩支（不到兩段時照原本的挑法補到兩段）。稿子可以用 `"clips": [場次, …]`（從 0 算）指定
- 一律 `direct` 開頭；計數器第 0 秒就是完整數字、地圖第一個標示第 0 秒就亮（第一格不是 0.0 或空地圖）；片尾 1.8 秒字卡「完整版在「早上五分鐘」」
- [clips.yml](../../.github/workflows/clips.yml) 台北一大早 3、4 點（昨天傍晚那支的精華 5、6）、9 點起（早上那支的精華 1），下午 3 點起：15 點精華 2、16 點精華 3、傍晚那支完整版發出後一小時精華 4（〈一天兩支〉），由 Apps Script 每小時的 `waveTick` 經 `functions/mail/wave.js`（wave=clip）觸發（原本用 GitHub 排程，12/2 晚上那次整個沒跑，當晚手動補發）（`node tool/short_post.js issues/日期 clip 1|2|3`；傍晚那支 `issues/日期/b clip 4|5|6`），到 Facebook、Instagram Reels、YouTube Shorts；Threads 影片觀看太低、Telegram 不打擾訂閱的人，所以不發。說明文字最後一行是「早上五分鐘・精華 1｜12/2（三）」（和主影片的刊頭互不包含，判斷貼過沒不會混），Facebook 影片下面留訂閱連結 `?src=facebook_clip`
- 後台〈今天〉多一列「中文短版」（12/3 起；主影片還沒發出去時先等，不重複報）；社群紀錄 `facebook-clip`、`instagram-clip`、`youtube-clip`（六支寫同一個 key，備註寫精華 n）；reach.js 從刊頭認出短版（`extra.clip`），學習循環把短版和主影片分開比
- 風險：同一個粉專一天多三支同題材影片（每支平均觀看也要看：總觀看變多、平均沒有明顯掉，才算加得對），Facebook 可能把其中一支壓低（11/23、11/25 有過同題材英文版時中文只有 3 次的紀錄）。成長計畫 G-2026-12-02-2 會看主影片的觀看有沒有變少

## 一天兩支（2026-12-03，使用者：「那就變成 2+6，就是 1+3 1+3」）

每天兩支完整的中文影片，各剪三支精華。第二支（傍晚那支）放 `issues/日期/b/short.json`，寫 `"slot": "b"`，其他規則和早上那支一樣。

分兩段發，中午不發（使用者 2026-12-03：「可以分為一大早跟晚上發」；同一天再定時間：「一大早應該要是臺灣時間 3 點開始，晚上的話就是臺灣時間下午 3 點開始」）：

| 台北時間 | 發什麼 | 平台 | 備註 |
|---|---|---|---|
| 03 點多 | 昨天傍晚那支的精華 5 | FB、IG、YouTube | 清晨；也是美東前一天下午 2 點、歐洲前一天晚上 8 點（海外讀者） |
| 04 點多 | 昨天傍晚那支的精華 6 | 同上 | 同上 |
| 08:30 前後 | 早上那支完整版 | Threads、FB、IG、TG 中文、YouTube | routine 08:00 寫完日報才寫，沒辦法提前；11/22 最高的 8,531 次是 8 點多發的 |
| 09 點起 | 早上那支的精華 1（完整版做好後） | FB、IG、YouTube | 一大早那一段的最後一支 |
| 15 點多 | 早上那支的精華 2 | FB、IG、YouTube | 下午那一段開始 |
| 16 點多 | 早上那支的精華 3 | 同上 | |
| 17 點起 | 傍晚那支完整版（稿子推上來就發，最晚 20 點） | Threads、FB、IG、YouTube（不發 TG） | routine 15:00 那次寫，17:30 前推上 |
| 完整版發出後約一小時 | 傍晚那支的精華 4 | FB、IG、YouTube | 至少隔 45 分鐘，不和完整版擠在同一小時；最晚 21 點 |

- 時段的根據：TWNIC 2025（近 6 成每天看短影音、多數一天看好幾次）；Sprout Social 2026（FB 平日 12–20 點）、SocialPilot（Shorts 16–19 點）。找不到長輩逐小時的公開數據，**兩週後以自己的數據為準**：學習循環的 `hour` 欄位（data/learning/table.json）比較各時段
- 12/2 那支 9,360 次：發出 2 小時只有 220 次，到隔天清晨變 9,360 次：Facebook 會連推好幾個小時，發文時間決定從哪裡開始推，推多久還是看留存
- 同一件事的貼文至少隔一小時（同一個粉專同一件事連發，Facebook 會壓低其中一支，11/23、11/25 的教訓）
- 稿子：routine 15:00 那次寫完英文歐洲版接著寫（routine/prompt.txt 6.6b），17:30 前推上；不能和今天早上那支同一件事（check_short 會擋）
- 影片：推上來時 short.yml 只產生影片（`日期-b.mp4`、精華 `日期-b-c1..3.mp4`、`日期-b-clips.json`）、不發文；旁白從 **Gemini 3.8 輕量版**開始（3.8 留給早上那支，兩支各用各的模型額度，每個模型每天 10 次、一支約 7 次）
- 發文：Apps Script `waveTick` 台北 17–20 點，網站上有落地頁 `/v/日期/b/`（＝稿子推上來了）才觸發 `short.yml` post（wave=short-b）；發文時會再產生一次影片（旁白有快取，不多花額度），推上來時沒做成也補得回來
- 精華：`waveTick` 每小時看一次，照 `CLIP_PLAN`（apps-script/Code.gs）的順序，時段內、網址上已經有那一段（`日期[-b]-clips.json`）的就發；還沒有就下一小時再看，過了時段就放棄（記成 missed）。一小時只發一支。隔天 3、4 點那兩支用昨天的日期（影片還在網址上：早上那支 8 點多做好之前，網址專案不會被換掉）；精華 4 要等傍晚那支完整版發出 45 分鐘後
- 刊頭「早上五分鐘｜短影音 2｜M/D（週）」、精華「早上五分鐘・精華 4–6｜…」，和早上那支互不包含，判斷貼過沒不會混；社群紀錄 `threads-video-b`、`facebook-video-b`、`instagram-reels-b`、`youtube-shorts-b`；落地頁 `/v/日期/b/`
- 後台〈今天〉多一列「傍晚短影音」（17:00–21:00）；值班助理：只差 YouTube 時自己重發、影片工作失敗時用最新的稿子重做
- 學習循環：reach.js 從刊頭認出傍晚那支（`extra.slot`），table.json 的 `short` 寫 `b/日期`，特徵讀 `issues/日期/b/short.json`
- 要看的風險：同一個粉專一天 8 支，每支分到的推播可能變少（看每支平均觀看，不只看總數）；Claude 用量（15:00 那次多寫一支，和使用者平常用的 Claude 共用 5 小時上限）；GitHub Actions 每月免費分鐘數（私人專案）

## 發布前自我檢查（check_short 擋得到的會擋；其他每次改版型都要人眼看）

- [ ] 刊頭問題跟台灣讀者有關；開頭 5 秒內有台灣的金額或數字
- [ ] 每場有出處；每個數字在日報、`evidence` 或 `derived` 找得到（check_short）
- [ ] 「本節目換算」有需要才放（2026-12-30 起改，照 routine/prompt.txt 6.6）
- [ ] 沒有空白畫面超過 1 秒、沒有文字重疊、沒有一場縮小超過 15%（render.js 會提醒）
- [ ] 改版型時：從成品切格，和晶思的畫面並排看過
- [ ] 發布後隔天、三天後看觀看數（後台〈曝光〉），差的寫原因

樣片：handoff/短影音v6仿作_2026-12-02（黃仁勳宣誓、14 個經濟體關稅），稿子在 tool/explainer/sample-*.json。

## 每週模仿檢討（使用者 2026-12-02：「最重要的就是模仿」「請以最高標準來做」）

在使用者電腦上的 Claude 排程 `weekly-imitation-review`（每週一 14:30，使用者電腦時區 UTC+11＝台北 11:30，排在週一週報和當天短影音之後；app 沒開會在下次打開時補跑），用已登入的 Chrome 做雲端排程做不到的事：在 Facebook 上找、逐格看別人的 Reels。

**學習對象不限一個帳號**（使用者 2026-12-02：「晶思不會是唯一一個可以學習的」）。符合三點的都學：1 Facebook Reels、2 差不多的內容（財經、科技、政策的新聞解說）、3 觀看、按讚、分享最多。標準、找法和每週找到的記在 [research/benchmarks/shorts-benchmarks.json](../../research/benchmarks/shorts-benchmarks.json)。

每次：

1. 我們這週的成績：每支短影音的 24 小時／3 天觀看（`data/learning/table.json`），和前 4 週、改版前比；上次的改進有上線就比改進前後
2. 找學習對象：Facebook 影片搜尋（篩 Reel、本週）搜 10 個以上關鍵字（台股、台積電、輝達、外資、關稅、半導體、AI、升息、美股、匯率，加上這週日報的大事），排除房仲、抽獎、業配，依觀看數與互動率（讚＋留言＋分享）÷觀看排出前 10，點進影片頁讀讚、留言、分享；挑前 3 支逐格截圖（播放靜音、約每 2 秒一張）、讀貼文全文，寫下結構、節奏、畫面上的證據、開場與結尾
3. 我們這週最好和最差的各一支，用同樣方法截圖，做並排對照圖
4. 評分表（8 項 1–5 分）與差距排行（內容與結構優先於外觀，每一項附證據）；沒有明顯差距就照實說，不硬改
5. 排第一的差距做成樣片：開分支 `imitate-日期`，改 tool/explainer、寫稿說明或檢查規則，用這週真實的題材做一支樣片，和學習對象並排自己檢查至少兩輪，所有檢查都要過
6. 交付：
   - **報告推上 main**（只有資料）：`research/imitation/日期.json`（後台卡片讀這份）、`research/imitation/日期.md`（完整報告）、更新 shorts-benchmarks.json（每週前 10 名；連續兩週上榜的升為固定對象）、`notes/imitation/日期.txt`（health.yml 私訊到 Telegram「🎯 每週模仿檢討」）
   - **程式改進留在分支** `imitate-日期`，不合併到 main，等使用者說可以；合併後把 json 的 `change.status` 改成 `merged`
   - 對照圖、樣片、報告也放在使用者電腦的 handoff/模仿檢討_日期/

`research/imitation/日期.json` 的欄位：`date`、`summary`（一句結論）、`scope`（搜了哪些關鍵字、看了幾支）、`ours.text`、`top`（前 10 名：name、title、url、views、reactions、comments、shares、age、note）、`studied`（逐格拆解的：name、url）、`scores`（item、best、ours、note）、`gaps`（text、evidence）、`change`（status：awaiting／merged／dropped／none；branch；what）、`next`。第一份 2026-12-02.json 是手動試做（`trial: true`，只搜一個關鍵字）。

只看不互動（不按讚、不留言、不追蹤、不下載別人的影片檔）。
