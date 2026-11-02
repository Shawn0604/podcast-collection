---
slug: gpu-compute-pricing
title: GPU 租金與 token 價格：算力中間層的利潤擠壓
kind: 概念
domains: [AI, 雲端運算, 金融]
first_seen: 2026-10-30
last_updated: 2026-11-01
related: [ai-datacenter-capex, anthropic-ipo, oil-shock-inflation-rates, enterprise-ai-diffusion, capex-lease-accounting, memory-crowding-out, cloud-backlog-rpo]
---

# GPU 租金與 token 價格

## 一句話
租 GPU 的成本在漲、賣 token 的價格沒漲，夾在中間的雲端業者（neocloud）利潤最先被壓縮。

## 是什麼
GPU 租金是每顆 GPU 每小時的租用價格（成本端）；token 價格是模型 API 每百萬 token 的售價（售價端）。neocloud 指專門出租 GPU 算力的新興雲端公司（例如 CoreWeave）。

## 原理
成本端由晶片供給、電力與融資成本決定；售價端由模型公司之間的競爭決定。兩者是不同指數，一個漲一個跌並不矛盾，但中間層毛利會變薄。

## 背景
- Silicon Data 推出 GPU 遠期曲線，讓算力像大宗商品一樣報價 [S1]。
- Monetary Matters 訪談 Steve Hou：token 價格指數 5 月底起持平偏跌；CoreWeave 相關債券殖利率最高約 15%（二手摘要，未核對原音）[S2]。

## 案例
- Altman 稱 token 是「假單位」，不想拿它定價；每 GW 收入「應該會下降」（issues/2026-10-30）。

## 產業影響
- 觀點：主持人推算 Anthropic 毛利較近 82–83% 而非 88%（二手）[S2]。
- 推論：若售價持續不漲，議價力在晶片供應商與大型模型公司兩端，中間租算力的業者最脆弱。

## 跨領域關聯
- [[ai-datacenter-capex]]：GPU 租金是 capex 的「租用版」，兩者連動。
- [[anthropic-ipo]]：S-1 的毛利與算力承諾是這個擠壓的直接證據。
- [[oil-shock-inflation-rates]]：GPU 租金成本含電力與融資；油價與利率同時高時，靠高殖利率債撐的 neocloud 最先受壓（推論，週複習 2026-10-31）
- [[enterprise-ai-diffusion]]：企業卡在工作流導入，token 用量長得慢、價格又跌，中間層兩頭被夾（推論，週複習 2026-10-31）
- [[capex-lease-accounting]]：大廠改用營業租賃租機房／算力，建設成本變成出租方的長約收入；出租方若靠高殖利率債融資，風險落在中間層（推論，週複習 2026-11-01）
- [[memory-crowding-out]]：HBM 是 GPU 成本的一部分，記憶體越緊算力成本越難降（推論，2026-11-01）。

## 待釐清
- 15% 殖利率與 82–83% 毛利只來自二手摘要。

## 來源
- [S1] Silicon Data unveils first GPU forward curve — Silicon Data，2026-10，https://www.silicondata.com/news-room/silicon-data-unveils-first-gpu-forward-curve（支持：GPU 遠期曲線；取自 issues/2026-10-30，本次未重新開啟）
- [S2] TMTB Podcast Intel: Sam Altman on… — TMTB／Ethmos AI，2026-10-29，https://www.tmtbreakout.com/p/tmtb-podcast-intel-sam-altman-on（支持：token 指數、15%、82–83%；二手）

## 更新紀錄
- 2026-10-31：建檔（整理自 issues/2026-10-30、2026-10-31）
- 2026-10-31：週複習：新增與 oil-shock-inflation-rates、enterprise-ai-diffusion 的雙向關聯（來自 weekly/2026-10-31）
- 2026-11-01：週複習：GPU 租金併入本週概念 ⑤；新增與 capex-lease-accounting 的雙向關聯（來自 weekly/2026-11-01）
- 2026-11-01：新增與 memory-crowding-out 的雙向關聯（來自 issues/2026-11-01）
