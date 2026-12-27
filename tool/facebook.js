// Facebook 粉絲專頁：每期自動發一則貼文（和 Threads 同一段文字＋當期連結的預覽圖卡），由 tool/send_mail.js 在亞洲時段的正式寄送時呼叫。
// - 有社群圖卡（/issues/日期/social.png）就發相片貼文，文字當說明；沒有就發文字貼文＋連結預覽。
// - 只發中文版。不會重複貼：發之前先讀粉專最近的貼文，今天這期貼過就跳過。
// - 權杖：粉專的長期權杖沒有到期日（官方文件「取得長期粉絲專頁存取權杖」），所以不用定期更新。
//   第一次設定跑 `setup`：把短期用戶權杖換成長期用戶權杖，再取得粉專權杖，用 THREADS_KEY 加密後存在 state/facebook_token.enc。
//   讀權杖時先用這個檔案，沒有才用 secret FB_PAGE_TOKEN（想自己貼粉專權杖時用）。
// - 應用程式要切到「上線模式」，貼文才會公開（開發模式發的貼文只有應用程式的角色用戶看得到）。
// 沒有權杖就不發。見 docs/facebook.md。
// 手動：node tool/facebook.js preview [issues/日期]｜post [issues/日期]｜setup｜setup-morning（早晨日報粉專，存 state/morning_token.enc）｜cancel-morning（取消早晨日報還沒發出的排程）
'use strict';
const np = require('./no_period');  // 中文句尾不放句號（使用者 2026-12-19）
const fs = require('fs');
const path = require('path');
const th = require('./threads');

const GRAPH = 'https://graph.facebook.com/v27.0';
// 追蹤句（2026-12-16 使用者「都做」，FB 追蹤成長清單）：短影音說明文字第一行、每天圖文貼文最後一行共用（tool/short_post.js FOLLOW 讀這裡）
const FOLLOW = '按「追蹤」，每天陪你看懂一件跟錢有關的事';
const STORE = path.join(__dirname, '..', 'state', 'facebook_token.enc');
// 第二個粉專「早晨日報」（2026-12-20 開，2026-12-23 起停發，文章改放網站 /supply/）：權杖分開存，setup-morning 設定，現在只有 cancel-morning 用
const MORNING_STORE = path.join(__dirname, '..', 'state', 'morning_token.enc');
const MORNING_PAGE_ID = '1570946662749111';  // API 用的粉專編號（網址上的 profile.php?id=61597616767658 是新版粉專的個人檔案編號，API 不認）

// 回傳 { token, id }（id 是粉專編號；只有 secret 時用 me）。沒有就回傳 null
function loadPage(env, file) {
  file = file || STORE;
  if (env.THREADS_KEY && fs.existsSync(file)) {
    try {
      const p = JSON.parse(th.decrypt(JSON.parse(fs.readFileSync(file, 'utf8')), env.THREADS_KEY));
      if (p && p.token) return { token: p.token, id: p.id || 'me', ig: p.ig || null }; // ig：連結的 Instagram 帳號（tool/instagram.js 用）
    } catch (e) { console.warn('Facebook：state/facebook_token.enc 解不開（THREADS_KEY 換過？），改用 FB_PAGE_TOKEN'); }
  }
  return env.FB_PAGE_TOKEN ? { token: env.FB_PAGE_TOKEN, id: 'me' } : null;
}

// 已經存好的粉專資料 { token, id, name, ig }；沒有或解不開就回傳 null
function loadStored(env, file) {
  try {
    const p = JSON.parse(th.decrypt(JSON.parse(fs.readFileSync(file || STORE, 'utf8')), env.THREADS_KEY));
    return p && p.token && p.id ? p : null;
  } catch (e) { return null; }
}

async function call(method, url, params) {
  const body = new URLSearchParams(params);
  const res = method === 'GET' ? await fetch(url + '?' + body) : await fetch(url, { method: 'POST', body });
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!res.ok || !j || j.error) throw new Error('Facebook ' + new URL(url).pathname + ' ' + res.status + ' ' + ((j && j.error && j.error.message) || ''));
  return j;
}

