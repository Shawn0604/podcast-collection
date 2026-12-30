// 供應鏈分析的圖：等角立體場景的畫圖工具，同一份圖輸出兩種尺寸（使用者 2026-12-28：「之後會想要把這個圖文放在 FB 跟 YouTube」）
//   node tool/supply_art.js 影片ID            畫 notes/watch/pics/影片ID/draw.json（固定版型，寫法看 supply_kinds.js），存成網站用的 N.webp、文章封面，和社群用的 social/N.jpg
//   node tool/supply_art.js auto               雲端用（watch.yml）：還沒畫的都畫，有問題的那張拿掉
//   node tool/supply_art.js help               版型和道具怎麼填（routine/supply-prompt.txt 叫它看）
//   node tool/supply_art.js 影片ID --out 資料夾  只存到那個資料夾看樣子，不動專案裡的圖
//   鳳凰城那篇是手工畫的，留著 draw.js 當範本；沒有 draw.json 才用它
// 沒有人看著也不會出錯：字超出邊界、字疊在一起、字太多、數字查不到出處，都會停下來不存
// 規範（配色、字級、什麼時候用哪一種圖）在 research/supply-style.json，後台〈供應鏈分析 › 製作方式〉顯示同一份，tool/test_supply_style.js 會比
// 本機用 Chrome 和 Noto Serif TC、Noto Sans TC；GitHub 上裝 fonts-noto-cjk 就能跑（名稱是 Noto Serif CJK TC）
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const COLOR = { ink: '#1A2233', bg: '#F7F8F7', gray: '#5B6270', amber: '#E39A2D', amberDark: '#B26E12', night: '#111829' };
const SIZE = { web: [1684, 1190], cover: [1280, 720], social: [1440, 1440] };
const TYPE = { title: 68, label: 41, small: 42, min: 36 };  // 畫布寬 1122，手機上約縮成 1/3
const INK = COLOR.ink, BG = COLOR.bg, MUT = COLOR.gray, AMB = COLOR.amber, AMD = COLOR.amberDark;
const MAX_CHARS = 65;  // 一張圖的字數上限：使用者認可的鳳凰城 7 張裡字最多的那張
const SE = "font-family='Noto Serif TC, Noto Serif CJK TC' font-weight='700'", SB = "font-family='Noto Sans TC, Noto Sans CJK TC' font-weight='700'", SR = "font-family='Noto Sans TC, Noto Sans CJK TC' font-weight='400'";
const t = (x, y, s, txt, c = INK, f = SE, a = 'start') => `<text x="${x}" y="${y}" font-size="${s}" fill="${c}" text-anchor="${a}" ${f}>${txt}</text>`;
const C=Math.cos(Math.PI/6),Sn=.5;
// 等角投影：x 往右下，y 往左下，z 往上
function world(ox,oy,s){
 // P：立體座標換成畫布座標
 const P=(x,y,z=0)=>[ox+(x-y)*C*s,oy+(x+y)*Sn*s-z*s];
 const poly=(pts,f,o='')=>`<polygon points="${pts.map(q=>P(...q).map(n=>n.toFixed(1)).join(',')).join(' ')}" fill="${f}" ${o}/>`;
 const ln=(pts,c,w=2,o='')=>`<polyline points="${pts.map(q=>P(...q).map(n=>n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${o}/>`;
 const box=(x,y,z,w,d,h,[a,l,r],o='')=>poly([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],a,o)+poly([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],l,o)+poly([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],r,o);
 const shadow=(x,y,w,d,op=.22)=>poly([[x-.2,y-.2],[x+w+.5,y-.2],[x+w+.5,y+d+.5],[x-.2,y+d+.5]],'#000',`opacity="${op}" filter="url(#bl)"`);
 // 左牆上的字（沿 x 方向）
 const wallText=(x,y,z,fs,txt,c,f=SB)=>{const[a,b]=P(x,y,z);return `<text transform="matrix(${C},${Sn},0,1,${a},${b})" font-size="${fs}" fill="${c}" text-anchor="middle" ${f}>${txt}</text>`};
 const house=(x,y,k=1,c={})=>{const w=1.5*k,d=1.5*k,h=.85*k,r=.75*k,q=Object.assign({l:'#DEE1E4',r:'#BFC4CA',ro1:'#8C8F98',ro2:'#6E727D',win:'#6E727D'},c);
  return (k>.6?shadow(x,y,w,d,.16):'')+poly([[x,y+d,0],[x+w,y+d,0],[x+w,y+d,h],[x+w/2,y+d,h+r],[x,y+d,h]],q.l)+poly([[x+w,y,0],[x+w,y+d,0],[x+w,y+d,h],[x+w,y,h]],q.r)
  +poly([[x+w/2,y,h+r],[x+w/2,y+d,h+r],[x+w+.1*k,y+d,h-.08*k],[x+w+.1*k,y,h-.08*k]],q.ro2)+poly([[x+w/2,y,h+r],[x+w/2,y+d,h+r],[x-.1*k,y+d,h-.08*k],[x-.1*k,y,h-.08*k]],q.ro1)
  +(k>.6?poly([[x+.25*k,y+d,.35*k],[x+.6*k,y+d,.35*k],[x+.6*k,y+d,.7*k],[x+.25*k,y+d,.7*k]],q.win)+poly([[x+.9*k,y+d,0],[x+1.2*k,y+d,0],[x+1.2*k,y+d,.6*k],[x+.9*k,y+d,.6*k]],q.win):'')};
 // 掀開屋頂的機房
 const dc=(x,y,w,d,h,o={})=>{const q=Object.assign({ol:'#1F2A40',or:'#141C2D',il:'#EEF0F1',ir:'#DADDE0',fl:'#D0D4D8',edge:'#3A4660',on:1},o);let s2=o.ns?'':shadow(x,y,w,d,.3);const e=.14;
  s2+=poly([[x,y,0],[x+w,y,0],[x+w,y+d,0],[x,y+d,0]],q.fl)+poly([[x,y,0],[x+w,y,0],[x+w,y,h],[x,y,h]],q.il)+poly([[x,y,0],[x,y+d,0],[x,y+d,h],[x,y,h]],q.ir);
  if(q.on)s2+=poly([[x,y,0],[x+w,y,0],[x+w,y+d,0],[x,y+d,0]],AMB,'opacity=".55"')+poly([[x,y,0],[x+w,y,0],[x+w,y,h],[x,y,h]],AMB,'opacity=".28"')+poly([[x,y,0],[x,y+d,0],[x,y+d,h],[x,y,h]],AMB,'opacity=".4"');
  const rows=q.rows??Math.max(1,Math.round((d-.6)/1.35)),n=q.n??Math.floor((w-1)/.62),rh=h*(q.rh||.86),gy=(d-.5)/rows;
  for(let r=0;r<rows;r++)for(let i=0;i<n;i++){const rx=x+.45+i*(w-.9)/n,ry=y+.4+r*gy,rw=(w-.9)/n*.82,rd=Math.min(.7,gy*.62);
   s2+=box(rx,ry,0,rw,rd,rh,['#F6C878','#3B3428','#241F18']);if(q.det)for(let k=0;k<5;k++)s2+=ln([[rx+rw*.18,ry+rd,rh*(.18+k*.16)],[rx+rw*.82,ry+rd,rh*(.18+k*.16)]],AMB,q.det)}
  s2+=poly([[x,y+d,0],[x+w,y+d,0],[x+w,y+d,h],[x,y+d,h]],q.ol)+poly([[x+w,y,0],[x+w,y+d,0],[x+w,y+d,h],[x+w,y,h]],q.or);
  s2+=[[[x,y,h],[x+w,y,h],[x+w-e,y+e,h],[x+e,y+e,h]],[[x,y,h],[x,y+d,h],[x+e,y+d-e,h],[x+e,y+e,h]],[[x,y+d,h],[x+w,y+d,h],[x+w-e,y+d-e,h],[x+e,y+d-e,h]],[[x+w,y,h],[x+w,y+d,h],[x+w-e,y+d-e,h],[x+w-e,y+e,h]]].map(f=>poly(f,q.edge)).join('');return s2};
 const person=(x,y,sign)=>{const[a,b]=P(x,y,0),u=s*.5;return `<ellipse cx="${a}" cy="${b}" rx="${u*.42}" ry="${u*.2}" fill="#000" opacity=".2"/>`+(sign?`<path d="M${a+u*.42} ${b-u*.7}V${b-u*2.9}" stroke="${INK}" stroke-width="${u*.12}"/>`:'')+`<path d="M${a-u*.36} ${b}v${-u*.95}a${u*.36} ${u*.36} 0 0 1 ${u*.72} 0v${u*.95}z" fill="${INK}"/><circle cx="${a}" cy="${b-u*1.62}" r="${u*.31}" fill="${INK}"/>`+(sign?`<rect x="${a-u*.28}" y="${b-u*3.7}" width="${u*1.4}" height="${u*1.05}" fill="#fff" stroke="${INK}" stroke-width="${u*.1}"/><path d="M${a+u*.16} ${b-u*3.44}l${u*.52} ${u*.52}m0 ${-u*.52}l${-u*.52} ${u*.52}" stroke="${AMD}" stroke-width="${u*.16}"/>`:'')};
 const frame=(x,y,w,d,h,nx,ny,c,sw)=>{let q='';const L=(a,b)=>q+=ln([a,b],c,sw);for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)L([x+i*w/nx,y+j*d/ny,0],[x+i*w/nx,y+j*d/ny,h]);for(const z of[h/2,h]){for(let j=0;j<=ny;j++)L([x,y+j*d/ny,z],[x+w,y+j*d/ny,z]);for(let i=0;i<=nx;i++)L([x+i*w/nx,y,z],[x+i*w/nx,y+d,z])}return q};
 const crane=(x,y,h,a,b,c,sw)=>{const g=.32;let q='';for(const[i,j]of[[0,0],[g,0],[0,g],[g,g]])q+=ln([[x+i,y+j,0],[x+i,y+j,h]],c,sw);for(let z=0;z<h-.3;z+=.62)q+=ln([[x,y+g,z],[x+g,y+g,z+.31],[x,y+g,z+.62]],c,sw*.7)+ln([[x+g,y,z],[x+g,y+g,z+.31],[x+g,y,z+.62]],c,sw*.7);
  q+=ln([[x-b,y,h],[x+a,y,h]],c,sw*1.5)+ln([[x-b*.96,y,h+.4],[x+a,y,h+.4]],c,sw);for(let i=-b;i<a-.5;i+=.6)q+=ln([[x+i,y,h],[x+i+.3,y,h+.4],[x+i+.6,y,h]],c,sw*.6);q+=ln([[x-b*.96,y,h+.4],[x,y,h+1.3],[x+a,y,h+.4]],c,sw*.8)+box(x+a-.8,y-.2,h-.6,.8,.5,.6,['#7B8090','#5B6270','#444B59']);const k=x-b*.72;return q+ln([[k,y,h],[k,y,h-1.6]],c,sw*.7)+box(k-.55,y-.12,h-1.85,1.1,.24,.24,['#F6C878',AMB,AMD])};
 const gate=(x,y,w,sign,fs)=>{const post=['#4A5468','#2B3549',INK];let q=box(x-.35,y-.2,0,.45,.45,2.3,post);const n=7;for(let i=0;i<n;i++)q+=box(x+.1+i*(w-.1)/n,y-.06,1.15,(w-.1)/n,.2,.36,i%2?['#fff','#F7F8F7','#D5D9DD']:['#F6C878',AMB,AMD]);return q+box(x+w,y-.2,0,.45,.45,2.3,post)};
 return{P,poly,ln,box,shadow,wallText,house,dc,person,frame,crane,gate}}
