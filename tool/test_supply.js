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
// 查證版：連續幾行是同一段、換行保留；來源列在頁尾，不放影片卡片，也不寫「未另行查證」
const refs = '資料來源：\n原影片：測試頻道〈片〉｜https://www.youtube.com/watch?v=fffffffffff\n甲 <b>｜https://a.test/1\n乙｜https://b.test/2\n壞的｜javascript:alert(1)\n';
const line = '這一行剛好二十個字用來湊滿內文的字數喔', para = [line, line, line, line].join('，');
const good = '<!-- ' + JSON.stringify({ channel: '測試頻道', id: 'fffffffffff', style: 'research' }) + ' -->\n【這是一個長度剛好的直述句標題】\n\n有人問 3 件事？\n第二行\n\n' + Array(10).fill(para).join('\n\n') + '\n\n' + refs;
const f = S.parse(good);
assert.deepStrictEqual([f.title, f.lead, f.blocks[0].p, f.blocks.length, f.refs.map(r => r.url)], ['這是一個長度剛好的直述句標題', '有人問 3 件事？第二行', '有人問 3 件事？\n第二行', 11, ['https://www.youtube.com/watch?v=fffffffffff', 'https://a.test/1', 'https://b.test/2']]);
put('notes/watch/f.md', good);
put('state/watch.json', JSON.stringify({ seen: { fffffffffff: { file: 'notes/watch/f.md', slot: '2026-12-25' } } }));
S({ OUT: out, ROOT: root, SITE: 'https://x.test', now: Date.parse('2026-12-26T08:00:00+08:00'), write: (l, p) => { pages[p.path] = p; }, head: (c, x, l) => x + l, esc, crumbs: x => x, dateText: d => d });
const fh = pages['/supply/2026-12-25/'].html;
assert.ok(fh.includes('有人問 3 件事？<br>第二行') && fh.includes('查證 3 個來源') && fh.includes('甲 &lt;b&gt;</a>') && !fh.includes('javascript:') && !fh.includes('sa-src') && !fh.includes('未另行查證'));
// 文章裡的圖：放在寫的那個位置、換行和特殊字元不出錯、檔案不在就不放；私訊不帶圖的語法；字數不算圖
const withPic = good.replace('\n\n' + para, '\n\n![說明 <b>](1.webp)\n\n![不在](9.webp)\n\n' + para);
put('notes/watch/f.md', withPic); put('notes/watch/pics/fffffffffff/1.webp', '圖');
S({ OUT: out, ROOT: root, SITE: 'https://x.test', now: Date.parse('2026-12-26T08:00:00+08:00'), write: (l, p) => { pages[p.path] = p; }, head: (c, x, l) => x + l, esc, crumbs: x => x, dateText: d => d });
const ph = pages['/supply/2026-12-25/'].html;
assert.ok(/第二行<\/p><figure class="sa-fig"><a href="\/supply\/2026-12-25-1\.webp\?v=\w{8}"[^>]*><img [^>]*alt="說明 &lt;b&gt;"[^>]*><\/a><\/figure><p>/.test(ph) && !ph.includes('9.webp') && !ph.includes('!['), '圖要放在寫的位置');
assert.ok(fs.existsSync(path.join(out, 'supply', '2026-12-25-1.webp')));
assert.strictEqual(S.noPics(withPic), good);
put('notes/watch/f.md', good);
// 撰稿檢查：合格的過；每一種問題都抓得到（上面那篇第一段有斷行，是測頁面用的，這裡接起來）
const T1 = '| 環節 | 誰在做 |\n| 晶圓 | 甲公司 |\n| 封裝 | 沒有查到 |', T2 = T1.replace('環節', '看到什麼');
const flow = good.replace('？\n第二行', '？，第二行').replace('\n\n' + refs, '\n\n◆ 整條供應鏈\n\n' + T1 + '\n\n◆ 第一層\n\n・一件事\n・另一件\n\n◆ 第二層\n\n◆ 怎麼判斷\n\n' + T2 + '\n\n' + para + '\n\n' + refs);
{ const b = S.parse(flow).blocks; assert.deepStrictEqual(b.filter(x => x.table)[0].table, [['環節', '誰在做'], ['晶圓', '甲公司'], ['封裝', '沒有查到']]); assert.deepStrictEqual(b.filter(x => x.ul), [{ ul: ['一件事', '另一件'] }]);
  assert.deepStrictEqual(S.plainText(b.find(x => x.table)), ['晶圓\n誰在做：甲公司', '封裝\n誰在做：沒有查到']);
  put('notes/watch/f.md', flow.replace('甲公司', '甲 <b>')); S({ OUT: out, ROOT: root, SITE: 'https://x.test', now: Date.parse('2026-12-26T08:00:00+08:00'), write: (l, p) => { pages[p.path] = p; }, head: (c, x, l) => x + l, esc, crumbs: x => x, dateText: d => d });
  const h = pages['/supply/2026-12-25/'].html; assert.ok(h.includes('<a href="#s1">整條供應鏈</a>') && h.includes('<h2 id="s4">怎麼判斷</h2>') && h.includes('<td data-k="誰在做"><span>甲 &lt;b&gt;</span></td>') && h.includes('<ul><li>一件事</li><li>另一件</li></ul>'), '目錄、表格、列點'); put('notes/watch/f.md', good); }
