// usage: node tool/indexnow.js _site
// 部署完通知搜尋引擎「這些網頁有更新」（IndexNow：Bing、Yahoo、Yandex、Naver 等共用，Google 不參加）。
// 由 site.yml 在部署後呼叫，失敗不影響部署。
// 金鑰是公開的（規定要放在網站根目錄 /<金鑰>.txt 讓搜尋引擎驗證），不是密碼。
// 通知的網址：最新 2 期（中英文）、首頁，以及每天會變的長青頁（台積電 ADR、匯率、休市日）。只送 _site 裡真的有的網頁
'use strict';
const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '_site';
const SITE = 'https://fiveminute.today', HOST = 'fiveminute.today';
const KEY = 'c370af798d195abf430230f8c06780c2';

const read = f => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch (e) { return null; } };
const newest = (j, pre) => ((j && j.items) || []).slice(0, 2).map(x => pre + '/issues/' + x.date + '/');
const paths = ['/', '/en/', '/tsmc-adr/', '/en/tsmc-adr/', '/usd-twd/', '/en/usd-twd/', '/twse-holidays/', '/en/twse-holidays/']
  .concat(newest(read('archive.json'), ''), newest(read('en/archive.json'), '/en'))
  .filter(p => fs.existsSync(path.join(OUT, p.replace(/^\//, ''), 'index.html')));

(async () => {
  if (!fs.existsSync(path.join(OUT, KEY + '.txt'))) throw new Error('網站根目錄沒有金鑰檔 ' + KEY + '.txt');
  await new Promise(r => setTimeout(r, 20000)); // 等 Cloudflare 把新版本送到各地
  const body = { host: HOST, key: KEY, keyLocation: SITE + '/' + KEY + '.txt', urlList: paths.map(p => SITE + p) };
  const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  // 200／202 都是收到；422 是網址和網域不符；403 是金鑰檔讀不到
  console.log('IndexNow：送出 ' + paths.length + ' 個網址，回應 ' + r.status + '\n' + paths.join('\n'));
  if (r.status >= 300) throw new Error('IndexNow 回應 ' + r.status + ' ' + (await r.text()).slice(0, 200));
})().catch(e => { console.error('IndexNow 失敗：' + e.message); process.exit(1); });
