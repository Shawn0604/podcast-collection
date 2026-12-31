# 每日短影音（新聞解說）

每天一支約 45 秒、9:16 的新聞解說影片，自動貼到 Threads、Facebook 粉專、Instagram Reels、Telegram 中文頻道。使用者 2026-11-19 決定：「能發的就自動發」

- 自動判斷看的是整次 push（可能有好幾個 commit），不是只看最後一個 commit
- 和每天的圖片貼文（[mail.yml](../.github/workflows/mail.yml)）**分開**，是當天的第二則貼文。影片沒做成，圖片貼文照常
- YouTube Shorts（2026-12-02）：YouTube 11/02 取消「未審核的程式上傳一律私人」，不用審核就能自動發；設定好 `YOUTUBE_*` 才發，見 [youtube.md](youtube.md)
- TikTok 沒有自動發：未審核的程式只能發成僅自己可見
- 狀態：2026-11-19 工具與 short.yml 上線；2026-11-21 GitHub 上用範例試做通過（Leda、50.8 秒、中文字型正常），同一天 routine 加上第 6.6 節，每天自動發（週日也做，從本週重點挑；使用者 2026-11-21）
- 樣板與決策過程：`handoff/短影音樣板_2026-11-19/樣板說明.md`（不在這個 repo）
- 英文版：**2026-12-04 起停做**（使用者：「英文影片現階段我認為可以完全不做了」）。routine 不寫 issues/日期/en/short.json、short.yml 推上來不觸發、Apps Script 不定時發（`SHORT_EN_ON = false`）、後台和值班助理標成「已停做」不再等它。恢復要使用者說，改回這三處即可。以下留作紀錄。
- 英文版（2026-11-23；2026-11-25 起故事從英文美洲版挑）：英文影片，貼到**同一組** Threads、Facebook、Instagram 帳號和 Telegram 英文頻道，紐約早上 8 點發。見下面「英文版」

## 流程

```
routine 第 6.6 節 → issues/DATE/short.json（稿子＋每一場畫面的資料）→ node tool/check_short.js 通過才推
  └→ short.yml（short.json 第一次推上來、而且是台北今天那一期）
       ├ check_short.js 再檢查一次
       ├ short_video.py：Gemini 語音（每場整段念）→ Chrome 截圖每一句的畫面 → FFmpeg 交叉淡入合成 MP4＋SRT
       ├ 放上 Cloudflare Pages 專案 fiveminute-shorts：https://fiveminute-shorts.pages.dev/DATE.mp4（當天的影片＋前 6 天的中文影片、短版和縮圖 .jpg；2026-12-03 起留 7 天，給 LINE 每天附的影片用）
       └ short_post.js：Threads、Facebook、Instagram Reels、Telegram 中文頻道、YouTube Shorts（youtube.md）
```

| 檔案 | 做什麼 |
|---|---|
| [tool/short_video.py](../tool/short_video.py) | 讀 short.json 產生 `DATE.mp4`、`DATE.srt`。本機預覽：`TTS_ENGINE=edge python tool/short_video.py issues/DATE 輸出資料夾`（要 `pip install edge-tts imageio-ffmpeg`；這個聲音只能自己聽，不可發布） |
| [tool/short_images.py](../tool/short_images.py) | v5 的照片：照每一場的 image 到維基共享資源找自由授權的照片、下載、記作者與授權（short_video.py 會自動呼叫） |
| [tool/check_short.js](../tool/check_short.js) | 格式、長度、AI 套路句、旁白念得出來（沒有 11/23、符號）、數字查證 |
| [tool/short_post.js](../tool/short_post.js) | 各平台發文；`preview` 只印出貼文文字 |
| [.github/workflows/short.yml](../.github/workflows/short.yml) | 自動與手動（build＝只產生影片、post＝產生並發文；voice 選 edge＝試聽聲音，不花 Gemini 額度、只放 Artifacts） |
| [routine/short-example.json](../routine/short-example.json) | 已核可的範例：**v6 動畫解說**（2026-12-02，美國點名 14 個經濟體、台灣要多付多少；使用者看過樣片後說「主板 ok，變成排程」），見 [shorts-v6.md](shorts-v6.md)。v5 範例在 [routine/short-example-v5.json](../routine/short-example-v5.json)，v4 在 [routine/short-example-v4.json](../routine/short-example-v4.json) |

## 旁白：Gemini 語音

