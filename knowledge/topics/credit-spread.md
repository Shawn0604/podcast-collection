---
slug: credit-spread
title: 信用利差：借錢的風險價格
kind: 概念
domains: [金融, 債券]
first_seen: 2026-11-03
last_updated: 2026-11-05
related: [ai-capex-financing, monetary-policy-lag, free-cash-flow, geopolitical-risk-premium]
---

# 信用利差

## 一句話
公司債殖利率減同期限美債殖利率，是投資人為違約風險多要的報酬。

## 是什麼
- 公式：信用利差＝公司債殖利率 − 同期限美債殖利率；常用基點（bp，1bp＝0.01 個百分點）。
- 投資等級：BBB-（Moody's Baa3）以上；以下是高收益債（垃圾債）。
- 指數常用「選擇權調整利差（OAS）」：扣掉可提前贖回等選擇權價值後的利差，和單一債券對單一美債的利差算法不同。

## 原理
- 借錢總成本＝無風險利率＋信用利差；兩者可能同時變動，要分開看是哪一個推升成本。
- 景氣轉差、違約預期上升或債券供給大增時利差擴大；利差擴大通常和股市下跌同時發生（不一定是因果）。
- 期限越長，利差通常越大（投資人承擔更久的不確定）。

## 判讀規則與歷史數據
- 美國高收益債利差（FRED BAMLH0A0HYM2）：2026-10-29 為 3.26%，一年前 2.76%；近 3 年平均 3.07%，近 3 年低點 2.63%（2026-08）、高點 4.42%（2023-10 月底）[S1]。FRED 只提供近 3 年資料。
- 例：Oracle 2033 年債殖利率 7.851% − 基準美債 4.801% ＝ 3.05 個百分點（2026-11-02）[S2]。

## 限制
- 利差也受流動性、發行量、存續期間影響，不只反映違約機率。
- 單一債券利差與指數 OAS 只能粗略比較；比較前統一口徑。

## 跨領域關聯
- [[ai-capex-financing]]：AI 投資外部融資的價格。
- [[monetary-policy-lag]]：Fed 利率影響無風險利率那一段。
- [[free-cash-flow]]：FCF 為負時要借錢，利差決定補缺口的成本。

- [[geopolitical-risk-premium]]：同屬風險溢價：一個是怕斷貨，一個是怕違約（2026-11-05）。

## 待釐清
- 投資等級與 BBB 級利差（BAMLC0A0CM、BAMLC0A4CBBB）已加入資料快照，下一次寫利差時補上 10 年歷史。

## 來源
- [S1] FRED BAMLH0A0HYM2 — ICE BofA 美國高收益債利差，下載 2026-11-02，https://fred.stlouisfed.org/series/BAMLH0A0HYM2（支持：高收益債利差數據）
- [S2] Oracle 定價條款（FWP）— Oracle／SEC EDGAR，2026-11-02，https://www.sec.gov/Archives/edgar/data/0001341439/000119312526443918/d87441dfwp.htm（支持：Oracle 新債殖利率與基準美債）

## 更新紀錄
- 2026-11-03：新建（來自 issues/2026-11-03，今日概念卡）
- 2026-11-05：新增與 geopolitical-risk-premium 的關聯（兩種風險溢價對照）（來自 issues/2026-11-05）
