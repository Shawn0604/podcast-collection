#!/usr/bin/env node
// 供應鏈動畫的檢查：node tool/test_film.js [影片ID]（docs.yml 會跑全部）。只查程式看得出來的錯，畫面好不好看要用 film.js stills 自己看
// 旁白、標題、畫面段數一致；每半秒畫一張，不能有壞掉的座標；字幕、標題不能超出畫面；全長 3 分鐘以內；沒有句號；字幕的數字要在文章裡
'use strict';
const fs = require('fs'), path = require('path'), film = require('./film');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'notes/watch/film'), bad = [];
const wide = s => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : .56), 0);
const ids = process.argv[2] ? [process.argv[2]] : fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(id => fs.existsSync(path.join(DIR, id, 'film.js'))) : [];
const st = JSON.parse(fs.readFileSync(path.join(ROOT, 'state/watch.json'), 'utf8'));
for (const id of ids) {
  const no = (ok, m) => { if (!ok) bad.push(id + '：' + m); };
  try {
    const m = film.load(id), S = JSON.parse(fs.readFileSync(path.join(DIR, id, 'script.json'), 'utf8')), post = fs.readFileSync(path.join(DIR, id, 'post.txt'), 'utf8').trim();
    no(m.DUR <= 200, '太長：估 ' + m.DUR + ' 秒'); no(S.length >= 6, '段數太少：' + S.length);
    S.flat().forEach(([say, show]) => { no(wide(show) <= 23, '字幕太長：' + show); no(!/。/.test(say + show), '有句號：' + show); no(!/\d/.test(say), '念的字不要用阿拉伯數字：' + say); });
    m.F.head.flat().forEach(h => no(wide(h) <= 14.8, '標題太長：' + h)); no(wide(m.F.src) <= 32, '來源太長，會蓋到右下角：' + m.F.src);
    no(!/。/.test(post) && post.split('\n')[0].length >= 8, '貼文第一行要是標題，全文不要句號');
    const f = (st.seen[id] || {}).file, art = f && fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/[,\s]/g, '') : '';
    no(art, '找不到這支的文章'); if (art) S.flat().concat(m.F.head.flat().map(h => [h, h])).forEach(([, show]) => (show.replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).forEach(d => { if (+d > 4 && !art.includes(d)) no((m.F.calc || []).some(c => String(c).startsWith(d + '＝')), '文章裡沒有這個數字：' + d + '（' + show + '）；自己算的寫進 calc，例如 \'16＝2049-2033\''); }));
    for (let t = 0; t < m.DUR; t += .5) { const s = film.frame(m, t); if (/NaN|undefined|Infinity/.test(s)) { no(false, '第 ' + t + ' 秒的畫面有壞掉的數字'); break; } }
    const e = m.F.sfx(m.at); no(e.length && e.every(x => x[1] >= 0 && x[1] < m.DUR), '音效的時間不對');
  } catch (e) { no(false, e.message); }
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('動畫檢查通過（' + ids.length + ' 支）');
