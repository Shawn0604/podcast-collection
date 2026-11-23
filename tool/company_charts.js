// 財報分析頁的圖（內嵌 SVG，沒有外部套件）：金流圖、圓環圖、柱狀圖。tool/company_pages.js 用。
// 顏色用 CSS 變數 --c1～--c5、--c0（其他）、--cost、--profit，深淺色在頁面的 <style> 定義（見 COLORS），
// 配色經 dataviz 的 validate_palette.js 檢查過（淺色、深色各一組）；每張圖旁邊都有文字清單（名稱、比重、金額），不只靠顏色辨識。
'use strict';
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COLORS = '<style>.cc{--c1:#16855A;--c2:#D08A1E;--c3:#2A7FB8;--c4:#8DBE3F;--c5:#8E6BB8;--c0:#A3ADA8;--cost:#C9D1CD;--profit:#16855A}'
  + '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .cc{--c1:#1A9A68;--c2:#C07818;--c3:#3B8BD0;--c4:#6F9E2A;--c5:#9277C4;--c0:#5F6B66;--cost:#3A4A44;--profit:#1A9A68}}'
  + ':root[data-theme="dark"] .cc{--c1:#1A9A68;--c2:#C07818;--c3:#3B8BD0;--c4:#6F9E2A;--c5:#9277C4;--c0:#5F6B66;--cost:#3A4A44;--profit:#1A9A68}</style>';

// 前 5 項各一種顏色；第 6 項用灰色；7 項以上把第 6 項起併成「其他」（灰色）
function fold(rows, en) {
  const s = rows.slice().sort((a, b) => b.v - a.v);
  const head = s.slice(0, 5).map((r, i) => Object.assign({ c: 'var(--c' + (i + 1) + ')' }, r));
  const tail = s.slice(5);
  if (!tail.length) return head;
  if (tail.length === 1) return head.concat([Object.assign({ c: 'var(--c0)' }, tail[0])]);
  return head.concat([{ name: en ? 'Other' : '其他', v: tail.reduce((a, r) => a + r.v, 0), c: 'var(--c0)', items: tail }]);
}

// 圓環圖：中間寫總數，右邊（窄螢幕在下面）是圖例清單
function donut(rows, centerTop, centerBig, fmtRight) {
  const total = rows.reduce((a, r) => a + r.v, 0);
  const R = 90, r0 = 58, cx = 100, cy = 100;
  let a0 = -Math.PI / 2;
  const gap = rows.length > 1 ? 0.012 : 0;
  const arcs = rows.map(r => {
    const a1 = a0 + 2 * Math.PI * r.v / total;
    const s = a0 + gap, e = Math.max(s + 0.001, a1 - gap), large = e - s > Math.PI ? 1 : 0;
    const p = (rad, ang) => (cx + rad * Math.cos(ang)).toFixed(2) + ' ' + (cy + rad * Math.sin(ang)).toFixed(2);
    a0 = a1;
    return '<path d="M' + p(R, s) + ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + p(R, e) + ' L' + p(r0, e) + ' A' + r0 + ' ' + r0 + ' 0 ' + large + ' 0 ' + p(r0, s) + ' Z" style="fill:' + r.c + '"><title>' + esc(r.name + ' ' + (r.v / total * 100).toFixed(0) + '%') + '</title></path>';
  }).join('');
  const svg = '<svg viewBox="0 0 200 200" width="190" height="190" role="img" aria-label="' + esc(rows.map(r => r.name + ' ' + (r.v / total * 100).toFixed(0) + '%').join('、')) + '" style="flex:none;display:block">' + arcs
    + '<text x="100" y="92" text-anchor="middle" style="fill:var(--muted);font-size:13px;font-weight:700">' + esc(centerTop) + '</text>'
    + '<text x="100" y="116" text-anchor="middle" style="fill:var(--ink);font-size:19px;font-weight:800">' + esc(centerBig) + '</text></svg>';
  return '<div style="display:flex;flex-wrap:wrap;gap:18px 26px;align-items:center;justify-content:center;padding:18px">' + svg + legend(rows, total, fmtRight) + '</div>';
}

// 圖例清單：色塊、名稱、比重、金額（圖旁的文字讓色弱讀者也看得懂）
function legend(rows, total, fmtRight) {
  return '<div style="flex:1;min-width:220px">' + rows.map(r => '<div style="display:flex;gap:10px;align-items:baseline;padding:7px 0;border-top:1px solid var(--hair)">'
    + '<span style="flex:none;width:12px;height:12px;border-radius:3px;background:' + r.c + ';transform:translateY(1px)"></span>'
    + '<span style="flex:1;min-width:0;font-weight:600">' + esc(r.name) + (r.sub ? '<span class="muted" style="display:block;font-size:12.5px;font-weight:500">' + esc(r.sub) + '</span>' : '') + '</span>'
    + '<span style="flex:none;text-align:right;font-variant-numeric:tabular-nums"><b>' + (r.v / total * 100 < 0.5 ? '<1' : (r.v / total * 100).toFixed(0)) + '%</b>'
    + (fmtRight ? '<span class="muted" style="display:block;font-size:12.5px">' + esc(fmtRight(r)) + '</span>' : '') + '</span></div>').join('') + '</div>';
}

