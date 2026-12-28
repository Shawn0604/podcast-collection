// 供應鏈分析的圖：固定版型（使用者 2026-12-28：「我之後是要排程的，所以你可能要調整一下」）
// 每篇只寫 notes/watch/pics/影片ID/draw.json：選版型、選道具、填字，位置和大小由程式排，不用人調
//   [{ "kind":"cover", "title":["一行","兩行"], "sub":["小字"], "main":"ai", "side":["person"], "src":"來源：…" }, { "kind":"row", "title":[…], "items":[{ "prop":"phone", "name":"…", "value":"…", "note":"…" }] }, …]
// 有哪些版型、什麼時候用，寫在 research/supply-style.json 的 charts；道具看下面 PROPS（tool/test_supply_style.js 會比兩邊一不一樣）
'use strict';
const Y3 = ['#F6C878', '#E39A2D', '#B26E12'], G3 = ['#DADEE1', '#AEB5BD', '#8E96A1'], W3 = ['#FFFFFF', '#ECEEF0', '#CBD0D5'];

module.exports = ({ world, t, INK, MUT, AMB, AMD, SE, SB, SR }) => {
  // 白天、夜裡（封面）兩套顏色
  const DAY = { b: ['#3A4660', '#1F2A40', '#141C2D'], g: G3, man: INK, house: {}, dc: {}, ink: INK };
  const NIGHT = { b: ['#52618A', '#2B3855', '#1C263D'], g: ['#A9B0C0', '#7C8397', '#5D6479'], man: '#C9CFDD', house: { l: '#8E93A3', r: '#646A7C', ro1: '#4A5169', ro2: '#363D53', win: '#F6C878' }, dc: { ol: '#2B3855', or: '#1C263D', edge: '#52618A' }, ink: '#C9CFDD' };
  const man = (w, x, y, c, k = 1, ghost) => { const [a, b] = w.P(x, y, 0), u = 15 * k, o = ghost ? `fill="none" stroke="${c}" stroke-width="${u * .1}" stroke-dasharray="${u * .22} ${u * .16}"` : `fill="${c}"`;
    return (ghost ? '' : `<ellipse cx="${a}" cy="${b}" rx="${u * .42}" ry="${u * .2}" fill="#000" opacity=".18"/>`) + `<path d="M${a - u * .36} ${b}v${-u * .95}a${u * .36} ${u * .36} 0 0 1 ${u * .72} 0v${u * .95}z" ${o}/><circle cx="${a}" cy="${b - u * 1.62}" r="${u * .31}" ${o}/>`; };
  // 立著的板子（螢幕、文件）：朝左前方
  const panel = (w, x, y, z, wd, h, face, side) => w.box(x, y, z, wd, .28, h, [side[0], face, side[2]]);
  const lines = (w, x, y, z, list, c, sw) => list.map(([a, b], i) => w.ln([[x + a, y, z - i * .42], [x + b, y, z - i * .42]], i % 3 === 1 ? AMB : c, sw)).join('');
  const CODE = [[0, 1.5], [.4, 2.3], [.4, 1.7], [0, 1.1], [.4, 2], [0, .8]];
  const PROPS = {
    dc: ['資料中心', (w, c) => w.dc(-4, -2.4, 8, 4.4, 2, Object.assign({ det: 1.8, rows: 3, n: 10 }, c.dc))],
    house: ['住家', (w, c) => w.house(-.8, -.8, 1, c.house)],
    houses: ['一排住家', (w, c) => [-3.6, -.8, 2].map(x => w.house(x, 0, 1, c.house)).join('')],
    office: ['辦公大樓、公司', (w, c) => { let b = w.shadow(-1.6, -1.6, 3.2, 3.2, .25) + w.box(-1.6, -1.6, 0, 3.2, 3.2, 5.4, c.b); for (let z = 0; z < 5; z++) for (let i = 0; i < 4; i++) { const f = (z * 3 + i) % 4 ? '#F6C878' : c.b[0]; b += w.poly([[-1.35 + i * .74, 1.6, .7 + z * .92], [-.9 + i * .74, 1.6, .7 + z * .92], [-.9 + i * .74, 1.6, 1.2 + z * .92], [-1.35 + i * .74, 1.6, 1.2 + z * .92]], f) + w.poly([[1.6, 1.3 - i * .74, .7 + z * .92], [1.6, .85 - i * .74, .7 + z * .92], [1.6, .85 - i * .74, 1.2 + z * .92], [1.6, 1.3 - i * .74, 1.2 + z * .92]], f, 'opacity=".75"'); } return b; }],
    city: ['市府、政府', (w, c) => { let b = w.shadow(-2.6, -2.6, 5.2, 5.2, .25) + w.box(-2.6, -2.6, 0, 5.2, 5.2, .3, W3) + w.box(-2.1, -2.1, .3, 4.2, 4.2, 2.3, c.b); [-1.8, -.95, -.1, .75, 1.6].forEach(x => { b += w.box(x - .12, 2.1, .3, .34, .3, 2, W3); }); return b + w.box(-2.4, -2.4, 2.6, 4.8, 4.9, .35, c.b) + w.ln([[0, 0, 2.95], [0, 0, 5]], c.ink, 3) + w.poly([[0, 0, 5], [1.3, 0, 5], [1.3, 0, 4.3], [0, 0, 4.3]], AMB); }],
    factory: ['工廠', (w, c) => { let b = w.shadow(-3, -1.8, 6, 3.6, .25) + w.box(1.6, -1.5, 0, .7, .7, 4.6, c.g) + w.box(1.6, -1.5, 4.1, .7, .7, .3, Y3) + w.box(-3, -1.8, 0, 6, 3.6, 1.9, c.b); [-3, -1, 1].forEach(x => { b += w.poly([[x, -1.8, 1.9], [x, -1.8, 3], [x, 1.8, 3], [x, 1.8, 1.9]], Y3[0]) + w.poly([[x, -1.8, 3], [x + 2, -1.8, 1.9], [x + 2, 1.8, 1.9], [x, 1.8, 3]], c.b[0]) + w.poly([[x, 1.8, 1.9], [x + 2, 1.8, 1.9], [x, 1.8, 3]], c.b[1]); }); return b + [-2.5, -1.2, .1, 1.4].map(x => w.poly([[x, 1.8, .6], [x + .8, 1.8, .6], [x + .8, 1.8, 1.2], [x, 1.8, 1.2]], '#F6C878')).join(''); }],
    person: ['一個人', (w, c) => man(w, 0, 0, c.man, 2.4)],
    people: ['一群人', (w, c) => [[-1.5, -.6], [.1, -1.2], [-.6, 1], [1.3, .3]].map(q => man(w, ...q, c.man, 1.8)).join('')],
    protest: ['抗議、反對的人', (w, c) => [[-1.3, .4], [0, 0], [1.2, -.6], [.3, 1.5]].map(q => w.person(...q, 1)).join('')],
    dev: ['坐在電腦前工作的人', (w, c) => w.shadow(-2, -1, 4, 2, .2) + [[-1.8, -.8], [1.6, -.8], [1.6, .7]].map(q => w.box(...q, 0, .2, .2, 1.3, c.g)).join('') + w.box(-2, -1, 1.3, 4, 2, .2, W3) + panel(w, -1.3, -.6, 1.75, 2.6, 1.8, '#111829', c.b) + lines(w, -1, -.3, 3.2, CODE.slice(0, 3), '#8FA0C4', 3) + w.box(-1.8, .7, 0, .2, .2, 1.3, c.g) + man(w, .4, 1.5, c.man, 2.4)],
    screen: ['程式、螢幕', (w, c) => w.shadow(-1.8, -.2, 3.6, .8, .25) + panel(w, -1.8, 0, .2, 3.6, 3.2, '#111829', c.b) + lines(w, -1.4, .28, 2.95, CODE, '#8FA0C4', 4)],
    check: ['檢查的人', (w, c) => w.shadow(-1.8, -.2, 3.6, .8, .25) + panel(w, -1.8, 0, .2, 3.6, 3.2, '#fff', c.g) + lines(w, -1.4, .28, 2.95, CODE, '#AEB5BD', 4) + (() => { const [a, b] = w.P(1, .28, 1.5); return `<circle cx="${a}" cy="${b}" r="21" fill="${AMB}"/><path d="M${a - 10} ${b}l7 8l13 -15" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`; })() + man(w, -.6, 2.4, c.man, 2.4)],
    ai: ['AI', (w, c) => w.shadow(-1.7, -1.7, 3.4, 3.4, .3) + w.box(-1.7, -1.7, 0, 3.4, 3.4, 3.4, c.b) + w.poly([[-1.35, 1.7, .35], [1.35, 1.7, .35], [1.35, 1.7, 3.05], [-1.35, 1.7, 3.05]], '#111829') + w.wallText(0, 1.7, .95, 62, 'AI', '#F6C878') + [.5, 1.05, 1.6, 2.15, 2.7].map((z, i) => w.ln([[1.7, 1.2, z], [1.7, 1.2 - [1.6, 2.3, 1.1, 2, 1.4][i], z]], i % 2 ? '#8FA0C4' : AMB, 4)).join('') + w.poly([[-1.2, -1.2, 3.4], [1.2, -1.2, 3.4], [1.2, 1.2, 3.4], [-1.2, 1.2, 3.4]], Y3[0])],
    phone: ['手機、App', (w, c) => w.shadow(-1, -.2, 2, .7, .25) + panel(w, -1, 0, 0, 2, 3.8, '#111829', c.b) + w.poly([[-.8, .28, .35], [.8, .28, .35], [.8, .28, 3.45], [-.8, .28, 3.45]], '#fff') + w.poly([[-.6, .28, 1.9], [.6, .28, 1.9], [.6, .28, 3.2], [-.6, .28, 3.2]], '#DADEE1') + w.poly([[-.6, .28, .6], [.6, .28, .6], [.6, .28, 1.1], [-.6, .28, 1.1]], AMB)],
    money: ['錢', (w) => [[-.9, 0, 5], [.7, -.5, 8], [.5, 1.3, 3]].map(([x, y, n]) => { let b = ''; for (let i = 0; i < n; i++) { const [a, q] = w.P(x, y, i * .3); b += `<path d="M${a - 24} ${q}v-8h48v8a24 12 0 0 1 -48 0z" fill="${i % 2 ? AMD : AMB}"/><ellipse cx="${a}" cy="${q - 8}" rx="24" ry="12" fill="#F6C878"/>`; } return b; }).join('')],
    chip: ['晶片', (w, c) => { let b = w.shadow(-2, -2, 4, 4, .2); for (let i = 0; i < 6; i++) b += w.box(-1.7 + i * .6, 1.8, .1, .25, .6, .12, Y3) + w.box(1.8, -1.7 + i * .6, .1, .6, .25, .12, Y3); return b + w.box(-1.9, -1.9, 0, 3.8, 3.8, .6, c.b) + w.box(-.95, -.95, .6, 1.9, 1.9, .18, Y3); }],
    box: ['貨品、紙箱', (w) => w.shadow(-1.2, -1.2, 2.4, 2.4, .2) + w.box(-1.2, -1.2, 0, 2.4, 2.4, 2, ['#EBD3A6', '#D3AE72', '#B08B50']) + w.poly([[-.2, -1.2, 2], [.2, -1.2, 2], [.2, 1.2, 2], [-.2, 1.2, 2]], '#F7F8F7') + w.poly([[-.2, 1.2, 2], [.2, 1.2, 2], [.2, 1.2, 1.3], [-.2, 1.2, 1.3]], '#ECEEF0')],
    container: ['貨櫃、出口', (w, c) => [[0, c.b], [1.75, Y3]].map(([z, q]) => { let b = (z ? '' : w.shadow(-2.6, -.8, 5.2, 1.6, .25)) + w.box(-2.6, -.8, z, 5.2, 1.6, 1.65, q); for (let i = 1; i < 10; i++) b += w.ln([[-2.6 + i * .52, .8, z + .15], [-2.6 + i * .52, .8, z + 1.5]], '#000', 1.6, 'opacity=".25"'); return b; }).join('')],
    truck: ['卡車、運送', (w, c) => w.shadow(-2.6, -.8, 5.4, 1.6, .25) + w.box(-2.6, -.8, .5, 3.7, 1.6, 2.1, W3) + w.box(1.25, -.75, .5, 1.3, 1.5, 1.5, c.b) + w.poly([[2.55, -.6, 1.2], [2.55, .6, 1.2], [2.55, .6, 1.8], [2.55, -.6, 1.8]], '#F6C878') + [-1.9, -.9, 1.8].map(x => { const [a, b] = w.P(x, .8, .35); return `<ellipse cx="${a}" cy="${b}" rx="9.5" ry="12" fill="#141C2D"/><ellipse cx="${a}" cy="${b}" rx="4" ry="5" fill="#AEB5BD"/>`; }).join('')],
    power: ['變電站、電力', (w, c) => { let b = w.shadow(-1.7, -1.6, 3.4, 3.2, .16) + w.box(-1.7, -1.6, 0, 3.4, 3.2, .12, W3); [[-1.3, -1.2], [.2, -1.2], [-1.3, .3], [.2, .3]].forEach(([x, y]) => { b += w.box(x, y, .12, 1, .9, .95, c.g); [.25, .7].forEach(k => { b += w.ln([[x + k, y + .45, 1.07], [x + k, y + .45, 1.75]], c.ink, 3) + w.box(x + k - .1, y + .35, 1.7, .2, .2, .2, Y3); }); }); return b; }],
    site: ['施工中', (w, c) => w.shadow(-2.6, -2, 5.2, 4, .16) + w.box(-2.6, -2, 0, 5.2, 4, .12, W3) + w.frame(-2.3, -1.7, 4.4, 3.4, 1.9, 4, 3, '#59637A', 2.6) + w.crane(2.6, -2, 4.2, 1.4, 3.6, c.ink, 1.8)],
    land: ['土地', (w, c) => w.shadow(-2.4, -2, 4.8, 4, .14) + w.box(-2.4, -2, 0, 4.8, 4, .14, ['#E4E0D4', '#C4BFAF', '#A9A494']) + [[-2.2, -1.8], [2.1, -1.8], [2.1, 1.7], [-2.2, 1.7]].map(([x, y]) => w.box(x, y, .14, .16, .16, .8, Y3)).join('') + w.ln([[-2.1, -1.7, .75], [2.2, -1.7, .75], [2.2, 1.8, .75], [-2.1, 1.8, .75], [-2.1, -1.7, .75]], AMD, 2.5, 'stroke-dasharray="8 7"')],
    gate: ['規定、關卡', w => w.poly([[-1.3, -2.4, 0], [1.3, -2.4, 0], [1.3, 2.6, 0], [-1.3, 2.6, 0]], '#E3E6E8') + w.gate(-1.5, .2, 3)],
    paper: ['文件、合約、考卷', (w, c) => w.shadow(-1.3, -.2, 2.6, .7, .2) + panel(w, -1.3, 0, 0, 2.6, 3.4, '#fff', c.g) + lines(w, -1, .28, 2.9, [[0, 1.2], [0, 1.9], [0, 1.7], [0, 1.9], [0, 1.4]], '#AEB5BD', 4)],
  };
  const prop = (name, night) => { if (!PROPS[name]) throw new Error('沒有這個道具：' + name + '，可以用的有 ' + Object.keys(PROPS).join('、')); return PROPS[name][1](world(0, 0, 30), night ? NIGHT : DAY); };
  // 放進指定的框：大小在瀏覽器裡量（supply_art.js 的 render），貼著框的底邊
  const fit = (x, y, w, h, svg, max = 3) => `<g class="fit" data-box="${[x, y, w, h].join(' ')}" data-max="${max}">${svg}</g>`;
  const big = n => n === 'person' ? 2.3 : 3;  // 一個人不要比房子大
  const arrow = (x1, x2, y) => { const d = x2 > x1 ? 1 : -1; return `<path d="M${x1} ${y}H${x2}m${-16 * d} -14l${16 * d} 14l${-16 * d} 14" fill="none" stroke="${AMB}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`; };
  // 道具下面的字：名稱、重點（暖黃）、補充（灰）
  const cap = (x, y, i, hot) => { let q = '', k = y; if (i.name) { q += t(x, k, 46, i.name, hot ? AMD : INK, SE, 'middle'); k += 58; } if (i.value) { q += t(x, k, 42, i.value, AMD, SB, 'middle'); k += 56; } if (i.note) q += t(x, k, 36, i.note, MUT, SR, 'middle'); return q; };
  const capH = l => Math.max(...l.map(i => (i.name ? 58 : 0) + (i.value ? 56 : 0) + (i.note ? 50 : 0))) + 14;
  const need = (p, k, lo, hi) => { const l = p[k]; if (!Array.isArray(l) || l.length < lo || l.length > hi) throw new Error(p.kind + ' 的 ' + k + ' 要 ' + lo + '–' + hi + ' 個'); return l; };
  const cells = (A, l, gap, o = {}) => { const cw = (A.w - gap * (l.length - 1)) / l.length, ch = capH(l), ph = Math.min(A.h - ch, cw * 1.05), y = A.y + (A.h - ch - ph) / 2; return l.map((i, n) => ({ i, x: A.x + n * (cw + gap), cx: A.x + n * (cw + gap) + cw / 2, cw, y, ph, ty: y + ph + 52 + (o.down || 0) })); };

  const KINDS = {
    // 並排：這是什麼、有哪些東西
    row: (p, A) => cells(A, need(p, 'items', 1, 4), 30).map(c => fit(c.x + 8, c.y, c.cw - 16, c.ph, prop(c.i.prop), big(c.i.prop)) + cap(c.cx, c.ty, c.i, c.i.hot)).join(''),
    // 流程：誰先誰後、東西怎麼走
    flow: (p, A) => { const l = cells(A, need(p, 'items', 2, 4), 84); return l.map((c, n) => fit(c.x, c.y, c.cw, c.ph, prop(c.i.prop), big(c.i.prop)) + cap(c.cx, c.ty, c.i, c.i.hot) + (n ? arrow(c.x - 70, c.x - 16, c.y + c.ph * .62) : '')).join(''); },
    // 時間軸
    timeline: (p, A) => { const l = cells(Object.assign({}, A, { h: A.h - 70 }), need(p, 'items', 3, 5), 18, { down: 70 }), y = l[0].y + l[0].ph + 40; return `<path d="M${l[0].cx} ${y}H${l[l.length - 1].cx}" stroke="#C9CED4" stroke-width="8" stroke-linecap="round"/>` + l.map(c => fit(c.x + 4, c.y, c.cw - 8, c.ph, prop(c.i.prop), big(c.i.prop)) + `<circle cx="${c.cx}" cy="${y}" r="13" fill="${c.i.hot ? AMB : INK}"/>` + cap(c.cx, c.ty, c.i, c.i.hot)).join(''); },
    // 衝突：兩邊往中間擠
    conflict: (p, A) => { const l = cells(A, need(p, 'items', 3, 3), 84), y = l[0].y + l[0].ph * .62; return l.map(c => fit(c.x, c.y, c.cw, c.ph, prop(c.i.prop), big(c.i.prop)) + cap(c.cx, c.ty, c.i)).join('') + arrow(l[1].x - 72, l[1].x - 14, y) + arrow(l[2].x - 12, l[2].x - 70, y); },
    // 比例：100 個人裡有幾個；gone＝少掉的那幾個畫成虛線
    share: (p, A) => { const n = p.count; if (!(Number.isInteger(n) && n > 0 && n < 100)) throw new Error('share 的 count 要 1–99 的整數'); const h = A.h - (p.unit ? 90 : 10), dx = 50, dy = Math.min(104, h / 5), y0 = A.y + (h - dy * 5) / 2, k = Math.min(3.1, dy / 32); let b = '';
      for (let i = 0; i < 100; i++) { const on = i < n, w = { P: () => [A.x + 40 + (i % 20) * dx, y0 + (Math.floor(i / 20) + 1) * dy - 8] }; b += man(w, 0, 0, p.gone ? (on ? AMB : INK) : on ? AMB : '#C3C9D0', k, p.gone && on); }
      return b + (p.unit ? t(561, A.y + A.h - 10, 42, p.unit, MUT, SR, 'middle') : ''); },
    // 比高低：柱子高度照數字
    bars: (p, A) => { const l = need(p, 'items', 2, 4), hi = Math.max(...l.map(i => i.n)), cw = A.w / l.length, ch = capH(l.map(i => ({ name: i.name, note: i.note }))), bw = Math.min(150, cw * .5), H = A.h - ch - bw * .58 - 95, base = A.y + A.h - ch; return l.map((i, k) => { const h = H * i.n / hi, x = A.x + cw * (k + .5), q = i.hot ? Y3 : ['#C9CED4', '#A9B0B8', '#8E96A1'], r = bw / 2, d = r * .577; if (!(h > 0)) throw new Error('bars 的數字太小，換別的圖');
      return `<polygon points="${x - r},${base - d} ${x},${base} ${x},${base - h} ${x - r},${base - h - d}" fill="${q[1]}"/><polygon points="${x},${base} ${x + r},${base - d} ${x + r},${base - h - d} ${x},${base - h}" fill="${q[2]}"/><polygon points="${x - r},${base - h - d} ${x},${base - h} ${x + r},${base - h - d} ${x},${base - h - 2 * d}" fill="${q[0]}"/>` + t(x, base - h - 2 * d - 20, 60, i.value, i.hot ? AMD : INK, SB, 'middle') + cap(x, base + 54, { name: i.name, note: i.note }, i.hot); }).join(''); },
    // 倍數：一格是一份，格數就是真的倍數（b 最多 50）
    ratio: (p, A) => { const [a, b] = need(p, 'items', 2, 2), n = b.n; if (!(Number.isInteger(n) && n > 1 && n <= 50)) throw new Error('ratio 的倍數要 2–50 的整數'); const w = world(0, 0, 40), cube = (x, y) => w.box(x + .06, y + .06, 0, .88, .88, .88, Y3), cols = n > 10 ? 10 : Math.ceil(n / (n > 5 ? 2 : 1)); let g = ''; for (let i = 0; i < n; i++) g += cube(i % cols, Math.floor(i / cols)); const ch = capH([a, b]), h = Math.min(A.h - ch, 380), y = A.y + (A.h - ch - h) / 2, k = 1.25;
      return fit(A.x, y, 280, h, cube(0, 0), k) + fit(A.x + 320, y, A.w - 320, h, g, k) + cap(A.x + 140, y + h + 54, a) + cap(A.x + 320 + (A.w - 320) / 2, y + h + 54, b); },
    // 換算：左邊等於右邊幾個（右邊最多 100 個）
    equal: (p, A) => { const [a, b] = need(p, 'items', 2, 2), n = b.n, small = { house: (w, x, y) => w.house(x * 1.55, y * 1.55, .72, { l: '#ECEEF0', r: '#C8CDD2', ro1: AMB, ro2: AMD }), person: (w, x, y) => man(w, x, y, AMB, 1.2), box: (w, x, y) => w.box(x * 1.2, y * 1.2, 0, .9, .9, .9, Y3) }[b.prop]; if (!small || !(n > 1 && n <= 100)) throw new Error('equal 右邊用 house、person、box，2–100 個'); const w = world(0, 0, 26), c = Math.ceil(Math.sqrt(n)); let g = ''; for (let i = 0; i < n; i++) g += small(w, i % c, Math.floor(i / c)); const ch = capH([a, b]), h = Math.min(A.h - ch, 420), y = A.y + (A.h - ch - h) / 2;
      return fit(A.x, y + h * .15, 380, h * .7, prop(a.prop)) + t(A.x + 440, y + h * .6, 96, '=', INK, SE, 'middle') + fit(A.x + 500, y, A.w - 500, h, g) + cap(A.x + 190, y + h + 54, a) + cap(A.x + 500 + (A.w - 500) / 2, y + h + 54, b); },
    // 封面：主角放大，配角在旁邊
    cover: (p, A) => { const s = p.side || [], a = s.length ? A.w * .36 : 0; if (s.length > 3) throw new Error('cover 的 side 最多 3 個'); return s.map((n, i) => fit(A.x + i * a / s.length, A.y + A.h * .42, a / s.length - 10, A.h * .58, prop(n, 1))).join('') + fit(A.x + a + 20, A.y, A.w - a - 20, A.h, prop(p.main, 1)); },
  };
  const page = p => { if (!KINDS[p.kind]) throw new Error('沒有這個版型：' + p.kind + '，可以用的有 ' + Object.keys(KINDS).join('、')); return Object.assign({ night: p.kind === 'cover', layout: A => KINDS[p.kind](p, A) }, p); };
  return { PROPS, KINDS, page };
};
