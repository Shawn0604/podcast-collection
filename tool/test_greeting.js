// 節日祝福（tool/greeting.js）：用假時鐘把跨年前後每小時跑一遍，不連網路。node tool/test_greeting.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const gr = require('./greeting'), m = require('./send_mail');
const all = require('../content/greetings.json'), D = '2027-01-01', iso = t => new Date(t).toISOString();

// 當地 0 點
for (const [tz, want] of [['Asia/Taipei', '2026-12-31T16:00'], ['Australia/Melbourne', '2026-12-31T13:00'], ['Asia/Kolkata', '2026-12-31T18:30'], ['Europe/London', '2027-01-01T00:00'], ['America/New_York', '2027-01-01T05:00'], ['America/Los_Angeles', '2027-01-01T08:00'], ['Pacific/Kiritimati', '2026-12-31T10:00'], ['Pacific/Pago_Pago', '2027-01-01T11:00']]) assert.strictEqual(iso(gr.midnight(D, tz)).slice(0, 16), want, tz);
assert.strictEqual(gr.midnightOf(D, { tz: '', wave: 'europe' }), gr.midnight(D, 'Europe/London'), '沒有時區用寄送時段');
assert.strictEqual(gr.midnightOf(D, { tz: 'Bad/Zone', wave: '' }), gr.midnight(D, 'Asia/Taipei'), '時區認不得用台北');

