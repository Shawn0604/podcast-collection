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

function prepare(script) {
  for (const b of script.scenes || script.beats) for (const e of b.els || []) if (e.type === 'map') e.svg = buildMap(e);
  return script;
}

module.exports = { buildMap, prepare };
