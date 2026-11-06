---
slug: ai-capex-financing
title: AI 投資的外部融資：本業現金不夠時，錢從哪裡來
kind: 概念
domains: [AI, 金融, 雲端運算]
first_seen: 2026-11-03
last_updated: 2026-11-06
related: [free-cash-flow, ai-datacenter-capex, cloud-backlog-rpo, capex-lease-accounting, credit-spread, monetary-policy-lag, data-center-politics]
---

# AI 投資的外部融資

## 一句話
AI 機房的設備支出超過本業現金時，缺口要靠發債、發股或租賃補；市場要求的利率決定這輪投資能走多快。

## 是什麼
- 資金缺口＝營業現金流 − 購置設備（即負的自由現金流）。
- 補缺口的方式：帳上現金 → 發債（要付利息、受評等約束）→ 發股（稀釋舊股東）→ 租賃／供應商融資／合作夥伴出資（負擔換科目）。
- 融資順序理論（pecking order）：公司通常先用內部資金，再借錢，最後才發股；同時發股發債代表前兩步空間都用得很滿。

## 原理
- 借錢總成本＝無風險利率（美債）＋信用利差（見 [[credit-spread]]）。
- 負債越高、評等越接近投資等級下緣（BBB-／Baa3），利差越大；掉出投資等級時，許多機構投資人不能持有，成本跳升。
- 發股可以降低負債比、保住評等，但股數增加會壓低每股盈餘。

## 背景
- 2016–2021 會計年度 Oracle 每年設備支出 12–21 億美元；2022 年起擴大雲端基礎設施，FY2025 設備支出首次超過營業現金流（2018 年有資料以來）[S1]。
- 2026 年 2 月發債 250 億美元並簽 200 億美元股票銷售計畫 [S4][S5]。

## 案例
- Oracle 近 12 個月（至 2026-08-31）購置設備 757 億美元、營業現金流 469 億，比例 161%，差額 −287 億（本報計算）[S1]。
- 2026-11-02 同時申報 100 億美元普通股與 100 億美元公債；五期新債殖利率 7.062–8.667%，利差 2.40–3.35 個百分點；預期評等 Baa2（負向）／BBB-／BBB [S2][S3]。
- 截至 8/31 合併負債本金 2,361 億美元；新股約 7,653 萬股，占原有股數 2.5%（本報計算）[S3]。
- 據 24/7 Wall St.，第一季利息費用 14 億美元、年增 55%；積壓訂單 6,640 億美元 [S5]。
- 據 Dealroom，Oracle 表示 FY30 前資本市場再籌資以 200 億美元為限，預期 FCF 在 FY28 下半年轉正；四大雲端廠已為 AI 發債 3,620 億美元 [S6]。

## 歷史對照（固定指標，下次沿用）
| 指標 | FY2019 | FY2023 | FY2025 | 近 12 月（2026-08） |
|---|---|---|---|---|
| 購置設備（億美元） | 17 | 87 | 212 | 757 |
| 營業現金流（億美元） | 146 | 172 | 208 | 469 |
| 設備支出 ÷ 營業現金流 | 11% | 51% | 102% | 161% |
| 10 年美債（期末） | 2.14% | 3.64% | 4.41% | 4.75% |

## 產業影響
- 事實：新債利率 7–8.65%，加權平均票面 7.77%，每年利息約 7.8 億美元（本報計算）[S2]。
- 推論（本報 11/03 判斷）：已簽約的建置不會停，但新增投資會變慢、更多改用租賃或夥伴出資。前提：利差不再擴大、評等維持投資等級。

## 跨領域關聯
- [[free-cash-flow]]：資金缺口就是負的 FCF。
- [[credit-spread]]：決定借錢的風險價格。
- [[cloud-backlog-rpo]]：積壓訂單是融資時對投資人的需求證據。
- [[capex-lease-accounting]]：「不一定要 Oracle 出資本支出」＝改租，負擔換科目。
- [[ai-datacenter-capex]]：缺口的來源。
- [[monetary-policy-lag]]：Fed 利率決定基準美債殖利率。

## 待釐清
- Oracle 新債利差比 2 月高 1.45–1.75 個百分點只有 FourWeekMBA 單一來源；要用 2 月 FWP 分期條款複核。
- 積壓訂單中前幾大客戶占比、客戶預付占營業現金流多少，公司未揭露。
- 同口徑比較：明天起快照有 BBB 級利差（BAMLC0A4CBBB），比較 Oracle 7 年債利差是否高於同評等平均。

## 來源
- [S1] Oracle 10-Q（XBRL）— SEC EDGAR，季度至 2026-08-31，https://www.sec.gov/Archives/edgar/data/1341439/000119312526389274/（支持：設備支出、營業現金流、比例）
- [S2] Oracle 定價條款（FWP）— Oracle／SEC EDGAR，2026-11-02，https://www.sec.gov/Archives/edgar/data/0001341439/000119312526443918/d87441dfwp.htm（支持：新債條件與評等）
- [S3] Oracle 424B5 公開說明書 — Oracle／SEC EDGAR，2026-11-02，https://www.sec.gov/Archives/edgar/data/0001341439/000119312526442729/d181425d424b5.htm（支持：負債 2,361 億、新股與稀釋、風險因素）
- [S4] Oracle 2 月 FWP — SEC EDGAR，2026-02-02，https://www.sec.gov/Archives/edgar/data/1341439/000119312526034351/d24013dfwp.htm（支持：250 億發債）
- [S5] 24/7 Wall St.，2026-11-02，https://247wallst.com/investing/2026/11/02/oracle-declines-4-as-10-billion-bond-sale-revives-ai-debt-worries-coreweave-advances-2-microsoft-holds-steady/（支持：股票銷售計畫、利息費用、RPO）
- [S6] Dealroom，2026-11-02，https://dealroom.co/news/168869-oracle-launches-six-part-bond-sale-part-of-its-50b-ai-buildout-plan/（支持：籌資上限、FCF 轉正時間、四大發債）

## 更新紀錄
- 2026-11-03：新建（來自 issues/2026-11-03，深度研究）
- 2026-11-06：11/5 新雲（IREN、Nebius、Applied Digital）各跌逾 14%，容量延後最傷靠外部融資的公司；新關聯 data-center-politics（來自 issues/2026-11-06）
