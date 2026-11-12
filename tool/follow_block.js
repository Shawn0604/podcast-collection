// 組「你追的更新」：依訂閱者勾選的 Podcast／YouTube／NBA／主題，從 data/latest/follow.json 與當期 sections.json 組成一段信。
// 由 tool/send_mail.js 使用。沒有更新的項目不出現；全部都沒有就回傳 null。
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BLUE = 'color:#3F8F12;text-decoration:underline';
const SMALL = 'font-size:12px;color:#666666';
const tpe = (iso, opt) => new Intl.DateTimeFormat('zh-TW', Object.assign({ timeZone: 'Asia/Taipei' }, opt)).format(new Date(iso));
const tpeDate = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date(iso));
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const DIV = { Atlantic: '大西洋組', Central: '中央組', Southeast: '東南組', Northwest: '西北組', Pacific: '太平洋組', Southwest: '西南組' };

function loadMenu() {
  const menu = JSON.parse(fs.readFileSync(path.join(root, 'site', 'menu.json'), 'utf8'));
  const byKey = {};
  for (const g of menu.groups) for (const it of g.items) byKey[it.key] = Object.assign({ group: g.id }, it);
  // NBA 對手中文隊名：menu 的 label「費城 76人」取後半
  const team = {};
  for (const it of menu.groups.find(g => g.id === 'nba').items) team[it.espn] = it.label.split(' ').pop();
  return { menu, byKey, team };
}

function loadFollow() {
  const f = path.join(root, 'data', 'latest', 'follow.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

// date：這一期的日期。週日那期多涵蓋週六（週六休刊）。
// now：組信的時間（預設現在）。寄信時組，所以「比賽開打了沒」用它判斷。
function make(date, keys, follow, issue, M, now) {
  now = now || Date.now();
  if (!follow) return null;
  const win = new Date(date + 'T12:00:00Z').getUTCDay() === 0 ? 2 : 1;
  const from = addDays(date, -win); // first_seen 要 > from
  const isNew = x => x.first_seen && x.first_seen !== 'seed' && x.first_seen > from && x.first_seen <= date;
  const episodes = (issue && issue.episodes) || {};
  const topics = (issue && issue.topics) || {};
  const blocks = []; // { html, text }
  const order = ['nba', 'youtube', 'podcast', 'topic'];
  const mine = keys.map(k => M.byKey[k]).filter(it => it && it.group !== 'core')
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));

  for (const it of mine) {
    if (it.group === 'nba') {
      const t = follow.nba && follow.nba[it.key];
      if (!t) continue;
      // 上一期組信後才開打的比賽，結果就是「新」的。NBA 在台灣早上打，所以不能用日期比（前一天早上的比賽，資料要到當天下午才有結果）。
      // 上一期大約 08:00 組信，取 05:00 留點餘裕：那時還沒開打的比賽，上一期一定沒有它的比分。
      const prevIssue = Date.parse(addDays(date, -win) + 'T05:00:00+08:00');
      const lastNew = t.last && Date.parse(t.last.date) > prevIssue;
      const nextSoon = t.next && Date.parse(t.next.date) - Date.parse(date + 'T08:00:00+08:00') < 30 * 3600e3;
      if (!lastNew && !nextSoon) continue;
      const opp = g => (M.team[g.opp] || g.opp_name) + (g.home ? '（主場）' : '（客場）');
      const st = (t.standing.match(/^(\d+)\w* in (\w+) Division/) || []);
      const standing = st[2] ? '，' + (DIV[st[2]] || st[2]) + '第 ' + st[1] : '';
      const lines = [];
      if (lastNew) lines.push((t.last.win ? '✅ 贏' : '❌ 輸') + ' ' + opp(t.last) + ' ' + t.last.us + '：' + t.last.them);
      lines.push('戰績 ' + t.record.replace('-', ' 勝 ') + ' 敗' + standing);
      if (t.next) {
        const nd = tpeDate(t.next.date), hm = tpe(t.next.date, { hour: '2-digit', minute: '2-digit', hour12: false });
        const wd = tpe(t.next.date, { weekday: 'short' });
        const day = (nd === date ? '今天' : nd === addDays(date, 1) ? '明天' : tpe(t.next.date, { month: 'numeric', day: 'numeric' })) + '（' + wd + '）';
        // 信大約 08:30 寄，NBA 常在台灣早上 07:00–11:00 開打：寫「今天」讓讀者知道結果還沒出來；組信時已經開打的另外說
        if (Date.parse(t.next.date) <= now) lines.push(day + hm + ' 已開打 vs ' + opp(t.next) + '，比分下一期告訴你');
        else lines.push('下一場 ' + day + hm + ' vs ' + opp(t.next));
      }
      blocks.push({
        html: '<div style="margin:12px 0"><b>🏀 ' + esc(it.label) + '</b><div style="font-size:14px">' + lines.map(esc).join('<br>') + '</div></div>',
        text: '🏀 ' + it.label + '\n' + lines.join('\n'),
      });
    } else if (it.group === 'youtube') {
      const vids = ((follow.youtube || {})[it.key] || []).filter(isNew);
      if (!vids.length) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>▶️ ' + esc(it.label) + '</b>　<span style="' + SMALL + '">出新片</span>'
          + vids.map(v => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(v.url) + '" style="' + BLUE + '">' + esc(v.title) + '</a></div>').join('') + '</div>',
        text: '▶️ ' + it.label + ' 出新片\n' + vids.map(v => v.title + '\n' + v.url).join('\n'),
      });
    } else if (it.group === 'podcast') {
      const eps = ((follow.podcasts || {})[it.key] || []).filter(isNew);
      if (!eps.length) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>🎙️ ' + esc(it.label) + '</b>　<span style="' + SMALL + '">出新集</span>'
          + eps.map(e => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(e.url) + '" style="' + BLUE + '">' + esc(e.title) + '</a>'
            + (e.minutes ? '<span style="' + SMALL + '">　' + e.minutes + ' 分鐘</span>' : '')
            + (episodes[e.url] ? '<div style="color:#444444">' + esc(episodes[e.url]) + '</div>' : '') + '</div>').join('') + '</div>',
        text: '🎙️ ' + it.label + ' 出新集\n' + eps.map(e => e.title + (e.minutes ? '（' + e.minutes + ' 分鐘）' : '') + (episodes[e.url] ? '\n' + episodes[e.url] : '') + '\n' + e.url).join('\n'),
      });
    } else if (it.group === 'topic') {
      const tp = topics[it.key];
      if (!tp || !tp.html) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>🔎 ' + esc(it.label) + '</b>' + tp.html + '</div>',
        text: '🔎 ' + it.label + '\n' + (tp.text || ''),
      });
    }
  }
  if (!blocks.length) return null;
  return {
    count: blocks.length,
    html: '<div style="font-size:13px;font-weight:700;color:#444444;border-bottom:2px solid #1F2328;padding-bottom:4px;margin-top:24px">你追的更新</div>'
      + blocks.map(b => b.html).join(''),
    text: '\n【你追的更新】\n' + blocks.map(b => b.text).join('\n\n'),
  };
}

module.exports = { loadMenu, loadFollow, make };
