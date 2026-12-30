// AI 雷射廠往美國擴產，部分材料還在等中國的出口許可：一片磷化銦圓片從中國出發，看它到得了哪裡
module.exports = k => {
  const { C, SE, SB, SR, cl, seg, out, mix, txt, G, at2, prop, label, bar, coin, arrow, panel, at } = k, Y = C.amber, GR = C.grey;
  const n = x => (+x).toFixed(1);
  // 圓片（基板）：上面一圈亮、側邊一圈暗
  const wafer = (x, y, r, c = Y, o = 1) => G(o, `<path d="M${n(x - r)} ${n(y)}v${n(r * .16)}a${r} ${n(r * .42)} 0 0 0 ${2 * r} 0v${n(-r * .16)}z" fill="${c[2]}"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="${r}" ry="${n(r * .42)}" fill="${c[0]}"/><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * .7)}" ry="${n(r * .29)}" fill="none" stroke="${c[1]}" stroke-width="2" opacity=".6"/>`);
  const region = (x, y, w, h, name, o = 1, hi = 0) => panel(x, y, w, h, o, '#162036', hi ? Y[1] : '#3A466A') + G(o, txt(x + 28, y + 56, 40, hi ? Y[0] : C.sub, SB, name));
  const tick = (x, y, o) => G(o, `<path d="M${x - 16} ${y}l11 12l22 -26" fill="none" stroke="${Y[0]}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`);
  const wall = (x, y0, y1, o) => G(o, `<path d="M${x} ${y0}V${y1}" stroke="${Y[1]}" stroke-width="10" stroke-dasharray="22 14" stroke-linecap="round"/>`);
  const doc = (x, y, w, h, o) => panel(x, y, w, h, o, '#F2F3F1', '#B4BBC8');
  return {
    src: '示意圖，來源：AXT 季報、各家法說會、路透',
    calc: [],
    hot: /送不進美國|磷化銦|工廠在中國|很少|撞在一起|選擇和價格/g,
    head: [['美國公司做的圓片', '送不進美國'], ['雷射在做什麼'], ['雷射要用磷化銦基板'], ['雷射缺，錢往上游付'], ['三家基板廠', '誰擴得最快'], ['美國公司，工廠在中國'], ['中國管制出口'], ['AXT 賣到北美的很少'], ['美國新廠和日本基板', '時間撞在一起'], ['Coherent 寫進合約'], ['卡住的是選擇和價格']],
    gap: [1.3, 1, 1.1, 1.1, 1, 1.1, 1.1, 1, 1.2, 1.1, 3],
    sets: [
      // 開場：美國這邊缺雷射、蓋新廠；中國那邊有圓片，過不去
      T => { const s1 = at(0, 1), s2 = at(0, 2), s3 = at(0, 3), s4 = at(0, 4);
        let b = region(60, 380, 420, 700, '中國') + region(600, 380, 420, 700, '美國');
        b += G(seg(T, .2, .9), prop('dc', 810, 590, .9) + txt(810, 710, 36, Y[0], SB, '資料中心缺雷射', 'middle'));
        b += G(seg(T, s1, s1 + .7), prop('factory', 810, 920, .95) + txt(810, 1050, 36, C.text, SB, '雷射新廠', 'middle'));
        b += G(seg(T, s3, s3 + .7), prop('factory', 270, 920, .95) + txt(270, 1050, 36, Y[0], SB, '美國公司 AXT', 'middle'));
        const m = seg(T, s4 + .2, s4 + 1.6), back = seg(T, s4 + 1.7, s4 + 2.4), wx = mix(270, 500, m) - back * 60;
        b += wafer(wx, 560 - Math.sin(m * 3.14) * 40, 62, Y, seg(T, s2, s2 + .6)) + G(seg(T, s2 + .4, s2 + 1), txt(270, 660, 34, C.sub, SR, '做雷射用的圓片', 'middle'));
        b += wall(540, 420, 1040, seg(T, s4 + 1.2, s4 + 1.7)) + G(seg(T, s4 + 1.8, s4 + 2.4), txt(540, 1130, 40, Y[0], SB, '送不進美國', 'middle'));
        return b; },
      // 雷射在做什麼：晶片離遠了，銅線換成光
      T => { const s1 = at(1, 1), s2 = at(1, 2), s3 = at(1, 3), s4 = at(1, 4), far = seg(T, s2, s2 + 1.3), rx = mix(600, 870, far), cu = 1 - seg(T, s3 - .2, s3 + .4);
        let b = prop('chip', 210, 700, 1.3) + prop('chip', rx, 700, 1.3) + txt(210, 820, 36, C.text, SB, 'AI 晶片', 'middle') + txt(rx, 820, 36, C.text, SB, 'AI 晶片', 'middle');
        b += G(cu, bar(300, rx - 90, 700, far > .5 ? GR[2] : GR[1], 10) + G(seg(T, s2 + .9, s2 + 1.4), txt((300 + rx - 90) / 2, 650, 36, C.sub, SB, '銅線不夠用', 'middle')));
        for (let j = 0; j < 4; j++) { const u = ((T - s1 - j * .45) % 1.8) / 1.8; if (T > s1 && u > 0 && T < s3) b += G(Math.min(1, u * 6, (1 - u) * 6) * cu, `<circle cx="${n(mix(300, rx - 90, u))}" cy="700" r="9" fill="${C.text}"/>`); }
        const bm = seg(T, s3, s3 + 1.2); b += bar(300, mix(300, rx - 90, bm), 700, Y[1], 8) + G(seg(T, s3 + .8, s3 + 1.3), txt((300 + rx - 90) / 2, 650, 36, Y[0], SB, '光纖，傳的是光', 'middle'));
        b += G(seg(T, s4, s4 + .6), `<circle cx="310" cy="700" r="40" fill="${Y[0]}" opacity=".25"/><circle cx="310" cy="700" r="16" fill="${Y[0]}"/>`) + label(310, 700, 360, 960, '雷射：發光的零件', seg(T, s4 + .3, s4 + .9), Y[0], 'middle');
        return b; },
      // 矽不發光 → 磷化銦晶體 → 切成基板 → 三家做九成
      T => { const s1 = at(2, 1), s2 = at(2, 2), s3 = at(2, 3), s4 = at(2, 4), up = 1 - seg(T, s3 - .3, s3 + .3);
        let b = G(up * (1 - seg(T, s1 - .3, s1 + .2) * .65), `<rect x="140" y="500" width="250" height="250" rx="18" fill="${GR[2]}"/>` + txt(265, 640, 48, C.text, SB, '矽', 'middle') + txt(265, 820, 36, C.sub, SR, '很難發光', 'middle'));
        const cr = seg(T, s1, s1 + .8), cut = seg(T, s2, s2 + 1.4);
        b += G(cr * up, `<rect x="620" y="${n(470 + cut * 120)}" width="200" height="${n(300 - cut * 120)}" fill="${Y[2]}"/><ellipse cx="720" cy="${n(470 + cut * 120)}" rx="100" ry="38" fill="${Y[0]}"/><ellipse cx="720" cy="770" rx="100" ry="38" fill="${Y[2]}"/>` + txt(720, 860, 36, Y[0], SB, '磷化銦晶體', 'middle'));
        for (let j = 0; j < 3; j++) { const u = seg(T, s2 + .3 + j * .35, s2 + 1.1 + j * .35); if (u > 0) b += wafer(mix(720, 560 + j * 160, u), mix(470, 1000, u), 70, Y, up); }
        b += G(seg(T, s2 + 1.2, s2 + 1.8) * up, txt(720, 1110, 38, C.text, SB, '切成圓片，叫做基板', 'middle'));
        const F = [['住友電工', '日本', '約 42%', 0], ['AXT', '美國', '約 36%', 1], ['JX 金屬', '日本', '約 13%', 0]];
        F.forEach(([nm, cc, v, hot], i) => { const x = 210 + i * 330, o = seg(T, s3 + .2 + i * .25, s3 + .8 + i * .25); b += G(o, prop('factory', x, 600, 1.1) + txt(x, 750, 40, hot ? Y[0] : C.text, SB, nm, 'middle') + txt(x, 806, 36, C.sub, SB, v, 'middle')) + G(seg(T, s4 + .2 + i * .2, s4 + .8 + i * .2), txt(x, 870, 36, hot ? Y[0] : C.sub, SR, cc, 'middle')); });
        b += G(seg(T, s3 + 1, s3 + 1.6), txt(540, 1000, 40, C.text, SB, '三家合計約九成', 'middle'));
        return b; },
      // 缺三成；錢從 Lumentum 付到 AXT，換到 2031 年的基板
      T => { const s1 = at(3, 1), s2 = at(3, 2), s3 = at(3, 3), s4 = at(3, 4);
        let b = txt(90, 400, 34, C.sub, SR, '需要的雷射') + bar(330, 960, 388, GR[1], 30) + txt(90, 470, 34, C.sub, SR, '做得出來的') + bar(330, mix(330, 330 + 630 * .68, seg(T, .3, 1.5)), 458, Y[1], 30) + G(seg(T, 1.3, 1.9), txt(960, 530, 36, Y[0], SB, '缺口超過三成', 'end'));
        b += G(seg(T, s1 - .2, s1 + .5), prop('factory', 230, 820, 1.1) + txt(230, 960, 38, C.text, SB, 'Lumentum', 'middle') + txt(230, 1006, 32, C.sub, SR, '雷射廠', 'middle') + prop('factory', 850, 820, 1.1) + txt(850, 960, 38, Y[0], SB, 'AXT', 'middle') + txt(850, 1006, 32, C.sub, SR, '基板廠', 'middle'));
        for (let j = 0; j < 6; j++) { const u = seg(T, s2 + .2 + j * .2, s2 + 1.2 + j * .2); if (u > 0 && u < 1) b += coin(mix(320, 760, u), 780 - Math.sin(u * 3.14) * 120, 30, Y, Math.min(1, u * 5, (1 - u) * 5)); }
        b += G(seg(T, s3, s3 + .6), txt(540, 640, 44, Y[0], SB, '4350 萬美元押金', 'middle'));
        const p = seg(T, s4 + .2, s4 + 1.4); b += G(seg(T, s4, s4 + .4), at2(mix(850, 540, p), mix(700, 860, p), .9, prop('paper', 0, 0, 1.2))) + G(seg(T, s4 + 1.2, s4 + 1.8), txt(540, 1100, 40, C.text, SB, '基板保留到 2031 年', 'middle'));
        return b; },
      // 三條跑道：誰先到
      T => { const s1 = at(4, 1), s2 = at(4, 2), s3 = at(4, 3), x0 = 300, x1 = 980, X = y => mix(x0, x1, (y - 2026) / 4.3);
        let b = ''; [2026, 2027, 2028, 2029, 2030].forEach(y => { b += `<path d="M${n(X(y))} 430V1010" stroke="#3A466A" stroke-width="2.5" stroke-dasharray="8 9"/>` + txt(X(y), 1060, 34, C.sub, SB, y, 'middle'); });
        const R = [['住友電工', 2028.3, '2028 年度', 0, .2], ['JX 金屬', 2030.3, '2030 年度', 0, .5], ['AXT', 2026.95, '2026 年底', 1, 0]];
        R.forEach(([nm, end, lab, hot, d], i) => { const y = 530 + i * 190, t0 = hot ? s2 : .3 + d, run = seg(T, t0, t0 + (hot ? 1 : 2.2)); b += txt(80, y + 12, 38, hot ? Y[0] : C.text, SB, nm) + G(hot ? seg(T, s2 - .3, s2) : 1, bar(X(2026), mix(X(2026), X(end), run), y, hot ? Y[1] : GR[1], 26) + G(seg(T, t0 + (hot ? .8 : 1.8), t0 + (hot ? 1.3 : 2.4)), txt(X(end), y - 34, 32, hot ? Y[0] : C.sub, SB, lab, 'middle')));
          if (hot) b += G(seg(T, s3, s3 + .6), txt(X(2026.95) + 30, y + 64, 36, Y[0], SB, '產能是前一年的 3 倍')); });
        b += G(seg(T, s1, s1 + .6) * (1 - seg(T, s2 - .4, s2)), txt(640, 410, 34, C.sub, SR, '日本兩家的擴產完成時間', 'middle'));
        return b; },
      // AXT 的工廠從美國搬到中國，1998 到 2004
      T => { const s1 = at(5, 1), s2 = at(5, 2), s3 = at(5, 3), mv = seg(T, s2, s3 + .9), x = mix(270, 810, mv);
        let b = region(60, 380, 420, 620, '美國') + region(600, 380, 420, 620, '中國', 1, seg(T, s1, s1 + .5) > .5);
        b += prop('office', 270, 560, .9) + txt(270, 680, 36, C.text, SB, 'AXT 公司', 'middle');
        b += G(1, prop('factory', x, 880, .8)) + G(seg(T, s1 - .2, s1 + .5), txt(x, 980, 32, Y[0], SB, '工廠', 'middle'));
        const tl = seg(T, s2, s3 + .9); b += bar(200, 880, 1060, GR[2], 14) + bar(200, mix(200, 880, tl), 1060, Y[1], 14) + G(seg(T, s2, s2 + .5), txt(200, 1120, 34, C.text, SB, '1998 開始搬', 'middle')) + G(seg(T, s3, s3 + .5), txt(880, 1120, 34, Y[0], SB, '2004 全部搬完', 'middle'));
        return b; },
      // 出口管制：四個地方打勾，美國卡在牆前
      T => { const s1 = at(6, 1), s2 = at(6, 2), s3 = at(6, 3), s4 = at(6, 4), s5 = at(6, 5), s6 = at(6, 6), D = ['日本', '歐洲', '英國', '加拿大', '美國'];
        let b = region(60, 420, 340, 660, '中國') + prop('factory', 230, 700, .9) + txt(230, 815, 34, C.text, SB, 'AXT 的工廠', 'middle');
        b += G(seg(T, .2, .8), txt(230, 540, 34, C.sub, SR, '2025 年 2 月起', 'middle'));
        b += wall(470, 420, 1080, seg(T, s1, s1 + .6)) + G(seg(T, s1 + .3, s1 + .9), txt(470, 390, 34, Y[0], SB, '出口管制', 'middle'));
        b += G(seg(T, s2, s2 + .6), at2(230, 940, .8, prop('paper', 0, 0, 1.2)) + txt(230, 1050, 32, C.text, SB, '每批都要許可', 'middle'));
        D.forEach((d, i) => { const y = 470 + i * 140, us = i === 4; b += G(seg(T, s3 - .4 + i * .1, s3 + .2 + i * .1), panel(680, y, 340, 104, 1) + txt(720, y + 66, 38, us ? Y[0] : C.text, SB, d));
          const t0 = us ? s5 : s3 + .3 + i * .35, u = seg(T, t0, t0 + 1.1), stop = us ? .45 : 1, xx = mix(400, 940, u * stop); if (T > t0) b += wafer(xx, y + 52 - Math.sin(u * 3.14) * 30, 34);
          if (!us) b += tick(990, y + 56, seg(T, s4 + i * .2, s4 + .4 + i * .2)); else b += G(seg(T, s6, s6 + .5), txt(990, y + 70, 54, Y[0], SB, '?', 'middle')); });
        return b; },
      // 營收：7340 萬 vs 北美 70 萬
      T => { const s1 = at(7, 1), s2 = at(7, 2), B = 1060, H = 560, h1 = H * seg(T, s1, s1 + 1.2), h2 = Math.max(2, H * 70 / 7340) * seg(T, s2 + .2, s2 + .8);
        let b = `<rect x="200" y="${n(B - h1)}" width="240" height="${n(h1)}" rx="10" fill="${GR[1]}"/>` + txt(320, B + 56, 38, C.text, SB, '全部營收', 'middle') + G(seg(T, s1 + .8, s1 + 1.4), txt(320, B - H - 30, 40, C.text, SB, '7340 萬美元', 'middle'));
        b += G(seg(T, s2, s2 + .4), `<rect x="640" y="${n(B - h2)}" width="240" height="${n(Math.max(h2, 1))}" rx="3" fill="${Y[1]}"/>` + txt(760, B + 56, 38, Y[0], SB, '賣到北美', 'middle')) + G(seg(T, s2 + .7, s2 + 1.3), txt(760, B - 60, 44, Y[0], SB, '70 萬', 'middle'));
        b += G(seg(T, .2, .7), txt(540, 400, 34, C.sub, SR, 'AXT，2026 年第三季', 'middle'));
        return b; },
      // 兩條時間軸：美國雷射新廠 vs 日本基板新產能
      T => { const s1 = at(8, 1), s2 = at(8, 2), s3 = at(8, 3), s4 = at(8, 4), s5 = at(8, 5), s6 = at(8, 6), x0 = 120, x1 = 970, X = y => mix(x0, x1, (y - 2026) / 4.5);
        let b = ''; [2026, 2027, 2028, 2029, 2030].forEach(y => { b += G(seg(T, s1, s1 + .6), `<path d="M${n(X(y))} 500V1000" stroke="#3A466A" stroke-width="2.5" stroke-dasharray="8 9"/>` + txt(X(y), 1050, 34, C.sub, SB, y, 'middle')); });
        b += G(seg(T, s2 - .2, s2 + .4), txt(x0, 580, 38, C.text, SB, 'Lumentum 美國新廠')) + bar(X(2026), mix(X(2026), X(2028.05), seg(T, s2 + .3, s3 + .9)), 640, Y[1], 30) + G(seg(T, s3 + .6, s3 + 1.2), txt(X(2028.05), 700, 32, Y[0], SB, '2028 年初有營收', 'middle'));
        b += G(seg(T, s4 - .2, s4 + .4), txt(x0, 820, 38, C.text, SB, '日本基板新產能')) + bar(X(2026), mix(X(2026), X(2030.3), seg(T, s5, s5 + 1.6)), 880, GR[1], 30) + G(seg(T, s5 + .9, s5 + 1.5), txt(X(2028.4), 940, 32, C.sub, SB, '2028 年度', 'middle') + txt(X(2030.2), 940, 32, C.sub, SB, '2030 年度', 'end'));
        b += G(seg(T, s6, s6 + .8), `<rect x="${n(X(2027.8))}" y="520" width="${n(X(2028.6) - X(2027.8))}" height="460" rx="16" fill="${Y[0]}" opacity=".12" stroke="${Y[1]}" stroke-width="3"/>`);
        return b; },
      // 合約：不可抗力、拿不到許可不算、中國以外、2027 年第一季起可以解約
      T => { const s1 = at(9, 1), s2 = at(9, 2), s3 = at(9, 3), s4 = at(9, 4), s5 = at(9, 5), DK = '#1C263D';
        let b = doc(160, 340, 760, 820, seg(T, .1, .7)) + G(seg(T, .3, .9), txt(540, 420, 40, DK, SB, 'Coherent 和 AXT 的合約', 'middle'));
        b += G(seg(T, s1, s1 + .6), txt(220, 520, 36, DK, SB, '不可抗力') + txt(220, 572, 32, '#5D6479', SR, '像天災那種，沒辦法的意外'));
        b += G(seg(T, s2, s2 + .6), txt(220, 680, 36, DK, SB, '拿不到出口許可') + txt(760, 680, 36, Y[2], SB, '不算', 'middle'));
        b += G(seg(T, s3, s3 + .6), txt(220, 800, 36, DK, SB, 'AXT 要準備') + txt(220, 852, 36, DK, SB, '在中國以外生產'));
        b += G(seg(T, s4, s4 + .6), txt(220, 970, 36, DK, SB, '2027 年第一季起，都做不到'));
        const st = seg(T, s5, s5 + .7); b += G(st, `<g transform="translate(700 1060) rotate(-8) scale(${n(mix(1.4, 1, st))})"><rect x="-130" y="-48" width="260" height="96" rx="12" fill="none" stroke="${Y[1]}" stroke-width="6"/>` + txt(0, 16, 44, Y[1], SB, '可以解約', 'middle') + '</g>');
        return b; },
      // 結論：不是停工，是選擇變少、價格變高
      T => { const s1 = at(10, 1), s2 = at(10, 2), s3 = at(10, 3), s4 = at(10, 4), s5 = at(10, 5), fade = 1 - seg(T, s5 - .3, s5 + .2);
        let b = G(seg(T, s1, s1 + .5) * fade, prop('factory', 220, 560, 1) + txt(220, 690, 34, C.sub, SR, '工廠停工', 'middle') + `<path d="M150 500l140 120M290 500l-140 120" stroke="${GR[1]}" stroke-width="6" stroke-linecap="round"/>`);
        ['住友電工', 'JX 金屬', 'AXT'].forEach((nm, i) => { const gone = i === 2 ? seg(T, s2 + .5, s2 + 1.2) : 0; b += G(seg(T, s2 - .2, s2 + .4) * fade * (1 - gone * .75), panel(450, 470 + i * 96, 300, 76, 1) + txt(600, 520 + i * 96, 34, C.text, SB, nm, 'middle')); });
        b += G(seg(T, s2 + .9, s2 + 1.5) * fade, txt(600, 790, 34, Y[0], SB, '能選的變少', 'middle'));
        const B = 1060, p = seg(T, s4, s4 + 1.2); b += G(seg(T, s3, s3 + .5) * fade, `<rect x="800" y="${n(B - 60)}" width="90" height="60" rx="8" fill="${GR[1]}"/>` + txt(845, B + 44, 30, C.sub, SR, '管制前', 'middle'));
        b += G(seg(T, s4 - .1, s4 + .3) * fade, `<rect x="910" y="${n(B - 60 * mix(1, 3.5, p))}" width="90" height="${n(60 * mix(1, 3.5, p))}" rx="8" fill="${Y[1]}"/>` + txt(955, B + 44, 30, Y[0], SB, '現在', 'middle')) + G(seg(T, s4 + .9, s4 + 1.4) * fade, txt(900, 800, 36, Y[0], SB, '+250%', 'middle') + txt(900, 846, 28, C.sub, SR, '6 吋基板', 'middle'));
        b += G(seg(T, s5, s5 + .8), wafer(540, 640, 120) + txt(540, 860, 46, Y[0], SB, 'AI 的光', 'middle') + txt(540, 930, 40, C.text, SB, '卡在一片在中國做的圓片', 'middle'));
        return b; },
    ],
    sfx: at => { const L = [], add = (...a) => L.push(a);
      add('note', at(0, 1) + .3, 1, .4, 2); add('note', at(0, 3) + .3, 1, -.4, 4); add('swish', at(0, 4) + .2, 1, 0, 1.2); add('thud', at(0, 4) + 1.4, 1, 0);
      for (let i = 0; i < 6; i++) add('tick', at(1, 1) + i * .3, .7, -.3 + i * .1, i); add('swish', at(1, 3), 1, 0, 1); add('chord', at(1, 4) + .3, .7, -.3, [277.2, 415.3, 554.4]);
      add('thud', at(2, 1) + .2, .8); for (let i = 0; i < 3; i++) add('tick', at(2, 2) + .5 + i * .35, 1, -.2 + i * .2, 3 + i); for (let i = 0; i < 3; i++) add('note', at(2, 3) + .3 + i * .25, .9, -.4 + i * .4, i);
      add('rumble', .5, .5, 0, 1.2); for (let i = 0; i < 6; i++) add('tick', at(3, 2) + .5 + i * .2, 1, -.3 + i * .12, i); add('note', at(3, 4) + .4, 1, 0, 5);
      add('swish', at(4, 0) + .3, .8, -.3, 2); add('swish', at(4, 2), 1, .3, 1); add('chord', at(4, 3), .7, .2, [220, 277.2, 329.6]);
      add('swish', at(5, 2), 1.2, 0, 2.2); add('thud', at(5, 3) + .9, .9, .3);
      add('thud', at(6, 1) + .4, 1, -.1); for (let i = 0; i < 4; i++) add('note', at(6, 4) + i * .2, .9, .4, 2 + i); add('thud', at(6, 5) + .6, .8, .4); add('rumble', at(6, 6), .4, .3, 1.4);
      add('rumble', at(7, 1), .4, -.3, 1.2); add('tick', at(7, 2) + .6, 1, .3, 1);
      add('swish', at(8, 2) + .3, .9, 0, 1.4); add('swish', at(8, 4), .9, 0, 1.6); add('chord', at(8, 6) + .3, .8, 0, [220, 277.2, 329.6]);
      add('tick', at(9, 1), .8, 0, 2); add('thud', at(9, 2) + .5, .8, .3); add('tick', at(9, 3), .8, 0, 3); add('thud', at(9, 5) + .5, 1, .2);
      add('thud', at(10, 1), .7, -.4); add('note', at(10, 2) + .5, .9, 0, 1); add('swish', at(10, 4), 1, .4, 1.2); add('chord', at(10, 5) + .4, 1, 0, [220, 329.6, 440]); return L; },
  };
};
