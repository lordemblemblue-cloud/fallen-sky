"""Before/after sheet of two render folders (needs Pillow).

  python3 pairs.py <before dir> <after dir> <out.jpg> <cell width> <cell height> name:label [name:label ...]

Each name is a view from views.json rendered into both folders by shoot.py; the label is printed above its row.
The column headings can be set with PAIRS_BEFORE and PAIRS_AFTER (defaults: "BEFORE", "AFTER").
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

before, after, out, cw, ch, items = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), sys.argv[6:]
pad, head, gap = 14, 34, 26
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 15)
    bold = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 16)
except Exception:
    font = bold = ImageFont.load_default()
sheet = Image.new("RGB", (pad * 3 + cw * 2, head + len(items) * (ch + gap) + pad), (17, 19, 26))
draw = ImageDraw.Draw(sheet)
for k, title in enumerate((os.environ.get("PAIRS_BEFORE", "BEFORE"), os.environ.get("PAIRS_AFTER", "AFTER"))):
    draw.text((pad + k * (cw + pad) + cw // 2 - 4 * len(title), 9), title, fill=(200, 205, 215), font=bold)
for i, item in enumerate(items):
    name, _, label = item.partition(":")
    y = head + i * (ch + gap)
    draw.text((pad, y + 2), label or name, fill=(235, 238, 245), font=font)
    for k, folder in enumerate((before, after)):
        picture = Image.open(f"{folder}/{name}.jpg").convert("RGB").resize((cw, ch), Image.LANCZOS)
        sheet.paste(picture, (pad + k * (cw + pad), y + 22))
sheet.save(out, quality=88)
print(out, sheet.size)
