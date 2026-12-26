// LINE 卡片格式檢查：用最新一期的內容組出每天會推的訊息（中文卡片＋影片卡、英文卡片），送 LINE 的驗證 API。
// 只驗格式，不會發出訊息、不算額度（https://developers.line.biz/en/reference/messaging-api/#validate-message-objects-of-push-message）。
// 改了卡片版面時由 .github/workflows/line-check.yml 執行；卡片被 LINE 退回的話，當天的讀者會整則收不到，所以推上去就先驗。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const summary = dir => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'issues', dir, 'summary.json'), 'utf8')); } catch (e) { return null; } };

async function build() {
  const { lineCard } = await import(require('url').pathToFileURL(path.join(ROOT, 'lib', 'line_card.mjs')).href);
  const lv = require('./line_video');
  const days = fs.readdirSync(path.join(ROOT, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  const zh = days.find(d => summary(d)), en = days.find(d => summary(d + '/en-asia'));
  const card = (d, s, o) => lineCard({ date: d, subject: s.subject, takeaways: s.takeaways }, o);
  // 影片只留 7 天，最新一期前一天沒有影片（例如剛好停一天）就用固定的假網址驗格式
  const p = await lv.pick(zh) || { title: '測試影片', views: 1, video: 'https://fiveminute-shorts.pages.dev/x.mp4', preview: 'https://fiveminute-shorts.pages.dev/x.jpg', page: 'https://fiveminute.today/', share: 'https://fiveminute.today/' };
  const out = { ['中文 ' + zh]: [card(zh, summary(zh), { url: 'https://fiveminute.today/issues/' + zh + '/?v=test', count: 2 })].concat(lv.messages(p)) };
  if (en) out['英文 ' + en] = [card(en, summary(en + '/en-asia'), { lang: 'en' })];
  return out;
}

async function main() {
  const sets = await build(), token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (process.argv.includes('--json')) return console.log(JSON.stringify(sets, null, 1));
  if (!token) throw new Error('沒有 LINE_CHANNEL_ACCESS_TOKEN（在 GitHub Actions 跑，或加 --json 只看內容）');
  let bad = 0;
  for (const name of Object.keys(sets)) {
    const r = await fetch('https://api.line.me/v2/bot/message/validate/push', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ messages: sets[name] }) });
    console.log((r.ok ? '✓ ' : '✗ ') + name + '：' + sets[name].length + ' 則' + (r.ok ? '' : '，HTTP ' + r.status + ' ' + (await r.text()).slice(0, 1500)));
    if (!r.ok) bad++;
  }
  if (bad) process.exit(1);
}
main().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
