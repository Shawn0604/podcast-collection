// 值班助理 bot 選單（lib/bot_views.mjs）的測試：假的後台資料，不連網路。node tool/test_bot_views.mjs
import assert from 'assert';
import * as V from '../lib/bot_views.mjs';
const strip = s => s.replace(/<[^>]+>/g, '');
const today = '2026-11-28';

// 按鈕文字、指令 → 頁面
for (const [t, want] of [['📊 助理狀況', 'status'], ['/status', 'status'], ['/start', 'status'], ['📋 昨天日報', 'report'], ['📈 數據統計', 'stats'], ['/stats', 'stats'],
  ['🎬 短影音成效', 'shorts'], ['🔎 研究分析', 'research'], ['💬 讀者留言', 'readers'], ['🧪 學習進度', 'learning'], ['📅 最新週報', 'weekly'], ['/help', 'help'], ['你好', 'help'], ['status', 'status'], ['📊 狀況', 'status'], ['🎬 短影音', 'shorts'], ['❓ 說明', 'help']])
  assert.strictEqual(V.route(t), want, t);
// 每一個按鈕都有對應的頁面、每一頁都有指令
const pages = V.KEYBOARD.keyboard.flat().map(b => V.route(b.text));
assert.deepStrictEqual(pages, ['status', 'report', 'stats', 'shorts', 'research', 'readers', 'learning', 'weekly', 'help']);
// 三欄三列、短名稱、可以收起來（使用者 2026-11-28：兩欄四列會擋到訊息）
assert.deepStrictEqual(V.KEYBOARD.keyboard.map(r => r.length), [3, 3, 3]);
assert.ok(V.KEYBOARD.keyboard.flat().every(b => [...b.text].length <= 6), '按鈕名稱要短');
assert.strictEqual(V.KEYBOARD.is_persistent, false);
assert.deepStrictEqual(V.COMMANDS.map(c => V.route('/' + c.command)), ['status', 'report', 'stats', 'shorts', 'research', 'readers', 'learning', 'weekly', 'help']);

// 📈 數據統計：最近 7 天和前 7 天
const o = { ok: true, today, active: 15, byChannel: { email: 12, line: 2, both: 1 }, sources: [{ source: 'direct:home', new30: 6 }, { source: 'threads:issue', new30: 2 }, { source: 'old', new30: 0 }],
  days: [{ date: '2026-11-27', joined: 1, left: 0 }, { date: '2026-11-22', joined: 8, left: 1 }, { date: '2026-11-18', joined: 2, left: 0 }, { date: '2026-11-05', joined: 1, left: 0 }] };
const reach = { ok: true,
  posts: [{ date: '2026-11-27', platform: 'facebook', type: 'video', title: '黃仁勳：中國不是敵人', views: 8499, url: 'https://fb/1' }, { date: '2026-11-26', platform: 'facebook', type: 'post', title: '圖卡', views: 12 },
    { date: '2026-11-25', platform: 'threads', type: 'video', title: '晶片股', views: 300 }, { date: '2026-11-25', platform: 'instagram', type: 'video', title: '晶片股', views: 4 },
    { date: '2026-11-18', platform: 'facebook', type: 'video', title: '舊的', views: 279 }],
  visits: [{ date: '2026-11-27', platform: 'site', value: 150 }, { date: '2026-11-23', platform: 'site', value: 100 }, { date: '2026-11-19', platform: 'site', value: 10 }],
  refs: [{ title: 'facebook.com', value: 190 }, { title: '', value: 40 }],
  audience: [{ date: '2026-11-27', platform: 'facebook', value: 35 }, { date: '2026-11-20', platform: 'facebook', value: 30 }, { date: '2026-11-27', platform: 'line', value: 3 }] };
const s = strip(V.stats(o, reach, today));
for (const re of [/數據統計・11\/28/, /訂閱　15 位（Email 12・LINE 2・兩者 1）/, /近 7 天 \+9 \/ −1（前 7 天 \+2 \/ −0）・近 30 天 \+12 \/ −1/, /社群觀看　8,815 ↑（前 7 天 279）/,
  /FB 8,511・Threads 300・IG 4/, /短影音 8,803・圖文 12/, /網站造訪　250 ↑（前 7 天 10）/, /facebook.com 190・direct 40/, /direct:home 6・threads:issue 2/, /追蹤人數　FB 35・LINE 3/])
  assert.ok(re.test(s), re + '\n' + s);
assert.ok(!/old 0/.test(s));

