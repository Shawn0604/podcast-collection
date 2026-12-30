// 每天早上的「昨天的成績」（2026-12-24 做成早晨信，2026-12-26、12-30 改版）：只寄給 Shawn 自己，和訂閱者的日報是兩回事。由 .github/workflows/boss_mail.yml 每天墨爾本早上寄
// 使用者 2026-12-26：「依據我的喜好來做 因為如果我不想看 再多的資訊我也不會看」
// 使用者 2026-12-30：「我後台東西有點多 所以我需要你每天早上寄前一天的最重要資訊 像是瀏覽量 追蹤數 等等」（那時最近 4 封有 3 封沒打開）→ 數字放最前面，主旨就是數字，不點開也看得到：
//   昨天的觀看和追蹤 → 昨天最多人看的 3 支（封面）→ 早晨日報（昨晚那支、追蹤、前兩支）→ 澳幣匯率和 76 人昨天的比賽各半格 → 要他處理的（沒有就不出現，有公司回覆就排第一）→ 今天的英文
// 使用者 2026-12-30：「早晨日報是不是也要把成績放上來」→ 從半格小字升成自己的一塊，和早上五分鐘同一個樣子；多出來的位置由澳幣和 76 人並排補
// 使用者 2026-12-30 看過數字版：「這個可以改得漂亮一點嗎 然後 後台 這個詞讓我很不想點進去」→ 寄件人改叫「昨天的成績」，信裡不出現「後台」；一個大數字、影片封面排一排，不要像報表一行一行列
// 拿掉的：日報重點、勵志、人物和觀念、不得不知道（都在後台）、7 天長條圖，不要再加回來；要加一塊就先拿掉一塊，MAX_BLOCKS 會擋
// 昨天的觀看＝這 24 小時多了幾次，舊影片昨天又被看的也算（以前只算昨天發的，12/29 少算 2,900 次）；過去的累積數用 data/learning/views.json 的快照內插
// 澳幣匯率（12-30 使用者：「包含匯率一起包含在裡面可以嗎」）用 lib/aud.mjs，和後台〈匯率〉同一份；和 76 人並排，合起來算一塊
// 投履歷日用 boss/job.js 的 weekly，和首頁同一份計算；英文用 boss/learn.js
// 環境變數：GMAIL_USER、GMAIL_APP_PASSWORD、CAREER_KEY（求職、做到哪）、SEND_API_KEY（觀看、訂閱人數）、GH_TOKEN（哪個自動工作失敗）；後三個讀不到就少那一塊，信照樣寄。DRY=檔名：只存成 HTML 不寄
// 這個 repo 的紀錄是公開的：不要印出信的內容、公司名稱、自己寫的話
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { app as sheet, jobRuns } from '../lib/admin_data.mjs';
import { aud } from '../lib/aud.mjs';
const require = createRequire(import.meta.url), env = process.env, root = new URL('..', import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const code = p => { const m = { exports: {} }; new Function('module', 'window', fs.readFileSync(new URL(p, root), 'utf8'))(m, undefined); return m.exports; };
const F = code('site/admin/boss/learn.js'), J = code('site/admin/boss/job.js');
const SITE = 'https://fiveminute.today', APP = SITE + '/admin/boss/';
const NBA = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/phi/schedule';
const STATE = fs.readFileSync(new URL('functions/admin/api/boss.js', root), 'utf8').match(/const URL_ = '([^']+)'/)[1];
const MEL = 'Australia/Melbourne', dayIn = t => new Intl.DateTimeFormat('en-CA', { timeZone: MEL }).format(new Date(t));
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)), WD = '日一二三四五六', n0 = n => Number(n).toLocaleString('en-US');
export const MAX_BLOCKS = 5;
const WF = { 'mail.yml': '寄日報', 'short.yml': '短影音', 'markets.yml': '行情資料', 'data.yml': '每日資料', 'reach.yml': '曝光統計', 'site.yml': '網站部署', 'clips.yml': '發短片', 'watch.yml': '早晨日報找新片、排動畫', 'film.yml': '做早晨日報的動畫', 'english.yml': '挑今天的英文' };
const TEAM = { ATL: '老鷹', BOS: '塞爾提克', BKN: '籃網', CHA: '黃蜂', CHI: '公牛', CLE: '騎士', DAL: '獨行俠', DEN: '金塊', DET: '活塞', GS: '勇士', HOU: '火箭', IND: '溜馬', LAC: '快艇', LAL: '湖人', MEM: '灰熊', MIA: '熱火', MIL: '公鹿', MIN: '灰狼', NO: '鵜鶘', NY: '尼克', OKC: '雷霆', ORL: '魔術', PHX: '太陽', POR: '拓荒者', SAC: '國王', SA: '馬刺', TOR: '暴龍', UTAH: '爵士', WSH: '巫師' };

