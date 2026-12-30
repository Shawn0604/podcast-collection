#!/usr/bin/env node
// 供應鏈動畫（使用者 2026-12-30：「我是希望一天一個動畫」「做固定的有點無聊」）：這裡只放共用的零件和輸出，每一支的畫面自己寫在 notes/watch/film/影片ID/film.js。見 docs/watch.md
//   node tool/film.js stills ID 0.2:1,3.0:0.5   截圖看畫面（第幾段.第幾句:之後幾秒，或直接寫秒數），存到 film_out/s00.png…，另外拼一張 sheet.png
//   node tool/film.js times ID                   印出每句的時間和音效（film_audio.py 用）
//   node tool/film.js next                       下一支要做哪一篇（雲端排程用）
//   node tool/film.js pending                    還沒輸出、或改過的（film.yml 用）；hash ID、ready ID tag 也是它用的
//   node tool/film.js part ID 0 3                輸出第 1/3 段影片（film_render.sh 平行跑）
// 旁白稿 script.json：[[["念的字","字幕"],…],…]，一段一個畫面；配音做好以後時間讀 film_out/voice.json，還沒配音就用字數估
'use strict';
const fs = require('fs'), path = require('path');
const { KIT, PROPS } = require('./supply_art.js'), { world, AMB, SE, SB, SR } = KIT;
const ROOT = path.join(__dirname, '..'), OUT = process.env.FILM_OUT || path.join(ROOT, 'film_out');
const W = 1080, H = 1350, FPS = 30;
const C = { amber: ['#F6C878', '#E39A2D', '#B26E12'], grey: ['#C3CAD8', '#8A93A8', '#666F86'], white: ['#FFFFFF', '#DDE1E8', '#B4BBC8'], navy: ['#52618A', '#2B3855', '#1C263D'], ground: ['#3A466A', '#2B3855', '#1C263D'], bg: '#111829', text: '#F7F8F7', sub: '#B9C2D6', line: '#2B3855' };
const NIGHT = { b: C.navy, g: ['#A9B0C0', '#7C8397', '#5D6479'], man: '#C9CFDD', house: {}, dc: { ol: '#2B3855', or: '#1C263D', edge: '#52618A' }, ink: '#C9CFDD' };
const cl = x => Math.max(0, Math.min(1, x)), ease = x => { x = cl(x); return x * x * x * (x * (x * 6 - 15) + 10); }, seg = (t, a, b) => ease((t - a) / (b - a)), out = x => 1 - Math.pow(1 - cl(x), 4), mix = (a, b, k) => a + (b - a) * k;
const rnd = n => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const n1 = x => (+x).toFixed(1);
// 畫圖的零件：座標是 1080×1350，標題在 y 90–230，畫面放 y 270–1170，字幕在 y 1240
const txt = (x, y, s, c, f, q, a = 'start', o = 1) => o <= .003 ? '' : `<text x="${n1(x)}" y="${n1(y)}" font-size="${s}" fill="${c}" text-anchor="${a}" opacity="${o}" ${f}>${q}</text>`;
const G = (o, b, tr = '') => o <= .003 ? '' : `<g opacity="${o.toFixed(3)}" ${tr ? `transform="${tr}"` : ''}>${b}</g>`;
const at2 = (x, y, k, b) => `<g transform="translate(${n1(x)} ${n1(y)}) scale(${k.toFixed(3)})">${b}</g>`;
const prop = (n, x, y, k) => at2(x, y, k, PROPS[n][1](world(0, 0, 30), NIGHT));                 // supply_art.js 的道具，x、y 是中心
const label = (x, y, lx, ly, q, o, c = C.text, a = 'start') => G(o, `<path d="M${n1(x)} ${n1(y)}L${lx} ${ly}" stroke="${c}" stroke-width="2.5" opacity=".8"/><circle cx="${n1(x)}" cy="${n1(y)}" r="7" fill="${c}"/>` + txt(lx + (a === 'start' ? 10 : a === 'end' ? -10 : 0), ly + (a === 'middle' ? -14 : 12), 38, c, SB, q, a));
const bar = (x0, x1, y, c, w = 18, o = 1) => x1 < x0 + .5 ? '' : `<path d="M${n1(x0)} ${y}H${n1(x1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
const coin = (x, y, r, c = C.amber, o = 1) => G(o, `<path d="M${n1(x - r)} ${n1(y)}v${n1(r * .3)}a${r} ${n1(r * .5)} 0 0 0 ${2 * r} 0v${n1(-r * .3)}z" fill="${c[1]}"/><ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${r}" ry="${n1(r * .5)}" fill="${c[0]}"/><ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(r * .72)}" ry="${n1(r * .34)}" fill="none" stroke="${c[1]}" stroke-width="2.5"/>`);
const arrow = (x0, y0, x1, y1, k, c = C.amber[1], w = 6) => { if (k <= 0) return ''; const X = mix(x0, x1, k), Y = mix(y0, y1, k), a = Math.atan2(y1 - y0, x1 - x0), h = 20, p = d => n1(X - h * Math.cos(a + d)) + ' ' + n1(Y - h * Math.sin(a + d)); return `<path d="M${n1(x0)} ${n1(y0)}L${n1(X)} ${n1(Y)}M${p(.5)}L${n1(X)} ${n1(Y)}L${p(-.5)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; };
const panel = (x, y, w, h, o = 1, c = '#1B2540', s = '#3A466A') => G(o, `<rect x="${n1(x)}" y="${n1(y)}" width="${w}" height="${h}" rx="22" fill="${c}" stroke="${s}" stroke-width="2.5"/>`);
const machine = (w, x, y, z, c, s = 1.2) => w.box(x, y, z, s, s, s * 1.12, c) + w.poly([[x + s * .18, y + s, z + s * .46], [x + s * .82, y + s, z + s * .46], [x + s * .82, y + s, z + s * .88], [x + s * .18, y + s, z + s * .88]], c === C.grey ? '#4A5570' : '#5A3A0C');

