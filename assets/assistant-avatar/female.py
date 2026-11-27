# 值班助理的女生頭像（使用者 2026-11-27：女助理，看了心情比較好）。原創扁平插畫：戴耳麥的值班助理，品牌深綠底、萊姆色耳麥、胸前 5′ 徽章。
# 三種髮型（短鮑伯、長髮、包頭），用本機 Chrome 無頭模式畫成 640×640，再存 JPG。
import subprocess, os
D = os.path.dirname(os.path.abspath(__file__))
CHROME = os.environ.get('CHROME', r'C:/Program Files/Google/Chrome/Application/chrome.exe')
G, G2, LIME, W = '#0F3D2E', '#17533F', '#C6F432', '#FFFFFF'
SKIN, SKIN_SH, BLUSH, LIP = '#F7D5BC', '#E9B897', '#F3A79C', '#C8574F'
FIVE = 'M269 -14Q183 -14 128.0 9.5Q73 33 47.5 79.0Q22 125 24 190L176 204Q176 163 201.0 140.5Q226 118 272 118Q324 118 348.0 147.0Q372 176 372 228Q372 256 366.0 277.0Q360 298 349.0 312.5Q338 327 322.0 334.0Q306 341 285 341Q270 341 256.0 337.0Q242 333 231.0 325.0Q220 317 212.0 305.0Q204 293 200 277H36L68 661H512V527H204L186 322H190Q201 380 240.0 415.5Q279 451 349 451Q412 451 454.5 422.5Q497 394 518.5 343.0Q540 292 540 224Q540 144 509.0 91.0Q478 38 417.5 12.0Q357 -14 269 -14Z'

def pin(cx, cy, r):
    s = r * 2 / 512 * 0.62
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{G}" stroke="{LIME}" stroke-width="4"/>'
            f'<g transform="translate({cx - r * 0.55} {cy - r * 0.62}) scale({s})"><g transform="translate(25.243 38.189) scale(4.5425)">'
            f'<path transform="translate(11.75 86) scale(0.1 -0.1)" d="{FIVE}" fill="{W}"/>'
            f'<path d="M82 14 L72 40" fill="none" stroke="{LIME}" stroke-width="11" stroke-linecap="round"/></g></g>')

def body():
    return (
        # 脖子
        f'<path d="M284 392 L284 452 Q320 474 356 452 L356 392 Z" fill="{SKIN_SH}"/>'
        f'<g transform="translate(0 -16)">'
        # 外套（亮一點的綠）＋白色內搭 V 領
        f'<path d="M120 660 C126 548 196 492 288 470 L320 520 L352 470 C444 492 514 548 520 660 Z" fill="{G2}"/>'
        f'<path d="M288 470 L320 540 L352 470 C340 462 300 462 288 470 Z" fill="{W}"/>'
        f'<path d="M288 470 L320 540 L300 560 L262 486 Z" fill="#1E6A50"/><path d="M352 470 L320 540 L340 560 L378 486 Z" fill="#1E6A50"/>'
        + pin(398, 548, 28) + '</g>')

def face():
    return (
        f'<ellipse cx="216" cy="300" rx="16" ry="24" fill="{SKIN_SH}"/><ellipse cx="424" cy="300" rx="16" ry="24" fill="{SKIN_SH}"/>'
        f'<ellipse cx="320" cy="290" rx="104" ry="118" fill="{SKIN}"/>'
        # 眉毛
        f'<path d="M262 258 Q282 248 302 256" fill="none" stroke="#3A241B" stroke-width="7" stroke-linecap="round"/>'
        f'<path d="M338 256 Q358 248 378 258" fill="none" stroke="#3A241B" stroke-width="7" stroke-linecap="round"/>'
        # 眼睛（看著你）＋亮點
        f'<ellipse cx="284" cy="296" rx="12" ry="15" fill="#2A1A14"/><circle cx="288" cy="291" r="4.5" fill="{W}"/>'
        f'<ellipse cx="356" cy="296" rx="12" ry="15" fill="#2A1A14"/><circle cx="360" cy="291" r="4.5" fill="{W}"/>'
        # 腮紅、鼻子、微笑
        f'<ellipse cx="258" cy="336" rx="20" ry="11" fill="{BLUSH}" opacity=".55"/><ellipse cx="382" cy="336" rx="20" ry="11" fill="{BLUSH}" opacity=".55"/>'
        f'<path d="M318 312 Q314 328 322 330" fill="none" stroke="{SKIN_SH}" stroke-width="5" stroke-linecap="round"/>'
        f'<path d="M292 352 Q320 378 348 352 Q320 364 292 352 Z" fill="{LIP}" stroke="{LIP}" stroke-width="5" stroke-linejoin="round"/>')

