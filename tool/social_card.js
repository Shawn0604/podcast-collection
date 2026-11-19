// 社群圖卡：每期一張 1080×1350 的圖（Facebook、Threads 貼文用）和一張 1080×1920 的直式圖（TikTok、限時動態用），
// 由 .github/workflows/site.yml 在部署時執行：node tool/social_card.js _site
// - 輸出 _site/issues/日期/social.png、social-story.png（最近 3 期；做不成也照常部署，那一期就發純文字貼文）。
//   另外把 social.png 轉一份 social.jpg：Instagram 的發文接口只收 JPEG（tool/instagram.js）。轉不成就沒有 jpg，那一期 Instagram 不發。
// - 內容固定六層：刊頭（標誌、名稱、日期）→ 今日重點／本週重點 → 當期標題 → 三件事（事實＋說明）→ 整體觀察 → 標語與網址。
//   三件事取自 sections.json 的 text.takeaways（分號前是事實、分號後是說明）；整體觀察取自 sections.json 的 observation，沒有就不放。
// - 三個版型每天輪一個（依日期，三天一循環）：a 深綠滿版、b 淺底報紙、c 上綠下白。
//   配色只用墨綠、白、萊姆；萊姆只放在墨綠底上。沒有漸層、陰影、插圖，只靠字級、粗細、細線分層。
// - 內容太長時整體字級自動縮小（最多到八成）；換行落在標點後，不把詞切斷。
// 用 Chrome 截圖：GitHub Actions 的 ubuntu 有 google-chrome；本機用環境變數 CHROME 指定路徑。字體是思源黑體＋ Bricolage Grotesque（Google Fonts）。
// 手動：node tool/social_card.js <輸出資料夾> [issues/日期] [a|b|c]
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME || 'google-chrome';
const MAX = 3;
const VARIANTS = ['a', 'b', 'c'];
// 三天一循環：同一天永遠是同一個版型
const variantOf = date => VARIANTS[Math.floor(Date.parse(date + 'T00:00:00Z') / 864e5) % 3];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 逗號、冒號之間的一段不拆開：換行會落在標點後
const seg = s => esc(s).split(/(?<=[，：；、])/).map(x => '<span class="sg">' + x + '</span>').join('');

