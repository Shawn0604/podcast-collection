// 值班助理 bot 選單（lib/bot_views.mjs）的測試：假的後台資料，不連網路。node tool/test_bot_views.mjs
import assert from 'assert';
import * as V from '../lib/bot_views.mjs';
const strip = s => s.replace(/<[^>]+>/g, '');
const today = '2026-11-28';

// 按鈕文字、指令 → 頁面
for (const [t, want] of [['📊 助理狀況', 'status'], ['/status', 'status'], ['/start', 'status'], ['📋 昨天日報', 'report'], ['📈 數據統計', 'stats'], ['/stats', 'stats'],
  ['🎬 短影音成效', 'shorts'], ['🔎 研究分析', 'research'], ['💬 讀者留言', 'readers'], ['🧪 學習進度', 'learning'], ['📅 最新週報', 'weekly'], ['/help', 'help'], ['你好', 'chat'], ['status', 'status'], ['📊 狀況', 'status'], ['🎬 短影音', 'shorts'], ['❓ 說明', 'help']])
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
reach.refs.push({ title: 'm.facebook.com', value: 20 }, { title: 'l.instagram.com', value: 5 });
reach.posts.push({ date: '2026-11-26', platform: 'telegram-zh', type: 'video', title: '晶片股', views: 1 }, { date: '2026-11-26', platform: 'telegram-en', type: 'video', title: 'Chips', views: 2 });
reach.audience.push({ date: '2026-11-27', platform: 'telegram-zh', value: 2 }, { date: '2026-11-27', platform: 'telegram-en', value: 2 });
const s = strip(V.stats(o, reach, today));
// 先回答「這週成長多少」，再看從看到訂閱每一步，來源用白話、Facebook 的網址合在一起、Telegram 中英文合在一起
for (const re of [/數據・11\/28/, /訂閱 15 位　這週 \+9／−1（上週 \+2／−0）/, /社群觀看 8,818 → 網站造訪 250 → 新訂閱 9/, /（上週 279 → 10 → 2）/, /每 100 次造訪約有 3\.6 位訂閱/,
  /社群觀看　FB 8,511・Threads 300・IG 4・Telegram 3/, /短影音 8,806・圖文 12/, /網站從哪裡來　Facebook 210・直接打開或 App 內 40・Instagram 5/,
  /新訂閱從哪裡來（近 30 天 12 位）/, /直接打開→首頁 6・Threads→某一期 2/, /「直接打開」多半是從 FB App 裡點進來/, /追蹤　FB 35・Telegram 4・LINE 3/])
  assert.ok(re.test(s), re + '\n' + s);
assert.ok(!/old 0/.test(s));
assert.strictEqual(V.sourceName(''), '沒記到來源（早期訂閱）');
assert.strictEqual(V.sourceName('facebook_page:home'), 'FB 粉專連結→首頁');
assert.strictEqual(V.sourceName('newsite.com:issue'), 'newsite.com→某一期');

// 🎬 短影音：最新一支、這週合計（上週沒有就不比）、最多人看、標題寫法、學習進度
reach.posts.push({ date: '2026-11-28', platform: 'facebook', type: 'video', title: '美國晶片股一天漲近 5%，分析師卻說問題還沒解開', views: 183, url: 'https://fb/9' },
  { date: '2026-11-28', platform: 'threads', type: 'video', title: '美國晶片股一天漲近 5%，分析師卻說問題還沒解開', views: 44 },
  { date: '2026-11-27', platform: 'facebook', type: 'video', title: '輝達為什麼一天漲 31%？', views: 662 });
const sh = strip(V.shorts(reach, { learning: { coverage: { shorts_with_24h: 2 } } }, today));
for (const re of [/最新一支（11\/28）美國晶片股一天漲近 5%/, /FB 183・Threads 44（今天發的，還在累積）/, /這週合計 9,695 ↑（上週 279）/, /FB 9,344（3 支，一支中位數 662）/, /^Telegram 3$/m,
  /1\. FB 8,499｜黃仁勳/, /標題寫法（FB 中文）　問句 1 支，中位數 662・陳述句 2 支，中位數 4,341（樣本小）/, /已經量到「發出後一整天」的短影音 2／5 支/]) assert.ok(re.test(sh), re + '\n' + sh);
assert.ok(/還沒有短影音的數字/.test(V.shorts({ posts: [] }, {}, today)));
assert.ok(/上週還沒有短影音的數字/.test(strip(V.shorts({ posts: [{ date: '2026-11-27', platform: 'facebook', type: 'video', title: '黃仁勳', views: 5 }] }, {}, today))));

