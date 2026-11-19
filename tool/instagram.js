// Instagram：每期自動發一則圖片貼文（社群圖卡＋今日重點），由 tool/send_mail.js 在亞洲時段的正式寄送時呼叫。
// - 沿用 Facebook 粉專的權杖（tool/facebook.js 的 setup）：Instagram 專業帳號連結到粉專後，粉專權杖就能發到那個 Instagram 帳號，
//   而且沒有到期日，不用定期更新。setup 時權杖要多兩個權限：instagram_basic、instagram_content_publish。
//   setup 會把 Instagram 帳號的編號存進 state/facebook_token.enc；沒有這個編號就表示還沒設定，不發也不報錯。
// - Instagram 一定要有圖，而且只收 JPEG：用 /issues/日期/social.jpg（tool/social_card.js 部署時從 social.png 轉）。
//   寄信流程自動發文時，當期圖卡還沒上線就改用備用圖 /social-fallback.jpg（不含日期的品牌圖，文字照樣是當期三件事），回傳 'posted-fallback'。
//   手動補貼（post）不用備用圖：網站修好後補的就該是當期圖卡。
// - 說明文字裡的網址不能點，但讀者看得到、記得住：結尾直接寫網站網址（使用者 2026-11-16：比「個人檔案的連結」直接）。
//   個人檔案的網站另外設成 https://fiveminute.today/?src=instagram，從那裡點進來的才記得到來源。
// - 標記為 AI 生成內容（is_ai_generated），和 Threads 一樣。
// - 隱藏按讚數：Instagram 的發文接口沒有這個參數，只能在 App 裡逐則設定（2026-11-16 查過）。
// - 只發中文版。不會重複貼：發之前先讀最近的貼文，今天這期貼過就跳過。
// 見 docs/instagram.md。手動：node tool/instagram.js preview [issues/日期]｜post [issues/日期]｜check
'use strict';
const fs = require('fs');
const path = require('path');
const th = require('./threads');
const fb = require('./facebook');

const GRAPH = 'https://graph.facebook.com/v27.0';
const TAGS = '#早上五分鐘 #財經新聞 #美股 #台股 #AI #投資理財';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function call(method, url, params) {
  const body = new URLSearchParams(params);
  const res = method === 'GET' ? await fetch(url + '?' + body) : await fetch(url, { method: 'POST', body });
  let j = null;
  try { j = await res.json(); } catch (e) { /* 不是 JSON */ }
  if (!res.ok || !j || j.error) throw new Error('Instagram ' + new URL(url).pathname + ' ' + res.status + ' ' + ((j && j.error && j.error.message) || ''));
  return j;
}

// 回傳 { token, id, username }；還沒設定（沒有粉專權杖，或 setup 時沒有連結 Instagram）就回傳 null
function loadAccount(env, file) {
  const page = fb.loadPage(env, file);
  return page && page.ig && page.ig.id ? { token: page.token, id: page.ig.id, username: page.ig.username || '' } : null;
}

// 說明文字：和 Threads、Facebook 同一段重點，結尾直接給網站網址（不能點，但看得到）＋主題標籤
function caption(issue) {
  const text = th.threadsPost(issue, 'instagram').text.replace(/\n\n閱讀全文：[\s\S]*$/, '');
  return text + '\n\n完整內容與免費訂閱：https://fiveminute.today\n\n' + TAGS;
}

// 這一期的 JPEG 圖卡網址；沒有就回傳 ''
function imageOf(date, tries, gap) { return th.socialImage(date, tries, gap, 'social.jpg'); }
// 備用圖（site/social-fallback.jpg，tool/social_card.js --brand 做的）：網站上有就回傳網址，沒有回傳 ''
const FALLBACK = 'https://fiveminute.today/social-fallback.jpg';
async function fallbackImage() {
  try { const r = await fetch(FALLBACK, { method: 'HEAD' }); if (r.ok && /image\/jpeg/.test(r.headers.get('content-type') || '')) return FALLBACK; } catch (e) { /* 沒有就算了 */ }
  return '';
}

