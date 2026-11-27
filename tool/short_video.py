# 每日短影音（新聞解說，9:16，約 45 秒）：讀 issues/日期/short.json，產生 MP4 與字幕檔。
# 用法：python3 tool/short_video.py issues/2026-11-18 輸出資料夾
#   輸出：輸出資料夾/日期.mp4、日期.srt；工作檔在 輸出資料夾/work（旁白快取，重跑不會再花 Gemini 額度）
# 旁白：Gemini 語音（環境變數 GEMINI_API_KEY，AI Studio 免費金鑰）。免費額度每分鐘 3 次、每個模型每天 10 次，一支 7 場＝7 次。
#   第一個模型當天額度用完就整支改用第二個模型重做（一支影片不混用兩種聲音）。兩個都不行就失敗結束，不發影片（當天的圖片貼文照常）。
#   本機預覽可設 TTS_ENGINE=edge（需要 pip install edge-tts；聲音只供內部試聽，不可公開發布）。
# 畫面：每一場是一種版型（hook、chart、bignumber、cards、chain、takeaway、cta），內容全部來自 short.json，
#   用 Chrome 截圖成 PNG，FFmpeg 交叉淡入合成。格式與寫稿規則見 docs/shorts.md；上線前用 node tool/check_short.js 檢查。
import base64, hashlib, html, json, os, re, shutil, subprocess, sys, time, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W, H, FPS = 1080, 1920, 30
SCENE_GAP = 0.25   # 場與場之間的停頓（秒）
XF = 0.20          # 交叉淡入
TAIL = 0.7         # 片尾多留
LEAD = 0.12        # 畫面比聲音早一點換
GEMINI_MODELS = ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
GEMINI_VOICE = 'Leda'
GEMINI_STYLE = '用台灣口音的國語，語氣溫暖、自然、節奏輕快，像在跟朋友聊今天看到的新聞，不要像新聞主播，說：'
GEMINI_GAP = 21.0  # 免費額度每分鐘 3 次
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


def st_chart(sc, k):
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
        if i >= show:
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


def page(short, si, k):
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
        await edge_tts.Communicate(text, 'zh-TW-HsiaoChenNeural', rate='+10%').save(str(mp3))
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
    models = GEMINI_MODELS if engine == 'gemini' else ['edge']
    for model in models:
        out = []
        try:
            for text in texts:
                key = hashlib.sha1(f'{model}|{voice}|{GEMINI_STYLE}|{text}'.encode()).hexdigest()[:12]
                wv = work / f'tts_{key}.wav'
                if not wv.exists():
                    if model == 'edge':
                        tts_edge(text, wv)
                    else:
                        tts_gemini(text, voice, GEMINI_STYLE, wv, model)
                out.append(wv)
            (work / 'model.txt').write_text(model, encoding='utf-8')
            return out, model
        except DailyQuota:
            print(f'{model} 今天的免費額度用完，整支改用下一個模型重做（不混用聲音）')
    raise SystemExit('兩個 Gemini 語音模型今天的免費額度都用完了，今天不發影片')


def srt_time(t):
    ms = int(round(t * 1000))
    return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'


def main(issue_dir, out_dir):
    issue_dir = Path(issue_dir)
    short = json.loads((issue_dir / 'short.json').read_text(encoding='utf-8'))
    LANG[0] = short.get('lang', 'zh')
    if LANG[0] not in UI:
        raise SystemExit('short.json 的 lang 只能是 zh 或 en')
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
    for s in segs:
        hp, png = work / f"{s['name']}.html", work / f"{s['name']}.png"
        hp.write_text(page(short, s['si'], s['k']), encoding='utf-8')
        run([chrome, '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
             f'--window-size={W},{H}', '--virtual-time-budget=6000', f'--screenshot={png}', hp.as_uri()])

    parts = []
    for si, (wv, slot) in enumerate(scenes_audio):
        pad = work / f'scene{si}_pad.wav'
        run([FFMPEG, '-y', '-i', str(wv), '-af', f'apad=whole_dur={slot:.3f}', '-ar', '48000', '-ac', '1', str(pad)])
        parts.append(f"file '{pad.as_posix()}'")
    (work / 'audio.txt').write_text('\n'.join(parts), encoding='utf-8')
    voice = work / 'voice.wav'
    run([FFMPEG, '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'audio.txt'), '-c', 'copy', str(voice)])

    cmd = [FFMPEG, '-y']
    for i, s in enumerate(segs):
        d = s['slot'] + (XF if i < len(segs) - 1 else 0)
        cmd += ['-loop', '1', '-framerate', str(FPS), '-t', f'{d:.3f}', '-i', str(work / f"{s['name']}.png")]
    cmd += ['-i', str(voice)]
    fc = [f'[{i}:v]format=yuv420p,setsar=1[v{i}]' for i in range(len(segs))]
    prev, t = '[v0]', 0.0
    for i in range(1, len(segs)):
        t += segs[i - 1]['slot']
        fc.append(f'{prev}[v{i}]xfade=transition=fade:duration={XF}:offset={t:.3f}[x{i}]')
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


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('用法：python3 tool/short_video.py issues/日期 輸出資料夾')
    main(sys.argv[1], sys.argv[2])
