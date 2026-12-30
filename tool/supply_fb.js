#!/usr/bin/env node
// 供應鏈分析的文章，每天一篇發到 Facebook 粉專（使用者 2026-12-28：每天墨爾本 21:00、台北 18:00，從無人車那篇開始）
// 2026-12-30 起發到「早晨日報」，不發「早上五分鐘」（使用者：「先放到這邊好了，現在的文章我認為還不夠好可以放到早上五分鐘那」）。要換回來改 channels.json 的 settings.fb.page
//   node tool/supply_fb.js next      今天要發哪一篇、後面還有幾篇（Claude 雲端排程用它知道要核對哪一篇）
//   node tool/supply_fb.js preview   印出貼文和留言，不發
//   node tool/supply_fb.js run       watch.yml 每次跑：今天的還沒排就排進 Facebook；文章改過就換掉；發出以後補上資料來源的留言
// 2026-12-30 起只發動畫（settings.fb.film，使用者：「今天開始都用動畫取代」「文章放在早上五分鐘的網站裡就好」）：notes/watch/film/影片ID/ 有 ready.json（影片做好了）和 post.txt（貼文）才排，文章只留在網站
// - 用 Facebook 自己的排程，時間準；GitHub 的排程常晚 0.5–2 小時，不能等到 18 點才發
// - 先寫好的先發，channels.json 的 settings.fb.first 列的排最前面，last 列的排最後面當備用（2026-12-28：不是供應鏈題目的兩篇，哪天沒有新文章才發）
// - 使用者在 Meta 商業套件把排程刪掉＝不發這一篇，程式不會再排回去
// - 紀錄在 state/watch.json 每支影片的 fb：{ day, at, v, post, page, live, commented, off }，沒有 page 的是早上五分鐘
'use strict';
const fs = require('fs'), path = require('path');
const supply = require('./supply_pages'), { ownerHm } = require('../site/admin/rules.js');

const ROOT = process.env.SUPPLY_ROOT || path.join(__dirname, '..');
const SITE = 'https://fiveminute.today', MIN = 60e3;
const GAP = 15 * MIN;      // Facebook 的排程至少要在 10 分鐘以後
const FROM = 6, LATE = 21;  // 台北 6 點起排當天的（05:00 那次撰稿會先核對內容）；過了 18 點還沒排到，21 點以前直接發，再晚就留到明天
const J = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const settings = () => Object.assign({ on: false, page: 'main', hour: 18, first: [], last: [] }, (J('data/watch/channels.json').settings || {}).fb);
const taipei = t => new Date(t + 8 * 3600e3).toISOString();

// 做好的動畫：ready.json 的 { tag, v } 是 GitHub Release 和內容指紋，post.txt 是貼文（第一行是標題）
const film = id => { const d = path.join(ROOT, 'notes/watch/film', id), j = path.join(d, 'ready.json'); return fs.existsSync(j) ? Object.assign(JSON.parse(fs.readFileSync(j, 'utf8')), { text: fs.readFileSync(path.join(d, 'post.txt'), 'utf8').replace(/\r\n/g, '\n').trim() }) : null; };
// 貼文：標題＋全文（和網站同一篇，圖另外附），來源放留言
const message = a => [a.title, ...a.blocks.flatMap(supply.plainText), '資料來源放在留言'].join('\n\n');
const comment = a => a.refs.length + ' 個資料來源都在這裡：' + SITE + '/supply/' + a.slot + '/';
const pics = id => { const d = path.join(ROOT, 'notes/watch/pics', id, 'social'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^\d+\.jpg$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b)).map(f => path.join(d, f)) : []; };

