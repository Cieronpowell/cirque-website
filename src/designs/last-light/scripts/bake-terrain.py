"""
Bakes the real mountains around Whistler into public/designs/last-light/whistler-elevation.bin (365 KB) for the
night homepage. Only needed again to change the area or detail:

    pip install numpy pillow && python3 src/designs/last-light/scripts/bake-terrain.py

Elevation: Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles/), which for this area
come from the Canadian Digital Elevation Model (Open Government Licence - Canada).

The file is gzipped: heights as zigzagged steps along each row in 2 m units (low bytes, then high
bytes), then two half-size grids of how high the ridges stand towards the December sunset and
sunrise, in sixths of a degree. src/designs/last-light/scene/terrain.ts unpacks it.
"""
import gzip
import io
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

ZOOM = 12
TILES = 2**ZOOM
X0, X1, Y0, Y1 = 646, 651, 1385, 1390
CENTRE = (50.075, -122.945)
GRID = 640
SIZE = 26000.0
SUNSET, DAWN = 236, 128
OUT = "public/designs/last-light/whistler-elevation.bin"


def tile(at):
    x, y = at
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{x}/{y}.png"
    rgb = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(url).read())).convert("RGB")).astype(np.float64)
    return at, rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def pixel(lat, lon):
    x = (lon + 180) / 360 * TILES
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * TILES
    return (x - X0) * 256, (y - Y0) * 256


def sample(a, x, y):
    x = np.clip(x, 0, a.shape[1] - 1.001)
    y = np.clip(y, 0, a.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    f, g = x - i, y - j
    return (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g


land = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256))
with ThreadPoolExecutor(8) as pool:
    for (x, y), heights in pool.map(tile, [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]):
        land[(y - Y0) * 256 : (y - Y0 + 1) * 256, (x - X0) * 256 : (x - X0 + 1) * 256] = heights

metres = 156543.03392 * math.cos(math.radians(50.07)) / TILES
cx, cy = pixel(*CENTRE)
offsets = np.linspace(-SIZE / 2 / metres, SIZE / 2 / metres, GRID)
gx, gy = np.meshgrid(cx + offsets, cy + offsets)
H = sample(land, gx, gy)


def horizon(azimuth, reach=9000):
    a = math.radians(azimuth)
    dx, dy = math.sin(a), -math.cos(a)
    best = np.zeros_like(H)
    s = 60.0
    while s < reach:
        best = np.maximum(best, (sample(land, gx + dx * s / metres, gy + dy * s / metres) - H) / s)
        s *= 1.06
    return np.degrees(np.arctan(best))


def angles(a):
    half = a.reshape(GRID // 2, 2, GRID // 2, 2).mean((1, 3))
    steps = np.clip(np.round(half * 6), 0, 255).astype(np.int16)
    return np.diff(steps, axis=1, prepend=0).astype(np.uint8).tobytes()


units = np.round(H / 2).astype(np.int32)
step = np.diff(units, axis=1, prepend=0)
step[1:, 0] = np.diff(units[:, 0])
zigzag = ((step << 1) ^ (step >> 31)).astype(np.uint16)
raw = (zigzag & 255).astype(np.uint8).tobytes() + (zigzag >> 8).astype(np.uint8).tobytes() + angles(horizon(SUNSET)) + angles(horizon(DAWN))
with open(OUT, "wb") as f:
    f.write(gzip.compress(raw, 9, mtime=0))
print(f"{OUT}: {H.min():.0f} m to {H.max():.0f} m")
