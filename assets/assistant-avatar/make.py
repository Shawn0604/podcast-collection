# 值班助理（Telegram bot）的頭像：品牌的 5′（深綠＋白＋萊姆）加一個小徽章，三個選項（a 打勾、b 心跳線、c 時鐘）。
# 用本機 Chrome 無頭模式把 SVG 畫成 640×640 PNG，再存成同名 .jpg（Telegram 頭像用 JPG）。換頭像：health.yml 手動執行 avatar。見 docs/admin.md〈值班助理〉
import subprocess, os
D = os.path.dirname(os.path.abspath(__file__))
CHROME = r'C:/Program Files/Google/Chrome/Application/chrome.exe'
FIVE = 'M269 -14Q183 -14 128.0 9.5Q73 33 47.5 79.0Q22 125 24 190L176 204Q176 163 201.0 140.5Q226 118 272 118Q324 118 348.0 147.0Q372 176 372 228Q372 256 366.0 277.0Q360 298 349.0 312.5Q338 327 322.0 334.0Q306 341 285 341Q270 341 256.0 337.0Q242 333 231.0 325.0Q220 317 212.0 305.0Q204 293 200 277H36L68 661H512V527H204L186 322H190Q201 380 240.0 415.5Q279 451 349 451Q412 451 454.5 422.5Q497 394 518.5 343.0Q540 292 540 224Q540 144 509.0 91.0Q478 38 417.5 12.0Q357 -14 269 -14Z'
G, LIME, W = '#0F3D2E', '#C6F432', '#FFFFFF'

def mark(tx, ty, s):
    # 原本 favicon 的 5′（viewBox 512），縮放、平移
    return (f'<g transform="translate({tx} {ty}) scale({s})"><g transform="translate(25.243 38.189) scale(4.5425)">'
            f'<path transform="translate(11.75 86) scale(0.1 -0.1)" d="{FIVE}" fill="{W}"/>'
            f'<path d="M82 14 L72 40" fill="none" stroke="{LIME}" stroke-width="11" stroke-linecap="round"/></g></g>')

def badge(inner):
    cx, cy, r = 448, 448, 104
    return (f'<circle cx="{cx}" cy="{cy}" r="{r + 16}" fill="{G}"/><circle cx="{cx}" cy="{cy}" r="{r}" fill="{LIME}"/>'
            f'<g transform="translate({cx} {cy})">{inner}</g>')

CHECK = f'<path d="M-46 2 L-14 34 L48 -32" fill="none" stroke="{G}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>'
PULSE = f'<path d="M-66 6 H-32 L-14 -38 L10 46 L28 -10 L38 6 H66" fill="none" stroke="{G}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>'
# 時鐘：值班（指針指向 5 點，呼應五分鐘）
CLOCK = (f'<circle r="58" fill="none" stroke="{G}" stroke-width="18"/>'
         f'<path d="M0 -34 V0 L24 22" fill="none" stroke="{G}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>')

V = {'a-check': CHECK, 'b-pulse': PULSE, 'c-clock': CLOCK}
for name, inner in V.items():
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">'
           f'<rect width="640" height="640" fill="{G}"/>{mark(40, 30, 0.98)}{badge(inner)}</svg>')
    open(os.path.join(D, name + '.svg'), 'w', encoding='utf-8').write(svg)
    html = os.path.join(D, name + '.html')
    open(html, 'w', encoding='utf-8').write('<html><body style="margin:0">' + svg + '</body></html>')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=640,640', '--screenshot=' + os.path.join(D, name + '.png'), 'file:///' + html.replace('\\', '/')], check=True, capture_output=True)

# 預覽：Telegram 會裁成圓形，三個並排，下面加淺色與深色背景各一排，標上 A B C
from PIL import Image, ImageDraw, ImageFont
S = 240
prev = Image.new('RGB', (3 * S + 4 * 40, 2 * S + 3 * 40 + 40), '#FFFFFF')
dark = Image.new('RGB', (prev.width, S + 60), '#17212B')
prev.paste(dark, (0, S + 80))
mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse((0, 0, S - 1, S - 1), fill=255)
try: font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 28)
except Exception: font = ImageFont.load_default()
d = ImageDraw.Draw(prev)
for i, name in enumerate(V):
    im = Image.open(os.path.join(D, name + '.png')).convert('RGB').resize((S, S), Image.LANCZOS)
    x = 40 + i * (S + 40)
    prev.paste(im, (x, 30), mask)
    small = im.resize((96, 96), Image.LANCZOS); m2 = mask.resize((96, 96), Image.LANCZOS)
    prev.paste(small, (x + (S - 96) // 2, S + 110), m2)
    d.text((x + S // 2 - 8, S + 40), 'ABC'[i], fill='#0F3D2E', font=font)
prev.save(os.path.join(D, 'preview.png'))
print('ok')
