---
slug: ai-datacenter-capex
title: AI 資料中心建置成本與資本支出
kind: 概念
domains: [AI, 半導體, 能源, 雲端運算]
first_seen: 2026-10-29
last_updated: 2026-11-06
related: [gpu-compute-pricing, free-cash-flow, anthropic-ipo, oil-shock-inflation-rates, enterprise-ai-diffusion, capex-lease-accounting, australia-inflation-rba, memory-crowding-out, cloud-backlog-rpo, ai-capex-financing, data-center-politics]
---

# AI 資料中心建置成本與資本支出

## 一句話
蓋 1GW 的 AI 機房要花數百億美元，大型科技公司每季把比營業現金流還多的錢投進去，市場開始問「回本了沒」。

## 是什麼
資本支出（capex，買機器、蓋廠房的錢，會先列資產再慢慢折舊）是 AI 基礎建設的主要成本。業界常用「每 GW（十億瓦）電力容量」當作機房規模單位。

## 原理
成本由晶片（GPU／TPU）、電力與冷卻、土地與建物組成；晶片數年就要汰換，所以折舊快。總持有成本（TCO）要把建置成本與數年營運、電費加起來，和單純「建置成本」口徑不同。

## 背景
- 2026-10-29 本刊：Patel 估 1GW 建置成本從約 $40B 升到 $60B 以上（來源見 issues/2026-10-29，Chipstrat）。
- 2026-10-29 Cheeky Pint：Altman 說 1GW 五年總持有成本「先抓 $70B」，降到 $20B 會很好；他主張用機器人蓋機房、晶片廠與渦輪 [S1][S2]。

## 案例
- Alphabet 2026 Q3 資本支出 $51.4B，上年同期約 $24.0B；當季自由現金流 -$9.1B [S3][S4]。
- Amazon 2026 Q3 現金資本支出 $75.9B，全年預期約 $220B，2027「會明顯更多」[S5]。
- Alphabet 2026 全年資本支出指引 $195–205B（7 月給出），等於 Q4 要花約 $63–73B（XTB 推算）[S4]。
- Microsoft 2027 會計年度第一季購置設備支出 393.7 億美元，比一年前多一倍以上，Azure 年增 48% [S20]；7 月把 2026 年曆年資本支出指引從約 1,900 億降到約 1,750 億美元，原因是資料中心使用年限從 15 年改為 25 年、更多租約改列營業租賃，Hood 稱實際投資預期不變 [S21]。尚未起租的資料中心租約 3,291 億美元（2027–2033 會計年度起租）[S21]。
- Meta 2026 年資本支出指引 1,350–1,450 億美元，Q3 單季 349 億美元 [S22]。
- SK hynix 2026 Q3 營收 104.6 兆韓元（年增 328%）、營業利益 83.33 兆韓元；HBM 與 DRAM 售完到 2029 年，2027–28 年過半產能已簽長約 [S23]。
- Oracle 近 12 個月購置設備 757 億美元，是一年前 274 億的 2.8 倍、營業現金流的 1.6 倍；11/02 發股發債共 200 億美元，新債殖利率 7.06–8.67%（SEC 10-Q 本報計算；Oracle FWP 2026-11-02）。
2026-11-03：AMD 第三季營收 133.8 億美元（年增 45%），資料中心 85 億、年增 97%；第四季指引約 170 億（AMD 8-K）。雲端業者的設備支出在供應商端變成營收。

## 產業影響
- 事實：AWS Q3 年增 39.3%、Google Cloud 年增 103%，需求是真的 [S3][S5]。
- 觀點：XTB 認為市場「不再只因 AI 成長率就給獎勵」，開始看現金流 [S4]。
- 推論：資本支出大於營業現金流時，公司要靠發債或增資補缺口（Alphabet 當季發債約 $28.7B、增資約 $12.4B [S4]），利率越高、這筆錢越貴。

## 跨領域關聯
- [[gpu-compute-pricing]]：上游 GPU 租金漲、下游 token 價格不漲，中間層被夾。
- [[free-cash-flow]]：capex 直接從營業現金流扣掉，是 FCF 轉負的主因。
- [[anthropic-ipo]]：模型公司的算力承諾就是雲端業者的 capex 與 backlog。
- [[oil-shock-inflation-rates]]：油價→通膨→利率，決定發債蓋機房的成本。
- [[enterprise-ai-diffusion]]：企業端導入速度決定 capex 多快回收。
- [[capex-lease-accounting]]：資本支出的數字取決於租約怎麼分類，跨公司比較要先統一口徑（2026-10-31）。
- [[australia-inflation-rba]]：CommBank 把 AI 投資潮列為推高澳洲物價的原因之一（觀點）；機房建設不只受利率影響，也推升通膨（推論，週複習 2026-11-01）
- [[memory-crowding-out]]：HBM 需求吃掉一般 DRAM 產能，資料中心建置的成本有一部分轉到 PC 與手機（2026-11-01）。

