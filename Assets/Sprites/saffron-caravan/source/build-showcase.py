"""Composite delivered animation frames into a small listing GIF."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont

root = Path(sys.argv[1])
m = json.loads((root / 'pack.json').read_text())
assets = [a for a in m['assets'] if a['clips']][:3]
if m['pack'].get('uiSpec'):
    names = m['pack'].get('showcaseAssets', ['radial-gauge', 'observatory-compass', 'inventory-card'])
    assets = [next(a for a in m['assets'] if a['id'] == name) for name in names][:3]
preferred = ['walk', 'run', 'stir', 'gallop', 'patrol', 'drive', 'sew', 'hover', 'idle']
def choose(a):
    return next((c for name in preferred for c in a['clips'] if c['id'] == name), a['clips'][0])
background = ImageOps.fit(Image.open(root / m['pack']['backgrounds'][0]['path']).convert('RGB'), (720, 405))
font_path = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
font = ImageFont.truetype(font_path, 25) if Path(font_path).exists() else ImageFont.load_default()
frames = []
cache = {}
for index in range(48):
    frame = background.copy().convert('RGBA')
    d = ImageDraw.Draw(frame)
    d.rectangle((0, 0, 720, 53), fill=(15, 24, 35, 235))
    d.text((22, 12), m['pack']['title'], font=font, fill=(255, 241, 213))
    for n, a in enumerate(assets):
        c = choose(a)
        time_ms = index * 62.5
        if c['loop']:
            time_ms %= c['durationMs']
        else:
            time_ms = min(time_ms, c['durationMs'] - .1)
        elapsed = 0
        selected = c['frames'] - 1
        for f, duration in enumerate(c['frameDurationsMs']):
            elapsed += duration
            if elapsed > time_ms:
                selected = f
                break
        key = (a['id'], c['id'], selected)
        if key not in cache:
            source = ImageOps.contain(Image.open(root / c['frameDirectory'] / f'{selected:03d}.png').convert('RGBA'), (300, 300), Image.Resampling.LANCZOS)
            cache[key] = Image.new('RGBA', (300, 300))
            cache[key].alpha_composite(source, ((300 - source.width) // 2, (300 - source.height) // 2))
        frame.alpha_composite(cache[key], (-20 + n * 230, 86 - (12 if n == 1 else 0)))
    frames.append(frame.convert('RGB'))
# A single palette avoids per-frame color flicker in a looping GIF.
palette_source = Image.new('RGB', (720, 405 * 4))
for n, sample in enumerate([frames[0], frames[12], frames[24], frames[36]]):
    palette_source.paste(sample, (0, n * 405))
palette = palette_source.quantize(colors=224)
indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
destination = root / 'preview/showcase.gif'
indexed[0].save(destination, save_all=True, append_images=indexed[1:], duration=[60 if i % 2 == 0 else 70 for i in range(48)], loop=0, optimize=True, disposal=1)
if destination.stat().st_size > 4 * 1024 * 1024:
    raise ValueError('Listing showcase exceeds 4 MiB')
print(f'{destination}: {destination.stat().st_size:,} bytes')