// 昨天的數字。t1＝數字是什麼時候抓的，往回 24 小時算昨天；追蹤是平台每天的總數，用台北日期相減；讀不到的就是 null，那一行不出現
const DAY = 864e5, tpe = t => new Date(t + 8 * 36e5).toISOString().slice(0, 10);
export function numbers({ reach, db, over, today, now }) {
  if (!reach || !Array.isArray(reach.posts) || !reach.posts.length) return null;
  const t1 = reach.updatedAt || now, y = F.dayStr(F.dayNo(today) - 1), fresh = now - t1 < 10 * 36e5, P = {};
  Object.entries((db && db.posts) || {}).forEach(([k, p]) => { const t0 = Date.parse(p.published || p.date + 'T08:30:00+08:00'); P[k] = { t0, title: p.title, date: p.date, url: p.url, pts: [[t0, 0]].concat((p.snaps || []).map(s => [t0 + s.h * 36e5, s.v])) }; });
  // 快照裡還沒有的是新發的：今天、昨天發的整支都算，更早的不猜
  reach.posts.forEach(p => { const k = p.platform + '|' + p.item, x = P[k] || (p.date >= tpe(t1 - DAY) ? P[k] = { t0: t1 - DAY, title: p.title, date: p.date, pts: [[t1 - DAY, 0]] } : null); if (!x) return; x.url = p.url || x.url; x.yt = p.platform === 'youtube' && p.item; x.th = p.platform === 'facebook' && p.thumb; x.title = p.title || x.title; x.pts = x.pts.filter(a => a[0] < t1 - 6e4).concat([[t1, Number(p.views) || 0]]); });
  const at = (x, t) => { if (t <= x.t0) return 0; let a = x.pts[0]; for (const b of x.pts) { if (b[0] >= t) return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); a = b; } return a[1]; };
  const all = Object.values(P), up = (x, i) => Math.max(0, at(x, t1 - i * DAY) - at(x, t1 - (i + 1) * DAY)), sum = i => Math.round(all.reduce((s, x) => s + up(x, i), 0));
  const had = i => all.some(x => x.pts.length > 1 && x.t0 < t1 - (i + 1) * DAY), past = [1, 2, 3, 4, 5, 6, 7].filter(had).map(sum), mid = [...past].sort((a, b) => a - b);
  const by = {}; all.forEach(x => { const v = up(x, 0); if (v < 1) return; const b = by[x.date + x.title] = by[x.date + x.title] || { t: x.title, d: x.date, v: 0, m: 0 }; b.v += v; b.yt = b.yt || x.yt; b.th = b.th || x.th; if (v > b.m) { b.m = v; b.u = x.url; } });
  const fan = rows => { const a = (rows || []).filter(x => x.date <= today).sort((p, q) => p.date < q.date ? 1 : -1), b = a.find(x => x.date <= y), c = b && a.find(x => x.date < b.date); return a.length ? { n: a[0].value, up: b && b.date === y && c && F.dayNo(b.date) - F.dayNo(c.date) <= 2 ? b.value - c.value : null } : null; };
  const aud = f => fan((reach.audience || []).filter(x => x.platform === f)), site = d => { const x = (reach.visits || []).find(v => v.date === d); return x ? Number((x.extra || {}).views) || x.value : null; }, M = reach.morning || {}, films = {};
  // 早晨日報：粉專和 YouTube 頻道同一個標題算一支；沒有標題的是換封面、換頭像。數字是到現在的總數（沒有存快照，算不出一天多幾次）
  [[M.posts, 'fb'], [(M.yt || {}).posts, 'yt']].forEach(([l, k]) => (l || []).filter(p => p.title && p.date <= today).forEach(p => { const x = films[p.title] = films[p.title] || { t: p.title, d: p.date, v: 0 }, n = Number(p.views) || 0; x.v += n; x[k] = n; if (k === 'fb') x.d = p.date; x.u = x.u || p.url; x.img = (k === 'fb' && /^https:/.test(p.thumb || '') && p.thumb) || x.img || (k === 'yt' && p.item ? 'https://i.ytimg.com/vi/' + p.item + '/oardefault.jpg' : ''); }));
  const fl = Object.values(films).sort((a, b) => a.d < b.d ? 1 : -1), film = fl.find(x => x.d === y);
  return { at: t1, views: fresh ? sum(0) : null, prev: past.length ? past[0] : null, usual: mid.length >= 5 ? mid[mid.length >> 1] : null, top: fresh ? Object.values(by).map(({ yt, th, ...x }) => ({ ...x, v: Math.round(x.v), img: yt ? 'https://i.ytimg.com/vi/' + yt + '/oardefault.jpg' : /^https:/.test(th || '') ? th : '' })).sort((a, b) => b.v - a.v).slice(0, 3) : [],
    fb: aud('facebook'), yt: aud('youtube'), site: site(y), site0: site(F.dayStr(F.dayNo(y) - 1)), subs: over && over.active != null ? { n: over.active, up: (over.new7 || 0) - (over.left7 || 0) } : null,
    film: film || null, films: fl.filter(x => x.d < y).slice(0, 2), mfan: fan(M.audience), myt: fan((M.yt || {}).audience) };
}
// 76 人：上一封信之後打完的那一場。一場大約 3 小時，墨爾本 06:30 以前打完的算今天這封，之後的算明天，不會重複也不會漏
export function game(nba, today) {
  const e = ((nba && nba.events) || []).map(x => { const c = (x.competitions || [])[0] || {}, t = c.competitors || []; return { at: Date.parse(x.date), done: !!(c.status && c.status.type && c.status.type.completed), us: t.find(v => v.team && v.team.abbreviation === 'PHI'), op: t.find(v => v.team && v.team.abbreviation !== 'PHI') }; })
    .filter(x => x.done && x.us && x.op && dayIn(x.at + 20.5 * 3600e3) === today).pop();
  if (!e) return null;
  const s = v => Number(v.score && (v.score.value != null ? v.score.value : v.score)), a = s(e.us), b = s(e.op); if (!(a > 0 && b > 0)) return null;
  const rec = ((e.us.record || [])[0] || {}).displayValue || '', m = /^(\d+)-(\d+)$/.exec(rec);
  return { t: '76 人 ' + a + ':' + b + (a > b ? ' 贏' : ' 輸') + (TEAM[e.op.team.abbreviation] || e.op.team.displayName), s: m ? '本季 ' + m[1] + ' 勝 ' + m[2] + ' 敗' : '' };
}
// 要他處理的：公司回覆、投履歷日、自動工作壞了、自己說要做的事到期。沒有就整塊不出現，不寫「一切正常」
export function todo(rows, jobs, S, today, hour) {
  const X = [], blank = r => J.blank(r.company), yes = r => /回覆|面試|錄取|offer/i.test(r.status) && !/未|拒/.test(r.status);
  (rows || []).filter(r => yes(r) && F.dayNo(r.date) > F.dayNo(today) - 7).slice(0, 3).forEach(r => X.push({ rep: 1, t: (blank(r) ? '有公司' : r.company) + '：' + r.status, s: blank({ company: r.title }) ? '' : r.title, u: 'https://mail.google.com/', b: '打開信箱' }));
  const w = rows ? J.weekly(rows, today, hour) : null;
  if (w && w.st !== 'ok') X.push(w.st === 'miss' ? { t: '這週還沒投履歷', s: '打開筆電和 Claude 就會補投' } : { t: '今天是投履歷日', s: '下午 3 點自動投，打開筆電和 Claude 放著就好' });
  Object.keys(WF).forEach(f => { const l = jobs && jobs.jobs && jobs.jobs[f], last = Array.isArray(l) && l.find(x => x.status === 'completed'); if (last && last.conclusion === 'failure' && l[0].status === 'completed') X.push({ t: '「' + WF[f] + '」沒有跑成功', s: '', u: APP, b: '去看' }); });
  const n = F.noteDue(S, today); if (n) X.push({ t: n.x, s: '你 ' + md(n.d) + ' 寫的，做了嗎', u: APP + '#go', b: '回答' });
  return X;
}