// 還沒發過、可以發的：已經上線、是查證版
function queue(st, now, set = settings()) {
  const first = set.first || [], last = set.last || [];
  const rank = a => first.includes(a.id) ? first.indexOf(a.id) : first.length + 1 + last.indexOf(a.id);
  return supply.articles(ROOT, now).filter(a => a.meta.style === 'research' && !st.seen[a.id].todo && !st.seen[a.id].fb && (!set.film || film(a.id)))
    .sort((a, b) => rank(a) - rank(b) || a.slot.localeCompare(b.slot));
}
// 今天的那一篇：排過就是排的那篇，沒有就是隊伍第一篇
function today(st, now, set = settings()) {
  const day = taipei(now).slice(0, 10), id = Object.keys(st.seen).find(k => (st.seen[k].fb || {}).day === day);
  return { day, set: id, a: id ? supply.articles(ROOT, now).find(a => a.id === id) : queue(st, now, set)[0] };
}

// 網站上那一頁和貼文是不是同一篇：標題和每一段都要在（使用者 2026-12-28：「放在FB的文章，也都要同步放在後台跟網站上」；後台讀的是網站的清單）
async function online(a) {
  const r = await fetch(SITE + '/supply/' + a.slot + '/?t=' + Date.now());
  if (r.status === 404) return false;
  if (!r.ok) throw new Error('網站回 ' + r.status + '，這次先不排');
  const bare = s => s.replace(/\s/g, ''), t = bare((await r.text()).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
  return [a.title, ...a.blocks.flatMap(b => b.h || b.p || b.ul || (b.table || []).flat())].every(p => t.includes(bare(p)));
}

async function upload(fb, page, file, later) {
  const form = new FormData();
  form.set('source', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), path.basename(file));
  form.set('published', 'false'); if (later) form.set('temporary', 'true');
  form.set('access_token', page.token);
  const r = await fetch(fb.GRAPH + '/' + page.id + '/photos', { method: 'POST', body: form }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error('Facebook 上傳圖片 ' + r.status + ' ' + ((j.error && j.error.message) || ''));
  return j.id;
}

async function create(fb, page, a, at, now, mv) {
  const later = at > now, text = mv ? mv.text : message(a), head = text.split('\n')[0];
  // 上次排好但紀錄沒存進去：粉專上已經有同一個標題就認它，不重複發
  for (const [edge, field] of [['scheduled_posts', 'scheduled_publish_time'], ['published_posts', 'created_time']]) {
    const l = (await fb.call('GET', fb.GRAPH + '/' + page.id + '/' + edge, { fields: 'message,' + field, limit: '25', access_token: page.token })).data || [];
    const hit = l.find(p => String(p.message || '').split('\n')[0] === head);
    if (hit) return { post: hit.id, at: typeof hit[field] === 'number' ? hit[field] * 1000 : Date.parse(hit[field]) || at, found: true };
  }
  if (mv) {
    await mv.upload(page, mv.tag, head, text, later ? Math.floor(at / 1000) : null);
    // 上傳回的是影片編號，補留言、撤排程要用貼文編號，等 Facebook 建好那一則
    for (let i = 0; i < 24; i++) {
      const l = (await fb.call('GET', fb.GRAPH + '/' + page.id + '/' + (later ? 'scheduled_posts' : 'published_posts'), { fields: 'message', limit: '25', access_token: page.token })).data || [], hit = l.find(x => String(x.message || '').split('\n')[0] === head);
      if (hit) return { post: hit.id, at };
      await new Promise(r => setTimeout(r, mv.wait || 10e3));
    }
    throw new Error('影片傳上去了，還沒看到貼文，下一次再認：' + head);
  }
  const p = { message: text, access_token: page.token }, files = pics(a.id);
  for (let i = 0; i < files.length; i++) p['attached_media[' + i + ']'] = JSON.stringify({ media_fbid: await upload(fb, page, files[i], later) });
  if (!files.length) p.link = SITE + '/supply/' + a.slot + '/';
  if (later) Object.assign(p, { published: 'false', unpublished_content_type: 'SCHEDULED', scheduled_publish_time: String(Math.floor(at / 1000)) });
  return { post: (await fb.call('POST', fb.GRAPH + '/' + page.id + '/feed', p)).id, at };
}

// 回傳要不要存檔
async function run(st, o) {
  const { fb, now, tell, log } = o, set = o.set || settings(), mv = a => set.film ? Object.assign({ upload: o.video, wait: o.wait }, film(a.id)) : null, vOf = a => ver(a, set.film && film(a.id)), to = set.page || 'main', arts = supply.articles(ROOT, now);
  // 每篇記著發在哪個粉專，補留言和撤排程用那個粉專的權杖
  const on = f => (f && f.page) || 'main', keyOf = k => { const p = o.pages[k]; if (!p) throw new Error('沒有粉專權杖：' + k); return p; };
  let err = null;
  // 發出去的：確認真的發了，補上來源的留言
  for (const [id, x] of Object.entries(st.seen)) {
    const f = x.fb, a = arts.find(b => b.id === id);
    if (!f || !f.post || f.off || f.commented || !a || Date.parse(f.at) > now) continue;
    try {
      const page = keyOf(on(f));
      if (!f.live) {
        const g = await fb.call('GET', fb.GRAPH + '/' + f.post, { fields: 'is_published', access_token: page.token });
        if (g.is_published === false) { if (now - Date.parse(f.at) > 60 * MIN) throw new Error('時間過了還沒發出：' + a.title); continue; }
        f.live = true; await log(f.day, 'posted', a.title);
      }
      await fb.call('POST', fb.GRAPH + '/' + f.post + '/comments', { message: comment(a), access_token: page.token });
      f.commented = true; console.log('已發出，補上留言：' + a.title);
    } catch (e) {
      if (!f.live && gone(e)) { f.off = true; console.log('排程被刪掉了，不發這一篇：' + a.title); } else { console.log(e.message); err = e; }
    }
  }
  if (!set.on) { console.log('設定是不發（channels.json 的 settings.fb.on）'); if (err) throw err; return; }
  const page = keyOf(to);
  // 今天的已經排在另一個粉專（中途換粉專）：還沒發出就撤掉，下面重新排
  { const id = today(st, now, set).set, f = id && st.seen[id].fb;
    if (f && !f.off && !f.live && on(f) !== to && Date.parse(f.at) > now) {
      try { await fb.call('POST', fb.GRAPH + '/' + f.post, { method: 'delete', access_token: keyOf(on(f)).token }); } catch (e) { if (!gone(e)) throw e; }
      delete st.seen[id].fb; console.log('換粉專，原本排好的撤掉了：' + id);
    } }
  const t = today(st, now, set), h = (now + 8 * 3600e3) / 3600e3 % 24, plan = supply.slotTime(t.day, set.hour), f = t.set && st.seen[t.set].fb;
  if (f) {  // 今天的已經排了：文章或圖後來改過就換成新的
    if (f.off || f.live || !t.a || (set.film && !film(t.a.id)) || f.v === vOf(t.a) || Date.parse(f.at) - now < GAP) { if (err) throw err; return; }
    try { await fb.call('GET', fb.GRAPH + '/' + f.post, { fields: 'id', access_token: page.token }); }
    catch (e) { if (gone(e)) { f.off = true; return; } throw e; }
    await fb.call('POST', fb.GRAPH + '/' + f.post, { method: 'delete', access_token: page.token });
    delete st.seen[t.set].fb;
    const n = await create(fb, page, t.a, Date.parse(f.at), now, mv(t.a));
    st.seen[t.set].fb = { day: t.day, at: new Date(n.at).toISOString(), v: vOf(t.a), post: n.post, page: to }; console.log((set.film ? '動畫' : '文章') + '改過，換成新的：' + t.a.title);
  } else if (h >= FROM && h < LATE) {
    if (!t.a) { console.log(set.film ? '沒有做好的動畫' : '沒有可以發的文章'); if (st.fb_empty !== t.day) { st.fb_empty = t.day; await tell(set.film ? '⚠️ 早晨日報今天還沒有做好的動畫可以發' : '⚠️ 供應鏈分析今天沒有文章可以發到 Facebook，庫存用完了'); } if (err) throw err; return; }
    t.a = null;
    for (const a of queue(st, now, set)) { if (await (o.online || online)(a)) { t.a = a; break; } console.log('網站上還不是這一版，先不發：' + a.title); }
    if (!t.a) { console.log('等網站更新，下一次再排'); if (err) throw err; return; }
    const at = plan - now >= GAP ? plan : now, n = await create(fb, page, t.a, at, now, mv(t.a));
    st.seen[t.a.id].fb = { day: t.day, at: new Date(n.at).toISOString(), v: vOf(t.a), post: n.post, page: to };
    const left = queue(st, now, set).length;
    console.log((n.at > now ? '排好了 ' : '直接發出 ') + ownerHm(n.at) + '：' + t.a.title + '，後面還有 ' + left + ' 篇');
    await tell('📌 ' + (NAMES[to] || to) + '粉專' + (n.at > now ? '今天 ' + ownerHm(n.at) + ' 會發' : '剛發出') + '：' + t.a.title + '\n後面還有 ' + left + ' 篇' + (n.at > now ? '\n不想發的話，在 Meta 商業套件刪掉這則排程就好，不會再排回去' : ''));
  }
  if (err) throw err;
}
// 貼文不在了（Graph API 的錯誤 100：does not exist），和連不上、權限不夠分開
const gone = e => /does not exist|Unsupported get request/i.test(e.message);
const NAMES = { main: '早上五分鐘', morning: '早晨日報' };
const ver = (a, m) => m ? require('crypto').createHash('sha1').update(m.v + '\n' + m.text).digest('hex').slice(0, 10) : require('crypto').createHash('sha1').update([message(a), ...pics(a.id).map(f => fs.readFileSync(f).toString('base64'))].join('\n')).digest('hex').slice(0, 10);

async function main([cmd]) {
  const file = path.join(ROOT, 'state/watch.json'), st = JSON.parse(fs.readFileSync(file, 'utf8')), now = Date.now();
  const t = today(st, now);
  if (cmd === 'next') {
    if (!t.a || (t.set && (st.seen[t.set].fb.live || st.seen[t.set].fb.off))) return console.log('今天沒有要核對的貼文');
    return console.log(['今天 Facebook 要發：' + t.a.title, '影片ID：' + t.a.id, '文章：' + st.seen[t.a.id].file, '查證紀錄：notes/watch/research/' + path.basename(st.seen[t.a.id].file), '後面還有 ' + queue(st, now).filter(a => a.id !== t.a.id).length + ' 篇'].join('\n'));
  }
  if (cmd === 'preview' && t.a && settings().film) return console.log(film(t.a.id).text + '\n\n（動畫 ' + film(t.a.id).tag + '）\n留言：' + comment(t.a));
  if (cmd === 'preview') { if (t.a) console.log(message(t.a) + '\n\n（圖 ' + pics(t.a.id).length + ' 張）\n留言：' + comment(t.a)); return; }
  if (cmd !== 'run') throw new Error('用法：node tool/supply_fb.js next｜preview｜run');
  const fb = require('./facebook'), pages = { main: fb.loadStored(process.env), morning: fb.loadStored(process.env, fb.MORNING_STORE) };
  try {
    await run(st, { fb, pages, now, video: require('./morning_video').publish, tell: m => require('./watch').dm(m).catch(e => console.log('私訊失敗：' + e.message)), log: (day, s, note) => require('./social_log').logSocial(day, 'facebook-supply', s, note, 'watch') });
  } finally { fs.writeFileSync(file, JSON.stringify(st, null, 1) + '\n'); }  // 中途出錯也要存，已經排好的才不會重複排
}

if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { online, run, queue, today, message, comment, ver };