// 回傳 'posted' | 'posted-fallback'（用備用圖發出）| 'skipped'（今天這期已貼過）| 'no-image'（沒有圖卡也沒有備用圖，Instagram 不能發純文字）
async function postIssue(issue, acct, image, fallback) {
  const head = th.headOf(issue.date);
  const recent = await call('GET', GRAPH + '/' + acct.id + '/media', { fields: 'caption,timestamp', limit: '10', access_token: acct.token });
  if ((recent.data || []).some(p => String(p.caption || '').indexOf(head) === 0)) return 'skipped';
  const useFallback = !image && !!fallback;
  if (!image && !fallback) return 'no-image';
  image = image || fallback;
  // 兩步：先建立容器（Instagram 去抓圖），容器好了再發布
  const box = await call('POST', GRAPH + '/' + acct.id + '/media', { image_url: image, caption: caption(issue), is_ai_generated: 'true', access_token: acct.token });
  for (let i = 0; i < 10; i++) {
    const s = await call('GET', GRAPH + '/' + box.id, { fields: 'status_code', access_token: acct.token });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram 處理圖片失敗（' + s.status_code + '）');
    await sleep(module.exports.WAIT);
  }
  await call('POST', GRAPH + '/' + acct.id + '/media_publish', { creation_id: box.id, access_token: acct.token });
  return useFallback ? 'posted-fallback' : 'posted';
}

module.exports = { loadAccount, caption, imageOf, fallbackImage, postIssue, FALLBACK, WAIT: 3000 };

if (require.main === module) {
  (async () => {
    const [cmd, dirArg] = process.argv.slice(2);
    const root = path.join(__dirname, '..');
    if (cmd === 'check') {
      const acct = loadAccount(process.env);
      if (!acct) throw new Error('還沒有設定 Instagram：Instagram 帳號要先連結粉專，權杖要有 instagram_basic、instagram_content_publish，再跑 facebook 的 setup');
      const me = await call('GET', GRAPH + '/' + acct.id, { fields: 'id,username,media_count', access_token: acct.token });
      console.log('✓ Instagram 帳號：@' + me.username + '（' + me.id + '），目前 ' + me.media_count + ' 則貼文');
      try {
        const q = await call('GET', GRAPH + '/' + acct.id + '/content_publishing_limit', { fields: 'quota_usage,config', access_token: acct.token });
        const d = (q.data || [])[0] || {};
        console.log('✓ 發文額度：過去 24 小時用了 ' + d.quota_usage + ' / ' + ((d.config || {}).quota_total || '?') + ' 則');
      } catch (e) { console.log('✗ 發文額度：' + e.message.slice(0, 160)); }
      // 試建一個容器但不發布（沒發布的容器 24 小時後自己消失）：確認圖片抓得到、參數都被接受
      try {
        const all = fs.readdirSync(path.join(root, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
        const img = await imageOf(all[all.length - 1]);
        if (!img) console.log('✗ 試建容器：最新一期沒有 social.jpg');
        else {
          const box = await call('POST', GRAPH + '/' + acct.id + '/media', { image_url: img, caption: '（檢查用，不會發布）', is_ai_generated: 'true', access_token: acct.token });
          const st = await call('GET', GRAPH + '/' + box.id, { fields: 'status_code', access_token: acct.token });
          console.log('✓ 試建容器（不發布）：' + st.status_code);
        }
      } catch (e) { console.log('✗ 試建容器：' + e.message.slice(0, 200)); }
      return;
    }
    const all = fs.readdirSync(path.join(root, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(root, 'issues', d, 'sections.json'))).sort();
    const dir = dirArg || 'issues/' + all[all.length - 1];
    const issue = th.issueOf(require('./takeaways').withSummary(JSON.parse(fs.readFileSync(path.join(root, dir, 'sections.json'), 'utf8')), path.join(root, dir)));
    if (cmd === 'preview') { console.log(caption(issue) + '\n\n（圖片：' + ((await imageOf(issue.date)) || '這一期還沒有 social.jpg') + '）'); return; }
    if (cmd === 'post') {
      const acct = loadAccount(process.env);
      if (!acct) throw new Error('還沒有設定 Instagram，見 docs/instagram.md');
      const { logSocial } = require('./social_log');
      let r;
      try { r = await postIssue(issue, acct, await imageOf(issue.date)); }
      catch (e) { await logSocial(issue.date, 'instagram', 'failed', e.message, 'facebook'); throw e; }
      if (r === 'no-image') { await logSocial(issue.date, 'instagram', 'failed', '這一期沒有圖卡（social.jpg）', 'facebook'); throw new Error('這一期沒有 social.jpg，Instagram 不能發純文字'); }
      console.log(r === 'skipped' ? 'Instagram 這一期已貼過，跳過' : 'Instagram 已貼出 ' + issue.date);
      await logSocial(issue.date, 'instagram', r, '手動補貼', 'facebook');
      return;
    }
    console.error('用法：node tool/instagram.js preview|post [issues/日期] ｜ check'); process.exit(2);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
