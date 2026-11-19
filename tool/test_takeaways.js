// node tool/test_takeaways.js：三件事解析（tool/takeaways.js）與發文前把關、LINE 卡片備援（send_mail.js lineMessage）
const assert = require('assert');
const { takeawayLines, takeawaysOf, takeawayProblem } = require('./takeaways');

const A = '美國央行紀錄顯示幾乎所有官員預期還要升息；房貸利率短期可能更難降。';
const B = '輝達營收翻倍，股價週三仍跌 2.9%；市場可能更在意中國與領導層風險。';
const C = 'Anthropic 今晚在美國 Nasdaq 開始交易；首日表現可能左右 AI 股賣壓。';

// 標準格式
const std = `1. ${A} https://a.example/x\n2. ${B} https://b.example/y\n3. ${C} https://c.example/z`;
assert.deepStrictEqual(takeawayLines(std), [A, B, C]);
// 2026-11-19 的格式：標題行＋全形空白編號＋「來源 →」
const odd = `今日重點\n1　${A} 來源 → https://a.example/x\n2　${B} 來源 → https://b.example/y\n3　${C} 來源 → https://c.example/z`;
assert.deepStrictEqual(takeawayLines(odd, '今日重點'), [A, B, C]);
// 英文標題「3 things to know today」不能被當成第 3 件
const en = '3 things to know today\n1. Fed minutes show more hikes ahead. Source → https://a.example\n2. Nvidia fell despite strong sales. https://b.example\n3. Anthropic starts trading tonight. https://c.example';
const enItems = takeawaysOf({ text: { takeaways: en }, sections: { takeaways: { title: '3 things to know today' } } });
assert.strictEqual(enItems.length, 3);
assert.ok(!/things to know|Source/.test(enItems.join('|')));
// 更正行（沒有編號）不算一件
assert.strictEqual(takeawayLines(std + '\n更正：11/18 那期寫成…，正確是… https://x').length, 3);

// 把關
assert.strictEqual(takeawayProblem([A, B, C]), '');
assert.match(takeawayProblem([A, B]), /只解析出 2 件/);
assert.match(takeawayProblem(['今日重點', A, B]), /區塊標題/);
assert.match(takeawayProblem(['3 things to know today', A, B]), /區塊標題/);
assert.match(takeawayProblem([A, B, '1　' + C + ' 來源 →']), /來源/);
assert.match(takeawayProblem([A, B, '短']), /太短/);
assert.ok(takeawayProblem(null));

// 無論如何都要有東西可發（使用者 2026-11-19）
{
  const { takeawaysNote } = require('./takeaways');
  const base = { subject: '📬 11/19｜美國央行官員多數認為還要升息', sections: { takeaways: { title: '今日重點' } } };
  const J = (text, tk, headline) => Object.assign({}, base, { text: { takeaways: text }, __tk: tk, __headline: headline });
  // 1. 標準：不用備援，沒有說明
  assert.deepStrictEqual(takeawaysOf(J(std, [A, B, C])), [A, B, C]);
  assert.strictEqual(takeawaysNote(J(std, [A, B, C])), '');
  // 2. 純文字壞掉 → summary.json
  assert.deepStrictEqual(takeawaysOf(J(`1. ${A}\n2. ${B}`, [A, B, C + '。'])), [A, B, C + '。']);
  assert.match(takeawaysNote(J(`1. ${A}\n2. ${B}`, [A, B, C])), /改用 summary\.json/);
  // 3. 兩邊都不完整 → 湊得到幾件放幾件
  assert.deepStrictEqual(takeawaysOf(J(`今日重點\n1. ${A}`, [B])), [A, B]);
  assert.match(takeawaysNote(J(`今日重點\n1. ${A}`, [B])), /只放了 2 件/);
  // 4. 什麼都沒有 → 當期標題（headline 優先，其次 subject 去掉日期）
  assert.deepStrictEqual(takeawaysOf(J('', null, '幾乎所有官員預期還要再升息')), ['幾乎所有官員預期還要再升息']);
  assert.deepStrictEqual(takeawaysOf(J('今日重點', [])), ['美國央行官員多數認為還要升息']);
  assert.match(takeawaysNote(J('', null)), /只放當期標題/);
}

// LINE 卡片：純文字解析不像樣時改用 summary.json 的 takeaways
(async () => {
  const { lineMessage } = require('./send_mail');
  const broken = { date: '2026-11-19', subject: '📬 11/19｜測試', sections: { takeaways: { title: '今日重點' } }, text: { takeaways: `1. ${A}\n2. ${B}` }, __tk: [A, B, C] };
  const card = JSON.stringify(await lineMessage(broken, {}));
  assert.ok(card.includes('Anthropic'), 'LINE 卡片用 summary.json 的第 3 件');
  const ok = Object.assign({}, broken, { text: { takeaways: std }, __tk: ['不該用到的備援第一件事情', B, C] });
  assert.ok(!JSON.stringify(await lineMessage(ok, {})).includes('不該用到'), '純文字正常時不用備援');
  console.log('all takeaways tests passed');
})().catch(e => { console.error(e); process.exit(1); });
