// 〈英文〉句子檢查的測試：node tool/test_english_notes.js，不連網路
const A = require('assert'), { ratio, usable, secs, zh } = require('./english_notes.js');
const T = "so we were, you know, burning through cash and I had to make a call. It turns out nobody wanted to pull the plug on it";
A.equal(ratio('I had to make a call', T), 1); A.ok(ratio("nobody wanted to pull the plug", T) >= 0.99); A.ok(ratio('we decided to raise a new round of money', T) < 0.5); A.equal(ratio('', T), 0); A.equal(ratio('make a call', ''), 0);
A.ok(ratio('it turned out nobody wanted to pull the plug', T) >= 0.85);  // 差一個字可以
A.equal(secs('02:15'), 135); A.equal(secs('1:02:15'), 3735); A.equal(secs('abc'), null); A.equal(secs(''), null);
const x = { en: 'pull the plug', quote: 'nobody wanted to pull the plug on it', at: '02:15', zh: '喊停、終止計畫', ex: 'We had to pull the plug on the old server last night', exzh: '我們昨晚得把舊伺服器停掉' };
A.ok(usable(x)); for (const bad of [{ en: 'plug' }, { quote: 'we stopped it right there and then' }, { at: '' }, { zh: 'stop' }, { exzh: '' }, { quote: 'a '.repeat(20) }]) A.ok(!usable(Object.assign({}, x, bad)), JSON.stringify(bad));
A.equal(zh('他說了。然後走了。', 40), '他說了，然後走了');
console.log('english notes tests passed');
