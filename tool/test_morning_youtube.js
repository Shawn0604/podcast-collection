// 早晨日報的動畫放到 YouTube（tool/morning_youtube.js）：假的接口，不連網。node tool/test_morning_youtube.js（docs.yml 會跑）
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'myt-')), put = (f, t) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
process.env.SUPPLY_ROOT = root; fs.mkdirSync(path.join(root, 'state'));
const M = require('./morning_youtube'), NOW = Date.parse('2026-12-31T10:30:00Z'), env = { THREADS_KEY: 'k'.repeat(40), YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'sec' };
const fb = (at, o) => Object.assign({ day: at.slice(0, 10), at: at + 'T10:00:00.000Z', page: 'morning', live: true, post: 'p' }, o);
['a', 'b', 'c', 'd', 'e'].forEach(i => { put('notes/watch/film/' + i + '/post.txt', '標題' + i + '\r\n\r\n內文第一段\r\n\r\n全文在 fiveminute.today/supply/2026-12-31\r\n'); put('notes/watch/film/' + i + '/ready.json', '{"tag":"film-' + i + '"}'); });
const fresh = () => ({ seen: { a: { slot: '2026-12-31', fb: fb('2026-12-31') }, b: { slot: '2026-12-30', fb: fb('2026-12-30') }, c: { slot: '2026-12-29', fb: fb('2026-12-31', { off: true }) }, d: { slot: '2026-12-29', fb: fb('2026-12-31', { live: false }) }, e: { slot: '2026-12-20', fb: fb('2026-12-20') }, f: { slot: '2026-12-31', fb: fb('2026-12-31') }, g: { fb: fb('2026-12-31', { page: undefined }) }, h: { seed: true } } });
(async () => {
  // 只傳真的發出去的、早晨日報粉專的、最近 3 天的；先發的先傳
  assert.deepStrictEqual(M.due(fresh(), NOW), ['b', 'a']);
  const m = M.meta('標題\n\n內文第一段\n\n全文在 fiveminute.today/supply/2026-12-31', '2026-12-31');
  assert.strictEqual(m.title, '標題'); assert.strictEqual(m.description, '內文第一段\n\n全文和資料來源：https://fiveminute.today/supply/2026-12-31/\n\n早晨日報，每天一支，看懂一條供應鏈');
  let ups = [], dms = [], logs = [], items = [], ch = 'UCmorning';
  const o = { auth: { channel: 'UCmorning' }, now: NOW, video: async t => 'V:' + t, tell: async x => dms.push(x), log: async (...a) => logs.push(a), api: { accessToken: async () => 'AT', recentUploads: async () => ({ channel: { id: ch }, items }), upload: async (t, v, x) => { ups.push([v, x.title]); return 'vid' + ups.length; } } };
  let st = fresh(); await M.run(st, o); await M.run(st, o); assert.strictEqual(await M.run(st, o), null);  // 一次一支，傳過不重複
  assert.deepStrictEqual(ups, [['V:film-b', '標題b'], ['V:film-a', '標題a']]); assert.strictEqual(st.seen.b.yt.id, 'vid1'); assert.deepStrictEqual(logs[0], ['2026-12-30', 'posted', '標題b']); assert.match(dms[0], /shorts\/vid1/);
  // 上次傳好但沒記到：認它，不再傳、不再通知
  st = fresh(); ups = []; dms = []; items = [{ id: 'old', title: '標題b' }]; assert.strictEqual(await M.run(st, o), 'old'); assert.strictEqual(ups.length + dms.length, 0);
  // 權杖是別的頻道：不發
  ch = M.MAIN; await assert.rejects(M.run(fresh(), o), /不是「早晨日報」/); assert.strictEqual(ups.length, 0);
  // 授權：連結和換權杖對得上；選到早上五分鐘就擋；別人的授權碼不收；權杖加密存
  const u = new URL(M.link(env, 'abc')), state = u.searchParams.get('state'); assert.strictEqual(u.searchParams.get('redirect_uri'), 'http://127.0.0.1:8791'); assert.ok(!u.href.includes('sec'));
  let body; global.fetch = async (x, q) => { body = q.body; return { ok: true, status: 200, json: async () => ({ access_token: 'AT', refresh_token: 'REFRESH' }) }; };
  const E = s => Object.assign({ MORNING_YT_CODE: JSON.stringify({ code: 'C', state: s }) }, env), api = id => ({ channel: async () => ({ id, title: '早晨日報' }) }), f = path.join(root, 'state/morning_youtube.enc');
  await assert.rejects(M.save(E('abc.x'), api('UCmorning')), /對不上/); await assert.rejects(M.save(env, api('UCmorning')), /對不上/);
  await assert.rejects(M.save(E(state), api(M.MAIN)), /早上五分鐘/); assert.ok(!fs.existsSync(f)); assert.strictEqual(M.load(env), null);
  await M.save(E(state), api('UCmorning'));
  assert.strictEqual(require('crypto').createHash('sha256').update(body.get('code_verifier')).digest('base64url'), u.searchParams.get('code_challenge'));
  assert.ok(!/REFRESH/.test(fs.readFileSync(f, 'utf8'))); assert.deepStrictEqual(M.load(env), { id: 'cid', secret: 'sec', refresh: 'REFRESH', channel: 'UCmorning' }); assert.strictEqual(M.load({ THREADS_KEY: env.THREADS_KEY }), null);
  fs.rmSync(root, { recursive: true, force: true }); console.log('早晨日報 YouTube 測試通過');
})().catch(e => { console.error(e); process.exit(1); });
