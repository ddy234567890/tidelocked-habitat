# 만드는 법: scripts/faces/README.md
# TGA -> small JPEG/PNG for the GLB. args: avatar_dir out_dir
import sys, os, glob
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
def one(pat):
    f = glob.glob(os.path.join(src, pat)); return f[0] if f else None
h = one('*_head_color.tga'); b = one('*_body_color.tga'); o = one('*_opacity_color.tga')
if h: Image.open(h).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(os.path.join(out, 'head.jpg'), quality=86)
if b: Image.open(b).convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'body.jpg'), quality=82)
if o:
    im = Image.open(o); print('opacity mode', im.mode, im.size)
    im.convert('RGBA').resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'opacity.png'), optimize=True)
print('ok', [os.path.basename(x) for x in os.listdir(out)])
