// 短版與開頭輪流試（2026-12-02）的離線測試：不連網路、不做影片。node tool/test_clips.js（docs.yml 會跑）
// - tool/explainer/clips.py 挑哪兩段（Python）、tool/short_video.py hook_of 和 tool/learning.js 的開頭規則一樣
// - tool/short_post.js 短版的刊頭不會被當成主影片、說明文字；tool/reach.js 認得短版；後台〈今天〉的短版那一列
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const py = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const runPy = code => execFileSync(py, ['-c', code], { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8', FFMPEG_OPTIONAL: '1' }) }).trim();

// 1. clips.pick（12/3 起三段）：不挑最後一場（問題）、不挑接續詞開頭、先挑不相鄰的、湊不滿才用相鄰的補、旁白太短太長不挑；short.json 有 clips 就照它
const picked = JSON.parse(runPy(`
import sys, json
sys.path.insert(0, 'tool/explainer'); sys.path.insert(0, 'tool')
import clips
sc = lambda lines, els=(): {'lines': lines, 'els': [{'type': t} for t in els]}
short = {'scenes': [
  sc(['南韓昨天公布', '11 月出口 1,216 億美元'], ['map']),
  sc(['其中晶片', '賣了 629.8 億美元', '年增 264.9%'], ['counter']),
  sc(['為什麼賣這麼好？', '官方說']),
  sc(['台灣 10 月出口', '年增 58.9%', '第一次破 900 億美元'], ['counter', 'chips']),
  sc(['台灣靠的也是電子', '資通產品 476 億', '電子零組件 326.8 億'], ['formula', 'bars']),
  sc(['你猜會不會破？', '先收藏'], ['question'])]}
lens = [12, 13, 9, 11, 12, 10]
out = {'auto': clips.pick(short, lens), 'tooLong': clips.pick(short, [12, 13, 9, 11, 40, 10]),
       'given': clips.pick(dict(short, clips=[1, 5, 2]), lens), 'title': clips.title_of(short['scenes'][3])}
print(json.dumps(out, ensure_ascii=False))`));
assert.deepStrictEqual(picked.auto, [0, 3, 4], '2026-12-17 起回到 12/03 的 clips.py（N = 3）：電子占比（公式＋長條）、開場不相鄰先挑；第三段用相鄰但數字多的台灣出口補，不挑只有問句的第 2 場、接續詞開頭的「其中晶片」');
assert.deepStrictEqual(picked.tooLong, [0, 3], '旁白超過 26 秒的那段不挑；剩下沒內容的段落不硬湊第三支');
assert.deepStrictEqual(picked.given, [1, 2], 'short.json 指定的照用，最後一場（問題）不剪');
assert.strictEqual(picked.title, '台灣 10 月出口，年增 58.9%');
// 1c. 獨立短片的順序（2026-12-27）：有 link 的都會發、每天輪流（test_solo_order.py）
execFileSync(py, ['-X', 'utf8', path.join(__dirname, 'test_solo_order.py')], { stdio: 'inherit', env: Object.assign({}, process.env, { FFMPEG_OPTIONAL: '1' }) });
// 1b.（12-04 的「開頭大數字加分、最後一句沒講完扣分」隨 12/03 的 clips.py 一起拿掉：使用者 2026-12-16 要回到流量最好時的設定）

// 2. 開頭規則：Python（做影片）和 JS（學習循環）一樣
// 2026-12-06 起自動實驗 E1（research/experiments.json days）：同一天早上 a、傍晚 b 一支一種
const dates = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-06', '2026-12-07', '2026-12-10', '2026-12-31', '2027-01-02'];
const pyHooks = JSON.parse(runPy(`import sys, json; sys.path.insert(0, 'tool'); import short_video as sv; print(json.dumps([sv.hook_of(d) for d in ${JSON.stringify(dates)}]))`));
const pyHooksB = JSON.parse(runPy(`import sys, json; sys.path.insert(0, 'tool'); import short_video as sv; print(json.dumps([sv.hook_of(d, 'b') for d in ${JSON.stringify(dates)}]))`));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-'));
process.env.LEARNING_DIR = tmp; process.env.ISSUES_DIR = path.join(tmp, 'issues');
const L = require('./learning');
assert.ok(L.openingOf, 'learning.js exports openingOf');
assert.deepStrictEqual(dates.map(d => L.openingOf({ style: 'v6', lang: 'zh', date: d })), pyHooks);
assert.deepStrictEqual(dates.map(d => L.openingOf({ style: 'v6', lang: 'zh', date: d, slot: 'b' })), pyHooksB, '傍晚那支：Python 和 JS 一樣');
const E1 = (JSON.parse(fs.readFileSync(path.join(ROOT, 'research', 'experiments.json'), 'utf8')).items || []).find(e => e.id === 'E1');
for (const [i, d] of dates.entries()) if (E1 && E1.days && E1.days[d]) assert.notStrictEqual(pyHooks[i], pyHooksB[i], d + '：實驗排到的日子，早上和傍晚要一支一種');
assert.deepStrictEqual(pyHooks.slice(0, 3), ['cover', 'cover', 'direct']);
assert.strictEqual(L.openingOf({ style: 'v4', lang: 'en', date: '2026-12-04' }), '', '英文、舊版沒有開頭版本');

// 3. 短版刊頭與說明文字
const S = require('./short_post');
const short = JSON.parse(fs.readFileSync(path.join(ROOT, 'issues', '2026-12-02', 'short.json'), 'utf8'));
const head = S.clipHead(short, 2);
assert.strictEqual(head, '早上五分鐘・精華 2｜12/2（三）');
assert.ok(!head.includes(S.headOf(short)) && !S.headOf(short).includes(head), '短版和主影片的刊頭互不包含，判斷貼過沒才不會混');
const cap = S.clipCaption(short, { n: 2, title: '台灣 10 月出口，年增 58.9%' }, 'facebook');
assert.ok(cap.startsWith(S.FOLLOW + '\n\n台灣 10 月出口，年增 58.9%') && cap.endsWith(head) && !/https?:/.test(cap), 'Facebook 說明不放連結，最後一行是刊頭');
assert.ok(/fiveminute\.today/.test(S.clipCaption(short, { n: 1, title: 'x' }, 'youtube')));
assert.deepStrictEqual(S.PLATFORMS.clip, { facebook: 'facebook-clip', instagram: 'instagram-clip', youtube: 'youtube-clip' });
const R = require('./reach');
assert.deepStrictEqual([R.clipOf(cap), R.clipOf(S.headOf(short))], [2, null]);
assert.strictEqual(R.clipOf('早上五分鐘・精華 10｜12/29（二）'), 10, '第 10 支也要認得，不然會被當成早上影片（2026-12-30）');
{ // 後台時間表（2026-12-30）：標題照稿子、哪個帳號發的、供應鏈那則照排程的時間不照紀錄寫進來的時間
  const TL = require('../site/admin/timeline.js'), T = require('./clip_titles').build(path.join(__dirname, '..'), Date.parse('2026-12-30T03:00:00Z'));
  assert.strictEqual(T['2026-12-29'][10], '美國緊急油庫剩 2.56 億桶，1982 年有紀錄以來最低');
  assert.strictEqual(T['2026-12-29'][6], '美國買台灣貨，34 年來首度贏中國，一年買 2,933 億美元');
  TL.useTitles(T);
  const ev = [{ at: '2026-12-29T17:26:00Z', date: '2026-12-29', platform: 'facebook-supply', status: 'posted', note: '亞馬遜那篇' }], o = { today: '2026-12-30', runs: [], social: { events: ev } };
  const day = d => TL.dayTimeline(d, o, { posts: [], morning: { posts: [{ date: '2026-12-30', item: '1', title: '銅鑼廠', views: 88 }] } }, Date.parse('2026-12-30T02:00:00Z'), 'Australia/Melbourne');
  const y = day('2026-12-29').find(x => x.id === 'supply'), t = day('2026-12-30');
  assert.deepStrictEqual([new Date(y.t).toISOString(), y.title, TL.acctOf(y.id, y.d)], ['2026-12-29T10:00:00.000Z', '亞馬遜那篇', '早上五分鐘']);
  const s = t.filter(x => x.id === 'supply');
  assert.deepStrictEqual([s.length, s[0].title, s[0].views, TL.acctOf('supply', s[0].d)], [1, '銅鑼廠', 88, '早晨日報']);
  assert.ok(t.filter(x => x.S.kind === 'clip').slice(0, 5).every(x => x.title && TL.acctOf(x.id, x.d) === '早上五分鐘'), '今天要發的短片都有標題');
  TL.useTitles();
}
const gs = fs.readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8');
for (const k of Object.values(S.PLATFORMS.clip)) assert.ok(gs.includes("'" + k + "'"), 'Code.gs SOCIAL_PLATFORMS has ' + k);

// 4. 後台：12/3 起有「中文短版」那一列；主影片還沒發出去時先等，主影片發了才算短版的時間
const rules = require('../site/admin/rules.js');
const ctx = (social) => ({ OV: { today: '2026-12-03', latest: { date: '2026-12-03' }, en: null, runs: [], waves: {}, social: { days: [{ date: '2026-12-03', p: social }] } }, JOBS: { jobs: {} }, ARCH: { zh: new Set(), en: new Set(), enR: new Map() } });
const P = st => ({ status: st, time: '12:31', note: '精華 1' });
const at = h => Date.parse('2026-12-03T' + h + ':00+08:00');
let it = rules.dayItems('2026-12-03', at('23:00'), ctx({})).find(x => x.key === 'clips');
assert.ok(it && it.waiting, '主影片沒發，短版那一列在等');
it = rules.dayItems('2026-12-03', at('23:00'), ctx({ 'facebook-video': P('posted'), 'facebook-clip': P('posted'), 'instagram-clip': P('posted'), 'youtube-clip': P('posted') })).find(x => x.key === 'clips');
assert.strictEqual(rules.judge(it, at('23:00')), 'ok');
it = rules.dayItems('2026-12-02', at('23:00'), ctx({})).find(x => x.key === 'clips');
assert.strictEqual(rules.judge(it, at('23:00')), 'none', '12/3 之前不算');

// 5. 傍晚那支（2026-12-03，一天 2+6）：刊頭、影片網址、落地頁、精華編號 4–6 都和早上那支分開
const sb = Object.assign({}, short, { slot: 'b' });
assert.strictEqual(S.headOf(sb), '早上五分鐘｜短影音 2｜12/2（三）');
assert.ok(!S.headOf(sb).includes(S.headOf(short)) && !S.headOf(short).includes(S.headOf(sb)), '兩支的刊頭互不包含，判斷貼過沒不會混');
assert.ok(S.videoOf(sb).endsWith('/2026-12-02-b.mp4') && S.vPath(sb) === '/v/2026-12-02/b/');
// FB 留言（2026-12-03）：直接開 LINE 的短連結（帶來源、哪一支影片），而且先講清楚不做什麼（大家被教「加 LINE 談投資＝詐騙」）
const cm = S.commentOf(Object.assign({ landing: true }, sb));
assert.ok(cm.includes('https://fiveminute.today/go/line?src=facebook_comment&v=2026-12-02b'), cm);
assert.ok(/不報明牌.*不收費.*不拉群組/.test(cm) && !/v\/2026/.test(cm), '中文留言有信任說明、不再連落地頁');
// 留言「訂閱」就私訊連結（2026-12-03）：中文 FB 留言、主影片與精華的 FB 說明文字都寫；說明文字仍然沒有網址；其他平台與英文不寫
assert.ok(cm.includes('留言「訂閱」'), cm);
const fbMain = S.captionOf(Object.assign({ landing: true, caption: '短文\n\n你怎麼看？' }, short), 'facebook'), fbClip = S.clipCaption(short, { n: 1, title: 'x' }, 'facebook');
assert.ok(fbMain.includes('留言「訂閱」') && !/https?:\/\//.test(fbMain), fbMain);
// 2026-12-16（FB 追蹤成長清單 1、3）：FB 說明文字第一行是追蹤；精華只留追蹤一個行動、不寫留言訂閱，留言連到主影片
for (const c of [fbMain, fbClip]) assert.ok(c.startsWith(S.FOLLOW), c);
assert.ok(!fbClip.includes('留言「訂閱」') && !/https?:\/\//.test(fbClip) && fbClip.includes('連結在留言'), fbClip);
assert.ok(S.clipCommentOf('123').includes('https://www.facebook.com/reel/123') && S.clipCommentOf('123').includes(S.FOLLOW));
for (const p of ['instagram', 'youtube', 'threads']) assert.ok(!S.clipCaption(short, { n: 1, title: 'x' }, p).includes('留言「訂閱」'), p);
assert.ok(!S.captionOf(Object.assign({ landing: true, caption: 'Short.' }, short, { lang: 'en' }), 'facebook').includes('訂閱'), '英文說明文字不寫');
// 追蹤提示（2026-12-03 成長清單 G-2026-12-03-1）：中文 Facebook、Instagram 的主影片與精華說明文字都有「按「追蹤」」；YouTube、Threads、英文沒有
for (const p of ['facebook', 'instagram']) {
  assert.ok(S.clipCaption(short, { n: 1, title: 'x' }, p).includes('按「追蹤」'), p + ' 精華');
  assert.ok(S.captionOf(Object.assign({ landing: true, caption: '短文' }, short), p).includes('按「追蹤」'), p + ' 主影片');
}
for (const p of ['youtube', 'threads']) assert.ok(!S.clipCaption(short, { n: 1, title: 'x' }, p).includes('追蹤') && !S.captionOf(Object.assign({ landing: true, caption: '短文' }, short), p).includes('追蹤'), p);
assert.ok(!S.captionOf(Object.assign({ landing: true, caption: 'Short.' }, short, { lang: 'en' }), 'instagram').includes('追蹤'), '英文不寫追蹤');
assert.ok(!/。$/.test(S.FOLLOW || '按「追蹤」，每天陪你看懂一件事'));
assert.ok(!S.commentOf(Object.assign({ landing: true }, short, { lang: 'en' })).includes('訂閱'), '英文留言不寫');
assert.ok(S.commentOf(Object.assign({ landing: true }, short, { lang: 'en' })).includes('/en/v/2026-12-02/?src=facebook_comment_en'), '英文留言照舊連落地頁');
// 影片結尾（v6）：新的一句通過、舊的一句（12/3 以前的稿子）也通過、其他不通過
const lastIs = line => { const s2 = JSON.parse(JSON.stringify(short)); const q = s2.scenes[s2.scenes.length - 1]; q.lines[q.lines.length - 1] = line; put('2026-12-02', s2); return CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).errors.filter(e => /最後一句固定/.test(e)).length; };
const capB = S.clipCaption(sb, { n: 2, title: 'x' }, 'facebook', 6);
assert.ok(capB.endsWith('早上五分鐘・精華 6｜12/2（三）') && capB.includes('昨天傍晚的影片') && capB.includes('昨天的主題'), '傍晚那支的精華接著編號；隔天一大早發時寫「昨天傍晚」');
const todayTp = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
assert.ok(S.clipCaption(Object.assign({}, sb, { date: todayTp }), { n: 1, title: 'x' }, 'facebook', 5).includes('今天傍晚的影片'), '當天發寫「今天傍晚」');
assert.deepStrictEqual(S.PLATFORMS.b, { threads: 'threads-video-b', facebook: 'facebook-video-b', instagram: 'instagram-reels-b', youtube: 'youtube-shorts-b' }, '傍晚那支不發 Telegram');
for (const k of Object.values(S.PLATFORMS.b)) assert.ok(gs.includes("'" + k + "'"), 'Code.gs SOCIAL_PLATFORMS has ' + k);
assert.deepStrictEqual([R.slotOf(S.captionOf(sb, 'facebook')), R.slotOf(S.captionOf(short, 'facebook')), R.clipOf(capB)], ['b', null, 6]);
// 每支主影片幾段精華（2026-12-06 起 4 段）：clips.py N、short_post.js、Code.gs、clips.yml、wave.js 要一致
{
  const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(/^N = 3$/m.test(rd('tool/explainer/clips.py')), 'clips.py N = 3（2026-12-17 起回到 12/03 的每支 3 段，CLIP_PER 4 只是編號：1–4 早上、5–8 傍晚）');
  assert.ok(/const CLIP_PER = 4;/.test(rd('tool/short_post.js')) && /const CLIP_PER = 4;/.test(gs), 'CLIP_PER = 4');
  assert.ok(rd('.github/workflows/clips.yml').includes('[ "$n" -gt 4 ]') && rd('.github/workflows/clips.yml').includes("'10']"), 'clips.yml 5–10 = evening（2026-12-19 起傍晚 6 支獨立短片）');
  // 傍晚獨立短片（2026-12-19）：Code.gs 的時段要排到精華 10、wave.js 收得下 9、10
  assert.ok(/CLIP_PLAN_SOLO = \[[\s\S]*n: 10, from: 21/.test(gs) && /d >= SOLO_FROM \? CLIP_PLAN_SOLO/.test(gs), 'Code.gs CLIP_PLAN_SOLO 精華 5–10');
  assert.ok(rd('functions/mail/wave.js').includes('7, 8, 9, 10]'), 'wave.js 收精華 9、10');
  assert.ok(rd('functions/mail/wave.js').includes('[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(b.n)'), 'wave.js accepts 1–10');
  // 2026-12-21 起一天 6 支（含 9 點完整版）、每支至少隔 3 小時（使用者 2026-12-20；隔 1 小時以內的 41% 沒被推）
  const sp = (/const CLIP_PLAN_SPACED = \[([\s\S]*?)\];/.exec(gs) || [])[1] || '';
  const hrs = [...sp.matchAll(/from: (\d+)/g)].map(m => +m[1]).concat([9]).sort((x, y) => x - y);
  assert.deepStrictEqual(hrs, [3, 6, 9, 12, 16, 20], 'CLIP_PLAN_SPACED 時段 3、6、（9 完整版）、12、16、20');
  assert.ok(hrs.every((h, i) => !i || h - hrs[i - 1] >= 3) && 24 + hrs[0] - hrs[hrs.length - 1] >= 3, '每支至少隔 3 小時');
  assert.ok(!/n: [1-4],/.test(sp) && /n: 9, from: 16, to: 18, prev: true/.test(sp), '12/21 起不發早上那支剪的精華（同主題第二支 FB 不推），16 點是昨天的精華 9');
  assert.ok(/d >= SPACED_FROM \? CLIP_PLAN_SPACED/.test(gs), 'clipPlanOf 12/21 起用 CLIP_PLAN_SPACED');
  // 2026-12-29 起 6 支全發、多一個 0 點（使用者 2026-12-28）：直接跑 Code.gs 的時段表，看支數、間隔，和後台時間表對得起來
  const block = gs.slice(gs.indexOf('const CLIP_PLAN_1216'), gs.indexOf('\n', gs.indexOf('const clipPlanOf')));
  const planOf = new Function(block + '; return clipPlanOf;')(), p6 = planOf('2026-12-29'), h6 = p6.map(c => c.from).concat([9]).sort((x, y) => x - y);
  assert.deepStrictEqual(planOf('2026-12-28').map(c => c.n).sort(), [5, 6, 7, 8, 9], '12/28 台北當天還是 5 支');
  assert.deepStrictEqual(p6.map(c => c.n).sort((x, y) => x - y), [5, 6, 7, 8, 9, 10], '12/29 起精華 5–10 都發');
  assert.deepStrictEqual(h6, [0, 3, 6, 9, 12, 16, 20], '12/29 起 0、3、6、（9 完整版）、12、16、20');
  assert.ok(h6.every((h, i) => (h6[(i + 1) % 7] - h + 24) % 24 >= 3), '每支至少隔 3 小時，跨日也是');
  const TL = require('../site/admin/timeline.js'), iss = '2026-12-28';
  for (const c of p6) assert.strictEqual(TL.SLOTS['clip' + c.n].at(iss), Date.parse((c.prev ? '2026-12-29' : iss) + 'T' + String(c.from).padStart(2, '0') + ':00:00+08:00'), '後台時間表的精華 ' + c.n + ' 和 Code.gs 一樣');
  assert.ok(/ORDER_FROM:\s+return solo_order\(short\)/.test(rd('tool/explainer/clips.py')), 'clips.py 獨立短片 12/27 起照 solo_order 排（世界 × 台灣優先發、每天輪流）');
  assert.ok(rd('tool/explainer/voice.py').includes('clips.full_order(script)'), 'voice.py 完整版語音照 full_order（每天換時段）');
  const plan = (/const CLIP_PLAN = \[([\s\S]*?)\];/.exec(gs) || [])[1] || '';
  assert.deepStrictEqual([...plan.matchAll(/n: (\d)/g)].map(m => +m[1]).sort(), [1, 2, 3, 5, 6, 7], 'CLIP_PLAN（2026-12-17 起回到 12/03）：早上那支的精華 1–3、傍晚那支的精華 5–7（clips.py N=3）');
}
// check_short：b 資料夾要寫 slot b；和今天早上那支同一件事要擋
const CS = require('./check_short');
const tmpI = fs.mkdtempSync(path.join(os.tmpdir(), 'issues-'));
const put = (rel, obj) => { fs.mkdirSync(path.join(tmpI, rel), { recursive: true }); fs.writeFileSync(path.join(tmpI, rel, 'short.json'), JSON.stringify(obj)); };
for (const f of ['sections.json', 'summary.json', 'sources.json']) {
  const src = path.join(ROOT, 'issues', '2026-12-02', f);
  if (fs.existsSync(src)) { fs.mkdirSync(path.join(tmpI, '2026-12-02'), { recursive: true }); fs.copyFileSync(src, path.join(tmpI, '2026-12-02', f)); }
}
put('2026-12-02', short);
put('2026-12-02/b', sb);
let r5 = CS.check(path.join(tmpI, '2026-12-02', 'b'), {});
assert.ok(r5.errors.some(e => /今天早上的中文短影音是同一件事/.test(e)), '同一天同一件事要擋：' + r5.errors.join('；'));
assert.strictEqual(CS.check(path.join(tmpI, '2026-12-02', 'b'), { noRepeat: true }).errors.length, 0, '換成不撞題就通過（只差撞題）');
put('2026-12-02/b', short);
assert.ok(CS.check(path.join(tmpI, '2026-12-02', 'b'), { noRepeat: true }).errors.some(e => /要寫 "slot": "b"/.test(e)), 'b 資料夾沒寫 slot 要擋');
// 後台：傍晚那支一列，12/3 起
it = rules.dayItems('2026-12-03', at('21:30'), ctx({ 'threads-video-b': P('posted'), 'facebook-video-b': P('posted'), 'instagram-reels-b': P('posted'), 'youtube-shorts-b': P('posted') })).find(x => x.key === 'shortB');
assert.ok(it && rules.judge(it, at('21:30')) === 'ok' && it.targets.length === 4, '傍晚那支四個平台都貼了就是 ok');
assert.strictEqual(rules.judge(rules.dayItems('2026-12-02', at('21:30'), ctx({})).find(x => x.key === 'shortB'), at('21:30')), 'none', '12/3 之前沒有傍晚那支');
assert.deepStrictEqual([lastIs('我是小午，覺得有用，按個追蹤，明天見。'), lastIs('我是小五，覺得有用，按個追蹤，明天見。'), lastIs('覺得有用，按個追蹤，明天見。'), lastIs('想每天免費收到，連結在下方，明天見。'), lastIs('想每天收到，加 LINE 好友，明天見。'), lastIs('明天見。')], [0, 0, 0, 0, 0, 1], '結尾句：新的（小午＋按追蹤）、舊的通過，其他擋');
// 漲紅跌綠（2026-12-05）：head_dir、dir 寫錯要擋
put('2026-12-02', Object.assign({}, short, { head_dir: 'red' }));
assert.ok(CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).errors.some(e => /head_dir 只能是/.test(e)), 'head_dir 只能是 up／down');
// 吸引力提醒（2026-12-04）：第一句沒有大數字、中間某場用連接詞開頭 → 只提醒，不擋
const hint = (scenes) => { put('2026-12-02', Object.assign({}, short, { scenes })); return CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).warns.filter(w => /大數字|沒頭沒尾/.test(w)); };
const base = short.scenes;
assert.deepStrictEqual(hint([Object.assign({}, base[0], { lines: ['南韓 11 月出口 1,216 億美元'] }), ...base.slice(1)]).filter(w => /第 1 場/.test(w)), [], '第一句有金額不提醒');
assert.ok(hint([Object.assign({}, base[0], { lines: ['日本央行總裁植田和男', '他說 12 月可能升息'] }), ...base.slice(1)]).some(w => /第 1 場的第一句沒有大數字/.test(w)), '從人名講起要提醒');
assert.ok(hint([base[0], Object.assign({}, base[1], { lines: ['不過 1.25 元還是預估'] }), ...base.slice(2)]).some(w => /第 2 場用「不過」開頭/.test(w)), '連接詞開頭要提醒');
assert.ok(hint([base[0], ...base.slice(1, -1), Object.assign({}, base[base.length - 1], { lines: ['所以你會怎麼做', ...base[base.length - 1].lines.slice(1)] })]).every(w => !/第 \d+ 場用/.test(w) || !new RegExp('第 ' + base.length + ' 場').test(w)), '最後一場不檢查連接詞');
// 同一件事 7 天內不再講（2026-12-06）：12/6 傍晚那支重講 12/3 的中油凍漲要擋；寫了 follow_up 只提醒；不同的事不擋
{
  const oil3 = Object.assign({}, short, { date: '2026-12-03', title: '中油連 11 週凍漲、已吸收 363.9 億，荷莫茲海峽又有油輪觸雷', topic: '中油凍漲*吸收 363.9 億*', tags: ['油價', '中油', '荷莫茲海峽'] });
  const oil6 = Object.assign({}, sb, { date: '2026-12-06', title: '油價連 12 週凍漲、已吸收 370.7 億，中油這週每公升扛 2.6 元', topic: '油價凍漲*已吸收 370.7 億*', tags: ['油價', '中油', '荷莫茲海峽'] });
  put('2026-12-03', oil3); put('2026-12-06/b', oil6);
  const rr = CS.check(path.join(tmpI, '2026-12-06', 'b'), {});
  assert.ok(rr.errors.some(e => /2026-12-03 早上那支.*7 天內不再講同一件事/.test(e)), '3 天前講過的同一件事要擋：' + rr.errors.join('；'));
  put('2026-12-06/b', Object.assign({}, oil6, { self_review: Object.assign({}, oil6.self_review, { follow_up: '中油宣布下週調漲，凍漲結束' }) }));
  const rf = CS.check(path.join(tmpI, '2026-12-06', 'b'), {});
  assert.ok(!rf.errors.some(e => /7 天內不再講/.test(e)) && rf.warns.some(w => /follow_up 說有新進展/.test(w)), '有新進展只提醒');
  put('2026-12-06/b', Object.assign({}, oil6, { title: '美國 11 月工作不增反減 6,000 個', topic: '美國就業*轉弱*', tags: ['就業', 'Fed'] }));
  assert.ok(!CS.check(path.join(tmpI, '2026-12-06', 'b'), {}).errors.some(e => /7 天內不再講/.test(e)), '不同的事不擋');
  put('2026-12-11/b', oil6);
  assert.ok(!CS.check(path.join(tmpI, '2026-12-11', 'b'), {}).errors.some(e => /2026-12-03.*7 天內不再講/.test(e)), '超過 7 天不擋');
}
// 共鳴、新知（2026-12-06）：沒寫要提醒，寫了不提醒
{
  put('2026-12-02', Object.assign({}, short, { self_review: {} }));
  const w0 = CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).warns;
  assert.ok(w0.some(w => /self_review\.resonance/.test(w)) && w0.some(w => /self_review\.learn/.test(w)), '沒寫共鳴、新知要提醒');
  put('2026-12-02', Object.assign({}, short, { self_review: { resonance: '很多人有美元保單', learn: '預估多 9 萬個，結果少 6,000 個', from: '今日重點' } }));
  const w1 = CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).warns;
  assert.ok(!w1.some(w => /resonance|self_review\.learn|self_review\.from|why_over_three/.test(w)), '寫了就不提醒');
  // 題目來源：不是今日重點要寫為什麼更強
  put('2026-12-02', Object.assign({}, short, { self_review: { resonance: 'x', learn: 'y', from: '英文亞洲版' } }));
  assert.ok(CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).warns.some(w => /why_over_three/.test(w)), '英文亞洲版沒寫原因要提醒');
  put('2026-12-02', Object.assign({}, short, { self_review: { resonance: 'x', learn: 'y', from: '英文亞洲版', why_over_three: '南韓出口翻倍，三件事都沒這麼意外' } }));
  assert.ok(!CS.check(path.join(tmpI, '2026-12-02'), { noRepeat: true }).warns.some(w => /why_over_three|self_review\.from/.test(w)), '寫了原因就不提醒');
}
console.log('test_clips：全部通過');
// 2026-12-24：標籤要有 #（12/19 起一句註解把加 # 的程式吃掉）
{ const cc = require('./short_post').clipCaption, sh = { date: '2026-12-24', slot: 'b', title: 't', tags: ['台積電'] };
  assert.ok(cc(sh, { solo: true, title: 'a', caption: 'b', tags: ['內需消費', '#批發業'], n: 5 }, 'facebook', 9).includes('\n#早上五分鐘 #內需消費 #批發業\n'), '獨立短片的標籤');
  assert.ok(cc(sh, { title: 'a', n: 1 }, 'youtube', 5).includes('#早上五分鐘 #台積電'), '一般精華的標籤'); }
