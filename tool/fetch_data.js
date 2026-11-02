// usage: node fetch_data.js
// 由 GitHub Actions 每天台北 07:30 執行（.github/workflows/data.yml）：照 tool/data-series.json
// 抓 FRED 與 SEC EDGAR 的官方資料，存到 data/latest/<key>.json，並寫 data/latest/index.json。
// 雲端排程的沙箱連不到 FRED／SEC，tool/data.js 會自動改讀這些快照。
// 為了讓 repo 不要每天長大太多：FRED 存 2006 年起的月底值＋最近 400 筆原始資料，stats 用原始頻率算。
const fs = require('fs'), path = require('path');
const { fred, sec, resample, snapKey } = require('./data.js');
const root = path.join(__dirname, '..'), out = path.join(root, 'data', 'latest');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'data-series.json'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const now = new Date().toISOString();
  const index = { fetched_at: now, fred: [], sec: [], failed: [] };
  const save = (key, j) => fs.writeFileSync(path.join(out, key + '.json'), JSON.stringify({ fetched_at: now, ...j }));

  for (const s of cfg.fred) {
    const o = { yoy: !!s.yoy };
    try {
      const j = await fred(s.id, o);
      const daily = j.series;
      j.series = resample(daily, 'm').filter(x => x[0] >= '2006-01-01');
      j.freq = '月底值（2006 起）';
      j.recent = daily.slice(-400);
      j.name = s.name;
      const key = snapKey('fred', s.id, null, o);
      save(key, j);
      index.fred.push({ key, id: s.id, name: s.name, yoy: o.yoy, latest: j.stats?.latest, page: j.page });
    } catch (e) { index.failed.push({ fred: s.id, error: e.message }); }
  }

  for (const t of cfg.sec.tickers) {
    for (const [concept, tags] of Object.entries(cfg.sec.concepts)) {
      // 同一概念各公司用的 tag 不同：取最新一季資料最新的那個
      let best = null;
      for (const tag of tags) {
        try {
          const j = await sec(t, tag, { from: '2015' });
          const end = j.quarterly.length ? j.quarterly[j.quarterly.length - 1][0] : '';
          if (!best || end > best.end) best = { j, end, tag };
        } catch (e) { }
        await sleep(150);
      }
      if (!best) { index.failed.push({ sec: t, concept }); continue; }
      best.j.concept = concept;
      const key = snapKey('sec', t, best.tag);
      save(key, best.j);
      index.sec.push({ key, ticker: t, concept, tag: best.tag, latest_quarter: best.end, ttm: best.j.ttm, filing_page: best.j.filing_page });
    }
  }

  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`FRED ${index.fred.length}／${cfg.fred.length}｜SEC ${index.sec.length}｜失敗 ${index.failed.length}`);
  index.failed.forEach(f => console.log('FAILED ' + JSON.stringify(f)));
  if (!index.fred.length && !index.sec.length) process.exit(1);
})();