export const NAME = '昨天的成績';
export function build({ noimg, app, rows, picks, reach, db, over, jobs, nba, fx, today, hour, now }) {
  const S = { card: (app || {}).card || {}, note: (app || {}).note || {}, seen: (app || {}).seen || [], day: (app || {}).day || [] };
  const p = (picks || [])[0], v = numbers({ reach, db, over, today, now: now || Date.now() }), X = todo(rows, jobs, S, today, hour == null ? 6 : hour), rep = X.filter(x => x.rep).length, g = game(nba, today);
  const P = (t, c, s) => '<p class="' + (c || '') + '" style="margin:0;' + (s || '') + '">' + t + '</p>', GR = 'font-size:13px;line-height:20px;color:#6E726F', B = 'font-size:16px;line-height:24px;font-weight:700';
  const box = (h, key) => '<div class="' + (key ? 'k' : 'c') + '" style="margin:0 0 12px;padding:16px 18px;border:1px solid ' + (key ? '#D3E3D9' : '#E7E7E3') + ';border-radius:14px;background:' + (key ? '#E8F1EB' : '#FFFFFF') + '">' + h + '</div>';
  const a = (u, t, s) => '<a class="a" href="' + esc(u) + '" style="color:#0F3D2E;font-weight:600;text-decoration:none;' + (s || '') + '">' + t + '</a>', tb = r => '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' + r + '</table>';
  const H = [], ng = u => !u || noimg === true || (noimg || []).includes(u);
  const fans = v ? [v.fb, v.yt, v.mfan, v.myt].filter(f => f && f.up != null).reduce((s, f) => s + f.up, 0) : 0;
  const sg = f => f.up == null ? '' : f.up ? (f.up > 0 ? '+' : '−') + n0(Math.abs(f.up)) : '沒有變', was = n => n == null ? '' : '前一天 ' + n0(n);
  const A = fx && fx.ok ? fx : null, q = v && v.views != null && v.usual ? v.views / v.usual : 0, V = v || { top: [] };
  const dot = (t, c) => P('<span style="display:inline-block;width:8px;height:8px;margin-right:7px;border-radius:50%;background:' + c + ';vertical-align:1px"></span>' + t, '', 'font-size:13px;line-height:20px;font-weight:600'), up = f => f.up > 0 ? P(sg(f), 'n', GR + ';color:#0F5138;font-weight:700') : P(sg(f) || '&nbsp;', 'g', GR);
  // 早上五分鐘：追蹤、訂閱、網站、讀者排一排，讀不到的那格不出現
  const cells = [v && v.fb && ['Facebook', v.fb.n, up(v.fb)], v && v.yt && ['YouTube', v.yt.n, up(v.yt)], v && v.subs && ['日報讀者', v.subs.n, up(v.subs)], v && v.site != null && ['網站瀏覽', v.site, P(v.site0 == null ? '&nbsp;' : '前天 ' + n0(v.site0), 'g', GR)]].filter(Boolean);
  const row = cells => cells.length ? '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:18px"><tr>' + cells.map((c, i) => '<td class="ln" style="vertical-align:top;padding:0 0 0 ' + (i ? 12 : 0) + 'px;' + (i ? 'border-left:1px solid #DDDFDB' : '') + '">' + P(c[0], 'g', GR) + P(n0(c[1]), '', 'font-size:20px;line-height:28px;font-weight:700') + c[2] + '</td>').join('') + '</tr></table>' : '', strip = row(cells);
  // 最多人看的 3 支：有封面就排一排，少一張就改成一行一支
  if (V.top.length) {
    const old = x => x.d < F.dayStr(F.dayNo(today) - 1) ? P(md(x.d) + ' 發的', 'g', GR) : '', pic = V.top.every(x => !ng(x.img));
    H.push(box(P('昨天最多人看的', '', B + ';margin-bottom:12px') + (pic ? '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;table-layout:fixed"><tr>' + [0, 1, 2].map(i => { const x = V.top[i], pad = 'padding:0 ' + [8, 4, 0][i] + 'px 0 ' + [0, 4, 8][i] + 'px'; return '<td style="vertical-align:top;' + pad + '">' + (x ? '<a href="' + esc(x.u) + '" style="text-decoration:none"><img src="' + esc(x.img) + '" width="160" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:10px"></a>' + P(n0(x.v), '', 'margin-top:8px;font-size:17px;line-height:24px;font-weight:700') + P(a(x.u, esc(x.t), 'font-weight:400'), '', 'font-size:13px;line-height:20px') + old(x) : '') + '</td>'; }).join('') + '</tr></table>'
      : tb(V.top.map(x => '<tr><td style="padding-bottom:8px;vertical-align:top">' + a(x.u, esc(x.t), 'font-weight:400') + old(x) + '</td><td style="padding:0 0 8px 12px;text-align:right;vertical-align:top;font-weight:700">' + n0(x.v) + '</td></tr>').join('')))));
  }
  // 早晨日報：昨晚那支（封面、觀看、兩個平台各多少）→ 追蹤和訂閱 → 前兩支現在多少
  const big = (t, s) => P(t, '', 'margin-top:6px;font-size:' + (s || 24) + 'px;line-height:32px;font-weight:700'), fm = V.film;
  if (v && (fm || v.films.length || v.mfan || v.myt)) {
    const each = x => [x.fb != null && 'Facebook\u00a0' + n0(x.fb), x.yt != null && 'YouTube\u00a0' + n0(x.yt)].filter(Boolean).join('・');
    const it = fm ? P(n0(fm.v), 'hn', 'font-size:32px;line-height:40px;font-weight:700;color:#0F3D2E') + P('昨晚那支動畫的觀看', '', 'font-weight:600') + P(each(fm), 'g', GR) + P(a(fm.u, esc(fm.t), 'font-weight:400'), '', 'margin-top:6px;font-size:13px;line-height:20px') : '';
    H.push(box(dot('早晨日報', '#C8762B') + (fm ? '<div style="height:10px;line-height:10px;font-size:0">&nbsp;</div>' + (ng(fm.img) ? it : tb('<tr><td style="width:112px;vertical-align:top"><a href="' + esc(fm.u) + '"><img src="' + esc(fm.img) + '" width="112" alt="" style="display:block;width:112px;height:auto;border:0;border-radius:10px"></a></td><td style="padding-left:16px;vertical-align:top">' + it + '</td></tr>'))
      : big(v.films.length ? '昨天沒有發動畫' : '還沒有動畫的成績', 17) + (v.films.length ? '' : P('第一支發出去之後，隔天早上這裡就會有觀看', 'g', GR)))
      + row([v.mfan && ['Facebook 追蹤', v.mfan.n, up(v.mfan)], v.myt && ['YouTube 訂閱', v.myt.n, up(v.myt)]].filter(Boolean))
      + (v.films.length ? P('前幾支到現在', 'g', GR + ';margin-top:14px') + tb(v.films.map(x => '<tr><td style="padding-top:6px;vertical-align:top">' + a(x.u, esc(x.t), 'font-weight:400') + '</td><td style="padding:6px 0 0 12px;text-align:right;vertical-align:top;font-weight:700">' + n0(x.v) + '</td></tr>').join('')) : '')));
  }
  // 澳幣：價格、便宜還是貴，下面一條線是現在在一年最低和最高之間的哪裡
  const Y = A && A.pos != null ? (A.per || []).find(x => x.d === 365) : null, pos = Y ? Math.max(3, Math.min(97, A.pos)) : 0;
  const rate = A ? dot('澳幣', '#8A8F8C') + big(a(APP + '#fx', A.price.toFixed(2), 'color:inherit;font-weight:700')) + P(esc([A.label, A.bank].filter(Boolean).join('，')), A.sig === 'low' ? 'n' : 'g', GR + (A.sig === 'low' ? ';color:#0F5138' : ''))
    + (Y ? '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin-top:12px"><tr><td class="b" style="width:' + pos + '%;height:4px;line-height:4px;font-size:0;background:#0F3D2E;border-radius:2px">&nbsp;</td><td class="tr" style="height:4px;line-height:4px;font-size:0;background:#E3E5E1;border-radius:2px">&nbsp;</td></tr></table>' + '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr><td class="g" style="padding-top:4px;' + GR + '">' + Y.lo.toFixed(2) + '</td><td class="g" style="padding-top:4px;text-align:right;' + GR + '">' + Y.hi.toFixed(2) + '</td></tr></table>' + P('一年最低到最高', 'g', GR) : A.why ? P(esc(A.why), 'g', GR) : '') : '';
  const half = (h, i) => '<td class="c" style="width:50%;vertical-align:top;padding:14px 16px;border:1px solid #E7E7E3;border-radius:14px;background:#FFFFFF">' + h + '</td>' + (i ? '' : '<td style="width:12px;font-size:0">&nbsp;</td>');
  // 澳幣、76 人各半格；只有一個就整格
  const nb = g ? dot('76 人', '#8A8F8C') + big(esc(g.t.replace(/^76 人 /, '')), 17) + (g.s ? P(g.s, 'g', GR) : '') : '';
  if (rate && nb) H.push('<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:separate;table-layout:fixed;margin:0 0 12px"><tr>' + half(rate, 0) + half(nb, 1) + '</tr></table>'); else if (rate || nb) H.push(box(rate || nb));
  // 要處理的：有公司回覆就放整封信最上面
  let first = '';
  const put = h => { if (rep) first = h; else H.push(h); };
  if (X.length) put(box(tb(X.map((x, i) => '<tr><td style="padding:' + (i ? 12 : 0) + 'px 0 0;vertical-align:top">' + P('<span style="display:inline-block;width:7px;height:7px;margin-right:9px;border-radius:50%;background:#D92D20;vertical-align:middle"></span>' + esc(x.t), '', 'font-weight:600') + (x.s ? P(esc(x.s), 'g', GR) : '') + '</td><td style="padding:' + (i ? 12 : 0) + 'px 0 0 12px;text-align:right;white-space:nowrap;vertical-align:top">' + (x.u ? a(x.u, x.b, 'font-size:13px') : '') + '</td></tr>').join(''))));
  if (p) {
    H.push(box(tb('<tr><td style="width:112px;vertical-align:top"><a href="' + APP + '#en"><img src="https://i.ytimg.com/vi/' + encodeURIComponent(p.id) + '/mqdefault.jpg" width="112" height="63" alt="" style="display:block;border:0;border-radius:8px"></a></td><td style="padding-left:14px;vertical-align:top">'
      + P('今天的英文，' + (p.one ? F.mins(F.cut(p.one, S, today).len) : p.seg + ' 分鐘'), 'g', GR) + P(a(APP + '#en', esc(p.zh || p.title), B)) + '</td></tr>'))); }
  const N = H.length + (first ? 1 : 0) + (!H.length && !first && v ? 1 : 0); if (N > MAX_BLOCKS) throw new Error('信太長：' + N + ' 塊');
  // 標題和主旨就是昨天的數字；有公司回覆放最前面。中文主旨不用縮寫，直接看得懂
  const got = v && v.views != null ? n0(v.views) + ' 次觀看' + (q >= 1.3 ? '，平常的 ' + q.toFixed(1) + ' 倍' : '') + (fans > 0 ? '，追蹤 +' + n0(fans) : '') : v && fans > 0 ? '追蹤 +' + n0(fans) : '';
  const reply = rep ? '有 ' + rep + ' 家公司回覆你' : '', head = got || reply || (A ? '澳幣 ' + A.price.toFixed(2) + (A.label ? '，' + A.label : '') : X.length ? '今天有 ' + X.length + ' 件事要你處理' : g ? g.t : p ? '今天的英文' : ''), subject = [reply, got, A && '澳幣 ' + A.price.toFixed(2) + (A.sig === 'low' ? ' 便宜' : A.sig === 'high' ? ' 偏貴' : '')].filter(Boolean).join('｜') || head;
  const d = new Date(today + 'T12:00:00Z'), sub = q ? (q >= 1.3 ? '是平常的 ' + q.toFixed(1) + ' 倍' : q <= .7 ? '比平常少，平常大約 ' + n0(Math.round(v.usual / 100) * 100) : '跟平常差不多') : '', date = (d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日 星期' + WD[d.getUTCDay()];
  const hm = v && new Intl.DateTimeFormat('en-GB', { timeZone: MEL, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v.at));
  const css = '@media (prefers-color-scheme:dark){.bg{background:#121413!important;color:#ECEEED!important}.tr{background:#343937!important}.c{background:#1C1F1E!important;border-color:#2C302E!important}.k{background:#17251F!important;border-color:#274034!important}.g{color:#A3A9A6!important}.a,.n,.hn{color:#A9D3BC!important}.b{background:#6FB592!important}.ln{border-color:#2C302E!important}}';
  const html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>' + css + '</style></head><body class="bg" style="margin:0;background:#F6F6F4"><div style="display:none;max-height:0;overflow:hidden">' + esc(V.top.length ? (fm ? '早晨日報 ' + n0(fm.v) + ' 次觀看，' : '') + '最多人看：' + V.top[0].t : (X[0] || {}).t || '') + '</div><div class="bg" style="max-width:560px;margin:0 auto;padding:20px 14px 28px;font-family:-apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;font-size:15px;line-height:24px;color:#1B1D1C">'
    + first + '<div style="padding:4px 4px 22px">' + (v && v.views != null ? tb('<tr><td>' + dot('早上五分鐘', '#2F7D57') + '</td><td class="g" style="text-align:right;' + GR + '">' + date + '</td></tr>') + P(n0(v.views), 'hn', 'margin-top:12px;font-size:46px;line-height:56px;font-weight:700;letter-spacing:-1px;color:#0F3D2E') + P('次觀看' + (sub ? '，' + esc(sub) : ''), '', 'font-size:17px;line-height:26px;font-weight:600') + (v.prev != null ? P('前天 ' + n0(v.prev), 'g', GR) : '')
      : P(date, 'g', GR) + '<h1 style="margin:2px 0 0;font-size:22px;line-height:31px;font-weight:700">' + esc(head) + '</h1>') + strip + '</div>'
    + H.join('') + (v && v.views != null ? P('早上五分鐘的觀看算到墨爾本 ' + hm + '，往前 24 小時', 'g', 'padding:4px 4px 0;text-align:center;' + GR) : '') + P(a(APP, '看完整的數字', 'font-size:13px'), '', 'padding:4px;text-align:center') + '</div></body></html>';
  const L1 = v ? [v.views != null && '觀看 ' + n0(v.views) + (v.prev != null ? '，前一天 ' + n0(v.prev) : ''), v.fb && 'Facebook 追蹤 ' + n0(v.fb.n) + ' ' + sg(v.fb), v.yt && 'YouTube 訂閱 ' + n0(v.yt.n) + ' ' + sg(v.yt), v.site != null && '網站瀏覽 ' + n0(v.site), v.subs && '日報讀者 ' + n0(v.subs.n), v.film && '早晨日報昨晚那支 ' + n0(v.film.v) + ' 次觀看', v.mfan && '早晨日報追蹤 ' + n0(v.mfan.n) + ' ' + sg(v.mfan), v.myt && '早晨日報 YouTube 訂閱 ' + n0(v.myt.n) + ' ' + sg(v.myt)].filter(Boolean).join('\n') : '';
  const text = [head, sub, L1, A ? '澳幣 ' + A.price.toFixed(2) + (A.label ? '，' + A.label : '') + (A.why ? '\n' + A.why : '') : '', v && v.top.length ? '昨天最多人看的' + v.top.map(x => '\n' + n0(x.v) + '　' + x.t).join('') : '', X.map(x => '・' + x.t + (x.s ? '，' + x.s : '')).join('\n'), p ? '今天的英文：' + (p.zh || p.title) + '\n' + APP + '#en' : '', g && g.t !== head ? g.t : ''].filter(Boolean).join('\n\n');
  return { subject, html, text, blocks: N };
}

async function run() {
  const get = (u, o) => fetch(u, Object.assign({ signal: AbortSignal.timeout(40e3) }, o)).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
  // 哪一份讀不到就少那一塊，再試一次還是不行才放棄；紀錄只寫哪一份，不寫內容
  const soft = (name, f) => f().catch(() => new Promise(z => setTimeout(z, 5e3)).then(f)).catch(() => { console.log('::warning::讀不到' + name + '，這封少那一塊'); return null; });
  const ok = d => d && d.ok ? d : Promise.reject(new Error('not ok'));
  const [c, reach, over, jobs, nba, fx] = await Promise.all([env.CAREER_KEY ? soft('求職和做到哪', () => get(STATE + '?key=' + encodeURIComponent(env.CAREER_KEY))) : null,
    env.SEND_API_KEY ? soft('觀看', () => sheet(env, { api: 'adminReach' }).then(ok)) : null, env.SEND_API_KEY ? soft('訂閱人數', () => sheet(env, { api: 'adminOverview' }).then(ok)) : null, env.GH_TOKEN ? soft('自動工作', () => jobRuns({ MAIL_DISPATCH_TOKEN: env.GH_TOKEN })) : null, soft('76 人', () => get(NBA)), soft('匯率', () => aud().then(ok))]);
  const e = read('state/english.json'), fb = e.feedback || {}, picks = (e.picks || []).filter(p => !fb[p.id] || (fb[p.id].v == null ? fb[p.id] : fb[p.id].v) >= 0);
  const today = dayIn(Date.now()), hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: MEL, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const D = { app: c && c.app, rows: c && c.rows, picks, reach, over, db: read('data/learning/views.json'), jobs, nba, fx, today, hour }, m0 = build(D);
  // 封面讀不到就不放那一組的圖，不要出現破圖
  const pics = [...m0.html.matchAll(/<img src="([^"]+oardefault[^"]*|[^"]+fbcdn[^"]*)"/g)].map(x => x[1].replace(/&amp;/g, '&')), bad = (await Promise.all([...new Set(pics)].map(u => fetch(u, { signal: AbortSignal.timeout(15e3) }).then(r => r.ok ? '' : u, () => u)))).filter(Boolean), m = bad.length ? build({ ...D, noimg: bad }) : m0;
  if (!m.blocks) throw new Error('每一份資料都讀不到，不寄空的信');
  if (env.DRY) { fs.writeFileSync(env.DRY, m.html); console.log('存好了，沒有寄'); return; }
  const to = fs.readFileSync(new URL('tool/send_mail.js', root), 'utf8').match(/const ADMIN = '([^']+)'/)[1];
  await require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD } }).sendMail({ from: { name: NAME, address: env.GMAIL_USER }, to, subject: m.subject, text: m.text, html: m.html });
  console.log('寄好了，' + m.blocks + ' 塊');
}
if (process.argv[1] && import.meta.url.endsWith('/' + process.argv[1].split(/[\\/]/).pop())) run().catch(e => { console.error('沒寄出去：' + String(e.message).slice(0, 200)); process.exit(1); });
