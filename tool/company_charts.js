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
    + (rows.length >= 6 ? '' : '<div style="display:flex;gap:6px;margin-top:8px">' + rows.map(r => '<span style="flex:1;min-width:0;font-size:12px;line-height:1.3;text-align:center;color:var(--ink2);font-weight:600;overflow-wrap:normal">' + esc(r.short || r.name) + '</span>').join('') + '</div>') + '</div>'
    + '<div style="padding:0 18px 12px">' + legend(rows, total, fmtRight) + '</div>';
}

// 金流圖：左邊是營收來源，中間是總營收，右邊是錢的去向（成本、費用、稅與其他、淨利）
// left / right：[{ name, v, c, label }]，兩邊加總要相等
function sankey(left, mid, right, opt) {
  const W = 640, H = opt.h || 360, nodeW = 14, gap = 8, fs = opt.fs || 22, lh = fs * 2 + 8;
  const total = left.reduce((a, r) => a + r.v, 0);
  // 每個節點至少留一個標籤的高度，標籤永遠對齊自己的節點；比例 k 兩邊共用（流量寬度才一致）
  const kFor = arr => {
    let k = (H - gap * (arr.length - 1)) / total;
    for (let i = 0; i < 6; i++) {
      const small = arr.filter(r => r.v * k < lh), big = arr.filter(r => r.v * k >= lh);
      const room = H - gap * (arr.length - 1) - small.length * lh;
      if (!big.length || room <= 0) break;
      k = room / big.reduce((a, r) => a + r.v, 0);
    }
    return k;
  };
  const k = Math.min(kFor(left), kFor(right));
  const place = arr => {
    const slots = arr.map(r => Math.max(r.v * k, lh));
    let y = (H - (slots.reduce((a, b) => a + b, 0) + gap * (arr.length - 1))) / 2;
    return arr.map((r, i) => { const o = Object.assign({ h: r.v * k, slot: y, sh: slots[i] }, r); o.y = y + (slots[i] - o.h) / 2; y += slots[i] + gap; return o; });
  };
  const L = place(left), Rr = place(right);
  const xL = 0, xM = W / 2 - nodeW / 2, xR = W - nodeW;
  const midH = total * k, midY = (H - midH) / 2;
  const band = (x0, y0, h0, x1, y1, h1, color, op) => {
    const cx = (x0 + x1) / 2;
    return '<path d="M' + x0 + ' ' + y0.toFixed(1) + ' C' + cx + ' ' + y0.toFixed(1) + ' ' + cx + ' ' + y1.toFixed(1) + ' ' + x1 + ' ' + y1.toFixed(1)
      + ' L' + x1 + ' ' + (y1 + h1).toFixed(1) + ' C' + cx + ' ' + (y1 + h1).toFixed(1) + ' ' + cx + ' ' + (y0 + h0).toFixed(1) + ' ' + x0 + ' ' + (y0 + h0).toFixed(1) + ' Z" style="fill:' + color + ';opacity:' + op + '"/>';
  };
  let out = '', yIn = midY;
  for (const n of L) { out += band(xL + nodeW, n.y, n.h, xM, yIn, n.h, n.c, 0.4); yIn += n.h; }
  let yOut = midY;
  for (const n of Rr) { out += band(xM + nodeW, yOut, n.h, xR, n.y, n.h, n.c, 0.45); yOut += n.h; }
  const rect = (x, n) => '<rect x="' + x + '" y="' + n.y.toFixed(1) + '" width="' + nodeW + '" height="' + Math.max(2, n.h).toFixed(1) + '" rx="3" style="fill:' + n.c + '"><title>' + esc(n.label + ' ' + (n.label2 || '')) + '</title></rect>';
  const nodes = L.map(n => rect(xL, n)).join('') + '<rect x="' + xM + '" y="' + midY.toFixed(1) + '" width="' + nodeW + '" height="' + midH.toFixed(1) + '" rx="3" style="fill:var(--ink)"/>' + Rr.map(n => rect(xR, n)).join('');
  const lab = (x, n, a) => { const cy = n.slot + n.sh / 2; return '<text x="' + x + '" y="' + (cy - 2).toFixed(1) + '" text-anchor="' + a + '" style="fill:var(--ink);font-size:' + fs + 'px;font-weight:700">' + esc(n.label)
    + (n.label2 ? '<tspan x="' + x + '" dy="' + (fs + 2) + '" style="fill:var(--muted);font-weight:600">' + esc(n.label2) + '</tspan>' : '') + '</text>'; };
  const labels = L.map(n => lab(xL + nodeW + 8, n, 'start')).join('') + Rr.map(n => lab(xR - 8, n, 'end')).join('')
    + '<text x="' + W / 2 + '" y="' + (midY - 12).toFixed(1) + '" text-anchor="middle" style="fill:var(--ink);font-size:' + fs + 'px;font-weight:800">' + esc(mid.label) + '</text>'
    + '<text x="' + W / 2 + '" y="' + (midY + midH + fs + 8).toFixed(1) + '" text-anchor="middle" style="fill:var(--muted);font-size:' + (fs - 2) + 'px;font-weight:700">' + esc(mid.label2) + '</text>';
  return '<svg viewBox="0 -' + (fs + 18) + ' ' + W + ' ' + (H + 2 * fs + 40) + '" width="100%" role="img" aria-label="' + esc(opt.aria) + '" style="display:block;max-width:100%">' + out + nodes + labels + '</svg>';
}

module.exports = { COLORS, fold, donut, columns, legend, sankey, esc };