- Google AI Studio 的免費金鑰（不用綁信用卡），repo secret `GEMINI_API_KEY`。沒設定 short.yml 就跳過
- **聲音 Leda（年輕女聲）、模型 Gemini 3.8 Flash TTS**（2026-12-05 使用者先要女聲、參考豪享生活，選了 Despina；同天聽了說「小五太老了、聽起來有點男生」：Despina 中位數 210 Hz 但會掉到 141 Hz，風格又寫「財經節目主持人」。改做 4 個年輕女聲試聽，使用者選 1：Leda，224 Hz、不掉到低音。風格 `GEMINI_STYLE_38`、舊模型的 `V6_STYLE` 都改成「二十出頭的年輕女生，聲音明亮、甜、帶著笑意，像晚輩幫家裡長輩算帳」）。同天傍晚語速改慢：兩句風格都改成「語速比平常慢一點、從容不趕，每句講完稍微停一下」（使用者聽自我介紹片說「這個速度非常可以…之後都用這個設定」），片長約多 15–20%。人設名字「小午」。成品音量由 `voice.py` 的 `loudnorm()` 調到 -14 LUFS（之前的經過：**聲音 Despina（女聲）、模型 Gemini 3.8 Flash TTS**（2026-12-05 使用者：「我希望是女生的聲音，請參考豪享生活的女生聲音」，聽完 5 個試聽選 4：Despina〔「1 不錯但聲音很低」〕；人設名字「小午」（同天先叫「小五」，傍晚使用者改字，念起來一樣）。成品音量由 `voice.py` 的 `loudnorm()` 調到 -14 LUFS。量豪享 12/2 收盤 Reel 旁白：音高中位數 220 Hz、10–90% 在 153–304 Hz、語速和 Charon 差不多；女聲裡 Laomedeia 220 Hz、158–286 Hz、語速幾乎一樣，最接近，其次 Sulafat 225 Hz、Autonoe 223 Hz。試聽檔在 handoff/女聲試聽_2026-12-05。之前是 Charon 男聲：2026-12-02 使用者覺得原本的 Leda「有點難聽、去參考別人的」，試聽 6 種聲線後選 E：Charon）。3.8 用 Interactions API（`tts_gemini38`）：要念的文字原封不動，風格一句話放在 `speech_metadata.style`（`GEMINI_STYLE_38`：台灣口音、像財經節目主持人、自然有精神、節奏明快）。官方文件說把長篇指示塞進要念的文字是聲音飄掉最常見的原因——舊模型的寫法正是這樣（`GEMINI_STYLE` 接在文字前面），只留給退回舊模型時用。試聽檔在 handoff/聲音試聽_2026-12-02、樣片在 handoff/新聲音樣片_Charon_2026-12-02）
- 免費額度（2026-11-19 實測）：**每分鐘 3 次、每個模型每天 10 次**，台灣時間下午 4 點重置。一支 7 場＝7 次請求，程式每次間隔 21 秒
- 模型順序 `GEMINI_MODELS`：`gemini-3.8-flash-tts` → `gemini-3.8-flash-lite-tts` → `gemini-3.1-flash-tts-preview` → `gemini-2.5-flash-preview-tts`。當天額度用完（或免費方案沒有這個模型，403／404）就整支換下一個重做，一支影片不混用聲音；全部用完就失敗。每個模型的額度各自計算。本機試做可以用環境變數 `GEMINI_MODELS=gemini-3.8-flash-tts` 限定模型，**不要動到每天發片會用到的模型額度**（2026-12-02 補發就因為前一天本機試做用掉 3.1 額度而失敗過）。Charon 念得比 Leda 快：同一份 257 字的稿子 57.7 秒（Leda／3.1 是 73.5 秒）
- 旁白存在 Actions 快取：同一期重跑不會再花額度
- 額度日是台北 16:00 到隔天 16:00：傍晚那支（17:00 起）和隔天早上那支（08:30 起）吃同一天的額度，晚上在本機用 Gemini 試做或做深度解說長版（4–6 分鐘、場數多）會用掉隔天早上那支的額度。長版和晚上的試做一律用 BreezyVoice 或 `TTS_ENGINE=edge`，不要用 Gemini（2026-12-12 深夜做第一支長版時 Gemini 額度已用完，12/13 早上那支四個模型都沒額度、沒發成）
- Gemini 不給逐字時間，字幕換句的時間用「音節數 × 實際講話時間」估計，附近有停頓就對齊。拿有逐字時間的語音驗證：誤差 0.13 秒內（有停頓可對時）、0.3 秒內（完全沒停頓）
- 備案：BreezyVoice（聯發科＋台大，台灣國語，Apache 2.0，自己的機器跑）

### 旁白數字核對（2026-12-24）

使用者聽到 12/22 傍晚那支的「逾 10 億美元」念成「一億」：稿子和字幕都對，是 Gemini 念錯。`check_short.js` 只看稿子，聽不到成品。拿 12/17–12/24 已發布的 57 段回頭核對，3 段真的念錯（另外兩段：12/18 的 11.48%、13.5% 念成 1.48%、3.5%；12/19 的 0.3% 念成 3%）。

- [tool/voice_check.py](../tool/voice_check.py)：整支配好音後，每一場用 faster-whisper small（開源，在 Actions 上跑，不花 Gemini 額度）轉回文字，比對稿子裡的阿拉伯數字；數值對不上再比拼音，「十二月」寫成「是2月」不算錯；不對時再聽一次，兩次都不對才算念錯。只核對數字，不核對人名和其他字
- 念錯就重配：那一場的數字改寫成國字（10 億→十億、11.48%→百分之十一點四八）再念一次，字幕不變。一場最多 2 次、一支最多 4 次（`VOICE_RETRY`、`VOICE_RETRY_ALL`），用的是同一個模型當天剩下的額度
- 重配後還是不對、或沒辦法核對：影片照常發，同時私訊使用者（`health_notify.js` `ACTION=voice`）
- 結果記在 `日期[-b]-tts.json` 的 `voice`，執行紀錄搜尋「旁白核對」。上面 57 段加 12/24 傍晚 6 支：念錯 4 段全抓到（12/24 是 47% 念成 4.7%）、沒有誤判；之後遇到誤判，代價是多配一兩次

