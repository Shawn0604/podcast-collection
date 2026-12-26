// 〈總部〉每天早上的後台報告（2026-12-24 做成早晨信，2026-12-26 改版）：只寄給 Shawn 自己，和訂閱者的日報是兩回事。由 .github/workflows/boss_mail.yml 每天墨爾本早上寄
// 使用者 2026-12-26：「每天寄一個後臺報告給我」「依據我的喜好來做 因為如果我不想看 再多的資訊我也不會看」
// 改版前那兩封（一封 1,500 字）他都沒打開，現在大約 500 字，所以只留會改變他今天做什麼、或他本來就想知道的：
//   一句昨天的結果 → 要他處理的（沒有就不出現）→ 今天的英文 → 觀看從哪裡來 → 一件值得知道的事 → 76 人昨天的比賽（有打才出現）
// 拿掉的：日報重點（訂閱者的日報他自己就收得到）、勵志、人物和觀念（都在後台），不要再加回來；要加一塊就先拿掉一塊，MAX_BLOCKS 會擋
// 觀看用 site/admin/rules.js 的 weekViews、vsPrev，投履歷日用 boss/job.js 的 weekly，和首頁同一份計算；英文、一句話用 boss/learn.js
// 環境變數：GMAIL_USER、GMAIL_APP_PASSWORD、CAREER_KEY（求職、做到哪）、SEND_API_KEY（觀看）、GH_TOKEN（哪個自動工作失敗）；後三個讀不到就少那一塊，信照樣寄。DRY=檔名：只存成 HTML 不寄
// 這個 repo 的紀錄是公開的：不要印出信的內容、公司名稱、自己寫的話
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { app as sheet, jobRuns } from '../lib/admin_data.mjs';
const require = createRequire(import.meta.url), env = process.env, root = new URL('..', import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL(p, root), 'utf8'));
const code = p => { const m = { exports: {} }; new Function('module', 'window', fs.readFileSync(new URL(p, root), 'utf8'))(m, undefined); return m.exports; };
const F = code('site/admin/boss/learn.js'), J = code('site/admin/boss/job.js'), R = require('../site/admin/rules.js');
const LEARN = 'https://raw.githubusercontent.com/Shawn0604/Integration/data/learn.json', SITE = 'https://fiveminute.today', APP = SITE + '/admin/boss/';
const NBA = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/phi/schedule';
const STATE = fs.readFileSync(new URL('functions/admin/api/boss.js', root), 'utf8').match(/const URL_ = '([^']+)'/)[1];
const MEL = 'Australia/Melbourne', dayIn = t => new Intl.DateTimeFormat('en-CA', { timeZone: MEL }).format(new Date(t));
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = s => Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)), WD = '日一二三四五六', n0 = n => Number(n).toLocaleString('en-US');
const num = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : n0(n);  // 和首頁一樣的寫法
export const MAX_BLOCKS = 5;
const WF = { 'mail.yml': '寄日報', 'short.yml': '短影音', 'markets.yml': '行情資料', 'data.yml': '每日資料', 'reach.yml': '曝光統計', 'site.yml': '網站部署' };
const TEAM = { ATL: '老鷹', BOS: '塞爾提克', BKN: '籃網', CHA: '黃蜂', CHI: '公牛', CLE: '騎士', DAL: '獨行俠', DEN: '金塊', DET: '活塞', GS: '勇士', HOU: '火箭', IND: '溜馬', LAC: '快艇', LAL: '湖人', MEM: '灰熊', MIA: '熱火', MIL: '公鹿', MIN: '灰狼', NO: '鵜鶘', NY: '尼克', OKC: '雷霆', ORL: '魔術', PHX: '太陽', POR: '拓荒者', SAC: '國王', SA: '馬刺', TOR: '暴龍', UTAH: '爵士', WSH: '巫師' };

