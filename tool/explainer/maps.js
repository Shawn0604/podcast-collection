// 解說影片 v6 的地圖：用 Natural Earth 國界（world-atlas 套件，公共領域資料）預先算好 SVG 路徑，交給 player.html 畫。
// 稿子裡的地圖元素：{"type":"map","view":[西經,南緯,東經,北緯],"height":640,
//   "groups":[{"names":["Vietnam",...],"at":句,"tone":"red|acc"}], "labels":[{"name":"Taiwan","text":"台灣","sub":"15%","at":句,"big":true}],
//   "arc":{"from":"Taiwan","to":[0.98,0.08],"text":"美國","sub":"...","at":句}}  國名用 world-atlas 的英文名
const { feature } = require('topojson-client');
const d3 = require('d3-geo');
const WORLD = require('world-atlas/countries-50m.json');
const W = 952;

function buildMap(el) {
  const H = el.height || 640;
  const all = feature(WORLD, WORLD.objects.countries).features;
  const [x0, y0, x1, y1] = el.view;
  // 用四個角點來對齊畫面（多邊形會有繞向問題，被當成「整個地球減掉這一塊」）
  const box = { type: 'MultiPoint', coordinates: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] };
  const proj = d3.geoMercator().fitExtent([[0, 0], [W, H]], box);
  const path = d3.geoPath(proj);
  const byName = n => {
    const f = all.find(f => f.properties.name === n);
    if (!f) throw new Error('地圖找不到國家：' + n);
    return f;
  };
  // 只留畫面附近的國家，路徑精度取到 0.1px
  const near = all.filter(f => { const [[a, b], [c, d]] = path.bounds(f); return c > -50 && a < W + 50 && d > -50 && b < H + 50; });
  const round = s => (s || '').replace(/\d+\.\d+/g, m => (+m).toFixed(1));
  const base = round(near.map(f => path(f)).join(''));
  const groups = (el.groups || []).map(g => ({ at: g.at, tone: g.tone || 'red', d: round(g.names.map(n => path(byName(n))).join('')) }));
  const pt = n => {
    const f = byName(n);
    // 小國（新加坡）用面積最大那一塊的中心
    return path.centroid(f).map(v => +v.toFixed(1));
  };
  const labels = (el.labels || []).map(l => ({ ...l, xy: l.lonlat ? proj(l.lonlat).map(v => +v.toFixed(1)) : pt(l.name) }));
  let arc = null;
  if (el.arc) {
    const [ax, ay] = pt(el.arc.from), bx = el.arc.to[0] * W, by = el.arc.to[1] * H;
    const cx = (ax + bx) / 2 + 40, cy = Math.min(ay, by) - 120;
    arc = { ...el.arc, d: `M${ax},${ay} Q${cx.toFixed(1)},${cy.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`, end: [bx, by] };
  }
  return { w: W, h: H, base, groups, labels, arc };
}