// sections.json → 圖卡要用的資料
function cardData(j) {
  const d = j.date, weekly = /本週精選/.test(String(j.subject || ''));
  return {
    date: d.slice(0, 4) + '.' + d.slice(5, 7) + '.' + d.slice(8, 10),
    dow: '週' + '日一二三四五六'[new Date(d + 'T12:00:00+08:00').getUTCDay()],
    kicker: weekly ? '本週重點' : '今日重點',
    title: String(j.subject || '').replace(/^📬\s*/, '').replace(/^(本週精選\s*)?\d{1,2}\/\d{1,2}\s*[｜|]\s*/, ''),
    items: require('./takeaways').takeawaysOf(j).map(t => {
      t = t.replace(/。$/, '');
      let i = t.indexOf('；'); if (i < 0) i = t.indexOf('，', 8);
      return i < 0 ? { fact: t, why: '' } : { fact: t.slice(0, i), why: t.slice(i + 1) };
    }),
    obs: String(j.observation || '').trim().replace(/。$/, ''),
  };
}

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
.sg{display:inline-block}
html,body{width:100%;height:100%}
body{font-family:'Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',sans-serif;-webkit-font-smoothing:antialiased;--k:1;--green:#0F3D2E;--lime:#C6F432;--leaf:#2F6F12;--paper:#F3F5EE}
.num,.date,.url{font-family:'Bricolage Grotesque','Noto Sans TC','Noto Sans CJK TC',sans-serif}
.card{width:100%;height:100%;display:flex;flex-direction:column;padding:72px 76px}
.mast{display:flex;align-items:center;gap:18px;padding-bottom:26px;border-bottom:2px solid var(--line)}
.mast img{width:54px;height:54px}
.mast b{font-size:34px;font-weight:700;letter-spacing:2px}
.mast .date{margin-left:auto;font-size:28px;font-weight:600;letter-spacing:1px;color:var(--accent)}
.mast .date i{font-style:normal;font-family:'Noto Sans TC','Noto Sans CJK TC',sans-serif;font-weight:500;margin-left:12px;color:var(--soft)}
.kick{margin-top:calc(46px*var(--k));font-size:26px;font-weight:700;letter-spacing:6px;color:var(--accent)}
h1{margin-top:12px;font-size:calc(84px*var(--k));line-height:1.2;font-weight:900;letter-spacing:1px}
.list{margin-top:calc(34px*var(--k))}
.it{display:grid;grid-template-columns:84px 1fr;padding:calc(26px*var(--k)) 0;border-top:2px solid var(--line)}
.it .num{font-size:calc(68px*var(--k));font-weight:800;line-height:1;color:var(--accent)}
.it .f{font-size:calc(39px*var(--k));line-height:1.38;font-weight:700}
.it .w{margin-top:10px;font-size:calc(30px*var(--k));line-height:1.5;font-weight:400;color:var(--soft)}
.obs{margin-top:auto;padding:calc(24px*var(--k)) 28px;border-left:8px solid var(--accent)}
.obs small{display:block;font-size:24px;font-weight:700;letter-spacing:5px;color:var(--accent);margin-bottom:8px}
.obs p{font-size:calc(31px*var(--k));line-height:1.55;font-weight:500}
.gap{margin-top:auto}
.foot{display:flex;align-items:baseline;margin-top:calc(30px*var(--k));padding-top:22px;border-top:2px solid var(--line);font-size:23px;color:var(--soft)}
.foot .url{margin-left:auto;font-size:30px;font-weight:700;color:var(--ink)}
.foot .url::before{content:'';display:inline-block;width:9px;height:26px;border-radius:5px;background:var(--tick);transform:skewX(-20deg);margin-right:12px;vertical-align:-3px}
.a{background:var(--green);color:#fff;--ink:#fff;--soft:rgba(255,255,255,.72);--line:rgba(255,255,255,.16);--accent:var(--lime);--tick:var(--lime)}
.b{background:var(--paper);color:var(--green);--ink:var(--green);--soft:#4A6257;--line:rgba(15,61,46,.16);--accent:var(--leaf);--tick:var(--green)}
.b .card{padding-top:0}
.b .mast{margin:0 -76px;padding:44px 76px 40px;background:var(--green);color:#fff;border:0}
.b .mast .date{color:var(--lime)} .b .mast .date i{color:rgba(255,255,255,.75)}
.b .it .num{color:var(--green)}
.b .obs{border:0;background:var(--green);color:#fff;padding:calc(26px*var(--k)) 32px}
.b .obs small{color:var(--lime)}
.c{background:#fff;color:var(--green);--ink:var(--green);--soft:#4A6257;--line:rgba(15,61,46,.16);--accent:var(--leaf);--tick:var(--green)}
.c .card{padding-top:0}
.c .top{margin:0 -76px;padding:60px 76px calc(44px*var(--k));background:var(--green);color:#fff}
.c .top .mast{border-color:rgba(255,255,255,.16)} .c .top .mast .date{color:var(--lime)} .c .top .mast .date i{color:rgba(255,255,255,.75)}
.c .top .kick{color:var(--lime)}
.c .list{margin-top:calc(8px*var(--k))} .c .it:first-child{border-top:0}
.c .it .num{color:var(--green)}
.c .obs{border-left-color:var(--green)} .c .obs small{color:var(--green)}
/* 直式（9:16）：上、下、右留給平台的介面 */
.story .card{padding:230px 150px 400px 76px}
.story.b .card,.story.c .card{padding-top:0}
.story.b .mast{margin:0 -150px 0 -76px;padding:230px 150px 44px 76px}
.story.c .top{margin:0 -150px 0 -76px;padding:230px 150px 56px 76px}
.story h1{font-size:calc(88px*var(--k))}
.story .it{padding:calc(34px*var(--k)) 0}
`;

function cardHtml(data, variant, story) {
  const mark = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'site', 'icons', 'mark-256.png')).toString('base64');
  const mast = '<div class="mast"><img src="' + mark + '" alt=""><b>早上五分鐘</b><span class="date">' + data.date + '<i>' + data.dow + '</i></span></div>';
  const head = '<div class="kick">' + data.kicker + '</div><h1>' + seg(data.title) + '</h1>';
  const list = '<div class="list">' + data.items.map((x, i) => '<div class="it"><div class="num">' + (i + 1) + '</div><div><div class="f">' + seg(x.fact) + '</div>'
    + (x.why ? '<div class="w">' + esc(x.why) + '</div>' : '') + '</div></div>').join('') + '</div>';
  const obs = data.obs ? '<div class="obs"><small>整體觀察</small><p>' + esc(data.obs) + '</p></div>' : '<div class="gap"></div>';
  const foot = '<div class="foot"><span>每天早上五分鐘，掌握真正重要的資訊</span><span class="url">fiveminute.today</span></div>';
  const inner = variant === 'c' ? '<div class="top">' + mast + head + '</div>' + list + obs + foot : mast + head + list + obs + foot;
  // 內容太長：整體縮小一點，直到放得下（最多到 0.78）
  const fit = '<script>document.fonts.ready.then(()=>{const c=document.querySelector(".card");let k=1;while(c.scrollHeight>c.clientHeight+1&&k>0.78){k-=0.02;document.body.style.setProperty("--k",k)}})</script>';
  return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">'
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Noto+Sans+TC:wght@400;500;700;900&display=swap">'
    + '<style>' + CSS + '</style></head><body class="' + variant + (story ? ' story' : '') + '"><div class="card">' + inner + '</div>' + fit + '</body></html>';
}

// PNG 轉 JPEG：依序試 ImageMagick（GitHub 的執行環境有）、Python 的 Pillow（site.yml 做分享圖時裝的）。都沒有就回傳 false
function toJpg(png, jpg) {
  const tries = [['convert', [png, '-background', 'white', '-flatten', '-quality', '92', jpg]], ['magick', [png, '-background', 'white', '-flatten', '-quality', '92', jpg]],
    ['python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],"JPEG",quality=92)', png, jpg]],
    ['python', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],"JPEG",quality=92)', png, jpg]]];
  for (const [cmd, args] of tries) {
    try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 30000 }); if (fs.existsSync(jpg) && fs.statSync(jpg).size > 20000) return true; } catch (e) { /* 換下一個 */ }
  }
  return false;
}

function render(html, out, w, h) {
  const tmp = path.join(os.tmpdir(), 'social_' + process.pid + '_' + path.basename(out) + '.html');
  fs.writeFileSync(tmp, html);
  try {
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=' + w + ',' + h, '--virtual-time-budget=9000', '--screenshot=' + path.resolve(out), 'file:///' + tmp.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 60000 });
  } finally { try { fs.unlinkSync(tmp); } catch (e) { /* 留著也沒關係 */ } }
  if (!fs.existsSync(out) || fs.statSync(out).size < 20000) throw new Error('沒有截到圖：' + out);
}

// 備用圖：當期圖卡還沒上線（網站部署失敗或太慢）時 Instagram 用它（tool/instagram.js），文字照樣是當期三件事。
// 不含日期與當期內容，所以哪一天用都對。成品放在 site/social-fallback.jpg（隨網站部署，舊的部署也有）。
// 改這段後重做：CHROME=Chrome 路徑 node tool/social_card.js --brand site/social-fallback.jpg
function brandHtml() {
  const mark = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'site', 'icons', 'mark-256.png')).toString('base64');
  const mast = '<div class="mast"><img src="' + mark + '" alt=""><b>早上五分鐘</b><span class="date"><i>每天早上</i></span></div>';
  const head = '<div class="kick">今日重點</div><h1>' + seg('昨晚的美股、台股、利率與 AI 重點，') + '<br>' + seg('一封信看完') + '</h1>';
  const list = '<div class="list">' + ['完全免費', '五分鐘內讀完', '可隨時取消訂閱'].map((t, i) => '<div class="it"><div class="num">' + (i + 1) + '</div><div><div class="f">' + esc(t) + '</div></div></div>').join('') + '</div>';
  const obs = '<div class="obs"><small>我們的原則</small><p>少一點資訊，多一點理解</p></div>';
  const foot = '<div class="foot"><span>每天早上五分鐘，掌握真正重要的資訊</span><span class="url">fiveminute.today</span></div>';
  return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">'
    + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Noto+Sans+TC:wght@400;500;700;900&display=swap">'
    + '<style>' + CSS + '</style></head><body class="a"><div class="card">' + mast + head + list + obs + foot + '</div></body></html>';
}

module.exports = { variantOf, cardData, cardHtml, brandHtml };

if (require.main === module && process.argv[2] === '--brand') {
  const out = process.argv[3] || path.join(ROOT, 'site', 'social-fallback.jpg');
  const png = path.join(os.tmpdir(), 'social_brand_' + process.pid + '.png');
  render(brandHtml(), png, 1080, 1350);
  if (!toJpg(png, out)) { console.error('轉不出 JPEG（需要 ImageMagick 或 Pillow）'); process.exit(1); }
  console.log('備用圖：' + out);
} else if (require.main === module) {
  const [outArg, dirArg, vArg] = process.argv.slice(2);
  if (!outArg) { console.error('用法：node tool/social_card.js <輸出資料夾> [issues/日期] [a|b|c]'); process.exit(2); }
  const all = fs.readdirSync(path.join(ROOT, 'issues')).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(ROOT, 'issues', d, 'sections.json'))).sort().reverse();
  const dates = dirArg ? [path.basename(dirArg)] : all.slice(0, MAX);
  let done = 0;
  for (const d of dates) {
    try {
      // 三件事：text.takeaways 不像樣就用 summary.json（tool/takeaways.js）；不到 3 件也照做，有圖卡貼文才好看
      const data = cardData(require('./takeaways').withSummary(JSON.parse(fs.readFileSync(path.join(ROOT, 'issues', d, 'sections.json'), 'utf8')), path.join(ROOT, 'issues', d)));
      if (!data.items.length) throw new Error('沒有三件事可放');
      const v = VARIANTS.includes(vArg) ? vArg : variantOf(d), dir = path.join(outArg, 'issues', d);
      fs.mkdirSync(dir, { recursive: true });
      render(cardHtml(data, v, false), path.join(dir, 'social.png'), 1080, 1350);
      render(cardHtml(data, v, true), path.join(dir, 'social-story.png'), 1080, 1920);
      const jpg = toJpg(path.join(dir, 'social.png'), path.join(dir, 'social.jpg'));
      done++;
      console.log(d + '：版型 ' + v.toUpperCase() + (data.obs ? '' : '（沒有整體觀察）') + (jpg ? '' : '（沒有轉出 social.jpg）'));
    } catch (e) { console.log(d + ' 的社群圖卡沒做成：' + e.message); }
  }
  console.log('做好 ' + done + ' 期的社群圖卡');
}
