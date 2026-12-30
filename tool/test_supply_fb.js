// 供應鏈分析發 Facebook（tool/supply_fb.js）：全部用假的 Graph API，不連網。node tool/test_supply_fb.js（docs.yml 會跑）
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sfb-')), put = (f, t) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
process.env.SUPPLY_ROOT = root;
const F = require('./supply_fb');
const T = s => Date.parse('2026-12-' + s + ':00+08:00'), ids = ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc', 'ddddddddddd'];
const art = (id, style, extra = '') => '<!-- ' + JSON.stringify({ id, style, channel: '頻道' }) + ' -->\n【標題 ' + id[0] + '】\n\n第一段，接著講\n\n![圖](2.webp)\n\n' + extra + '第二段\n\n資料來源：\n甲｜https://a.test/1\n乙｜https://b.test/2\n';
const fresh = withD => {
  put('data/watch/channels.json', JSON.stringify({ settings: { post_hour: 7, fb: { on: true, hour: 18, first: [ids[1]] } } }));
  put('notes/a.md', art(ids[0], 'research')); put('notes/b.md', art(ids[1], 'research')); put('notes/c.md', art(ids[2], '')); put('notes/d.md', art(ids[3], 'research', '◆ 小標\n\n| 公司 | 狀況 |\n| 甲 | 缺貨 |\n\n'));
  ids.slice(0, 2).forEach(i => ['1', '2', '10'].forEach(n => put('notes/watch/pics/' + i + '/social/' + n + '.jpg', i + n)));
  const st = { seen: { [ids[0]]: { file: 'notes/a.md', slot: '2026-12-20' }, [ids[1]]: { file: 'notes/b.md', slot: '2026-12-25' }, [ids[2]]: { file: 'notes/c.md', slot: '2026-12-19' }, [ids[3]]: { file: 'notes/d.md', slot: '2026-12-18' } } };
  if (!withD) delete st.seen[ids[3]];
  put('state/watch.json', JSON.stringify(st)); return st;
};
let calls, up, dms, logs, reply;
global.fetch = async (u, o) => { up.push([...o.body.keys()].join()); return { ok: true, status: 200, json: async () => ({ id: 'photo' + up.length }) }; };
let site = () => true;
const go = (st, now) => F.run(st, { now, online: async a => site(a), pages: { main: { id: 'P', token: 'tk' }, morning: { id: 'M', token: 'mk' } }, tell: async m => { dms.push(m); }, log: async (...a) => { logs.push(a); },
  fb: { GRAPH: 'https://g', call: async (m, u, p) => { calls.push([m, u, p]); const r = reply && reply(m, u, p); if (r instanceof Error) throw r; return r || (m === 'GET' ? { data: [] } : { id: 'P_' + calls.length }); } } });