// 2026-12-16：FB 說明文字第一行是追蹤句，後台標題（reach.js titleOf）要跳過它、拿到真正的標題
assert.strictEqual(require('./reach').titleOf(S.clipCaption(short, { n: 2, title: '台灣 10 月出口，年增 58.9%' }, 'facebook')), '台灣 10 月出口，年增 58.9%');
console.log('test_clips：追蹤句第一行也通過');
// 2026-12-25 獨立短片的版面（player.html polish）：多排的那一列只取旁白裡拆開也不會看錯的數字；主數字排最前面；同一個數字不出現兩次
{
  const html = fs.readFileSync(path.join(__dirname, 'explainer', 'player.html'), 'utf8').replace(/\r\n/g, '\n');
  const { polishBlocks, lastOf } = new Function('const fmt = (n, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });' + html.slice(html.indexOf('const numOf ='), html.indexOf('function polishBuild(')) + 'return { polishBlocks, lastOf };')();
  const p = (l, els) => { const r = lastOf({ lines: ['a', l], els: els || [] }); return r && [r.label, r.text, r.unit].join('|'); };
  assert.deepStrictEqual(['外資卻買超 103 億', '1 美元還能換 161.5 日圓', '消費加投資成長 5.5%', '1 月 10 日就到期', '九位委員 7 比 2 通過', '漲幅吐回 8 成 5', '回升到負 16.1 點', '把產能鎖到 2030 年', '中國傳出要禁出口稀土'].map(l => p(l)),
    ['外資卻買超|103|億', '1 美元還能換|161.5|日圓', '消費加投資成長|5.5|%', null, null, null, null, null, null], '多排一列：日期、比數、幾成幾、負數不做');
  assert.strictEqual(p('總價約 1,302 億', [{ type: 'counter', value: 1302 }]), null, '畫面上已經有的數字不再排一次');
  const oil = polishBlocks({ lines: ['布蘭特油價 12 月 23 日', '一天跌了 3.5%', '收在每桶 90.65 美元', '前一天還有 93.9 美元'], els: [{ type: 'split', at: 2, cols: [['前一天', 93.9, false, 1], ['跌後', 90.65, true, 2]] }, { type: 'counter', at: 2, count_at: 2, label: '布蘭特油價', value: 90.65, decimals: 2, suffix: '' }] });
  assert.deepStrictEqual(oil.map(x => [x.label, x.text, !!x.hero]), [['布蘭特油價', '90.65', true], ['前一天', '93.9', false]], '主數字在最前面、90.65 只出現一次');
  // 2026-12-30 起大數字下面那一塊依題目變；以前的稿子長得一樣
  const N = (value, o) => Object.assign({ type: 'counter', at: 0, label: 'a', value, suffix: ' 個月' }, o), B = (els, date, last = '國發會說明年會放慢') => polishBlocks({ lines: ['台灣景氣連 12 個月紅燈', last], els }, date);
  assert.deepStrictEqual(B([N(12), N(9, { vs: true })], '2026-12-30').map(x => x.bar), [1, 0.75], '比例線從 0 開始照比例');
  for (const [els, date] of [[[N(12), N(9, { vs: true })], '2026-12-29'], [[N(12), N(9)], '2026-12-30'], [[N(12), N(9, { vs: true, suffix: ' 人' })], '2026-12-30'], [[N(12), N(-9, { vs: true })], '2026-12-30']]) assert.ok(B(els, date).every(x => x.bar == null), '不該有比例線');
  const tl = { type: 'timeline', at: 0, nodes: [['12.29', 'a'], ['01.02', 'b']] }, mini = { type: 'map', at: 1, svg: { mini: true } };
  assert.deepStrictEqual([tl, mini].map(e => B([N(12), e], '2026-12-30', '已在泰國雇 2.5 萬人').map(x => x.k).join()), ['num,tl', 'num,mini'], '有時間線或地圖就不多排一列');
  assert.strictEqual(B([N(12), tl], '2026-12-29', '已在泰國雇 2.5 萬人').length, 3, '以前的稿子照舊');
  const css = html.slice(html.indexOf('body.polish #bg'), html.indexOf('.rl{'));
  assert.ok(css.length > 3000 && !/\.pb[^{]*\{[^}]*text-shadow/.test(css) && !/shadow:[^;}]*(var\(--acc|198,244)/.test(css), '獨立短片不發光（陰影只能是黑色）');
  const cam = html.slice(html.indexOf('function polishCamera('), html.indexOf('function polishFit('));
  assert.ok(cam.includes('scale(') && !/rotate|skew/.test(cam), '字卡全程端正，不轉角度（使用者 2026-12-27）');
  assert.ok(/^POLISH_FROM = '\d{4}-\d\d-\d\d'$/m.test(fs.readFileSync(path.join(__dirname, 'explainer', 'clips.py'), 'utf8')), 'clips.py POLISH_FROM');
}
console.log('test_clips：獨立短片的版面也通過');
