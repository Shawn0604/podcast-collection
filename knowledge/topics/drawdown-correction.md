---
slug: drawdown-correction
title: 回撤與修正：用「距前高」比較市場壓力
kind: 概念
domains: [股票市場, 金融]
first_seen: 2026-11-06
last_updated: 2026-11-06
related: [data-center-politics]
---

# 回撤與修正

## 一句話
回撤是「從最高點跌了多少」；跌超過 10% 叫修正，超過 20% 叫熊市。

## 是什麼
- 公式：回撤（距前高）＝ 現價 ÷ 之前的最高價 − 1。
- 修正 −10%、熊市 −20% 是市場慣例，不是有經濟意義的門檻。

## 原理
- 單日漲跌受前一天影響，回撤把起點固定在高點，方便比較不同時期的壓力。
- 判讀要再看原因：利率上升造成的回撤（2022）會壓縮所有成長股估值，通常較深較久；單一政策事件造成的（2018-12、2025-04）常在政策明朗後一季內收復大半。

## 背景（歷史數據，Nasdaq 月底值，FRED NASDAQCOM）
- 2018-12：−18.2%；2020-03：−15.9%；2022-09：−32.4%（2022-12 −33.1% 為該輪最低月底）；2025-04：−11.1%。
- 2026-11-05：日收盤 24,315 對 10/6 紀錄 27,599.89，−11.9%（本報計算）[S1][S2]。

## 案例
- 2026-11-05 Nasdaq 進入修正，費城半導體指數一天 −12.25%（見 [[data-center-politics]]）。

## 限制
- 月底值低估盤中最深跌幅；不同指數的高點日期不同；回撤本身不說明原因。

## 跨領域關聯
- [[data-center-politics]]：本概念第一次用在 11/06 的晶片股修正。

## 待釐清
- 建立日資料回撤序列（快照 recent 只有 400 筆），補 2020-03、2022 的日低點。

## 來源
- [S1] FRED NASDAQCOM（data.js 快照 2026-11-05），https://fred.stlouisfed.org/series/NASDAQCOM
- [S2] Yahoo Finance 11/5 盤後，https://finance.yahoo.com/markets/live/stock-market-today-thursday-november-5-dow-sp-500-nasdaq-plunge-chip-stocks-melt-down-193726491.html

## 更新紀錄
- 2026-11-06：新建（來自 issues/2026-11-06，概念卡）
