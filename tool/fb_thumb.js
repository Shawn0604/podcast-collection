// 補換 Facebook 縮圖（2026-12-12，使用者：「不能現在先發嗎」）：已經發出去的主影片和精華，換成 cover.js 畫的問題型封面。
// 用法：node tool/fb_thumb.js 日期 [輸出資料夾]（.github/workflows/thumb.yml 手動跑）
//   稿子沒有 thumb 的那幾天，標題寫在 research/thumbs/日期.json（{a|b: {thumb, thumb_dir, head_dir, scenes: {場次: {thumb, thumb_dir}}}}），不改已推上去的 short.json
//   找粉專最近的影片：主影片看說明文字的刊頭、精華看「精華 n」刊頭；還沒發的跳過。重跑沒關係（再上傳一次同一張）
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const fb = require('./facebook');
const { headOf, clipHead, uploadThumb } = require('./short_post');
const GRAPH = 'https://graph.facebook.com/v27.0', BASE = process.env.SHORTS_BASE || 'https://fiveminute-shorts.pages.dev', CLIP_PER = 4;

async function main() {
  const date = process.argv[2], out = process.argv[3] || path.join('_thumbs');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('用法：node tool/fb_thumb.js 日期');
  const page = fb.loadPage(process.env);
  if (!page) throw new Error('沒有設定 Facebook 粉專');
  fs.mkdirSync(out, { recursive: true });
  const ovFile = path.join(__dirname, '..', 'research', 'thumbs', date + '.json');
  const ov = fs.existsSync(ovFile) ? JSON.parse(fs.readFileSync(ovFile, 'utf8')) : {};
  const get = async edge => {
    const r = await fetch(GRAPH + '/' + page.id + '/' + edge + '?fields=id,description&limit=50&access_token=' + encodeURIComponent(page.token));
    const j = await r.json(); if (j.error) throw new Error('Facebook ' + edge + '：' + j.error.message); return j.data || [];
  };
  const vids = [...await get('video_reels').catch(e => (console.log(e.message), [])), ...await get('videos')];
  let done = 0, miss = 0;
  for (const slot of ['a', 'b']) {
    const dir = path.join('issues', date, slot === 'b' ? 'b' : '');
    if (!fs.existsSync(path.join(dir, 'short.json'))) continue;
    const s = JSON.parse(fs.readFileSync(path.join(dir, 'short.json'), 'utf8'));
    const o = ov[slot] || {};
    for (const k of ['thumb', 'thumb_dir', 'head_dir']) if (o[k] != null) s[k] = o[k];
    for (const [i, x] of Object.entries(o.scenes || {})) if (s.scenes[i]) Object.assign(s.scenes[i], x);
    const base = date + (slot === 'b' ? '-b' : '');
    fs.writeFileSync(path.join(out, base + '.json'), JSON.stringify(s));
    const cj = await fetch(BASE + '/' + base + '-clips.json');
    if (cj.ok) fs.writeFileSync(path.join(out, base + '-clips.json'), await cj.text());
    execFileSync('node', [path.join(__dirname, 'explainer', 'cover.js'), path.join(out, base + '.json'), out], { stdio: 'inherit' });
    const jobs = [['主影片', v => String(v.description || '').includes(headOf(s)), base + '-cover.jpg']];
    for (let k = 1; k <= CLIP_PER; k++) {
      const n = slot === 'b' ? CLIP_PER + k : k, h = clipHead(s, n);
      jobs.push(['精華 ' + n, v => String(v.description || '').includes(h), base + '-c' + k + '-cover.jpg']);
    }
    for (const [name, match, img] of jobs) {
      const v = vids.find(match), file = path.join(out, img);
      if (!v) { console.log(base + ' ' + name + '：粉專還沒有這支，跳過'); continue; }
      if (!fs.existsSync(file)) { console.log(base + ' ' + name + '：沒有縮圖檔 ' + img); miss++; continue; }
      const ok = await uploadThumb(v.id, fs.readFileSync(file), page);
      console.log(base + ' ' + name + '（' + v.id + '）：' + (ok === true ? '已換成封面' : '沒換成：' + ok));
      ok === true ? done++ : miss++;
    }
  }
  console.log('換好 ' + done + ' 支，沒換成 ' + miss + ' 支');
  if (!done && miss) process.exit(1);
}
main().catch(e => { console.error(e.message); process.exit(1); });