// 🔎 研究分析、💬 讀者留言、🧪 學習進度、📅 最新週報
const bot = {
  weekly: { date: '2026-11-27', text: '第一行\n\n🔎 短影片可以學什麼\n人名標題', sections: { research: '人名標題 <b>', readers: '4 則留言', learning: '量到 0 支' } },
  research: { fetched_at: '2026-11-27T14:51:46Z', top: [{ channel: 'Bloomberg Originals', title: "Jensen Huang: China Is 'Not Our Enemy'", views: 1960000, ratio: 150.8, url: 'https://youtube.com/shorts/x' }] },
  learning: { built_at: '2026-11-28T03:50:00Z', coverage: { posts: 109, with_24h: 0, with_72h: 0, videos: 40, videos_with_short: 40, videos_labeled: 0 } },
  playbook: [{ id: 'R1', rule: '標題要有具名的公司或人', status: '採用' }, { id: 'R2', rule: '人名＋職稱：原話', status: '觀察中' }],
};
const rs = V.research(bot);
assert.ok(!/人名標題/.test(rs), '週報的舊研究段不再顯示（成長研究取代）');
assert.ok(/還沒有研究資料/.test(V.research({})));
// 成長研究：成績單、瓶頸、正在試（寫稿排隊自動開始）、等你按（網站、你做）、學到的
bot.growth = { date: '2026-11-30', headline: '新訂閱 11 位', summary: ['FB 短影音佔 89%', '每 100 次造訪 1.6 位訂閱 <x>'], bottleneck: { step: 'subscribe', text: '進站多、訂閱少' }, benchmark: ['Morning Brew：推薦計畫'] };
bot.plan = [{ id: 'G-2026-11-30-1', title: '落地頁加訂閱', type: 'build', impact: '高', status: 'proposed' }, { id: 'G-2026-11-30-2', title: 'IG 加連結', type: 'manual', status: 'proposed' },
  { id: 'G-2026-11-30-3', title: '週六一週回顧', type: 'content', status: 'proposed' },
  { id: 'G-2026-11-23-1', title: 'FB 留言放連結', type: 'build', status: 'measuring', check_on: '2026-12-07' }, { id: 'G-2026-11-16-1', title: '分享帶推薦碼', status: 'done', outcome: 'worked', result: '2 週多 2 位' }];
const gr = strip(V.research(bot));
for (const re of [/成長研究/, /11\/30 週一更新/, /新訂閱 11 位/, /• 每 100 次造訪 1\.6 位訂閱 &lt;x&gt;/, /🚧 卡在訂閱　進站多、訂閱少/, /正在試　1 項・寫稿排隊 1（自動開始）/, /• FB 留言放連結（12\/7 看結果）/,
  /等你按　2 項/, /• 落地頁加訂閱（網站）/, /• IG 加連結（你做）/, /按「開始執行」/, /• 分享帶推薦碼：有效，2 週多 2 位/]) assert.ok(re.test(gr), re + '\n' + gr);
assert.ok(!/週六一週回顧（/.test(gr), '寫稿排隊的不用列在等你按');
assert.strictEqual(V.route('🔎 成長研究'), 'research');
delete bot.growth; delete bot.plan;
const fb = { ratings: [{ date: '2026-11-27', v: 'up', text: '很清楚' }, { date: '2026-11-26', v: 'down', text: '' }, { date: '2026-11-10', v: 'up', text: '太舊' }], wishes: [{ date: '2026-11-25', text: '想看日圓' }] };
const rd = strip(V.readers(fb, bot, today));
for (const re of [/👍 1・👎 1/, /「很清楚」11\/27/, /想看日圓（11\/25）/, /4 則留言/]) assert.ok(re.test(rd), re + '\n' + rd);
assert.ok(!/太舊/.test(rd));
bot.learning.coverage.shorts_with_24h = 2;
let ln = strip(V.learning(bot));
for (const re of [/第一階段：只量、不改/, /進度 ▓▓░░░ 2／5 支短影音量到「發出後一整天」/, /等你決定　目前沒有/, /✅ R1 標題要有具名的公司或人（採用）/, /👀 R2/, /進行中的實驗　沒有/, /連 2 週變差自動改回去/])
  assert.ok(re.test(ln), re + '\n' + ln);
bot.playbook[1].status = '測試中'; bot.experiments = ['R2：單數日用新標題（12/7 開始）']; bot.proposals = [{ id: '2026-12-21-1' }];
ln = strip(V.learning(bot));
for (const re of [/第二階段：一次試一件事/, /等你決定　1 條（下面各一則，有按鈕）/, /🧪 R2/, /• R2：單數日用新標題/]) assert.ok(re.test(ln), re + '\n' + ln);
bot.learning.coverage.shorts_with_24h = 34; ln = strip(V.learning(bot)); assert.ok(/已經量到 34 支/.test(ln) && !/34／5/.test(ln), ln);
{ const B = { topics: { alerts: [{ day: '2026-12-24', low: true, mains: 1, clips: 5, total: 2914 }] } };
  assert.deepStrictEqual(V.notices(B, { date: '2026-12-25', items: 1 }, '2026-12-25'), ['12/24 1 支影片和 5 支短片觀看偏低，合計 2914 次', '今天這期只有 1 則新聞，平常是 3–4 則']);
  assert.deepStrictEqual([V.notices(B, { date: '2026-12-25', items: 3 }, '2026-12-28'), V.notices({}, null, '2026-12-25'), V.notices(null, { date: '2026-12-24', items: 1 }, '2026-12-25')], [[], [], []]); }