// 第一次設定：FB_USER_TOKEN（短期用戶權杖）→ 長期用戶權杖 → 粉專權杖（沒有到期日）→ 加密存檔
// 粉專：FB_PAGE_ID 指定；沒指定而帳號只管一個粉專就用那一個
async function setup(env, file) {
  file = file || STORE;
  for (const k of ['FB_APP_ID', 'FB_APP_SECRET', 'FB_USER_TOKEN', 'THREADS_KEY']) if (!env[k]) throw new Error('沒有設定 ' + k);
  const long = await call('GET', GRAPH + '/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env.FB_APP_ID, client_secret: env.FB_APP_SECRET, fb_exchange_token: env.FB_USER_TOKEN });
  // 權杖實際拿到的權限（少一個之後發文會失敗，在這裡就講清楚）
  const perms = ((await call('GET', GRAPH + '/me/permissions', { access_token: long.access_token })).data || []);
  const granted = perms.filter(p => p.status === 'granted').map(p => p.permission);
  const missing = ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement'].filter(p => !granted.includes(p));
  console.log('權杖的權限：' + (perms.map(p => p.permission + '=' + p.status).join('、') || '（沒有）'));
  if (missing.length) throw new Error('權杖少了權限：' + missing.join('、') + '。到圖形 API 測試工具加上後重新產生權杖');
  // 短影音下面的訂閱留言（tool/short_post.js）要這個權限；沒有也能發文，只是不留言
  if (!granted.includes('pages_manage_engagement')) console.log('注意：權杖沒有 pages_manage_engagement，短影音下面不會自動留言放訂閱連結');
  // 同一個應用程式的權限是共用的：替別的粉專授權時少勾，主粉專也會一起失去（2026-12-19 設定早晨日報後，主粉專的觀看數停了 5 天才發現）
  const lost = ['read_insights', 'instagram_basic', 'instagram_manage_insights', 'pages_read_user_content'].filter(p => !granted.includes(p));
  if (lost.length) console.log('::warning::權杖少了 ' + lost.join('、') + '：後台的 FB／IG 觀看數、留言會抓不到，主粉專也會一起受影響。要全部勾選後重新產生權杖');
  const pages = (await call('GET', GRAPH + '/me/accounts', { fields: 'id,name,access_token,tasks', access_token: long.access_token })).data || [];
  // /me/accounts 是空的：授權時沒勾粉專，或粉專被收進商家資產管理組合（那種情況要多給 business_management 才列得出來）。
  // 之前已經設定過粉專權杖的話就沿用（它沒有到期日，權限跟著這次的授權更新），讓後面的 Instagram 設定能繼續
  const old = pages.length ? null : loadStored(env, file);
  if (!pages.length && !old) throw new Error('這個帳號沒有可管理的粉絲專頁（授權時要勾選粉專，並給 pages_show_list、pages_manage_posts、pages_read_engagement；粉專在商家資產管理組合裡的話再加 business_management）');
  if (old) console.log('這次的權杖列不出粉專，沿用已經存好的粉專權杖：' + (old.name || old.id));
  const page = old ? { id: old.id, name: old.name || '', access_token: old.token } : env.FB_PAGE_ID ? pages.find(p => p.id === env.FB_PAGE_ID) : pages.length === 1 ? pages[0] : null;
  if (!page) throw new Error('找不到要用的粉專，請設定 FB_PAGE_ID。可用的：' + pages.map(p => p.name + '（' + p.id + '）').join('、'));
  // 已經設定過的粉專不會自動換成另一個（2026-12-24：授權時只選到早晨日報，主粉專的權杖被蓋掉，差點發錯粉專）；真的要換就設 FB_PAGE_ID
  const cur = loadStored(env, file);
  if (cur && cur.id !== page.id && !env.FB_PAGE_ID) throw new Error('這次授權的粉專是「' + page.name + '」，和已經設定的「' + (cur.name || cur.id) + '」不同，沒有存。授權時要選對粉專；真的要換就設定 FB_PAGE_ID');
  if (page.tasks && !page.tasks.includes('CREATE_CONTENT')) throw new Error('這個帳號在粉專「' + page.name + '」沒有發文權限');
  // Instagram（選用，tool/instagram.js）：權杖有 instagram_basic、instagram_content_publish，而且粉專連結了 Instagram 專業帳號，就把那個帳號記下來
  let ig = null;
  const igMissing = ['instagram_basic', 'instagram_content_publish'].filter(p => !granted.includes(p));
  if (igMissing.length) console.log('Instagram：權杖沒有 ' + igMissing.join('、') + '，這次不設定 Instagram（只發 Facebook）');
  else {
    const r = await call('GET', GRAPH + '/' + page.id, { fields: 'instagram_business_account{id,username}', access_token: page.access_token });
    ig = r.instagram_business_account ? { id: r.instagram_business_account.id, username: r.instagram_business_account.username || '' } : null;
    console.log(ig ? 'Instagram：已連結 @' + ig.username + '（' + ig.id + '）' : 'Instagram：粉專還沒有連結 Instagram 專業帳號，這次不設定 Instagram');
  }
  const box = th.encrypt(JSON.stringify({ token: page.access_token, id: page.id, name: page.name, ig }), env.THREADS_KEY);
  box.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(box, null, 2) + '\n');
  return { id: page.id, name: page.name, ig };
}

