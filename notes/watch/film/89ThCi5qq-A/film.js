// Meta 蓋 270 億美元的資料中心，自己只占兩成：園區切成五棟（一棟＝兩成）、錢變成硬幣、帳本、時間軸
module.exports = k => {
  const { C, world, SE, SB, SR, cl, seg, out, mix, txt, G, at2, prop, label, bar, coin, arrow, panel, machine, ST, at } = k, Y = C.amber, GR = C.grey, NV = C.navy;
  // 五棟廠房，own(i)＝1 是 Meta 的（黃），0 是別人的（灰）；gap 拉開的距離
  const halls = (w, o = {}) => { const g = o.gap || 0, L = 3.1, tot = 5 * L + 4 * (.35 + g), x0 = -tot / 2; let b = w.shadow(x0 - .6, -4.6, tot + 1.2, 9.2, .3) + w.box(x0 - .6, -4.6, -.25, tot + 1.2, 9.2, .25, C.ground);
    for (let i = 0; i < 5; i++) { const x = x0 + i * (L + .35 + g), a = o.up ? o.up(i) : 1, h = 2.6 * a, t = o.tint ? o.tint(i) : 0; if (a <= .01) continue; b += w.box(x, -4, 0, L, 8, h, NV); const paint = (c, q) => q > 0 ? G(q, w.box(x, -4, 0, L, 8, h, c)) : ''; b += t > 0 ? paint(Y, t) : paint(GR, -t);
      if (a > .9) for (let j = 0; j < 2; j++) b += w.poly([[x + .5 + j * 1.25, 4, .8], [x + 1.2 + j * 1.25, 4, .8], [x + 1.2 + j * 1.25, 4, 1.7], [x + .5 + j * 1.25, 4, 1.7]], t > .5 ? '#FFF4DC' : t < -.5 ? '#5D6479' : Y[0]); }
    return b; };
  const hallAt = (w, i, g = 0) => { const L = 3.1, tot = 5 * L + 4 * (.35 + g); return w.P(-tot / 2 + i * (L + .35 + g) + L / 2, 0, 2.6); };
  const share = (T, t) => i => i === 4 ? seg(T, t + .9, t + 1.6) : -seg(T, t + i * .16, t + .7 + i * .16);
  // 帳本：標題、收進來的錢、債（黃色長條，d＝0–1）
  const book = (x, y, w, name, debt, o = 1, dim = 0) => panel(x, y, w, 400, o) + G(o, txt(x + w / 2, y + 66, 40, C.text, SB, name, 'middle') + `<path d="M${x + 34} ${y + 96}H${x + w - 34}" stroke="#3A466A" stroke-width="2.5"/>` + txt(x + 40, y + 170, 34, C.sub, SR, '自己的錢') + bar(x + 52, x + w - 60, y + 206, GR[1], 24) + txt(x + 40, y + 284, 34, debt > .02 ? Y[0] : C.sub, debt > .02 ? SB : SR, debt > .02 ? '為了園區欠的錢' : '為了園區欠的錢　0') + bar(x + 52, x + 52 + (w - 112) * debt, y + 322, Y[1], 24, 1 - dim));
  // 新公司的關係圖
  const NODES = (T, s) => { const m = at(4, 0), b = at(4, 1), n = at(4, 2), p = at(4, 3), r = at(4, 4); const cx = 540, cy = 800;
    let q = prop('office', 210, 470, 1.15) + txt(210, 640, 42, C.text, SB, 'Meta', 'middle') + G(seg(T, b, b + .6), prop('office', 870, 470, 1.15) + txt(870, 640, 42, C.text, SB, 'Blue Owl', 'middle') + txt(870, 686, 32, C.sub, SR, '投資公司', 'middle'));
    const o = seg(T, n, n + .8); q += arrow(265, 680, 405, 800, seg(T, n - .1, n + .6)) + arrow(800, 712, 675, 800, seg(T, n - .1, n + .6), GR[0]);
    const w = world(cx, 880, 15.5); q += G(o, halls(w, { tint: i => p > T ? 0 : share(T, p)(i) }) + txt(cx, 1050, 42, C.text, SB, '新公司', 'middle') + txt(cx, 1096, 32, C.sub, SR, '園區歸它', 'middle'));
    q += G(seg(T, p + .9, p + 1.5), txt(268, 806, 40, Y[0], SB, '占兩成', 'middle')) + G(seg(T, p + .3, p + .9), txt(832, 806, 40, C.sub, SB, '占八成', 'middle'));
    const z = seg(T, r + .9, r + 1.7); q += G(z, `<path d="M150 700C120 900 200 985 372 985" fill="none" stroke="${Y[1]}" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round"/>` + txt(66, 1010, 38, Y[0], SB, '付租金'));
    for (let j = 0; j < 5; j++) { const u = ((T - r - 1.6 - j * .55) % 2.75) / 2.2; if (T > r + 1.6 + j * .55 && u > 0 && u < 1) { const a = 1 - u, X = a * a * a * 150 + 3 * a * a * u * 120 + 3 * a * u * u * 200 + u * u * u * 372, V = a * a * a * 700 + 3 * a * a * u * 900 + 3 * a * u * u * 985 + u * u * u * 985; q += coin(X, V, 22, Y, Math.min(1, u * 6, (1 - u) * 6)); } }
    return q; };
  const X = y => mix(120, 960, (y - 2025) / 24);
  return {
    src: '示意圖，來源：Meta 新聞稿、2026 年第三季季報、Protos',
    calc: ['16＝2049-2033', '138＝969-831'],
    hot: /八成是別人的|很花錢|不在 Meta 帳上|不租了|保證|風險還是會回來/g,
    head: [['Meta 蓋的資料中心', '八成是別人的'], ['先講資料中心是什麼'], ['可是 AI 很花錢'], ['那自己去借不就好了？'], ['Meta 找人開了一家新公司'], ['這樣債就不在 Meta 帳上'], ['那是誰借錢給它？'], ['萬一 Meta 不租了呢？'], ['所以 Meta 給了一個保證'], ['債在別人的名下', '風險還是會回來']],
    gap: [1.2, .9, 1.3, 1, 1.4, 1.2, 1, 1.5, 1.2, 3.2],
    sets: [
      T => { const w = world(540, 740, mix(31, 33, seg(T, 0, 11))), a = at(0, 1), s = at(0, 4), gp = seg(T, s - .1, s + .9) * .28; return halls(w, { up: i => out((T - a + .3 - i * .22) / 1.3), tint: share(T, s), gap: gp }) + G(seg(T, at(0, 2), at(0, 2) + .6) * (1 - seg(T, s - .4, s)), txt(540, 1130, 46, Y[0], SB, '270 億美元', 'middle')) + label(...hallAt(w, 4, gp), 830, 1120, 'Meta 兩成', seg(T, s + 1.2, s + 1.8), Y[0], 'middle').replace(/y="1106.0"/, 'y="1166"') + label(...hallAt(w, 1, gp), 640, 400, '別人 八成', seg(T, s + .6, s + 1.2), C.text, 'middle'); },
      // 你問 AI，機房裡的電腦在算
      T => { const w = world(650, 760, 33), r = at(1, 1), q = at(1, 2), z = at(1, 3), A = 5.2; let b = w.shadow(-A, -A, 2 * A, 2 * A, .3) + w.box(-A, -A, -.3, 2 * A, 2 * A, .3, C.ground) + w.poly([[-A, -A, 0], [A, -A, 0], [A, -A, 4], [-A, -A, 4]], '#4A5880') + w.poly([[-A, -A, 0], [-A, A, 0], [-A, A, 4], [-A, -A, 4]], '#323E60');
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const u = out((T - r - (i + j) * .13) / 1), x = -4.3 + i * 2.4, y = -4.3 + j * 2.4, on = seg(T, z - .3 + ((i * 3 + j * 5) % 7) * .14, z + .3 + ((i * 3 + j * 5) % 7) * .14); if (T > r + (i + j) * .13) b += G(cl(u * 3), machine(w, x, y, 6 * (1 - u), GR, 1.6)) + G(on, machine(w, x, y, 0, Y, 1.6)); }
        b += label(...w.P(-5, 2, 4), 330, 470, '一整間都是電腦', seg(T, r + 1.2, r + 1.8), C.text, 'middle') + G(seg(T, q - .3, q + .4), prop('phone', 170, 960, 1.7) + txt(170, 1110, 38, C.text, SB, '你', 'middle'));
        const g1 = seg(T, q + .5, q + 1.5), g2 = seg(T, z + 1.1, z + 2.1); if (g1 > 0) b += G(1 - seg(T, q + 1.4, q + 1.7), at2(mix(200, 520, g1), mix(880, 780, g1) - Math.sin(g1 * 3.14) * 60, 1, '<rect x="-66" y="-36" width="132" height="72" rx="20" fill="#F7F8F7"/>' + txt(0, 14, 36, '#1C263D', SB, '問題', 'middle')));
        if (g2 > 0) b += at2(mix(520, 215, g2), mix(780, 850, g2) - Math.sin(g2 * 3.14) * 60, 1, `<rect x="-66" y="-36" width="132" height="72" rx="20" fill="${Y[0]}"/>` + txt(0, 14, 36, '#1C263D', SB, '答案', 'middle')); return b; },
      // 14 枚硬幣＝969 億，12 枚拿去蓋（831 億），剩 2 枚（138 億），園區要 270 億＝4 個空格
      T => { const a = at(2, 1), i0 = at(2, 2), s = at(2, 3), l = at(2, 4), n0 = at(2, 5), L = 1 - seg(T, l - .1, l + .3), R = 1 - seg(T, n0 - .3, n0 + .2), px = 270; let b = prop('office', px, 430, 1.1) + txt(px + 90, 440, 40, C.text, SB, 'Meta') + G(seg(T, a, a + .5) * L, txt(px, 1070, 34, C.sub, SR, '今年前三季，本業收進', 'middle')) + G(seg(T, i0 + .6, i0 + 1.2) * L, txt(px, 1126, 46, C.text, SB, '969 億美元', 'middle')), fly = '';
        b += G(seg(T, s, s + .6), prop('dc', 800, 560, 1.25)) + G(seg(T, s, s + .6) * R, txt(800, 1070, 34, C.sub, SR, '買設備、蓋廠房', 'middle')) + G(seg(T, s + 1.6, s + 2.2) * R, txt(800, 1126, 46, C.text, SB, '用掉 831 億', 'middle'))
          + G(seg(T, l + .2, l + .8), txt(px, 1070, 34, C.sub, SR, '剩下', 'middle') + txt(px, 1126, 46, C.text, SB, '138 億美元', 'middle')) + G(seg(T, n0 + .2, n0 + .8), txt(800, 1070, 34, C.sub, SR, '光這座園區，就要', 'middle') + txt(800, 1126, 46, Y[0], SB, '270 億美元', 'middle'));
        for (let j = 0; j < 4; j++) b += G(seg(T, n0 + .3 + j * .18, n0 + .8 + j * .18), `<ellipse cx="${738 + (j % 2) * 124}" cy="${960 - (j >> 1) * 62}" rx="54" ry="27" fill="none" stroke="${Y[0]}" stroke-width="3" stroke-dasharray="9 8"/>`);
        for (let n = 0; n < 14; n++) { const u = out((T - a - .2 - n * .1) / .8), col = n % 2, row = n >> 1, x = px - 62 + col * 124, y = 960 - row * 42, m = n >= 2 ? seg(T, s + .5 + (13 - n) * .13, s + 1.4 + (13 - n) * .13) : 0, c2 = (13 - n) % 2, r2 = (13 - n) >> 1; if (T < a + .2 + n * .1) continue; const piece = coin(mix(x, 738 + c2 * 124, m), mix(y - (1 - u) * 160, 960 - r2 * 42, m) - Math.sin(m * 3.14) * 130, 56, Y, cl(u * 3)); if (m > 0) fly = m < 1 ? piece + fly : fly + piece; else b += piece; }
        return b + G(R, fly); },
      // 自己借：債記在自己的帳上
      T => { const b1 = at(3, 1), d = at(3, 2), e = at(3, 3), g = seg(T, d + .1, e + 1.3); let b = book(90, 420, 480, 'Meta 的帳', g); for (let j = 0; j < 5; j++) { const u = seg(T, b1 + .5 + j * .28, b1 + 1.6 + j * .28); if (T > b1 + .5 + j * .28 && u < 1) b += coin(mix(800, 480, u), mix(620, 745, u) - Math.sin(u * 3.14) * 90, 40, Y, Math.min(1, u * 5, (1 - u) * 5)); }
        return b + G(seg(T, b1, b1 + .6), prop('people', 850, 590, 1.5) + txt(850, 760, 40, C.sub, SB, '借錢的人', 'middle')) + G(seg(T, e + .5, e + 1.1), txt(330, 900, 44, Y[0], SB, '一下子多出一大筆', 'middle')); },
      T => NODES(T),
      // 債從 Meta 的帳移到新公司的帳
      T => { const m = at(5, 0), z = at(5, 2), u = seg(T, z - .6, z + 1.1), L = 66, R = 566, w = 448, dx = mix(0, R - L, u); let b = book(L, 470, w, 'Meta 的帳', 0) + book(R, 470, w, '新公司的帳', u > .98 ? 1 : 0).replace('為了園區欠的錢　0', '為了園區欠的錢'); b += G(u > .98 ? 0 : 1, G(seg(T, m, m + .6), bar(L + 52 + dx, L + w - 60 + dx, 792 - Math.sin(u * 3.14) * 150, Y[1], 24)));
        return b.replace('為了園區欠的錢　0', u > .5 ? '為了園區欠的錢　0' : '為了園區欠的錢') + G(seg(T, z + 1.2, z + 1.8), txt(L + w / 2, 940, 40, C.text, SB, '看起來輕很多', 'middle') + txt(R + w / 2, 940, 40, Y[0], SB, '借的錢在這裡', 'middle')); },
      // 債券
      T => { const a = at(6, 1), s = at(6, 2), p = at(6, 3), q = at(6, 4), w = world(235, 620, 13.5); let b = halls(w) + txt(235, 770, 42, C.text, SB, '新公司', 'middle') + G(seg(T, a + 1, a + 1.6), txt(235, 826, 38, Y[0], SB, '借 273 億美元', 'middle')); const o = seg(T, p - .2, p + .5); b += G(o, prop('people', 875, 600, 1.5) + txt(845, 770, 42, C.text, SB, '借錢給它的人', 'middle')) + G(seg(T, q, q + .6), txt(845, 826, 36, C.sub, SR, '保險公司、退休基金', 'middle'));
        const pk = seg(T, a, a + .8), mv = seg(T, p + .3, p + 1.5), x = mix(545, 668, mv), y = 560 - Math.sin(mv * 3.14) * 40; b += G(pk, at2(x, y, mix(1.7, 1, mv), PAPER()));
        b += G(seg(T, s, s + .5), txt(540, 960, 40, C.text, SB, '債券，就是借據', 'middle')) + G(seg(T, s + 1.2, s + 1.8), txt(540, 1020, 38, C.sub, SR, '先拿錢，到期再還', 'middle'));
        for (let j = 0; j < 6; j++) { const u = seg(T, p + 1.3 + j * .25, p + 2.7 + j * .25); if (u > 0 && u < 1) b += coin(mix(740, 330, u), 715 - Math.sin(u * 3.14) * 30, 32, Y, Math.min(1, u * 5, (1 - u) * 5)); } return b; },
      // 時間軸
      T => { const a = at(7, 1), l = at(7, 2), f = at(7, 3), z = at(7, 4), q = at(7, 5), y1 = 560, y2 = 780; let b = ''; [2025, 2029, 2033, 2049].forEach((y, i) => { const t = [a - .6, l + .6, z, a + .8][i], o = seg(T, t, t + .6); b += G(o, `<path d="M${n(X(y))} 480V900" stroke="#3A466A" stroke-width="2.5" stroke-dasharray="8 9"/>` + txt(X(y), 950, 38, y === 2033 ? Y[0] : C.sub, SB, y, 'middle')); });
        b += G(seg(T, a - .6, a), txt(120, y1 - 46, 40, C.text, SB, '借的錢')) + bar(X(2025), mix(X(2025), X(2049), seg(T, a, a + 1.8)), y1, GR[0], 34) + G(seg(T, a + 1.4, a + 2), txt(960, y1 - 46, 36, C.sub, SR, '2049 年才到期', 'end'));
        b += G(seg(T, l - .1, l + .5), txt(X(2029) - 16, y2 - 46, 40, Y[0], SB, 'Meta 的租約')) + bar(X(2029), mix(X(2029), X(2033), seg(T, l + .9, f + .8)), y2, Y[1], 34, T > l + .9 ? 1 : 0) + G(seg(T, f + .4, f + 1), txt(X(2031), y2 + 62, 36, Y[0], SB, '4 年', 'middle'));
        const g = seg(T, q, q + 1.2); b += G(seg(T, q, q + .5), `<path d="M${n(X(2033) + 46)} ${y2}H${n(mix(X(2033) + 46, X(2049), g))}" stroke="#8A93A8" stroke-width="34" stroke-linecap="round" stroke-dasharray="1 46" opacity=".8"/>` + txt(X(2041), y2 + 62, 40, C.text, SB, '後面 16 年，誰付租金？', 'middle')); return b; },
      // 保證：園區跌價，差額由 Meta 補
      T => { const a = at(8, 1), d = at(8, 2), m = at(8, 3), x = at(8, 4), z = at(8, 5), drop = .4 * seg(T, a + 1.1, a + 2.4), fill = seg(T, d + .9, d + 2.1), B = 930, Hh = 470, hx = 320, w = 210; const h = Hh * (1 - drop);
        let b = `<rect x="${hx - w / 2}" y="${B - Hh}" width="${w}" height="${Hh}" rx="14" fill="none" stroke="#8A93A8" stroke-width="3" stroke-dasharray="10 9"/><rect x="${hx - w / 2}" y="${n(B - h)}" width="${w}" height="${n(h)}" rx="14" fill="${GR[1]}"/>` + G(fill, `<rect x="${hx - w / 2}" y="${n(B - h - (Hh - h) * fill)}" width="${w}" height="${n((Hh - h) * fill)}" rx="14" fill="${Y[1]}"/>`);
        b += txt(hx, B + 56, 38, C.text, SB, '園區的價值', 'middle') + G(seg(T, a + 1.6, a + 2.2) * (1 - seg(T, d + .6, d + 1)), txt(hx + w / 2 + 40, B - Hh + 100, 40, C.text, SB, '跌價了')) + G(seg(T, d + 1.2, d + 1.8), txt(hx + w / 2 + 40, B - Hh + 86, 42, Y[0], SB, '這段由 Meta 補') + txt(hx + w / 2 + 40, B - Hh + 136, 32, C.sub, SR, '要符合某些條件'));
        b += G(seg(T, m, m + .5), txt(hx + w / 2 + 40, 700, 36, C.sub, SR, '加上德州另一座')) + G(seg(T, x, x + .6), txt(hx + w / 2 + 40, 766, 50, Y[0], SB, '最多 415 億美元')) + G(seg(T, z, z + .6), txt(hx + w / 2 + 40, 860, 34, C.sub, SR, 'Meta：目前看起來') + txt(hx + w / 2 + 40, 906, 34, C.sub, SR, '不太可能要付')); return b; },
      // 結論：債在新公司，保證把它牽回 Meta
      T => { const d = at(9, 1), r = at(9, 2), e = at(9, 4), L = 66, R = 566, w = 448, g = seg(T, r, r + 1.4); let b = book(L, 400, w, 'Meta 的帳', 0).replace('為了園區欠的錢　0', '為了園區欠的錢') + book(R, 400, w, '新公司的帳', 1);
        b += G(seg(T, d, d + .6), txt(R + w / 2, 870, 40, C.sub, SB, '債在這裡', 'middle')); if (g > 0) { const x1 = R + w / 2, x0 = L + w / 2, p = []; for (let i = 0; i <= 40 * g; i++) { const u = i / 40, a = 1 - u; p.push(n(a * a * x1 + 2 * a * u * 540 + u * u * x0) + ' ' + n(a * a * 900 + 2 * a * u * 1110 + u * u * 915)); } b += `<path d="M${p.join('L')}" fill="none" stroke="${Y[1]}" stroke-width="7" stroke-linecap="round" stroke-dasharray="3 15"/>`; }
        b += G(seg(T, r + .9, r + 1.5), txt(L + w / 2, 870 - 0, 42, Y[0], SB, '風險回到這裡', 'middle')).replace('y="870.0" font-size="42"', 'y="880" font-size="42"') + G(seg(T, e + .3, e + 1), txt(540, 1090, 46, Y[0], SB, '看它替誰做了保證', 'middle')); return b; },
    ],
    sfx: at => { const L = [], i5 = [0, 1, 2, 3, 4], add = (...a) => L.push(a);
      i5.forEach(i => add('thud', at(0, 1) + .5 + i * .22, .8, -.5 + i * .25)); i5.forEach(i => add('note', at(0, 4) + .3 + i * .16 + (i === 4 ? .4 : 0), 1, -.5 + i * .25, i)); add('swish', at(0, 4) - .1, 1, 0, 1);
      for (let i = 0; i < 7; i++) add('thud', at(1, 1) + .5 + i * .13, .5, -.3 + i * .1); add('swish', at(1, 2) + .5, 1, -.3, 1); for (let i = 0; i < 8; i++) add('tick', at(1, 3) + i * .13, 1, -.4 + i * .1, i); add('chord', at(1, 3) + 1.9, .8, 0, [277.2, 415.3, 554.4]);
      for (let i = 0; i < 14; i++) add('tick', at(2, 1) + .5 + i * .1, .9, -.4, i % 8); for (let i = 0; i < 12; i++) add('tick', at(2, 3) + 1.3 + i * .13, 1, .4, 11 - i);
      i5.forEach(i => add('tick', at(3, 1) + 1.4 + i * .28, 1, .3, i * 2)); add('rumble', at(3, 2), .6, 0, 2.4); add('thud', at(3, 3) + 1.2, 1);
      add('note', at(4, 1) + .2, 1, .5, 2); add('swish', at(4, 2), 1, 0, .8); add('thud', at(4, 2) + .6, .9); i5.forEach(i => add('note', at(4, 3) + .3 + i * .16 + (i === 4 ? .4 : 0), .9, -.3 + i * .15, i)); for (let i = 0; i < 4; i++) add('tick', at(4, 4) + 1.7 + i * .55, 1, -.4, 4 + i);
      add('swish', at(5, 2) - .5, 1.4, 0, 1.6); add('thud', at(5, 2) + 1.1, .9, .4); add('chord', at(5, 2) + 1.3, .7, .3, [220, 277.2, 329.6]);
      add('swish', at(6, 1), .8, 0, .7); add('swish', at(6, 3) + .3, 1, .3, 1.2); for (let i = 0; i < 6; i++) add('tick', at(6, 3) + 2.5 + i * .25, 1, -.3, i);
      add('rumble', at(7, 1), .4, 0, 1.9); add('note', at(7, 3) + .8, 1, -.2, 3); add('note', at(7, 4) + .2, 1, 0, 1); for (let i = 0; i < 8; i++) add('tick', at(7, 5) + i * .15, 1, i * .1, 8 - i);
      add('swish', at(8, 1) + 1.1, 1.3, -.3, 1.3); add('thud', at(8, 1) + 2.4, 1, -.3); add('chord', at(8, 2) + 1.9, .8, -.2, [220, 277.2, 329.6]); add('note', at(8, 4) + .2, 1.1, .2, 5);
      add('swish', at(9, 2), 1.2, 0, 1.4); add('thud', at(9, 2) + 1.4, .9, -.4); add('chord', at(9, 4) + .5, 1, 0, [220, 329.6, 440]); return L; },
  };
  function n(x) { return (+x).toFixed(1); }
  function PAPER() { return `<rect x="-78" y="-100" width="156" height="200" rx="12" fill="#F7F8F7"/>` + txt(0, -48, 38, '#1C263D', SE, '債券', 'middle') + [0, 1, 2].map(i => `<path d="M-50 ${-14 + i * 28}H${i === 2 ? 10 : 50}" stroke="#B4BBC8" stroke-width="7" stroke-linecap="round"/>`).join('') + `<circle cx="42" cy="66" r="19" fill="${Y[1]}"/>`; }
};
