// usage: node check_issue.js <repo> <issues/DATE 或 weekly/DATE> [--pdf podcast.pdf] [--online]
// sources.json 的來源若有 "verified": "webfetch"（或 "data.js"），--online 連不上時不再列警告。
// 檢查來源、連結、summary、report、知識庫與 PDF 超連結。有 ERROR 就 exit 1，不要推。
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const args = process.argv.slice(2);
const repo = args[0], dir = path.join(repo, args[1] || '');
const pdfPath = args.includes('--pdf') ? args[args.indexOf('--pdf') + 1] : path.join(dir, 'podcast.pdf');
const online = args.includes('--online');
const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);
const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { err('缺檔案：' + path.relative(repo, p)); return null; } };
const json = p => { const t = read(p); if (t == null) return null; try { return JSON.parse(t); } catch (e) { err('JSON 格式錯誤：' + path.relative(repo, p) + '：' + e.message); return null; } };
const isUrl = u => /^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+/.test(u);
const norm = u => { try { return new URL(u).href; } catch (e) { return u; } };
const decode = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// 1. summary.json
const s = json(path.join(dir, 'summary.json'));
if (s) {
  for (const k of ['date', 'subject', 'headline', 'takeaways', 'pages']) if (s[k] == null) err('summary.json 缺欄位 ' + k);
  if (Array.isArray(s.takeaways) && s.takeaways.length !== 3) err('summary.json takeaways 要剛好 3 件');
  if (s.takeaways && s.takeaways.some(t => /https?:\/\//.test(t))) err('takeaways 不能放連結');
}

// 2. sources.json
const src = json(path.join(dir, 'sources.json'));
const TYPES = ['官方', '原始研究', '技術文件', '白皮書', '新聞', '專家分析', '產業報告', 'Podcast'];
const srcByUrl = new Map(), srcById = new Map(), readUrls = new Set();
if (src) {
  if (!Array.isArray(src.sources) || !src.sources.length) err('sources.json 需要 sources 陣列');
  for (const x of src.sources || []) {
    const id = x.id;
    for (const k of ['id', 'title', 'publisher', 'date', 'url', 'type', 'supports']) if (!x[k]) err(`來源 ${id ?? '?'} 缺 ${k}`);
    if (x.url && !isUrl(x.url)) err(`來源 ${id} 網址格式錯誤：${x.url}`);
    if (x.url && /example\.(com|org)/.test(x.url)) err(`來源 ${id} 還是範本網址：${x.url}`);
    if (x.date && !/^\d{4}-\d{2}(-\d{2})?$/.test(x.date)) err(`來源 ${id} 日期要用 YYYY-MM-DD：${x.date}`);
    if (x.type && !TYPES.includes(x.type)) warn(`來源 ${id} 類型「${x.type}」不在建議清單：${TYPES.join('、')}`);
    if (srcById.has(id)) err('來源 id 重複：' + id);
    srcById.set(id, x); if (x.url) srcByUrl.set(norm(x.url), x);
  }
  for (const r of src.reading || []) {
    for (const k of ['level', 'title', 'publisher', 'url', 'why']) if (!r[k]) err(`延伸閱讀「${r.title || '?'}」缺 ${k}`);
    if (r.url && !isUrl(r.url)) err('延伸閱讀網址格式錯誤：' + r.url);
    if (r.url && /example\.(com|org)/.test(r.url)) err('延伸閱讀還是範本網址：' + r.url);
    if (r.url) readUrls.add(norm(r.url));
  }
  const levels = new Set((src.reading || []).map(r => r.level));
  for (const lv of ['入門', '深入', '產業']) if (!levels.has(lv)) warn('延伸閱讀缺少「' + lv + '」層級');
}

// 3. issue.html 連結
const html = read(path.join(dir, 'issue.html'));
const hrefs = [];
if (html && src) {
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/g; let m;
  while ((m = re.exec(html))) {
    const h = /href="([^"]*)"/.exec(m[1]); if (!h) { err('有 <a> 沒有 href：' + m[0].slice(0, 80)); continue; }
    const url = decode(h[1]); hrefs.push(url);
    if (!isUrl(url)) { err('連結不是 http(s) 網址：' + url); continue; }
    const n = norm(url);
    if (!srcByUrl.has(n) && !readUrls.has(n)) err('連結不在 sources.json：' + url);
    const ref = /class="ref"/.test(m[1]) && /\[(\d+)\]/.exec(m[2]);
    if (ref) { const x = srcById.get(Number(ref[1])) || srcById.get(ref[1]); if (!x) err(`引用 [${ref[1]}] 沒有對應來源`); else if (norm(x.url) !== n) err(`引用 [${ref[1]}] 的網址和 sources.json 第 ${ref[1]} 筆不一致`); }
  }
  const used = new Set(hrefs.map(norm));
  for (const x of src.sources || []) if (x.url && !used.has(norm(x.url))) err(`來源 ${x.id} 沒有在 PDF 裡被引用或列出`);
  if (/<style|<html|<script/i.test(html)) err('issue.html 不能有 <style>／<html>／<script>');
}

