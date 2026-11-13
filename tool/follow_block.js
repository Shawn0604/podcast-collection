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
  const teamEn = {};
  for (const it of menu.groups.find(g => g.id === 'nba').items) { team[it.espn] = it.label.split(' ').pop(); teamEn[it.espn] = it.en || it.label; }
  return { menu, byKey, team, teamEn };
}

function loadFollow() {
  const f = path.join(root, 'data', 'latest', 'follow.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

// date：這一期的日期。週日那期多涵蓋週六（週六休刊）。
// now：組信的時間（預設現在）。寄信時組，所以「比賽開打了沒」用它判斷。
// lang：'en'＝英文日報（名稱用 menu 的 en；NBA 時間用美東時間，外國球迷習慣）
function make(date, keys, follow, issue, M, now, lang) {
  now = now || Date.now();
  if (lang === 'en') return makeEn(date, keys, follow, issue, M, now);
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
      // 使用者規則（2026-11-12）：一律先寫目前最新一場的結果（標出哪天打的），再寫下一場；不是只有「新」的才寫。
      // 只有休賽期（上一場超過 14 天、7 天內也沒有比賽）才整段不出現。
      const t0 = Date.parse(date + 'T08:00:00+08:00');
      const recent = t.last && t0 - Date.parse(t.last.date) < 14 * 864e5;
      const upcoming = t.next && Date.parse(t.next.date) - t0 < 7 * 864e5;
      if (!recent && !upcoming) continue;
      const dayOf = iso => { const d = tpeDate(iso); return (d === date ? '今天' : d === addDays(date, -1) ? '昨天' : d === addDays(date, 1) ? '明天' : tpe(iso, { month: 'numeric', day: 'numeric' })) + '（' + tpe(iso, { weekday: 'short' }) + '）'; };
      const opp = g => (M.team[g.opp] || g.opp_name) + (g.home ? '（主場）' : '（客場）');
      const st = (t.standing.match(/^(\d+)\w* in (\w+) Division/) || []);
      const standing = st[2] ? '，' + (DIV[st[2]] || st[2]) + '第 ' + st[1] : '';
      const lines = [];
      if (recent) lines.push('上一場 ' + dayOf(t.last.date) + ' ' + (t.last.win ? '✅ 贏' : '❌ 輸') + ' ' + opp(t.last) + ' ' + t.last.us + '：' + t.last.them);
      lines.push('戰績 ' + t.record.replace('-', ' 勝 ') + ' 敗' + standing);
      if (t.next) {
        const hm = tpe(t.next.date, { hour: '2-digit', minute: '2-digit', hour12: false }), day = dayOf(t.next.date);
        // 信大約 08:30 寄，NBA 常在台灣早上 07:00–11:00 開打：寫「今天」讓讀者知道結果還沒出來；組信時已經開打的另外說
        if (Date.parse(t.next.date) <= now) lines.push(day + hm + ' 已開賽 vs ' + opp(t.next) + '，比分將於下一期更新');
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
        html: '<div style="margin:12px 0"><b>▶️ ' + esc(it.label) + '</b>　<span style="' + SMALL + '">新影片</span>'
          + vids.map(v => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(v.url) + '" style="' + BLUE + '">' + esc(v.title) + '</a></div>').join('') + '</div>',
        text: '▶️ ' + it.label + ' 新影片\n' + vids.map(v => v.title + '\n' + v.url).join('\n'),
      });
    } else if (it.group === 'podcast') {
      const eps = ((follow.podcasts || {})[it.key] || []).filter(isNew);
      if (!eps.length) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>🎙️ ' + esc(it.label) + '</b>　<span style="' + SMALL + '">新集數</span>'
          + eps.map(e => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(e.url) + '" style="' + BLUE + '">' + esc(e.title) + '</a>'
            + (e.minutes ? '<span style="' + SMALL + '">　' + e.minutes + ' 分鐘</span>' : '')
            + (episodes[e.url] ? '<div style="color:#444444">' + esc(episodes[e.url]) + '</div>' : '') + '</div>').join('') + '</div>',
        text: '🎙️ ' + it.label + ' 新集數\n' + eps.map(e => e.title + (e.minutes ? '（' + e.minutes + ' 分鐘）' : '') + (episodes[e.url] ? '\n' + episodes[e.url] : '') + '\n' + e.url).join('\n'),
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
    html: '<div style="font-size:13px;font-weight:700;color:#444444;border-bottom:2px solid #1F2328;padding-bottom:4px;margin-top:24px">你追蹤的更新</div>'
      + blocks.map(b => b.html).join(''),
    text: '\n【你追蹤的更新】\n' + blocks.map(b => b.text).join('\n\n'),
  };
}