const tag = (x, y, txt, c = INK, a = 'middle', s = TYPE.label) => t(x, y, s, txt, c, SB, a);
const lead = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${INK}" stroke-width="3"/><circle cx="${x2}" cy="${y2}" r="7" fill="${INK}"/>`;
const defs = `<defs><filter id="bl" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9"/></filter><radialGradient id="gl"><stop offset="0" stop-color="${AMB}" stop-opacity=".5"/><stop offset="1" stop-color="${AMB}" stop-opacity="0"/></radialGradient></defs>`;
const KIT = { world, t, tag, lead, INK, BG, MUT, AMB, AMD, SE, SB, SR };
const K = require('./supply_kinds')(KIT);

// 一張圖：{ title:[一行或兩行], sub:[小字], night:封面夜景, src:社群版的出處, scene:畫面 }
const W = 1122, wide = s => [...s].reduce((n, c) => n + (/[\x00-\x7f]/.test(c) ? .55 : 1), 0);
const frame = (h, dark, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}">${defs}<rect width="${W}" height="${h}" fill="${dark ? COLOR.night : BG}"/>${body}</svg>`;
function web(p) {
  const n = p.title.length, dark = p.night, y0 = 124 + (n - 1) * 86 + (dark ? 76 : 68);
  const H = dark ? 631 : 793, bot = p.sub ? y0 + (p.sub.length - 1) * 56 + 40 : 124 + (n - 1) * 86 + 48;
  if (p.layout) p = Object.assign({}, p, { scene: p.layout(dark ? { x: 420, y: 150, w: 650, h: 430 } : { x: 46, y: bot, w: 1030, h: H - bot - (p.foot ? 84 : 30) }) });
  return frame(H, dark, (dark ? '<ellipse cx="850" cy="420" rx="560" ry="330" fill="url(#gl)"/>' : '') + p.scene
    + p.title.map((x, i) => t(66, 124 + i * 86, TYPE.title, x, dark ? '#fff' : INK)).join('') + (p.sub || []).map((x, i) => t(68, y0 + i * 56, TYPE.small, x, dark ? '#E9C98F' : MUT, SR)).join('') + (p.foot ? t(68, 752, 38, p.foot, MUT, SR) : ''));
}
// 右下角的名字跟著發文的粉專（channels.json 的 settings.fb.page；使用者 2026-12-30：「這兩個的性質不太一樣，早晨日報是比較深入的」）
const brand = () => (((JSON.parse(fs.readFileSync(path.join(ROOT, 'data/watch/channels.json'), 'utf8')).settings || {}).fb || {}).page === 'morning' ? '早晨日報' : '早上五分鐘');
// 正方形：標題放大，畫面放到標題和出處中間（位置在瀏覽器裡量），每張單獨被看到也知道出處和是誰做的
function social(p) {
  const dark = p.night, fs1 = Math.min(88, Math.floor(990 / Math.max(...p.title.map(wide)))), lh = fs1 * 1.28, y = 66 + fs1, ys = y + (p.title.length - 1) * lh + 74, top = (p.sub ? ys + (p.sub.length - 1) * 58 : y + (p.title.length - 1) * lh) + 40;
  const words = () => p.title.map((x, i) => t(66, y + i * lh, fs1, x, dark ? '#fff' : INK)).join('') + (p.sub || []).map((x, i) => t(68, ys + i * 58, 46, x, dark ? '#E9C98F' : MUT, SR)).join('')
    + t(66, 1074, 32, [p.foot && '示意圖', p.src].filter(Boolean).join('，'), dark ? '#B9A783' : MUT, SR) + t(1056, 1074, 32, brand(), dark ? '#B9A783' : MUT, SB,'end');
  if (p.layout) return frame(W, dark, `<ellipse id="glow" cx="620" cy="${(top + 1010) / 2 + 40}" rx="600" ry="400" fill="${dark ? 'url(#gl)' : 'none'}"/>` + p.layout({ x: 46, y: top + 10, w: 1030, h: 1000 - top - 10 }) + words());
  return frame(W, dark, `<ellipse id="glow" rx="600" ry="400" fill="${dark ? 'url(#gl)' : 'none'}"/><g id="scene" data-top="${top}" data-bottom="1010">${p.scene}</g>`
    + words());
}
// 這一篇的圖：draw.json（固定版型）或 draw.js（手工）
function load(id) {
  const dir = path.join(ROOT, 'notes/watch/pics', id), j = path.join(dir, 'draw.json');
  return fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')).map(p => { try { return K.page(p); } catch (e) { return Object.assign({}, p, { broken: e.message }); } }) : require(path.join(dir, 'draw.js'))(KIT);
}
const texts = svg => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).filter(Boolean);
const chars = p => texts(web(p)).join('').replace(/\s/g, '').length;
const nums = s => String(s).replace(/(\d)[,，](?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || [];
const DEMO = '_kinds', DEMO_FROM = 'QHU1URoa2JQ';  // 後台的版型示範，數字取自鳳凰城那篇的查證紀錄
// 不開瀏覽器先估：字會不會超出邊界、疊在一起（雲端寫稿的時候就能發現，自己改短）
function crowded(svg) {
  const l = [...svg.replace(/<g class="fit"[\s\S]*?<\/g>/g, '').matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)" fill="[^"]*" text-anchor="(\w+)"[^>]*>([^<]+)</g)].map(([, x, y, z, a, s]) => { const w = wide(s) * z, x0 = a === 'middle' ? x - w / 2 : a === 'end' ? x - w : +x; return { s, x0, x1: x0 + w, y0: y - z * .8, y1: +y + z * .15 }; }), out = [];
  l.forEach((p, i) => { if (p.x0 < 10 || p.x1 > W - 10) out.push('太長會超出邊界：' + p.s); l.slice(i + 1).forEach(q => { if (Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 2 && Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) > 14) out.push('會疊在一起，改短：' + p.s + '／' + q.s); }); });
  return out;
}
// 一張圖的問題（不用畫出來）：封面在第一張、有標題和出處、字數、數字都在查證紀錄裡、排得下
function pageProblems(p, i, have) {
  if (p.skip) return [];
  if (p.broken) return [p.broken];
  let a, b; try { a = web(p); b = social(p); } catch (e) { return [e.message]; }
  const out = [], all = texts(a).concat(p.src || '').join('\n');
  if (!!p.night !== (i === 0)) out.push('第一張要是封面，後面不能再放封面');
  if (i > 9) out.push('最多 10 張（YouTube 一篇的上限）');
  if (!Array.isArray(p.title) || !p.title.length || p.title.length > 2) out.push('標題要一行或兩行');
  else if (p.layout && p.night && ((p.title[1] && wide(p.title[1]) > 9) || (p.sub && (p.sub.length > 1 || wide(p.sub[0]) > 12)))) out.push('封面標題第二行最多 9 個字、小字只能一行最多 12 個字，不然會壓到圖');
  if (!p.src) out.push('沒有出處（src）');
  if (/。/.test(all)) out.push('不要用句號');
  if (chars(p) > MAX_CHARS) out.push('字太多（' + chars(p) + ' 字，最多 ' + MAX_CHARS + ' 字）');
  const miss = [...new Set(nums(all))].filter(x => !have.has(x)); if (miss.length) out.push('這些數字在查證紀錄裡找不到：' + miss.join('、'));
  return out.concat([...new Set(crowded(a).concat(crowded(b)))]);
}
function known(id) { const from = id === DEMO ? DEMO_FROM : id, f = fs.readdirSync(path.join(ROOT, 'notes/watch/research')).find(x => x.endsWith('-' + from + '.md')); return new Set(nums(f ? fs.readFileSync(path.join(ROOT, 'notes/watch/research', f), 'utf8') : '')); }
function problems(id, pages = load(id)) { const have = known(id); return pages.flatMap((p, i) => pageProblems(p, i, have).map(x => '第 ' + (i + 1) + ' 張：' + x)); }
const mdOf = id => { const f = fs.readdirSync(path.join(ROOT, 'notes/watch')).find(x => x.endsWith('-' + id + '.md')); return f && path.join(ROOT, 'notes/watch', f); };
const stamp = id => require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'notes/watch/pics', id, 'draw.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);