// 3b. v5／v6 每日版型：出處寫進句子，不放查證符號與上標
if (html && /class="page v[56]/.test(html)) {
  const body = html.replace(/<!--[\s\S]*?-->/g, '');
  const text = body.replace(/<[^>]+>/g, ' ');
  if (/[✅⚠]/.test(text)) err('每日頁面不能有 ✅／⚠️ 符號');
  if (/class="(ref|c [fio]|v (ok|wn|inf))"/.test(body)) err('每日頁面不能有 [n] 上標或舊版事實／推論標籤；出處寫進句子（v6 用 tg f／c／a／r）');
  const leak = text.match(/knowledge\/|issues\/|\b[\w-]+\.(md|json)\b/);
  if (leak) err('PDF 內文出現內部路徑：' + leak[0]);
  if (/待確認|待查|TBD|TODO/.test(text)) err('PDF 內文有未完成字樣（待確認等）');
  if (!/可能有(小)?誤差/.test(text)) warn('封面或最後一頁缺「可能有誤差，以原始公告為準」');
  if (/class="page v6/.test(html)) {
    if (/我們認為/.test(text) && !/class="(tg a|view)"/.test(body)) warn('有「我們認為」但沒有分析標籤或本報判斷框');
    if (!fs.existsSync(path.join(dir, 'factcheck.md'))) err('v6 需要 factcheck.md（查核表與本報計算的算式）');
  }
}

// 4. report.md
const md = read(path.join(dir, 'report.md'));
if (md && src) {
  if (!/資料來源/.test(md)) err('report.md 缺「資料來源」段落');
  for (const x of src.sources || []) if (x.url && !md.includes(x.url)) warn(`report.md 沒有列出來源 ${x.id} 的網址`);
}

// 5. 知識庫
const idx = json(path.join(repo, 'knowledge', 'index.json'));
if (idx && s && Array.isArray(s.topics)) {
  const slugs = new Set((idx.topics || []).map(t => t.slug));
  for (const t of s.topics) {
    if (!slugs.has(t)) { err('summary.topics 的 ' + t + ' 不在 knowledge/index.json'); continue; }
    const f = read(path.join(repo, 'knowledge', 'topics', t + '.md'));
    if (f && s.date && !f.includes(s.date)) err(`knowledge/topics/${t}.md 沒有 ${s.date} 的更新紀錄`);
  }
  for (const t of idx.topics || []) if (!fs.existsSync(path.join(repo, 'knowledge', 'topics', t.slug + '.md'))) err('index.json 有 ' + t.slug + ' 但沒有檔案');
} else if (s && !Array.isArray(s.topics)) warn('summary.json 沒有 topics（今天用到的知識庫主題 slug）');

// 6. PDF 超連結：解開壓縮串流，找 /URI 註解
let pdfUris = [];
if (fs.existsSync(pdfPath)) {
  const buf = fs.readFileSync(pdfPath), raw = buf.toString('latin1'), parts = [raw];
  const sre = /(?<!end)stream\r?\n/g; let sm;
  while ((sm = sre.exec(raw))) {
    const start = sm.index + sm[0].length, end = raw.indexOf('endstream', start); if (end < 0) break;
    try { parts.push(zlib.inflateSync(buf.subarray(start, end), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString('latin1')); } catch (e) { }
    sre.lastIndex = end;
  }
  const text = parts.join('\n');
  const ure = /\/URI\s*\(((?:\\.|[^\\)])*)\)/g; let um;
  while ((um = ure.exec(text))) pdfUris.push(um[1].replace(/\\(.)/g, '$1'));
  pdfUris = [...new Set(pdfUris)];
  const inPdf = new Set(pdfUris.map(norm));
  for (const h of new Set(hrefs)) if (isUrl(h) && !inPdf.has(norm(h))) err('PDF 裡這個連結點不開（沒有超連結註解）：' + h);
  if (!pdfUris.length) err('PDF 裡沒有任何可點的連結');
} else warn('沒有 PDF 可檢查：' + pdfPath);

(async () => {
  if (online && src) {
    const all = [...(src.sources || []), ...(src.reading || [])].filter(x => x.url && isUrl(x.url));
    await Promise.all(all.map(async x => {
      try {
        const r = await fetch(x.url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (link check)' } });
        if (r.status === 404 || r.status === 410) err(`網址打不開（HTTP ${r.status}）：${x.url}`);
        else if (r.status >= 400 && !x.verified) warn(`網址回 HTTP ${r.status}（可能擋機器人，請用 WebFetch 確認）：${x.url}`);
      } catch (e) { if (!x.verified) warn(`連不上（可能是沙箱網路限制，請用 WebFetch 確認）：${x.url}`); }
    }));
  }
  console.log(`連結 ${new Set(hrefs).size} 個｜PDF 可點連結 ${pdfUris.length} 個｜來源 ${srcById.size} 筆｜延伸閱讀 ${readUrls.size} 筆`);
  for (const w of warns) console.log('WARN  ' + w);
  for (const e of errors) console.log('ERROR ' + e);
  console.log(errors.length ? `未通過：${errors.length} 個錯誤` : '通過');
  process.exit(errors.length ? 1 : 0);
})();