// 獨立短片大數字下面的小地圖（2026-12-29）：稿子只寫 groups（國名）和 labels（中文），不寫 view。範圍、標籤位置由這裡算，寫稿的人看不到畫面，不用猜座標。
//   範圍＝剛好框住點到的國家（跨太平洋會從太平洋那邊框）；大國的字寫在國家裡面，小國寫在旁邊，太小的加一個圓點；labels 用 lonlat 的地點（海峽、城市）也是圓點
const MINI = { W: 952, H: 340, FONT: 40, MAX: 1100 };
function buildMini(el) {
  const { W, H, FONT, MAX } = MINI, all = feature(WORLD, WORLD.objects.countries).features, r1 = v => +v.toFixed(1);
  const names = [...new Set((el.groups || []).flatMap(g => g.names || []))], labels = el.labels || [];
  const find = n => { const f = all.find(f => f.properties.name === n); if (!f) throw new Error('地圖找不到國家：' + n); return f; };
  // 框範圍只看本土（最大那塊，加上有它四分之一大的），不然法國會框到南美洲、美國會框到阿拉斯加
  const main = n => { const g = find(n).geometry, P = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(c => ({ type: 'Polygon', coordinates: c })), a = P.map(p => d3.geoArea(p)), m = Math.max(...a); return { type: 'MultiPolygon', coordinates: P.filter((_, i) => a[i] > m / 4).map(p => p.coordinates) }; };
  const areas = [...new Set([...names, ...labels.filter(l => !l.lonlat).map(l => l.name)])].map(n => ({ name: n, geo: main(n) })), pts = labels.filter(l => l.lonlat).map(l => l.lonlat);
  if (!areas.length && !pts.length) throw new Error('小地圖要有 groups 或 labels');
  // 中心經度：找最大的空白，從另一邊看
  const lons = [...areas.flatMap(a => { const b = d3.geoBounds(a.geo); return [b[0][0], b[1][0]]; }), ...pts.map(p => p[0])].sort((a, b) => a - b);
  let gap = -1, from = 0; lons.forEach((v, i) => { const g = (i + 1 < lons.length ? lons[i + 1] : lons[0] + 360) - v; if (g > gap) { gap = g; from = i + 1 < lons.length ? lons[i + 1] : lons[0]; } });
  const mid = from + (360 - gap) / 2;
  const fitTo = { type: 'MultiPoint', coordinates: [...areas.flatMap(a => a.geo.coordinates.flatMap(c => c[0])), ...pts].map(([x, y]) => [x, Math.max(-56, Math.min(72, y))]) };
  const proj = d3.geoMercator().rotate([-mid, 0]).fitExtent([[60, 34], [W - 60, H - 34]], fitTo), path = d3.geoPath(proj);
  if (proj.scale() > MAX || pts.length + areas.length === 1) {  // 只有一個小地方時不要放到看不出在哪
    proj.scale(Math.min(proj.scale(), MAX)).translate([0, 0]); const [[a, b], [c, d]] = path.bounds(fitTo); proj.translate([W / 2 - (a + c) / 2, H / 2 - (b + d) / 2]);
  }
  proj.clipExtent([[-20, -20], [W + 20, H + 20]]);
  const round = s => (s || '').replace(/-?\d+\.\d+/g, m => String(r1(+m)));
  const box = a => { const [[x0, y0], [x1, y1]] = path.bounds(a.geo); return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(W, x1), y1: Math.min(H, y1) }; };
  const spots = labels.map(l => {
    if (l.lonlat) { const [x, y] = proj(l.lonlat); return { l, x, y, dot: true, b: { x0: x - 12, y0: y - 12, x1: x + 12, y1: y + 12 } }; }
    const a = areas.find(q => q.name === l.name), b = box(a), [x, y] = path.centroid(a.geo), dot = Math.max(b.x1 - b.x0, b.y1 - b.y0) < 26;
    return { l, a, x, y, dot, b: dot ? { x0: x - 12, y0: y - 12, x1: x + 12, y1: y + 12 } : b };
  });
  const over = (p, q) => Math.max(0, Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0)) * Math.max(0, Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0)), done = [];
  const out = spots.map(s => {
    const w = [...String(s.l.text)].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.58 : 1), 0) * FONT, h = FONT * 1.2, at = (x, y) => ({ x, y, x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 });
    const cy = (s.b.y0 + s.b.y1) / 2, cx = (s.b.x0 + s.b.x1) / 2;
    // 國家夠大：四個角都在國土裡才寫進去，用深色字
    const land = s.a && !s.dot && [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].every(([i, j]) => { const x = s.x + i * (w / 2 + 6), y = s.y + j * (h / 2), q = proj.invert([x, y]); return x > 8 && x < W - 8 && y > 8 && y < H - 8 && d3.geoContains(s.a.geo, q); });
    const cand = land ? [at(s.x, s.y)] : [at(s.b.x1 + 14 + w / 2, cy), at(s.b.x0 - 14 - w / 2, cy), at(cx, s.b.y1 + 6 + h / 2), at(cx, s.b.y0 - 6 - h / 2)];
    const cost = c => { const inX = Math.max(0, Math.min(c.x1, W - 12) - Math.max(c.x0, 12)), inY = Math.max(0, Math.min(c.y1, H - 6) - Math.max(c.y0, 6)); return (w * h - inX * inY) * 4 + done.reduce((n, q) => n + 3 * over(c, q), 0) + (land ? 0 : spots.reduce((n, q) => n + (q === s ? 0 : over(c, q.b)), 0)); };
    const best = cand.map((c, i) => [cost(c), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2]; done.push(best);
    return { text: s.l.text, x: r1(Math.max(12 + w / 2, Math.min(W - 12 - w / 2, best.x))), y: r1(Math.max(6 + h / 2, Math.min(H - 6 - h / 2, best.y))), in: land };
  });
  return { mini: true, w: W, h: H, base: round(all.map(f => path(f) || '').join('')), hi: round(names.map(n => path(find(n)) || '').join('')), dots: spots.filter(s => s.dot).map(s => [r1(s.x), r1(s.y), !!s.l.lonlat]), labels: out };
}

function prepare(script) {
  for (const b of script.scenes || script.beats) for (const e of b.els || []) if (e.type === 'map') e.svg = script.solo && !e.view ? buildMini(e) : buildMap(e);
  return script;
}

module.exports = { buildMap, buildMini, prepare };
