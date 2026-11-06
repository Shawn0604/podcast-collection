---
slug: memory-crowding-out
title: 記憶體排擠：AI 的 HBM 搶走 PC 與手機的記憶體產能
kind: 概念
domains: [半導體, 硬體, AI, 科技]
first_seen: 2026-11-01
last_updated: 2026-11-06
related: [ai-datacenter-capex, free-cash-flow, gpu-compute-pricing, cloud-backlog-rpo, data-center-politics]
---

# 記憶體排擠

## 一句話
AI 晶片用的 HBM 每 GB 要吃掉約三倍晶圓，記憶體廠把產能給出價高的 AI 客戶，PC 和手機用的記憶體就變少、變貴。

## 是什麼
- HBM（高頻寬記憶體）：把多層 DRAM 晶粒疊起來、放在 AI 加速器旁邊的記憶體。DDR5／LPDDR5 是 PC、伺服器、手機用的一般 DRAM。
- 排擠：同一批晶圓產能，分給 HBM 越多，一般 DRAM 越少。

## 原理
- 晶圓面積：同容量 HBM3E 約需 DDR5 三倍晶圓面積；HBM4 每顆晶粒 256 個 bank、DDR5 只有 32 個，平行讀寫需要更多資料線路、供電與矽穿孔（TSV）面積，代數越新差距越大 [S1]。
- 價格與分配：三大廠（Samsung、SK hynix、Micron）控制約 95% DRAM；AI 客戶出價高、對價格不敏感，產能流向 HBM。HBM 占全球 DRAM 晶圓估計由 2024 年約 8% 升到 2026 年 23% [S2]。
- 長約鎖定：Samsung 已與 10 家大客戶簽長約、再談 10 家，目標 2030 年涵蓋 60%–70% 產能 [S3]；被鎖住的產能不會回到現貨市場。

## 背景
- 2026-02-26 Gartner：DRAM 與 SSD 價格到 2026 年底估計累計漲 130%，PC 出貨預估年減 10.4%、手機年減 8.4% [S4]。
- 新增晶圓產出（Micron）要到 2028–2029 年 [S5]。

## 案例
- Intel 2026 Q3：營收 165 億美元年增 21%，資料中心年增 78%、PC 部門年減 5%；Q4 營收指引 150–160 億美元（預期約 171 億），毛利率指引 38%（Q3 44.1%）；財務長 Zinsner 稱 PC 放緩至少到 2027 上半年 [S3]。10/30 股價盤中最多跌 30% [S6]。
- Apple：快閃記憶體價格約為一年前五倍，TechInsights 估 2026 年 NAND 支出約 250 億美元，去年同量約 60 億 [S3]。
- 記憶體占 PC 物料成本由 2025 年 16% 升到 23%（Gartner 預估） [S4]。

- 2026-11-05 補：據 StockTitan，Qualcomm 截至 9/27 一季營收 103.2 億美元、年減 8%，手機晶片銷售年減 26%；是否與記憶體排擠有關尚未查證（待法說逐字稿）。

## 產業影響
- 事實：10/30 Dell、HPE、Super Micro 跌 6%–11%，ASML 跌逾 6%、KOSPI 跌 3.5% [S6]。
- 觀點：Seaport 的 Jay Goldberg 認為 Intel「在 15 年來最差的 PC 市場生產太多 PC 晶片」 [S6]。
- 推論：記憶體廠創紀錄的獲利，對應的是整機廠多付的料錢；新產能出來前，PC 與手機的毛利或出貨量至少一個要讓步。

## 跨領域關聯
- [[ai-datacenter-capex]]：資料中心建置是 HBM 需求來源；SK hynix 售完到 2029 是同一件事的供給面。
- [[free-cash-flow]]：Intel 今年不預期現金流轉正，PC 端成本上升加重壓力。
- [[gpu-compute-pricing]]：HBM 成本是 GPU 價格的一部分；記憶體越緊，算力成本越難降（推論）。

## 待釐清
- HBM 晶圓占比只有 Fusion Worldwide 一個來源（估計值），待 TrendForce 或原廠數字確認。
- Intel 官方新聞稿本次未能打開，Q3／Q4 數字來自 Tape Out 與 Reuters 轉載，下次補原始 8-K。

## 來源
- [S1] Micron says the silicon gap between HBM and DDR5 is widening with every generation — Tom's Hardware，2026-08-25，https://www.tomshardware.com/tech-industry/semiconductors/micron-says-the-silicon-gap-between-hbm-and-ddr5-is-widening-with-every-generation（支持：三倍晶圓、bank 數）
- [S2] Why DDR5 Prices Have Nearly Quadrupled in 2026 — Fusion Worldwide，2026-07-23，https://info.fusionww.com/blog/why-ddr5-prices-have-nearly-quadrupled-in-2026（支持：HBM 晶圓占比、市場集中度）
- [S3] Sold out, guided down — Tape Out，2026-10-30，https://tapeout.substack.com/p/sold-out-guided-down（支持：Intel 財報與指引、Samsung 長約、Apple NAND）
- [S4] Gartner Says Surging Memory Costs Will Reduce Global PC and Smartphone Shipments in 2026 — Gartner，2026-02-26，https://www.gartner.com/en/newsroom/press-releases/2026-02-26-gartner-says-surging-memory-costs-will-reduce-global-pc-and-smartphone-shipments-in-2026（支持：出貨與物料成本預估）
- [S5] 456X Evening Brief — October 31, 2026 — 404K Research，2026-10-31，https://404kresearch.substack.com/p/456x-evening-brief-october-31-2026（支持：Micron 新產能時間、10/30 市場跌幅）
- [S6] Intel warning sparks chip rout as PC weakness clouds turnaround — Global Banking & Finance Review（Reuters 稿），2026-10-30，https://www.globalbankingandfinance.com/intel-warning-sparks-chip-rout-pc-weakness-clouds-turnaround/（支持：股價、相關股、Goldberg）

## 更新紀錄
- 2026-11-01：新建（來自 issues/2026-11-01）
- 2026-11-02：據 BeInCrypto，Amazon 把 2026 設備預算由 2,000 億提高到約 2,200 億，理由之一是記憶體成本；新增與 cloud-backlog-rpo 的關聯（來自 issues/2026-11-02）
- 2026-11-05：補 Qualcomm 手機晶片衰退（待查證與記憶體排擠的關係）（來自 issues/2026-11-05）
- 2026-11-06：11/5 Micron −17.46%、SK 海力士約 −9.4%，記憶體是資料中心延後風險中跌最多的一段；新關聯 data-center-politics（來自 issues/2026-11-06）
