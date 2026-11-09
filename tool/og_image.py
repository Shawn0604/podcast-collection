# 部署網站時執行（.github/workflows/site.yml）：python3 tool/og_image.py _site
# 每一期做一張分享預覽圖 _site/issues/日期/og.png（1200x630，LINE、FB、X 分享連結時顯示）。
# 之後 tool/build_site.js 看到 og.png 就放進那一期的 og:image。
# 需要 Pillow 和中文字型（Actions 上裝 fonts-noto-cjk；本機 Windows 用微軟正黑體）。找不到字型就跳過，網站照常部署。
import glob, json, os, re, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else '_site'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIRST_ISSUE = '2026-11-07'
W, H = 1200, 630
GREEN, LIME, WHITE = (15, 61, 46), (198, 244, 50), (255, 255, 255)
FONTS = [('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 3),  # 3 = 繁體中文
         ('C:/Windows/Fonts/msjhbd.ttc', 0)]
WEEK = '一二三四五六日'

font_path = next(((p, i) for p, i in FONTS if os.path.exists(p)), None)
if not font_path:
    print('找不到中文字型，不做分享圖')
    sys.exit(0)
F = lambda size: ImageFont.truetype(font_path[0], size, index=font_path[1])
mark = Image.open(os.path.join(ROOT, 'site', 'icons', 'mark-256.png')).convert('RGBA')
mark = mark.resize((round(mark.width * 60 / mark.height), 60), Image.LANCZOS)


def wrap(draw, text, font, width, max_lines):
    """優先在逗號後換行；一段太長才一個字一個字排（標點不放行首）。最後一行不只剩一兩個字。超過 max_lines 行就截斷加「…」。"""
    fits = lambda s: draw.textlength(s, font=font) <= width
    lines, cur = [], ''
    for seg in re.split(r'(?<=[，、：；])', text):
        if fits(cur + seg):
            cur += seg
            continue
        if cur:
            lines.append(cur)
            cur = ''
        for ch in seg:
            if not fits(cur + ch) and cur and ch not in '，、。：；！？）」':
                lines.append(cur)
                cur = ch
            else:
                cur += ch
    if cur:
        lines.append(cur)
    while len(lines) > 1 and len(lines[-1]) <= 2 and len(lines[-2]) > 3:
        lines[-1] = lines[-2][-1] + lines[-1]
        lines[-2] = lines[-2][:-1]
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        while draw.textlength(lines[-1] + '…', font=font) > width:
            lines[-1] = lines[-1][:-1]
        lines[-1] += '…'
    return lines


def make(date, subject):
    weekly = '本週精選' in subject
    title = re.sub(r'^📬\s*', '', subject)
    title = re.sub(r'^(本週精選\s*)?\d+/\d+｜', '', title)
    title = ''.join(c for c in title if ord(c) < 0x10000)  # 字型沒有 emoji
    y, m, d = map(int, date.split('-'))
    import datetime
    wd = WEEK[datetime.date(y, m, d).weekday()]

    img = Image.new('RGB', (W, H), GREEN)
    glow = Image.new('RGB', (W, H), GREEN)
    g = ImageDraw.Draw(glow)
    g.ellipse((-260, 300, 520, 980), fill=(30, 110, 75))
    g.ellipse((820, -320, 1500, 260), fill=(40, 120, 90))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(140)), 0.9)
    draw = ImageDraw.Draw(img)

    img.paste(mark, (72, 60), mark)
    draw.text((72 + mark.width + 18, 66), '早上五分鐘', font=F(34), fill=WHITE)
    tag = ('本週精選　' if weekly else '') + f'{m}/{d}（{wd}）'
    f = F(32)
    draw.text((W - 72 - draw.textlength(tag, font=f), 70), tag, font=f, fill=LIME)

    f = F(76)
    lines = wrap(draw, title, f, W - 144, 3)
    top = 190 + (3 - len(lines)) * 40
    for i, ln in enumerate(lines):
        draw.text((72, top + i * 100), ln, font=f, fill=WHITE)

    draw.rounded_rectangle((72, 538, 72 + 56, 544), radius=3, fill=LIME)
    draw.text((72, 556), '週一到週五早上 9 點前寄到・免費訂閱', font=F(28), fill=(190, 214, 200))
    os.makedirs(os.path.join(OUT, 'issues', date), exist_ok=True)
    img.save(os.path.join(OUT, 'issues', date, 'og.png'), optimize=True)


n = 0
for f in sorted(glob.glob(os.path.join(ROOT, 'issues', '*', 'sections.json'))):
    date = os.path.basename(os.path.dirname(f))
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', date) or date < FIRST_ISSUE:
        continue
    with open(f, encoding='utf8') as fh:
        make(date, json.load(fh).get('subject', date))
    n += 1
print(f'做好 {n} 張分享圖')
