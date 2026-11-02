// v6 圖表：make_pdf.js 會把這支注入頁面，把每個 <figure class="chart" data-spec='{…}'> 畫成 SVG。
// 寫稿時只填資料，不要手畫 SVG，也不要在 issue.html 放 <script>。
// spec 欄位：
//   type     "line"（時間序列）｜"column"（直條，各期比較）｜"stack"（堆疊直條）｜"bar"（橫條，項目比較）
//   labels   x 軸標籤（bar 為項目名稱）
//   series   [{ "name": "Amazon", "data": [數字或 null, …] }]，最多 4 組；顏色依順序固定，不要自己指定
//   unit     單位，畫在 y 軸上方（必填）
//   fmt      數值小數位，預設 0
//   ref      [{ "y": 100, "label": "說明" }] 參考線（例如目標區、長期平均）
//   hl       要強調的 x 位置（索引），例如最新一期或 TTM
//   height   圖高 px，預設 230
//   last     true：在線尾或最後一根直條標出數值
//   labels 裡放空字串 "" 的位置不標，其餘全部標出（長時間序列只標每年 1 月時用）
(() => {
  const C = ['#2C5BA0', '#13968A', '#C27A1A', '#9A55B0'];
  const INK = '#1d2433', MUTED = '#6b7385', GRID = '#e3e6ec';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtN = (v, d) => v == null ? '' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const nice = (lo, hi, n = 4) => {
    const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
  };
  const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 11}" fill="${o.fill || MUTED}" text-anchor="${o.anchor || 'start'}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.halo ? ' stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : ''}>${esc(s)}</text>`;
  // 估算文字寬度（中文約一個字級寬，英數約 0.6）
  const tw = (s, size = 11) => [...String(s)].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? size : size * 0.6), 0);

  function draw(fig) {
    let spec;
    try { spec = JSON.parse(fig.dataset.spec); } catch (e) { fig.dataset.error = 'data-spec 不是合法 JSON'; return; }
    const { type = 'line', labels = [], series = [], unit = '', fmt = 0, ref = [], hl, last } = spec;
    const W = Math.round(fig.getBoundingClientRect().width) || 600, H = spec.height || 230;
    const horiz = type === 'bar';
    const legendH = series.length > 1 ? 22 : 0;
    const padL = horiz ? Math.min(150, 14 + Math.max(...labels.map(l => String(l).length)) * 12) : 44;
    const endText = s => { const v = s.data.filter(x => x != null).pop(); return v == null ? '' : fmtN(v, fmt) + (series.length > 1 ? ' ' + s.name : ''); };
    const padR = (type === 'line' && last) ? Math.min(150, 14 + Math.max(...series.map(s => tw(endText(s), 10.5)))) : 14, padT = 30 + legendH, padB = horiz ? 8 : 26;
    const pw = W - padL - padR, ph = H - padT - padB;
    const vals = type === 'stack'
      ? labels.map((_, i) => series.reduce((s, x) => s + (x.data[i] || 0), 0))
      : series.flatMap(s => s.data).filter(v => v != null);
    const refs = ref.map(r => r.y);
    let lo = Math.min(0, ...vals, ...refs), hi = Math.max(...vals, ...refs);
    if (type === 'line' && spec.zero === false) lo = Math.min(...vals, ...refs);
    if (spec.min != null) lo = spec.min; if (spec.max != null) hi = spec.max;
    const sc = nice(lo, hi);
    const v2p = v => horiz ? padL + (v - sc.lo) / (sc.hi - sc.lo) * pw : padT + ph - (v - sc.lo) / (sc.hi - sc.lo) * ph;
    let g = '';
    // 圖例（2 組以上）
    if (legendH) {
      let lx = padL;
      series.forEach((s, i) => { g += `<rect x="${lx}" y="4" width="10" height="10" rx="2" fill="${C[i]}"/>` + text(lx + 14, 13, s.name, { fill: INK }); lx += 34 + tw(s.name); });
    }
    // 單位放在最上方刻度之上，不和刻度數字重疊
    g += text(horiz ? padL : 4, legendH + 13, unit, { size: 10.5 });
    // 格線與數值軸
    for (let v = sc.lo; v <= sc.hi + sc.step / 2; v += sc.step) {
      const p = v2p(v), lab = fmtN(v, sc.step < 1 ? Math.max(fmt, 1) : 0);
      g += horiz
        ? `<line x1="${p}" y1="${padT}" x2="${p}" y2="${padT + ph}" stroke="${GRID}"/>` + text(p, H - 2, lab, { anchor: 'middle', size: 10 })
        : `<line x1="${padL}" y1="${p}" x2="${padL + pw}" y2="${p}" stroke="${Math.abs(v) < 1e-9 ? '#aab1bf' : GRID}"/>` + text(padL - 6, p + 3.5, lab, { anchor: 'end', size: 10 });
    }
    const n = labels.length, sparse = labels.some(l => l === '');
    const tick = (i, every) => sparse ? labels[i] !== '' : (i % every === 0 || i === n - 1);
    if (type === 'line') {
      const x = i => padL + (n === 1 ? pw / 2 : i / (n - 1) * pw);
      if (hl != null) g += `<rect x="${x(hl) - 6}" y="${padT}" width="12" height="${ph}" fill="#eef1f6"/>`;
      const every = n <= 12 ? 1 : Math.ceil(n / 8);
      labels.forEach((l, i) => { if (tick(i, every)) g += text(x(i), H - 8, l, { anchor: !sparse && i === n - 1 ? 'end' : !sparse && i === 0 ? 'start' : 'middle', size: 10 }); });
      const ends = [];
      series.forEach((s, k) => {
        let d = '', pen = false;
        s.data.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + v2p(v).toFixed(1); pen = true; });
        g += `<path d="${d}" fill="none" stroke="${C[k]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
        const li = s.data.map((v, i) => v == null ? -1 : i).filter(i => i >= 0).pop();
        if (li != null && li >= 0) {
          g += `<circle cx="${x(li)}" cy="${v2p(s.data[li])}" r="3.5" fill="${C[k]}" stroke="#fff" stroke-width="1.5"/>`;
          if (last) ends.push({ x: x(li) + 7, y: v2p(s.data[li]) + 4, t: endText(s) });
        }
      });
      // 線尾標籤避讓：依高度排序，間距至少 13px，並留在繪圖區內
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
      const over = ends.length ? ends[ends.length - 1].y - (padT + ph) : 0;
      if (over > 0) ends.forEach(e => e.y -= over);
      for (let i = ends.length - 2; i >= 0; i--) ends[i].y = Math.min(ends[i].y, ends[i + 1].y - 13);
      ends.forEach(e => { g += text(e.x, Math.max(padT + 9, e.y), e.t, { fill: INK, size: 10.5, weight: 600, halo: true }); });
    } else if (horiz) {
      const band = ph / n, bh = Math.min(18, band * 0.62 / series.length);
      labels.forEach((l, i) => {
        const cy = padT + band * i + band / 2;
        g += text(padL - 8, cy + 4, l, { anchor: 'end', fill: INK, size: 11 });
        series.forEach((s, k) => {
          const v = s.data[i]; if (v == null) return;
          const y = cy - bh * series.length / 2 + k * bh, x0 = v2p(Math.max(0, sc.lo)), x1 = v2p(v);
          g += `<rect x="${Math.min(x0, x1)}" y="${y + 1}" width="${Math.max(1, Math.abs(x1 - x0))}" height="${bh - 2}" rx="2" fill="${C[k]}" opacity="${hl == null || hl === i ? 1 : 0.55}"/>`;
          g += text(Math.max(x0, x1) + 5, y + bh / 2 + 3.5, fmtN(v, fmt), { fill: INK, size: 10.5 });
        });
      });
    } else {
      const band = pw / n, groups = type === 'stack' ? 1 : series.length;
      const bw = Math.min(34, band * 0.7 / groups);
      const every = Math.ceil(n / 12);
      let lastX = -1e9;
      labels.forEach((l, i) => {
        const cx = padL + band * i + band / 2;
        // x 軸標籤太擠就跳過，和前一個至少隔 6px
        const lw = tw(l, 10);
        if (tick(i, every) && cx - lw / 2 > lastX + 6) { lastX = cx + lw / 2; g += text(cx, H - 8, l, { anchor: 'middle', size: 10, fill: hl === i ? INK : MUTED, weight: hl === i ? 600 : null }); }
        let acc = 0;
        series.forEach((s, k) => {
          const v = s.data[i]; if (v == null) return;
          const x = type === 'stack' ? cx - bw / 2 : cx - bw * groups / 2 + k * bw;
          const a = type === 'stack' ? acc : 0, b = a + v; acc = type === 'stack' ? b : acc;
          const y0 = v2p(Math.max(a, b)), y1 = v2p(Math.min(a, b));
          // 值為 0 的直條畫一條短線，避免看起來像缺資料
          if (v === 0 && type !== 'stack') { g += `<line x1="${x + 1}" y1="${y0}" x2="${x + bw - 1}" y2="${y0}" stroke="${C[k]}" stroke-width="2"/>`; return; }
          g += `<rect x="${x + 1}" y="${y0 + (type === 'stack' && k ? 1 : 0)}" width="${bw - 2}" height="${Math.max(1, y1 - y0 - (type === 'stack' && k ? 1 : 0))}" rx="${type === 'stack' ? 1 : 2}" fill="${C[k]}" opacity="${hl == null || hl === i ? 1 : 0.8}"/>`;
          if (last && i === n - 1 && type !== 'stack') g += text(x + bw / 2, y0 - 4, fmtN(v, fmt), { anchor: 'middle', fill: INK, size: 10.5, weight: 600 });
        });
        if (last && i === n - 1 && type === 'stack') g += text(cx, v2p(acc) - 4, fmtN(acc, fmt), { anchor: 'middle', fill: INK, size: 10.5, weight: 600 });
      });
    }
    // 參考線：虛線＋說明
    ref.forEach(r => {
      const p = v2p(r.y);
      g += horiz
        ? `<line x1="${p}" y1="${padT}" x2="${p}" y2="${padT + ph}" stroke="#8a2f3b" stroke-dasharray="4 3"/>` + text(p + 4, padT + 10, r.label, { fill: '#8a2f3b', size: 10, halo: true })
        : `<line x1="${padL}" y1="${p}" x2="${padL + pw}" y2="${p}" stroke="#8a2f3b" stroke-dasharray="4 3"/>` + text(padL + 4, p - 4, r.label, { fill: '#8a2f3b', size: 10, halo: true });
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(fig.querySelector('figcaption .t')?.textContent || unit)}">${g}</svg>`;
    const holder = document.createElement('div'); holder.className = 'plot'; holder.innerHTML = svg;
    const cap = fig.querySelector('figcaption');
    cap ? cap.after(holder) : fig.prepend(holder);
  }
  document.querySelectorAll('figure.chart[data-spec]').forEach(draw);
})();
