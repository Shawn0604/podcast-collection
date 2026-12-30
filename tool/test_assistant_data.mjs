// 助理另外要的資料（lib/assistant_data.mjs）：用 tool/fixtures/admin-api.json 的假資料
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as AD from '../lib/assistant_data.mjs';
import { READ_TOOLS } from '../lib/assistant_chat.mjs';
import { TOOL_NAME } from '../lib/admin_assistant.mjs';
import quota from './quota.js';

const FX = JSON.parse(fs.readFileSync(new URL('./fixtures/admin-api.json', import.meta.url)));
const now = Date.parse('2026-12-23T14:10:00Z');  // 墨爾本 12/24 01:10
const p = AD.planView({ ...FX.overview, today: '2026-12-23' }, FX.reach, { posts: [], scheduled: [{ at: '2026-12-23T23:00:00Z', head: '測試文章' }] }, now);
assert.equal(p.now, '12/24 01:10（台北 22:10）');
assert.equal(p.nextVideo.kind, '影片'); assert.match(p.nextVideo.at, /^12\/24 \d\d:\d\d（台北 \d\d:\d\d）$/); assert.match(p.nextVideo.in, /後$/);
assert.ok(p.schedule.some(x => x.account === '早晨日報' && x.what === '文章（放在網站）' && x.at === '12/24 10:00（台北 07:00）'));
assert.ok(AD.planView(null).error);
// 額度：配音額度下一次重置、Claude 滿了會怎樣
const q = AD.quotaView(quota.build(), { items: { tts: { used: 14, limit: 40, unit: '次' }, youtube: { err: '讀不到' } } }, Date.parse('2026-12-13T05:26:00Z'));
assert.match(q.aiVoiceResetNext, /^12\/13 19:00（台北 16:00），2 小時 34 分後$/); assert.match(q.claudeFull, /收不到當天的內容/);
assert.match(q.claudeFull, /11:00（台北 08:00）、17:00（台北 14:00）/);
const qc = AD.quotaView({ items: [{ name: 'C', static: { used: 3, limit: 100, unit: '%', at: '2026-12-19T04:00:00+08:00' } }] }, null, now); assert.match(qc.items[0].readAt, /舊數字/);
assert.doesNotMatch(AD.quotaView({ items: [{ name: 'C', static: { used: 3, limit: 100, unit: '%', at: '2026-12-23T22:00:00+08:00' } }] }, null, now).items[0].readAt, /舊/);
assert.match(AD.issueView({ date: '2026-12-23' }, now).note, /12\/24 這期還沒出/);
assert.equal(q.items.find(i => /語音/.test(i.name)).used, '14 / 40 次'); assert.equal(q.items.find(i => /YouTube/.test(i.name)).used, undefined);
// 勵志：找得到主題、找不到就說
const M = { items: [{ t: '自律的三個方法', c: '自律', p: ['早起'] }, { t: '財富', c: '財富與賺錢', p: ['先存錢'] }, { t: '沒重點', c: '自律', p: [] }] };
assert.equal(AD.motivationView(M, '自律').videos[0].title, '自律的三個方法'); assert.equal(AD.motivationView(M, '自律').found, 1);
assert.match(AD.motivationView(M, '外星人').note, /沒有/); assert.equal(AD.motivationView(M, '').videos.length, 1); assert.ok(AD.motivationView(null).error);
assert.equal(AD.issueView({ date: '2026-12-23', subject: 's', takeaways: ['a'] }).date, '12/23'); assert.ok(AD.issueView(null).error);
const w = AD.weatherView({ current: { temperature_2m: 12.7, weather_code: 51 }, daily: { time: ['2026-12-24', '2026-12-25'], weather_code: [53, 0], temperature_2m_max: [17, 21], temperature_2m_min: [12, 14], precipitation_probability_max: [97, 10], wind_speed_10m_max: [28, 20], uv_index_max: [5, 9] } });
assert.deepEqual([w.days[1].which, w.days[1].sky, w.days[1].rainChance], ['明天', '晴', '10%']); assert.ok(AD.weatherView(null).error);
READ_TOOLS.forEach(t => assert.ok(TOOL_NAME[t.name], t.name + ' 沒有中文名稱'));
console.log('assistant data tests passed');