## short.json 格式

```json
{
  "date": "DATE",
  "title": "貼文標題，40 字內：兩個具體事實的反差，陳述句",
  "caption": "貼文說明文字：150–320 字的小短文，3–4 段，最後問觀眾一句",
  "tags": ["主題標籤", "2–4 個，不含 #"],
  "derived": [{ "value": "8%", "how": "怎麼算出來的" }],
  "scenes": [ { "type": "hook", "theme": "dark", "lines": ["旁白第一句", "第二句"], "source": "畫面下方的出處", "...": "版型欄位" } ]
}
```

- `lines`：旁白，每句同時是一則字幕（字幕會自動拿掉句尾標點、句中句號改逗號）。每場 1–3 句、每句 24 字內（建議 22 字內）；整支 140–172 字（建議 145–165；2026-11-28 起語速放慢，連同場間停頓實際約每字 0.33 秒，165 字約 54 秒；2026-11-30 一支 184 字做出 60.3 秒、超過 58 秒的上限沒發成，上限從 185 改成 172）
- `theme`：`dark`（深綠）或 `light`（紙白），深淺交替
- `at`：這個元素在第幾句出現（0 起算），讓畫面跟著旁白一步步長出來
- 文字欄位可用 `\n` 換行、`*文字*` 變強調色

| 版型 | 欄位 | 用途 |
|---|---|---|
| `hook` | `kicker`、`title`、`chips: [{label, text, at}]` | 開場：大標題問句 |
| `chart` | `kicker`、`unit`、`points: [{label, value, at}]`、`badge: {label, text, at}`、`total: {label, value, at}` | 折線：漲跌自動算（紅漲綠跌），變動最大那段標點數與 % |
| `bignumber` | `kicker`、`title`、`teaser`、`value`、`unit`、`note`、`bars: [{label, value, text, hl}]`、`at` | 大數字＋比較長條；`teaser` 是數字出現前的問句 |
| `cards` | `kicker`、`title`、`cards: [{tag, title, sub, at}]` | 時間卡片：原因、事件 |
| `chain` | `kicker`、`nodes: [{title, sub, link, at, hot}]` | 因果鏈 A → B → C；`link` 是箭頭旁的說明 |
| `takeaway` | `kicker`、`points: [{mark, title, sub}]`、`card: {title, bullets, at}` | 結論；`card` 出現時上面變淡 |
| `cta` | 只有 `lines` | 結尾：品牌、訂閱按鈕、網址、「訂閱連結在貼文下方」（固定） |

畫面放得下的上限（2026-11-21 壓力測試，超過會壓到字幕；check_short.js 會擋）：

| 版型 | 上限 |
|---|---|
| `hook` | `title` 最多 3 行、每行 9 字；`chips` 最多 2 個 |
| `chart` | `points` 最多 4 個、`label` 8 字；`kicker`＋`total` 合計 20 字；`badge.text` 10 字 |
| `bignumber` | `value`＋`unit` 11 字；`bars` 最多 3 條，`value` 是 0 以上的數字 |
| `cards` | 最多 2 張；`title` 13 字、`sub` 26 字 |
| `chain` | 最多 3 個 `nodes`；`title` 8 字、`link` 與 `sub` 14 字 |
| `takeaway` | `points` 最多 2 個（`title` 10 字、`sub` 18 字）；`card.bullets` 最多 2 條、每條 18 字 |

萬一還是放不下（例如字特別寬），short_video.py 會把那一場的畫面等比例縮小、大標題縮字，不會壓到出處和字幕

## v6 版型（使用者 2026-12-02，中文每天）

中文短影音 2026-12-02 起改成 v6 動畫解說（`"style": "v6"`），做法、元素、檢查規則都在 [shorts-v6.md](shorts-v6.md)。下面的 v5、v4 留著當紀錄（英文版還是 v4）。

## v5 版型（使用者 2026-12-01，只用到 2026-12-01；12-02 起中文改 v6）

使用者：重點是提升影片的水平，甚至要大改；指著「晶思 Chip Think」的粉專說「他的就是以單個單個來講」。看了晶思表現最好的一支（遠景機房，2,114 次觀看）：一支只講一件具體的事，畫面是那件事的真實照片（空拍、受訪者、機櫃），每幾秒換一張、標出處。我們的 v4 是深綠底加文字卡、講盤勢，所以大改兩件事：

1. **一支一個主角**：一家公司、一個人、一個地方或一個產品，加一個反直覺的事實；不做盤勢總結（寫稿規則在 routine/prompt.txt 6.6）
2. **每場一張真實照片**：米白底，中間一大張照片慢慢推近（雙數場推近、單數場拉遠），左下角標籤說這是誰、哪裡，照片下一行寫資料來源和照片作者、授權；底部大字幕。40–50 秒（v4 約 55 秒）

樣片與比較：handoff/短影音新版樣片_2026-12-01.mp4、短影音新版樣片_比較_2026-12-01.jpg。

