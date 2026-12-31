// 法國和荷蘭搬走紐約的黃金，大多是賣掉再到歐洲買回來：金條會變灰換成硬幣、在另一邊重新疊起來；兩條時間軸比快慢；倫敦的規格、名單、排隊
module.exports = k => {
  const { C, SE, SB, SR, cl, seg, out, mix, txt, G, at2, prop, label, bar, coin, arrow, panel, at } = k, Y = C.amber, GR = C.grey;
  const n = x => (+x).toFixed(1);
  // 一根金條（正面梯形加上面），x、y 是底邊中心，s 是大小，c 是顏色
  const gb = (x, y, s, c = Y, o = 1) => G(o, `<path d="M${n(x - 60 * s)} ${n(y)}L${n(x + 60 * s)} ${n(y)}L${n(x + 47 * s)} ${n(y - 30 * s)}L${n(x - 47 * s)} ${n(y - 30 * s)}Z" fill="${c[1]}"/><path d="M${n(x - 47 * s)} ${n(y - 30 * s)}L${n(x + 47 * s)} ${n(y - 30 * s)}L${n(x + 39 * s)} ${n(y - 42 * s)}L${n(x - 39 * s)} ${n(y - 42 * s)}Z" fill="${c[0]}"/>`);
  // 金條疊成金字塔：rows＝每一層幾根，由下往上；f(i) 回傳 {o, c, dx, dy}
  const pile = (cx, by, s, rows, f) => { let b = '', i = 0; rows.forEach((m, r) => { for (let j = 0; j < m; j++, i++) { const q = f(i) || {}; const x = cx + (j - (m - 1) / 2) * 124 * s + (q.dx || 0), y = by - r * 44 * s + (q.dy || 0); b += gb(x, y, s, q.c || Y, q.o == null ? 1 : q.o); } }); return b; };
  // 灰色金條：慢慢從黃變灰
  const fade = (u) => u <= 0 ? Y : u >= 1 ? GR : null;
  const ROWS = [4, 3, 2];
  const quote = (y, line, who, o) => G(o, panel(90, y, 900, 190, 1) + txt(540, y + 86, 44, Y[0], SE, line, 'middle') + txt(540, y + 148, 32, C.sub, SR, who, 'middle'));
  return {
    src: '示意圖，來源：法國央行、荷蘭央行、LBMA、德國央行',
    calc: [],
    hot: /卻沒有運回來|不合格|合格交割|要先進名單|塞車|隨時能賣/g,
    head: [['法國的黃金在紐約', '卻沒有運回來'], ['先講央行是什麼'], ['法國說：舊金條不合格'], ['倫敦只收合格交割'], ['重鑄的精煉廠', '要先進名單'], ['用運的要多久？'], ['運的路上還會塞車'], ['荷蘭也這樣搬'], ['為什麼一定要在倫敦？'], ['央行買的其實是', '隨時能賣']],
    gap: [1.3, 1, 1.1, 1.1, 1.1, 1.4, 1.2, 1.1, 1.2, 3.2],
    sets: [
      // 紐約的金條變灰、換成硬幣，歐洲疊起一樣多
      T => { const a1 = at(0, 1), a2 = at(0, 2), a3 = at(0, 3), a4 = at(0, 4), a5 = at(0, 5);
        let b = panel(70, 440, 380, 600) + txt(260, 510, 44, C.text, SB, '紐約', 'middle') + G(seg(T, a2 - .4, a2 + .2), panel(630, 440, 380, 600) + txt(820, 510, 44, C.text, SB, '歐洲', 'middle'));
        b += pile(260, 860, .72, ROWS, i => { const g = seg(T, a1 - .2 + i * .1, a1 + .3 + i * .1), u = seg(T, a3 + .2 + i * .1, a3 + .8 + i * .1), v = seg(T, a3 + 1 + i * .08, a3 + 1.5 + i * .08); return { o: out(g) * (1 - v), dy: (1 - out(g)) * -60, c: u > .5 ? GR : Y }; });
        b += G(seg(T, a1 + .6, a1 + 1.2) * (1 - seg(T, a3 + 1, a3 + 1.5)), txt(260, 950, 46, Y[0], SB, '129 噸', 'middle'));
        // 飛機的路線：畫出來，賣掉的時候變灰、淡掉
        const p = seg(T, a2 + .2, a2 + 1.8), dim = seg(T, a3 - .2, a3 + .4); if (p > 0) { const pts = []; for (let i = 0; i <= 40 * p; i++) { const u = i / 40, v = 1 - u; pts.push(n(v * v * 330 + 2 * v * u * 540 + u * u * 750) + ' ' + n(v * v * 560 + 2 * v * u * 330 + u * u * 560)); } b += `<path d="M${pts.join('L')}" fill="none" stroke="${dim > .5 ? GR[1] : Y[1]}" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round" opacity="${n(1 - dim * .65)}"/>`; }
        b += G(seg(T, a2 + 1, a2 + 1.6) * (1 - dim * .65), txt(540, 400, 40, dim > .5 ? C.sub : Y[0], SB, '叫飛機載回來？', 'middle'));
        // 賣掉：硬幣冒出來
        for (let j = 0; j < 5; j++) { const u = seg(T, a3 + 1.1 + j * .15, a3 + 1.7 + j * .15); b += coin(200 + j * 30, 900 - j * 34 - (1 - out(u)) * 40, 40, Y, out(u)); }
        b += G(seg(T, a3 + 1.4, a3 + 2), txt(260, 1000, 40, Y[0], SB, '賣掉', 'middle'));
        // 歐洲買回一樣多
        b += pile(820, 860, .72, ROWS, i => { const g = seg(T, a4 + .3 + i * .14, a4 + .9 + i * .14); return { o: out(g), dy: (1 - out(g)) * -80 }; });
        b += G(seg(T, a4 + 1.6, a4 + 2.2), txt(820, 950, 46, Y[0], SB, '買回一樣多', 'middle'));
        b += G(seg(T, a5, a5 + .6), txt(540, 1130, 44, C.text, SB, '為什麼不直接運？', 'middle')); return b; },
      // 央行：20 根金條，一根是紐約那批（一根代表 5%）
      T => { const a1 = at(1, 1), a2 = at(1, 2), a3 = at(1, 3);
        let b = prop('city', 250, 560, 1.4) + txt(250, 740, 46, C.text, SB, '央行', 'middle') + G(seg(T, a1, a1 + .6), txt(250, 800, 34, C.sub, SR, '管一個國家', 'middle') + txt(250, 846, 34, C.sub, SR, '錢的銀行', 'middle'));
        for (let i = 0; i < 20; i++) { const r = Math.floor(i / 4), c = i % 4, g = seg(T, a2 - .3 + i * .07, a2 + .3 + i * .07), lone = i === 19, dimk = seg(T, a3, a3 + .8), col = lone ? Y : dimk > .5 ? GR : Y; b += gb(560 + c * 125, 520 + r * 92 + (1 - out(g)) * -40, .92, col, out(g) * (lone ? 1 : 1 - dimk * .35)); }
        b += G(seg(T, a2 + 1.4, a2 + 2), txt(250, 960, 44, C.text, SB, '法國：2,437 噸', 'middle'));
        b += label(935, 900, 960, 1040, '紐約那批 約 5%', seg(T, a3 + .6, a3 + 1.2), Y[0], 'end') + G(seg(T, a3 + 1.2, a3 + 1.8), txt(66, 1160, 28, C.sub, SR, '一根代表 5%'));
        return b; },
      // 舊金條：要繞遠路去重鑄，不如直接賣掉
      T => { const a0 = at(2, 0), a1 = at(2, 1), a2 = at(2, 2), a3 = at(2, 3), a4 = at(2, 4), sell = seg(T, a4, a4 + .8);
        let b = gb(230, 640, 2, [GR[0], GR[1]]) + txt(230, 720, 40, C.text, SB, '舊的美國金條', 'middle');
        b += G(seg(T, a1, a1 + .5), at2(230, 520, 1, `<rect x="-120" y="-38" width="240" height="68" rx="12" fill="none" stroke="${Y[0]}" stroke-width="4"/>` + txt(0, 12, 36, Y[0], SB, '純度不符合', 'middle')));
        b += G(seg(T, a2, a2 + .6), prop('factory', 850, 560, 1.25) + txt(850, 720, 40, C.text, SB, '精煉廠', 'middle') + txt(850, 770, 32, C.sub, SR, '熔掉再鑄', 'middle'));
        const p = seg(T, a3 - .3, a3 + 2); if (p > 0) { const pts = []; for (let i = 0; i <= 80 * p; i++) { const u = i / 80; pts.push(n(mix(330, 760, u)) + ' ' + n(600 + Math.sin(u * Math.PI * 3) * 110 * (1 - Math.abs(u - .5)))); } b += `<path d="M${pts.join('L')}" fill="none" stroke="${GR[1]}" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round" opacity="${n(1 - sell * .6)}"/>`; }
        b += G(seg(T, a3 + .6, a3 + 1.2) * (1 - sell * .6), txt(545, 860, 38, C.sub, SB, '又長又有風險', 'middle'));
        b += arrow(230, 760, 440, 960, seg(T, a4 + .1, a4 + .9)); for (let j = 0; j < 3; j++) b += coin(500 + j * 34, 1010 - j * 26, 40, Y, seg(T, a4 + .7 + j * .15, a4 + 1.1 + j * .15));
        b += G(seg(T, a4 + 1, a4 + 1.6), txt(640, 1000, 46, Y[0], SB, '直接賣掉')); return b; },
      // 合格交割的金條：規格標出來，不合格的被退回
      T => { const a1 = at(3, 1), a2 = at(3, 2), a3 = at(3, 3), a4 = at(3, 4);
        let b = G(seg(T, at(3, 0), at(3, 0) + .6), prop('city', 330, 480, 1.1) + txt(500, 460, 40, C.text, SB, '倫敦') + G(seg(T, a1, a1 + .6), txt(500, 512, 32, C.sub, SR, '全世界最大的黃金批發市場')));
        const g = out(seg(T, a2 - .2, a2 + .8)); b += gb(540, 840 + (1 - g) * 40, 3, Y, g) + G(seg(T, a2 + .6, a2 + 1.2), txt(540, 930, 46, Y[0], SB, '合格交割', 'middle'));
        b += label(560, 730, 760, 640, '純度至少 99.5%', seg(T, a3 + .3, a3 + .9), C.text);
        const r = seg(T, a4 + .1, a4 + 3.2), x = r < .35 ? mix(1150, 820, out(r / .35)) : mix(820, 1150, seg(r, .65, 1)); if (r > 0 && r < 1) b += gb(x, 1080, 1, GR);
        b += G(seg(T, a4 + .6, a4 + 1.1), arrow(780, 1110, 1000, 1110, seg(T, a4 + .8, a4 + 1.6), GR[0]) + txt(560, 1110, 38, C.sub, SB, '不合格，退回', 'middle')); return b; },
      // 精煉廠的名單：新廠要審半年；三分之一在瑞士
      T => { const a1 = at(4, 1), a2 = at(4, 2), a3 = at(4, 3), a4 = at(4, 4);
        let b = prop('factory', 270, 520, 1.15) + txt(270, 670, 40, C.text, SB, '精煉廠', 'middle') + G(seg(T, a1, a1 + .6), txt(270, 718, 32, C.sub, SR, '熔掉、重新鑄造', 'middle'));
        b += G(seg(T, a2, a2 + .6), panel(600, 400, 380, 360) + txt(790, 460, 38, C.text, SB, '倫敦的名單', 'middle') + [0, 1, 2, 3].map(i => bar(650, 930 - (i % 2) * 60, 530 + i * 56, GR[2], 14)).join(''));
        b += G(seg(T, a2 + .4, a2 + 1), arrow(400, 560, 580, 560, seg(T, a2 + .6, a2 + 1.4)));
        const w = seg(T, a3 + .2, a3 + 3.2); b += G(seg(T, a3, a3 + .5), bar(130, 950, 850, '#2B3855', 26) + bar(130, mix(130, 950, w), 850, Y[1], 26) + txt(130, 810, 36, C.sub, SR, '文件齊全以後') + txt(950, 920, 40, Y[0], SB, '平均審半年', 'end'));
        const p = seg(T, a4, a4 + 1), A = p * 120 * Math.PI / 180, cx = 220, cy = 1060, R = 72; b += G(p > 0 ? 1 : 0, `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#2B3855"/>` + (p > 0 ? `<path d="M${cx} ${cy}L${cx} ${cy - R}A${R} ${R} 0 0 1 ${n(cx + R * Math.sin(A))} ${n(cy - R * Math.cos(A))}Z" fill="${Y[1]}"/>` : ''));
        b += G(seg(T, a4 + .6, a4 + 1.2), txt(330, 1050, 40, C.text, SB, '全世界的精煉，') + txt(330, 1100, 40, Y[0], SB, '約三分之一在瑞士')); return b; },
      // 兩條時間軸：德國運了四年多，法國賣掉買回約七個月，同一個速度跑
      T => { const a2 = at(5, 2), a3 = at(5, 3), a4 = at(5, 4), a5 = at(5, 5), X = yr => 140 + yr / 5 * 800, sp = 1.1;
        let b = '';
        for (let y = 0; y <= 5; y++) b += G(seg(T, at(5, 1) - .5, at(5, 1)), `<path d="M${n(X(y))} 470V1020" stroke="#2B3855" stroke-width="2.5" stroke-dasharray="8 9"/>` + txt(X(y), 1066, 32, C.sub, SR, y ? y + ' 年' : '0', 'middle'));
        const g = cl((T - a2 - .4) / sp / 4.5) * 4.5; b += G(seg(T, at(5, 1), at(5, 1) + .6), txt(140, 540, 40, C.text, SB, '德國：用運的，674 噸')) + bar(X(0), X(g), 610, GR[0], 34) + (g > 0 && g < 4.5 ? prop('truck', X(g) + 40, 590, .55) : '');
        b += G(seg(T, a3 + .8, a3 + 1.4), txt(X(4.5), 690, 40, C.text, SB, '四年多', 'end'));
        const f = cl((T - a4 - .4) / sp / .58) * .58; b += G(seg(T, a4, a4 + .6), txt(140, 840, 40, Y[0], SB, '法國：賣掉再買回，129 噸')) + bar(X(0), X(f), 910, Y[1], 34, T > a4 + .4 ? 1 : 0);
        b += G(seg(T, a5, a5 + .6), txt(X(.58) + 30, 924, 40, Y[0], SB, '約 7 個月')); return b; },
      // 倫敦 → 瑞士重鑄 → 紐約；排隊從幾天變成 4 週
      T => { const a1 = at(6, 1), a2 = at(6, 2), a3 = at(6, 3), a4 = at(6, 4), xs = [180, 540, 900], yy = 600;
        let b = xs.map((x, i) => G(seg(T, at(6, 0) + i * .25, at(6, 0) + .6 + i * .25), `<circle cx="${x}" cy="${yy}" r="12" fill="${C.sub}"/>` + txt(x, yy + 70, 40, C.text, SB, ['倫敦', '瑞士', '紐約'][i], 'middle'))).join('');
        b += bar(xs[0], mix(xs[0], xs[2], seg(T, a2, a3 + 1.5)), yy, '#3A466A', 8);
        const m1 = seg(T, a2 + .3, a2 + 1.6), m2 = seg(T, a3 + 1.4, a3 + 2.6);
        if (m1 < 1) b += gb(mix(xs[0], xs[1], m1), yy - 40 - Math.sin(m1 * Math.PI) * 50, 1, Y, seg(T, a1 + .4, a1 + 1));
        b += G(seg(T, a3, a3 + .5), prop('factory', xs[1], yy - 150, .8));
        if (m1 >= 1) for (let j = 0; j < 3; j++) b += gb(mix(xs[1], xs[2], m2) + (j - 1) * 50, yy - 40 - Math.sin(m2 * Math.PI) * 50, .38, Y);
        b += G(seg(T, a3 + .6, a3 + 1.2), txt(xs[1], yy + 118, 32, Y[0], SB, '熔掉，鑄成 1 公斤', 'middle'));
        const q = seg(T, a4 + .4, a4 + 2); b += G(seg(T, a4, a4 + .5), txt(140, 860, 34, C.sub, SR, '在倫敦提黃金，平常') + bar(140, 260, 910, GR[1], 26) + txt(290, 922, 36, C.sub, SB, '幾天到一週') + txt(140, 1000, 34, C.text, SR, '2025 年 1 月底，最少') + bar(140, mix(140, 860, q), 1050, Y[1], 26) + G(seg(T, a4 + 1.6, a4 + 2.2), txt(890, 1062, 40, Y[0], SB, '4 週')));
        return b; },
      // 荷蘭：九根金條，六根在紐約賣、倫敦買，三根真的搬過去（示意）
      T => { const a1 = at(7, 1), a2 = at(7, 2), a3 = at(7, 3), a4 = at(7, 4);
        let b = panel(70, 400, 380, 500) + txt(260, 466, 40, C.text, SB, '美國、加拿大', 'middle') + G(seg(T, a1, a1 + .6), panel(630, 400, 380, 500) + txt(820, 466, 40, C.text, SB, '倫敦', 'middle'));
        b += pile(260, 760, .72, ROWS, i => { const sell = i < 6, u = sell ? seg(T, a2 + .2 + i * .12, a2 + .7 + i * .12) : seg(T, a2 + 1.4 + (i - 6) * .3, a2 + 2.6 + (i - 6) * .3); return sell ? { o: 1 - u, c: u > .3 ? GR : Y } : { dx: out(u) * 560, dy: -Math.sin(u * Math.PI) * 70 }; });
        b += pile(820, 760, .72, ROWS, i => i < 6 ? { o: out(seg(T, a2 + .9 + i * .12, a2 + 1.4 + i * .12)) } : { o: 0 });
        b += G(seg(T, a1 + .8, a1 + 1.4) * (1 - seg(T, a2, a2 + .4)), txt(540, 950, 40, Y[0], SB, '約 86 噸', 'middle'));
        b += G(seg(T, a2 + 1.4, a2 + 2), txt(540, 950, 38, Y[0], SB, '59 噸：紐約賣、倫敦買', 'middle'));
        b += quote(985, '「我們的黃金更容易交易了」', '荷蘭央行總裁 Olaf Sleijpen', seg(T, a3 + .2, a4 + .2)); return b; },
      // 倫敦：總裁的話，100 個央行裡 57 個
      T => { const a1 = at(8, 1), a4 = at(8, 4), a5 = at(8, 5);
        let b = prop('city', 230, 500, 1.2) + txt(230, 650, 38, C.text, SB, '英格蘭銀行', 'middle');
        b += G(seg(T, a1, a1 + .6), txt(440, 470, 32, C.sub, SR, '英格蘭銀行總裁 Bailey')) + G(seg(T, at(8, 2), at(8, 2) + .6), txt(440, 540, 42, C.text, SB, '「想交易和動用黃金，')) + G(seg(T, at(8, 3), at(8, 3) + .6), txt(462, 600, 42, Y[0], SB, '就真的要把黃金放在倫敦」'));
        for (let i = 0; i < 100; i++) { const r = Math.floor(i / 20), c = i % 20, on = i < 57 ? seg(T, a5 + i * .025, a5 + .3 + i * .025) : 0; b += G(seg(T, a4, a4 + .6), `<circle cx="${n(110 + c * 40)}" cy="${n(800 + r * 40)}" r="13" fill="${on > .5 ? Y[1] : '#2B3855'}"/>`); }
        b += G(seg(T, a4 + .3, a4 + .9), txt(110, 1050, 32, C.sub, SR, '世界黃金協會問各國央行，一點代表 1%')) + G(seg(T, a5 + 1.6, a5 + 2.2), txt(110, 1110, 42, Y[0], SB, '57% 把黃金放在英格蘭銀行')); return b; },
      // 結論：搬去能交易的城市＝隨時能賣；搬回家＝安全
      T => { const a1 = at(9, 1), a2 = at(9, 2), a3 = at(9, 3), a4 = at(9, 4), a5 = at(9, 5);
        let b = gb(540, 520, 1.6, Y, seg(T, a1 - .3, a1 + .3)) + G(seg(T, a2 + .4, a2 + 1) * (1 - seg(T, a3, a3 + .4)), txt(540, 640, 46, Y[0], SB, '隨時能賣', 'middle'));
        b += arrow(470, 560, 330, 690, seg(T, a3 + .2, a3 + 1)) + arrow(610, 560, 750, 690, seg(T, a3 + .5, a3 + 1.3), GR[0]);
        b += G(seg(T, a4, a4 + .6), prop('city', 270, 820, 1) + txt(270, 960, 38, C.text, SB, '能交易的城市', 'middle') + txt(270, 1030, 42, Y[0], SB, '買的是隨時能賣', 'middle'));
        b += G(seg(T, a5, a5 + .6), prop('house', 810, 830, 2.2) + txt(810, 960, 38, C.text, SB, '搬回自己家', 'middle') + txt(810, 1030, 42, C.sub, SB, '買的是安全', 'middle'));
        return b; },
    ],
    sfx: at => { const L = [], add = (...a) => L.push(a);
      for (let i = 0; i < 9; i++) add('thud', at(0, 1) - .2 + i * .1 + .3, .5, -.4, 0); add('swish', at(0, 2) + .2, .8, 0, 1.2); for (let i = 0; i < 5; i++) add('tick', at(0, 3) + 1.1 + i * .15, 1, -.4, i); for (let i = 0; i < 9; i++) add('thud', at(0, 4) + .5 + i * .14, .5, .4, 0);
      for (let i = 0; i < 20; i++) add('tick', at(1, 2) + i * .07, .6, 0, i % 8); add('note', at(1, 3) + .7, 1, .4, 3);
      add('thud', at(2, 1) + .3, .9, -.3); add('swish', at(2, 3) - .2, 1, 0, 2); for (let i = 0; i < 3; i++) add('tick', at(2, 4) + .8 + i * .15, 1, .2, 4 + i);
      add('thud', at(3, 2) + .5, 1, 0); add('note', at(3, 3) + .5, 1, .3, 2); add('swish', at(3, 4) + .3, .8, .5, .8);
      add('note', at(4, 2) + .8, .9, .2, 1); add('rumble', at(4, 3) + .2, .4, 0, 3); add('chord', at(4, 4) + .9, .7, -.3, [220, 277.2, 329.6]);
      add('rumble', at(5, 2) + .4, .4, -.3, 4.5); add('swish', at(5, 4) + .4, .9, .3, .7); add('note', at(5, 5) + .2, 1.1, .3, 5);
      add('swish', at(6, 2) + .3, .9, -.3, 1.3); add('thud', at(6, 3) + .3, .8, 0); add('swish', at(6, 3) + 1.4, .9, .3, 1.2); add('rumble', at(6, 4) + .4, .5, 0, 1.6);
      for (let i = 0; i < 6; i++) add('tick', at(7, 2) + .2 + i * .12, .8, -.4, i); for (let i = 0; i < 6; i++) add('tick', at(7, 2) + .9 + i * .12, .8, .4, 7 - i); add('swish', at(7, 2) + 1.4, .9, 0, 1.4); add('note', at(7, 3) + .3, .9, 0, 2);
      add('note', at(8, 3) + .2, 1, .2, 4); for (let i = 0; i < 12; i++) add('tick', at(8, 5) + i * .12, .7, -.3 + i * .05, i % 8);
      add('swish', at(9, 3) + .2, 1, -.3, 1); add('chord', at(9, 4) + .3, .8, -.3, [220, 329.6, 440]); add('note', at(9, 5) + .3, .9, .3, 1); return L; },
  };
};
