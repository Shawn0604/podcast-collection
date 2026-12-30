// node tool/test_headlines.js：兩種 RSS 格式、抓不到時用存好的、太舊不用、不印網址（不連網路）
'use strict';
const assert = require('assert');
const { parse, collect, print } = require('./headlines.js');
const now = new Date('2026-12-30T00:10:00Z');
const rss = '<channel><title>站名</title><item><title>台股漲301點 &amp; 新高</title><link>https://a.tw/1</link><pubDate>Wed, 30 Dec 2026 07:50:55 +0800</pubDate></item></channel>';
const rdf = '<channel><items><rdf:Seq><rdf:li resource="https://b/1"/></rdf:Seq></items></channel><item rdf:about="https://b/1"><title><![CDATA[China\'s GDP]]></title><link>https://b/1</link></item>';
assert.deepEqual(parse(rss), [{ title: '台股漲301點 & 新高', published: '2026-12-29T23:50:55.000Z' }]);
assert.deepEqual(parse(rdf), [{ title: "China's GDP", published: '' }]);
const ok = print(collect(f => parse(f.includes('nikkei') ? rdf : rss), [], now), +now);
assert(ok.includes("- China's GDP") && ok.includes('台股漲301點 & 新高（12-30 07:50）'));
assert(!/https?:/.test(ok), '不能印網址：會被拿去 WebFetch，又跳出「允許」');
const fail = () => { throw new Error('連不上'); };
const saved = at => [{ outlet: '中央社', fetched_at: at, items: [{ title: '存好的', published: '' }] }];
assert(print(collect(fail, saved('2026-12-29T21:00:00Z'), now), +now).includes('- 存好的'));
const old = print(collect(fail, saved('2026-12-28T00:00:00Z'), now), +now);
assert(!old.includes('存好的') && old.match(/抓不到/g).length === 2);
console.log('頭條：全部通過');
