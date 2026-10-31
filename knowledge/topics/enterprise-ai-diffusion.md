---
slug: enterprise-ai-diffusion
title: 企業 AI 擴散：單位是工作流，不是人頭
kind: 概念
domains: [AI, 管理, 產品, 軟體工程]
first_seen: 2026-10-29
last_updated: 2026-11-01
related: [ai-datacenter-capex, free-cash-flow, gpu-compute-pricing]
---

# 企業 AI 擴散

## 一句話
模型已經夠強，卡關的是把 AI 接進企業的工作流程；想直接用 AI 裁員的公司大多沒達標。

## 是什麼
「擴散」（diffusion）指新技術從實驗室走進日常營運的速度與廣度。Palantir CTO Shyam Sankar 認為產業低估了這件事 [S1]。

## 原理
企業價值來自一條條工作流（排產、核保、客服），導入要重做流程、資料與權限，而不是把「知識工作者」一對一替換掉。通用 benchmark 無法反映自家流程，所以要做自己的評測。

## 背景
- 2026-10-29 Stratechery 訪談 Sankar；同日本刊另引 Nadella「算力會商品化、價值在自家評測」（20VC）。

## 案例
- Sankar 舉客戶零件廠排產計畫從 2 週縮到不到 10 分鐘（受訪者本人說法，單一來源）[S1]。
- Sankar：想用 AI 砍人頭的客戶幾乎都沒達標；他已對 benchmark 失去信心 [S1]。

## 產業影響
- 觀點（Sankar）：懂流程、會做評測的人才稀缺 [S1]。
- 推論：雲端業者的 capex 能不能回本，最終看企業端擴散速度。

## 跨領域關聯
- [[ai-datacenter-capex]]：需求端擴散慢，供給端 capex 回收就慢。
- [[free-cash-flow]]：Reddit 10/30 下修展望、市場擔心 AI 改變使用者行為侵蝕軟體業務，是擴散的另一面。
- [[gpu-compute-pricing]]：擴散速度決定 token 用量與算力租得出去多少（推論，週複習 2026-10-31）

## 待釐清
- 「2 週→10 分鐘」無客戶名、無評測細節。

## 來源
- [S1] An Interview with Palantir CTO Shyam Sankar About the AI Religious War — Stratechery，2026-10-29，https://stratechery.com/2026/an-interview-with-palantir-cto-shyam-sankar-about-the-ai-religious-war/（支持：工作流、裁員未達標、benchmark；取自 issues/2026-10-29，本次未重新開啟）

## 更新紀錄
- 2026-10-31：建檔（整理自 issues/2026-10-29）
- 2026-10-31：週複習：新增與 gpu-compute-pricing 的雙向關聯（擴散速度→token 需求）（來自 weekly/2026-10-31）
- 2026-11-01：週複習：列為本週概念 ⑥，測驗 Q7（來自 weekly/2026-11-01）
