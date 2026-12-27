// 信件 C 版（2026-12-19）：今天一句話、三張卡片、每則重排（對你的影響＋接下來看）、市場數字移到新聞後面、按鈕拿掉；解析不出來的區塊照原樣放
const assert = require('assert'), fs = require('fs'), path = require('path');
const m = require('./send_mail.js'), tk = require('./takeaways'), layout = require('./pdf_layout');
const dir = path.join(__dirname, '..', 'issues', '2026-12-19');
const j = JSON.parse(fs.readFileSync(path.join(dir, 'sections.json'), 'utf8'));
tk.withSummary(j, dir);
// 在第一則「對你的影響」後面加一行「接下來看」
j.sections.macro.html = j.sections.macro.html.replace(/(對你的影響：<\/b>[\s\S]*?<\/div>)/, '$1<div style="font-size:13px;color:#444444"><b style="color:#3F8F12">接下來看：</b>日圓會不會止跌</div>');
const its = layout.parseItems(j.sections.macro.html);
assert.strictEqual(its[0].next, '日圓會不會止跌');
assert.strictEqual(its[0].label, '對你的影響');
assert.strictEqual(its[1].next, '');
const h = m.assemble(j, m.KEYS, 'tok', {}).html;
assert(h.includes('今天一句話'), '有今天一句話');
assert(/接下來看<\/b>　<span[^>]*>日圓會不會止跌/.test(h), '接下來看排在對你的影響下面');
assert(!/border:1\.5px solid|閱讀原文 →/.test(h), '每則的框線按鈕拿掉（改成小字「閱讀全文 →」）');
assert(h.includes('閱讀全文 →') && h.includes('收聽 →'), '來源小字後面有閱讀全文／收聽');
assert(h.includes('background:#FFFFFF'), '白底');
assert.strictEqual((h.match(/font-family/g) || []).length, 1, '整封信只有一種字體，設在最外層');
assert.strictEqual((h.match(/background:#0F3D2E/g) || []).length, 1, '只有重點那張卡片是深色');
assert(h.indexOf('今天一句話') > h.indexOf('background:#0F3D2E'), '今天一句話在卡片裡');
assert(!/#990F3D|#FFF1E5|#FFF9F3|#3F8F12/i.test(h), '沒有舊的酒紅、鮭魚粉、米白，也沒有葉綠');
assert(h.indexOf('>市場數字<') > h.indexOf('>Podcast 精選<'), '市場數字在新聞後面');
assert(h.indexOf('>市場數字<') < h.indexOf('>接下來要看<'), '市場數字在接下來要看前面');
assert.strictEqual((h.match(/font-size:28px;font-weight:700;line-height:1;color:#C6F432/g) || []).length, 3, '今日重點三列');
// 解析不出來就照原樣放
const j2 = JSON.parse(JSON.stringify(j)); j2.sections.tw.html = '<div style="margin:6px 0">怪格式<a href="https://x.test" style="font-size:16px">x</a></div>';
assert(m.assemble(j2, m.KEYS, '', {}).html.includes('怪格式'), '解析失敗照原樣');
// 沒有 headline 就不放深色框
const j3 = JSON.parse(JSON.stringify(j)); delete j3.__headline;
const h3 = m.assemble(j3, m.KEYS, '', {}).html;
assert(!h3.includes('今天一句話') && h3.includes('background:#0F3D2E'), '沒有一句話，三件事照樣是深色卡片');
// 三件事解析不出來：不放卡片，一句話和原本的 HTML 照放，字不能是白色
const j4 = JSON.parse(JSON.stringify(j)); j4.__headline = j.__headline; j4.sections.takeaways.html = '<div>怪格式重點</div>';
const h4 = m.assemble(j4, m.KEYS, '', {}).html;
assert(h4.includes('怪格式重點') && h4.includes('今天一句話') && !h4.includes('background:#0F3D2E') && !/color:#FFFFFF/.test(h4));
// 深淺兩用：卡片用漸層固定墨綠，Gmail 和其他信箱的樣式分開放（Gmail 看到不懂的規則會整個 <style> 丟掉）
const doc = m.mailDoc(h, 'zh'), css = doc.match(/<style>[\s\S]*?<\/style>/g);
assert(css.length === 2 && !/@media|data-ogsb|\[style/.test(css[0]) && /prefers-color-scheme:dark/.test(css[1]));
assert(/<!DOCTYPE html>/.test(doc) && /<body class="body"/.test(doc), 'u + .body 要有 DOCTYPE 和 body class');
assert(!/linear-gradient|mix-blend/.test(h), '漸層和混色只放在 <style>：不吃 <style> 的信箱才不會變成深字配深底');
for (const c of ['card', 'gs', 'gd', 'ca', 'cs', 'cr']) assert(h.includes('class="' + c + '"') && css[0].includes('.' + c + '{'), '卡片少了 ' + c);
// 歡迎信、確認信（Code.gs）和每日信同一套外觀：共用的三段、解析函式一字不差
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'), sm = rd('tool/send_mail.js'), gs = rd('apps-script/Code.gs'), pl = rd('tool/pdf_layout.js');
const part = (s, a, b) => { const i = s.indexOf(a), k = s.indexOf(b, i); assert(i >= 0 && k > i, '找不到 ' + a); return s.slice(i, k + b.length); };
for (const [a, b] of [['const A_BG', 'const ITEM_RE = '], ['const LINK =', 'NEUTRAL[c.toUpperCase()]);'], ['const DARK =', "+ body + '</body></html>';"]]) assert.strictEqual(part(gs, a, b), part(sm, a, b), 'Code.gs 的「' + a + '」和 send_mail.js 不一樣');
for (const f of ['parseItems', 'parseTakeaways']) assert.strictEqual(part(gs, 'function ' + f + '(', '\n}\n'), part(pl, 'function ' + f + '(', '\n}\n'), 'Code.gs 的 ' + f + ' 和 pdf_layout.js 不一樣');
// 個人版放在網站裡：信件用的 class 不能和網站的樣式撞名
assert(!/\.(card|gs|gd|ca|cs|cr)\b\s*[{,.: ]/.test((rd('site/index.html').match(/<style>[\s\S]*?<\/style>/g) || []).join('')), '網站樣式和信件的 class 撞名');
// 節日賀圖（content/greetings.json）：沒打開 live 正式信不放；測試信填日期才看得到；英文信、網頁個人版不放
const all = { '2027-01-01': { live: false, img: '/greetings/x.jpg', alt: 'a', text: 't' } };
assert.strictEqual(m.greetingOf('2027-01-01', '', all), null, 'live 是 false，正式信不放');
assert.strictEqual(m.greetingOf('2027-01-02', '', all), null, '不是那一天不放');
assert(m.greetingOf('2026-12-27', '2027-01-01', all).img.endsWith('/greetings/x.jpg'), '測試信可以預覽');
all['2027-01-01'].live = true;
assert.strictEqual(m.greetingOf('2027-01-01', '', all).img, 'https://fiveminute.today/greetings/x.jpg', '打開後當天放，圖用網站的');
for (const [d, g] of Object.entries(require('../content/greetings.json'))) if (/^\d/.test(d)) {
  assert(fs.existsSync(path.join(__dirname, '..', 'site', g.img)), d + ' 的賀圖檔案要在 site/ 裡');
  const o = m.assemble(j, m.KEYS, 'tok', { greeting: d });
  assert(o.html.includes(g.img) && o.html.indexOf(g.img) < o.html.indexOf('今天一句話') && o.text.includes(g.text), '賀圖在今天一句話上面，純文字版也有祝福');
  assert(!m.assemble(j, m.KEYS, 'tok', {}).html.includes(g.img), '平常的信沒有賀圖');
  assert(!m.assemble(j, m.KEYS, '', { greeting: d, web: true }).html.includes(g.img), '網頁個人版不放');
}
console.log('email C tests passed');
