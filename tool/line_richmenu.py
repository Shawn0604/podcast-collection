# 畫 LINE 官方帳號的圖文選單（聊天室下方那塊按鈕）：python3 tool/line_richmenu.py out.png [en]
# 中文選單是所有人的預設；加 en 畫英文選單（英文讀者用，lib/line_menu.mjs 個別接上）。
# 2500x1686，配色和網站相同：淺綠灰底、墨綠大格、萊姆只放在墨綠上。
# 格子的位置寫在 TILES，tool/line_richmenu.js 用同一份座標設定可以點的範圍（兩邊要一致）。
import math, os, sys
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else 'richmenu.png'
EN = len(sys.argv) > 2 and sys.argv[2] == 'en'
S = {
    'today': 'Today' if EN else '今日內容',
    'today1': '3 things · full issue · PDF' if EN else '3 件事・全文・PDF 下載',
    'today2': 'Weekdays by 9:30 AM Taipei' if EN else '週一至週五上午 9 點前更新',
    'go': 'Open →' if EN else '立即閱讀 →',
    'small': [('Past issues', 'Every issue so far'), ('Share', 'Send to friends'), ('My settings', 'Picks, language, stop'), ('How to use', 'Commands and help')] if EN
             else [('往期內容', '瀏覽過去每一期'), ('分享給朋友', '傳送訂閱連結'), ('我的設定', '調整內容、取消訂閱'), ('使用說明', '指令與常見問題')],
}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 2500, 1686
BG, GREEN, LIME, WHITE = (242, 245, 239), (15, 61, 46), (198, 244, 50), (255, 255, 255)
INK2, MUTED, EDGE = (62, 90, 79), (94, 114, 104), (220, 229, 223)
FONTS = [('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 3), ('C:/Windows/Fonts/msjhbd.ttc', 0)]
REG = [('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 3), ('C:/Windows/Fonts/msjh.ttc', 0)]
pick = lambda fs: next(((p, i) for p, i in fs if os.path.exists(p)), None)
fb, fr = pick(FONTS), pick(REG) or pick(FONTS)
if not fb:
    sys.exit('找不到中文字型')
B = lambda s: ImageFont.truetype(fb[0], s, index=fb[1])
R = lambda s: ImageFont.truetype(fr[0], s, index=fr[1])

M, GAP = 36, 28
LW = 1150  # 左邊大格寬
RW = (W - 2 * M - GAP - LW - GAP) // 2
RH = (H - 2 * M - GAP) // 2
X2 = M + LW + GAP
X3 = X2 + RW + GAP
# (x, y, w, h)：今天這期、過去各期、分享給朋友、我的設定、怎麼用
TILES = {
    'today':   (M, M, LW, H - 2 * M),
    'archive': (X2, M, RW, RH),
    'share':   (X3, M, RW, RH),
    'settings': (X2, M + RH + GAP, RW, RH),
    'help':    (X3, M + RH + GAP, RW, RH),
}

img = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(img)

# ---- 左：今天這期（墨綠） ----
x, y, w, h = TILES['today']
d.rounded_rectangle((x, y, x + w, y + h), radius=72, fill=GREEN)
# 右上角柔和的光暈
glow = Image.new('L', (w, h), 0)
gd = ImageDraw.Draw(glow)
for r in range(520, 0, -8):
    gd.ellipse((w - 160 - r, -120 - r, w - 160 + r, -120 + r), fill=int(38 * (1 - r / 520)))
mask = Image.new('L', (w, h), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=72, fill=255)
from PIL import ImageChops
glow = ImageChops.multiply(glow, mask)
img.paste(Image.new('RGB', (w, h), (63, 143, 18)), (x, y), glow)
d = ImageDraw.Draw(img)
mark = Image.open(os.path.join(ROOT, 'site', 'icons', 'mark-256.png')).convert('RGBA')
mark = mark.resize((round(mark.width * 150 / mark.height), 150), Image.LANCZOS)
img.paste(mark, (x + 96, y + 110), mark)
d.text((x + 96, y + 390), S['today'], font=B(170), fill=WHITE)
d.text((x + 100, y + 620), S['today1'], font=B(70), fill=LIME)
d.text((x + 100, y + 740), S['today2'], font=R(58), fill=(200, 216, 208))
# 底部「點這裡」膠囊
bx, by = x + 96, y + h - 240
d.rounded_rectangle((bx, by, bx + 520, by + 132), radius=66, fill=LIME)
d.text((bx + 260, by + 66), S['go'], font=B(64), fill=GREEN, anchor='mm')


# ---- 右：四個白色小格 ----
def icon_bg(cx, cy):
    d.ellipse((cx - 92, cy - 92, cx + 92, cy + 92), fill=GREEN)


def ic_archive(cx, cy):
    icon_bg(cx, cy)
    d.rounded_rectangle((cx - 50, cy - 40, cx + 50, cy + 52), radius=12, outline=LIME, width=11)
    d.line((cx - 50, cy - 10, cx + 50, cy - 10), fill=LIME, width=11)
    for dx in (-26, 26):
        d.line((cx + dx, cy - 60, cx + dx, cy - 30), fill=LIME, width=11)


def ic_share(cx, cy):
    icon_bg(cx, cy)
    pts = [(cx + 34, cy - 40), (cx - 38, cy), (cx + 34, cy + 40)]
    d.line((pts[0], pts[1]), fill=LIME, width=10)
    d.line((pts[1], pts[2]), fill=LIME, width=10)
    for px, py in pts:
        d.ellipse((px - 20, py - 20, px + 20, py + 20), fill=LIME)


def ic_settings(cx, cy):
    icon_bg(cx, cy)
    for k in range(8):
        a = k * math.pi / 4
        px, py = cx + 44 * math.cos(a), cy + 44 * math.sin(a)
        d.ellipse((px - 15, py - 15, px + 15, py + 15), fill=LIME)
    d.ellipse((cx - 44, cy - 44, cx + 44, cy + 44), fill=LIME)
    d.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=GREEN)


def ic_help(cx, cy):
    icon_bg(cx, cy)
    d.text((cx, cy + 4), '?', font=B(130), fill=LIME, anchor='mm')


SMALL = [(k, t, sub, ic) for (k, ic), (t, sub) in zip([('archive', ic_archive), ('share', ic_share), ('settings', ic_settings), ('help', ic_help)], S['small'])]
for key, title, sub, icon in SMALL:
    x, y, w, h = TILES[key]
    d.rounded_rectangle((x, y, x + w, y + h), radius=60, fill=WHITE, outline=EDGE, width=4)
    cx = x + w // 2
    icon(cx, y + round(h * 0.34))
    d.text((cx, y + round(h * 0.62)), title, font=B(84), fill=GREEN, anchor='mm')
    d.text((cx, y + round(h * 0.75)), sub, font=R(52), fill=MUTED, anchor='mm')

img.save(OUT, optimize=True)
# 可以點的範圍給 tool/line_richmenu.js 用
import json
json.dump(TILES, open(os.path.splitext(OUT)[0] + '.json', 'w'))
print('ok', OUT, os.path.getsize(OUT), 'bytes')