**照片從哪來**（[tool/short_images.py](../tool/short_images.py)，在 GitHub Actions 產生影片時自動跑）：只用維基共享資源上自由授權的照片（公有領域、CC0、CC BY、CC BY-SA），記下作者與授權、畫面上標出。不用新聞台影片、新聞網站照片（晶思這樣用，但每天自動抓，被檢舉下架的風險太高）。每一場依序試：
- `file`：直接指定維基共享資源的檔名
- `wiki`：英文維基百科條目的主圖（公司、建築、地方、名人最貼題，例 "Nvidia"、"United States Capitol"、"TSMC"）
- `q`、`alt`：搜尋，檔名要包含關鍵字裡的每個英文字（2026-12-01 試做時，只用一般搜尋會搜到賓州州議會、馬德里的建築）
- 都找不到：那一場畫深綠底的圖卡（標籤、數字方塊，或 `fallback` 寫一個 v4 版型），影片照發

照片檔名帶日期與關鍵字（雲端會沿用前幾天的暫存資料夾，不能拿到前一天的照片）。

| 欄位 | 用途 | 上限 |
|---|---|---|
| `style` | `"v5"` | |
| `topic` | 畫面上方固定的主題列，`*…*` 標重點 | 18 字 |
| `scenes[].type` | 都是 `photo` | |
| `scenes[].image` | `{file, wiki, q, alt}`，英文 | |
| `scenes[].label` | 照片左下角：這是誰、哪裡（「黃仁勳｜輝達執行長」）；最後一場不用 | 22 字 |
| `scenes[].stat` | 選用，疊在照片上的數字方塊 `{text, sub, tone, at}`（tone up＝紅、down＝綠） | text 6 字、sub 14 字 |
| `scenes[].source` | 資料來源（照片出處由程式加在後面） | |
| 最後一場 `kicker`、`question` | 故事的問題，疊在照片上 | 2 行、每行 11 字 |
| 最後一句 | 固定「想每天收到，加 LINE 好友，明天見。」 | |
| 旁白 | 5–7 場，每句 22 字內，總共 130–150 字（check_short 允許 120–160） | |

**旁白念得出來**（使用者 2026-12-01：「誰會說 11/23 叫做 11 斜線 23」）：lines 同時是配音和字幕，寫成人會說的話：日期「11 月 23 日」、不用 / ~ → + = 這類符號，check_short 會擋（英文版一樣擋 11/23、= 這類）。label、stat、source 只在畫面上，可以寫 11/23。

本機試做：`TTS_ENGINE=edge python tool/short_video.py 資料夾 輸出資料夾`（要 `pip install edge-tts imageio-ffmpeg`、Chrome；v5 的換場淡入做在每一小段影片裡，舊版 FFmpeg 4.2 也能做）。雲端試做：Actions → short → Run workflow，issue 填 `example`、voice 選 `edge`（不花 Gemini 額度）。英文版暫時還是 v4（Kokoro 語音），中文版證明有效再換。

## v4 版型（使用者 2026-11-27，2026-11-28 起每天用；2026-12-02 起中文改用 v5）

學 FB 粉專「晶思 Chip Think」的影片（[handoff/短影音新版樣片_2026-11-27] 有新舊並排的樣片）。short.json 寫 `"style": "v4"` 才用；沒寫照舊（舊稿子、補發不受影響）。

- **畫布**：整支同一張深綠底（細格線），不再深淺交替（`theme` 不用寫）；上方固定主題列 `topic`（中文 18 字、英文 34 字元內，`*…*` 標出重點）
- **轉場**：同一場裡換句直接切換，只有換場短暫淡入淡出，字不會疊在一起
- **字幕**：置中白字、不加底框，數字用萊姆色
- **結尾**：`question`（故事的問題），品牌只留在左上角；最後一句固定「想每天收到，連結在貼文下方，明天見。」（英文「The free signup link is below. See you tomorrow.」）
- **顏色**：漲紅跌綠（英文版綠漲紅跌，品質準則第 14 條），用 `tone`: `up`／`down`

| 版型 | 欄位 | 用途 | 上限（中文；英文約 2.2 倍字元） |
|---|---|---|---|
| `hook` | `kicker`、`title`、`chips: [{label, text, sub, tone, at}]` | 開場：大字標題＋兩個數字方塊 | title 2 行、每行 9 字；chips 2 個（label、text 6 字，sub 10 字） |
| `grid` | `kicker`、`title`、`count`、`cols`、`mark`、`labels`、`tone`、`at`、`note`、`note_at` | 圖示數量格：連賣 9 天、14 家銀行 | count 2–12；title 12 字；note 14 字；mark 2 字；labels 各 4 字 |
| `flow` | `kicker`、`center`、`from`、`to`（各有 `title`、`sub`；from、to 另有 `label`、`tone`、`at`） | 誰流向誰：外資 →（賣出）台股 →（接手買進）投信 | title 7 字、sub 10 字、label 6 字 |
| `quote` | `kicker`、`title`、`from`、`hl`、`note`、`at` | 公告、財報、條款的關鍵一句（標亮） | title 12 字、from 30 字、hl 30 字、note 18 字 |
| `say` | `kicker`、`points: [{label, text}]`、`title`、`sub`、`at` | 本節目的判斷（萊姆框結論卡；前面的重點會變淡） | title 2 行、每行 12 字；sub 30 字；points 2 個 |
| `question` | `kicker`、`question` | 結尾：故事的問題 | 2 行、每行 11 字 |
| `chart`、`bignumber`、`cards`、`chain` | 同舊版 | 沿用；chart 改在上方用數字方塊寫每一段漲跌，線上不標 | 同舊版 |