// ===== 英文版（同樣的規則，文字換英文）=====
const ET = (iso, opt) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'America/New_York' }, opt)).format(new Date(iso));
const ord = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
function makeEn(date, keys, follow, issue, M, now) {
  if (!follow) return null;
  const win = new Date(date + 'T12:00:00Z').getUTCDay() === 0 ? 2 : 1;
  const from = addDays(date, -win);
  const isNew = x => x.first_seen && x.first_seen !== 'seed' && x.first_seen > from && x.first_seen <= date;
  const episodes = (issue && issue.episodes) || {};
  const topics = (issue && issue.topics) || {};
  const blocks = [];
  const order = ['nba', 'youtube', 'podcast', 'topic'];
  const mine = keys.map(k => M.byKey[k]).filter(it => it && it.group !== 'core')
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  const name = it => it.en || it.label;
  const NL = '\n';
  for (const it of mine) {
    if (it.group === 'nba') {
      const t = follow.nba && follow.nba[it.key];
      if (!t) continue;
      const t0 = Date.parse(date + 'T08:00:00+08:00');
      const recent = t.last && t0 - Date.parse(t.last.date) < 14 * 864e5;
      const upcoming = t.next && Date.parse(t.next.date) - t0 < 7 * 864e5;
      if (!recent && !upcoming) continue;
      const day = iso => ET(iso, { weekday: 'short', month: 'short', day: 'numeric' });
      const opp = g => (M.teamEn[g.opp] || g.opp_name) + (g.home ? ' (home)' : ' (away)');
      const st = (t.standing.match(/^(\d+)\w* in (\w+) Division/) || []);
      const standing = st[2] ? ', ' + ord(Number(st[1])) + ' in the ' + st[2] : '';
      const lines = [];
      if (recent) lines.push('Last game ' + day(t.last.date) + ': ' + (t.last.win ? '✅ W' : '❌ L') + ' vs ' + opp(t.last) + ' ' + t.last.us + '–' + t.last.them);
      lines.push('Record ' + t.record + standing);
      if (t.next) {
        const when = day(t.next.date) + ', ' + ET(t.next.date, { hour: 'numeric', minute: '2-digit' }) + ' ET';
        if (Date.parse(t.next.date) <= now) lines.push(when + ' vs ' + opp(t.next) + ' is under way; the score is in the next issue');
        else lines.push('Next ' + when + ' vs ' + opp(t.next));
      }
      blocks.push({
        html: '<div style="margin:12px 0"><b>🏀 ' + esc(name(it)) + '</b><div style="font-size:14px">' + lines.map(esc).join('<br>') + '</div></div>',
        text: '🏀 ' + name(it) + NL + lines.join(NL),
      });
    } else if (it.group === 'youtube') {
      const vids = ((follow.youtube || {})[it.key] || []).filter(isNew);
      if (!vids.length) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>▶️ ' + esc(name(it)) + '</b>　<span style="' + SMALL + '">new video (in Chinese)</span>'
          + vids.map(v => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(v.url) + '" style="' + BLUE + '">' + esc(v.title) + '</a></div>').join('') + '</div>',
        text: '▶️ ' + name(it) + ': new video' + NL + vids.map(v => v.title + NL + v.url).join(NL),
      });
    } else if (it.group === 'podcast') {
      const eps = ((follow.podcasts || {})[it.key] || []).filter(isNew);
      if (!eps.length) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>🎙️ ' + esc(name(it)) + '</b>　<span style="' + SMALL + '">new episode</span>'
          + eps.map(e => '<div style="font-size:14px;margin-top:2px"><a href="' + esc(e.url) + '" style="' + BLUE + '">' + esc(e.title) + '</a>'
            + (e.minutes ? '<span style="' + SMALL + '">　' + e.minutes + ' min</span>' : '')
            + (episodes[e.url] ? '<div style="color:#444444">' + esc(episodes[e.url]) + '</div>' : '') + '</div>').join('') + '</div>',
        text: '🎙️ ' + name(it) + ': new episode' + NL + eps.map(e => e.title + (e.minutes ? ' (' + e.minutes + ' min)' : '') + (episodes[e.url] ? NL + episodes[e.url] : '') + NL + e.url).join(NL),
      });
    } else if (it.group === 'topic') {
      const tp = topics[it.key];
      if (!tp || !tp.html) continue;
      blocks.push({
        html: '<div style="margin:12px 0"><b>🔎 ' + esc(name(it)) + '</b>' + tp.html + '</div>',
        text: '🔎 ' + name(it) + NL + (tp.text || ''),
      });
    }
  }
  if (!blocks.length) return null;
  return {
    count: blocks.length,
    html: '<div style="font-size:13px;font-weight:700;color:#444444;border-bottom:2px solid #1F2328;padding-bottom:4px;margin-top:24px">What you follow</div>'
      + blocks.map(b => b.html).join(''),
    text: NL + '[What you follow]' + NL + blocks.map(b => b.text).join(NL + NL),
  };
}

module.exports = { loadMenu, loadFollow, make };
