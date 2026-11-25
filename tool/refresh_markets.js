#!/usr/bin/env node
// 英文地區版的市場表換成 Yahoo Finance 的最新數字。
// 為什麼要這支：雲端排程（routine）連不到 Yahoo Finance（2026-11-25 實測，對外連線被擋），
// 所以 routine 寫地區版時只能先放 tool/markets_table.js --en 的表（FRED，常晚好幾天）。
// GitHub Actions 連得到 Yahoo，就由它換成 tool/markets_world.js 的表：
// - .github/workflows/markets.yml：地區版一推上 main 就跑這支，改好的 sections.json 推回去（網站、PDF 也跟著是新數字）
// - tool/send_mail.js：寄信前對這一版再做一次（只改記憶體裡的，不寫檔），讀者收到的是寄出當下的數字
//   node tool/refresh_markets.js issues/DATE        換掉這一期每個地區版的市場表，印出改了哪幾版
//   加 --all：已經是 Yahoo 的表也重抓（預設只換還不是 Yahoo 的）
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./markets_world');

const REGIONS = ['asia', 'europe', 'americas'];
const isYahoo = h => /Source: Yahoo Finance/.test(String(h || ''));
const isSunday = d => new Date(d + 'T12:00:00Z').getUTCDay() === 0;

// 換掉一份地區版（j 是 sections.json 的內容）的市場表；成功回傳 true。抓不到就不動、丟出錯誤
async function refresh(j, region, opts) {
  opts = opts || {};
  if (REGIONS.indexOf(region) < 0 || !j || !j.sections || !j.sections.markets) return false;
  if (!opts.all && isYahoo(j.sections.markets.html)) return false;
  const r = await build({ region, week: isSunday(j.date) });
  j.sections.markets.html = r.html;
  if (j.text) j.text.markets = 'See the web version for the markets table';
  return true;
}

module.exports = { refresh, isYahoo };

if (require.main === module) {
  const dir = process.argv[2], all = process.argv.includes('--all');
  if (!dir) { console.error('usage: node tool/refresh_markets.js issues/DATE [--all]'); process.exit(2); }
  (async () => {
    const done = [];
    for (const r of REGIONS) {
      const f = path.join(dir, 'en-' + r, 'sections.json');
      if (!fs.existsSync(f)) continue;
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      try {
        if (await refresh(j, r, { all })) { fs.writeFileSync(f, JSON.stringify(j, null, 1) + '\n'); done.push(r); }
      } catch (e) { console.error('WARN ' + r + ' 版的市場表沒換成（' + e.message + '），保留原本的'); }
    }
    console.log(done.length ? '換了市場表：' + done.join('、') : '沒有要換的市場表');
  })().catch(e => { console.error('ERROR ' + e.message); process.exit(1); });
}
