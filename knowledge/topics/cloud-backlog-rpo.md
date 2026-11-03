---
slug: cloud-backlog-rpo
title: 雲端積壓訂單（RPO）：已簽約、未認列的營收
kind: 概念
domains: [雲端運算, AI, 金融]
first_seen: 2026-11-02
last_updated: 2026-11-03
related: [free-cash-flow, ai-datacenter-capex, memory-crowding-out, gpu-compute-pricing, ai-capex-financing]
---

# 雲端積壓訂單（RPO）

## 一句話
客戶已簽約但公司還沒認列的營收；它證明未來需求，但不是今天的現金，而且只有一部分會在一年內變成營收。

## 是什麼
RPO（remaining performance obligations，剩餘履約義務）＝已開票未認列（遞延營收）＋已簽約未開票；12 個月內會認列的稱為短期 RPO，13 個月以後為長期 [S1]。

## 原理
客戶簽多年期算力合約 → 積壓訂單增加 → 雲端廠先買晶片、蓋機房（現金流出）→ 服務交付後才逐月認列營收。所以 AI 擴張期常見「營收與積壓訂單大增、自由現金流為負」。Microsoft 10-Q 寫明估計 RPO 分配「可能涉及重大判斷」[S4]。

## 背景
2026 年第二季：AWS 積壓訂單 4,960 億、Google Cloud 5,140 億、Microsoft 商用 RPO 6,780 億（見延伸閱讀 TIKR、[S3]）。

## 案例
- 2026 Q3 Microsoft 商用 RPO 6,770 億美元、年增 73%；Azure 年增 48% [S2]；約 30% 在 12 個月內認列 [S4]。
- 2026 Q3 AWS 積壓訂單 5,780 億（一年前約 2,000 億），AWS 營收年增 39% [S5][S6]。
- 2026 Q3 Google Cloud 積壓訂單 5,610 億（上季 5,140 億），營收年增 103%；財務長稱略高於 55% 在 24 個月內認列 [S3]。
- 三家合計約 1.8 兆美元（本報加總，口徑不同）。
- 據 24/7 Wall St.（2026-11-02），Oracle 積壓訂單 6,640 億美元；Oracle 以此支撐 11/02 股債 200 億美元融資（本報 11/03 深度研究）。

## 產業影響
事實：Amazon 近 12 個月自由現金流 −424 億 [S6]；台灣 Q3 投資年增 26.36% [S7]。推論：積壓訂單集中在少數 AI 客戶時，客戶縮減用量的風險會同時打到營收預期與設備投資。

## 跨領域關聯
- [[free-cash-flow]]：積壓訂單先帶來設備支出，自由現金流先負後正（推論）。
- [[ai-datacenter-capex]]：積壓訂單是雲端廠增加資本支出的理由。
- [[memory-crowding-out]]：Amazon 調高設備預算，理由之一是記憶體成本 [S5]。
- [[gpu-compute-pricing]]：積壓訂單代表長約價格已鎖定，對算力價格的影響待追。

## 待釐清
- 各家積壓訂單的客戶集中度（Microsoft 未揭露單一客戶占比）。
- Amazon 第三季單季設備支出：773 億（DataStudios）與 759 億（BeInCrypto）口徑不同。

## 來源
- [S1] Remaining Performance Obligations — Ordway，https://ordwaylabs.com/glossary/remaining-performance-obligations（支持：定義）
- [S2] Microsoft Azure revenue jumps 48% — Business News Today，2026-10-28，https://business-news-today.com/microsoft-azure-revenue-jumps-48-to-33-2bn-as-ai-backlog-reaches-677bn/（支持：Azure、RPO）
- [S3] Google's Commitments Hit $924B — FourWeekMBA，2026-10，https://fourweekmba.com/ai-googles-commitments-hit-924b-1-65x-its-cloud-backlog/（支持：Google 積壓訂單、24 個月比例）
- [S4] Microsoft Backlog Holds at $677B; 12-Month Slice Is $203B — FourWeekMBA，2026-10，https://fourweekmba.com/ai-microsoft-backlog-holds-at-677b-12-month-slice-is-203b/（支持：12 個月內約 30%）
- [S5] Amazon's $578 Billion AWS Backlog — BeInCrypto（Mitrade），2026-10-30，https://www.mitrade.com/insights/news/live-news/article-3-2217322-20261030（支持：AWS 積壓訂單、產能、預算調整）
- [S6] Amazon.com Announces Third Quarter Results — Amazon IR，2026-10-29，https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/（支持：AWS、設備支出、自由現金流）
- [S7] Taiwan Q3 GDP growth hits 14.36% — Focus Taiwan，2026-10-30，https://focustaiwan.tw/business/202610300021（支持：台灣投資）

## 更新紀錄
- 2026-11-02：新建（來自 issues/2026-11-02）
- 2026-11-03：新增 Oracle RPO 6,640 億（單一來源）；新關聯 ai-capex-financing（來自 issues/2026-11-03）