(async () => {
  const S = (token, tz, o) => Object.assign({ email: token + '@x.com', token, tz, wave: '', lang: '', line: '' }, o);
  const g = { zh: { text: 'z', img: 'i' }, en: { text: 'e', img: 'i' }, social: ['facebook'] };
  const world = o => {
    o = o || {};
    const w = { t: 0, ids: [], out: [], subs: [S('mel', 'Australia/Melbourne', { line: 'U1' }), S('tpe', 'Asia/Taipei'), S('ind', 'Asia/Kolkata'), S('ldn', 'Europe/London', { lang: 'en' }), S('nyc', 'America/New_York'), S('la', 'America/Los_Angeles'), S('kir', 'Pacific/Kiritimati'), S('pago', 'Pacific/Pago_Pago'), S('l', 'Asia/Taipei', { email: 'line:u2', line: 'U2' })] };
    const put = k => async r => { if (o.fail && o.fail(k, r, w)) throw new Error('壞了'); w.out.push([k + (r ? ':' + r.token : ''), w.t]); };
    w.run = () => gr.run({ date: D, g, idOf: t => t, now: () => w.t, say: () => {}, sleep: async ms => { w.t += ms; if (o.sleep) o.sleep(w); }, subs: async () => w.subs,
      log: async q => { const added = (q.add || []).filter(x => !w.ids.includes(x)); w.ids = w.ids.filter(x => !(q.remove || []).includes(x)).concat(added); return { ids: w.ids.slice(), added }; },
      send: { mail: put('mail'), line: put('line'), facebook: put('facebook') } });
    // 每小時第 min 分觸發一次；上一次還在等就排隊，跑完馬上接著跑（greeting.yml 的 concurrency）
    w.hours = async min => { const t0 = Date.parse(D + 'T00:00:00Z'), es = []; for (let h = -16; h <= 15; h++) { const at = t0 + h * 3600e3 + min * 60e3; if (at < t0 - 15.5 * 3600e3 || at > t0 + 15 * 3600e3) continue; w.t = Math.max(w.t, at); es.push(...(await w.run()).errors); } return es; };
    return w;
  };
  const at = x => ({ facebook: 'Asia/Taipei', l: 'Asia/Taipei' }[x] || { mel: 'Australia/Melbourne', tpe: 'Asia/Taipei', ind: 'Asia/Kolkata', ldn: 'Europe/London', nyc: 'America/New_York', la: 'America/Los_Angeles', kir: 'Pacific/Kiritimati', pago: 'Pacific/Pago_Pago' }[x]);
  const N = 11;  // 8 封信、2 則 LINE、1 個社群（Facebook）
  for (const min of [0, 1, 17, 30, 44, 59]) {
    const w = world(); assert.deepStrictEqual(await w.hours(min), []);
    assert.strictEqual(w.out.length, N, '第 ' + min + ' 分觸發：每一份剛好一次');
    assert.strictEqual(new Set(w.out.map(x => x[0])).size, N, '沒有重複');
    for (const [k, t] of w.out) assert.strictEqual(iso(t), iso(gr.midnight(D, at(k.split(':').pop()))), k + ' 在當地 0 點整');
  }
  // 第一次寄失敗：取消登記，下一個小時補，不會漏也不會重複
  let bad = true, w = world({ fail: (k, r) => k === 'mail' && r.token === 'tpe' && bad && !(bad = false) });
  assert.strictEqual((await w.hours(17)).length, 1); assert.strictEqual(w.out.length, N); assert(w.out.find(x => x[0] === 'mail:tpe')[1] <= gr.midnight(D, 'Asia/Taipei') + 3600e3 + 17 * 60e3, '下一個小時補上');
  // 一直失敗：過 3 小時就不再試（不會半天後才收到新年快樂）
  const tries = [];
  w = world({ fail: (k, r, x) => k === 'mail' && r.token === 'tpe' && tries.push(x.t) }); await w.hours(17); assert.strictEqual(w.out.length, N - 1, '其他人照常收到');
  assert(tries.length > 1 && Math.max(...tries) <= gr.midnight(D, 'Asia/Taipei') + 3 * 3600e3, '0 點後 3 小時就不再試');
  // 等的時候退訂：不寄
  w = world({ sleep: x => { x.subs = x.subs.filter(r => r.token !== 'tpe'); } }); await w.hours(17); assert(!w.out.some(x => x[0] === 'mail:tpe'), '等的時候退訂的人不寄');
  // 沒有英文版：英文讀者不寄
  assert(!gr.targets(D, { zh: g.zh }, w.subs, t => t).some(x => x.r && x.r.lang === 'en'), '沒有英文版就不寄給英文讀者');

  // 內容：圖在、沒有句號、祝福信有主旨、圖、退訂、純文字版；日期和 Code.gs 一致
  const gs = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), days = Object.keys(all).filter(k => /^\d/.test(k));
  const gd = JSON.parse(gs.match(/GREET_DAYS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));  // 在後台〈日曆〉取消會把 live 改 false，GREET_DAYS 留著沒關係（greeting.js 看 live）
  assert.ok(days.filter(d => all[d].live).every(d => gd.includes(d)) && gd.every(d => days.includes(d)), '要送的日子都要在 Code.gs 的 GREET_DAYS');
  const { socialStopped } = require('../site/admin/rules.js');
  for (const d of days) for (const s of all[d].social || []) assert.ok(typeof gr[s] === 'function' && !socialStopped(s, d), d + ' 的祝福排到停發的平台：' + s);
  for (const d of days) for (const l of ['zh', 'en']) if (all[d][l]) {
    const x = all[d][l], file = path.join(__dirname, '..', 'site', x.img), o = m.greetingMail(x, 'tok', l);
    assert(fs.existsSync(file) && fs.statSync(file).size < 1e6, d + ' ' + l + ' 的圖要在 site/ 裡、小於 1 MB（LINE 預覽圖上限）');
    assert(!/。$/.test(x.text), '祝福不放句號');
    assert(o.subject && o.html.includes(x.img) && o.html.includes(l === 'en' ? 'unsubscribe' : '修改或退訂') && o.text.includes(x.text), d + ' ' + l + ' 的信');
    assert.strictEqual(gr.lineMessages(x)[0].originalContentUrl, 'https://fiveminute.today' + x.img);
  }
  console.log('greeting tests passed');
})().catch(e => { console.error(e); process.exit(1); });