assert.ok(/週一週報・11\/27\n第一行/.test(strip(V.weekly(bot))));
assert.ok(/還沒有週一週報/.test(V.weekly({})));
assert.ok(V.help().split('\n').filter(l => /^\S+ \S+：/.test(l)).length >= 8);

// 🗳 一鍵同意：按鈕資料只認得「ap:／rj:＋建議編號」，其他一律不是
assert.deepStrictEqual(V.decision('ap:2026-12-07-1'), { id: '2026-12-07-1', decision: 'approve' });
assert.deepStrictEqual(V.decision('rj:2026-12-07-2'), { id: '2026-12-07-2', decision: 'reject' });
for (const bad of ['ap:../../x', 'ap:2026-12-07', 'xx:2026-12-07-1', 'ap:2026-12-07-1 rm', '', null]) assert.strictEqual(V.decision(bad), null, String(bad));
assert.strictEqual(V.route('ap:2026-12-07-1'), 'decision');
// 值班助理修法的按鈕：和 tool/fix_branch.js 同一套
{
  const { createRequire } = await import('module');
  const F = createRequire(import.meta.url)('./fix_branch.js');
  for (const d of ['fx:m:2026-11-30-asia-en-wait', 'fx:n:2026-11-30-x', 'fx:r:0123456789ab', 'fx:m:../main', 'fx:r:xyz', 'fx:q:a', 'fx:m:a b', '', 'ap:2026-12-07-1']) assert.deepStrictEqual(V.fixButton(d), F.parseButton(d), d);
  assert.strictEqual(V.route('fx:m:2026-11-30-asia-en-wait'), 'fix');
  assert.strictEqual(V.route('fx:r:0123456789ab'), 'fix');
}
const prop = { id: '2026-12-07-1', rule: 'R2', title: '人名＋職稱：原話', from: '觀察中', to: '測試中', reason: '研究員兩週都看到 <b>', experiment: '單數日用新標題' };
const pt = V.proposalText(prop, 1);
assert.ok(/建議 1：R2 人名＋職稱：原話/.test(strip(pt)) && /觀察中 → 測試中/.test(strip(pt)) && /怎麼試：單數日用新標題/.test(pt) && /&lt;b&gt;/.test(pt), pt);
assert.deepStrictEqual(V.proposalButtons(prop).inline_keyboard[0].map(b => b.callback_data), ['ap:2026-12-07-1', 'rj:2026-12-07-1']);
assert.ok(V.proposalButtons(prop).inline_keyboard[0].every(b => Buffer.byteLength(b.callback_data) <= 64), 'Telegram callback_data 最多 64 bytes');
// 💬 直接打字＝問助理（使用者 2026-12-01：要是智能體，不只是按鈕）
for (const [q, want] of [['今天有什麼問題嗎', 'chat'], ['英文版為什麼沒寄？', 'chat'], ['這週訂閱怎麼樣', 'chat'], ['幫我把字幕再放大一點', 'chat'],
  ['你好', 'chat'], ['謝謝！', 'chat'], ['/foo', 'help'], ['ai:m:europe', 'aiact'], ['ai:s', 'aiact'], ['', 'help'], ['📊 狀況', 'status'], ['/stats', 'stats']]) assert.strictEqual(V.route(q), want, q);
assert.ok(V.isProblemQ('今天有什麼問題嗎') && V.isProblemQ('英文版為什麼沒寄') && !V.isProblemQ('這週訂閱怎麼樣'));
assert.strictEqual(V.KEYBOARD.input_field_placeholder, '直接問我，例如：今天有問題嗎？');
assert.ok(/直接打字問我/.test(strip(V.help())));
const snap = { problems: [{ label: '英文美洲版', state: 'fail', what: '過了 19:50 還沒推上 <b>' }], failedJobs: [{ workflow: 'short.yml', conclusion: 'failure' }], waiting: [], assistantToday: [{ fixed: 'Threads 重發一次' }] };
const woke = { url: 'https://claude.ai/code/session_x' };
let ack = V.chatAck('今天有問題嗎', snap, woke);
for (const re of [/先給你現在看得到的/, /🔴 英文美洲版：過了 19:50 還沒推上 &lt;b&gt;/, /自動工作 short\.yml 最近一次失敗/, /今天已經自己處理：Threads 重發一次/, /我去查原因，能修的直接修好，約 3–6 分鐘/, /session_x/])
  assert.ok(re.test(ack), re + '\n' + ack);
ack = V.chatAck('今天有問題嗎', { problems: [], failedJobs: [], waiting: ['英文歐洲版（15:50 前）'], assistantToday: [] }, woke);
assert.ok(/🟢 先說結論：今天的每一項目前都正常，還在等：英文歐洲版/.test(ack), ack);
ack = V.chatAck('這週訂閱怎麼樣', snap, woke);
assert.ok(!/英文美洲版/.test(ack) && /我去查，約 3–6 分鐘/.test(ack), '不是在問問題就不列狀況：' + ack);
ack = V.chatAck('今天有問題嗎', null, { error: 'Claude 429' });
assert.ok(/叫不醒 Claude（Claude 429）/.test(ack), ack);
console.log('all bot view tests passed');