check_short.js 看到 `"style": "v4"` 就改用這套：可用的版型、上限、最後一場是 question、最後一句固定、要有 topic。範例：[routine/short-example.json](../routine/short-example.json)（11/27 外資連賣，中文）、[routine/short-example-en.json](../routine/short-example-en.json)（英文）

## 寫稿原則（使用者 2026-11-19 兩輪回饋）

v1 太生硬（像一串新聞標題），v2 太像 AI（「不是 X 而是 Y」、「問題出在……：」、整支太工整）。現在的規則：

1. 開頭先講一個具體的人和感受，再講數字（「手上有台積電或 0050 的人，這兩天應該嚇了一跳」）
2. 一條故事線：人 → 數字 → 意外（「奇怪的是」）→ 為什麼 → 跟台灣的關係 → 一句判斷 → 道別
3. 像跟朋友講話：長短句交錯、可以有不完整的句子；自問自答最多兩次
4. 禁用：「不是 X，而是 Y」「問題出在……：」「簡單來說」「總之」「有兩件事」、破折號、三段式排比（check_short.js 會擋前幾種）
5. 數字口語化、帶比較；精確數字留在畫面上
6. 判斷要標出來：那一場的 `source` 寫「為本節目判斷，不是投資建議」
7. 結尾像人在道別（「陪你看懂一件事」「明天見」），不喊口號

### 選題、標題、貼文說明文字（使用者 2026-11-27，學 FB 粉專「晶思 Chip Think」）

他的粉專和我們差不多同時開（2026-11 初），四週 2,983 位追蹤者，Reels 一般 600–5,000 次、爆款 4–10 萬次；影片版型和我們很像，差在下面三件事：

- **選題**：把幾則新聞串成一個故事，有具名的公司或人（台灣的錢或公司 × 中國 × 美國的規定），不做單純的指數漲跌（每家媒體都在報）
- **標題**：兩個具體事實擺在一起、有轉折的陳述句，有公司名或人名、有數字。例：「14 家台資銀行借它 140 億，同一家公司也在替騰訊籌泰國的錢」（9.2 萬次）、「台達電做得出來的 800V，先用上這規格的卻是中國」（9.8 萬次）。check_short 對「……為什麼……？」會提醒
- **貼文說明文字**（`caption`）：一篇小短文，不看影片也讀得懂，每段附來源與日期，最後問觀眾一個二選一的問題（引人留言）；不放連結；另附 2–4 個 `tags`。check_short 檢查：中文 150–320 字、英文 50–110 words，以問句結尾，沒有網址、沒有 #，每行結尾不加句號，數字查得到。沒寫 caption 只提醒（舊稿子照舊格式發）

## 不撞題（使用者 2026-11-27）

同一個粉專最近已經有一支講同一件事的影片，Facebook 幾乎不推送：11/23 中文版和同一天的英文版同一個故事（中文 3 次觀看，IG 同一支 163 次），11/25 重講 11/24 的大漲（2 次）；同時期正常的是一百到八千多次。帳號沒有違規紀錄，影片也都有貼出。

- 傍晚那支發文時沿用推上來時做好的影片（2026-12-04）：做影片時在網址放 `日期-b.sha`（short.json 的 sha1），Apps Script 定時發文時指紋一樣、影片在網址上就跳過產生和上傳，直接發（以前會再做一次約 5 分鐘）；稿子改過或影片不在才重做
- 寫稿（routine 6.6、6.7）：先看前兩天的短影音標題，講過的事沒有新進展就換一件；英文版不能和當天的中文版同一件事
- check_short.js 會擋：英文版的開場數字出現在當天中文版，或兩支共用 3 個以上數字（11/20–11/27 實測：同一個故事 3–11 個，不同故事 0 個）；中英文的標題或開場大標題的主要數字和前兩天任何一支一樣。隔天接著講後續會共用不少數字但表現正常（11/26），所以跨天只比開場
- short.yml 產生影片前的複查帶 `--no-repeat`：已經推上來的稿子照樣做、照樣發
- 後台〈曝光〉和〈今天〉的「需要留意」會列出發文隔天觀看還不到 20 次的 FB 短影音（[admin.md](admin.md)）

## 數字查證（check_short.js）

畫面與旁白的每個數字，都要在最近 7 天日報的 `sections.json`、`summary.json`、`sources.json` 找得到；找不到的（自己算的、四捨五入的、更早的數據）要寫進 `derived`，`how` 說明怎麼來的。不檢查：日期、年份、12 以下的整數、`source`／`tag`／`kicker`／`label` 欄位

## 發文

| 平台 | 方式 | 不重複貼 |
|---|---|---|
| Threads | 影片貼文（`media_type=VIDEO`），標記 AI 生成 | 讀最近貼文，開頭是「早上五分鐘｜短影音｜M/D」就跳過 |
| Facebook 粉專 | Reels（`/video_reels` start → `rupload.facebook.com` 帶 `file_url` → finish `video_state=PUBLISHED`；失敗才退回 `/videos`，見 [facebook.md](facebook.md)〈短影音改用 Reels 上傳〉）；貼完由粉專在影片下面留言放訂閱連結（`/{video-id}/comments`，要 `pages_manage_engagement`；留過就不再留，失敗只寫進社群紀錄備註，不算發文失敗） | 讀最近的影片說明（`/videos`＋`/video_reels`） |
| Instagram | Reels（`media_type=REELS`，同時出現在動態），標記 AI 生成 | 讀最近貼文說明 |
| Telegram 中文頻道（英文版：英文頻道） | `sendVideo`，按鈕連到當期網頁；不置頂（置頂留給每天的日報） | 查不到舊訊息：改查後台社群紀錄，今天已貼成功就跳過（讀不到紀錄就照貼）。2026-11-23 起 |

