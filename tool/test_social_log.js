// 社群紀錄（tool/social_log.js）連不上 Apps Script 時不乾等：每次最多等設定的秒數，連續 2 次連不上就跳過之後的紀錄。node tool/test_social_log.js
'use strict';
const http = require('http'), assert = require('assert');
let hang = true, hits = 0;
const srv = http.createServer((req, res) => { hits++; let b = ''; req.on('data', c => b += c); req.on('end', () => {
  if (hang) return;  // 不回應，模擬 Apps Script 卡住
  const p = JSON.parse(b); res.end(JSON.stringify(p.api === 'adminOverview' ? { social: { days: [{ date: '2026-12-04', p: { 'telegram-zh-video': { ok: true } } }] } } : { ok: true })); }); });
srv.listen(0, async () => {
  process.env.APPS_SCRIPT_URL = 'http://127.0.0.1:' + srv.address().port + '/';
  process.env.SOCIAL_LOG_TIMEOUT_MS = '300';
  process.env.SEND_API_KEY = 'test';
  const warn = console.warn, warns = []; console.warn = m => warns.push(m);
  try {
    // 有回應：正常寫、正常讀
    hang = false;
    const L = require('./social_log');
    await L.logSocial('2026-12-04', 'facebook-video', 'posted');
    assert.strictEqual(await L.socialPosted('2026-12-04', 'telegram-zh-video'), true);
    assert.deepStrictEqual(warns, []);
    // 卡住：每次最多等 0.3 秒；連續 2 次之後不再連
    hang = true; hits = 0;
    const t0 = Date.now();
    await L.logSocial('2026-12-04', 'instagram-reels', 'posted');
    assert.strictEqual(await L.socialPosted('2026-12-04', 'telegram-zh-video'), false, '讀不到就當作沒貼過');
    await L.logSocial('2026-12-04', 'youtube-shorts', 'posted');
    assert.strictEqual(hits, 2, '連續 2 次連不上之後就不再連');
    assert.ok(Date.now() - t0 < 2000, '不乾等');
    assert.strictEqual(warns.length, 3);
    assert.ok(/0.3 秒沒有回應/.test(warns[0]) && /跳過/.test(warns[2]));
  } finally { console.warn = warn; srv.close(); srv.closeAllConnections && srv.closeAllConnections(); }
  console.log('all social_log tests passed');
});
