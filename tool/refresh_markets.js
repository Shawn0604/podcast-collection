#!/usr/bin/env node
// 市場表換成 Yahoo Finance 的最新數字（使用者 2026-11-25：FRED 常晚好幾天，11/25 那期用的是 11/17–11/20 的資料）。
// 為什麼要這支：雲端排程（routine）連不到 Yahoo Finance（2026-11-25 實測，對外連線被擋），只能先放 FRED 的表。
// GitHub Actions 連得到 Yahoo，就由它換掉：
// - .github/workflows/markets.yml：中文版、英文版一推上 main 就跑這支，改好的 sections.json 推回去（網站、PDF 也跟著是新數字）
// - tool/send_mail.js：寄信前對要寄的那一版再做一次（只改記憶體裡的，不寫檔），讀者收到的是寄出當下的數字
// 哪一版用哪張表：中文版、舊的英文版 en/ → tool/markets_table.js --yahoo（同樣 7 列、同樣欄位）；英文地區版 → tool/markets_world.js
//   node tool/refresh_markets.js issues/DATE        換掉這一期還不是 Yahoo 的市場表，印出改了哪幾版
//   加 --all：已經是 Yahoo 的表也重抓
'use strict';
const fs = require('fs');
const path = require('path');

const REGIONS = ['asia', 'europe', 'americas'];
const isYahoo = h => /Yahoo Finance/.test(String(h || ''));
const isSunday = d => new Date(d + 'T12:00:00Z').getUTCDay() === 0;

// kind：'zh'（中文版）、'en'（舊的英文版）、或地區 asia／europe／americas。成功換掉回傳 true；抓不到丟出錯誤，原本的表不動
async function refresh(j, kind, opts) {
  opts = opts || {};
  if (!j || !j.sections || !j.sections.markets || !j.sections.markets.html) return false;
  if (!opts.all && isYahoo(j.sections.markets.html)) return false;
  const week = isSunday(j.date);
  let html;
  if (REGIONS.indexOf(kind) >= 0) html = (await require('./markets_world').build({ region: kind, week })).html;
  else if (kind === 'zh' || kind === 'en') html = (await require('./markets_table').build({ yahoo: true, week, en: kind === 'en' })).html;
  else return false;
  j.sections.markets.html = html;
  return true;
}

module.exports = { refresh, isYahoo };

if (require.main === module) {
  const dir = process.argv[2], all = process.argv.includes('--all');
  if (!dir) { console.error('usage: node tool/refresh_markets.js issues/DATE [--all]'); process.exit(2); }
  (async () => {
    const done = [];
    for (const [sub, kind] of [['', 'zh'], ['en', 'en']].concat(REGIONS.map(r => ['en-' + r, r]))) {
      const f = path.join(dir, sub, 'sections.json');
      if (!fs.existsSync(f)) continue;
      const raw = fs.readFileSync(f, 'utf8'), j = JSON.parse(raw);
      try {
        // 保持原本的 JSON 排版（routine 寫的是 json.dump 縮排或一行），只換市場表
        if (await refresh(j, kind, { all })) { fs.writeFileSync(f, JSON.stringify(j, null, /\n\s/.test(raw.slice(0, 200)) ? 1 : 0) + (raw.endsWith('\n') ? '\n' : '')); done.push(sub || 'zh'); }
      } catch (e) { console.error('WARN ' + (sub || '中文版') + ' 的市場表沒換成（' + e.message + '），保留原本的'); }
    }
    console.log(done.length ? '換了市場表：' + done.join('、') : '沒有要換的市場表');
  })().catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