const proof = '查到的\n- 3 件（原文讀過）\n自己算的\n- 無\n我推的\n- 無\n反面的證據\n- 查過，沒找到';
const D = require('./supply_draft'), bad = (from, to, re, research = proof) => { const r = D.issues(flow.replace(from, to), research, 'fffffffffff').join('\n'); assert.ok(re.test(r), re + ' 沒抓到：' + r); };
assert.deepStrictEqual(D.issues(flow, proof, 'fffffffffff'), []);
// 2026-12-28 深度標準：查證紀錄四塊、第一手原文、結尾不套公式也不跟以前的一樣
for (const p of ['自己算的', '我推的', '反面的證據']) assert.ok(new RegExp('少了：' + p).test(D.issues(flow, proof.replace(p, '其他'), 'fffffffffff').join()), p);
assert.ok(/第一手文件/.test(D.issues(flow, proof.replace('原文讀過', '新聞'), 'fffffffffff').join()));
{ const end = t => flow.replace('\n\n資料來源', '\n\n' + t + '\n\n資料來源'), same = (a, b) => D.issues(end(a), proof, 'fffffffffff', [end(b)]).join();
  assert.ok(/接下來要觀察/.test(same('缺貨還沒有結束，接下來要觀察的是價格會不會跌', '另一篇的結尾，講完就停')));
  assert.ok(/同一句/.test(same('到時候先付錢的人會先受傷，機器還在路上', '工廠蓋好了，先付錢的人會先受傷')));
  assert.strictEqual(same('缺貨還沒有結束，價格已經先跌了', '工廠蓋好了，先付錢的人會先受傷'), ''); }
