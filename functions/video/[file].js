// LINE 影片卡的影片：https://fiveminute.today/video/2026-12-26.mp4（Cloudflare Pages Function；2026-12-27）
// 使用者：「手機版 line 沒法播放，但電腦可以」。iPhone 播影片一定要主機能分段給（要求 Range，回 206），
// 影片放的 fiveminute-shorts.pages.dev 是 Pages 靜態檔，不理 Range、每次都回 200 整個檔案，iPhone 就拒播。
// 這裡把整支拿下來（一支約 4 MB），照要求切一段回去。只接受我們自己的檔名（日期.mp4、日期-b.mp4），不是任意轉發
const ORIGIN = 'https://fiveminute-shorts.pages.dev';
const FILE_RE = /^\d{4}-\d{2}-\d{2}(-b)?\.mp4$/;

// Range 標頭 → [開始, 結束]；沒有或看不懂 → null（回整個檔案）；超出範圍 → false（416）
export function parseRange(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(h || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) return Number(m[2]) > 0 ? [Math.max(0, size - Number(m[2])), size - 1] : false;  // 最後 n 個 byte
  const a = Number(m[1]), b = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return a >= size ? false : a > b ? null : [a, b];
}

export async function onRequest({ request, params }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const file = String(params.file || '');
  if (!FILE_RE.test(file)) return new Response('not found', { status: 404 });
  const up = await fetch(ORIGIN + '/' + file, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '400-599': 0 } } });
  // 影片只留 7 天，過期的檔名會拿到網頁，不是影片
  if (!up.ok || !/^video\//.test(up.headers.get('content-type') || '')) return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const buf = await up.arrayBuffer(), size = buf.byteLength;
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
  const r = parseRange(request.headers.get('range'), size);
  if (r === false) return new Response(null, { status: 416, headers: Object.assign(headers, { 'Content-Range': 'bytes */' + size }) });
  const [a, b] = r || [0, size - 1];
  if (r) headers['Content-Range'] = 'bytes ' + a + '-' + b + '/' + size;
  headers['Content-Length'] = String(b - a + 1);
  return new Response(request.method === 'HEAD' ? null : r ? buf.slice(a, b + 1) : buf, { status: r ? 206 : 200, headers });
}