// 回傳 'posted' | 'skipped'（今天這期已貼過）
async function postIssue(issue, page, image) {
  const base = GRAPH + '/' + page.id + '/feed';
  // 讀最近的貼文用 published_posts：/feed 還包含訪客貼文，光有 pages_read_engagement 讀不了（2026-11-15 實測回 #10）
  const recent = await call('GET', GRAPH + '/' + page.id + '/published_posts', { fields: 'message,created_time', limit: '10', access_token: page.token });
  const head = th.headOf(issue.date);
  if ((recent.data || []).some(p => String(p.message || '').indexOf(head) === 0)) return 'skipped';
  const p = th.threadsPost(issue, 'facebook');
  p.text += '\n\n' + FOLLOW;  // 刊頭要留在第一行（上面判斷貼過沒用 indexOf === 0），追蹤句放最後
  if (image) {
    try { await call('POST', GRAPH + '/' + page.id + '/photos', { url: image, caption: p.text, access_token: page.token }); return 'posted'; }
    catch (e) { console.warn('Facebook 相片貼文發不出去，改發純文字：' + e.message); }
  }
  await call('POST', base, { message: np.text(p.text), link: p.link, access_token: page.token });
  return image ? 'posted-text' : 'posted';
}

module.exports = { loadPage, loadStored, setup, postIssue, FOLLOW, MORNING_STORE, MORNING_PAGE_ID, call, GRAPH };