// 雲端（watch.yml）用：還沒畫、或內容改過的都畫。某一張有問題就拿掉那張，文章裡的圖也拿掉，其他照常；封面有問題就留著原影片的封面
const PICS = path.join(ROOT, 'notes/watch/pics');
const pending = () => fs.readdirSync(PICS).filter(id => { const done = path.join(PICS, id, 'drawn.txt'); return id !== DEMO && mdOf(id) && fs.existsSync(path.join(PICS, id, 'draw.json')) && !(fs.existsSync(done) && fs.readFileSync(done, 'utf8').trim() === stamp(id)); });
async function auto() {
  let drew = 0;
  for (const id of pending()) {
    const j = path.join(PICS, id, 'draw.json'), done = path.join(PICS, id, 'drawn.txt'), md = mdOf(id);
    const bad = await render(id, null, true), list = JSON.parse(fs.readFileSync(j, 'utf8'));
    if (bad.size) {
      let t = fs.readFileSync(md, 'utf8');
      bad.forEach((why, i) => { list[i].skip = why.join('；'); if (i) t = t.replace(new RegExp('^!\\[.*\\]\\(' + (i + 1) + '\\.webp\\)\\r?\\n(\\r?\\n)?', 'm'), ''); console.log(id + ' 第 ' + (i + 1) + ' 張拿掉：' + why.join('；')); });
      fs.writeFileSync(md, t); fs.writeFileSync(j, '[\n' + list.map(x => ' ' + JSON.stringify(x)).join(',\n') + '\n]\n');
    }
    fs.writeFileSync(done, stamp(id) + '\n'); drew++; console.log(id + ' 畫好 ' + (list.length - bad.size) + ' 張');
  }
  console.log(drew ? 'drew=1' : '沒有要畫的');
}
// 畫一篇。loose：有問題的那張跳過，回傳 Map(第幾張 → 原因)；不然有問題就停
async function render(id, outDir, loose) {
  const { chromium } = require(require.resolve('playwright-core', { paths: [path.join(__dirname, 'explainer'), 'C:/Coding/podcast-collection/tool/explainer', ROOT] }));
  const dir = path.join(ROOT, 'notes/watch/pics', id), pages = load(id), out = outDir || dir;
  const have = known(id), off = new Map(pages.map((p, i) => [i, pageProblems(p, i, have)]).filter(([, x]) => x.length));
  if (off.size && !loose) throw new Error(problems(id, pages).join('\n'));
  fs.mkdirSync(path.join(out, 'social'), { recursive: true });
  const br = await chromium.launch({ executablePath: process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(f => fs.existsSync(f)) });
  let bad = [];
  // 交給瀏覽器縮到要的大小再壓縮，不用裝別的東西
  const shot = async (svg, h, [w2, h2], type, file) => {
    const g = await br.newPage({ viewport: { width: W, height: h }, deviceScaleFactor: 2 });
    await g.setContent('<style>*{margin:0}svg{display:block}</style>' + svg);
    await g.evaluate(() => { document.querySelectorAll('g.fit').forEach(e => { const [x, y, w, h] = e.dataset.box.split(' ').map(Number), b = e.getBBox(), k = Math.min(+e.dataset.max, w / b.width, h / b.height); e.setAttribute('transform', `translate(${x + w / 2 - (b.x + b.width / 2) * k} ${y + h - (b.y + b.height) * k}) scale(${k})`); }); });
    await g.evaluate(async () => { await document.fonts.ready; const s = document.getElementById('scene'); if (!s) return; const b = s.getBBox(), T = +s.dataset.top, B = +s.dataset.bottom, k = Math.min(1.25, 1030 / b.width, (B - T) / b.height), x = 561 - (b.x + b.width / 2) * k, y = (T + B) / 2 - (b.y + b.height / 2) * k; s.setAttribute('transform', `translate(${x} ${y}) scale(${k})`); const e = document.getElementById('glow'); e.setAttribute('cx', 620); e.setAttribute('cy', (T + B) / 2 + 40); });
    bad.push(...await g.evaluate(f => [...document.querySelectorAll('text')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < 14 || b.right > innerWidth - 14 || b.bottom > innerHeight - 4); }).map(e => f + ' 超出邊界：' + e.textContent), path.basename(file)));
    // 字疊在一起（道具上的字不算）
    bad.push(...await g.evaluate(f => { const l = [...document.querySelectorAll('text')].filter(e => e.textContent && !e.closest('.fit, #scene')).map(e => [e.textContent, e.getBoundingClientRect()]), o = []; l.forEach(([a, p], i) => l.slice(i + 1).forEach(([b, q]) => { if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.height, q.height) * .35) o.push(f + ' 字疊在一起：' + a + '／' + b); })); return o; }, path.basename(file)));
    const png = (await g.screenshot()).toString('base64');
    const data = await g.evaluate(async a => { const i = new Image(); i.src = 'data:image/png;base64,' + a.png; await i.decode(); const c = document.createElement('canvas'); c.width = a.w; c.height = a.h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, a.w, a.h); return c.toDataURL(a.type, .9).split(',')[1]; }, { png, w: w2, h: h2, type });
    fs.writeFileSync(file, Buffer.from(data, 'base64')); await g.close();
  };
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i], main = path.join(out, i ? (i + 1) + '.webp' : 'cover.jpg'), sq = path.join(out, 'social', (i + 1) + '.jpg');
    bad = [];
    if (!p.skip && !off.has(i)) { await shot(web(p), i ? 793 : 631, i ? SIZE.web : SIZE.cover, i ? 'image/webp' : 'image/jpeg', main); await shot(social(p), W, SIZE.social, 'image/jpeg', sq); }
    if (bad.length) off.set(i, bad);
    if (loose && (p.skip || off.has(i))) [main, sq].forEach(f => fs.rmSync(f, { force: true }));
  }
  await br.close();
  if (off.size && !loose) throw new Error([...off].map(([i, x]) => '第 ' + (i + 1) + ' 張：' + x.join('；')).join('\n'));
  // 文章的封面在 notes/watch/日期-影片ID.jpg
  const cover = path.join(out, 'cover.jpg'), md = mdOf(id);
  if (!outDir && md && fs.existsSync(cover)) fs.renameSync(cover, md.replace(/md$/, 'jpg'));
  return loose ? off : pages.length;
}
// 雲端撰稿看的說明：有哪些版型、道具、每一種怎麼填
function help() {
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'research/supply-style.json'), 'utf8')), ex = JSON.parse(fs.readFileSync(path.join(ROOT, 'notes/watch/pics', DEMO, 'draw.json'), 'utf8'));
  return ['每張圖是一個物件，全部放在一個陣列。title 一行或兩行，每行最多 14 個中文字，封面第二行最多 9 個、sub 只放一行 12 個字以內；src 寫出處；item 有 prop 道具、name 名稱、value 重點數字、note 補充，都可以不寫；hot: true 是要強調的那一個', '一張最多 ' + MAX_CHARS + ' 個字，第一張一定是 cover，後面第 N 張在文章裡寫成單獨一行 ![替代文字](N.webp)，從 2 開始', '', '版型和範例：', ...s.charts.map((c, i) => '- ' + c.kind + '（' + c.t + '）' + c.when + '\n  ' + JSON.stringify(ex[i])), '  share 加 "gone": true 會把那幾個畫成少掉的；equal 右邊的道具只能用 house、person、box；ratio 的 n 是 2–50 的整數', '', '道具：' + Object.entries(K.PROPS).map(([k, v]) => k + ' ' + v[0]).join('、')].join('\n');
}
if (require.main === module) {
  const [id, , out] = process.argv.slice(2), fail = e => { console.error(e.message); process.exit(1); };
  if (id === 'help') console.log(help());
  else if (id === 'auto') auto().catch(fail);
  else if (id === 'pending') console.log(pending().length ? 'pending=1' : 'pending=0');
  else render(id, out && path.resolve(out)).then(n => { if (!out && id !== DEMO && fs.existsSync(path.join(ROOT, 'notes/watch/pics', id, 'draw.json'))) fs.writeFileSync(path.join(ROOT, 'notes/watch/pics', id, 'drawn.txt'), stamp(id) + '\n'); console.log('畫好 ' + n + ' 張'); }).catch(fail);
}
module.exports = { DEMO, COLOR, SIZE, TYPE, MAX_CHARS, KIT, KINDS: K.KINDS, PROPS: K.PROPS, web, social, load, chars, problems, render, help };
