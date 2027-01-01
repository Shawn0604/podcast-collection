// 機器人的觸覺皮膚已經量產，手本身還做不快：一隻平面的靈巧手貫穿全片，先貼上皮膚（指尖五塊），再把皮膚變透明，露出底下的 20 顆馬達；等貨時間用同一條月份軸比
module.exports = k => {
  const { C, SE, SB, SR, cl, seg, out, mix, rnd, txt, G, at2, prop, label, bar, arrow, panel, at } = k, Y = C.amber, GR = C.grey;
  const n = x => (+x).toFixed(1);
  // 平面的手，原點在手掌中間偏上；o.pad(i) 指尖皮膚（0–3 四指，4 拇指），o.mot(i) 20 顆馬達，o.ghost 皮膚變透明，o.joint 關節亮起來
  const FING = [[-84, 150], [-28, 185], [28, 175], [84, 135]], TH = 'translate(-104 128) rotate(-56)';
  const motor = (x, y, o, s = 1) => G(o, `<rect x="${n(x - 9 * s)}" y="${n(y - 15 * s)}" width="${n(18 * s)}" height="${n(30 * s)}" rx="${n(6 * s)}" fill="${Y[1]}"/><ellipse cx="${n(x)}" cy="${n(y - 15 * s)}" rx="${n(9 * s)}" ry="${n(4 * s)}" fill="${Y[0]}"/>`);
  const fin = (cx, L, o, pi, mi) => { const top = -L - 10, h = (L + 10) / 3, gh = o.ghost || 0; let b = `<rect x="${cx - 24}" y="${top}" width="48" height="${L + 34}" rx="24" fill="#3A466A" fill-opacity="${n(1 - .8 * gh)}" stroke="${GR[1]}" stroke-width="3"/>`;
    for (let j = 1; j < 3; j++) b += `<path d="M${cx - 22} ${n(top + h * j)}H${cx + 22}" stroke="#1C263D" stroke-width="4" opacity="${n(1 - .6 * gh)}"/>` + G(o.joint || 0, `<circle cx="${cx}" cy="${n(top + h * j)}" r="9" fill="${Y[0]}"/>`);
    b += G((o.pad ? o.pad(pi) : 0) * (1 - .75 * gh), `<rect x="${cx - 19}" y="${top + 5}" width="38" height="${n(h - 12)}" rx="18" fill="${Y[0]}"/>`);
    if (o.mot) for (let j = 0; j < 3; j++) b += motor(cx, top + h * (j + .5) + 4, o.mot(mi + j), .9);
    return b; };
  const hand = (o = {}) => { const gh = o.ghost || 0; let b = `<rect x="-118" y="-30" width="236" height="220" rx="50" fill="#3A466A" fill-opacity="${n(1 - .8 * gh)}" stroke="${GR[1]}" stroke-width="3"/>`;
    FING.forEach(([x, L], i) => { b += fin(x, L, o, i, i * 3); });
    b += `<g transform="${TH}">${fin(0, 125, o, 4, 12)}</g>`;
    if (o.mot) for (let i = 0; i < 5; i++) b += motor(-80 + i * 40, 90, o.mot(15 + i));
    return b; };
  const HX = 540, HY = 780, HK = 1.45;
  // 一根手指的皮膚貼片（價格那段用）
  const pad = (x, y, o, s = 1) => G(o, `<rect x="${n(x - 28 * s)}" y="${n(y - 40 * s)}" width="${n(56 * s)}" height="${n(80 * s)}" rx="${n(24 * s)}" fill="${Y[0]}"/>`);
  const mini = (x, y, o, dash) => G(o, at2(x, y, .2, dash ? `<g fill="none" stroke="${GR[0]}" stroke-width="12" stroke-dasharray="18 16"><rect x="-118" y="-30" width="236" height="220" rx="50"/>${FING.map(([fx, L]) => `<rect x="${fx - 24}" y="${-L - 10}" width="48" height="${L + 34}" rx="24"/>`).join('')}</g>` : hand()));
  const box = (x, y, s, o) => G(o, `<rect x="${n(x - 30 * s)}" y="${n(y - 24 * s)}" width="${n(60 * s)}" height="${n(48 * s)}" rx="6" fill="${GR[1]}"/><path d="M${n(x - 30 * s)} ${n(y - 6 * s)}H${n(x + 30 * s)}" stroke="#52618A" stroke-width="3"/>`);
  return {
    src: '示意圖，來源：福萊新材公告、36氪、特斯拉法說會、IDC',
    calc: ['2500＝25000÷10（一個手的圖示代表 2500 隻）'],
    hot: /146%|一點點|一層膜|越來越多|皮膚底下|等多久|組得起來|比真正的手多|慢的在底下/g,
    head: [['股價漲了 146%', '生意卻只有一點點'], ['機器人的皮膚', '其實是一層膜'], ['這層皮膚貼在哪裡？'], ['一隻手的皮膚值多少？'], ['做皮膚的人越來越多'], ['答案在皮膚底下'], ['一顆馬達要等多久？'], ['零件到了', '還要組得起來'], ['簽約的數字', '比真正的手多'], ['皮膚做得出來', '慢的在底下']],
    gap: [1.2, 1, 1, 1.2, 1.1, 1.2, 1.3, 1.2, 1.2, 3.2],
    sets: [
      // 股價往上衝，公告潑冷水，營收長條裡只有一條細線
      T => { const f = at(0, 1), p = at(0, 2), c = at(0, 4), z = at(0, 6), g = seg(T, p, p + 2.6), dim = 1 - .88 * seg(T, c, c + .6); let b = G(seg(T, at(0, 0), at(0, 0) + .6), prop('factory', 220, 450, 1.05)) + G(seg(T, f, f + .5), txt(220, 600, 42, C.text, SB, '福萊新材', 'middle') + txt(220, 648, 32, C.sub, SR, '做貼紙材料', 'middle'));
        b += G(seg(T, p - .5, p) * dim, panel(430, 330, 590, 400) + txt(460, 385, 30, C.sub, SR, '股價') + txt(460, 700, 28, C.sub, SR, '10 月 19 日') + txt(990, 700, 28, C.sub, SR, '11 月 11 日', 'end'));
        const pts = []; for (let i = 0; i <= 30 * g; i++) { const u = i / 30, v = Math.pow(u, 1.5) + (rnd(i) - .5) * .08 * u; pts.push(n(470 + u * 510) + ' ' + n(650 - cl(v) * 240)); }
        if (pts.length > 1) b += G(dim, `<path d="M${pts.join('L')}" fill="none" stroke="${Y[1]}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`);
        b += G(seg(T, p + 2.2, p + 2.8) * dim, txt(980, 440, 52, Y[0], SB, '+146%', 'end'));
        const cd = seg(T, c, c + .8); b += G(cd, at2(725, mix(600, 540, out(cd)), 1, `<g transform="rotate(-4)"><rect x="-190" y="-110" width="380" height="220" rx="14" fill="#F7F8F7"/>` + txt(0, -40, 40, '#1C263D', SE, '公司公告', 'middle') + `<path d="M-120 -8H120" stroke="#B4BBC8" stroke-width="4"/>` + G(seg(T, at(0, 5), at(0, 5) + .5), txt(0, 60, 50, '#B26E12', SB, '占比極低', 'middle')) + '</g>'));
        const o = seg(T, z - .3, z + .5); b += G(o, txt(120, 880, 34, C.sub, SR, '到 9 月底，公司的營收') + bar(130, 950, 950, GR[1], 40) + `<rect x="130" y="930" width="4" height="40" fill="${Y[0]}"/>`) + label(132, 975, 250, 1060, '機器人皮膚 0.18%', seg(T, z + .6, z + 1.2), Y[0]);
        return b; },
      // 薄膜被壓下去，電阻跟著變；下面是塗布：一捲塑膠膜塗上一層
      T => { const m = at(1, 1), p = at(1, 2), q = at(1, 3), r = at(1, 4), d = seg(T, p, p + .9) * (1 - seg(T, q + 1.6, q + 2.4)), L = 160, R = 760, y0 = 560;
        let b = G(seg(T, m - .3, m + .4), `<path d="M${L} ${y0}L${mix(L, 460, 1)} ${y0}Q460 ${n(y0 + 70 * d)} ${n(460)} ${y0}" fill="none"/>` + `<path d="M${L} ${y0}H${300}Q${410} ${n(y0 + 80 * d)} ${520} ${y0}H${R}" fill="none" stroke="${GR[0]}" stroke-width="22" stroke-linecap="round"/>` + `<path d="M${L} ${y0 - 16}H${300}Q${410} ${n(y0 - 16 + 80 * d)} ${520} ${y0 - 16}H${R}" fill="none" stroke="${Y[1]}" stroke-width="10" stroke-linecap="round"/>`);
        b += label(700, y0 - 10, 760, 420, '一層薄膜', seg(T, m + .4, m + 1), C.text, 'middle');
        b += G(seg(T, p - .5, p), at2(410, mix(440, 545, d), 1, `<rect x="-34" y="-110" width="68" height="150" rx="34" fill="#C3CAD8"/>` + txt(0, -130, 32, C.sub, SR, '手指', 'middle')));
        // 電阻表：指針跟著壓下去轉
        const ang = mix(-60, 50, d); b += G(seg(T, p + .3, p + .9), `<circle cx="880" cy="560" r="90" fill="#1B2540" stroke="#3A466A" stroke-width="3"/><path d="M880 560L${n(880 + 70 * Math.sin(ang * Math.PI / 180))} ${n(560 - 70 * Math.cos(ang * Math.PI / 180))}" stroke="${Y[0]}" stroke-width="7" stroke-linecap="round"/><circle cx="880" cy="560" r="10" fill="${Y[0]}"/>` + txt(880, 700, 36, C.text, SB, '電阻變了', 'middle'));
        b += G(seg(T, q, q + .5) * (1 - seg(T, q + 1.6, q + 2.2)), txt(410, 700, 44, Y[0], SB, '碰到東西了', 'middle'));
        // 塗布：捲筒放出塑膠膜，塗上一層
        const u = seg(T, r, r + 2.2); b += G(seg(T, r - .4, r + .2), `<circle cx="200" cy="960" r="${n(70 - 14 * u)}" fill="#52618A" stroke="${GR[1]}" stroke-width="3"/><circle cx="200" cy="960" r="18" fill="#1C263D"/>` + bar(200, 940, 900, GR[0], 14) + bar(300, mix(300, 940, u), 888, Y[1], 8) + `<rect x="${n(mix(300, 940, u) - 24)}" y="842" width="48" height="36" rx="8" fill="${GR[1]}"/>` + txt(570, 990, 36, C.sub, SR, '塑膠膜，塗上一層材料', 'middle'));
        b += G(seg(T, at(1, 5), at(1, 5) + .6), txt(570, 1060, 42, C.text, SB, '福萊本來就在做', 'middle')); return b; },
      // 靈巧手：關節亮起來，指尖一塊一塊貼上皮膚
      T => { const s = at(2, 1), j = at(2, 3), p = at(2, 4), e = at(2, 5), ap = seg(T, s - .3, s + .8);
        let b = G(ap, at2(HX, HY + (1 - out(ap)) * 40, HK, hand({ joint: seg(T, j, j + .5) * (1 - seg(T, p - .3, p)), pad: i => seg(T, p + .2 + i * .3, p + .6 + i * .3) })));
        b += label(HX + 84 * HK, HY - 95 * HK, 900, 470, '每一節都能動', seg(T, j + .3, j + .9) * (1 - seg(T, p - .3, p)), C.text, 'middle');
        b += G(seg(T, s + .6, s + 1.2), txt(HX, 1140, 40, C.sub, SB, '靈巧手', 'middle'));
        b += G(seg(T, p + 1.5, p + 2), txt(880, 470, 48, Y[0], SB, '一隻手 5 套', 'middle')) + label(HX - 28 * HK, HY - 178 * HK, 330, 330, '一根手指一套', seg(T, e, e + .6), Y[0], 'middle'); return b; },
      // 一套 150 元 × 5，跟一隻手 3.99 萬元放在同一條尺上比（長度照比例）
      T => { const a = at(3, 1), f = at(3, 2), h = at(3, 3), pr = at(3, 4), z = at(3, 5), m = seg(T, f, f + 1);
        let b = pad(200, 470, seg(T, a, a + .5)) + G(seg(T, a + .4, a + 1) * (1 - seg(T, f, f + .4)), txt(270, 460, 40, C.text, SB, '一套 約 150 元') + txt(270, 510, 30, C.sub, SR, '人民幣，粗算'));
        for (let i = 1; i < 5; i++) b += pad(mix(200, 200 + i * 70, m), 470, m);
        b += G(seg(T, f + .8, f + 1.3), txt(560, 460, 40, Y[0], SB, '5 套 不到 800 元') + txt(560, 510, 30, C.sub, SR, '人民幣'));
        const g = seg(T, pr - .2, pr + 1.4); b += G(seg(T, h, h + .6), mini(190, 760, 1) + txt(300, 730, 40, C.text, SB, '宇樹的一隻靈巧手')) + bar(130, mix(130, 950, g), 860, GR[1], 44) + G(seg(T, pr + 1, pr + 1.5), txt(950, 800, 44, C.text, SB, '3.99 萬元', 'end'));
        const s = seg(T, z - .2, z + .6); b += G(s, bar(130, 146, 960, Y[1], 44) + txt(180, 975, 40, Y[0], SB, '皮膚 2% 左右') + txt(130, 1060, 30, C.sub, SR, '兩條長度照比例'));
        return b; },
      // 做皮膚的工廠一間一間冒出來，貨已經在交
      T => { const a = at(4, 0), c = at(4, 1), d = at(4, 2), x = at(4, 3), q = at(4, 4), L = [['福萊', 0], ['帕西尼', 0], ['緯鈦', 0], ['塗布廠', 1], ['塗布廠', 1], ['塗布廠', 1]]; let b = '';
        L.forEach(([nm, late], i) => { const t = late ? c + .4 + (i - 3) * .3 : a + .3 + i * .35, o = seg(T, t, t + .5), X = 220 + (i % 3) * 320, Yy = i >= 3 ? 710 : 400; b += G(o * (1 - .6 * seg(T, x, x + .5)), prop('factory', X, Yy + (1 - out(o)) * 30, .8) + txt(X, Yy + 125, 36, late ? C.sub : C.text, SB, nm, 'middle')); });
        for (let i = 0; i < 12; i++) { const o = seg(T, d + .2 + i * .1, d + .6 + i * .1); b += box(160 + (i % 6) * 72, 1000 - (i >= 6 ? 52 : 0), 1, o * (1 - .6 * seg(T, x, x + .5))); }
        b += G(seg(T, d + .8, d + 1.3) * (1 - .6 * seg(T, x, x + .5)), txt(640, 990, 40, C.text, SB, '已經交了 3 萬多套'));
        b += G(seg(T, x, x + .6), txt(540, 1120, 48, Y[0], SB, '皮膚不是最缺的', 'middle')) + G(seg(T, q, q + .6), arrow(540, 1136, 540, 1172, 1, Y[1], 5)); return b; },
      // 皮膚變透明，露出 20 顆馬達；右邊放大一顆
      T => { const s = at(5, 0), m = at(5, 1), c = at(5, 2), t = at(5, 4), w = at(5, 5), gh = seg(T, s + .2, s + 1.4), HX2 = 340;
        let b = at2(HX2, HY, 1.2, hand({ ghost: gh, pad: () => 1, mot: i => i === 6 ? seg(T, m + .3, m + .9) : seg(T, t + i * .07, t + .4 + i * .07) }));
        b += G(seg(T, s + .9, s + 1.4), txt(HX2, 1130, 36, C.sub, SB, '皮膚變透明', 'middle'));
        const z = seg(T, c - .2, c + .6); b += G(z * (1 - seg(T, w - .3, w + .2)), `<circle cx="800" cy="560" r="150" fill="#1B2540" stroke="${GR[1]}" stroke-width="3"/><rect x="740" y="470" width="120" height="180" rx="20" fill="${Y[1]}"/><ellipse cx="800" cy="470" rx="60" ry="22" fill="${Y[0]}"/><ellipse cx="800" cy="470" rx="40" ry="13" fill="#1C263D"/>` + txt(800, 770, 40, C.text, SB, '空心杯馬達', 'middle') + G(seg(T, c + .8, c + 1.3), txt(800, 820, 32, C.sub, SR, '裡面沒有鐵芯', 'middle')) + G(seg(T, at(5, 3), at(5, 3) + .5), txt(800, 870, 32, C.sub, SR, '又輕，反應又快', 'middle')));
        b += G(seg(T, t + 1.2, t + 1.8) * (1 - seg(T, w - .3, w + .2)), txt(800, 990, 48, Y[0], SB, '一隻手 20 顆', 'middle'));
        const v = [['瑞士', 'Maxon'], ['德國', 'Faulhaber'], ['日本', 'Orbray']]; v.forEach(([c1, c2], i) => { const o = seg(T, w + .2 + i * .35, w + .7 + i * .35); b += G(o, panel(640, 420 + i * 150, 380, 120) + txt(670, 494 + i * 150, 38, C.sub, SR, c1) + txt(990, 494 + i * 150, 40, C.text, SB, c2, 'end')); });
        b += G(seg(T, w + 1.4, w + 2), txt(830, 930, 40, Y[0], SB, '高階的七到八成', 'middle')); return b; },
      // 等貨時間放在同一條月份軸上，長度照比例
      T => { const a = at(6, 1), r = at(6, 2), d = at(6, 3), q = at(6, 4), x0 = 330, x1 = 980, X = mo => mix(x0, x1, mo / 12);
        let b = ''; [0, 3, 6, 9, 12].forEach(mo => { b += `<path d="M${n(X(mo))} 380V1010" stroke="#3A466A" stroke-width="2.5" stroke-dasharray="8 9"/>` + txt(X(mo), 1060, 32, C.sub, SR, mo + (mo === 12 ? ' 個月' : ''), 'middle'); });
        const row = (y, nm, sub, len, t, col, lab) => G(seg(T, t - .4, t + .1), txt(66, y - 6, 38, C.text, SB, nm) + txt(66, y + 38, 28, C.sub, SR, sub)) + bar(x0, mix(x0, X(len), seg(T, t, t + 1.8)), y, col, 40) + G(seg(T, t + 1.6, t + 2.1), txt(Math.max(X(len), x0) + (len > 10 ? -10 : 30), y - 40, 36, col === Y[1] ? Y[0] : C.text, SB, lab, len > 10 ? 'end' : 'start'));
        b += row(500, '進口馬達', '瑞士、德國', 12, a, Y[1], '排到 12 個月以後') + row(700, '減速器', '日本一家占八成', 6, d, GR[0], '約 26 週') + row(900, '國產馬達', '中國的廠', .35, q, GR[1], '現貨 7 到 15 天');
        return b; },
      // 特斯拉的手指：鑷子夾著 3.4 毫米的零件往裡壓；歪一點就報廢；5 千台被劃掉
      T => { const f = at(7, 1), s = at(7, 2), t = at(7, 3), r = at(7, 4), g = at(7, 5), e = at(7, 6), lens = seg(T, at(7, 0) + .2, at(7, 0) + 1), dn = seg(T, t, t + 1.6), tilt = seg(T, r, r + .6) * 18, bad = seg(T, r + .5, r + 1);
        let b = G(lens, `<circle cx="420" cy="660" r="270" fill="#1B2540" stroke="${GR[1]}" stroke-width="6"/><path d="M610 850L720 960" stroke="${GR[1]}" stroke-width="26" stroke-linecap="round"/>` + `<rect x="310" y="520" width="220" height="360" rx="100" fill="#3A466A" stroke="${GR[1]}" stroke-width="4" opacity="${n(1 - .55 * bad)}"/><circle cx="420" cy="740" r="26" fill="#1C263D"/>`) + G(seg(T, f + .3, f + .9), txt(420, 990, 36, C.text, SB, '特斯拉機器人的一根手指', 'middle').replace('y="990.0"', 'y="1000"'));
        const by = mix(560, 740, dn); b += G(seg(T, s, s + .5), `<g transform="translate(420 ${n(by)}) rotate(${n(tilt)})"><circle r="18" fill="${Y[0]}"/><circle r="7" fill="#1C263D"/><path d="M-12 -20L-34 -200M12 -20L34 -200" stroke="#DDE1E8" stroke-width="9" stroke-linecap="round"/></g>`);
        b += label(440, by, 860, 470, '直徑 3.4 毫米', seg(T, s + .5, s + 1) * (1 - seg(T, r, r + .4)), Y[0], 'middle');
        b += G(bad * (1 - seg(T, g - .4, g)), txt(870, 640, 56, C.text, SB, '歪一點', 'middle') + txt(870, 710, 56, Y[0], SB, '整根報廢', 'middle'));
        const k2 = seg(T, g, g + .6), st = seg(T, g + 1.4, g + 2.3); b += G(k2, txt(870, 560, 38, C.sub, SR, '馬斯克的目標', 'middle') + txt(870, 650, 72, C.text, SB, '5 千台', 'middle') + `<path d="M${n(760)} 628H${n(mix(760, 980, st))}" stroke="${Y[1]}" stroke-width="9" stroke-linecap="round" opacity="${st > 0 ? 1 : 0}"/>` + G(seg(T, g + 2.2, g + 2.8), txt(870, 730, 40, Y[0], SB, '收回了', 'middle')));
        b += G(seg(T, e, e + .6), txt(870, 820, 36, C.sub, SR, '報導說，原因是', 'middle') + txt(870, 870, 40, C.text, SB, '手做不出來', 'middle')); return b; },
      // 一個手的圖示＝2500 隻：福萊的訂單換成手 24 個，IDC 估的全球出貨 10 個
      T => { const o1 = at(8, 1), h = at(8, 2), e = at(8, 3), v = at(8, 4), x = at(8, 5); let b = G(seg(T, o1, o1 + .6), txt(70, 380, 38, C.text, SB, '福萊簽的 30 萬套') + txt(70, 425, 30, C.sub, SR, '一隻手 5 套'));
        for (let i = 0; i < 24; i++) b += mini(110 + (i % 4) * 100, 510 + (i >> 2) * 90, seg(T, h + .1 + i * .06, h + .4 + i * .06));
        b += G(seg(T, h + 1.6, h + 2.1), txt(260, 1070, 48, Y[0], SB, '6 萬隻手', 'middle'));
        b += G(seg(T, e, e + .6), txt(600, 380, 38, C.text, SB, '2026 年全世界出貨') + txt(600, 425, 30, C.sub, SR, 'IDC 估計'));
        for (let i = 0; i < 10; i++) b += mini(640 + (i % 4) * 100, 510 + (i >> 2) * 90, seg(T, v + .1 + i * .08, v + .4 + i * .08));
        b += G(seg(T, v + 1, v + 1.5), txt(790, 1070, 48, C.text, SB, '2.5 萬隻', 'middle'));
        for (let i = 0; i < 2; i++) b += mini(840 + i * 100, 690, seg(T, x + .3, x + .9), 1);
        b += G(seg(T, x + .8, x + 1.4), txt(790, 790, 30, C.sub, SR, '機器人公司自己做的', 'middle') + txt(790, 830, 30, C.sub, SR, '沒有算進去', 'middle'));
        b += G(seg(T, h + 2.2, h + 2.8), txt(540, 1150, 30, C.sub, SR, '一個圖示 = 2500 隻', 'middle')); return b; },
      // 一層一層疊起來：皮膚很薄、已經有了；底下的馬達和組裝最慢
      T => { const s = at(9, 1), m = at(9, 2), q = at(9, 3), e = at(9, 4), L = 150, W0 = 780;
        const slab = (y, h, col, t, a, b2) => G(seg(T, t, t + .7), `<rect x="${L}" y="${n(y + (1 - out(seg(T, t, t + .7))) * -40)}" width="${W0}" height="${h}" rx="16" fill="${col}"/>` + txt(L + 30, y + h / 2 + 14, 40, col === Y[0] ? '#1C263D' : C.text, SB, a) + txt(L + W0 - 30, y + h / 2 + 14, 32, col === Y[0] ? '#1C263D' : C.text, SR, b2, 'end'));
        let b = slab(400, 70, Y[0], s - .2, '皮膚', '做得出來，也不貴') + slab(500, 190, '#52618A', m, '馬達、減速器', '要排隊等貨') + slab(720, 190, '#2B3855', m + 1.2, '組裝', '一隻一隻手工');
        b += G(seg(T, q, q + .6), txt(540, 1010, 38, C.sub, SR, '看到機器人零件的股票大漲', 'middle')) + G(seg(T, e, e + .6), txt(540, 1080, 46, Y[0], SB, '它在最慢的那一層嗎？', 'middle'));
        return b; },
    ],
    sfx: at => { const L = [], add = (...a) => L.push(a);
      add('thud', at(0, 0) + .3, .8); for (let i = 0; i < 8; i++) add('tick', at(0, 2) + i * .3, .8, .3, i); add('chord', at(0, 2) + 2.4, .7, .3, [277.2, 415.3, 554.4]); add('swish', at(0, 4), 1, .2, .9); add('thud', at(0, 5), .8, .2); add('note', at(0, 6) + .7, .8, -.3, 1);
      add('swish', at(1, 2), .9, -.2, .8); add('thud', at(1, 2) + .9, .8, -.2); add('note', at(1, 3) + .1, 1, .3, 4); add('swish', at(1, 4), .9, -.4, 1.6);
      add('swish', at(2, 1) - .2, .8, 0, .8); for (let i = 0; i < 5; i++) add('note', at(2, 4) + .3 + i * .3, .9, -.4 + i * .2, i); add('chord', at(2, 5) + .3, .7, 0, [220, 277.2, 329.6]);
      add('note', at(3, 1), .9, -.3, 2); for (let i = 0; i < 4; i++) add('tick', at(3, 2) + .2 + i * .2, .9, -.3, i + 3); add('swish', at(3, 4) - .2, 1.2, .2, 1.4); add('note', at(3, 5) + .2, 1, -.3, 6);
      for (let i = 0; i < 6; i++) add('thud', at(4, 0) + .4 + i * .35 + (i > 2 ? at(4, 1) - at(4, 0) : 0), .6, -.4 + (i % 3) * .4); for (let i = 0; i < 12; i++) add('tick', at(4, 2) + .3 + i * .1, .8, -.2, i % 8); add('chord', at(4, 3) + .3, .8, 0, [220, 277.2, 329.6]);
      add('swish', at(5, 0) + .2, 1.2, -.2, 1.2); add('note', at(5, 1) + .4, 1, -.2, 3); for (let i = 0; i < 20; i++) add('tick', at(5, 4) + i * .07, .7, -.3, i % 8); for (let i = 0; i < 3; i++) add('thud', at(5, 5) + .3 + i * .35, .7, .4);
      add('rumble', at(6, 1), .5, .2, 2); add('rumble', at(6, 3), .4, 0, 2); add('tick', at(6, 4) + .3, 1, -.2, 7); add('note', at(6, 4) + 1.7, .9, -.2, 5);
      add('swish', at(7, 1), .8, -.2, .8); add('swish', at(7, 3), .9, -.2, 1.6); add('thud', at(7, 4) + .5, 1, -.2); add('swish', at(7, 5) + 1.4, 1, .3, .9); add('note', at(7, 5) + 2.3, .9, .3, 1);
      for (let i = 0; i < 24; i++) add('tick', at(8, 2) + .2 + i * .06, .6, -.4, i % 8); for (let i = 0; i < 10; i++) add('tick', at(8, 4) + .2 + i * .08, .6, .4, i % 8); add('note', at(8, 5) + .5, .8, .4, 2);
      add('thud', at(9, 1), .8); add('thud', at(9, 2) + .1, .9); add('thud', at(9, 2) + 1.3, .9); add('chord', at(9, 4) + .5, 1, 0, [220, 329.6, 440]); return L; },
  };
};
