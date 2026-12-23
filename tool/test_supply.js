// 供應鏈分析的離線測試：文章解析、上線時間、排程、頁面內容。node tool/test_supply.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('./supply_pages'), W = require('./watch');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'supply-')), out = path.join(root, '_out');
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); };
const md = (id, body) => '<!-- ' + JSON.stringify({ channel: '測試頻道', title: '原片標題 <b>', id, minutes: 20 }) + ' -->\n' + body + '\n\n資料來源：測試頻道〈原片標題 <b>〉\nhttps://www.youtube.com/watch?v=' + id + '\n';
put('data/watch/channels.json', JSON.stringify({ settings: { post_hour: 7 } }));
put('notes/watch/a.md', md('aaaaaaaaaaa', '【前半句標題 後半句標題】\n\n開場 <script>\n\n◆ 小標\n第一段\n\n第二段'));
put('notes/watch/b.md', md('bbbbbbbbbbb', '【列點版】\n導言\n\n◆ 小標\n・一\n・二\n\n---\n資料來源：〈重複的出處〉'));
put('notes/watch/c.md', md('ccccccccccc', '沒有標題的稿子'));
put('state/watch.json', JSON.stringify({ seen: {
  aaaaaaaaaaa: { file: 'notes/watch/a.md', slot: '2026-12-24' }, bbbbbbbbbbb: { file: 'notes/watch/b.md', slot: '2026-12-23' }, ccccccccccc: { file: 'notes/watch/c.md', slot: '2026-12-22' },
  ddddddddddd: { skip: '太短' }, eeeeeeeeeee: { file: 'notes/watch/不存在.md', slot: '2026-12-21' } } }));

// 解析：標題、導言、段落、列點；出處（包含重複的）不進內文
const b = S.parse(fs.readFileSync(path.join(root, 'notes/watch/b.md'), 'utf8'));
assert.deepStrictEqual([b.title, b.lead, b.blocks], ['列點版', '導言', [{ p: '導言' }, { h: '小標' }, { ul: ['一', '二'] }]]);
// 上線時間：台北 07:00 前不出現，到了才出現；沒標題、檔案不在的不放
const at = t => S.articles(root, Date.parse(t)).map(a => a.slot);
assert.deepStrictEqual(at('2026-12-24T06:59:00+08:00'), ['2026-12-23']);
assert.deepStrictEqual(at('2026-12-24T07:00:00+08:00'), ['2026-12-24', '2026-12-23']);
// 排程：一天一篇，今天 07:00 過了就排明天，排過的日子跳過
const now = Date.parse('2026-12-23T18:00:00+08:00');
assert.strictEqual(W.nextSlot({ seen: {} }, now).iso, '2026-12-24');
assert.strictEqual(W.nextSlot({ seen: { x: { slot: '2026-12-24' } } }, now).iso, '2026-12-25');
assert.strictEqual(new Date(W.nextSlot({ seen: {} }, now).t).toISOString(), '2026-12-23T23:00:00.000Z');
// 頁面：網址、出處連結、特殊字元；清單和頁面一致
const pages = {};
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
S({ OUT: out, ROOT: root, SITE: 'https://x.test', now: Date.parse('2026-12-24T08:00:00+08:00'), write: (l, p) => { assert.strictEqual(l, 'zh'); pages[p.path] = p; }, head: (c, h, l) => h + l, esc, crumbs: x => x, dateText: d => d });
assert.deepStrictEqual(Object.keys(pages), ['/supply/', '/supply/2026-12-24/', '/supply/2026-12-23/']);
const h = pages['/supply/2026-12-24/'].html;
assert.ok(h.includes('watch?v=aaaaaaaaaaa') && h.includes('原片標題 &lt;b&gt;') && !h.includes('<script>') && h.includes('開場 &lt;script&gt;'));
assert.ok(h.includes('<span class="sa-t">前半句標題</span> <span class="sa-t">後半句標題</span>'), '標題在停頓的地方換行');
assert.ok(!pages['/supply/2026-12-23/'].html.includes('重複的出處'));
assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(out, 'supply', 'index.json'), 'utf8')).items.map(x => x.url), ['/supply/2026-12-24/', '/supply/2026-12-23/']);
fs.rmSync(root, { recursive: true, force: true });
console.log('供應鏈分析測試通過');
