// 短片選題的硬性檢查（tool/topic_gate.js、check_short.js --drop-bad）：假資料＋真的舊稿，不連網路。node tool/test_topic_gate.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const G = require('./topic_gate'), ROOT = path.join(__dirname, '..');
const w = (lines, more, date = '2026-12-31', solo = true) => G.wallet(Object.assign({ lines }, more), date, solo);

// 錢包換算：真的舊稿，要擋
for (const l of [['兩項加起來 5.5 元', '加滿 40 公升', '多付約 220 元'], ['一張是一千個單位', '換算一張領 1,250 元'], ['去日本玩換 10 萬日圓', '今天要 20,890 元'], ['10 萬美元的保單', '換成台幣大約 329.8 萬元'],
  ['有美元保單和定存的', '換回台幣比較多'], ['1,000 萬元房貸', '一年約多 1.25 萬元利息'], ['台積電一張今天少 5 萬元'], ['台積電一張，比高點少了 57 萬'], ['油價跌了', '你的加油錢還沒動']]) assert.ok(w(l), '要擋：' + l.join('，'));
// 新聞事件本身，不能擋（美元那支 33,860 次）
for (const l of [['美元今年可能是', '11 年來最強的一年', '1 美元換 161.7 日圓'], ['日本央行升息', '1 美元還能換 161.5 日圓'], ['澳幣卻只換 0.655 美元'], ['中油宣布跨年油價不漲', '累計吸收 385.8 億元'], ['95 無鉛一公升 32.7 元'],
  ['美國房貸利率已經到 7.21%', '一年前才 6.19%'], ['台灣青安房貸利率也跟著升', '升到 1.9%'], ['景碩 12 月 21 日宣布', '再砸 146.5 億元擴產'], ['長榮航增購 16 架波音 787', '合計約 2,316 億台幣'], ['10 多架加油機飛到佛州']]) assert.strictEqual(w(l), null, '不能擋：' + l.join('，'));
assert.ok(w(['新台幣貶值'], { caption: '10 萬美元保單換成台幣 330 萬' }), '貼文說明也算'); assert.ok(w(['油價'], { els: [{ type: 'formula', text: '加滿 40 公升' }] }), '畫面上的字也算');
assert.strictEqual(w(['油價'], { story: { ask: '加滿要多少' }, source: '你的錢雜誌' }), null, '不會出現在影片裡的欄位不算');
assert.strictEqual(w(['加滿 40 公升'], {}, '2026-12-29'), null, '以前的稿子不檢查'); assert.strictEqual(w(['加滿 40 公升'], {}, '2026-12-30', false), null, '早上那支 12/31 起'); assert.ok(w(['加滿 40 公升'], {}, '2026-12-31', false));

// 三關
const real = G.load(ROOT), db = real, S = (lines, tw, care) => ({ lines, care, link: tw ? { tw, world: '輝達' } : undefined }), ok = '載板產能被輝達先鎖走，看得出誰在搶貨';
assert.ok(real.on && real.from === '2026-12-30', '三關是開的（要關先問使用者）'); assert.strictEqual(real.known.size, 94, '使用者看過的是 94 家，加減要先問他');
assert.ok( real.all.size > 1500); [...real.known].forEach(n => assert.ok(real.all.has(n), n + ' 不是上市櫃公司的簡稱'));
assert.deepStrictEqual(G.gate(S(['景碩 12 月 21 日宣布', '再砸 146.5 億元擴產'], '景碩', ok), db), [], '景碩過');
assert.match(G.gate(S(['欣銓一口氣買進 47 億設備', '賣家是泰瑞達'], '欣銓', ok), db)[0], /不在買股票的人認得/);
assert.match(G.gate(S(['欣銓一口氣買進 47 億設備', '台灣晶片測試'], '台灣', ok), db)[0], /欣銓/, 'link 寫台灣也躲不掉');
assert.match(G.gate(S(['台積電 11 月營收', '5,619 億元'], '台積電', ok), db)[0], /聽膩/); assert.match(G.gate(S(['景碩擴產', '砸 146.5 億'], '景碩'), db)[0], /care/);
assert.match(G.gate(S(['景碩擴產', '砸 146.5 億'], '景碩', ok), db, new Map([['景碩', '2026-12-22']]))[0], /12-22 才講過/);
for (const l of [['三星德州投資加到 1,330 億美元'], ['全台今年房屋買賣恐只有 27 萬件'], ['新華社說，兩國同意晶片合作'], ['資通產品出口創紀錄'], ['中油宣布跨年油價不漲'], ['新興市場指數'], ['南韓昨天公布']]) assert.strictEqual(G.companyOf(S(l), db), null, '不是台灣上市櫃公司：' + l);
assert.strictEqual(G.companyOf(S(['長榮航決議增購波音']), db), '長榮航'); assert.strictEqual(G.companyOf(S(['世界先進赴星設廠'], '世界先進'), db), '世界');

assert.match(G.gate(S(['美國關稅', '台灣出口'], '台灣', ok), db)[0], /公司簡稱/, '嚴格的一定要是公司');
assert.strictEqual(G.companyOf(S(['momo 找來酷澎對手', '合作'], 'momo'), db), '富邦媒');

