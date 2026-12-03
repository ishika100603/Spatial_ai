"""Bake real Manhattan data into data/world.js.
Usage: python bake.py <raw_dir>   (raw_dir holds elev.npy, boro.geojson, weather.json)

elev.npy      : AWS Terrain Tiles (terrarium, zoom 12), tiles x 1204-1208, y 1536-1541, metres
boro.geojson  : NYC borough boundaries (clipped to shoreline)
weather.json  : Open-Meteo archive (ERA5), daily, 2025
"""
import json, math, sys, pathlib
import numpy as np
from PIL import Image, ImageDraw

raw = pathlib.Path(sys.argv[1])
E = np.load(raw / "elev.npy")
H, W = E.shape
N = 4096 * 256
LON0, LAT0 = -73.968, 40.785            # board origin
MX, MY = 111320 * math.cos(math.radians(LAT0)), 110950
ANG = math.radians(29)                  # island axis, clockwise from north
R = 300.0                               # hex radius in metres
RINGS = 3                               # tiles shown around Manhattan


def px(lon, lat):
    return ((lon + 180) / 360 * N - 1204 * 256,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N - 1536 * 256)


def to_lonlat(x, z):
    """board metres (x = uptown, z = toward East River) -> lon, lat"""
    e = x * math.sin(ANG) + z * math.cos(ANG)
    n = x * math.cos(ANG) - z * math.sin(ANG)
    return LON0 + e / MX, LAT0 + n / MY


img = {k: Image.new("1", (W, H)) for k in ("Manhattan", "other")}
for f in json.load(open(raw / "boro.geojson"))["features"]:
    key = "Manhattan" if f["properties"]["BoroName"] == "Manhattan" else "other"
    g = f["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    polys = sorted(polys, key=lambda p: -len(p[0]))
    if key == "Manhattan":
        def area(p):
            c = np.array(p[0])[:, :2]
            return abs(np.dot(c[:, 0], np.roll(c[:, 1], 1)) - np.dot(c[:, 1], np.roll(c[:, 0], 1)))
        polys = [max(polys, key=area)]  # main island only
    for poly in polys:
        ImageDraw.Draw(img[key]).polygon([px(*c[:2]) for c in poly[0]], fill=1)
man, other = np.array(img["Manhattan"]), np.array(img["other"])


def sample(q, r):
    cx, cz = R * math.sqrt(3) * (q + r / 2), R * 1.5 * r
    m = o = nj = t = 0
    es = []
    for dx in np.arange(-260, 261, 40):
        for dz in np.arange(-300, 301, 40):
            if abs(dx) / math.sqrt(3) + abs(dz) > R:
                continue
            t += 1
            lon, lat = to_lonlat(cx + dx, cz + dz)
            x, y = (int(v) for v in px(lon, lat))
            if not (0 <= x < W and 0 <= y < H):
                continue
            e = E[y, x]
            if man[y, x]:
                m += 1; es.append(e)
            elif other[y, x]:
                o += 1
            elif lon < -73.9 and e > 6:   # New Jersey is not in the NYC file
                # west of the Hudson only
                if lon < -74.018 + (lat - 40.70) * 0.56:
                    nj += 1; es.append(e)
    lon, lat = to_lonlat(cx, cz)
    e = float(np.mean(es)) if es else 0
    relief = float(np.percentile(es, 95) - np.percentile(es, 5)) if es else 0
    kind = "land" if m / t > .42 else "shore" if (o + nj) / t > .5 else "sea"
    return [q, r, kind, round(max(e, 0), 1), round(relief, 1), round(lon, 5), round(lat, 5)]


cells = {}
for r in range(-22, 23):
    for q in range(-45, 46):
        x = R * math.sqrt(3) * (q + r / 2)
        if abs(x) < 13500:
            cells[q, r] = sample(q, r)
DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]
# keep only the main island
seen = set()
best = set()
for k, c in cells.items():
    if c[2] != "land" or k in seen:
        continue
    comp, stack = {k}, [k]
    while stack:
        a = stack.pop()
        for d in DIRS:
            b = (a[0] + d[0], a[1] + d[1])
            if b in cells and cells[b][2] == "land" and b not in comp:
                comp.add(b); stack.append(b)
    seen |= comp
    if len(comp) > len(best):
        best = comp
keep = set(best)
for _ in range(RINGS):
    keep |= {(a[0] + d[0], a[1] + d[1]) for a in keep for d in DIRS}
# the Harlem and East rivers are narrower than a tile: keep one ring of water
for a in best:
    for d in DIRS:
        b = (a[0] + d[0], a[1] + d[1])
        if b in cells and b not in best:
            cells[b][2] = "sea"
out = []
for k in sorted(keep):
    c = cells.get(k)
    if c:
        if c[2] == "land" and k not in best:
            c[2] = "sea"
        out.append(c)
d = json.load(open(raw / "weather.json"))["daily"]
days = [[t, a, b or 0, s or 0, w or 0] for t, a, b, s, w in zip(
    d["time"], d["temperature_2m_mean"], d["rain_sum"], d["snowfall_sum"], d["wind_speed_10m_max"])]
world = dict(hexRadiusM=R, cellFields=["q", "r", "kind", "elevM", "reliefM", "lon", "lat"], cells=out,
             weatherFields=["date", "tempC", "rainMm", "snowCm", "windKmh"], weather=days)
dst = pathlib.Path(__file__).parent.parent / "data" / "world.js"
dst.write_text("export default " + json.dumps(world, separators=(",", ":")) + ";\n")
land = [c for c in out if c[2] == "land"]
print({k: sum(c[2] == k for c in out) for k in ("land", "shore", "sea")},
      "elev", max(c[3] for c in land), "relief", sorted(c[4] for c in land)[-20::4])
print("x range km", min(c[0] + c[1] / 2 for c in land) * .52, max(c[0] + c[1] / 2 for c in land) * .52)
ch = {"land": "#", "shore": "o", "sea": "."}
m = {(c[0], c[1]): ch[c[2]] for c in out}
for r in range(min(k[1] for k in m), max(k[1] for k in m) + 1):
    row = [" "] * 130
    for (q, rr), v in m.items():
        if rr == r:
            row[2 * q + r + 62] = v
    print("".join(row).rstrip())