bad('\n\n' + para, '\n\n![說明](1.gif)\n\n' + para, /圖的寫法不對/); assert.deepStrictEqual(D.issues(flow.replace('◆ 第二層\n\n', '').replace(T2 + '\n\n', ''), proof, 'fffffffffff'), [], '小標和表格不強制'); bad('| 封裝 | 沒有查到 |\n\n◆ 第一層', '| 封裝 |  |\n\n◆ 第一層', /不能空著/); bad('甲公司', '甲公司。乙', /不要句號/); bad('甲公司', '甲公司 77 片', /找不到：77/); assert.deepStrictEqual(D.issues(flow.replace('\n\n' + para, '\n\n![說明](1.webp)\n\n' + para), proof, 'fffffffffff'), []);
bad('3 件', '4 件', /找不到：4/); bad('3 件', '3 件', /找不到：3/, '13、30、3.5'); bad('第二行', '這支影片說', /不要提到影片/); bad('第二行', '測試頻道', /不要提到影片/);
bad('第二行', '第二行。', /句號/); bad('？，第二行', '。第二行', /不要句號/); bad('？，第二行', '？\n第二行', /不要斷行/); bad(para, para.replace(/，/g, ''), /沒有逗號/); bad(para, Array(4).fill(para).join('，'), /超過 180 字/); bad('https://b.test/2', 'https://www.a.test/2', /2 個不同網站/);
bad('直述句標題', '直述句標題？', /標題/); assert.deepStrictEqual([line, Array(40).fill(para).join('\n\n')].map(t => D.issues(flow.replace(para, t), proof, 'fffffffffff').length), [0, 0], '不限字數，短的長的都過'); bad('watch?v=fffffffffff', 'watch?v=x', /原影片/);
assert.ok(/沒有查證紀錄/.test(D.issues(flow, '', 'fffffffffff').join()));
// 2026-12-29 自己評分：每句都補「它」、每段都用連接詞開頭是翻譯腔；別人的原話不算；他說「像」的那段要過
{ const it = flow.split(line).join('它這一行剛好二十個字用來湊滿它的字數'); assert.ok(/翻譯腔，代名詞/.test(D.issues(it, proof, 'fffffffffff').join())); } { const it = flow.split(line).join('不過所以這一行剛好二十個字用來湊滿'); assert.ok(/翻譯腔，連接詞/.test(D.issues(it, proof, 'fffffffffff').join())); }
assert.ok(!/翻譯腔/.test(D.issues(flow.replace('第二行', '他說「' + '它們這些'.repeat(9) + '」'), proof, 'fffffffffff').join()));
assert.ok(D.tone(fs.readFileSync(path.join(__dirname, '../routine/supply-example-4.md'), 'utf8').split('\n\n').slice(2).join('')).every(([, v]) => v <= 13));
// 2026-12-29 數字太密：一個小句一個數字要擋，他說「像」的那段要過
assert.ok(/數字太密/.test(D.issues(flow.split('，').join('，有 3 件，'), proof, 'fffffffffff').join()));
assert.ok(D.plain(fs.readFileSync(path.join(__dirname, '../routine/supply-example-4.md'), 'utf8').split('\n\n').slice(2).join('\n')) >= 70);
// 整條流程：筆記 → next → 檢查沒過不排 → done 排進下一個早上；重寫的留在原本那天
const { spawnSync } = require('child_process'), sd = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'supply_draft.js'), ...a], { env: Object.assign({}, process.env, { SUPPLY_ROOT: root }), encoding: 'utf8' }), state = () => JSON.parse(fs.readFileSync(path.join(root, 'state/watch.json'), 'utf8')).seen;
put('state/watch.json', JSON.stringify({ seen: { x: { slot: '2026-01-01' } } }));
assert.ok(sd('next').stdout.includes('沒有要寫的'));
put('notes/watch/raw/2026-12-20-fffffffffff.md', '<!-- {"channel":"測試頻道","id":"fffffffffff"} -->\n筆記');
put('state/watch.json', JSON.stringify({ seen: { fffffffffff: { at: '2026-12-20T00:00:00Z', notes: 'notes/watch/raw/2026-12-20-fffffffffff.md', todo: true, channel: '測試頻道', title: '片' } } }));
assert.ok(sd('next').stdout.includes('notes/watch/research/2026-12-20-fffffffffff.md'));
put('notes/watch/2026-12-20-fffffffffff.md', flow.replace(/^<!--.*-->\n/, ''));
assert.strictEqual(sd('done', 'fffffffffff').status, 1); assert.ok(state().fffffffffff.todo, '沒有查證紀錄就不能排');
put('notes/watch/research/2026-12-20-fffffffffff.md', proof);
{ const r = sd('done', 'fffffffffff'); assert.strictEqual(r.status, 1); assert.ok(/去 AI 味清單/.test(r.stdout), '新文章沒留下 sepia 的清單不能排'); assert.ok(state().fffffffffff.todo); }
put('notes/watch/research/2026-12-20-fffffffffff.md', proof + '\n去 AI 味清單\n- 段尾的結論刪掉');
{ const p = 'notes/watch/2026-12-20-fffffffffff.md', ok = fs.readFileSync(path.join(root, p), 'utf8');
  put(p, ok.replace('，第二行', '。第二行')); assert.strictEqual(sd('done', 'fffffffffff').status, 1, '段落中間有句號不能排'); assert.ok(state().fffffffffff.todo);
  put(p, ok.replace('第二行', '第二行。')); assert.strictEqual(sd('done', 'fffffffffff').status, 0); assert.ok(!fs.readFileSync(path.join(root, p), 'utf8').includes('。'), '段尾的句號順手拿掉'); }
