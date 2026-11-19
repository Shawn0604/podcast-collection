// 假的 fetch 測 tool/instagram.js 和 facebook.js setup 的 Instagram 部分（不連網路、不發文）。用法：node tool/test_instagram.js
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const repo = process.argv[2] || path.join(__dirname, '..');
const ig = require(path.join(repo, 'tool/instagram.js')), fb = require(path.join(repo, 'tool/facebook.js')), th = require(path.join(repo, 'tool/threads.js'));
ig.WAIT = 1;
let calls = [], routes = {};
global.fetch = async (url, opt) => {
  const u = new URL(url), body = opt && opt.body ? Object.fromEntries(opt.body) : Object.fromEntries(u.searchParams);
  const key = ((opt && opt.method) || 'GET') + ' ' + u.pathname.replace('/v27.0', '');
  calls.push([key, body]);
  const h = routes[key];
  if (!h) return { ok: false, status: 404, json: async () => ({ error: { message: 'no route ' + key } }), headers: { get: () => '' } };
  const r = typeof h === 'function' ? h(body) : h;
  return { ok: !r.error, status: r.error ? 400 : 200, json: async () => r, headers: { get: () => 'image/jpeg' } };
};
const issue = th.issueOf(JSON.parse(fs.readFileSync(path.join(repo, 'issues/2026-11-16/sections.json'), 'utf8')));
const acct = { token: 'T', id: '999' };
(async () => {
  // 說明文字：沒有單期連結、結尾沒有句號、有主題標籤
  const cap = ig.caption(issue);
  assert.ok(cap.startsWith(th.headOf('2026-11-16')) && !/閱讀全文|issues\/2026|個人檔案/.test(cap) && cap.includes('完整內容與免費訂閱：https://fiveminute.today' + String.fromCharCode(10)) && /#早上五分鐘/.test(cap) && !/。\n/.test(cap), 'caption shape');
  assert.ok(cap.length < 2200, 'caption under limit');

  // 正常發文：讀最近貼文 → 建容器 → 等好 → 發布
  let polls = 0;
  routes = {
    'GET /999/media': { data: [{ caption: '早上五分鐘｜11/15（日）\n…' }] },
    'POST /999/media': b => { assert.strictEqual(b.image_url, 'https://x/social.jpg'); assert.strictEqual(b.caption, cap); assert.strictEqual(b.is_ai_generated, 'true', 'labelled as AI generated'); return { id: 'C1' }; },
    'GET /C1': () => ({ status_code: ++polls < 3 ? 'IN_PROGRESS' : 'FINISHED' }),
    'POST /999/media_publish': b => { assert.strictEqual(b.creation_id, 'C1'); return { id: 'M1' }; },
  };
  assert.strictEqual(await ig.postIssue(issue, acct, 'https://x/social.jpg'), 'posted');
  assert.strictEqual(polls, 3, 'waited for the container');

  // 今天這期貼過：跳過，不建容器
  calls = [];
  routes['GET /999/media'] = { data: [{ caption: cap }] };
  assert.strictEqual(await ig.postIssue(issue, acct, 'https://x/social.jpg'), 'skipped');
  assert.ok(!calls.some(c => c[0].startsWith('POST')), 'no post when already posted');

  // 沒有圖：不發
  routes['GET /999/media'] = { data: [] };
  calls = [];
  assert.strictEqual(await ig.postIssue(issue, acct, ''), 'no-image');
  assert.ok(!calls.some(c => c[0].startsWith('POST')), 'no post without image');

  // 沒有當期圖卡、有備用圖：用備用圖發，文字照樣是當期內容
  const card = routes['POST /999/media'];
  routes['POST /999/media'] = b => { assert.strictEqual(b.image_url, 'https://x/social-fallback.jpg'); assert.strictEqual(b.caption, cap); return { id: 'C1' }; };
  routes['GET /C1'] = { status_code: 'FINISHED' };
  assert.strictEqual(await ig.postIssue(issue, acct, '', 'https://x/social-fallback.jpg'), 'posted-fallback');
  // 有當期圖卡時不用備用圖
  routes['POST /999/media'] = card;
  assert.strictEqual(await ig.postIssue(issue, acct, 'https://x/social.jpg', 'https://x/social-fallback.jpg'), 'posted');

  // 容器處理失敗：丟錯，不發布
  routes['GET /C1'] = { status_code: 'ERROR' };
  calls = [];
  await assert.rejects(ig.postIssue(issue, acct, 'https://x/social.jpg'), /處理圖片失敗/);
  assert.ok(!calls.some(c => c[0] === 'POST /999/media_publish'), 'not published after container error');

  // facebook setup：有 Instagram 權限＋粉專有連結 → 存進加密檔，loadAccount 讀得到
  const file = path.join(os.tmpdir(), 'fbtok_' + process.pid + '.enc');
  const env = { FB_APP_ID: '1', FB_APP_SECRET: 's', FB_USER_TOKEN: 'u', THREADS_KEY: 'k' };
  const perm = list => ({ data: list.map(p => ({ permission: p, status: 'granted' })) });
  routes = {
    'GET /oauth/access_token': { access_token: 'LONG' },
    'GET /me/permissions': perm(['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish']),
    'GET /me/accounts': { data: [{ id: '55', name: '早上五分鐘', access_token: 'PAGE', tasks: ['CREATE_CONTENT'] }] },
    'GET /55': { id: '55', instagram_business_account: { id: '999', username: 'fiveminute.brief' } },
  };
  let r = await fb.setup(env, file);
  assert.deepStrictEqual(r.ig, { id: '999', username: 'fiveminute.brief' });
  assert.ok(!fs.readFileSync(file, 'utf8').includes('PAGE'), 'token stored encrypted');
  assert.deepStrictEqual(ig.loadAccount(env, file), { token: 'PAGE', id: '999', username: 'fiveminute.brief' });
  assert.strictEqual(fb.loadPage(env, file).id, '55', 'facebook still works');

  // 沒有 Instagram 權限：照舊只設定 Facebook，Instagram 是 null（不報錯）
  routes['GET /me/permissions'] = perm(['pages_show_list', 'pages_manage_posts', 'pages_read_engagement']);
  r = await fb.setup(env, file);
  assert.strictEqual(r.ig, null);
  assert.strictEqual(ig.loadAccount(env, file), null, 'instagram inert without permissions');
  assert.strictEqual(fb.loadPage(env, file).token, 'PAGE');

  // 有權限但粉專沒連結 Instagram
  routes['GET /me/permissions'] = perm(['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish']);
  routes['GET /55'] = { id: '55' };
  r = await fb.setup(env, file);
  assert.strictEqual(r.ig, null);
  assert.strictEqual(ig.loadAccount(env, file), null, 'instagram inert when not linked');
  // 這次的權杖列不出粉專（/me/accounts 是空的）：沿用已存的粉專權杖，照樣查 Instagram
  routes['GET /me/accounts'] = { data: [] };
  routes['GET /55'] = b => { assert.strictEqual(b.access_token, 'PAGE', 'uses the stored page token'); return { id: '55', instagram_business_account: { id: '999', username: 'fiveminute.brief' } }; };
  r = await fb.setup(env, file);
  assert.deepStrictEqual(r, { id: '55', name: '早上五分鐘', ig: { id: '999', username: 'fiveminute.brief' } });
  assert.deepStrictEqual(ig.loadAccount(env, file), { token: 'PAGE', id: '999', username: 'fiveminute.brief' });
  fs.unlinkSync(file);
  // 沒有已存的權杖又列不出粉專：照舊報錯
  await assert.rejects(fb.setup(env, file), /沒有可管理的粉絲專頁/);

  // 現有的加密檔（沒有 ig 欄位）：Instagram 不啟用
  assert.strictEqual(ig.loadAccount({}, path.join(repo, 'state/facebook_token.enc')), null, 'no key -> null');
  console.log('all instagram tests passed');
})().catch(e => { console.error(e); process.exit(1); });
