// 〈出片流程〉分頁的數字要和程式一樣（使用者 2026-12-24 要這一頁；做法改了、頁面沒改，就會變成錯的說明）；順便測獨立短片的叫法。
// 用法：node tool/test_flow_page.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const grab = (f, re) => { const m = read(f).match(re); assert(m, f + ' 找不到 ' + re + '（改了寫法？這個測試要跟著改）'); return m.slice(1).map(Number); };

const html = read('site/admin/index.html');
const F = new Function('return ' + html.match(/const FLOW_N = (\{[^;]*\});/)[1])();
const same = (name, got) => assert.deepStrictEqual([].concat(F[name]), got, '出片流程頁的 ' + name + ' 是 ' + F[name] + '，程式是 ' + got);

const solo = /LIMITS6SOLO = \{ scenes: \[(\d+), \d+\][^;]*SOLO_BEAT = \{ lines: \[(\d+), (\d+)\], chars: \[(\d+), (\d+)\], nums: (\d+) \}/;
const [scenes, l1, l2, c1, c2, nums] = grab('tool/check_short.js', solo);
same('soloMade', [scenes - 1]);  // 最後一場是結尾問句，不發
same('soloLines', [l1, l2]); same('soloChars', [c1, c2]); same('soloNums', [nums]);
same('linkMin', grab('tool/check_short.js', /LINK_MIN = (\d+)/));
const lim = grab('tool/check_short.js', /const LIMITS6 = \{ scenes: \[(\d+), (\d+)\], chars: \[(\d+), (\d+)\]/);
same('mainScenes', lim.slice(0, 2)); same('mainChars', lim.slice(2));
same('mainMax', grab('tool/short_video.py', /^V6_MAX = (\d+)/m));
same('clipRetryMin', grab('apps-script/Code.gs', /CLIP_RETRY_MIN = (\d+)/));
const py = read('tool/short_video.py');
same('models', [py.match(/GEMINI_MODELS = \[([^\]]*)\]/)[1].split(',').filter(x => x.trim()).length]);
same('retryAll', grab('tool/short_video.py', /VOICE_RETRY_ALL = (\d+)/));
same('retryScene', grab('tool/short_video.py', /VOICE_RETRY = (\d+)/));

// 選單、標題、畫面都有這一頁
for (const re of [/\['運作流程', \['flow', (?:'\w+', )*'how'\]\]/, /flow: '出片流程'/, /flow: renderFlow/]) assert(re.test(html), 'index.html 少了 ' + re);

// 叫法：12/21 起傍晚那批（5–10）叫獨立短片 1–6；早上剪的 1–4 仍叫精華（使用者 2026-12-24：「這應該不是精華了吧，不是每個都獨立的嗎」）
const R = require(path.join(root, 'site/admin/rules.js')), T = require(path.join(root, 'site/admin/timeline.js'));
assert.strictEqual(R.clipName(5, true), '獨立短片 1'); assert.strictEqual(R.clipName(10, true), '獨立短片 6'); assert.strictEqual(R.clipName(2, false), '精華 2');
assert.strictEqual(T.slotName('clip6', '2026-12-24'), '獨立短片 2');
assert.strictEqual(R.soloClip(5, '2026-12-18'), false); assert.strictEqual(R.soloClip(5, '2026-12-19'), true); assert.strictEqual(R.soloClip(3, '2026-12-24'), false);
// 哪 3 支是好聲音：後台的表和 clips.py 一樣（python 那邊 12 天一輪由 test_solo_order.py 測）；12/28 和 6 天後剛好互補
const tbl = read('tool/explainer/clips.py').match(/^FULL_SLOTS = \[(.*)\]$/m)[1];
assert.deepStrictEqual(T.FULL_SLOTS, JSON.parse('[' + tbl.replace(/\(/g, '[').replace(/\)/g, ']') + ']'), 'timeline.js 和 clips.py 的 FULL_SLOTS 不一樣');
assert.deepStrictEqual([T.fullVoice('2026-12-27'), T.fullVoice('2026-12-28'), T.fullVoice('2026-12-29'), T.fullVoice('2027-01-03'), T.fullVoice('2027-01-09')], [[1, 2, 3], [1, 4, 5], [2, 3, 6], [2, 3, 6], [1, 4, 5]]);
// 停發的平台不能算少發
assert.strictEqual(R.socialStopped('instagram-clip', '2026-12-24'), true); assert.strictEqual(R.socialStopped('facebook-clip', '2026-12-24'), false);
// Facebook 圖文 12/28 起停發，短影音不能跟著停（使用者 2026-12-27：「短片不動」）
assert.strictEqual(R.postStopped('facebook', '2026-12-27'), false); assert.strictEqual(R.postStopped('facebook', '2026-12-28'), true);
for (const k of ['facebook-video', 'facebook-clip', 'youtube-shorts', 'youtube-clip']) assert.strictEqual(R.postStopped(k, '2026-12-28'), false, k + ' 不能停');
assert.strictEqual(R.socialStopped('facebook', '2026-12-28'), false);  // 後台的 Facebook 數字照抓照顯示
assert.strictEqual(R.postsOn('2026-12-27'), true); assert.strictEqual(R.postsOn('2026-12-28'), false);
{ const day = d => R.dayItems(d, Date.parse(d + 'T15:00:00Z'), { OV: { today: '2026-12-29', runs: [], social: { days: [] } }, JOBS: null, ARCH: { zh: new Set([d]), en: new Set(), enR: new Map() } });
  const pick = (d, k) => day(d).find(x => x.key === k), late = Date.parse('2026-12-29T15:00:00Z');
  assert.strictEqual(R.judge(pick('2026-12-27', 'social'), late), 'fail');  // 停發前沒貼還是算漏
  assert.strictEqual(R.judge(pick('2026-12-28', 'social'), late), 'na'); assert.strictEqual(pick('2026-12-28', 'social').short, '已停發');
  assert.deepStrictEqual(pick('2026-12-28', 'short').targets.map(t => t.label), ['Facebook', 'YouTube']);
  assert.deepStrictEqual(pick('2026-12-28', 'clips').targets.map(t => t.label), ['Facebook', 'YouTube']); }
assert.strictEqual(T.SLOTS.post.ok('2026-12-27'), true); assert.strictEqual(T.SLOTS.post.ok('2026-12-28'), false);
console.log('test_flow_page 通過');