// 片尾（使用者 2026-12-30：「最後面跟早上五分鐘一樣，打上追蹤 早晨日報 但不出聲音」，看過字幕版後說「另外跳一張卡更好」）：最後一段收掉，粉專的印章和「追蹤 早晨日報」，沒有旁白也沒有音效。每一支都一樣，改這裡要把 END_V 加 1 才會重做
const END = 3, END_V = 3;
function ending(e) {  // e＝片尾開始後幾秒
  const a = seg(e, .25, 1), b = seg(e, .55, 1.3), ch = (x, y, q) => txt(x, y, 104, '#FBF6EA', SE, q, 'middle');
  return G(a, `<rect x="-130" y="-130" width="260" height="260" rx="20" fill="#9B2C2A"/><rect x="-117" y="-117" width="234" height="234" rx="12" fill="none" stroke="#FBF6EA" stroke-width="2.5" opacity=".75"/>` + ch(56, -18, '早') + ch(56, 92, '晨') + ch(-56, -18, '日') + ch(-56, 92, '報'), `translate(540 ${n1(560 + (1 - a) * 18)})`)
    + G(b, txt(540, 850, 72, C.text, SE, '追蹤 早晨日報', 'middle') + txt(540, 922, 36, C.sub, SR, '每天一支，看懂一條供應鏈', 'middle'), `translate(0 ${n1((1 - b) * 14)})`);
}

