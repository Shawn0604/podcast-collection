# 每週複習 2026-10-31（本週：10/25–10/31）

## 本週一句話
**AI 需求是真的，現金跟不上。** 10/29 問「企業用得起來嗎」，10/30 問「機房蓋得起嗎」，10/31 的財報與油價回答「錢從哪來」——三天是同一本帳。

> 本週 issues/ 只有 10/29、10/30、10/31 三期。10/29、10/30 的網址沿用當日已查證的來源，本次未重新開啟。

## 本週重要事件（依重要性）
1. **Google Cloud 年增 103%，Alphabet 當季 FCF -$9.1B**——事實：capex $51.4B [10](https://s206.q4cdn.com/479360582/files/doc_financials/2026/q3/2026q3-alphabet-earnings-release.pdf)；同季發債約 $28.7B、增資約 $12.4B，盤後跌約 8% [11](https://www.xtb.com/en/market-analysis/alphabet-disappoints-wall-street-despite-record-results-shares-plunge-over-8-and-test-300)。為什麼重要（推論）：市場不再只看 AI 成長率，開始看現金流。（10/31）
2. **AWS 年增 39.3%，Amazon 全年 capex 約 $220B、2027 更多**——事實：backlog $578B；觀點：Jassy 對 2027–28 有「很好的能見度」 [12](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/)。為什麼重要：用 backlog 回答「何時回本」。（10/31）
3. **Intel 單日跌 29%，1974 年來最差**——事實：DCAI +78%、PC 部門 -5%、Q4 毛利指引 38.0% [8](https://www.intc.com/news-events/press-releases/detail/1786/intel-reports-third-quarter-2026-financial-results)；股價 [9](https://thestreet.com/stock-market-today/stock-market-today-dow-jones-sp-500-nasdaq-updates-oct-30-2026)。為什麼重要（推論）：AI 熱、其他需求冷時，市場懲罰更重。（10/31）
4. **Fed 維持 3.75%–4.00%，兩票主張升息**——事實：10 比 2，「通膨仍偏高」 [7](https://federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm)。為什麼重要（推論）：利率短期難降，借錢蓋機房更貴。（10/31）
5. **荷莫茲油輪再遇襲，Brent $117.56**——事實：本月約漲 15%，連續第四個月上漲 [13](https://www.thenationalnews.com/business/markets/2026/10/30/oil-prices-set-for-sharp-monthly-rise-on-hormuz-strikes-and-us-threat-to-hit-iran/)；10/30 Nasdaq -2.84%、能源股上漲 [9](https://thestreet.com/stock-market-today/stock-market-today-dow-jones-sp-500-nasdaq-updates-oct-30-2026)。為什麼重要（推論）：油價是本週利率與科技股壓力的源頭之一。（10/31）
6. **Anthropic 10/26 申報 S-1（ANT）**——事實：截至 6/30 的 12 個月營收 $19.7B（IPOScoop 報導） [6](https://www.iposcoop.com/the-ipo-buzz-anthropic-ant-proposed-files-its-s-1/)。為什麼重要（推論）：市場對「AI 花的錢值不值」的公開投票。（10/30–31）
7. **Altman：1GW 五年成本先抓 $70B，想砍到 $20B**——觀點：讓機器人蓋機房、晶片廠與渦輪，「看不見的手正在失靈」 [2](https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single) [3](https://thenextweb.com/news/sam-altman-openai-robots-self-replicating-data-centres-cheeky-pint)。為什麼重要：連 OpenAI 都覺得算力太貴。（10/30）

## 本週知識概念
1. **自由現金流（FCF）**（10/31，[[free-cash-flow]]）：FCF＝營業現金流 − 資本支出 [15](https://www.investing.com/academy/analysis/how-to-calculate-free-cash-flow)，是公司真正能配息、還債的錢。淨利把機房成本分年折舊，現金流在付款當下就扣，所以利潤好看、FCF 可以為負。例：Alphabet Q3 營收 +25%，FCF -$9.1B [10](https://s206.q4cdn.com/479360582/files/doc_financials/2026/q3/2026q3-alphabet-earnings-release.pdf)。
2. **油價→通膨→利率**（10/31，[[oil-shock-inflation-rates]]）：荷莫茲每天約 2,100 萬桶、占全球消費約 21%，繞道閒置容量約 350 萬桶 [14](https://www.eia.gov/todayinenergy/detail.php?id=61002)，所以一出事油價就跳。油價推高通膨、央行不敢降息；利率高讓遠期現金流折現後變小。例：Fed 兩張升息票 [7](https://federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm)。
3. **資料中心成本：TCO vs 建置成本**（10/30，[[ai-datacenter-capex]]）：業界用「每 GW」衡量機房規模。建置成本只算蓋好；TCO 再加數年電費與營運。Altman 的 $70B 是五年 TCO [2](https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single)，不能直接和建置成本比；晶片幾年就換，折舊快。
4. **GPU 租金 vs token 價格**（10/30，[[gpu-compute-pricing]]）：GPU 租金是成本端、token 價格是售價端，一漲一跌不矛盾。Silicon Data 推出 GPU 遠期曲線 [5](https://www.silicondata.com/news-room/silicon-data-unveils-first-gpu-forward-curve)。觀點（二手）：token 指數 5 月底起持平偏跌、CoreWeave 相關債殖利率最高約 15% [4](https://www.tmtbreakout.com/p/tmtb-podcast-intel-sam-altman-on)。中間的 neocloud 毛利最先變薄。
5. **企業 AI 擴散：單位是工作流**（10/29，[[enterprise-ai-diffusion]]）：觀點——Sankar：企業的基本單位是工作流，不是知識工作者；想靠 AI 裁員的客戶幾乎都沒達標 [1](https://stratechery.com/2026/an-interview-with-palantir-cto-shyam-sankar-about-the-ai-religious-war/)。例：排產 2 週→不到 10 分鐘（單一來源）。通用 benchmark 看不出自家流程的價值。

## 跨領域關聯
1. **油價→利率 → 自由現金流**（推論）：Brent 推高通膨、Fed 出現升息票；FCF 為負、要發債補缺口的公司借錢更貴、估值折現更重。（既有：oil-shock-inflation-rates ↔ free-cash-flow）
2. **能源與利率 → GPU 租金**（推論，本週新關聯）：GPU 租金的成本含電力與融資；油價與利率同時高時，靠高殖利率債（約 15%，二手）撐的 neocloud 最先受壓。（oil-shock-inflation-rates ↔ gpu-compute-pricing）
3. **企業擴散 → token 需求與價格**（推論，本週新關聯）：企業卡在工作流導入，token 用量長得慢、價格又在跌，中間層兩頭被夾。（enterprise-ai-diffusion ↔ gpu-compute-pricing）
4. **Anthropic IPO ↔ 自由現金流**（推論，本週新關聯）：Alphabet 營收創新高仍跌 8%，市場在問現金；S-1 會被同一把尺量。（anthropic-ipo ↔ free-cash-flow）

## 待追蹤（下週）
1. **Anthropic 路演與 S-1 原文**：觀點——Bloomberg 報導最快 11/9 那週路演（IPOScoop 轉述） [6](https://www.iposcoop.com/the-ipo-buzz-anthropic-ant-proposed-files-its-s-1/)；要核對淨損 $109.74B 是否含非現金項目、毛利口徑。
2. **11/3 美國期中選舉與荷莫茲**：事實——川普曾說選舉前不會攻擊伊朗 [13](https://www.thenationalnews.com/business/markets/2026/10/30/oil-prices-set-for-sharp-monthly-rise-on-hormuz-strikes-and-us-threat-to-hit-iran/)；看選後油價是否再跳。
3. **Intel「以色列工廠意外」**：TheStreet 說指引受其拖累 [9](https://thestreet.com/stock-market-today/stock-market-today-dow-jones-sp-500-nasdaq-updates-oct-30-2026)，Intel 新聞稿未提 [8](https://www.intc.com/news-events/press-releases/detail/1786/intel-reports-third-quarter-2026-financial-results)；待法說逐字稿確認。

## 本週測驗
1.【概念】Alphabet 營收年增 25%，當季 FCF 卻為負，主因？ A. 營收下滑 B. 資本支出大於營業現金流 C. 匯率損失 D. 稅率上升
2.【概念】Altman 的「1GW 約 $70B」指的是？ A. 晶片售價 B. 年度電費 C. 五年總持有成本 D. 單純建置成本
3.【因果】荷莫茲受阻時油價反應很大，關鍵是？ A. 美國不產油 B. 繞道閒置容量遠小於通過量 C. OPEC 解散 D. 油輪不足
4.【因果】油價上漲最可能透過哪條路壓低成長股估值？ A. 晶片缺貨 B. 通膨→利率難降→折現率高 C. 電動車普及 D. 匯率升值
5.【應用】GPU 租金漲、token 價格持平偏跌，誰最難受？ A. 晶片供應商 B. 終端使用者 C. 出租算力的 neocloud D. 電力公司
6.【應用】依 Sankar，企業導入 AI 最該從哪裡下手？ A. 直接裁減知識工作者 B. 挑 benchmark 最高的模型 C. 重做一條具體工作流並自建評測 D. 先買更多 GPU
7.【判斷】哪一句是「推論」而非事實？ A. Fed 投票 10 比 2 B. AWS 年增 39.3% C. 利率越高，市場越急著看 backlog 轉現金 D. Brent $117.56
8.【判斷】「Jassy 對 2027–28 有很好的能見度」屬於？ A. 事實 B. 當事人觀點 C. 本報推論 D. 官方統計
9.【跨領域】哪條鏈最能串起本週三期？ A. 油價→利率→借錢蓋機房變貴→市場要看 FCF B. 匯率→出口→PC 需求 C. 選舉→關稅→晶片 D. 人口→勞動力→薪資
10.【跨領域】Intel 同時有 DCAI +78% 與 PC -5%，最貼切的解讀？ A. AI 需求退燒 B. AI 很熱但其他需求轉弱，市場懲罰變重 C. 晶片價格崩跌 D. 純屬會計調整

### 答案與解析
1. B：capex $51.4B 超過營業現金流，FCF -$9.1B。指回 10/31 主題一 [10](https://s206.q4cdn.com/479360582/files/doc_financials/2026/q3/2026q3-alphabet-earnings-release.pdf)。
2. C：Altman「先抓 $70B」是五年 TCO 工作假設。指回 10/30 Cheeky Pint、概念 3 [2](https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single)。
3. B：約 2,100 萬桶／日通過、閒置繞道約 350 萬桶。指回 10/31 主題二 [14](https://www.eia.gov/todayinenergy/detail.php?id=61002)。
4. B：Fed「通膨仍偏高」、兩票升息；利率高壓低遠期現金流現值。指回 10/31 情報 4 [7](https://federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm)。
5. C：成本漲、售價不漲，中間層被夾。指回 10/30 Monetary Matters（二手） [4](https://www.tmtbreakout.com/p/tmtb-podcast-intel-sam-altman-on)。
6. C：Sankar：單位是工作流，裁員多半沒達標，benchmark 不可靠。指回 10/29 [1](https://stratechery.com/2026/an-interview-with-palantir-cto-shyam-sankar-about-the-ai-religious-war/)。
7. C：A、B、D 有原始資料；C 是前提下的推論。指回 10/31 主題一產業影響。
8. B：CEO 法說會說法，屬當事人觀點。指回 10/31 情報 3 [12](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/)。
9. A：10/30 機房成本 + 10/31 油價／利率與市場轉看 FCF。指回本週跨領域關聯 1 [11](https://www.xtb.com/en/market-analysis/alphabet-disappoints-wall-street-despite-record-results-shares-plunge-over-8-and-test-300)。
10. B：AI 伺服器熱、PC 冷，股價單日跌 29%。指回 10/31 情報 1 [8](https://www.intc.com/news-events/press-releases/detail/1786/intel-reports-third-quarter-2026-financial-results)。

## 資料來源
1. [An Interview with Palantir CTO Shyam Sankar About the AI Religious War](https://stratechery.com/2026/an-interview-with-palantir-cto-shyam-sankar-about-the-ai-religious-war/) — Stratechery，2026-10-29，Podcast。支持：概念 5：企業單位是工作流、靠 AI 裁員的客戶幾乎沒達標、排產 2 週→10 分鐘、對 benchmark 失去信心（10/29）
2. [Why Sam Altman is against a single…（Cheeky Pint 逐字稿）](https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single) — Cheeky Pint，2026-10-29，Podcast。支持：事件 7、概念 3／4：1GW 五年 TCO 抓 $70B、目標 $20B；每 GW 收入會下降；token 是假單位（10/30）
3. [Sam Altman: robots, self-replicating data centres](https://thenextweb.com/news/sam-altman-openai-robots-self-replicating-data-centres-cheeky-pint) — The Next Web，2026-10-29，新聞。支持：事件 7：機器人蓋機房、晶片廠與渦輪；「看不見的手正在失靈」（10/30）
4. [TMTB Podcast Intel: Sam Altman on…（含 Monetary Matters／Steve Hou 摘要）](https://www.tmtbreakout.com/p/tmtb-podcast-intel-sam-altman-on) — TMTB／Ethmos AI，2026-10-29，專家分析。支持：概念 4：token 價格指數 5 月底起持平偏跌、CoreWeave 相關債殖利率最高約 15%（二手，10/30）
5. [Silicon Data unveils first GPU forward curve](https://www.silicondata.com/news-room/silicon-data-unveils-first-gpu-forward-curve) — Silicon Data，2026-10，官方。支持：概念 4：GPU 遠期曲線，算力像大宗商品報價（10/30）
6. [The IPO Buzz: Anthropic (ANT Proposed) Files its S-1](https://www.iposcoop.com/the-ipo-buzz-anthropic-ant-proposed-files-its-s-1/) — IPOScoop，2026-10-26，新聞。支持：事件 6、待追蹤 1：10/26 申報 S-1、代號 ANT、TTM 營收 $19.7B、最快 11/9 那週路演（轉述 Bloomberg）（10/31）
7. [Federal Reserve issues FOMC statement (October 28, 2026)](https://federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm) — Federal Reserve，2026-10-28，官方。支持：事件 4、概念 2：維持 3.75%–4.00%、10 比 2、Cook 與 Hammack 主張升息、「通膨仍偏高」（10/31）
8. [Intel Reports Third-Quarter 2026 Financial Results](https://www.intc.com/news-events/press-releases/detail/1786/intel-reports-third-quarter-2026-financial-results) — Intel，2026-10-29，官方。支持：事件 3：DCAI +78%、PC 部門 -5%、Q4 毛利指引 38.0%（10/31）
9. [Stock Market Today (Oct. 30, 2026): Intel, Reddit are latest tech earnings casualties as Nasdaq sinks nearly 3%](https://thestreet.com/stock-market-today/stock-market-today-dow-jones-sp-500-nasdaq-updates-oct-30-2026) — TheStreet，2026-10-30，新聞。支持：事件 3、5：Intel 收跌 29%（1974 年來最差）、Nasdaq -2.84%、能源股上漲、Hathorn 觀點（10/31）
10. [Alphabet Announces Third Quarter 2026 Results (earnings release)](https://s206.q4cdn.com/479360582/files/doc_financials/2026/q3/2026q3-alphabet-earnings-release.pdf) — Alphabet，2026-10-28，官方。支持：事件 1、概念 1：Cloud $30.7B +103%、capex $51.4B、當季 FCF -$9.1B（10/31）
11. [Alphabet disappoints Wall Street despite record results, shares plunge over 8% and test $300](https://www.xtb.com/en/market-analysis/alphabet-disappoints-wall-street-despite-record-results-shares-plunge-over-8-and-test-300) — XTB，2026-10-28，專家分析。支持：事件 1、概念 1：發債約 $28.7B、增資約 $12.4B、盤後跌約 8%、市場改看現金流（10/31）
12. [Amazon (AMZN) Q3 2026 Earnings Call Transcript](https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/) — The Motley Fool（法說會逐字稿），2026-10-30，新聞。支持：事件 2：AWS $46.0B +39.3%、全年 capex 約 $220B、2027 更多、backlog $578B（10/31）
13. [Oil prices set for sharp monthly rise on Hormuz strikes and US threat to hit Iran](https://www.thenationalnews.com/business/markets/2026/10/30/oil-prices-set-for-sharp-monthly-rise-on-hormuz-strikes-and-us-threat-to-hit-iran/) — The National，2026-10-30，新聞。支持：事件 5、待追蹤 2：Brent $117.56、月漲約 15%、油輪遇襲、川普稱 11/3 選舉前不攻擊（10/31）
14. [The Strait of Hormuz is the world's most important oil transit chokepoint](https://www.eia.gov/todayinenergy/detail.php?id=61002) — U.S. Energy Information Administration，2023-11-21，官方。支持：概念 2：每日約 2,100 萬桶、全球消費 21%、繞道閒置容量約 350 萬桶／日（10/31）
15. [How to Calculate Free Cash Flow](https://www.investing.com/academy/analysis/how-to-calculate-free-cash-flow) — Investing.com，2026-04-23，技術文件。支持：概念 1：FCF＝營業現金流−資本支出（10/31）

## 延伸閱讀
- **入門**：[How to Calculate Free Cash Flow](https://www.investing.com/academy/analysis/how-to-calculate-free-cash-flow) — Investing.com。本週最核心的概念：一頁看懂 FCF 公式與怎麼從現金流量表算
- **深入**：[Why Sam Altman is against a single…（Cheeky Pint 逐字稿）](https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single) — Cheeky Pint。讀「Compute」與「Revenue per gigawatt」兩段，理解機房成本從哪來
- **深入**：[The Strait of Hormuz is the world's most important oil transit chokepoint](https://www.eia.gov/todayinenergy/detail.php?id=61002) — U.S. EIA。官方數據：油價為何對海峽這麼敏感
- **產業**：[An Interview with Palantir CTO Shyam Sankar About the AI Religious War](https://stratechery.com/2026/an-interview-with-palantir-cto-shyam-sankar-about-the-ai-religious-war/) — Stratechery。需求端的答案：企業怎麼把 AI 接進工作流，capex 才回得了本

本報是資訊整理與學習用途，不是投資建議。