// 觀看：昨天發的有多少、近 7 天從哪幾支來。同一支發在好幾個平台的加在一起
export function views(reach, today) {
  if (!reach || !Array.isArray(reach.posts) || !reach.posts.length) return null;
  const W = R.weekViews(reach), days = W.days.slice(7), y = F.dayStr(F.dayNo(today) - 1), yd = W.days.find(x => x.d === y);
  const fresh = !reach.updatedAt || reach.updatedAt >= Date.parse(y + 'T21:00:00+08:00');  // 昨天晚上之後沒再抓過數字，就不講昨天（GitHub 的排程會晚）
  const by = {}; reach.posts.filter(p => p.type === 'video' && p.date >= days[0].d && p.date <= W.today).forEach(p => {
    const v = by[p.date + p.title] = by[p.date + p.title] || { d: p.date, t: p.title, v: 0, f: 0, u: p.url, m: 0 }; v.v += Number(p.views) || 0; v.f += Number(p.fb && p.fb.follows) || 0; if (p.views > v.m) { v.m = p.views; v.u = p.url; } });
  const V = Object.values(by).sort((a, b) => b.v - a.v), top = V.slice(0, 2), sum = top.reduce((s, x) => s + x.v, 0), full = days.filter(x => x.d < W.today || x.v > 1000).length;
  const A = (reach.audience || []).filter(x => x.platform === 'facebook'), g = R.goalPace(A, R.FOLLOW_GOAL), T = d => Date.parse(d + 'T00:00:00Z');
  const old = g && A.filter(x => T(x.date) <= T(g.date) - 7 * 864e5).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  return { now: W.now, vs: R.vsPrev(W.now, W.prev), days: days.filter(x => x.d < W.today || x.v), y: yd && fresh ? yd.v : 0, best: fresh && V.find(x => x.d === y) || null, top, share: W.now ? sum / W.now : 0, rest: full ? Math.round((W.now - sum) / full) : 0,
    fans: g ? { n: g.now, up: old && T(g.date) - T(old.date) <= 9 * 864e5 ? g.now - old.value : null } : null };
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
  Object.keys(WF).forEach(f => { const l = jobs && jobs.jobs && jobs.jobs[f], last = Array.isArray(l) && l.find(x => x.status === 'completed'); if (last && last.conclusion === 'failure' && l[0].status === 'completed') X.push({ t: '「' + WF[f] + '」沒有跑成功', s: '', u: APP, b: '去重跑' }); });
  const n = F.noteDue(S, today); if (n) X.push({ t: n.x, s: '你 ' + md(n.d) + ' 寫的，做了嗎', u: APP + '#go', b: '回答' });
  return X;
}