const reset = () => { calls = []; up = []; dms = []; logs = []; reply = null; };
const feed = () => calls.filter(c => c[0] === 'POST' && /\/feed$/.test(c[1]));
(async () => {
  // 順序：first 的排前面；整理版不發，有小標和表格的照發（2026-12-29 起文章分段）
  let st = fresh(true); reset();
  assert.deepStrictEqual(F.queue(st, T('28T10:00')).map(a => a.id), [ids[1], ids[3], ids[0]]); assert.strictEqual(F.message(F.queue(st, T('28T10:00'))[1]), '標題 d\n\n第一段，接著講\n\n◆ 小標\n\n甲\n狀況：缺貨\n\n第二段\n\n資料來源放在留言'); st = fresh();
  // last 的排最後面，沒列到的排中間
  assert.deepStrictEqual(F.queue(st, T('28T10:00'), { first: [], last: [ids[1]] }).map(a => a.id), [ids[0], ids[1]]);
  assert.deepStrictEqual(F.queue(st, T('28T10:00'), { first: [], last: [ids[0]] }).map(a => a.id), [ids[1], ids[0]]);
  // 早上 6 點以前不排；之後排進 18:00，圖照數字順序、全部附上，全文沒有圖的語法
  await go(st, T('28T05:30')); assert.strictEqual(feed().length, 0);
  await go(st, T('28T07:10'));
  let p = feed()[0][2];
  assert.strictEqual(p.scheduled_publish_time, String(T('28T18:00') / 1000)); assert.strictEqual(p.published, 'false'); assert.strictEqual(p.unpublished_content_type, 'SCHEDULED');
  assert.strictEqual(p.message, '標題 b\n\n第一段，接著講\n\n第二段\n\n資料來源放在留言'); assert.deepStrictEqual(['0', '1', '2'].map(i => JSON.parse(p['attached_media[' + i + ']']).media_fbid), ['photo1', 'photo2', 'photo3']); assert.ok(/temporary/.test(up[0]));
  assert.ok(st.seen[ids[1]].fb.day === '2026-12-28' && dms.length === 1 && /後面還有 1 篇/.test(dms[0]) && /21:00（台北 18:00）/.test(dms[0]));
  // 同一天再跑：不重複排；文章改過：刪掉舊的、換新的、時間不變
  reset(); await go(st, T('28T10:00')); assert.strictEqual(calls.length, 0);
  put('notes/b.md', art(ids[1], 'research').replace('第二段', '改過的第二段')); await go(st, T('28T12:00'));
  assert.ok(calls.some(c => c[2].method === 'delete') && feed().length === 1 && /改過的第二段/.test(feed()[0][2].message) && feed()[0][2].scheduled_publish_time === String(T('28T18:00') / 1000));
  // 發出以後補留言，只補一次；第二天換下一篇
  reset(); reply = (m, u) => m === 'GET' && !/_posts$/.test(u) ? { is_published: true } : null;
  await go(st, T('28T18:20')); const c = calls.find(x => /\/comments$/.test(x[1])); assert.strictEqual(c[2].message, '2 個資料來源都在這裡：https://fiveminute.today/supply/2026-12-25/'); assert.strictEqual(logs.length, 1);
  reset(); await go(st, T('28T20:00')); assert.strictEqual(calls.length, 0);
  await go(st, T('29T07:10')); assert.ok(/標題 a/.test(feed()[0][2].message));
  // 使用者把排程刪掉：記成不發，不會排回去；當天文章改過也不會
  reset(); reply = (m, u) => m === 'GET' && !/_posts$/.test(u) ? new Error('Facebook /x 400 Unsupported get request. Object with ID x does not exist') : null;
  put('notes/a.md', art(ids[0], 'research').replace('第二段', '又改')); await go(st, T('29T12:00')); assert.ok(st.seen[ids[0]].fb.off && !feed().length);
  // 沒有庫存：提醒，不發；權限或連線的錯誤不能當成被刪掉
  reset(); await go(st, T('30T07:10')); assert.ok(!feed().length && /庫存用完/.test(dms[0]));
  st = fresh(); st.seen[ids[1]].fb = { day: '2026-12-28', at: new Date(T('28T18:00')).toISOString(), v: 'x', post: 'P_9' };
  reset(); reply = m => m === 'GET' ? new Error('Facebook /x 500 busy') : null; await assert.rejects(() => go(st, T('28T19:00')), /busy/); assert.ok(!st.seen[ids[1]].fb.off);
  // 排好但紀錄沒存到：粉專上已經有就認它，不重複發
  st = fresh(); reset(); reply = (m, u) => /scheduled_posts$/.test(u) ? { data: [{ id: 'P_7', message: '標題 b\n\n第一段', scheduled_publish_time: T('28T18:00') / 1000 }] } : null;
  await go(st, T('28T09:00')); assert.ok(!feed().length && st.seen[ids[1]].fb.post === 'P_7');
  // 網站上還沒有（或還是舊版）的不發，先發下一篇；全部都沒有就等下一次
  st = fresh(); reset(); site = a => a.id !== ids[1]; await go(st, T('28T09:00')); assert.ok(/標題 a/.test(feed()[0][2].message) && !st.seen[ids[1]].fb);
  st = fresh(); reset(); site = () => false; await go(st, T('28T09:00')); assert.ok(!feed().length && !dms.length); site = () => true;
  { const a = F.queue(fresh(), T('28T09:00'))[0], f = global.fetch, page = (status, html) => { global.fetch = async () => ({ ok: status === 200, status, text: async () => html }); };
    page(200, '<h1><span>標題</span> b</h1><p>第一段，接著講</p><figure></figure><p>第二段</p>'); assert.strictEqual(await F.online(a), true);
    page(200, '<h1>標題 b</h1><p>第一段，接著講</p>'); assert.strictEqual(await F.online(a), false); page(404, ''); assert.strictEqual(await F.online(a), false);
    page(503, ''); await assert.rejects(F.online(a), /503/); global.fetch = f; }
  // 換粉專：排在舊粉專、還沒發的撤掉，改排到新粉專，兩邊用各自的權杖；已經發在舊粉專的照樣用舊的補留言，不會重發
  const cfg = page => put('data/watch/channels.json', JSON.stringify({ settings: { fb: { on: true, page, hour: 18, first: [ids[1]] } } }));
  st = fresh(); reset(); await go(st, T('28T07:10')); const old = st.seen[ids[1]].fb.post; cfg('morning'); reset(); await go(st, T('28T09:00'));
  assert.deepStrictEqual(calls.filter(c => c[2].method === 'delete').map(c => [c[1], c[2].access_token]), [['https://g/' + old, 'tk']]);
  assert.ok(feed().length === 1 && feed()[0][1] === 'https://g/M/feed' && feed()[0][2].access_token === 'mk' && st.seen[ids[1]].fb.page === 'morning' && /早晨日報/.test(dms[0]));
  reset(); await go(st, T('28T10:00')); assert.strictEqual(calls.length, 0);
  st = fresh(); st.seen[ids[1]].fb = { day: '2026-12-28', at: new Date(T('28T18:00')).toISOString(), v: 'x', post: 'P_9' }; cfg('morning'); reset(); reply = (m, u) => m === 'GET' && !/_posts$/.test(u) ? { is_published: true } : null;
  await go(st, T('28T18:20')); assert.ok(calls.every(c => c[2].access_token === 'tk') && calls.some(c => /\/comments$/.test(c[1])) && !feed().length);
  cfg('main');
  // 太晚才跑到：21 點前直接發，之後留到明天；關掉就不發
  st = fresh(); reset(); await go(st, T('28T17:55')); assert.ok(feed()[0][2].scheduled_publish_time === undefined && feed()[0][2].published === undefined);
  st = fresh(); reset(); await go(st, T('28T21:30')); assert.strictEqual(feed().length, 0);
  put('data/watch/channels.json', JSON.stringify({ settings: { fb: { on: false, hour: 18, first: [] } } })); await go(st, T('28T10:00')); assert.strictEqual(feed().length, 0);
  // 只發動畫（settings.fb.film）：沒有做好的動畫不排；有就傳影片、記貼文編號；今天已經排好文章的，換成動畫、時間不變
  const vset = { on: true, film: true, page: 'morning', hour: 18, first: [], last: [] }, vids = [];
  const goV = (st, now) => F.run(st, { now, set: vset, wait: 1, online: async () => true, pages: { main: { id: 'P', token: 'tk' }, morning: { id: 'M', token: 'mk' } }, tell: async m => { dms.push(m); }, log: async (...a) => { logs.push(a); }, video: async (...a) => { vids.push(a); return 'V1'; },
    fb: { GRAPH: 'https://g', call: async (m, u, p) => { calls.push([m, u, p]); return m === 'GET' && /scheduled_posts$/.test(u) && vids.length ? { data: [{ id: 'M_9', message: '動畫標題\n\n內文', scheduled_publish_time: T('28T18:00') / 1000 }] } : { data: [] }; } } });
  st = fresh(); reset(); await goV(st, T('28T10:00')); assert.ok(!vids.length && !feed().length && /動畫/.test(dms[0]));
  put('notes/watch/film/' + ids[1] + '/ready.json', JSON.stringify({ tag: 'film-b', v: '1' })); put('notes/watch/film/' + ids[1] + '/post.txt', '動畫標題\n\n內文\n');
  st = fresh(); st.seen[ids[1]].fb = { day: '2026-12-28', at: new Date(T('28T18:00')).toISOString(), v: 'old', post: 'M_1', page: 'morning' }; reset(); await goV(st, T('28T10:00'));
  assert.ok(calls.some(c => c[1] === 'https://g/M_1' && c[2].method === 'delete') && !feed().length); assert.deepStrictEqual(vids.map(v => [v[0].id, v[1], v[2], v[3], v[4]]), [['M', 'film-b', '動畫標題', '動畫標題\n\n內文', T('28T18:00') / 1000]]);
  assert.ok(st.seen[ids[1]].fb.post === 'M_9' && st.seen[ids[1]].fb.at === new Date(T('28T18:00')).toISOString()); reset(); await goV(st, T('28T12:00')); assert.ok(vids.length === 1 && !calls.length);
  st = fresh(); reset(); vids.length = 0; await goV(st, T('28T10:00')); assert.ok(vids.length === 1 && st.seen[ids[1]].fb.post === 'M_9' && /後面還有 0 篇/.test(dms[0]));
  fs.rmSync(root, { recursive: true, force: true }); console.log('供應鏈分析發 Facebook 測試通過');
})().catch(e => { console.error(e); process.exit(1); });