- **貼文的樣子**（2026-11-27 起，稿子有 caption 時）：標題 → caption 短文 → 標籤（`#早上五分鐘` 加上 tags）→「資訊整理，不構成投資建議」＋刊頭「早上五分鐘｜短影音｜M/D（週）」。刊頭在最後一行，判斷貼過沒是看貼文「包含」刊頭（舊貼文刊頭在第一行，一樣認得）；和每天圖片貼文的刊頭不同，兩邊互不干擾
  - Facebook **不放連結**，訂閱連結只放在粉專自己的留言（他的爆款都沒有連結；Meta 會不會壓低帶外部連結的 Reels，官方沒明說，用 `facebook_comment` 的訂閱數來看）
  - **留言「訂閱」就私訊連結**（2026-12-03，使用者在 Meta 商業套件〈收件匣 → 自動回覆 → 留言以傳送訊息〉設好，管道 Messenger＋Instagram，關鍵字「訂閱」「我要訂閱」，私訊 `/go/line?src=fb_dm`，公開回覆「已私訊給你，請到 Messenger 查看」）：中文主影片與精華的 Facebook 說明文字多一段「想每天早上免費收到這樣的整理，在下面留言「訂閱」，Messenger 會收到訂閱連結」（`ASK_DM`，仍然沒有網址），訂閱留言也多一句「連結點不開的話，在這裡留言「訂閱」」。英文、其他平台不寫。限制：每位留言的人只會收到一則私訊；自動訊息等 15 分鐘才送；開了 Meta 的 AI 客服會暫停這個自動化。粉專的「註冊」按鈕連 `/go/line?src=fb_button`
  - **追蹤提示**（2026-12-03 成長清單 G-2026-12-03-1）：中文 Facebook、Instagram 的主影片與精華說明文字，在訂閱那段前面多一行「按「追蹤」，每天陪你看懂一件事」（`FOLLOW`）。只請人追蹤，不要求按讚、分享、標記（Meta 會壓低互動誘餌）；YouTube（那裡叫訂閱，容易和電子報訂閱混）、Threads、英文不寫
  - Threads 沒有自動留言，倒數第二段放落地頁連結；超過 500 字就拿掉標籤，再只留短文最後一段（問句）
  - Instagram 說明文字的網址不能點，照舊寫「完整內容與免費訂閱：fiveminute.today」
  - 沒有 caption 的舊稿子：刊頭＋標題（Threads、Instagram 再加連結或網址；Facebook 一樣不放連結）
- **LINE 優先**（2026-11-28）：中文落地頁第一屏是「每天早上，用 LINE 看懂財經新聞」＋「加入 LINE 好友」（只是加好友的連結，加好友就完成訂閱；不拿號碼、不輪詢，不會每位訪客都呼叫 Apps Script），Email、Telegram 的訂閱框在下面；Facebook 留言改成「加 LINE 好友或留 Email 就能免費訂閱」、Threads 說明文字「用 LINE 或 Email 免費訂閱」。英文不變（海外讀者 LINE 不普遍）。效果看成長計畫 G-2026-11-28-4（LINE 好友每週增加）
- **落地頁**（使用者 2026-11-27：FB 觀看多，但看完影片到訂閱要點好幾步）：Threads 的說明文字和 Facebook 的留言連到 `/v/DATE/`（英文 `/en/v/DATE/`），[tool/short_pages.js](../tool/short_pages.js) 部署網站時用 short.json 做：標題同影片、旁白整理成文字、出處，和首頁同一個訂閱框放在標題下面；noindex。short.json 推上來就會部署（site.yml），發文前最多等 5 分鐘，還沒上線就改連當期網頁
- 片尾：畫面「訂閱連結在貼文下方」，旁白「想每天收到，連結在貼文下方，明天見。」（成長計畫的寫稿實驗 G-2026-11-28-6 進行中時，單數日改用「連結在下方，加 LINE 每天早上收到，明天見。」，check_short 兩句都接受）（英文「The free signup link is below. See you tomorrow.」）
- 連結的來源標記：`?src=threads_short`、`facebook_comment`、`telegram_short`（`facebook_short` 是 11/27 上午到晚上說明文字還放連結時的標記；[growth.md](growth.md)）
- 每個平台失敗會重試一次；結果寫進後台社群紀錄（platform：`threads-video`、`facebook-video`、`instagram-reels`、`telegram-zh-video`、`youtube-shorts`）。有平台失敗就讓 Action 失敗，GitHub 會寄通知
- 影片規格照 Instagram Reels：H.264、AAC 48kHz 128kbps、faststart、1080×1920、30fps

## 英文版（2026-11-23）