function load(id) {
  const dir = path.join(ROOT, 'notes/watch/film', id), S = JSON.parse(fs.readFileSync(path.join(dir, 'script.json'), 'utf8')), vf = path.join(OUT, 'voice.json');
  const V = fs.existsSync(vf) ? JSON.parse(fs.readFileSync(vf, 'utf8')) : S.map(p => ({ end: p.reduce((n, x) => n + x[0].length * .23, 0), ph: p.map((x, i) => [p.slice(0, i).reduce((n, y) => n + y[0].length * .23, .1), x[1]]) }));
  if (V.length !== S.length || V.some((v, i) => v.ph.length !== S[i].length)) throw new Error('配音和旁白稿對不上，重新配音');
  const ST = [], k = { W, H, C, NIGHT, PROPS, world, AMB, SE, SB, SR, cl, ease, seg, out, mix, rnd, txt, G, at2, prop, label, bar, coin, arrow, panel, machine, ST, at: (i, j = 0) => ST[i] + V[i].ph[j][0] };
  const F = require(path.join(dir, 'film.js'))(k);
  let t = .5; V.forEach((v, i) => { ST.push(t); t += v.end + (F.gap[i] == null ? .8 : F.gap[i]); });
  if (F.sets.length !== V.length || F.head.length !== V.length) throw new Error('畫面、標題的段數要和旁白稿一樣');
  const EN = Math.ceil(t * 10) / 10; return { F, V, ST, at: k.at, EN, DUR: Math.round((EN + END) * 10) / 10 };
}
function frame(m, T) {
  const { F, V, ST } = m; let s = '', c = '';
  // 換場往旁邊滑，不閃；sets 寫 null 是接著上一段的畫面，hold 列的段落直接接上不滑
  const vis = F.sets.map((f, i) => f ? i : -1).filter(i => i >= 0), inn = i => i === vis[0] ? 1 : (F.hold || []).includes(i) ? (T >= ST[i] - .35 ? 1 : 0) : seg(T, ST[i] - .95, ST[i] + .15);
  vis.forEach((i, n) => { const a = inn(i), b = vis[n + 1] === undefined ? 0 : inn(vis[n + 1]); if (a <= 0 || b >= 1) return; s += `<g transform="translate(${n1((1 - a) * 1150 - b * 1150)} 0)" opacity="${(Math.min(a * 1.6, 1) * Math.min((1 - b) * 1.6, 1)).toFixed(3)}">${F.sets[i](T)}</g>`; });
  F.head.forEach((h, i) => { const a = ST[i] - .35, b = i < F.head.length - 1 ? ST[i + 1] - .4 : 1e9, same = i && F.head[i - 1].join() === h.join(), next = F.head[i + 1] && F.head[i + 1].join() === h.join(); if (same) return;
    let e = b, j = i; while (F.head[j + 1] && F.head[j + 1].join() === h.join()) { j++; e = j < F.head.length - 1 ? ST[j + 1] - .4 : 1e9; }
    const k = Math.min(i ? seg(T, a, a + .6) : 1, 1 - seg(T, e - .35, e)); c += G(k, h.map((l, n) => txt(66, 142 + n * 84, 64, C.text, SE, F.hot ? l.replace(F.hot, x => `<tspan fill="${C.amber[0]}">${x}</tspan>`) : l)).join(''), `translate(0 ${n1((1 - (i ? seg(T, a, a + .7) : 1)) * 16)})`); });
  V.forEach((v, i) => v.ph.forEach((p, j) => { const a = ST[i] + p[0] - .05, b = j < v.ph.length - 1 ? ST[i] + v.ph[j + 1][0] - .05 : ST[i] + v.end + .35; if (T >= a && T < b) c += txt(540, 1240, 40, C.text, SB, p[1], 'middle'); }));
  const g = T - m.EN, o = 1 - seg(g, -.35, .35); if (g > -.4) { s = G(o, s); c = G(o, c); }
  c += G(o, txt(66, 1312, 26, '#7F8AA5', SR, F.src) + txt(W - 66, 1312, 26, C.sub, SB, '早晨日報', 'end')) + (g > 0 ? ending(g) : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><filter id="bl" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12"/></filter><radialGradient id="gl"><stop offset="0" stop-color="${AMB}" stop-opacity=".2"/><stop offset="1" stop-color="${AMB}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="${C.bg}"/><ellipse cx="540" cy="760" rx="640" ry="420" fill="url(#gl)"/>${s}${c}</svg>`;
}

// 內容指紋：旁白或畫面改過就要重做；ready.json 的 v 一樣就是做好了
const FILM = path.join(ROOT, 'notes/watch/film');
const hash = id => require('crypto').createHash('sha1').update(['script.json', 'film.js'].map(f => fs.readFileSync(path.join(FILM, id, f), 'utf8').replace(/\r\n/g, '\n')).join('\n') + '\nend' + END_V).digest('hex').slice(0, 10);
const pending = () => !fs.existsSync(FILM) ? [] : fs.readdirSync(FILM).filter(id => ['script.json', 'film.js', 'post.txt'].every(f => fs.existsSync(path.join(FILM, id, f)))).filter(id => { try { return JSON.parse(fs.readFileSync(path.join(FILM, id, 'ready.json'), 'utf8')).v !== hash(id); } catch (e) { return true; } });

async function main([mode, id, a, b]) {
  if (mode === 'next') {  // 下一支要做哪一篇：照發粉專的順序，還沒做動畫的第一篇；存了 3 支就先不用做
    const fb = require('./supply_fb'), st = JSON.parse(fs.readFileSync(path.join(ROOT, 'state/watch.json'), 'utf8')), q = fb.queue(st, Date.now() + 2 * 864e5, Object.assign({}, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/watch/channels.json'), 'utf8')).settings.fb, { film: false }));
    const has = x => fs.existsSync(path.join(FILM, x.id, 'film.js')), stock = q.filter(has).length, x = q.find(y => !has(y));
    if (stock >= 3 || !x) return console.log(x ? '已經存了 ' + stock + ' 支，今天不用做' : '沒有要做的動畫');
    return console.log(['要做的動畫：' + x.title, '影片ID：' + x.id, '文章：' + st.seen[x.id].file, '查證紀錄：notes/watch/research/' + path.basename(st.seen[x.id].file), '文章網址：fiveminute.today/supply/' + x.slot, '放在：notes/watch/film/' + x.id + '/', '還沒發的動畫：' + stock + ' 支'].join('\n'));
  }
  if (mode === 'pending') return console.log(pending().join('\n'));
  if (mode === 'ready') { const v = hash(id); fs.writeFileSync(path.join(FILM, id, 'ready.json'), JSON.stringify({ tag: a, v }) + '\n'); return; }
  if (mode === 'hash') return console.log(hash(id));
  if (!/^[\w-]+$/.test(id || '')) throw new Error('用法：node tool/film.js stills｜times｜part 影片ID …');
  const m = load(id); fs.mkdirSync(OUT, { recursive: true });
  if (mode === 'times') return console.log(JSON.stringify({ ST: m.ST, DUR: m.DUR, sfx: m.F.sfx(m.at) }));
  const { chromium } = require(require.resolve('playwright-core', { paths: [path.join(__dirname, 'explainer'), 'C:/Coding/podcast-collection/tool/explainer', ROOT] }));
  const br = await chromium.launch({ executablePath: process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(f => fs.existsSync(f)) });
  try {
    const g = await br.newPage({ viewport: { width: W, height: H } });
    await g.setContent('<style>*{margin:0}svg{display:block}</style><div id=r></div>');
    const put = t => g.evaluate(s => { document.getElementById('r').innerHTML = s; }, frame(m, t));
    await put(0); await g.evaluate(() => document.fonts.ready);
    if (mode === 'stills') {
      const L = a.split(',').map(x => x.includes(':') ? m.at(...x.split(':')[0].split('.').map(Number)) + +x.split(':')[1] : +x), pics = [];
      for (let i = 0; i < L.length; i++) { await put(L[i]); pics.push(await g.screenshot({ path: path.join(OUT, 's' + String(i).padStart(2, '0') + '.png') })); }
      const n = Math.min(4, L.length); await g.setViewportSize({ width: n * 440, height: Math.ceil(L.length / n) * 550 });
      await g.setContent('<style>*{margin:0}body{background:#000;font-size:0}img{width:432px;margin:0 8px 10px 0}</style>' + pics.map(p => `<img src="data:image/png;base64,${p.toString('base64')}">`).join(''));
      await g.screenshot({ path: path.join(OUT, 'sheet.png') }); console.log('sheet.png', L.length, '張，全長', m.DUR);
    } else if (mode === 'part') {
      const N = Math.round(m.DUR * FPS), lo = Math.floor(N * a / b), hi = Math.floor(N * (+a + 1) / b);
      const ff = require('child_process').spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-threads', '2', '-crf', '17', '-pix_fmt', 'yuv420p', path.join(OUT, 'p' + a + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let f = lo; f < hi; f++) { await put(f / FPS); if (!ff.stdin.write(await g.screenshot({ type: 'jpeg', quality: 95 }))) await new Promise(r => ff.stdin.once('drain', r)); }
      ff.stdin.end(); const code = await new Promise(r => ff.on('close', r)); if (code) throw new Error('ffmpeg ' + code);
    } else throw new Error('沒有這個指令：' + mode);
  } finally { await br.close(); }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
module.exports = { ending, END, load, frame, hash, pending };