## 待釐清
- （2026-11-06）州級資料中心暫停令是否成真，見 [[data-center-politics]]。
- Altman 的 $70B 是五年 TCO，Patel $60B 是建置成本，口徑不同，不能直接比。
- 各家 capex 是否含融資租賃，口徑不一。

## 來源
- [S1] Why Sam Altman is against a single…（Cheeky Pint 逐字稿）— Cheeky Pint，2026-10-29，https://cheekypint.substack.com/p/why-sam-altman-is-against-a-single（支持：$70B／$20B、機器人蓋機房；取自 issues/2026-10-30，本次未重新開啟）
- [S2] Sam Altman: robots, self-replicating data centres — TNW，2026-10-29，https://thenextweb.com/news/sam-altman-openai-robots-self-replicating-data-centres-cheeky-pint（支持：機器人蓋機房；取自 issues/2026-10-30）
- [S3] Alphabet Q3 2026 Earnings Release — Alphabet，2026-10-28，https://s206.q4cdn.com/479360582/files/doc_financials/2026/q3/2026q3-alphabet-earnings-release.pdf（支持：capex、FCF、Cloud 成長）
- [S4] Alphabet disappoints Wall Street despite record results — XTB，2026-10-28，https://www.xtb.com/en/market-analysis/alphabet-disappoints-wall-street-despite-record-results-shares-plunge-over-8-and-test-300（支持：全年指引、融資金額、觀點）
- [S5] Amazon Q3 2026 Earnings Call Transcript — The Motley Fool，2026-10-30，https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/（支持：AWS 39.3%、capex $75.9B、$220B、2027 更多）
- [S20] Microsoft earnings: Cloud growth overshadows CAPEX & FCF questions — XTB，2026-10-28，https://www.xtb.com/en/market-analysis/microsoft-results-cloud-growth-overshadows-capex-questions（支持：Q1 FY27 capex、Azure）
- [S21] Microsoft says cash will keep flowing from AI, shares rise — The Edge Malaysia，2026-07-29，https://ceomorningbrief.theedgemalaysia.com/article/2026/1194/World/21/812556（支持：使用年限改變、指引下修、未起租租約）
- [S22] Meta (Q3 Results): strong quarter, spending still a question — Hargreaves Lansdown，2026-10-22，https://www.hl.co.uk/shares/share-research/meta-q3-results-strong-quarter-spending-still-a-question（支持：Meta capex）
- [S23] SK hynix pledges to return $75 bil. to shareholders — The Korea Times，2026-10-28，https://www.koreatimes.co.kr/business/companies/20261028/sk-hynix-logs-record-q3-operating-profit-of-628-bil（支持：SK hynix 業績與長約）

## 更新紀錄
- 2026-10-31：建檔（整理自 issues/2026-10-29、2026-10-30 的 Patel／Altman 數字）；補上 Alphabet、Amazon Q3 資本支出與自由現金流（來自 issues/2026-10-31）
- 2026-10-31：週複習：釐清「TCO vs 建置成本」為本週概念 ③，串起 10/30 Altman 與 10/31 財報（來自 weekly/2026-10-31）
- 2026-10-31：v3 重新產出：補 Microsoft 使用年限調整與指引、Meta 2026 指引、SK hynix Q3 與長約（來自 issues/2026-10-31）
- 2026-11-01：週複習：TCO 併入本週概念 ⑤；新增與 australia-inflation-rba 的雙向關聯（AI 投資潮推升通膨）（來自 weekly/2026-11-01）
- 2026-11-01：新增與 memory-crowding-out 的雙向關聯（來自 issues/2026-11-01）
- 2026-11-02：三大雲端積壓訂單合計約 1.8 兆美元；台灣 Q3 投資年增 26.36%、半導體設備進口 +35.66%（中央社）；新增與 cloud-backlog-rpo 的關聯（來自 issues/2026-11-02）
- 2026-11-03：新增 Oracle 設備支出與外部融資；新關聯 ai-capex-financing（來自 issues/2026-11-03）
- 2026-11-04：AMD 第三季資料中心營收與第四季指引（來自 issues/2026-11-04）
- 2026-11-06：選後資料中心政策風險：UBS 估 2028 年約 30% 新增容量有風險；四大雲端近 12 月設備支出 6,153 億，是一年前 1.87 倍；新關聯 data-center-politics（來自 issues/2026-11-06）
