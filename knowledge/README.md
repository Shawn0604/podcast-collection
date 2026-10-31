# 長期知識庫

每日排程跑之前會先讀這裡，避免重複整理，並把新資訊補進既有主題。每週複習也從這裡出題。

## 結構

```
knowledge/
  index.json          所有主題的索引（排程每天先讀這份）
  log.md              每天新建／更新了哪些主題
  topics/<slug>.md    每個主題一份，格式見 topics/_template.md
```

`index.json` 每個主題：

```json
{
  "slug": "ai-datacenter-capex",
  "title": "AI 資料中心建置成本",
  "kind": "概念",
  "domains": ["AI", "半導體", "能源"],
  "summary": "一句話摘要",
  "first_seen": "2026-10-29",
  "last_updated": "2026-11-01",
  "related": ["neocloud-financing"],
  "issues": ["2026-10-29", "2026-11-01"]
}
```

## 規則

- slug 用英文小寫加連字號，一個概念一個檔，不要重複開。今天的主題如果 index.json 已經有相近的，就更新那份。
- 每個事實都要附來源（標題、機構、日期、網址），沒有可靠來源的寧可不寫。
- 事實、觀點、推論分開寫；新資訊推翻舊內容時，保留舊說法並註明修正日期與原因。
- `related` 要雙向：A 連到 B，B 也要連回 A。
