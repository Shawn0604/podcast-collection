# 每日短影音（新聞解說，9:16，約 45 秒）：讀 issues/日期/short.json，產生 MP4 與字幕檔。
# 用法：python3 tool/short_video.py issues/2026-11-18 輸出資料夾
#   輸出：輸出資料夾/日期.mp4、日期.srt；工作檔在 輸出資料夾/work（旁白快取，重跑不會再花 Gemini 額度）
# 旁白：Gemini 語音（環境變數 GEMINI_API_KEY，AI Studio 免費金鑰）。免費額度每分鐘 3 次、每個模型每天 10 次，一支 7 場＝7 次。
#   第一個模型當天額度用完就整支改用第二個模型重做（一支影片不混用兩種聲音）。兩個都不行就失敗結束，不發影片（當天的圖片貼文照常）。
#   本機預覽可設 TTS_ENGINE=edge（需要 pip install edge-tts；聲音只供內部試聽，不可公開發布）。
# 畫面：每一場是一種版型（hook、chart、bignumber、cards、chain、takeaway、cta），內容全部來自 short.json，
#   用 Chrome 截圖成 PNG，FFmpeg 交叉淡入合成。格式與寫稿規則見 docs/shorts.md；上線前用 node tool/check_short.js 檢查。
import base64, datetime, hashlib, html, json, os, re, shutil, subprocess, sys, time, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W, H, FPS = 1080, 1920, 30
SCENE_GAP = 0.25   # 場與場之間的停頓（秒）
XF = 0.20          # 交叉淡入
TAIL = 0.7         # 片尾多留
LEAD = 0.12        # 畫面比聲音早一點換
# 2026-12-02 使用者覺得聲音「有點難聽」，試聽後選了 3.8 模型的 Charon（男聲）。3.8 用 Interactions API、風格放在獨立欄位（tts_gemini38）；
# 額度用完依序換下一個模型、整支重做（不混用聲音）。每個模型的免費額度各自計算，台北下午 4 點重置
GEMINI_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
# 2026-12-05 使用者：「我希望是女生的聲音，請參考豪享生活的女生聲音」→ 量了豪享 12/2 收盤 Reel 的旁白（音高中位數 220 Hz、10–90% 落在 153–304 Hz、
#   語速和 Charon 差不多），做了 5 個女聲試聽（handoff/女聲試聽_2026-12-05）。使用者聽完：「1 不錯但聲音很低，我會選 4」→ Despina（210 Hz、141–308 Hz）
# 同天使用者：「小五太老了、聽起來有點男生」→ 量了 Despina：中位數 210 Hz，但有些句子掉到 141 Hz，加上風格寫「財經節目主持人」，聽起來老成。
#   做了 4 個年輕女聲試聽（handoff/年輕女聲試聽_2026-12-05，風格改「二十出頭的年輕女生」），使用者選 1：Leda（224 Hz、10% 也有 171 Hz，不掉到低音）
GEMINI_VOICE = 'Leda'
# 2026-12-16 使用者：「維持之前那個最好流量的 reels 設定，全部都維持一樣」→ 2026-12-17 起回到 12/02–12/03（FB 一天 5.7 萬、3 萬觀看）那時的 Charon 男聲和風格
GEMINI_VOICE = 'Charon'
# 3.8 的風格：一句話放在 speech_metadata.style（官方文件：把長篇指示塞進要念的文字，是聲音飄掉最常見的原因）
# 2026-12-05 使用者：自我介紹片的速度「非常可以…之後都用這個設定」→ 「節奏明快，不拖長音」改成慢一點、每句停一下（和 explainer/voice.py 的 V6_STYLE 一致）
GEMINI_STYLE_38 = '台灣口音的國語，像財經節目主持人在解說：自然、有精神、節奏明快，不拖長音'  # 2026-12-17 起回到 12/03 的風格（見上面 GEMINI_VOICE）
# 2026-11-28：FB 短影音觀眾 45 歲以上占八成 → 語速放慢、咬字清楚、句子之間停一下
GEMINI_STYLE = '用台灣口音的國語，語氣溫暖、自然，語速比一般聊天稍慢、咬字清楚，每句之間稍微停頓，像在跟朋友聊今天看到的新聞，不要像新聞主播，說：'
# 傍晚獨立短片的完整版語音（使用者 2026-12-27 聽了 7 種，選「語氣_加強」：完整版模型＋這個風格＋有輕重的標點；輕量版念同樣的指示、再加速，使用者說「很奇怪」）。
# 完整版每天 10 次，早上那支用 6–7 次，所以只給排前面的 3 支（每天輪流，clips.py solo_order），其餘照舊用輕量版
GEMINI_STYLE_SOLO = '台灣口音的國語，像財經節目主持人在講今天最大的新聞：抑揚頓挫明顯，重點數字和轉折加重、拉高，節奏明快，最後一句收得肯定，完全照稿念，不加語助詞'
SOLO_FULL_MAX = 3
GEMINI_GAP = 21.0  # 免費額度每分鐘 3 次
# 2026-12-24：配音做好後用語音辨識核對數字（tool/voice_check.py），念錯就重配。12/22「10 億」念成「一億」、12/18「11.48%」念成「1.48%」都發出去了
VOICE_RETRY = 2        # 一場最多重配幾次
VOICE_RETRY_ALL = 4    # 一支最多重配幾次（每個模型每天 10 次、一支用 6–7 次）
# 英文版（short.json 的 "lang": "en"，放在 issues/日期/en/short.json）：旁白用 Kokoro（開源、Apache 2.0、可商用），
#   在本機或 Actions 上跑，不花 Gemini 額度。模型檔第一次會下載到 KOKORO_DIR（預設 ~/.cache/kokoro，約 340MB）
KOKORO_VOICE = 'af_heart'
KOKORO_SPEED = 1.0
KOKORO_FILES = {'kokoro-v1.0.onnx': 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx',
                'voices-v1.0.bin': 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin'}

UI = {
    'zh': dict(brand='早上五分鐘', tag='新聞解說', tagline='每天早上五分鐘，掌握真正重要的資訊', btn='免費訂閱電子報', bio='訂閱連結在貼文下方',
               disclaimer='資訊整理，不是買賣建議', keypoints='重點', bullet='・', html='zh-Hant', suffix=''),
    'en': dict(brand='FiveMinute Daily', tag='News explained', tagline='What you need to know today, in five minutes', btn='Subscribe free',
               bio='Signup link below', disclaimer='For information only, not investment advice', keypoints='KEY POINTS', bullet='• ', html='en', suffix='-en'),
}
LANG = ['zh']  # main() 依 short.json 設定


def U(k):
    return UI[LANG[0]][k]


esc = html.escape


def find_ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        if os.environ.get('FFMPEG_OPTIONAL'):  # tool/test_clips.js：只算挑段、開頭規則，不做影片
            return 'ffmpeg'
        raise SystemExit('找不到 ffmpeg')


def find_chrome():
    if os.environ.get('CHROME'):
        return os.environ['CHROME']
    for c in ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']:
        if shutil.which(c):
            return shutil.which(c)
    win = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
    if os.path.exists(win):
        return win
    raise SystemExit('找不到 Chrome（可設定環境變數 CHROME）')


FFMPEG = find_ffmpeg()


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode:
        print(r.stderr[-3000:])
        raise SystemExit('執行失敗：' + Path(cmd[0]).name)
    return r


def b64(p):
    return base64.b64encode(Path(p).read_bytes()).decode()


MARK = 'data:image/png;base64,' + b64(ROOT / 'site/icons/mark-256.png')
BADGE = 'data:image/svg+xml;base64,' + b64(ROOT / 'site/icons/favicon.svg')

# ---------- 畫面 ----------
CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden}
body{font-family:'Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',sans-serif;-webkit-font-smoothing:antialiased;
 --green:#0F3D2E;--lime:#C6F432;--leaf:#2F6F12;--paper:#F3F5EE;position:relative}
.dark{background:var(--green);color:#fff;--ink:#fff;--soft:rgba(255,255,255,.72);--line:rgba(255,255,255,.18);--acc:var(--lime);--card:rgba(255,255,255,.07)}
.light{background:var(--paper);color:var(--green);--ink:var(--green);--soft:#4A6257;--line:rgba(15,61,46,.16);--acc:var(--leaf);--card:#fff}
.num,.en{font-family:'Bricolage Grotesque','Noto Sans TC',sans-serif}
.bar{position:absolute;top:196px;left:76px;right:150px;display:flex;align-items:center;gap:16px}
.bar img{width:56px;height:56px}
.bar b{font-size:34px;font-weight:700;letter-spacing:2px}
.bar span{margin-left:auto;font-size:26px;font-weight:600;color:var(--soft);letter-spacing:2px}
.prog{position:absolute;top:280px;left:76px;right:150px;display:flex;gap:8px}
.prog i{flex:1;height:6px;border-radius:3px;background:var(--line)}
.prog i.on{background:var(--acc)}
.stage{position:absolute;top:350px;left:76px;right:110px;height:860px;overflow:hidden}
.fit{position:relative}
.src{position:absolute;top:1226px;left:76px;right:150px;font-size:23px;line-height:1.4;color:var(--soft)}
.cap{position:absolute;top:1290px;left:60px;right:140px;display:flex}
.cap p{background:#071F17;color:#fff;border-left:10px solid var(--lime);border-radius:14px;padding:22px 30px;
 font-size:54px;line-height:1.38;font-weight:700;letter-spacing:1px;text-wrap:balance}
.cap p b{color:var(--lime);font-weight:900;white-space:nowrap}
.cap .sg{display:inline-block}
.hide{visibility:hidden}
.dim{opacity:.35}
.kick{font-size:30px;font-weight:700;letter-spacing:6px;color:var(--acc)}
h1{font-size:104px;line-height:1.18;font-weight:900;letter-spacing:1px;margin-top:20px;white-space:nowrap}
h1 em,h2 em{font-style:normal;color:var(--acc)}
h2{font-size:64px;line-height:1.2;font-weight:900}
.teaser{font-size:48px;line-height:1.5;font-weight:700;margin-top:60px;color:var(--soft)}
.chips{margin-top:56px;display:flex;flex-direction:column;gap:20px}
.chip{display:flex;align-items:baseline;gap:18px;padding:24px 30px;border-radius:18px;background:var(--card);border:2px solid var(--line);font-size:40px;font-weight:700}
.chip small{font-size:28px;font-weight:600;color:var(--acc);letter-spacing:3px;min-width:110px}
.cards{margin-top:44px;display:flex;flex-direction:column;gap:26px}
.cardx{background:var(--card);border:2px solid var(--line);border-radius:22px;padding:34px 36px}
.cardx .d{font-size:28px;font-weight:700;color:var(--acc);letter-spacing:2px}
.cardx .t{margin-top:8px;font-size:50px;font-weight:900;line-height:1.25}
.cardx .s{margin-top:12px;font-size:32px;line-height:1.5;color:var(--soft)}
.cardx.solid{background:var(--green);color:#fff;border:0}
.cardx.solid .s{color:rgba(255,255,255,.82)}
.node{border-radius:22px;padding:30px 36px;background:var(--card);border:3px solid var(--line)}
.node .t{font-size:60px;font-weight:900}
.node .s{font-size:30px;color:var(--soft);margin-top:4px}
.node.hot{background:var(--green);color:#fff;border-color:var(--green)}
.node.hot .s{color:var(--lime)}
.arrow{display:flex;align-items:center;gap:20px;padding:14px 0 14px 46px;font-size:32px;font-weight:700;color:var(--acc)}
.arrow i{font-style:normal;font-size:56px;line-height:1}
.big{font-size:150px;font-weight:800;line-height:1;color:var(--acc);margin-top:30px;letter-spacing:-2px}
.big small{font-size:56px;font-weight:800;margin-left:10px;letter-spacing:0;font-family:'Noto Sans TC'}
.note{font-size:32px;color:var(--soft);margin-top:14px}
.bars{margin-top:56px;display:flex;flex-direction:column;gap:30px}
.brow .l{font-size:30px;color:var(--soft);margin-bottom:10px;display:flex}
.brow .l b{margin-left:auto;color:var(--ink);font-size:34px}
.brow .b{height:64px;border-radius:12px;background:var(--line)}
.brow .b.hl{background:var(--acc)}
.pt h2{margin-top:16px}
.pt + .pt h2{margin-top:44px}
.pt .s{font-size:34px;color:var(--soft);margin-top:12px}
.cta{display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:60px}
.cta img{width:180px;height:180px}
.cta h2{font-size:92px;margin-top:30px;letter-spacing:4px}
.cta p{font-size:36px;color:var(--soft);margin-top:18px}
.btn{margin-top:60px;background:var(--lime);color:var(--green);font-size:48px;font-weight:900;padding:30px 64px;border-radius:999px}
.url{margin-top:28px;font-size:46px;font-weight:700}
.lang-en{font-family:'Bricolage Grotesque',sans-serif}
.lang-en .bar b{letter-spacing:0}
.lang-en .bar span{letter-spacing:1px}
.lang-en .kick{letter-spacing:3px}
.lang-en h1{letter-spacing:-1px;line-height:1.08}
.lang-en h2{line-height:1.12}
.lang-en .chip small{letter-spacing:2px;min-width:0}
.lang-en .cardx .d{letter-spacing:1px}
.lang-en .cap p{font-size:50px;line-height:1.3;letter-spacing:0}
.lang-en .big small{font-family:'Bricolage Grotesque'}
.lang-en .cta h2{font-size:78px;letter-spacing:0}
"""
# 字型載入後：大標題太寬就縮字；畫面內容比舞台高或寬，就整個等比例縮小，不會壓到出處和字幕
FIT = ("<script>document.fonts.ready.then(()=>{const s=document.querySelector('.stage'),f=s.firstElementChild;"
       "document.querySelectorAll('h1').forEach(h=>{let z=104;while(h.scrollWidth>h.clientWidth&&z>56){z-=4;h.style.fontSize=z+'px'}});"
       "const r=Math.min(1,s.clientHeight/f.scrollHeight,s.clientWidth/f.scrollWidth);"
       "if(r<1){f.style.transformOrigin='top left';f.style.transform='scale('+r+')'}})</script>")
FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800'
         '&family=Noto+Sans+TC:wght@400;500;700;900&display=block">')


def txt(s):
    """文字欄位：跳脫 HTML；*強調* 變強調色；換行變 <br>"""
    s = esc(str(s or ''))
    s = re.sub(r'\*([^*]+)\*', r'<em>\1</em>', s)
    return s.replace('\n', '<br>')


def vis(k, at):
    return '' if k >= int(at or 0) else ' hide'


def caption_html(s):
    """字幕：句尾不放標點、句中句號改逗號、數字用強調色、只在標點後換行"""
    if LANG[0] == 'en':  # 英文：句尾逗號句號拿掉（問號保留），數字強調，照字詞自然換行
        s = re.sub(r'[,.;:]$', '', s.strip())
        return re.sub(r'(\$?\d[\d,\.:]*\d%?|\$?\d%?)', r'<b>\1</b>', esc(s, quote=False))  # quote=False：撇號不能變成 &#x27;（數字會被強調）
    s = re.sub(r'[，。；：、]$', '', s).replace('。', '，')
    s = re.sub(r'([\d][\d,\.]*\s*(?:%|億美元|萬億|億|萬|多點|點|元|美元)?)', r'<b>\1</b>', esc(s))
    return ''.join(f'<span class="sg">{x}</span>' for x in re.split(r'(?<=[，：；、？])', s) if x)


def st_hook(sc, k):
    chips = ''.join(f'<div class="chip{vis(k, c.get("at", 1))}"><small>{txt(c.get("label"))}</small><span class="num">{txt(c.get("text"))}</span></div>'
                    for c in sc.get('chips', []))
    return f'<div class="kick">{txt(sc.get("kicker"))}</div><h1>{txt(sc.get("title"))}</h1><div class="chips">{chips}</div>'


def st_chart(sc, k, ann_on=True):
    pts = sc['points']
    show = sum(1 for p in pts if k >= int(p.get('at', 0)))
    vals = [float(p['value']) for p in pts]
    pad = (max(vals) - min(vals)) * 0.12 or abs(max(vals)) * 0.05 or 1
    lo, hi = min(vals) - pad, max(vals) + pad
    n = len(pts)
    x0, x1, yt, yb = 110, 790, 170, 620
    X = lambda i: x0 + (x1 - x0) * (i / (n - 1) if n > 1 else 0.5)
    Y = lambda v: yb - (yb - yt) * (v - lo) / (hi - lo)
    up, down = '#C0392B', '#2F6F12'  # 紅漲綠跌（和日報一樣）
    fmt = lambda v: f'{v:,.0f}' if abs(v) >= 100 else f'{v:,.2f}'.rstrip('0').rstrip('.')
    path = ' '.join(f"{'M' if i == 0 else 'L'}{X(i):.0f},{Y(vals[i]):.0f}" for i in range(show))
    # 線往下走的點，標籤放下面；往上走放上面
    dots = ''
    for i in range(show):
        v = vals[i]
        below = i > 0 and v < vals[i - 1]
        dots += (f'<circle cx="{X(i):.0f}" cy="{Y(v):.0f}" r="14" fill="#0F3D2E"/>'
                 f'<text x="{X(i):.0f}" y="{Y(v) + (70 if below else -40):.0f}" text-anchor="middle" font-size="42" font-weight="800" fill="#0F3D2E" font-family="Bricolage Grotesque">{fmt(v)}</text>'
                 f'<text x="{X(i):.0f}" y="760" text-anchor="middle" font-size="30" fill="#4A6257">{esc(str(pts[i].get("label", "")))}</text>')
    # 每一段的漲跌：變動最大的那段寫「點數（%）」，其他段只寫 %
    segs = [(i, vals[i] - vals[i - 1]) for i in range(1, n)]
    biggest = max(segs, key=lambda s: abs(s[1]))[0] if segs else -1
    ann = ''
    for i, d in segs:
        if i >= show or not ann_on:
            continue
        pct = d / vals[i - 1] * 100 if vals[i - 1] else None  # 前一個是 0，算不出百分比
        arrow, col = ('▲', up) if d > 0 else ('▼', down) if d < 0 else ('－', '#4A6257')
        unit = sc.get('unit', '')
        if i == biggest and unit:
            label = f'{arrow} {fmt(abs(d))} {unit}' + (f'（{pct:+.1f}%）'.replace('-', '−') if pct is not None else '')
        else:
            label = f'{arrow} {abs(pct):.1f}%' if pct is not None else f'{arrow} {fmt(abs(d))}'
        mx, my = (X(i - 1) + X(i)) / 2, (Y(vals[i - 1]) + Y(vals[i])) / 2
        w = sum(40 if ord(c) > 255 else 25 for c in label)  # 約略字寬，不超出圖的右邊
        ann += f'<text x="{min(mx + 30, 895 - w):.0f}" y="{my - 14:.0f}" font-size="40" font-weight="900" fill="{col}">{esc(label)}</text>'
    grid = ''.join(f'<line x1="40" x2="880" y1="{yt + (yb - yt) * f:.0f}" y2="{yt + (yb - yt) * f:.0f}" stroke="rgba(15,61,46,.10)" stroke-width="2"/>' for f in (0, .5, 1))
    svg = f'<svg width="900" height="790" viewBox="0 0 900 790">{grid}<path d="{path}" fill="none" stroke="#0F3D2E" stroke-width="8" stroke-linejoin="round"/>{dots}{ann}</svg>'
    b = sc.get('badge')
    badge = (f'<div class="chip{vis(k, b.get("at", 0))}" style="position:absolute;top:110px;right:0;background:#0F3D2E;color:#fff;border:0;font-size:34px">'
             f'<small style="color:#C6F432;min-width:0">{txt(b.get("label", ""))}</small>{txt(b.get("text"))}</div>') if b else ''
    t = sc.get('total')
    total = (f'<div class="kick{vis(k, t.get("at", 1))}" style="position:absolute;top:0;right:0;letter-spacing:2px;font-size:34px;color:var(--ink)">'
             f'{txt(t.get("label"))} <span class="num" style="color:var(--acc);font-size:44px">{txt(t.get("value"))}</span></div>') if t else ''
    return f'<div class="kick">{txt(sc.get("kicker"))}</div>{total}<div style="margin-top:40px">{svg}</div>{badge}'


def st_bignumber(sc, k):
    at = int(sc.get('at', 1 if sc.get('teaser') else 0))
    mx = max([float(b['value']) for b in sc.get('bars', [])] + [1e-9])
    bars = ''.join(f'<div class="brow{vis(k, b.get("at", at))}"><div class="l">{txt(b.get("label"))}<b class="num">{txt(b.get("text", b["value"]))}</b></div>'
                   f'<div class="b{" hl" if b.get("hl") else ""}" style="width:{max(float(b["value"]), 0) / mx * 100:.1f}%"></div></div>' for b in sc.get('bars', []))
    teaser = f'<div class="teaser">{txt(sc.get("teaser"))}</div>' if sc.get('teaser') and k < at else ''
    return (f'<div class="kick">{txt(sc.get("kicker"))}</div><h2 style="margin-top:16px">{txt(sc.get("title"))}</h2>{teaser}'
            f'<div class="{"" if k >= at else "hide"}"><div class="big num">{txt(sc.get("value"))}<small>{txt(sc.get("unit"))}</small></div>'
            f'<div class="note">{txt(sc.get("note"))}</div><div class="bars">{bars}</div></div>')


def st_cards(sc, k):
    cards = ''.join(f'<div class="cardx{vis(k, c.get("at", i + 1))}"><div class="d">{txt(c.get("tag"))}</div><div class="t">{txt(c.get("title"))}</div>'
                    f'<div class="s">{txt(c.get("sub"))}</div></div>' for i, c in enumerate(sc.get('cards', [])))
    return f'<div class="kick">{txt(sc.get("kicker"))}</div><h2 style="margin-top:16px">{txt(sc.get("title"))}</h2><div class="cards">{cards}</div>'


def st_chain(sc, k):
    out = ''
    nodes = sc.get('nodes', [])
    for i, nd in enumerate(nodes):
        at = nd.get('at', i)
        if i and nd.get('link'):
            out += f'<div class="arrow{vis(k, at)}"><i>↓</i>{txt(nd["link"])}</div>'
        hot = nd.get('hot') and k >= int(at)
        out += f'<div class="node{vis(k, at)}{" hot" if hot else ""}"><div class="t">{txt(nd.get("title"))}</div><div class="s">{txt(nd.get("sub"))}</div></div>'
    return f'<div class="kick">{txt(sc.get("kicker"))}</div><div style="margin-top:44px">{out}</div>'


def st_takeaway(sc, k):
    card = sc.get('card') or {}
    at = int(card.get('at', 1)) if card else 99
    pts = ''.join(f'<div class="pt"><h2>{txt(p.get("mark", ""))} {txt(p.get("title"))}</h2><div class="s">{txt(p.get("sub"))}</div></div>' for p in sc.get('points', []))
    bullets = '<br>'.join(U('bullet') + txt(b) for b in card.get('bullets', []))
    box = (f'<div class="{"" if k >= at else "hide"}" style="margin-top:60px"><div class="cardx solid"><div class="t" style="font-size:56px">{txt(card.get("title"))}</div>'
           f'<div class="s" style="margin-top:22px">{bullets}</div></div></div>') if card else ''
    return f'<div class="kick">{txt(sc.get("kicker", U("keypoints")))}</div><div class="{"dim" if card and k >= at else ""}">{pts}</div>{box}'


def st_cta(sc, k):
    last = len(sc['lines']) - 1
    return (f'<div class="cta"><img src="{MARK}"><h2>{U("brand")}</h2><p>{U("tagline")}</p>'
            f'<div class="btn">{U("btn")}</div><div class="url en">fiveminute.today{"/en" if LANG[0] == "en" else ""}</div>'
            f'<p style="font-size:30px;margin-top:30px">{U("bio") if k >= last else "&nbsp;"}</p></div>')


STAGES = dict(hook=st_hook, chart=st_chart, bignumber=st_bignumber, cards=st_cards, chain=st_chain, takeaway=st_takeaway, cta=st_cta)

# ---------- v4 版型（使用者 2026-11-27，學 FB 粉專「晶思 Chip Think」）----------
# short.json 寫 "style": "v4" 才用（或環境變數 SHORT_STYLE=v4）。和舊版的差別：
# - 一張固定的深綠畫布（細格線），上方固定主題列（short.json 的 topic），整支不換底色；同一場裡換句是直接切換，只有換場才短暫淡入淡出（沒有字疊在一起的重影）
# - 「畫關係」的版型：grid（圖示數量格，例如連賣 9 天）、flow（誰賣、誰買、流向哪裡）、quote（文件或公告的關鍵一句標亮）
# - 字幕一行短句、白字、不加底框；結尾是故事的問題（question），品牌只留在左上角
STYLE = ['v3']
CSS4 = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden}
body{font-family:'Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',sans-serif;-webkit-font-smoothing:antialiased;position:relative;
 background:#0B3326;color:#fff;--ink:#fff;--soft:rgba(255,255,255,.66);--line:rgba(255,255,255,.16);--acc:#C6F432;--card:rgba(255,255,255,.06);
 --up:#FF7A6B;--down:#86E39B;--green:#0F3D2E;--lime:#C6F432}
body::before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.035) 2px,transparent 2px),linear-gradient(90deg,rgba(255,255,255,.035) 2px,transparent 2px);background-size:72px 72px}
.num,.en{font-family:'Bricolage Grotesque','Noto Sans TC',sans-serif}
.brand{position:absolute;top:176px;left:76px;right:150px;display:flex;align-items:center;gap:14px;font-size:28px;font-weight:700;letter-spacing:2px}
.brand img{width:46px;height:46px}
.brand span{margin-left:auto;color:var(--soft);font-weight:600;font-size:26px}
.topic{position:absolute;top:262px;left:76px;right:150px}
.topic small{display:flex;align-items:center;gap:14px;font-size:26px;font-weight:700;letter-spacing:4px;color:var(--acc)}
.topic small::before{content:'';width:44px;height:3px;background:var(--acc)}
.topic b{display:block;margin-top:12px;font-size:50px;line-height:1.25;font-weight:900;letter-spacing:1px}
.topic b em{font-style:normal;color:var(--acc)}
.prog{position:absolute;top:420px;left:76px;right:150px;display:flex;gap:8px}
.prog i{flex:1;height:5px;border-radius:3px;background:var(--line)}
.prog i.on{background:var(--acc)}
.stage{position:absolute;top:480px;left:76px;right:110px;height:720px;overflow:hidden}
.fit{position:relative}
.src{position:absolute;top:1222px;left:76px;right:150px;font-size:27px;line-height:1.4;color:var(--soft);border-left:4px solid var(--line);padding-left:14px}
.cap{position:absolute;top:1290px;left:56px;right:110px;text-align:center}
.cap p{display:inline;font-size:66px;line-height:1.38;font-weight:900;letter-spacing:1px;text-wrap:balance}
.cap p b{color:var(--acc);white-space:nowrap}
.cap .sg{display:inline-block}
.hide{visibility:hidden}
.dim{opacity:.3}
.kick{font-size:28px;font-weight:700;letter-spacing:4px;color:var(--soft)}
h1{font-size:112px;line-height:1.15;font-weight:900;margin-top:10px;white-space:nowrap}
h1 em,h2 em{font-style:normal;color:var(--acc)}
h2{font-size:64px;line-height:1.2;font-weight:900}
.tiles{margin-top:56px;display:grid;grid-template-columns:1fr 1fr;gap:22px}
.tile{border:2px solid var(--line);border-radius:22px;padding:28px 30px;background:var(--card)}
.tile small{display:block;font-size:28px;color:var(--soft);font-weight:700;letter-spacing:2px}
.tile b{display:block;margin-top:10px;font-size:64px;font-weight:800;line-height:1.05}
.tile i{display:block;margin-top:8px;font-style:normal;font-size:28px;color:var(--soft)}
.up{color:var(--up)} .down{color:var(--down)}
.grid{margin-top:40px;display:grid;gap:18px}
.cell{aspect-ratio:1;border-radius:18px;border:2px solid var(--line);display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--card)}
.cell b{font-size:58px;font-weight:900;line-height:1}
.cell small{margin-top:8px;font-size:24px;color:var(--soft);font-weight:700}
.cell.on{border-color:var(--down);background:rgba(134,227,155,.12)}
.cell.on b{color:var(--down)}
.cell.up.on{border-color:var(--up);background:rgba(255,122,107,.12)}
.cell.up.on b{color:var(--up)}
.gridnote{margin-top:30px;font-size:40px;font-weight:900}
.gridnote em{font-style:normal;color:var(--acc)}
.flow{position:relative;height:640px;margin-top:20px}
.fnode{position:absolute;width:350px;border-radius:22px;border:2px solid var(--line);background:#0E3A2C;padding:26px 28px}
.fnode .t{font-size:44px;white-space:nowrap;font-weight:900;line-height:1.15}
.fnode .s{margin-top:8px;font-size:28px;color:var(--soft)}
.fnode.c{left:50%;transform:translateX(-50%);width:380px;text-align:center;border-color:var(--acc);border-width:3px}
.flab{position:absolute;font-size:30px;font-weight:900;white-space:nowrap}
.quote{margin-top:40px;background:#F3F1E8;color:#1D2A24;border-radius:20px;padding:40px 40px 44px}
.quote .from{font-size:26px;color:#6A7570;letter-spacing:1px;border-bottom:2px solid #DAD7CB;padding-bottom:18px}
.quote .ln{height:18px;border-radius:9px;background:#E2DFD3;margin-top:22px}
.quote .hl{margin-top:30px;background:#FFF6C9;border-left:10px solid #E0A800;padding:24px 26px;font-size:44px;font-weight:900;line-height:1.35}
.quote .hl small{display:block;margin-top:10px;font-size:30px;font-weight:700;color:#A33B2E}
.say{margin-top:40px;border:3px solid var(--acc);border-radius:26px;padding:40px 40px;background:rgba(198,244,50,.06)}
.say .t{font-size:60px;font-weight:900;line-height:1.25}
.say .s{margin-top:22px;font-size:34px;line-height:1.55;color:var(--soft)}
.ask{margin-top:70px;text-align:center}
.ask small{font-size:30px;color:var(--soft);font-weight:700;letter-spacing:4px}
.ask b{display:block;margin-top:26px;font-size:76px;line-height:1.3;font-weight:900}
.ask b em{font-style:normal;color:var(--acc)}
.ask p{margin-top:70px;font-size:32px;color:var(--soft)}
.chartbox{margin-top:30px}
/* 沿用舊版的版型（bignumber、cards、chain、takeaway）在深色畫布上的樣式 */
.teaser{font-size:48px;line-height:1.5;font-weight:700;margin-top:60px;color:var(--soft)}
.cards{margin-top:44px;display:flex;flex-direction:column;gap:26px}
.cardx{background:var(--card);border:2px solid var(--line);border-radius:22px;padding:34px 36px}
.cardx .d{font-size:28px;font-weight:700;color:var(--acc);letter-spacing:2px}
.cardx .t{margin-top:8px;font-size:50px;font-weight:900;line-height:1.25}
.cardx .s{margin-top:12px;font-size:32px;line-height:1.5;color:var(--soft)}
.cardx.solid{border:3px solid var(--acc);background:rgba(198,244,50,.06)}
.node{border-radius:22px;padding:30px 36px;background:var(--card);border:3px solid var(--line)}
.node .t{font-size:56px;font-weight:900}
.node .s{font-size:30px;color:var(--soft);margin-top:4px}
.node.hot{border-color:var(--acc);background:rgba(198,244,50,.06)}
.node.hot .s{color:var(--acc)}
.arrow{display:flex;align-items:center;gap:20px;padding:14px 0 14px 46px;font-size:32px;font-weight:700;color:var(--acc)}
.arrow i{font-style:normal;font-size:56px;line-height:1}
.big{font-size:150px;font-weight:800;line-height:1;color:var(--acc);margin-top:30px;letter-spacing:-2px}
.big small{font-size:56px;font-weight:800;margin-left:10px;letter-spacing:0;font-family:'Noto Sans TC'}
.note{font-size:32px;color:var(--soft);margin-top:14px}
.bars{margin-top:56px;display:flex;flex-direction:column;gap:30px}
.brow .l{font-size:30px;color:var(--soft);margin-bottom:10px;display:flex}
.brow .l b{margin-left:auto;color:var(--ink);font-size:34px}
.brow .b{height:56px;border-radius:12px;background:var(--line)}
.brow .b.hl{background:var(--acc)}
.pt h2{margin-top:16px}
.pt + .pt h2{margin-top:44px}
.pt .s{font-size:34px;color:var(--soft);margin-top:12px}
.lang-en{font-family:'Bricolage Grotesque',sans-serif}
.lang-en .topic small,.lang-en .kick{letter-spacing:2px}
.lang-en h1{letter-spacing:-1px;line-height:1.05}
.lang-en .topic b{font-size:42px;letter-spacing:0;line-height:1.2}
.lang-en{--up:#86E39B;--down:#FF7A6B}  /* 英文版綠漲紅跌（西方習慣，品質準則第 14 條） */
.lang-en .big small{font-family:'Bricolage Grotesque'}
.lang-en .cap p{font-size:52px;line-height:1.3;letter-spacing:0}
"""


def v4_hook(sc, k):
    tiles = ''.join(f'<div class="tile{vis(k, c.get("at", 1))}"><small>{txt(c.get("label"))}</small>'
                    f'<b class="num {esc(c.get("tone", ""))}">{txt(c.get("text"))}</b><i>{txt(c.get("sub", ""))}</i></div>' for c in sc.get('chips', []))
    return f'<div class="kick">{txt(sc.get("kicker"))}</div><h1>{txt(sc.get("title"))}</h1><div class="tiles">{tiles}</div>'


def v4_grid(sc, k):
    """圖示數量格：cells 個方塊（最多 12），第 i 格在 at 句之後亮起；tone up＝紅（漲、買）、down＝綠（跌、賣）"""
    n = int(sc.get('count', 9))
    cols = int(sc.get('cols', 3 if n <= 9 else 4))
    labels = sc.get('labels') or [''] * n
    on_at = int(sc.get('at', 0))
    tone = ' up' if sc.get('tone') == 'up' else ''
    cells = ''.join(f'<div class="cell{tone}{" on" if k >= on_at else ""}"><b>{txt(sc.get("mark", "●"))}</b><small>{txt(labels[i] if i < len(labels) else "")}</small></div>' for i in range(n))
    note = f'<div class="gridnote{vis(k, sc.get("note_at", on_at))}">{txt(sc.get("note", ""))}</div>' if sc.get('note') else ''
    return (f'<div class="kick">{txt(sc.get("kicker"))}</div><h2 style="margin-top:12px">{txt(sc.get("title"))}</h2>'
            f'<div class="grid" style="grid-template-columns:repeat({cols},1fr);width:{min(cols * 190, 900)}px">{cells}</div>{note}')


def v4_flow(sc, k):
    """誰流向誰：from（左上）→ center（中間）→ to（右下），兩段箭頭各有說明；tone up＝紅（買、漲）、down＝綠（賣、跌）"""
    c, f, t = sc.get('center', {}), sc.get('from', {}), sc.get('to', {})
    col = lambda x: 'var(--up)' if x.get('tone') == 'up' else 'var(--down)'
    fa, ta = int(f.get('at', 0)), int(t.get('at', 1))
    node = lambda x, st, cls='': f'<div class="fnode{cls}" style="{st}"><div class="t">{txt(x.get("title"))}</div><div class="s">{txt(x.get("sub"))}</div></div>'
    out = node(c, 'top:250px', ' c')
    out += node(f, f'left:0;top:0;border-color:{col(f)}', vis(k, fa))
    out += node(t, f'left:560px;top:490px;border-color:{col(t)}', vis(k, ta))
    mk = lambda i, cl: f'<marker id="ah{i}" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="{cl}"/></marker>'
    svg = '<defs>' + mk(0, col(f)) + mk(1, col(t)) + '</defs>'
    if k >= fa:
        svg += f'<path d="M165,158 C165,260 190,322 250,326" fill="none" stroke="{col(f)}" stroke-width="7" stroke-linecap="round" marker-end="url(#ah0)"/>'
        out += f'<div class="flab" style="left:186px;top:196px;color:{col(f)}">{txt(f.get("label"))}</div>'
    if k >= ta:
        svg += f'<path d="M668,326 C735,326 735,400 735,474" fill="none" stroke="{col(t)}" stroke-width="7" stroke-linecap="round" marker-end="url(#ah1)"/>'
        out += f'<div class="flab" style="left:470px;top:420px;color:{col(t)}">{txt(t.get("label"))}</div>'
    return (f'<div class="kick">{txt(sc.get("kicker"))}</div><div class="flow"><svg width="920" height="660" style="position:absolute;left:0;top:0">{svg}</svg>{out}</div>')


def v4_quote(sc, k):
    """文件或公告的關鍵一句：from 出處、hl 標亮的那句、note 紅字補充（at 句之後出現）"""
    lines = ''.join(f'<div class="ln" style="width:{w}%"></div>' for w in (92, 78, 86))
    at = int(sc.get('at', 1))
    return (f'<div class="kick">{txt(sc.get("kicker"))}</div><h2 style="margin-top:12px">{txt(sc.get("title"))}</h2>'
            f'<div class="quote"><div class="from">{txt(sc.get("from"))}</div>{lines}'
            f'<div class="hl{vis(k, at)}">{txt(sc.get("hl"))}<small>{txt(sc.get("note", ""))}</small></div></div>')


def v4_say(sc, k):
    """判斷：一張萊姆框的結論卡（title、sub），at 句之後出現；之前先顯示 lead（例如兩個重點）"""
    at = int(sc.get('at', 1))
    pts = ''.join(f'<div class="tile" style="margin-top:18px"><small>{txt(p.get("label"))}</small><b style="font-size:48px">{txt(p.get("text"))}</b></div>' for p in sc.get('points', []))
    return (f'<div class="kick">{txt(sc.get("kicker"))}</div><div class="{"dim" if k >= at and pts else ""}">{pts}</div>'
            f'<div class="say{vis(k, at)}"><div class="t">{txt(sc.get("title"))}</div><div class="s">{txt(sc.get("sub", ""))}</div></div>')


def v4_question(sc, k):
    """結尾：故事的問題（question），最後一句是道別；不放品牌大片尾"""
    return (f'<div class="ask"><small>{txt(sc.get("kicker", "你怎麼看"))}</small><b>{txt(sc.get("question"))}</b>'
            f'<p>{U("bio")}・<span class="en">fiveminute.today{"/en" if LANG[0] == "en" else ""}</span></p></div>')


def v4_chart(sc, k):
    """深色版折線：沿用 st_chart，換成白線、萊姆點；線上不標漲跌（會壓到線），改在圖上方用兩個數字方塊寫出來到目前這句為止的每一段變動"""
    pts = sc['points']
    show = sum(1 for p in pts if k >= int(p.get('at', 0)))
    vals = [float(p['value']) for p in pts]
    unit = sc.get('unit', '')
    tiles = ''
    for i in range(1, show):
        d = vals[i] - vals[i - 1]
        pct = d / vals[i - 1] * 100 if vals[i - 1] else 0
        tiles += (f'<div class="tile"><small>{esc(str(pts[i].get("label", "")))}</small><b class="num {"up" if d > 0 else "down"}" style="font-size:48px;white-space:nowrap">'
                  f'{"▲" if d > 0 else "▼"} {abs(d):,.0f}</b><i>{esc(unit)}・{pct:+.1f}%</i></div>')
    tiles = f'<div class="tiles" style="grid-template-columns:repeat(3,1fr);margin-top:20px">{tiles}</div>' if tiles else ''
    h = st_chart(sc, k, ann_on=False).replace('<div style="margin-top:40px">', tiles + '<div style="margin-top:0">', 1).replace('width="900" height="790"', 'width="900" height="560" preserveAspectRatio="none"', 1)
    return (h.replace('#0F3D2E', '#FFFFFF').replace('fill="#4A6257"', 'fill="rgba(255,255,255,.6)"')
            .replace('rgba(15,61,46,.10)', 'rgba(255,255,255,.10)').replace('#C0392B', '#FF7A6B').replace('#2F6F12', '#86E39B')
            .replace('fill="#FFFFFF"/>', 'fill="#C6F432"/>'))


STAGES4 = dict(hook=v4_hook, grid=v4_grid, flow=v4_flow, quote=v4_quote, say=v4_say, question=v4_question, chart=v4_chart,
               bignumber=st_bignumber, cards=st_cards, chain=st_chain, takeaway=st_takeaway, cta=v4_question)


def page_v4(short, si, k):
    sc = short['scenes'][si]
    n = len(short['scenes'])
    m, d = int(short['date'][5:7]), int(short['date'][8:10])
    date = (f"{'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()[m - 1]} {d}" if LANG[0] == 'en' else f'{m}.{d:02}')
    prog = ''.join(f'<i class="{"on" if i <= si else ""}"></i>' for i in range(n))
    source = sc.get('source') or (U('disclaimer') if sc['type'] in ('question', 'cta') else '')
    return (f'<!doctype html><html lang="{U("html")}"><head><meta charset="utf-8">{FONTS}<style>{CSS4}</style></head>'
            f'<body class="lang-{LANG[0]}">'
            f'<div class="brand"><img src="{MARK}">{U("brand")}<span class="num">{date}</span></div>'
            f'<div class="topic"><small>{U("tag")}</small><b>{txt(short.get("topic", short.get("title", "")))}</b></div>'
            f'<div class="prog">{prog}</div><div class="stage"><div class="fit">{STAGES4[sc["type"]](sc, k)}</div></div>'
            f'<div class="src">{esc(source)}</div><div class="cap"><p>{caption_html(sc["lines"][k])}</p></div>{FIT}</body></html>')


# ---------- v5 版型（使用者 2026-12-01：影片要大改，學晶思「一支講一件事、畫面是那件事的真實照片」）----------
# short.json 寫 "style": "v5"。每一場 type 是 photo（其他版型照 v4 畫在照片框裡），image 寫要找的照片（tool/short_images.py 到維基共享資源找）：
# - 米白底，上方品牌、主題列；中間一大張照片（ffmpeg 慢慢推近或拉遠），左下角標籤（label）說這是誰、哪裡；可疊一個數字方塊（stat）
# - 照片下一行出處：資料來源（source）＋照片作者與授權；底部大字幕
# - 找不到照片的那一場：照片框改成深綠底，畫 v4 的版型（fallback）或只放標籤與數字
FW, FH, FX, FY = 968, 770, 56, 410   # 照片框
CREAM = '#F4EEE3'
CSS5 = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:transparent}
body{font-family:'Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',sans-serif;-webkit-font-smoothing:antialiased;position:relative;color:#1F1A17;
 --ink:#1F1A17;--soft:#6B625A;--acc:#C2410C;--green:#0F3D2E;--up:#C8102E;--down:#0B7A3E}
.num{font-family:'Bricolage Grotesque','Noto Sans TC',sans-serif}
.frame{position:absolute;left:56px;top:410px;width:968px;height:770px;border-radius:22px;box-shadow:0 0 0 4000px #F4EEE3;overflow:hidden}
.frame.solid{background:#0B3326;color:#fff}
.shade{position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(transparent,rgba(0,0,0,.55))}
.tag{position:absolute;left:26px;bottom:26px;max-width:880px;background:rgba(0,0,0,.66);color:#fff;font-size:36px;font-weight:800;padding:10px 20px;border-radius:10px;letter-spacing:1px}
.stat{position:absolute;left:26px;top:26px;background:#fff;border-radius:16px;padding:16px 26px 18px;box-shadow:0 6px 24px rgba(0,0,0,.25)}
.stat b{display:block;font-size:96px;line-height:1;font-weight:800;color:var(--acc);letter-spacing:-2px}
.stat b.up{color:var(--up)} .stat b.down{color:var(--down)}
.stat small{display:block;font-size:28px;color:var(--soft);margin-top:8px;font-weight:700}
.ask{position:absolute;left:40px;right:40px;bottom:40px;color:#fff}
.ask small{font-size:30px;font-weight:700;letter-spacing:4px;color:#FFD9B8}
.ask b{display:block;margin-top:10px;font-size:64px;line-height:1.3;font-weight:900}
.brand{position:absolute;top:150px;left:70px;right:150px;display:flex;align-items:center;gap:14px;font-size:30px;font-weight:800;letter-spacing:2px;color:var(--green)}
.brand img{width:48px;height:48px;border-radius:10px}
.brand span{margin-left:auto;color:var(--soft);font-weight:700;font-size:28px}
.topic{position:absolute;top:226px;left:70px;right:150px}
.topic small{display:flex;align-items:center;gap:14px;font-size:26px;font-weight:800;letter-spacing:4px;color:var(--acc)}
.topic small::before{content:'';width:44px;height:3px;background:var(--acc)}
.topic b{display:block;margin-top:10px;font-size:54px;line-height:1.22;font-weight:900}
.topic b em{font-style:normal;color:var(--acc)}
.prog{position:absolute;top:378px;left:70px;right:150px;display:flex;gap:8px}
.prog i{flex:1;height:5px;border-radius:3px;background:rgba(31,26,23,.14)}
.prog i.on{background:var(--acc)}
.credit{position:absolute;top:1194px;left:60px;right:120px;font-size:23px;line-height:1.35;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cap{position:absolute;top:1262px;left:50px;right:110px;text-align:center}
.cap p{display:inline;font-size:70px;line-height:1.36;font-weight:900;letter-spacing:1px;text-wrap:balance}
.cap p b{color:var(--acc);white-space:nowrap}
.cap .sg{display:inline-block}
.stage5{position:absolute;inset:60px 50px}
.hide{visibility:hidden}
"""


def page_v5(short, si, k, img):
    """一句一張透明底的圖：照片框是透明的（照片由 ffmpeg 墊在下面、慢慢推近），其他地方是米白"""
    sc = short['scenes'][si]
    n = len(short['scenes'])
    m, d = int(short['date'][5:7]), int(short['date'][8:10])
    date = (f"{'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()[m - 1]} {d}" if LANG[0] == 'en' else f'{m}.{d:02}')
    prog = ''.join(f'<i class="{"on" if i <= si else ""}"></i>' for i in range(n))
    inner = ''
    if not img:  # 找不到照片：深綠底的圖卡
        fb = sc.get('fallback')
        if fb and fb.get('type') in STAGES4:
            inner = f'<div class="stage5" style="color:#fff">{STAGES4[fb["type"]](fb, k)}</div>'
    else:
        inner = '<div class="shade"></div>'
    st = sc.get('stat')
    if st and k >= int(st.get('at', 0)):
        inner += f'<div class="stat"><b class="num {esc(st.get("tone", ""))}">{txt(st.get("text"))}</b><small>{txt(st.get("sub", ""))}</small></div>'
    if sc.get('question'):
        inner += f'<div class="ask"><small>{txt(sc.get("kicker", "你怎麼看"))}</small><b>{txt(sc["question"])}</b></div>'
    elif sc.get('label'):
        inner += f'<div class="tag">{txt(sc["label"])}</div>'
    bits = [sc.get('source') or (U('disclaimer') if sc.get('question') else ''), img['credit'] if img else '']
    credit = '　'.join(esc(b) for b in bits if b)
    return (f'<!doctype html><html lang="{U("html")}"><head><meta charset="utf-8">{FONTS}<style>{CSS5}</style></head>'
            f'<body class="lang-{LANG[0]}">'
            f'<div class="frame{"" if img else " solid"}">{inner}</div>'
            f'<div class="brand"><img src="{MARK}">{U("brand")}<span class="num">{date}</span></div>'
            f'<div class="topic"><small>{U("tag")}</small><b>{txt(short.get("topic", short.get("title", "")))}</b></div>'
            f'<div class="prog">{prog}</div>'
            f'<div class="credit">{credit}</div><div class="cap"><p>{caption_html(sc["lines"][k])}</p></div></body></html>')


def v5_clip(png, photo, dur, off, tot, zin, out, fade=False):
    """一句的畫面：米白底＋照片（整場連續推近或拉遠，off／tot 是這句在整場的位置，單位秒）＋上面那張透明底的字"""
    n = max(1, int(round(dur * FPS)))
    fd = f',fade=t=in:st=0:d={XF}:c=0xF4EEE3' if fade else ''  # 換場：從米白淡入（不用 xfade，舊版 ffmpeg 也能做）
    if not photo:
        run([FFMPEG, '-y', '-loop', '1', '-framerate', str(FPS), '-t', f'{dur:.3f}', '-i', str(png),
             '-vf', f'format=yuv420p{fd}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-r', str(FPS), '-t', f'{dur:.3f}', str(out)])
        return
    z0, z1 = (1.0, 1.12) if zin else (1.12, 1.0)
    T, O = max(1, int(round(tot * FPS))), int(round(off * FPS))
    z = f"{z0}+({z1 - z0})*min(1\\,(on+{O})/{T})"
    fc = (f"[0:v]scale={FW * 2}:{FH * 2}:force_original_aspect_ratio=increase,crop={FW * 2}:{FH * 2},"
          f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={FW}x{FH}:fps={FPS}[ph];"
          f"color=c=0xF4EEE3:s={W}x{H}:r={FPS}:d={dur:.3f}[bg];[bg][ph]overlay={FX}:{FY}:shortest=1[b];"
          f"[b][1:v]overlay=0:0:shortest=1,format=yuv420p{fd}[v]")
    run([FFMPEG, '-y', '-i', str(photo), '-loop', '1', '-framerate', str(FPS), '-t', f'{dur:.3f}', '-i', str(png),
         '-filter_complex', fc, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-r', str(FPS), '-t', f'{dur:.3f}', str(out)])


def page(short, si, k):
    if STYLE[0] == 'v4':
        return page_v4(short, si, k)
    sc = short['scenes'][si]
    n = len(short['scenes'])
    dark = sc.get('theme', 'light') == 'dark'
    m, d = int(short['date'][5:7]), int(short['date'][8:10])
    date = (f"{'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()[m - 1]} {d}" if LANG[0] == 'en'
            else short['date'][5:].replace('-', '.'))
    prog = ''.join(f'<i class="{"on" if i <= si else ""}"></i>' for i in range(n))
    source = sc.get('source') or (U('disclaimer') if sc['type'] == 'cta' else '')
    return (f'<!doctype html><html lang="{U("html")}"><head><meta charset="utf-8">{FONTS}<style>{CSS}</style></head>'
            f'<body class="{"dark" if dark else "light"} lang-{LANG[0]}">'
            f'<div class="bar"><img src="{MARK if dark else BADGE}"><b>{U("brand")}</b><span>{U("tag")}・<span class="num" style="margin:0;color:inherit">{date}</span></span></div>'
            f'<div class="prog">{prog}</div><div class="stage"><div class="fit">{STAGES[sc["type"]](sc, k)}</div></div>'
            f'<div class="src">{esc(source)}</div><div class="cap"><p>{caption_html(sc["lines"][k])}</p></div>{FIT}</body></html>')


# ---------- 旁白 ----------
_gemini_last = [0.0]


class DailyQuota(Exception):
    pass


def tts_gemini38(text, voice, style, out_wav, model):
    """Gemini 3.8 TTS（Interactions API）：要念的文字原封不動，風格放 annotations；回傳 WAV（24kHz）"""
    import urllib.request, urllib.error
    body = {'model': model,
            'input': [{'type': 'user_input', 'content': [{'type': 'text', 'text': text, 'annotations': [{'type': 'speech_metadata', 'style': style}]}]}],
            'response_format': {'type': 'audio'},
            'generation_config': {'speech_config': [{'voice': voice}]}}
    last = ''
    for attempt in range(4):
        wait = GEMINI_GAP - (time.time() - _gemini_last[0])
        if wait > 0:
            time.sleep(wait)
        _gemini_last[0] = time.time()
        req = urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/interactions', data=json.dumps(body).encode(),
                                     headers={'Content-Type': 'application/json', 'x-goog-api-key': os.environ['GEMINI_API_KEY']})
        try:
            r = json.load(urllib.request.urlopen(req, timeout=180))
            data = (r.get('output_audio') or {}).get('data')
            if not data:
                for st in r.get('steps', []) + r.get('outputs', []):
                    for c in (st.get('content') or []) if isinstance(st, dict) else []:
                        if isinstance(c, dict) and c.get('data'):
                            data = c['data']
            if not data:
                raise ValueError('沒有回傳聲音')
            break
        except urllib.error.HTTPError as e:
            t = e.read().decode(errors='replace')
            last = f'HTTP {e.code} {t[:300]}'
            # 每天額度用完（或免費方案沒有這個模型）→ 換下一個模型整支重做
            if (e.code == 429 and re.search(r'PerDay|per day|daily', t, re.I)) or e.code in (403, 404):
                raise DailyQuota(model)
            if e.code == 429 and attempt < 3:
                m = re.search(r'"retryDelay":\s*"(\d+)', t)
                time.sleep(int(m.group(1)) + 2 if m else 30)
                continue
            if e.code >= 500 and attempt < 3:
                time.sleep(15)
                continue
            raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
        except (ValueError, KeyError, IndexError) as e:
            last = str(e)
            if attempt < 3:
                continue
            raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
    else:
        raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
    raw = Path(out_wav).with_suffix('.in.wav')
    raw.write_bytes(base64.b64decode(data))
    trim = ('silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
            'silenceremove=start_periods=1:start_threshold=-45dB,areverse')
    run([FFMPEG, '-y', '-i', str(raw), '-af', trim, '-ar', '48000', '-ac', '1', str(out_wav)])
    raw.unlink()


def tts_gemini(text, voice, style, out_wav, model):
    import urllib.request, urllib.error
    body = {'contents': [{'parts': [{'text': style + text}]}],
            'generationConfig': {'responseModalities': ['AUDIO'],
                                 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    last = ''
    for attempt in range(4):
        wait = GEMINI_GAP - (time.time() - _gemini_last[0])
        if wait > 0:
            time.sleep(wait)
        _gemini_last[0] = time.time()
        req = urllib.request.Request(
            f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
            data=json.dumps(body).encode(),
            headers={'Content-Type': 'application/json', 'x-goog-api-key': os.environ['GEMINI_API_KEY']})
        try:
            r = json.load(urllib.request.urlopen(req, timeout=180))
            part = r['candidates'][0]['content']['parts'][0]
            if 'inlineData' not in part:
                raise ValueError('沒有回傳聲音')
            break
        except urllib.error.HTTPError as e:
            t = e.read().decode(errors='replace')
            last = f'HTTP {e.code} {t[:300]}'
            if e.code == 429 and 'PerDay' in t:
                raise DailyQuota(model)
            if e.code == 429 and attempt < 3:
                m = re.search(r'"retryDelay":\s*"(\d+)', t)
                time.sleep(int(m.group(1)) + 2 if m else 30)
                continue
            if e.code >= 500 and attempt < 3:
                time.sleep(15)
                continue
            raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
        except (ValueError, KeyError, IndexError) as e:
            last = str(e)
            if attempt < 3:
                continue
            raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
    else:
        raise SystemExit(f'Gemini 語音失敗（{model}）：{last}')
    raw = Path(out_wav).with_suffix('.pcm')
    raw.write_bytes(base64.b64decode(part['inlineData']['data']))
    trim = ('silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
            'silenceremove=start_periods=1:start_threshold=-45dB,areverse')
    run([FFMPEG, '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', str(raw), '-af', trim, '-ar', '48000', '-ac', '1', str(out_wav)])
    raw.unlink()


def tts_edge(text, out_wav):
    import asyncio, edge_tts
    mp3 = Path(out_wav).with_suffix('.mp3')

    async def go():
        await edge_tts.Communicate(text, 'zh-TW-HsiaoChenNeural', rate='+0%').save(str(mp3))
    asyncio.run(go())
    run([FFMPEG, '-y', '-i', str(mp3), '-ar', '48000', '-ac', '1', str(out_wav)])


_kokoro = []


def tts_kokoro(text, voice, out_wav):
    import urllib.request
    import numpy as np
    from kokoro_onnx import Kokoro
    if not _kokoro:
        d = Path(os.environ.get('KOKORO_DIR') or Path.home() / '.cache/kokoro')
        d.mkdir(parents=True, exist_ok=True)
        for name, url in KOKORO_FILES.items():
            if not (d / name).exists():
                print('下載 Kokoro 模型檔', name)
                urllib.request.urlretrieve(url, d / (name + '.part'))
                (d / (name + '.part')).rename(d / name)
        _kokoro.append(Kokoro(str(d / 'kokoro-v1.0.onnx'), str(d / 'voices-v1.0.bin')))
    samples, sr = _kokoro[0].create(text, voice=voice, speed=KOKORO_SPEED, lang='en-gb' if voice.startswith('b') else 'en-us')
    raw = Path(out_wav).with_suffix('.raw.wav')
    with wave.open(str(raw), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes())
    trim = ('silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
            'silenceremove=start_periods=1:start_threshold=-45dB,areverse')
    run([FFMPEG, '-y', '-i', str(raw), '-af', trim, '-ar', '48000', '-ac', '1', str(out_wav)])
    raw.unlink()


def wav_len(p):
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()


STRIP = re.compile(r'[\s，。；：、？！,.%「」]')


def line_times(lines, wav):
    """每句的開始、結束秒數：依音節數分配「實際講話的時間」（扣掉停頓），附近有停頓就對齊到停頓。
    拿有逐字時間的語音驗證過：有停頓可對時誤差 0.13 秒內，完全沒停頓時 0.3 秒內"""
    L = wav_len(wav)
    r = subprocess.run([FFMPEG, '-i', str(wav), '-af', 'silencedetect=noise=-38dB:d=0.07', '-f', 'null', '-'],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', r.stderr)]
    en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', r.stderr)]
    s0 = next((b for a, b in zip(st, en) if a < 0.05), 0.0)
    s1 = next((a for a, b in zip(st, en) if b > L - 0.05), L)
    gaps = [(a, b) for a, b in zip(st, en) if s0 + 0.1 < a < s1 - 0.1]

    def num_syll(m):  # 2,600＝兩千六百（4）、2.3＝二點三（3）
        d = re.sub(r'\D', '', m)
        return len(d) + 1 if '.' in m else max(1, 2 * sum(c != '0' for c in d) - 1)

    def spoken_en(l):  # 英文：約略音節數（母音群），數字照念法估計（3.6% = three point six percent）
        n = 0
        for w in re.findall(r"[A-Za-z']+", l):
            w = w.lower().rstrip("'s")
            n += max(1, len(re.findall(r'[aeiouy]+', w)) - (1 if w.endswith('e') and len(w) > 3 and not w.endswith('le') else 0))
        for m in re.findall(r'\d[\d,\.:]*', l):
            d = re.sub(r'\D', '', m)
            n += int(len(d) * 1.4) + (1 if '.' in m else 0) + 1
        return n + l.count('%') * 2 + l.count('$') * 2

    def spoken(l):
        if LANG[0] == 'en':
            return spoken_en(l)
        w = len(re.sub(r'[\d,\.%]', '', STRIP.sub('', l)))
        return w + sum(num_syll(m) for m in re.findall(r'\d[\d,\.]*', l)) + l.count('%') * 3
    n = [spoken(l) for l in lines]
    speech, t = [], s0
    for a, b in gaps:
        speech.append((t, a)); t = b
    speech.append((t, s1))
    T = sum(b - a for a, b in speech)

    def real_time(x):
        for a, b in speech:
            if x <= b - a:
                return a + x
            x -= b - a
        return s1
    tot, acc, starts, ends = sum(n), 0, [0.0], []
    for i in range(1, len(lines)):
        acc += n[i - 1]
        guess = real_time(T * acc / tot)
        cand = [g for g in gaps if g[0] > starts[-1] + 0.3]
        if cand:
            a, b = min(cand, key=lambda g: min(abs(g[0] - guess), abs(g[1] - guess)))
            if min(abs(a - guess), abs(b - guess)) < 0.6:
                ends.append(a); starts.append(max(a, b - LEAD)); continue
        ends.append(guess); starts.append(guess)
    ends.append(L)
    return starts, ends


def check_voice(text, wav, redo, report, budget):
    """核對一場旁白的數字，念錯就用 redo(改寫的文字, 檔名) 重配；全部都不對就留念錯最少的那次。
    重配時數字寫成國字（10 億→十億）：念錯都是模型自己把阿拉伯數字轉成念法時漏字；字幕用原稿，不受影響"""
    import voice_check
    ok = wav.with_suffix('.ok')  # 檢查過的快取不用再聽
    if ok.exists():
        return
    bad, heard = voice_check.check(text, wav, FFMPEG)
    if bad is None:
        report['skipped'] = heard[:200]
        return
    if heard:
        print(f'旁白核對：{"念錯 " + "、".join(bad) if bad else "數字都對"}｜聽到「{heard}」')
    first, tries, quota = bad, 0, False
    while bad and tries < VOICE_RETRY and budget[0] > 0:
        print(f'重配第 {tries + 1} 次：{voice_check.spell(text)}')
        take = wav.with_suffix('.take.wav')
        tries, budget[0] = tries + 1, budget[0] - 1
        try:
            redo(voice_check.spell(text), take)
        except (Exception, SystemExit) as e:  # 額度用完、連線或服務出錯：用手上最好的那次，不為了重配讓整支做不出來
            quota = True
            print(f'重配沒做成（{type(e).__name__} {e}），用原本的')
            break
        again, h2 = voice_check.check(text, take, FFMPEG)
        print(f'重配後{"念錯 " + "、".join(again) if again else "沒辦法核對" if again is None else "數字都對"}｜聽到「{h2}」')
        if again is None:  # 辨識中途壞掉：重配的沒核對過，用原本的
            take.unlink()
            break
        if len(again) < len(bad):
            os.replace(take, wav)
            bad, heard = again, h2
        else:
            take.unlink()
    if first:
        report['scenes'].append(dict(text=text, first=first, tries=tries, left=bad, heard=heard, quota=quota))
    if bad:
        print(f'注意：旁白數字還是不對：{"、".join(bad)}（聽到「{heard}」）')
    else:
        ok.write_text('ok', encoding='utf-8')


def narrate(short, work):
    """每一場整段念完一次（語調才連貫）。回傳 [(wav, 場景文字)]；用哪個模型記在 work/model.txt"""
    if LANG[0] == 'en':
        voice = short.get('voice', KOKORO_VOICE)
        out = []
        for sc in short['scenes']:
            text = ' '.join(sc['lines'])
            key = hashlib.sha1(f'kokoro|{voice}|{KOKORO_SPEED}|{text}'.encode()).hexdigest()[:12]
            wv = work / f'tts_{key}.wav'
            if not wv.exists():
                tts_kokoro(text, voice, wv)
            out.append(wv)
        model = f'kokoro {voice}'
        (work / 'model.txt').write_text(model, encoding='utf-8')
        return out, model
    engine = os.environ.get('TTS_ENGINE') or ('gemini' if os.environ.get('GEMINI_API_KEY') else '')
    if not engine:
        raise SystemExit('沒有 GEMINI_API_KEY（本機預覽可設 TTS_ENGINE=edge）')
    voice = short.get('voice', GEMINI_VOICE)
    texts = [''.join(sc['lines']) for sc in short['scenes']]
    models = (os.environ.get('GEMINI_MODELS', '').split(',') if os.environ.get('GEMINI_MODELS') else GEMINI_MODELS) if engine == 'gemini' else ['edge']
    # 傍晚那支（"slot": "b"，2026-12-03）：不用 3.8，從 3.8 輕量版開始（獨立短片排前面的 3 支之後再換完整版，見 full_voice）——早上那支用 3.8 的 7 次，兩支各用各的模型額度，不互搶
    if short.get('slot') == 'b' and engine == 'gemini' and not os.environ.get('GEMINI_MODELS'):
        models = [m for m in models if m != GEMINI_MODELS[0]]
    # 後台〈額度〉（2026-12-19）：記下這一支實際呼叫了幾次語音（快取的不算）、哪個模型用完，寫 work/tts-usage.json，main_v6 帶到 日期[-b]-tts.json
    usage = {'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'calls': {}, 'exhausted': []}
    report = {}  # 旁白數字檢查的結果（一起寫進 tts-usage.json；還有念錯的由 short.yml 私訊使用者）
    def note_usage(model_used=None):
        usage['model'] = model_used
        usage['voice'] = report
        (work / 'tts-usage.json').write_text(json.dumps(usage, ensure_ascii=False), encoding='utf-8')
    for model in models:
        out = []
        new = model.startswith('gemini-3.8')
        style = GEMINI_STYLE_38 if new else GEMINI_STYLE
        report.clear()
        report['scenes'] = []
        budget = [VOICE_RETRY_ALL]

        def make(t, wv):
            if model == 'edge':
                return tts_edge(t, wv)
            usage['calls'][model] = usage['calls'].get(model, 0) + 1
            (tts_gemini38 if new else tts_gemini)(t, voice, style, wv, model)

        def redo(t, wv):
            try:
                make(t, wv)
            except DailyQuota:
                usage['exhausted'].append(model)
                raise
        try:
            for text in texts:
                key = hashlib.sha1(f'{model}|{voice}|{style}|{text}'.encode()).hexdigest()[:12]
                wv = work / f'tts_{key}.wav'
                if not wv.exists():
                    wv.with_suffix('.ok').unlink(missing_ok=True)  # 重新配的聲音要重新核對
                    make(text, wv)
                out.append(wv)
            # 整支都配好才核對、重配：重配只用剩下的額度，不會害後面幾場沒額度
            for text, wv in zip(texts, out):
                check_voice(text, wv, redo, report, budget)
            (work / 'model.txt').write_text(model, encoding='utf-8')
            note_usage(model)
            return out, model
        except DailyQuota:
            usage['exhausted'].append(model)
            note_usage()
            print(f'{model} 今天的免費額度用完，整支改用下一個模型重做（不混用聲音）')
    raise SystemExit('Gemini 語音模型今天的免費額度都用完了（' + '、'.join(models) + '），今天不發影片')


def full_voice(texts, order, wavs, voice, work):
    """傍晚獨立短片：照 order（clips.py pick 的順序）把前 SOLO_FULL_MAX 支換成完整版語音，回傳新的 wav 清單。
    輕量版已經整批配好當保底：額度用完、連線出錯、數字念錯都留輕量版，不重配（不搶早上那支的額度），不會讓影片做不出來"""
    model, wavs, used, calls = GEMINI_MODELS[0], list(wavs), [], 0
    for i in order[:SOLO_FULL_MAX]:
        key = hashlib.sha1(f'{model}|{voice}|{GEMINI_STYLE_SOLO}|{texts[i]}'.encode()).hexdigest()[:12]
        wv = work / f'tts_{key}.wav'
        try:
            if not wv.exists():
                wv.with_suffix('.ok').unlink(missing_ok=True)
                calls += 1
                tts_gemini38(texts[i], voice, GEMINI_STYLE_SOLO, wv, model)
        except (Exception, SystemExit) as e:
            print(f'完整版語音沒配成（{type(e).__name__} {e}），剩下的用輕量版')
            break
        rep = {'scenes': []}
        check_voice(texts[i], wv, None, rep, [0])
        if rep['scenes']:
            print(f'第 {i + 1} 支完整版念錯數字，用輕量版')
            continue
        wavs[i] = wv
        used.append(i + 1)
    print(f'完整版語音：第 {"、".join(map(str, used))} 支' if used else '完整版語音：這批沒有用到')
    f = work / 'tts-usage.json'
    try:
        u = json.loads(f.read_text(encoding='utf-8'))
        if calls:
            u['calls'][model] = u['calls'].get(model, 0) + calls
        u['full'] = used
        f.write_text(json.dumps(u, ensure_ascii=False), encoding='utf-8')
    except (OSError, ValueError, KeyError):
        pass
    return wavs


def srt_time(t):
    ms = int(round(t * 1000))
    return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'


def main(issue_dir, out_dir):
    issue_dir = Path(issue_dir)
    short = json.loads((issue_dir / 'short.json').read_text(encoding='utf-8'))
    LANG[0] = short.get('lang', 'zh')
    if LANG[0] not in UI:
        raise SystemExit('short.json 的 lang 只能是 zh 或 en')
    STYLE[0] = os.environ.get('SHORT_STYLE') or short.get('style', 'v3')
    if STYLE[0] == 'v6':
        return main_v6(short, issue_dir, Path(out_dir).resolve())
    if os.environ.get('SHORT_VOICE'):  # 試聽不同聲音用
        short['voice'] = os.environ['SHORT_VOICE']
    out = Path(out_dir).resolve()
    work = out / 'work'
    work.mkdir(parents=True, exist_ok=True)
    wavs, model = narrate(short, work)

    segs, t0, scenes_audio = [], 0.0, []
    for si, (sc, wv) in enumerate(zip(short['scenes'], wavs)):
        L = wav_len(wv)
        slot_scene = L + SCENE_GAP + (TAIL if si == len(wavs) - 1 else 0)
        scenes_audio.append((wv, slot_scene))
        starts, ends = line_times(sc['lines'], wv)
        for k, line in enumerate(sc['lines']):
            nxt = starts[k + 1] if k + 1 < len(starts) else slot_scene
            segs.append(dict(si=si, k=k, text=line, name=f's{si}_{k}', slot=nxt - starts[k], t=t0 + starts[k], end=t0 + ends[k]))
        t0 += slot_scene

    chrome = find_chrome()
    v5 = STYLE[0] == 'v5'
    imgs = []
    if v5:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import short_images
        imgs = short_images.fetch(short, work / 'images')
    for s in segs:
        hp, png = work / f"{s['name']}.html", work / f"{s['name']}.png"
        hp.write_text(page_v5(short, s['si'], s['k'], imgs[s['si']]) if v5 else page(short, s['si'], s['k']), encoding='utf-8')
        run([chrome, '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
             f'--window-size={W},{H}', '--virtual-time-budget=6000', f'--screenshot={png}']
            + (['--default-background-color=00000000'] if v5 else []) + [hp.as_uri()])

    parts = []
    for si, (wv, slot) in enumerate(scenes_audio):
        pad = work / f'scene{si}_pad.wav'
        run([FFMPEG, '-y', '-i', str(wv), '-af', f'apad=whole_dur={slot:.3f}', '-ar', '48000', '-ac', '1', str(pad)])
        parts.append(f"file '{pad.as_posix()}'")
    (work / 'audio.txt').write_text('\n'.join(parts), encoding='utf-8')
    voice = work / 'voice.wav'
    run([FFMPEG, '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'audio.txt'), '-c', 'copy', str(voice)])

    # v4：同一場裡換句直接切換（字幕和新出現的元素不會和上一句疊在一起），只有換場才淡入淡出
    v4 = STYLE[0] in ('v4', 'v5')
    fade_into = [i > 0 and (not v4 or segs[i]['si'] != segs[i - 1]['si']) for i in range(len(segs))]
    cmd = [FFMPEG, '-y']
    if v5:  # 照片在整場裡連續推近（雙數場推近、單數場拉遠），每句一小段影片；換場的淡入做在小段影片裡，最後直接接起來
        fade_into = [False] * len(segs)
        scene_t = {}
        for i, s in enumerate(segs):
            d = s['slot'] + (XF if i < len(segs) - 1 and fade_into[i + 1] else 0)
            st = scene_t.setdefault(s['si'], [s['t'] - segs[i]['t'] + sum(x['slot'] for x in segs[:i]), 0.0])
            st[1] += d
        for i, s in enumerate(segs):
            d = s['slot'] + (XF if i < len(segs) - 1 and fade_into[i + 1] else 0)
            off = sum(x['slot'] for x in segs[:i] if x['si'] == s['si'])
            img = imgs[s['si']]
            clip = work / f"{s['name']}.mp4"
            v5_clip(work / f"{s['name']}.png", img and img['file'], d, off, scene_t[s['si']][1], s['si'] % 2 == 0, clip,
                    fade=i > 0 and s['si'] != segs[i - 1]['si'])
            cmd += ['-t', f'{d:.3f}', '-i', str(clip)]
    for i, s in enumerate([] if v5 else segs):
        d = s['slot'] + (XF if i < len(segs) - 1 and fade_into[i + 1] else 0)
        cmd += ['-loop', '1', '-framerate', str(FPS), '-t', f'{d:.3f}', '-i', str(work / f"{s['name']}.png")]
    cmd += ['-i', str(voice)]
    tb = f',fps={FPS},settb=1/{FPS}' if v4 else ''  # concat 之後的時間基準要和 xfade 的另一邊一致
    fc = [f'[{i}:v]format=yuv420p,setsar=1{tb}[v{i}]' for i in range(len(segs))]
    prev, t = '[v0]', 0.0
    for i in range(1, len(segs)):
        t += segs[i - 1]['slot']
        fc.append(f'{prev}[v{i}]xfade=transition=fade:duration={XF}:offset={t:.3f}[x{i}]' if fade_into[i]
                  else f'{prev}[v{i}]concat=n=2:v=1:a=0{tb}[x{i}]')
        prev = f'[x{i}]'
    mp4 = out / f"{short['date']}{U('suffix')}.mp4"
    # Instagram Reels 規格：H.264、AAC 48kHz、音訊 128kbps 以內、moov 在前面（faststart）
    cmd += ['-filter_complex', ';'.join(fc), '-map', prev, '-map', f'{len(segs)}:a',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS),
            '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', '-shortest', str(mp4)]
    run(cmd)

    lines = []
    for i, s in enumerate(segs, 1):
        cap = re.sub(r'[,.;:]$', '', s['text'].strip()) if LANG[0] == 'en' else re.sub(r'[，。；：、]$', '', s['text']).replace('。', '，')
        end = min(s['end'] + 0.1, segs[i]['t'] - 0.02) if i < len(segs) else s['end'] + 0.1
        lines += [str(i), f"{srt_time(s['t'])} --> {srt_time(end)}", cap, '']
    (out / f"{short['date']}{U('suffix')}.srt").write_text('\n'.join(lines), encoding='utf-8')
    total = sum(s['slot'] for s in segs)
    print(f'完成：{mp4.name}  {total:.1f} 秒  旁白 {model}  {len(segs)} 句')
    if model == 'edge':
        print('注意：edge-tts 的聲音只供內部試聽，不可公開發布')
    if total > 58:
        raise SystemExit(f'影片 {total:.1f} 秒，超過 58 秒（稿子太長）')


V6_MAX = 88  # 2026-12-17 起回到 12/03 的 88 秒（使用者 2026-12-16：回到流量最好時的設定）。之前：178 # 2026-12-14 起一支 2–3 分鐘（使用者 2026-12-13，學價值股雷達；YouTube Shorts 180 秒內）。原本 88 秒：一般 v6 的上限（原本照 FB Reels 90 秒；FB 用 /videos 上傳沒有這個限制）
V6_MAX_SERIES = {'台股收盤': 178, '深度解說': 420}  # 深度解說（使用者 2026-12-12，學價值股雷達）約 4–6 分鐘，只發 Facebook  # 使用者 2026-12-07：收盤照豪享生活約 2 分鐘（他 105–128 秒），Reels／Shorts／IG 都放得下


REVERT_FROM = '2026-12-17'  # 使用者 2026-12-16：短影音回到 12/02–12/03 流量最好時的設定（tool/check_short.js 同一個日期）


def hook_of(date, slot='a'):
    """開頭版本，和 tool/experiments.js hookFor 同一套規則（tool/learning.js 也用它）：
    1. 自動實驗排到的（research/experiments.json 裡 set.key 是 hook 的實驗，days[日期][a 或 b]；2026-12-06 起同一天兩支一支一種）
    2. 實驗決定後固定的（tool/explainer/hooks.json 的 fixed，fixed_from 起）
    3. 舊規則：from 起「日」雙數 even、單數 odd，之前一律 cover"""
    try:
        # 2026-12-17 起不跟自動實驗（使用者 2026-12-16：回到 12/03 的設定、全部維持一樣），只用 hooks.json 的雙數 direct、單數 cover
        db = {} if date >= REVERT_FROM else json.loads((ROOT / 'research' / 'experiments.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        db = {}
    for e in db.get('items', []):
        st = e.get('set') or {}
        arm = st.get('key') == 'hook' and (e.get('days') or {}).get(date, {}).get(slot or 'a')
        if arm:
            return st[arm]
    h = json.loads((ROOT / 'tool' / 'explainer' / 'hooks.json').read_text(encoding='utf-8'))
    if h.get('fixed') and h.get('fixed_from', '0000') <= date < REVERT_FROM:
        return h['fixed']
    if date < h['from']:
        return 'cover'
    return h['even'] if int(date[8:10]) % 2 == 0 else h['odd']


def main_v6(short, issue_dir, out):
    """v6 動畫解說（使用者 2026-12-02 核可，docs/shorts-v6.md）：tool/explainer 念旁白、逐格畫面，輸出同樣的 日期.mp4、日期.srt；
    中文版另外做短版 日期-c1..4.mp4（tool/explainer/clips.py，2026-12-02；12-03 起三支、12-06 起四支）。
    傍晚那支（"slot": "b"，2026-12-03）檔名多 -b：日期-b.mp4、日期-b-c1..4.mp4，工作資料夾分開（work/v6-b）"""
    sys.path.insert(0, str(ROOT / 'tool' / 'explainer'))
    import voice
    suf = '-b' if short.get('slot') == 'b' else ''
    work = out / 'work' / ('v6' + suf)
    work.mkdir(parents=True, exist_ok=True)
    # 稿子加上今天的開頭版本再交給旁白和畫面（不改 issues/ 裡的稿子）
    script = work / 'script.json'
    script.write_text(json.dumps(dict(short, hook=short.get('hook') or hook_of(short['date'], 'b' if short.get('slot') == 'b' else 'a')), ensure_ascii=False), encoding='utf-8')
    total, model = voice.main(str(script), str(work))
    try:  # 後台〈額度〉：這一支用了幾次語音
        shutil.copy(work / 'tts-usage.json', out / f"{short['date']}{suf}-tts.json")
    except OSError:
        pass
    cap = V6_MAX_SERIES.get(short.get('series'), V6_MAX) if short.get('length') != '15s' else V6_MAX
    if short.get('solo'):  # 傍晚 6 支獨立短片（2026-12-19）：完整版不發，只用來剪 6 支，放寬到 150 秒
        cap = 150
    if total > cap:
        raise SystemExit(f'影片 {total:.1f} 秒，超過 {cap} 秒（稿子太長）')
    mp4 = out / f"{short['date']}{suf}.mp4"
    env = dict(os.environ, FFMPEG=FFMPEG)
    r = subprocess.run(['node', str(ROOT / 'tool' / 'explainer' / 'render.js'), str(script), str(work), str(mp4)], env=env)
    if r.returncode:
        raise SystemExit('v6 畫面產生失敗（tool/explainer/render.js）')
    timing = json.loads((work / 'timing.json').read_text(encoding='utf-8'))
    lines, n = [], 0
    for sc, b in zip(short['scenes'], timing['beats']):
        for k, (text, l) in enumerate(zip(sc['lines'], b['lines'])):
            n += 1
            nxt = b['lines'][k + 1]['s'] if k + 1 < len(b['lines']) else b['t1']
            cap = re.sub(r'[，。；：、]$', '', text).replace('。', '，')
            lines += [str(n), f"{srt_time(l['s'])} --> {srt_time(min(l['e'] + 0.1, nxt - 0.02))}", cap, '']
    (out / f"{short['date']}{suf}.srt").write_text('\n'.join(lines), encoding='utf-8')
    print(f'完成：{mp4.name}  {total:.1f} 秒  旁白 {model}  {n} 句（v6，開頭 {timing.get("hook", "cover")}）')
    if model == 'edge':
        print('注意：edge-tts 的聲音只供內部試聽，不可公開發布')
    # 15 秒版（"length": "15s"，自動實驗 E5）：主影片本身就是一支精華的長度，再剪短版只會重複同一段，那支不做短版
    if short.get('length') == '15s':
        print('15 秒版：不另外做短版（主影片就是精華的長度）')
    elif short.get('series') == '深度解說':
        print('深度解說：不剪精華')
    elif str(short.get('date', '')) == '2026-12-14' and short.get('slot') != 'b':  # 12/14 傍晚那支提早改成 60 秒版，照新做法剪精華（隔天 6 點發）
        print('2026-12-14 不剪精華（那天試 2–3 分鐘、不發精華；12/15 起改回每支剪 2 段 10–15 秒，使用者 2026-12-14「好，照 7 點改」）')
    elif short.get('lang', 'zh') == 'zh' and os.environ.get('SHORT_CLIPS', '1') != '0':
        import clips
        try:
            clips.main(str(script), str(work), str(out))
        except Exception as e:  # 短版做不出來不影響主影片
            print(f'短版沒做成（主影片照常）：{e}')
    # FB 縮圖（使用者 2026-12-12 核可，tool/explainer/cover.js）：主影片和每支精華各一張 日期[-b]-cover.jpg、日期[-b]-cN-cover.jpg；做不出來不影響影片
    # 2026-12-17 起不做（12/03 那時 FB 用自動縮圖；使用者 2026-12-16：回到流量最好時的設定）
    if short.get('lang', 'zh') == 'zh' and str(short.get('date', '')) < REVERT_FROM:
        r = subprocess.run(['node', str(ROOT / 'tool' / 'explainer' / 'cover.js'), str(script), str(out)], env=env)
        if r.returncode:
            print('縮圖沒做成（影片照常，Facebook 用自動縮圖）')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python3 tool/short_video.py issues/日期 輸出資料夾')
    main(sys.argv[1], sys.argv[2])
