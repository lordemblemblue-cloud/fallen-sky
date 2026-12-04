"""Contact sheet of renders: python3 sheet.py <dir> <out.jpg> name1 name2 ... (needs Pillow)."""
import sys
from PIL import Image
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
ims = [Image.open(f"{d}/{n}.jpg").resize((640, 400)) for n in names]
sheet = Image.new("RGB", (1280, 400 * ((len(ims) + 1) // 2)))
for i, im in enumerate(ims): sheet.paste(im, ((i % 2) * 640, (i // 2) * 400))
sheet.save(out, quality=85)