const done = state().fffffffffff;
assert.ok(done.slot && !done.todo && done.told === false && done.head === '【這是一個長度剛好的直述句標題】' && S.articles(root, 0, true).length === 1);
put('state/watch.json', JSON.stringify({ seen: { fffffffffff: Object.assign(done, { slot: '2026-12-21', todo: true }) } }));
sd('done', 'fffffffffff'); assert.strictEqual(state().fffffffffff.slot, '2026-12-21');
// 兩邊同時改 state/watch.json：不同影片都留，同一支影片不同欄位也都留，刪掉的欄位不會跑回來
const o = { seen: { a: { file: 'x', told: false }, b: { todo: true, notes: 'n' } }, tries: { c: 1 } };
assert.deepStrictEqual(W.mergeState(o, { seen: { a: { file: 'x', told: true }, b: { notes: 'n', slot: 's' } }, tries: { c: 1 } }, { seen: { a: { file: 'x', told: false, pic: 'p' }, b: { todo: true, notes: 'n' }, c: { todo: true } }, tries: {} }),
  { seen: { a: { file: 'x', told: true, pic: 'p' }, b: { notes: 'n', slot: 's' }, c: { todo: true } }, tries: {} });
// 私訊：排好的送一次；筆記放 2 天提醒一次；送不出去下次再試
(async () => {
  const at = '2026-12-20T00:00:00Z', later = Date.parse('2026-12-23T00:00:00Z'), box = [];
  const real = Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, '../state/watch.json'), 'utf8')).seen).find(([, x]) => x.file && x.slot)[1];
  const s = { seen: { a: { file: real.file, slot: real.slot, told: false }, b: { at, todo: true, title: '片', channel: '頻道' }, c: { file: real.file, slot: real.slot } } };
  await W.tell(s, later, async () => { throw new Error('不通'); }); assert.ok(s.seen.a.told === false && !s.seen.b.warned);
  await W.tell(s, later, async t => { box.push(t); }); await W.tell(s, later, async t => { box.push(t); });
  assert.strictEqual(box.length, 2); assert.ok(box[0].includes('/supply/' + real.slot + '/') && !box[0].includes('<!--') && box[1].includes('2 天'));
  fs.rmSync(root, { recursive: true, force: true });
  // 找新片：RSS 讀不到就改用官方 API，兩個都讀不到要說清楚
  const net = global.fetch, env = Object.assign({}, process.env), res = (s, b) => ({ ok: s < 400, status: s, json: async () => b, text: async () => '' });
  Object.assign(process.env, { YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b', YOUTUBE_REFRESH_TOKEN: 'c' });
  global.fetch = async u => /feeds/.test(u) ? res(404) : /oauth2/.test(u) ? res(200, { access_token: 't' }) : /playlistId=UUok/.test(u) ? res(200, { items: [{ snippet: { title: 'T' }, contentDetails: { videoId: 'abc', videoPublishedAt: '2026-12-27T00:00:00Z' } }] }) : res(404, { error: { message: 'x' } });
  assert.deepStrictEqual((await W.feed({ name: '測', key: 'k', channel_id: 'UCok' })).map(v => v.id + v.published + v.key), ['abc2026-12-27T00:00:00Zk']);
  await assert.rejects(W.feed({ name: '壞', key: 'k', channel_id: 'UCbad' }), /RSS 404，官方 API 也讀不到/);
  // 沒有新片的日子：晚上補舊片，做好 2 份筆記就停；白天不補；快用完會先再找
  { const night = Date.parse('2026-12-28T20:00:00+08:00'), day = Date.parse('2026-12-28T12:00:00+08:00'), did = [], o = { handle: async (v, s) => { did.push(v.id); s.seen[v.id] = { todo: true, at: new Date(night).toISOString() }; }, refill: async () => { did.push('refill'); } };
    const s = { seen: {} }, all = W.backlogLeft(s).length; await W.backlog([], s, day, o); assert.deepStrictEqual(did, []);
    for (let i = 0; i < 4; i++) await W.backlog([], s, night, o); assert.strictEqual(did.filter(x => x !== 'refill').length, 2); assert.strictEqual(W.backlogLeft(s).length, all - 2); assert.ok(Object.values(s.seen).every(x => x.old));
    const e = { seen: Object.fromEntries(W.backlogLeft({ seen: {} }).map(b => [b.id, { file: 'x' }])) }; did.length = 0; await W.backlog([], e, night, o); assert.deepStrictEqual(did, ['refill']);
    e.backlog = [{ id: 'zzzzzzzzzzz', title: '自己找的' }]; await W.backlog([], e, Date.parse('2026-12-29T02:00:00+08:00'), o); assert.ok(e.seen.zzzzzzzzzzz.todo); }
  global.fetch = net; process.env = env;
  console.log('供應鏈分析測試通過');
})().catch(e => { console.error(e); process.exit(1); });
