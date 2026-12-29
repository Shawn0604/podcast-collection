#!/usr/bin/env node
// 供應鏈分析的撰稿工具：Claude 雲端排程（routine/supply-prompt.txt）用，本機改稿也用同一支
//   node tool/supply_draft.js next       下一支要寫的：印出筆記、文章、查證紀錄的檔名；沒有就印「沒有要寫的」
//   node tool/supply_draft.js check ID   檢查寫好的文章，有問題就列出來（結束碼 1）
//   node tool/supply_draft.js done ID    檢查通過才排進 state/watch.json：重寫的留在原本那天，新的排到下一個空的早上
// 文章檔 notes/watch/日期-影片ID.md：【標題】、內文（◆ 小標、・列點、| 表格 |，段落用逗號接著講、裡面不換行，段和段之間空一行）、「資料來源：」、每行「名稱｜網址」
// 查證紀錄 notes/watch/research/日期-影片ID.md：內文出現的每個數字都要在裡面找得到，要有四塊和至少一份第一手原文，沒有就不能上線
'use strict';
const fs = require('fs'), path = require('path');
const noPeriod = require('./no_period'), supply = require('./supply_pages'), W = require('./watch');

const ROOT = process.env.SUPPLY_ROOT || path.join(__dirname, '..');
const STATE = path.join(ROOT, 'state/watch.json');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const files = x => { const base = path.basename(x.notes); return { notes: x.notes, article: 'notes/watch/' + base, research: 'notes/watch/research/' + base }; };
const nums = s => String(s).replace(/(\d)[,，](?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || [];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const MAX_PARA = 180;  // 手機約 9 行，沒有句號，太長會一口氣講到底。使用者 2026-12-28：「要有逗號」「講了一些就換一句講，沒有將故事串聯起來」→ 段落裡不能斷行

// 查證紀錄的四塊，標題照抄（2026-12-28 使用者：「整體完完全全不夠深入」，之前的來源幾乎都是新聞，查到的判斷也沒寫進文章）
const PARTS = ['查到的', '自己算的', '我推的', '反面的證據'];
// 每篇最後一段。舊四篇有三篇用「接下來要觀察的事」收尾，讀起來像套公式，跟以前任何一篇有 8 個字一樣就要改
const SAME = 8;
// 翻譯腔（2026-12-29，使用者：「你自己去評分好不好」）：每千個中文字有幾個連接詞、幾個代名詞。真人 3 篇和他認可的文章兩項都在 10 以下，
// 亞馬遜前四版（他說過很 AI）代名詞 16.6 到 18.3。樣本小，界線放寬到 13，只抓明顯的；一篇講太多件事這裡抓不到，靠指令裡的評分表
const TONE = { '連接詞（但、不過、所以、還是）': /但|不過|所以|因為|而且|如果|就算|還是/g, '代名詞（它、這些、那筆）': /它|他們?|這些|這個|這次|那些|那筆/g }, TONE_MAX = 13;
const tone = text => { const n = (text.match(/[\u4e00-\u9fff]/g) || []).length || 1; return Object.entries(TONE).map(([k, re]) => [k, Math.round((text.match(re) || []).length / n * 10000) / 10]); };
// 不帶數字的小句占幾成（2026-12-29）：真人 4 篇 78–94%，他認可的 3 篇 74–87%，他說很 AI 的亞馬遜兩版都是 64%、自動寫的雷射那篇 65%。樣本小，只擋明顯的
const PLAIN_MIN = 70;
const plain = text => { const c = text.split(/[，。？！；：\n]/).filter(s => s.trim()); return c.length ? Math.round(c.filter(s => !/\d/.test(s)).length / c.length * 100) : 100; };
const ending = md => (supply.parse(md).blocks.filter(b => b.p).pop() || { p: '' }).p.replace(/\s/g, '');
const others = (st, id) => Object.entries(st.seen).filter(([k, x]) => k !== id && x.file && !x.todo && fs.existsSync(path.join(ROOT, x.file))).map(([, x]) => read(x.file)).filter(m => supply.parse(m).meta.style === 'research');
function repeated(a, b) { for (let i = 0; i + SAME <= a.length; i++) { const s = a.slice(i, i + SAME); if (!/[0-9A-Za-z]{3}/.test(s) && b.includes(s)) return s; } return ''; }

function issues(md, research, id, past = []) {
  const out = [], a = supply.parse(md), text = a.blocks.map(b => b.p || b.h || (b.ul || []).join('\n') || (b.table || []).map(x => x.join('｜')).join('\n')).join('\n'), n = text.replace(/\s/g, '').length;
  // 不限字數（使用者 2026-12-29：「我希望不要有字數的限制，重點是要完全理解這個供應鏈」）
  if (!a.title) out.push('第一行要是【標題】');
  else if (a.title.length < 12 || a.title.length > 28 || /[？?！!]/.test(a.title)) out.push('標題要 12–28 字的直述句（現在 ' + a.title.length + ' 字）');
  if (!n) out.push('還沒有內文');
  // 使用者 2026-12-29：「我需要的是藉由這個文章完整理解這個供應鏈」「關鍵是內容要實用」→ 分層寫、要有整條供應鏈的表和判斷新聞的表，之前「不分小標」作廢
  const heads = a.blocks.filter(b => b.h).length, tables = a.blocks.filter(b => b.table).map(b => b.table);
  if (heads < 4) out.push('要分段：一層一個小標（◆），現在只有 ' + heads + ' 個');
  if (tables.length < 2) out.push('至少要兩張表：整條供應鏈一張、看到新聞怎麼判斷一張，每行「| 甲 | 乙 |」，第一行是欄名');
  const ragged = tables.filter(x => x.length < 3 || x.some(w => w.length !== x[0].length || w.some(c => !c)));
  if (ragged.length) out.push('表格每一列的格數要一樣、不能空著，查不到就寫「沒有查到」：' + ragged.map(x => x[0][0]).join('、'));
  if (/!\[/.test(text)) out.push('圖的寫法不對，單獨一行 ![替代文字](1.webp)');
  if (/[#＃]\S|\p{Extended_Pictographic}/u.test(text)) out.push('不要 hashtag 和 emoji');
  const para = a.blocks.map(b => b.p || ''), show = l => l.map(p => p.slice(0, 14) + '…').join('、');
  // 使用者 2026-12-19：「連中間的句號也不要，改成逗號」；2026-12-28 放寬過一次，他看了說「句號的問題還是有」
  const dot = [a.title, ...text.split('\n')].filter(p => p.includes('。'));
  if (dot.length) out.push('不要句號，接著講的用逗號，換一件事就分段：' + show(dot));
  // 引號裡是別人的原話，不算
  for (const [k, v] of tone(para.join('').replace(/「[^」]*」/g, ''))) if (v > TONE_MAX) out.push('翻譯腔，' + k + '每千字 ' + v + ' 個，要 ' + TONE_MAX + ' 以下，真人大約 3 到 9 個：能省的主詞就省，前後接得上就不用連接詞');
  const pl = plain(para.join('\n'));
  if (pl < PLAIN_MIN) out.push('數字太密，不帶數字的小句只有 ' + pl + '%，要 ' + PLAIN_MIN + '% 以上：刪掉不影響主軸的數字，或移到圖上');
  const cut = para.filter(p => p.includes('\n')), long = para.filter(p => p.length > MAX_PARA), flat = para.filter(p => p.length > 40 && !p.includes('，'));
  if (cut.length) out.push('段落裡不要斷行，用逗號接著講：' + show(cut));
  if (flat.length) out.push('這幾段沒有逗號：' + show(flat));
  if (long.length) out.push('這幾段超過 ' + MAX_PARA + ' 字，拆成兩段：' + show(long));
  const end = ending(md), same = past.map(m => repeated(end, ending(m))).find(Boolean);
  if (/接下來(?:要|可以|值得)?(?:觀察|看的|留意|關注)|後續(?:要|值得)?觀察/.test(end)) out.push('結尾不要停在「接下來要觀察」，把推論講出來就停');
  if (same) out.push('結尾跟以前的文章用同一句（「' + same + '」），換一個寫法');
  const said = text.match(/(?:這|那|該|原)[支部]影片|影片(?:裡|中|提到|指出)|節目(?:裡|中)|講者|主持人/) || (a.meta.channel && text.includes(a.meta.channel) ? [a.meta.channel] : null);
  if (said) out.push('內文不要提到影片或頻道（「' + said[0] + '」），出處放資料來源');
  const other = new Set(a.refs.map(r => host(r.url)).filter(h => h && !/(^|\.)(youtube\.com|youtu\.be)$/.test(h)));
  if (!a.refs.some(r => r.url.includes(id))) out.push('資料來源要列出原影片');
  if (other.size < 2) out.push('除了原影片，至少要有 2 個不同網站的來源（現在 ' + other.size + ' 個）');
  const have = new Set(nums(research)), miss = [...new Set(nums(a.title + '\n' + text))].filter(x => !have.has(x));
  if (!research) out.push('沒有查證紀錄檔');
  else {
    const lack = PARTS.filter(p => !new RegExp('^[#\\s]*' + p, 'm').test(research));
    if (lack.length) out.push('查證紀錄少了：' + lack.join('、') + '（標題照抄，單獨一行）');
    if (!research.includes('原文讀過')) out.push('查證紀錄要有至少一份自己讀過的第一手文件（財報、公告、法說會），寫上「原文讀過」');
  }
  if (research && miss.length) out.push('這些數字在查證紀錄裡找不到：' + miss.join('、'));
  return out;
}

function main([cmd, id]) {
  const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  if (cmd === 'next') {
    const todo = Object.entries(st.seen).filter(([, x]) => x.todo && x.notes).sort((a, b) => !!a[1].old - !!b[1].old || a[1].at.localeCompare(b[1].at));  // 新片先寫，舊片是沒有新片那天用的
    if (!todo.length) return console.log('沒有要寫的');
    const [k, x] = todo[0], f = files(x);
    return console.log(['影片ID：' + k, '頻道：' + x.channel, '影片標題：' + x.title, '筆記：' + f.notes, '文章寫到：' + f.article, '查證紀錄寫到：' + f.research, x.file ? '這支之前寫過，這次是重寫，上線日不變' : '', '還有 ' + (todo.length - 1) + ' 支在等'].filter(Boolean).join('\n'));
  }
  const x = st.seen[id];
  if (!/^(check|done)$/.test(cmd || '') || !x || !x.notes) throw new Error('用法：node tool/supply_draft.js next｜check 影片ID｜done 影片ID（影片要先有筆記）');
  const f = files(x), meta = Object.assign(supply.parse(read(f.notes)).meta, { style: 'research' });
  // 第一行的資料由程式寫，撰稿的人不用管；大陸用語、句號順手換掉
  const raw = read(f.article).replace(/^<!--.*-->\n/, ''), cut = raw.search(/^資料來源/m);
  const body = W.polish(noPeriod.tail(cut < 0 ? raw : raw.slice(0, cut))).trim(), md = '<!-- ' + JSON.stringify(meta) + ' -->\n' + body + '\n\n' + (cut < 0 ? '' : raw.slice(cut).trim()) + '\n';
  const research = fs.existsSync(path.join(ROOT, f.research)) ? read(f.research) : '', bad = issues(md, research, id, others(st, id));
  // 有 draw.json 的圖推上去以後才在雲端畫（watch.yml），這裡只對文章用的圖和 draw.json 是不是同一組
  const drawn = fs.existsSync(path.join(ROOT, 'notes/watch/pics', id, 'draw.json')), used = supply.parse(md).blocks.filter(b => b.img).map(b => b.img);
  const lost = drawn ? [] : used.filter(n => !fs.existsSync(path.join(ROOT, supply.picFile(id, n))));
  if (lost.length) bad.push('找不到圖檔：' + lost.join('、'));
  if (drawn) {
    try {
      const A = require('./supply_art'), want = A.load(id).map((p, i) => p.skip || !i ? '' : (i + 1) + '.webp').filter(Boolean);
      bad.push(...A.problems(id).map(x => '圖' + x));
      if (want.join() !== used.join()) bad.push('文章裡的圖要照順序是 ' + want.join('、') + '（現在是 ' + (used.join('、') || '沒有') + '）');
    } catch (e) { bad.push('draw.json 讀不懂：' + e.message); }
  }
  if (bad.length) { console.log('還不能上線：\n- ' + bad.join('\n- ')); process.exitCode = 1; return; }
  if (cmd === 'check') { console.log('檢查通過'); return console.log(tone(supply.parse(md).blocks.map(b => b.p || '').join('').replace(/「[^」]*」/g, '')).map(([k, v]) => k + '每千字 ' + v + ' 個').join('，') + '，不帶數字的小句 ' + plain(supply.parse(md).blocks.map(b => b.p || '').join('\n')) + '%'); }
  const slot = x.slot || (W.nextSlot(st) || {}).iso;
  if (!slot) throw new Error('30 天內的早上都排滿了');
  fs.writeFileSync(path.join(ROOT, f.article), md);
  if (x.file && x.file !== f.article && fs.existsSync(path.join(ROOT, x.file))) fs.rmSync(path.join(ROOT, x.file));
  Object.assign(x, { at: new Date().toISOString(), file: f.article, head: '【' + supply.parse(md).title + '】', slot, told: false });
  delete x.todo; delete x.warned; delete x.old;
  fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
  // 重寫的：〈不得不知道〉那則是照舊文章濃縮的，數字對不上會擋住推送，拿掉讓它晚上重做（2026-12-28 第一次自動重寫就卡在這裡）
  const mk = path.join(ROOT, 'data/must_know.json');
  if (fs.existsSync(mk)) { const d = JSON.parse(fs.readFileSync(mk, 'utf8')); if ((d.items || {})[id] || (d.tries || {})[id]) { if (d.items) delete d.items[id]; if (d.tries) delete d.tries[id]; fs.writeFileSync(mk, JSON.stringify(d, null, 1) + '\n'); } }
  console.log('排好了：' + slot + ' 早上上線');
}

if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); } }
module.exports = { issues, tone, plain };