def headset():
    # 萊姆色頭帶、耳罩、麥克風
    return (f'<path d="M206 300 C200 150 440 150 434 300" fill="none" stroke="{LIME}" stroke-width="14" stroke-linecap="round"/>'
            f'<rect x="188" y="268" width="36" height="72" rx="18" fill="{LIME}"/><rect x="416" y="268" width="36" height="72" rx="18" fill="{LIME}"/>'
            f'<rect x="196" y="282" width="20" height="44" rx="10" fill="{G}" opacity=".25"/>'
            f'<path d="M204 334 C206 386 236 398 276 392" fill="none" stroke="{LIME}" stroke-width="8" stroke-linecap="round"/>'
            f'<rect x="270" y="380" width="30" height="22" rx="11" fill="{G}" stroke="{LIME}" stroke-width="4"/>')

HAIR = '#3B2419'
STYLES = {
    # 短鮑伯：後髮到下巴、斜瀏海
    'f-bob': (f'<path d="M196 300 C180 150 270 128 330 130 C420 132 468 200 446 330 C446 384 436 418 404 426 C360 436 280 436 236 426 C204 418 194 384 196 300 Z" fill="{HAIR}"/>',
              f'<path d="M214 292 C206 180 280 150 336 152 C400 156 436 200 428 282 C404 236 360 214 318 206 C296 236 254 262 214 292 Z" fill="{HAIR}"/>'),
    # 長髮：披到肩膀
    'f-long': (f'<path d="M196 300 C178 146 272 126 330 128 C424 132 470 204 448 330 C454 430 476 520 492 620 L148 620 C164 520 188 430 196 300 Z" fill="{HAIR}"/>',
               f'<path d="M214 292 C206 180 280 150 336 152 C400 156 436 200 428 282 C404 236 360 214 318 206 C296 236 254 262 214 292 Z" fill="{HAIR}"/>'),
    # 包頭：頭頂一個髮髻、露額頭
    'f-bun': (f'<circle cx="320" cy="146" r="56" fill="{HAIR}"/><path d="M206 300 C196 176 270 156 320 156 C376 156 446 180 434 300 Z" fill="{HAIR}"/>',
              f'<path d="M214 286 C214 196 276 172 320 172 C368 172 428 196 426 286 C408 236 372 214 320 214 C268 214 232 236 214 286 Z" fill="{HAIR}"/>'),
}

def svg(back, front):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">'
            f'<rect width="640" height="640" fill="{G}"/><circle cx="320" cy="330" r="270" fill="#14493A"/>'
            f'<g transform="translate(320 300) scale(1.16) translate(-320 -300)">{back}{body()}{face()}{front}{headset()}</g></svg>')

for name, (back, front) in STYLES.items():
    s = svg(back, front)
    html = os.path.join(D, name + '.html')
    open(html, 'w', encoding='utf-8').write('<html><body style="margin:0">' + s + '</body></html>')
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=640,640', '--screenshot=' + os.path.join(D, name + '.png'), 'file:///' + html.replace('\\', '/')], check=True, capture_output=True)

from PIL import Image, ImageDraw, ImageFont
S, names = 240, list(STYLES)
prev = Image.new('RGB', (len(names) * (S + 40) + 40, S + 230), '#FFFFFF')
prev.paste(Image.new('RGB', (prev.width, 130), '#17212B'), (0, S + 100))
mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse((0, 0, S - 1, S - 1), fill=255)
font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 28)
d = ImageDraw.Draw(prev)
for i, n in enumerate(names):
    im = Image.open(os.path.join(D, n + '.png')).convert('RGB').resize((S, S), Image.LANCZOS)
    x = 40 + i * (S + 40)
    prev.paste(im, (x, 30), mask)
    prev.paste(im.resize((80, 80), Image.LANCZOS), (x + (S - 80) // 2, S + 125), mask.resize((80, 80), Image.LANCZOS))
    d.text((x + S // 2 - 8, S + 45), 'ABC'[i], fill='#0F3D2E', font=font)
    Image.open(os.path.join(D, n + '.png')).convert('RGB').save(os.path.join(D, n + '.jpg'), quality=95)
prev.save(os.path.join(D, 'preview_female.png'))
print('ok')