// 7 天內講過：假的 issues，嚴格、寬鬆都算；有錢包換算沒出片的不算
const iss = fs.mkdtempSync(path.join(os.tmpdir(), 'gate7-')), put = (d, ...sc) => { const p = path.join(iss, 'issues', d, 'b'); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(path.join(p, 'short.json'), JSON.stringify({ solo: true, date: d, scenes: [...sc, { lines: ['結尾'] }] })); };
const JS = S(['景碩擴產', '砸 146.5 億'], '景碩', ok); put('2099-01-01', JS); put('2099-01-05', Object.assign({ tier: 'loose' }, S(['欣銓買設備'], '欣銓')), S(['南亞科擴產', '加滿一箱油'], '南亞科', ok));
assert.deepStrictEqual([...G.recentOf(iss, '2099-01-08', db)].sort(), [['景碩', '2099-01-01'], ['欣銓', '2099-01-05']].sort()); assert.ok(!G.recentOf(iss, '2099-01-09', db).has('景碩'), '第 8 天就可以再講');
fs.rmSync(iss, { recursive: true, force: true });

// 整份稿子：拿 12/29 傍晚那份，第 2 支換成錢包換算。平常會擋；--drop-bad 只拿掉第 2 支，其他照發
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-')), src = path.join(ROOT, 'issues', '2026-12-29'), C = require('./check_short');
const j = JSON.parse(fs.readFileSync(path.join(src, 'b', 'short.json'), 'utf8')); j.date = '2099-12-31';  // 用很遠的日子，7 天內沒有別的稿子
j.scenes.forEach(s => { if (G.companyOf(s, db)) s.care = ok; });
assert.deepStrictEqual(C.badBeats(j, ROOT), [], '原稿沒有錢包換算');
// 2 支嚴格、4 支寬鬆（使用者 2026-12-30）
const T6 = (...st) => { const x = JSON.parse(JSON.stringify(j)); x.scenes.slice(0, -1).forEach((s, i) => { s.tier = st.includes(i) ? 'strict' : 'loose'; if (st.includes(i) && i !== 2) Object.assign(s, JSON.parse(JSON.stringify(S(['景碩擴產', '砸 146.5 億'], '景碩', ok)))); }); return x; }, sb = x => G.strictBad(x, ROOT);
assert.strictEqual(sb(j).beats.length, 6, '沒寫 tier'); assert.deepStrictEqual(sb(T6(0, 2)), { beats: [], count: null }, '2 嚴格 4 寬鬆');
assert.match(sb(T6(2)).count, /現在 1 支/); assert.match(sb(T6(0, 1, 2)).count, /多的改成/); assert.match(sb(T6(0, 1)).beats[0].msg, /今天另一支/, '兩支不能同一家');
{ const x = T6(2); x.strict_short = ['華碩：只有股價', '廣達：只有營收', '長榮：找不到原文']; assert.strictEqual(sb(x).count, null, '找過 3 個就可以改寬鬆'); x.strict_short.pop(); assert.ok(sb(x).count); }
{ const x = T6(0, 2); x.scenes[2].care = ''; assert.match(sb(x).beats[0].msg, /care/); x.scenes[2].tier = 'loose'; assert.deepStrictEqual(sb(x).beats, [], '寬鬆的不查三關'); assert.deepStrictEqual(sb(Object.assign(x, { date: '2026-12-29' })), { beats: [], count: null }, '以前的稿子不查'); }
{ const x = T6(0, 2), d0 = path.join(tmp, '2099-12-30', 'b'); x.date = '2099-12-30'; x.scenes[2].care = ''; fs.mkdirSync(d0, { recursive: true }); fs.writeFileSync(path.join(d0, 'short.json'), JSON.stringify(x));
  assert.ok(C.check(d0, { noRepeat: true }).errors.some(e => /care/.test(e)), '寫稿時擋'); const p = C.check(d0, { noRepeat: true, dropBad: true }); assert.ok(!p.errors.some(e => /care/.test(e)) && !p.drop.length, '出片時不會因此少一支'); }
j.scenes.slice(0, -1).forEach((s, i) => { s.tier = 'loose'; }); j.strict_short = ['a：找不到原文', 'b：找不到原文', 'c：找不到原文', 'd：找不到原文', 'e：找不到原文', 'f：找不到原文'];
j.scenes[1].caption = '加滿 40 公升多付 220 元。' + j.scenes[1].caption; assert.deepStrictEqual(C.badBeats(j, ROOT).map(b => b.i), [1]);
const dir = path.join(tmp, '2099-12-31', 'b'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify(j));
const mine = r => r.errors.filter(e => /錢包換算/.test(e)); let r = C.check(dir, { noRepeat: true }); assert.strictEqual(mine(r).length, 1); assert.match(mine(r)[0], /^第 2 支短片/); assert.deepStrictEqual(r.drop, []);
r = C.check(dir, { noRepeat: true, dropBad: true }); assert.deepStrictEqual([mine(r).length, r.drop], [0, [1]]); assert.ok(r.warns.some(x => /這一支不出片，其他照發/.test(x)));
// 寫稿時不能直接少一支：要先換過 3 個題目（使用者 2026-12-30：「我還是希望維持一樣的量」）；出片時不查，免得整批停
const six = r => r.errors.filter(e => /維持 6 支/.test(e)).length, W = () => C.check(dir, { noRepeat: true, dropBad: true, writing: true });
r = W(); assert.deepStrictEqual([six(r), r.drop], [1, []]);
j.drop_tried = ['油價凍漲：上週講過', '油價凍漲：上週講過', '關稅：找不到原文']; fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify(j)); assert.strictEqual(six(W()), 1, '同一個題目寫兩次不算');
j.drop_tried[1] = '美國進口：早上那支講過'; fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify(j)); r = W(); assert.deepStrictEqual([six(r), r.drop], [0, [1]]);
j.scenes.slice(0, -1).forEach(s => { s.caption = '加滿 40 公升。' + s.caption; }); fs.writeFileSync(path.join(dir, 'short.json'), JSON.stringify(j));
assert.strictEqual(mine(C.check(dir, { noRepeat: true, dropBad: true })).length, 6, '6 支都不合格就整批擋');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('短片選題的硬性檢查測試通過');
