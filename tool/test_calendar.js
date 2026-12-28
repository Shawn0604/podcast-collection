// 後台〈日曆〉的資料和按鈕：node tool/test_calendar.js（docs.yml 會跑），不連網路
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = (r, f) => JSON.parse(fs.readFileSync(path.join(r, f), 'utf8'));
const { build } = require('./calendar'), { act, ACTIONS } = require('./project_action');
const P = read(root, 'research/projects.json'), G = read(root, 'content/greetings.json'), D = /^\d{4}-\d\d-\d\d$/;

const ids = P.projects.map(p => p.id); assert.strictEqual(new Set(ids).size, ids.length, '專案 id 重複');
for (const p of P.projects) {
  assert.ok(/^[a-z0-9-]+$/.test(p.id) && ['idea', 'on', 'dropped'].includes(p.status) && p.name && p.why, p.id + ' 少了欄位');
  assert.ok(D.test(p.from) && D.test(p.to) && p.from <= p.to, p.id + ' 的日期不對');
  p.steps.forEach(s => {
    assert.ok(s.t && D.test(s.date) && (!s.done || D.test(s.done)), p.id + ' 的步驟要有 t、date');
    assert.ok(!s.run || ['claude', 'result'].includes(s.run) && !s.you, p.id + '「' + s.t + '」的 run 只能是 claude 或 result，而且不能同時是 you');
    if (s.after) assert.ok(P.projects.some(q => q.id === s.after), p.id + ' 的 after 對不到專案');
    if (!s.ask) return;
    // Claude 填的卡片：照片真的在、要送的內容先寫好而且還沒打開
    assert.ok(s.you, p.id + ' 的 ask 只能放在 you 的步驟'); const img = f => assert.ok(/^\/greetings\/[\w./-]+\.jpg$/.test(f) && fs.existsSync(path.join(root, 'site', f)), p.id + ' 的圖不在 site：' + f);
    if (s.ask.kind === 'pick') { assert.ok(s.ask.imgs.length >= 2 && s.ask.imgs.length <= 4 && s.ask.imgs.every(x => x.url && x.by), p.id + ' 要 2–4 張，都要有 url、by'); s.ask.imgs.forEach(x => img(x.img)); }
    else { const a = s.ask, zone = x => /[+-]\d\d:\d\d$/.test(x) && Date.parse(x); assert.ok(a.kind === 'send' && G[a.greeting] && zone(a.until) < zone(a.end) && (s.done || G[a.greeting].live === false), p.id + ' 送出前確認的內容不對，live 要是 false'); img(a.img); }
  });
  p.events.forEach(e => assert.ok(/[+-]\d\d:\d\d$/.test(e.at) && Date.parse(e.at), p.id + ' 的時間要寫完整時區'));
  if (p.greeting) assert.ok(G[p.greeting] && Date.parse(p.until) < Date.parse(p.end), p.id + ' 的祝福對不到 content/greetings.json');
}
Object.keys(G).filter(k => D.test(k)).forEach(k => assert.ok(P.projects.some(p => p.greeting === k || p.steps.some(s => s.ask && s.ask.greeting === k)), k + ' 的祝福沒有放進 research/projects.json，日曆上會看不到'));
assert.ok(!/。/.test(JSON.stringify({ a: P.projects, b: P.dates })), '給 Shawn 看的文字不加句號');

const c = build(root), by = k => c.items.filter(x => x.kind === k), S = read(root, 'research/strategy.json');
assert.strictEqual(new Set(c.items.map(x => x.id)).size, c.items.length, '日曆的 id 重複');
assert.deepStrictEqual(by('try').map(x => [x.short, x.check]), [[S.now.name, S.now.check]]);
S.trials.forEach(t => assert.ok(by('check').some(x => x.name === t.name && x.check === t.check), '少了試驗 ' + t.name));
const paused = (read(root, 'data/research/experiments-live.json').paused || {}).since, run = read(root, 'research/experiments.json').items.filter(e => e.status === 'running' && e.plan).map(e => e.plan);
by('check').filter(x => run.includes(x.id)).forEach(x => assert.strictEqual(x.paused, paused || undefined, x.name + '：實驗暫停時要標暫停，不能當成過期'));

// 按鈕：在臨時資料夾裡真的改一次，只動該動的那一個字
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'cal-'));
['research', 'content'].forEach(d => fs.mkdirSync(path.join(T, d)));
const pj = { projects: [{ id: 'a', status: 'on', name: '甲', greeting: '2027-01-01', until: '2026-12-31T20:00:00+11:00', end: '2027-01-01T19:00:00+11:00', steps: [] }, { id: 'b', status: 'idea', name: '乙', steps: [{ t: '開始', date: '2027-01-25', run: 'claude' }] }] };
const put = () => { fs.writeFileSync(path.join(T, 'research/projects.json'), JSON.stringify(pj, null, 1)); fs.writeFileSync(path.join(T, 'content/greetings.json'), JSON.stringify({ '2026-10-01': { live: true }, '2027-01-01': { live: true }, '2027-02-06': { live: true } }, null, 1)); };
const live = () => Object.values(read(T, 'content/greetings.json')).map(x => x.live), st = () => read(T, 'research/projects.json').projects.map(x => x.status), Z = s => Date.parse(s);
put();
let r = act('a', 'cancel', Z('2026-12-30T00:00:00Z'), T); assert.ok(r.changed && /不會送出/.test(r.msg)); assert.deepStrictEqual(live(), [true, false, true], '只關那一天的');
assert.ok(!act('a', 'cancel', Z('2026-12-30T00:00:00Z'), T).changed, '取消過不用再改');
assert.ok(act('a', 'resume', Z('2026-12-30T00:00:00Z'), T).changed); assert.deepStrictEqual(live(), [true, true, true]);
r = act('a', 'cancel', Z('2026-12-31T14:00:00Z'), T); assert.ok(r.changed && /還是會送出/.test(r.msg), '送到一半要講清楚');
put(); assert.ok(!act('a', 'cancel', Z('2027-01-01T09:00:00Z'), T).changed, '送完了不能取消'); assert.deepStrictEqual(live(), [true, true, true]);
assert.ok(!act('a', 'no', 0, T).changed && !act('b', 'cancel', 0, T).changed && !act('zz', 'ok', 0, T).changed && !act('a', 'rm', 0, T).changed); assert.deepStrictEqual(st(), ['on', 'idea']);
r = act('b', 'ok', 0, T); assert.ok(r.changed && /開始/.test(r.msg)); assert.deepStrictEqual(st(), ['on', 'on']);
put(); act('b', 'no', 0, T); assert.deepStrictEqual(st(), ['on', 'dropped']); assert.ok(!build(T).items.some(x => x.id === 'b'), '不做的不出現');
fs.rmSync(T, { recursive: true });

// 三個地方的動作要一致：後台 API、workflow、程式
const api = fs.readFileSync(path.join(root, 'functions/admin/api/[[path]].js'), 'utf8'), wf = fs.readFileSync(path.join(root, '.github/workflows/project.yml'), 'utf8');
assert.ok(api.includes("['" + ACTIONS.join("', '") + "'].includes(b.action)") && wf.includes('options: [tick, ' + ACTIONS.join(', ').replace(' no,', " 'no',") + ']'));
console.log('日曆測試通過：' + c.items.length + ' 件（專案 ' + by('project').length + '、提案 ' + by('idea').length + '、看成績 ' + by('check').length + '、日期 ' + by('date').length + '）');