// 柱子下的簡稱放得下才寫：以 320px 手機估算每欄寬度，英文最長的一個字（約 6.8px／字母）要放得進一欄；中文可以任意換行。放不下就只看下面同色的清單
function namesFit(rows) {
  if (rows.length >= 6) return false;
  const colW = (290 - 6 * (rows.length - 1)) / rows.length;
  return rows.every(r => Math.max(0, ...String(r.short || r.name).split(/[\s⺀-￯]+/).map(w => w.length)) * 6.8 <= colW);
}
// 柱狀圖：由大到小，柱子上寫比重，下面寫簡稱（6 欄以上不寫簡稱，名稱看下面同色的清單）
function columns(rows, fmtRight) {
  const total = rows.reduce((a, r) => a + r.v, 0), max = Math.max(...rows.map(r => r.v));
  const cols = rows.map(r => {
    const pct = r.v / total * 100, h = Math.max(2, r.v / max * 100);
    return '<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px">'
      + '<div style="height:150px;width:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">'
      + '<b style="font-size:14px;font-variant-numeric:tabular-nums;margin-bottom:4px">' + (pct < 0.5 ? '<1' : pct.toFixed(0)) + '%</b>'
      + '<div title="' + esc(r.name) + '" style="width:72%;max-width:56px;height:' + h.toFixed(1) + '%;background:' + r.c + ';border-radius:4px 4px 0 0"></div></div>'
      + '<span style="font-size:12px;line-height:1.3;text-align:center;color:var(--ink2);font-weight:600;word-break:break-word">' + esc(r.short || r.name) + '</span></div>';
  }).join('');
  return '<div style="padding:18px 14px 6px"><div style="display:flex;gap:6px;align-items:flex-end;border-bottom:1px solid var(--hair);padding-bottom:0">' + cols.replace(/<span style="font-size:12px[^>]*>[^<]*<\/span>/g, '') + '</div>'
    + (!namesFit(rows) ? '' : '<div style="display:flex;gap:6px;margin-top:8px">' + rows.map(r => '<span style="flex:1;min-width:0;font-size:12px;line-height:1.3;text-align:center;color:var(--ink2);font-weight:600;overflow-wrap:normal">' + esc(r.short || r.name) + '</span>').join('') + '</div>') + '</div>'
    + '<div style="padding:0 18px 12px">' + legend(rows, total, fmtRight) + '</div>';
}

// 金流圖：左邊是營收來源，中間是總營收，右邊是錢的去向（成本、費用、稅與其他、淨利）
// left / right：[{ v, c, label, label2 }]，兩邊加總要相等。
// 文字是 HTML（固定 13px，跟內文一樣大，不會隨螢幕寬度放大縮小）；流帶是 SVG，只在水平方向拉伸（preserveAspectRatio="none"），
// 垂直方向用實際像素排版，所以每個節點至少留一個標籤的高度，標籤永遠對齊自己的節點
function sankey(left, mid, right, opt) {
  const gap = 8, nodeW = 10, LABW = 108;
  const total = left.reduce((a, r) => a + r.v, 0);
  // 每個標籤要多高：名稱在手機上最寬約 LABW 像素（中文字約 13px、英數約 7px），超過就換行；下面再一行金額或比重
  const textW = t => [...String(t)].reduce((a, ch) => a + (/[\u2E80-\uFFEF]/.test(ch) ? 13.2 : 7.4), 0);
  const need = r => 18 + 17 * Math.max(1, Math.ceil(textW(r.label) / LABW)) + 6;
  left.forEach(r => { r.min = need(r); }); right.forEach(r => { r.min = need(r); });
  const sumMin = arr => arr.reduce((a, r) => a + r.min, 0) + gap * (arr.length - 1);
  const H = Math.max(opt.h || 300, sumMin(left), sumMin(right));
  // 比例 k 兩邊共用（流帶寬度才一致）
  const kFor = arr => {
    let k = (H - gap * (arr.length - 1)) / total;
    for (let i = 0; i < 8; i++) {
      const small = arr.filter(r => r.v * k < r.min), big = arr.filter(r => r.v * k >= r.min);
      const room = H - gap * (arr.length - 1) - small.reduce((a, r) => a + r.min, 0);
      if (!big.length || room <= 0) break;
      k = room / big.reduce((a, r) => a + r.v, 0);
    }
    return k;
  };
  const k = Math.min(kFor(left), kFor(right));
  const place = arr => {
    const slots = arr.map(r => Math.max(r.v * k, r.min));
    let y = (H - (slots.reduce((a, b) => a + b, 0) + gap * (arr.length - 1))) / 2;
    return arr.map((r, i) => { const o = Object.assign({ h: r.v * k, slot: y, sh: slots[i] }, r); o.y = y + (slots[i] - o.h) / 2; y += slots[i] + gap; return o; });
  };
  const L = place(left), Rr = place(right);
  const midH = total * k, midY = (H - midH) / 2;
  // 流帶：x 用 0–1000（跟著寬度拉伸），y 用像素
  const band = (x0, y0, h0, x1, y1, h1, color, op) => {
    const cx = (x0 + x1) / 2, f = v => v.toFixed(1);
    return '<path d="M' + x0 + ' ' + f(y0) + ' C' + cx + ' ' + f(y0) + ' ' + cx + ' ' + f(y1) + ' ' + x1 + ' ' + f(y1)
      + ' L' + x1 + ' ' + f(y1 + h1) + ' C' + cx + ' ' + f(y1 + h1) + ' ' + cx + ' ' + f(y0 + h0) + ' ' + x0 + ' ' + f(y0 + h0) + ' Z" style="fill:' + color + ';opacity:' + op + '"/>';
  };
  let paths = '', yIn = midY;
  for (const n of L) { paths += band(0, n.y, n.h, 500, yIn, n.h, n.c, 0.38); yIn += n.h; }
  let yOut = midY;
  for (const n of Rr) { paths += band(500, yOut, n.h, 1000, n.y, n.h, n.c, 0.42); yOut += n.h; }
  const box = (css, color, title) => '<span title="' + esc(title) + '" style="position:absolute;' + css + ';width:' + nodeW + 'px;border-radius:3px;background:' + color + '"></span>';
  const nodes = L.map(n => box('left:0;top:' + n.y.toFixed(1) + 'px;height:' + Math.max(2, n.h).toFixed(1) + 'px', n.c, n.label + ' ' + (n.label2 || ''))).join('')
    + box('left:calc(50% - ' + nodeW / 2 + 'px);top:' + midY.toFixed(1) + 'px;height:' + midH.toFixed(1) + 'px', 'var(--ink)', mid.label)
    + Rr.map(n => box('right:0;top:' + n.y.toFixed(1) + 'px;height:' + Math.max(2, n.h).toFixed(1) + 'px', n.c, n.label + ' ' + (n.label2 || ''))).join('');
  const lab = (n, side) => '<span style="position:absolute;' + side + ':' + (nodeW + 8) + 'px;top:' + (n.slot + n.sh / 2).toFixed(1) + 'px;transform:translateY(-50%);text-align:' + side
    + ';line-height:1.3;max-width:calc(50% - ' + (nodeW + 26) + 'px)"><b style="display:block;font-size:13px;color:var(--ink)">' + esc(n.label) + '</b>'
    + (n.label2 ? '<span style="display:block;font-size:12.5px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums">' + esc(n.label2) + '</span>' : '') + '</span>';
  const labels = L.map(n => lab(n, 'left')).join('') + Rr.map(n => lab(n, 'right')).join('')
    + '<span style="position:absolute;left:50%;top:' + (H + 12) + 'px;transform:translateX(-50%);text-align:center;line-height:1.35;white-space:nowrap">'
    + '<b style="display:block;font-size:13.5px;color:var(--ink);font-variant-numeric:tabular-nums">' + esc(mid.label) + '</b>'
    + '<span style="display:block;font-size:12px;font-weight:600;color:var(--muted)">' + esc(mid.label2) + '</span></span>';
  return '<div role="img" aria-label="' + esc(opt.aria) + '" style="position:relative;height:' + (H + 52) + 'px;margin:18px auto 14px;max-width:760px">'
    + '<svg viewBox="0 0 1000 ' + H + '" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;top:0;width:100%;height:' + H + 'px;display:block">' + paths + '</svg>'
    + nodes + labels + '</div>';
}

// 一般的直條圖（例如每季營收）：rows [{ label, value, v, strong }]；文字固定大小，柱子高度依數值
function bars(rows, aria) {
  const max = Math.max(...rows.map(r => r.v));
  return '<div role="img" aria-label="' + esc(aria) + '" style="display:flex;gap:5px;align-items:flex-end;max-width:760px;margin:0 auto">' + rows.map(r =>
    '<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center">'
    + '<div style="height:150px;width:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">'
    + '<span style="font-size:11px;font-variant-numeric:tabular-nums;margin-bottom:4px;white-space:nowrap;color:var(--' + (r.strong ? 'ink);font-weight:800' : 'muted);font-weight:600') + '">' + esc(r.value) + '</span>'
    + '<div style="width:100%;max-width:44px;height:' + Math.max(2, r.v / max * 100).toFixed(1) + '%;background:var(--hi);opacity:' + (r.strong ? 1 : 0.5) + ';border-radius:4px 4px 0 0"></div></div>'
    + '<span style="font-size:11px;color:var(--muted);margin-top:6px;white-space:nowrap">' + esc(r.label) + '</span></div>').join('') + '</div>';
}

module.exports = { COLORS, fold, donut, columns, legend, sankey, bars, esc };
