// 「不得不知道」的檢查：node tool/test_must_know.js（不連網路）
const A = require('assert'), fs = require('fs'), path = require('path'), { clean, keep, numsIn, sources } = require('./must_know.js');
const T = '示意公司估值衝上 1.5 兆美元，80% 營收來自按量計費，全年年化營收達到 650 億美元\n四大巨頭單年資本開支合計超過 7,000 億美元';
const J = { one: '示意公司只做企業生意，反而比做大眾市場的對手更早賺錢', who: { n: '示意公司', t: '放棄一般消費者，專心賣給企業' }, num: { n: '7000 億美元', t: '四大巨頭一年砸在設備上的錢' }, idea: { n: '按量計費', t: '用多少付多少，客戶用得越兇，營收就越高' } };
A.ok(numsIn('7,000 億和 1.5 兆', T)); A.ok(!numsIn('1.6 兆', T)); A.ok(!numsIn('15 兆', T));
{ const k = clean(J, T); A.deepEqual(Object.keys(k), ['one', 'who', 'num', 'idea']); }
A.equal(clean(Object.assign({}, J, { num: { n: '9000 億美元', t: '四大巨頭一年砸在設備上的錢' } }), T).num, undefined);  // 原文沒有的數字
A.equal(clean(Object.assign({}, J, { who: { n: '別家公司', t: '放棄一般消費者，專心賣給企業' } }), T).who, undefined);  // 原文沒有的名字
A.equal(clean(Object.assign({}, J, { num: null }), T).num, undefined); A.equal(clean(Object.assign({}, J, { one: '估值衝上 3 兆美元，比對手更早開始賺錢' }), T), null); A.equal(clean(null, T), null); A.equal(clean({ one: J.one }, T), null);
A.equal(clean(Object.assign({}, J, { num: { n: '2026 年', t: '四大巨頭一年砸在設備上的錢' } }), T + '\n2026 年').num, undefined);  // 年份不算關鍵數字
A.ok(/遺憾/.test(clean(Object.assign({}, J, { one: '沒有早點做企業生意，是他們這幾年最大的遺撼' }), T).one));
A.ok(!/。/.test(clean(Object.assign({}, J, { one: J.one + '。' }), T).one));
{ const k = clean(J, T); A.equal(keep(k, { one: false, who: true, num: true, idea: true }), null); A.equal(keep(k, undefined), null); A.deepEqual(Object.keys(keep(k, { one: true, who: true, num: false, idea: true })), ['one', 'who', 'idea']); A.equal(keep(k, { one: true }), null); }
// 存著的每一支：來源還在，人名和數字都在原文裡
const f = path.join(__dirname, '../data/must_know.json'), S = Object.fromEntries(sources().map(x => [x.id, x.text])); A.ok(Object.keys(S).length > 20);
if (fs.existsSync(f)) for (const [id, k] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')).items)) if (S[id]) A.deepEqual(clean(k, S[id]), k, id);
console.log('must know tests passed');