// 🎬 短影音成效
const sh = strip(V.shorts(reach, { learning: { coverage: { with_24h: 3 } } }, today));
for (const re of [/合計觀看 8,803 ↑（前 7 天 279）/, /FB 中位數 8,499（1 支）/, /1\. FB 8,499｜黃仁勳/, /最少：IG 4/, /24 小時的數字：3 則/]) assert.ok(re.test(sh), re + '\n' + sh);
assert.ok(/還沒有短影音的數字/.test(V.shorts({ posts: [] }, {}, today)));

// 🔎 研究分析、💬 讀者留言、🧪 學習進度、📅 最新週報
const bot = {
  weekly: { date: '2026-11-27', text: '第一行\n\n🔎 短影片可以學什麼\n人名標題', sections: { research: '人名標題 <b>', readers: '4 則留言', learning: '量到 0 支' } },
  research: { fetched_at: '2026-11-27T14:51:46Z', top: [{ channel: 'Bloomberg Originals', title: "Jensen Huang: China Is 'Not Our Enemy'", views: 1960000, ratio: 150.8, url: 'https://youtube.com/shorts/x' }] },
  learning: { built_at: '2026-11-28T03:50:00Z', coverage: { posts: 109, with_24h: 0, with_72h: 0, videos: 40, videos_with_short: 40, videos_labeled: 0 } },
  playbook: [{ id: 'R1', rule: '標題要有具名的公司或人', status: '採用' }, { id: 'R2', rule: '人名＋職稱：原話', status: '觀察中' }],
};
const rs = V.research(bot);
assert.ok(/人名標題 &lt;b&gt;/.test(rs), '週報內容要跳脫');
assert.ok(/Bloomberg Originals｜1,960,000（150.8 倍）/.test(strip(rs)), rs);
assert.ok(/還沒有研究資料/.test(V.research({})));
const fb = { ratings: [{ date: '2026-11-27', v: 'up', text: '很清楚' }, { date: '2026-11-26', v: 'down', text: '' }, { date: '2026-11-10', v: 'up', text: '太舊' }], wishes: [{ date: '2026-11-25', text: '想看日圓' }] };
const rd = strip(V.readers(fb, bot, today));
for (const re of [/👍 1・👎 1/, /「很清楚」11\/27/, /想看日圓（11\/25）/, /4 則留言/]) assert.ok(re.test(rd), re + '\n' + rd);
assert.ok(!/太舊/.test(rd));
const ln = strip(V.learning(bot));
for (const re of [/第一階段：只量、不改/, /量到 109 則貼文；有發出後 24 小時數字的 0 則/, /✅ R1 標題要有具名的公司或人（採用）/, /👀 R2/, /預設週期/]) assert.ok(re.test(ln), re + '\n' + ln);
assert.ok(/週一週報・11\/27\n第一行/.test(strip(V.weekly(bot))));
assert.ok(/還沒有週一週報/.test(V.weekly({})));
assert.ok(V.help().split('\n').filter(l => /^\S+ \S+：/.test(l)).length >= 8);

// 🗳 一鍵同意：按鈕資料只認得「ap:／rj:＋建議編號」，其他一律不是
assert.deepStrictEqual(V.decision('ap:2026-12-07-1'), { id: '2026-12-07-1', decision: 'approve' });
assert.deepStrictEqual(V.decision('rj:2026-12-07-2'), { id: '2026-12-07-2', decision: 'reject' });
for (const bad of ['ap:../../x', 'ap:2026-12-07', 'xx:2026-12-07-1', 'ap:2026-12-07-1 rm', '', null]) assert.strictEqual(V.decision(bad), null, String(bad));
assert.strictEqual(V.route('ap:2026-12-07-1'), 'decision');
const prop = { id: '2026-12-07-1', rule: 'R2', title: '人名＋職稱：原話', from: '觀察中', to: '測試中', reason: '研究員兩週都看到 <b>', experiment: '單數日用新標題' };
const pt = V.proposalText(prop, 1);
assert.ok(/建議 1：R2 人名＋職稱：原話/.test(strip(pt)) && /觀察中 → 測試中/.test(strip(pt)) && /怎麼試：單數日用新標題/.test(pt) && /&lt;b&gt;/.test(pt), pt);
assert.deepStrictEqual(V.proposalButtons(prop).inline_keyboard[0].map(b => b.callback_data), ['ap:2026-12-07-1', 'rj:2026-12-07-1']);
assert.ok(V.proposalButtons(prop).inline_keyboard[0].every(b => Buffer.byteLength(b.callback_data) <= 64), 'Telegram callback_data 最多 64 bytes');
console.log('all bot view tests passed');