export function build({ L, app, rows, picks, reach, jobs, nba, today, hour }) {
  const S = { card: (app || {}).card || {}, note: (app || {}).note || {}, seen: (app || {}).seen || [], day: (app || {}).day || [] };
  const p = (picks || [])[0], v = views(reach, today), X = todo(rows, jobs, S, today, hour == null ? 6 : hour), rep = X.filter(x => x.rep).length, g = game(nba, today);
  const y = ((L && L.supply) || [])[0], k = y && y.k && y.d >= F.dayStr(F.dayNo(today) - 1) ? y.k : null;  // 沒有新的就不放，不要連兩天講同一件事
  const P = (t, c, s) => '<p class="' + (c || '') + '" style="margin:0;' + (s || '') + '">' + t + '</p>', GR = 'font-size:13px;line-height:20px;color:#6E726F', B = 'font-size:17px;line-height:26px;font-weight:700';
  const box = (h, key) => '<div class="' + (key ? 'k' : 'c') + '" style="margin:0 0 12px;padding:16px 18px;border:1px solid ' + (key ? '#D3E3D9' : '#E7E7E3') + ';border-radius:12px;background:' + (key ? '#E8F1EB' : '#FFFFFF') + '">' + h + '</div>';
  const a = (u, t, s) => '<a class="a" href="' + esc(u) + '" style="color:#0F3D2E;font-weight:600;text-decoration:none;' + (s || '') + '">' + t + '</a>', tb = r => '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' + r + '</table>';
  const H = [];
  if (X.length) H.push(box(tb(X.map((x, i) => '<tr><td style="padding:' + (i ? 12 : 0) + 'px 0 0;vertical-align:top">' + P('<span style="display:inline-block;width:7px;height:7px;margin-right:9px;border-radius:50%;background:#D92D20;vertical-align:middle"></span>' + esc(x.t), '', 'font-weight:600') + (x.s ? P(esc(x.s), 'g', GR) : '') + '</td><td style="padding:' + (i ? 12 : 0) + 'px 0 0 12px;text-align:right;white-space:nowrap;vertical-align:top">' + (x.u ? a(x.u, x.b, 'font-size:13px') : '') + '</td></tr>').join(''))));
  if (p) { const w = F.week(S, today).n;
    H.push(box(tb('<tr><td style="width:128px;vertical-align:top"><a href="' + APP + '#en"><img src="https://i.ytimg.com/vi/' + encodeURIComponent(p.id) + '/mqdefault.jpg" width="128" height="72" alt="" style="display:block;border:0;border-radius:8px"></a></td><td style="padding-left:14px;vertical-align:top">'
      + P('今天的英文，' + (p.one ? F.mins(F.cut(p.one, S, today).len) : p.seg + ' 分鐘'), 'g', GR) + P(a(APP + '#en', esc(p.zh || p.title), B)) + '</td></tr>')
      + (p.why ? P(esc(p.why), '', 'margin-top:10px') : '') + tb('<tr><td style="padding-top:12px"><a class="b" href="' + APP + '#en" style="display:inline-block;padding:8px 18px;border-radius:999px;background:#0F3D2E;color:#FFFFFF;font-weight:700;text-decoration:none">去聽</a></td><td class="g" style="padding-top:12px;text-align:right;' + GR + '">' + (w ? '這週聽了 ' + w + ' 天' : '') + '</td></tr>'))); }
  if (v) { const max = Math.max(1, ...v.days.map(x => x.v)), two = v.top.length === 2 && v.share >= .5;
    const bars = tb('<tr>' + v.days.map(x => '<td style="height:64px;vertical-align:bottom;padding:0 3px"><div class="b" style="height:' + Math.max(2, Math.round(x.v / max * 60)) + 'px;border-radius:3px 3px 0 0;background:#0F3D2E;font-size:0;line-height:0">&nbsp;</div></td>').join('') + '</tr><tr>' + v.days.map(x => '<td class="g" style="padding-top:4px;text-align:center;font-size:11px;line-height:16px;color:#6E726F">' + md(x.d) + '</td>').join('') + '</tr>');
    H.push(box(P('<span class="n" style="font-size:28px;line-height:36px;font-weight:700;color:#0F3D2E">' + num(v.now) + '</span>&nbsp; <span class="g" style="' + GR + '">近 7 天觀看' + (v.vs ? '，' + v.vs : '') + '</span>') + '<div style="padding:10px 0 12px">' + bars + '</div>'
      + (two ? P(Math.round(v.share * 100) + '% 來自兩支，扣掉之後一天大約 ' + num(v.rest), '', 'font-weight:700') : v.top.length ? P('最多人看的', '', 'font-weight:700') : '')
      + tb(v.top.map(x => '<tr><td style="padding-top:8px;vertical-align:top">' + a(x.u, esc(x.t), 'font-weight:400') + (x.f ? P('帶來 ' + n0(x.f) + ' 個追蹤', 'g', GR) : '') + '</td><td style="padding:8px 0 0 12px;text-align:right;vertical-align:top;font-weight:700">' + num(x.v) + '</td></tr>').join(''))
      + (v.fans ? P('粉專 ' + n0(v.fans.n) + ' 人追蹤' + (v.fans.up ? '，7 天' + (v.fans.up > 0 ? '多 ' : '少 ') + n0(Math.abs(v.fans.up)) + ' 人' : ''), 'g', 'margin-top:12px;' + GR) : ''), 1)); }
  if (k) H.push(box(P(a(SITE + y.u, esc(k.one), B)) + (k.num ? P('<b>' + esc(k.num.n) + '</b>，' + esc(k.num.t), '', 'margin-top:6px') : '')));
  if (g) H.push(box(P(esc(g.t), '', B) + (g.s ? P(g.s, 'g', GR) : '')));
  if (H.length > MAX_BLOCKS) throw new Error('信太長：' + H.length + ' 塊');
  // 標題講昨天真的發生的事；主旨先講結果，再放一個他會想點開的
  const hot = v && v.best && v.best.v >= 10000, head = rep ? '有 ' + rep + ' 家公司回覆你' : v && v.y ? hot ? '昨天有一支衝到 ' + num(v.best.v) + ' 次觀看' : '昨天發的內容，' + n0(v.y) + ' 次觀看' : v && v.share >= .5 && v.top.length === 2 ? '近 7 天的觀看，' + Math.round(v.share * 100) + '% 來自兩支' : X.length ? '今天有 ' + X.length + ' 件事要你處理' : g ? g.t : k ? k.one : p ? p.zh || p.title : '';
  const hook = g ? g.t : k ? k.one : p ? '今天聽' + (p.zh || p.title) : '', lead = v && v.y ? (hot ? '昨天一支 ' : '昨天 ') + num(hot ? v.best.v : v.y) + ' 次觀看' : '';
  const subject = rep ? head : [lead, hook].filter(Boolean).join('｜') || head, d = new Date(today + 'T12:00:00Z'), sub = !rep && v && v.y && v.best ? '最多人看的是「' + v.best.t + '」' + (hot ? '' : '，' + n0(v.best.v) + ' 次') : '';
  const css = '@media (prefers-color-scheme:dark){.bg{background:#121413!important;color:#ECEEED!important}.c{background:#1C1F1E!important;border-color:#2C302E!important}.k{background:#17251F!important;border-color:#274034!important}.g{color:#A3A9A6!important}.a,.n{color:#A9D3BC!important}div.b{background:#6FB592!important}a.b{background:#2C6B52!important}}';
  const html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>' + css + '</style></head><body class="bg" style="margin:0;background:#F6F6F4"><div style="display:none;max-height:0;overflow:hidden">' + esc(sub || (X[0] || {}).t || '') + '</div><div class="bg" style="max-width:560px;margin:0 auto;padding:20px 14px 28px;font-family:-apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;font-size:15px;line-height:24px;color:#1B1D1C">'
    + '<div style="padding:0 4px 16px">' + P((d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日 星期' + WD[d.getUTCDay()], 'g', GR) + '<h1 style="margin:2px 0 0;font-size:22px;line-height:31px;font-weight:700">' + esc(head) + '</h1>' + (sub ? P(esc(sub), 'g', 'margin-top:4px;' + GR) : '') + '</div>'
    + H.join('') + P(a(APP, '打開後台', 'font-size:13px'), '', 'padding:4px;text-align:center') + '</div></body></html>';
  const text = [head, sub, X.map(x => '・' + x.t + (x.s ? '，' + x.s : '')).join('\n'), p ? '今天的英文：' + (p.zh || p.title) + '\n' + APP + '#en' : '', v ? '近 7 天 ' + num(v.now) + ' 次觀看' + (v.vs ? '，' + v.vs : '') + v.top.map(x => '\n' + num(x.v) + '　' + x.t).join('') : '', k ? k.one : '', g && g.t !== head ? g.t : ''].filter(Boolean).join('\n\n');
  return { subject, html, text, blocks: H.length };
}

async function run() {
  const get = (u, o) => fetch(u, Object.assign({ signal: AbortSignal.timeout(40e3) }, o)).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
  // 哪一份讀不到就少那一塊，再試一次還是不行才放棄；紀錄只寫哪一份，不寫內容
  const soft = (name, f) => f().catch(() => new Promise(z => setTimeout(z, 5e3)).then(f)).catch(() => { console.log('::warning::讀不到' + name + '，這封少那一塊'); return null; });
  const ok = d => d && d.ok ? d : Promise.reject(new Error('not ok'));
  const [L, c, reach, jobs, nba] = await Promise.all([soft('供應鏈', () => get(LEARN)), env.CAREER_KEY ? soft('求職和做到哪', () => get(STATE + '?key=' + encodeURIComponent(env.CAREER_KEY))) : null,
    env.SEND_API_KEY ? soft('觀看', () => sheet(env, { api: 'adminReach' }).then(ok)) : null, env.GH_TOKEN ? soft('自動工作', () => jobRuns({ MAIL_DISPATCH_TOKEN: env.GH_TOKEN })) : null, soft('76 人', () => get(NBA))]);
  const e = read('state/english.json'), fb = e.feedback || {}, picks = (e.picks || []).filter(p => !fb[p.id] || (fb[p.id].v == null ? fb[p.id] : fb[p.id].v) >= 0);
  const today = dayIn(Date.now()), hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: MEL, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const m = build({ L, app: c && c.app, rows: c && c.rows, picks, reach, jobs, nba, today, hour });
  if (!m.blocks) throw new Error('每一份資料都讀不到，不寄空的信');
  if (env.DRY) { fs.writeFileSync(env.DRY, m.html); console.log('存好了，沒有寄'); return; }
  const to = fs.readFileSync(new URL('tool/send_mail.js', root), 'utf8').match(/const ADMIN = '([^']+)'/)[1];
  await require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD } }).sendMail({ from: { name: '總部', address: env.GMAIL_USER }, to, subject: m.subject, text: m.text, html: m.html });
  console.log('寄好了，' + m.blocks + ' 塊');
}
if (process.argv[1] && import.meta.url.endsWith('/' + process.argv[1].split(/[\\/]/).pop())) run().catch(e => { console.error('沒寄出去：' + String(e.message).slice(0, 200)); process.exit(1); });