if (require.main === module) {
  (async () => {
    const [cmd, dirArg] = process.argv.slice(2);
    const root = path.join(__dirname, '..');
    if (cmd === 'check') {
      const page = loadPage(process.env);
      if (!page) throw new Error('還沒有粉專權杖');
      const env = process.env;
      if (env.FB_APP_ID && env.FB_APP_SECRET) {
        const d = (await call('GET', GRAPH + '/debug_token', { input_token: page.token, access_token: env.FB_APP_ID + '|' + env.FB_APP_SECRET })).data || {};
        console.log('權杖類型：' + d.type + '；到期：' + (d.expires_at ? new Date(d.expires_at * 1000).toISOString() : '無') + '；有效：' + d.is_valid);
        console.log('權限：' + (d.scopes || []).join('、'));
        console.log('各權限適用的對象：' + JSON.stringify(d.granular_scopes || []));
      }
      for (const [name, url, params] of [
        ['粉專基本資料', GRAPH + '/' + page.id, { fields: 'id,name,is_published' }],
        ['feed', GRAPH + '/' + page.id + '/feed', { fields: 'message,created_time', limit: '3' }],
        ['published_posts', GRAPH + '/' + page.id + '/published_posts', { fields: 'message,created_time', limit: '3' }],
        ['posts', GRAPH + '/' + page.id + '/posts', { fields: 'message,created_time', limit: '3' }],
      ]) {
        try { const r = await call('GET', url, Object.assign({ access_token: page.token }, params)); console.log('✓ ' + name + '：' + JSON.stringify(r.data ? { 則數: r.data.length } : r)); }
        catch (e) { console.log('✗ ' + name + '：' + e.message.slice(0, 160)); }
      }
      return;
    }
    if (cmd === 'setup-morning') { const r = await setup(Object.assign({}, process.env, { FB_PAGE_ID: MORNING_PAGE_ID }), MORNING_STORE); console.log('早晨日報粉專權杖已存好：' + r.name + '（' + r.id + '）'); return; }
    if (cmd === 'cancel-morning') {  // 使用者 2026-12-23：粉專不再排程。只刪還沒發出的，已發出的貼文不動
      const page = loadStored(process.env, MORNING_STORE);
      if (!page) throw new Error('早晨日報的權杖解不開');
      const list = async () => (await call('GET', GRAPH + '/' + page.id + '/scheduled_posts', { fields: 'message,scheduled_publish_time', limit: '50', access_token: page.token })).data || [];
      const q = await list();
      for (const p of q) { await call('POST', GRAPH + '/' + p.id, { method: 'delete', access_token: page.token }); console.log('取消：' + new Date(p.scheduled_publish_time * 1000).toISOString() + ' ' + String(p.message || '').split('\n')[0]); }
      console.log('原本排了 ' + q.length + ' 篇，現在剩 ' + (await list()).length + ' 篇'); return;
    }
    if (cmd === 'setup') { const r = await setup(process.env); console.log('Facebook 粉專權杖已存好：' + r.name + '（' + r.id + '）' + (r.ig ? '；Instagram @' + r.ig.username + ' 也設定好了' : '')); return; }
    const all = fs.readdirSync(path.join(root, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(root, 'issues', d, 'sections.json'))).sort();
    const dir = dirArg || 'issues/' + all[all.length - 1];
    const issue = th.issueOf(require('./takeaways').withSummary(JSON.parse(fs.readFileSync(path.join(root, dir, 'sections.json'), 'utf8')), path.join(root, dir)));
    if (cmd === 'preview') { const p = th.threadsPost(issue, 'facebook'); console.log(p.text + '\n\n' + FOLLOW + '\n\n（連結預覽：' + p.link + '）'); return; }
    if (cmd === 'post') {
      // 2026-12-28 起圖文停發：手動補貼、值班助理重發、AI 助理的重發按鈕都走這裡，一起擋（短影音是 tool/short_post.js，不受影響）
      if (require('../site/admin/rules.js').postStopped('facebook', issue.date)) { console.log('Facebook 圖文已停發（site/admin/rules.js FB_POST_STOP），不貼'); return; }
      const page = loadPage(process.env);
      if (!page) throw new Error('還沒有粉專權杖：先跑 setup，或設定 FB_PAGE_TOKEN');
      const image = await th.socialImage(issue.date);
      const { logSocial } = require('./social_log');
      let r;
      try { r = await postIssue(issue, page, image); }
      catch (e) { await logSocial(issue.date, 'facebook', 'failed', e.message, 'facebook'); throw e; }
      console.log(r === 'skipped' ? 'Facebook 這一期已貼過，跳過' : 'Facebook 已貼出 ' + issue.date + (image ? '（圖片）' : '（純文字，沒有圖卡）'));
      await logSocial(issue.date, 'facebook', r === 'posted-text' ? 'text' : r, '手動補貼', 'facebook');
      return;
    }
    console.error('用法：node tool/facebook.js preview|post [issues/日期] ｜ setup ｜ setup-morning ｜ cancel-morning'); process.exit(2);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
