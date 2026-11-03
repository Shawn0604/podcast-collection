---
slug: capex-lease-accounting
title: 資本支出的口徑：融資租賃與營業租賃
kind: 概念
domains: [商業, 金融, 雲端運算]
first_seen: 2026-10-31
last_updated: 2026-11-03
related: [free-cash-flow, ai-datacenter-capex, gpu-compute-pricing, australia-inflation-rba, ai-capex-financing]
---

# 資本支出的口徑：融資租賃與營業租賃

## 一句話
同一棟租來的資料中心，被歸為融資租賃就算進資本支出，歸為營業租賃就只是營業現金流裡的租金；分類改變，報表上的資本支出就跟著變，實際花的錢不一定變。

## 是什麼
依美國會計準則 ASC 842，租約只要符合任一條件就是融資租賃（finance lease，舊稱 capital lease）：所有權到期移轉、有幾乎確定行使的購買選擇權、租期涵蓋資產經濟年限的大部分（參考值 75%）、租金現值接近資產公允價值（參考值 90%）、或資產特殊到出租人沒有其他用途 [S1]。都不符合就是營業租賃（operating lease）。融資租賃等同借錢買資產，費用拆成攤銷與利息；營業租賃則是平均認列的租金費用 [S1]。

## 原理
Microsoft 的資本支出口徑包含融資租賃、不含營業租賃，這是財務長 Amy Hood 在 2026 年 7 月法說會上的說法 [S3]；她也說這項調整對 2027 會計年度營業利益只有「很小的好處」[S3]。因此租約分類直接影響「資本支出」這一行。Microsoft 自 2027 會計年度起把資料中心與辦公大樓的估計使用年限從 15 年延長到 25 年，並表示更多未來的資料中心租約會改列營業租賃 [S2][S3]。本報的理解（推論）是：資產年限變長後，同長度租約占年限的比例下降，比較不容易達到融資租賃門檻。

## 背景
AI 資料中心建設量大，雲端業者除了自己蓋，也大量向開發商長期承租。租約金額龐大，分類方式足以讓資本支出指引差上百億美元。

## 案例
Microsoft 2026 年曆年資本支出指引從約 1,900 億美元降到約 1,750 億美元，Hood 表示「除了使用年限的影響，2026 年的資本支出預期不變」[S2][S3]。截至 2026-06-30，Microsoft 另有 3,291 億美元尚未起租的租約（主要是資料中心），起租時間在 2027–2033 會計年度，租期 1–20 年，數字出自 10-K [S6]。2027 會計年度第一季公布的購置設備支出為 393.7 億美元，7 月給的同季資本支出指引（含融資租賃）是 500 億美元，兩者口徑不同 [S2][S4]（2026-10-31 v4：500 億指引本次未能重新打開 [S2] 查證，暫列待確認）。
- Oracle 執行長 Magouyrk 2026-09-10 法說：算力「不一定要由 Oracle 出資本支出」；424B5（2026-11-02）預期增加供應商融資、租賃等負債。改租會把負擔從債券轉到租約（本報 11/03 分析）。

## 產業影響
觀點：TIKR 分析師 Gian Estrada 認為重分類把成本移進營業現金流，並沒有減少支出，較低的指引美化了現金流畫面 [S5]。觀點：Morningstar 的 Dan Romanoff 認為這項調整對利潤率只是小幅加分，並不具爭議 [S3]。推論：比較 Microsoft、Alphabet、Meta 的資本支出與自由現金流前，要先確認各自是否計入租賃。

## 跨領域關聯
- [[free-cash-flow]]：營業租賃租金壓低營業現金流，資本支出變小但 FCF 不一定變好。
- [[ai-datacenter-capex]]：資本支出指引的數字取決於會計口徑。
- [[gpu-compute-pricing]]：大廠改用營業租賃租機房／算力，建設成本變成出租方的長約收入；出租方若靠高殖利率債融資，風險落在中間層（推論，週複習 2026-11-01）
- [[australia-inflation-rba]]：兩者都是換口徑看數字：央行去掉汽油用截尾平均看趨勢，投資人要把營業租賃加回才能比較各家資本支出（推論，週複習 2026-11-01）

## 待釐清
- Q1 FY27 資本支出指引 500 億美元，需用法說會逐字稿重新確認。
- Microsoft 2027 會計年度第一季含融資租賃的完整資本支出，要看 10-Q。
- Alphabet、Meta、Amazon 的資本支出是否包含融資租賃，尚未逐一核對。

## 來源
- [S1] Finance Lease: Definition, Criteria, and Example — Corporate Finance Institute，2026-01-06，https://corporatefinanceinstitute.com/resources/accounting/finance-lease（支持：判定條件、費用與現金流分類）
- [S2] Microsoft says cash will keep flowing from AI, shares rise — The Edge Malaysia，2026-07-29，https://ceomorningbrief.theedgemalaysia.com/article/2026/1194/World/21/812556（支持：使用年限改變、指引下修、未起租租約、Q1 指引 500 億）
- [S3] Microsoft holds the line on AI spending plans — CFO Dive，2026-07-30，https://www.cfodive.com/news/microsoft-holds-line-ai-spending-plans/826648/（支持：Hood 對租賃口徑的說明與原話、Romanoff 觀點）
- [S4] Microsoft earnings: Cloud growth overshadows CAPEX & FCF questions — XTB，2026-10-28，https://www.xtb.com/en/market-analysis/microsoft-results-cloud-growth-overshadows-capex-questions（支持：Q1 FY27 資本支出 393.7 億美元）
- [S5] Did Microsoft Really Cut Its Capex? Here's the Accounting Move Behind the Headline — TIKR，2026-09-29，https://www.tikr.com/blog/did-microsoft-really-cut-its-capex-heres-the-accounting-move-behind-the-headline（支持：分析師觀點、FY2026 數字）
- [S6] Microsoft has $329.1bn in uncommenced datacentre leases — BTW Media，2026-07-30，https://btw.media/en/microsoft-329-1bn-uncommenced-datacentre-leases（支持：3,291 億未起租租約、起租年度與租期，引 10-K）

## 更新紀錄
- 2026-10-31：新建（來自 issues/2026-10-31）
- 2026-10-31：v4 重新產出：3,291 億租約改引 10-K 報導 [S6]、補 Hood「很小的好處」、500 億指引標待確認（來自 issues/2026-10-31）
- 2026-11-01：週複習：列為本週概念 ②；新增與 gpu-compute-pricing、australia-inflation-rba 的雙向關聯（來自 weekly/2026-11-01）
- 2026-11-03：新增 Oracle 租賃／夥伴出資說法；新關聯 ai-capex-financing（來自 issues/2026-11-03）