使用者 2026-11-23 決定：英文版放在同一組社群帳號，中文早上發、英文晚一點發。不另外申請 Gemini 帳號（規避免費額度違反 Google 條款，也可能連中文版的金鑰一起被停），英文旁白改用開源的 Kokoro。

```
routine 第 6.7 節 → issues/DATE/en/short.json（"lang": "en"）→ node tool/check_short.js issues/DATE/en 通過才推（台北 18:00 那次，英文美洲版推完後，20:30 前）
  └→ short.yml（push）：只產生影片、放上 fiveminute-shorts.pages.dev/DATE-en.mp4，不發文（發文前就知道做不做得出來）
Apps Script waveTick（每小時）→ 紐約當地 8–11 點、紐約和台北是同一天、今天還沒觸發 → functions/mail/wave.js（wave=short-en）
  └→ short.yml（action=post、issue=issues/DATE/en、scheduled=yes）：重新產生影片 → 貼到 Threads、Facebook、Instagram Reels、Telegram 英文頻道
```

- **旁白**：Kokoro（[kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 0.6.1，模型 Apache 2.0，可商用），聲音 `af_heart`（美式女聲，使用者 2026-11-23 選的）。在 Actions 上跑，不花 Gemini 額度；模型檔約 340MB，第一次下載後放在 Actions 快取（`~/.cache/kokoro`）。short.json 可用 `voice` 換聲音（`af_bella`、`am_michael`、`bf_emma`…）
- **時間**：紐約早上 8 點（台北約 21:00，美國夏令時間 20:00），改 `apps-script/Code.gs` 的 `SHORT_EN_AT`。今天沒有英文稿，定時那次就跳過（不算失敗）。**只在紐約和台北是同一天時觸發**（2026-11-27 修）：冬令時間紐約上午 11 點已經是台北隔天 00 點，以前那次會去發台北隔天還沒寫的稿子（跳過），又把隔天的「已觸發」紀錄用掉，隔天紐約 8 點就不發了，11/24、11/25 因此漏發。紀錄是指令碼屬性 `wave_shorten_日期`（台北日期，2026-11-27 前叫 `wave_short-en_日期`）
- **貼文**：開頭「FiveMinute Daily | Short | Nov 23 (Mon)」，和中文版分開判斷有沒有貼過。連結到 `/en/issues/DATE/`，來源標記 `?src=threads_short_en`、`facebook_short_en`、`telegram_short_en`
- **暫停（2026-12-02～12-15，使用者「那就先停掉」）**：英文短影音不發 FB、IG、Threads，只發 YouTube 和 Telegram 英文頻道。中文粉專上的英文版每支平均只看 2 秒、看完 3–6%（[reach.md](reach.md) 短影音留存）。期間和平台在 `site/admin/rules.js` 的 `SHORT_EN_PAUSE`（short_post.js 照它跳過，後台〈今天〉照它少列）；12/16 照成長計畫 G-2026-12-02-1 比較中文短影音有沒有變好，再決定恢復或延長
- **後台紀錄**：platform `threads-video-en`、`facebook-video-en`、`instagram-reels-en`、`telegram-en-video`、`youtube-shorts-en`（名稱在 `tool/short_post.js` 的 `PLATFORMS`，`tool/test_code_gs.js` 會確認 Apps Script 收得下）。後台「今天」有一列「英文短影音」，「每一期」表多四欄
- **畫面**：同樣七種版型，字型換成 Bricolage Grotesque，品牌名 FiveMinute Daily，片尾網址 fiveminute.today/en。字幕照英文斷行，數字一樣用強調色
- **範例**：[routine/short-example-en.json](../routine/short-example-en.json)（11/23 那期，47 秒，使用者 2026-11-23 核可）。手動試做：Actions → short，issue 填 `example-en`（只產生影片、不發文）

### 英文稿規則（check_short.js 看到 `"lang": "en"` 就換這套）

| 項目 | 規則 |
|---|---|
| 位置 | `issues/DATE/en/short.json`，要有 `"lang": "en"`；`date` 是上一層資料夾的日期 |
| 長度 | 每句 20 個英文字內；整支 100–140 字（建議 110–135；af_heart 每秒約 2.9 字） |
| 結尾 | cta 兩句固定：「FiveMinute Daily. One story, made simple, every morning.」「The free signup link is below. See you tomorrow.」（2026-11-27 前是「The link's in the bio. See you tomorrow.」，舊稿照樣通過） |
| 不能有 | 中文字、全形標點；「It's not X, it's Y」、In short、Simply put、Here's the thing、two things 這類套路句；破折號 |
| 數字 | 和中文版一樣要在最近 7 天的日報找得到（中文版和 `en/` 都算），否則寫進 `derived`。英文日期（Nov 25、Dec 8–9）不算數字 |
| 標題 | `title` 90 字元內 |

畫面上限（字元數，大標題太寬會自動縮字）：

| 版型 | 上限 |
|---|---|
| `hook` | `title` 最多 3 行、每行 20 字元；`chips` 最多 2 個 |
| `chart` | `points` 最多 4 個、`label` 12 字元；`kicker`＋`total` 合計 36 字元；`badge.text` 18 字元 |
| `bignumber` | `value`＋`unit` 11 字元；`bars` 最多 3 條 |
| `cards` | 最多 2 張；`title` 30 字元、`sub` 50 字元 |
| `chain` | 最多 3 個 `nodes`；`title` 18 字元、`link` 與 `sub` 28 字元 |
| `takeaway` | `points` 最多 2 個（`title` 18、`sub` 34 字元）；`card.bullets` 最多 2 條、每條 50 字元 |

寫法（使用者 2026-11-25 改）：從當天的英文美洲版三件事挑一件（美洲版沒推成就從亞洲版或歐洲版挑），寫成英文口語；寫給美洲的英文讀者，時間用美東時間，亞洲、台灣特有的東西補幾個字；事實與數字以那一版為準。判斷那一場的 `source` 寫「… is our view, not investment advice」。

## 從數據學到的規則（2026-11-28）

每天寫稿前先讀 [routine/short-logic.md](../routine/short-logic.md)（核心出片邏輯：選題三關、刊頭與第一句、結尾、長度，每條附數字根據），再讀 [routine/playbook-shorts.md](../routine/playbook-shorts.md)：採用的照做、觀察中的只參考。規則怎麼來、怎麼變，見 [learning.md](learning.md)。

## 短影音研究員（2026-11-27）

使用者：要一個研究員告訴我有哪些同類型的短影片做得很好，可以借鑑。

```
research.yml（每週一台北 00:00）
  → tool/fetch_shorts.js：觀察名單（research/shorts-watchlist.json）每個 YouTube 頻道最新的 Shorts、觀看次數
      每支算「是這個頻道中位數的幾倍」，≥ 2.5 倍＝這個頻道裡特別成功的（用倍數，大小頻道才比得起來）
      ＋我們自己最近 14 天的短影音數字（後台「曝光」）→ data/research/shorts.json
  → Claude「週一週報」routine 的第一段（每週一台北 10:00，routine/researcher-prompt.txt；見 docs/weekly.md）
      挑 5 支值得借鑑的（只看財經、商業、科技、和錢有關的；至少 3 支來自同類頻道），說可以借什麼；對照我們自己的；下週建議最多 3 條
      → research/shorts/日期.md（完整）＋週報裡「🔎 短影片可以學什麼」一段 → health.yml 私訊到使用者的 Telegram
```

- 研究員只提建議，不改稿子規則。使用者回到那次的對話說「照第 N 條改」，它才改本文件與 routine/prompt.txt 的短影音章節
- 看得到：YouTube Shorts 的標題與觀看次數。看不到：影片內容、上傳日期、Instagram／TikTok／Facebook（要登入）。所以「為什麼做得好」是從標題與題材推測
- 觀察名單 2026-11-27 有中文 8 個（含晶思 Chip Think）、英文 12 個，都實測抓得到；2026-12-04 加 16 個台灣財經頻道、12-05 加 2 個同類。要加減頻道改 `research/shorts-watchlist.json`；研究員會在週報最後建議
- 同類（使用者 2026-12-05：長的 Reels 就算熱度很高也不算同類、我們也學不來）：watchlist 標 `peer: true` 的頻道（中文、台灣財經、畫面＋配音，不是真人主講或新聞台）、90 秒內的影片。出片邏輯的每週重算只用同類（[tool/logic_check.js](../tool/logic_check.js)、[routine/short-logic.md](../routine/short-logic.md) 第七節）
- routine：`trig_01XiH2x42WJB5ZpZzi9HmiYd`（claude.ai/code/routines「週一週報（早上五分鐘）」；2026-11-27 第一份是單獨的研究員週報，之後併進週一週報，見 [weekly.md](weekly.md)）

## 手動

- 只產生影片看看（不發文、不花額度以外的東西）：Actions → short → Run workflow，action 選 build。影片在執行紀錄的 Artifacts（short-video），也會放上 fiveminute-shorts.pages.dev
- 影片做失敗、程式修好合併之後：在那一次執行按 Re-run 就可以，會抓 main 上最新的程式（2027-01-01 起；以前會用當初的舊程式，12/31 傍晚那批因此修好了還是失敗）。配好的旁白失敗也會留著，重跑不會再花一次額度
- 補發：action 選 post（已貼過的平台都會跳過，Telegram 看後台社群紀錄）。英文版 issue 填 `issues/DATE/en`
- 今天的中文影片早上沒做成（例如兩個 Gemini 模型額度都用完）：台北 16:10 排程（額度 16:00 重置）會看網址上有沒有今天的影片，沒有就補做補發；有就跳過、不花額度。GitHub 排程晚到超過台北 23 點就不做（免得撞到隔天的新稿）
- 今天的中文影片做失敗（例如旁白太長）時，改短稿子推上 main 就會自動補做補發，不用再手動跑 post（2026-12-02 起；網址上已經有今天的影片就不重做）。影片網址找不到檔案時會回 200 的首頁，所以 short.yml 看檔案大小、short_post.js 看檔頭是不是 MP4，都不再只看狀態碼
- 檢查各平台收不收得下（不產生影片、不發文、不花 Gemini 額度）：action 選 check、issue 填 example。用網址上現有的影片：Threads、Instagram 建容器但不發布（24 小時後自己消失），Facebook 上傳成不公開再刪掉，Telegram 確認機器人在頻道能發文
- 不要在台灣時間下午 4 點之後手動 build 新稿子：Gemini 額度到隔天下午 4 點才重置，隔天早上的自動影片會跟著少額度（會自動改用第二個模型，但聲音略有差異）
