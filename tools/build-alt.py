"""Builds src/data/alt.json: the geometry of the alternative layout ("לב היישוב", edition 05, 23.12.2026).

Source: the vector drawing of sheet 01 of the alternative's PDF, scale 1:1,000 on A3, so 1 pt = 0.35278 m.
The sheet is placed on the local grid of the app by matching its plan boundary to the boundary of the deposited plan
(translation only, north up). Nothing is invented here: every polygon is a shape of the drawing.

Run from the repository root:  python3 tools/build-alt.py <path to the PDF>
Needs: pip install pymupdf
"""
import json, math, sys
import pymupdf

K = 25.4 / 72  # metres per point at 1:1,000
page = pymupdf.open(sys.argv[1])[0]
site = json.load(open('src/data/site.json', encoding='utf-8'))


def key(g):
    f, c = g.get('fill'), g.get('color')
    return (tuple(round(x, 2) for x in f) if f else None, tuple(round(x, 2) for x in c) if c else None, round(g.get('width') or 0, 2))


def subpaths(g):
    """the closed outlines of one drawing, in sheet points; curves are sampled"""
    out, cur = [], []
    def add(a, b_pts):
        nonlocal cur
        if cur and (abs(cur[-1][0] - a[0]) > 0.02 or abs(cur[-1][1] - a[1]) > 0.02):
            out.append(cur); cur = []
        if not cur: cur.append(a)
        cur.extend(b_pts)
    for it in g['items']:
        if it[0] == 'l':
            add((it[1].x, it[1].y), [(it[2].x, it[2].y)])
        elif it[0] == 'c':
            p0, p1, p2, p3 = it[1:5]
            pts = []
            for t in (0.25, 0.5, 0.75, 1):
                u = 1 - t
                pts.append((u**3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t**3 * p3.x, u**3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t**3 * p3.y))
            add((p0.x, p0.y), pts)
        elif it[0] == 're':
            r = it[1]
            if cur: out.append(cur); cur = []
            out.append([(r.x0, r.y0), (r.x1, r.y0), (r.x1, r.y1), (r.x0, r.y1)])
        elif it[0] == 'qu':
            q = it[1]
            if cur: out.append(cur); cur = []
            out.append([(q.ul.x, q.ul.y), (q.ur.x, q.ur.y), (q.lr.x, q.lr.y), (q.ll.x, q.ll.y)])
    if cur: out.append(cur)
    return out


dr = page.get_drawings()
by = {}
for g in dr: by.setdefault(key(g), []).append(g)

# --- placing the sheet: the plan boundary of the sheet against the deposited boundary
bnd_pt = max((g for g in dr if g.get('color') and key(g)[1] == (0.14, 0.36, 0.5)), key=lambda g: g['rect'].width * g['rect'].height)
bp = subpaths(bnd_pt)[0]
raw = [(x * K, -y * K) for x, y in bp]
sb = site['boundary']
# every sheet vertex is matched to the nearest deposited vertex after a first guess, then the offset is the mean
ox, oy = sb[13][0] - raw[0][0], sb[13][1] - raw[0][1]
for _ in range(3):
    dx = dy = n = 0
    for x, y in raw:
        q = min(sb, key=lambda s: (s[0] - x - ox) ** 2 + (s[1] - y - oy) ** 2)
        if math.hypot(q[0] - x - ox, q[1] - y - oy) < 3: dx += q[0] - x; dy += q[1] - y; n += 1
    ox, oy = dx / n, dy / n
fit = max(min(math.hypot(s[0] - x - ox, s[1] - y - oy) for s in sb) for x, y in raw)
T = lambda p: [round(p[0] * K + ox, 2), round(-p[1] * K + oy, 2)]


def simplify(p, tol=0.25):
    """Douglas-Peucker, metres"""
    if len(p) < 3: return p
    a, b = p[0], p[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy) or 1e-9
    i, d = max(((i, abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l) for i, q in enumerate(p[1:-1], 1)), key=lambda t: t[1])
    return simplify(p[:i + 1], tol)[:-1] + simplify(p[i:], tol) if d > tol else [a, b]


def poly(sp, tol=0.25):
    q = [T(p) for p in sp]
    if q[0] == q[-1]: q = q[:-1]
    if len(q) > 8:
        h = len(q) // 2
        q = simplify(q[:h + 1], tol)[:-1] + simplify(q[h:] + [q[0]], tol)[:-1]
    return q


def area(p): return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2
def cen(p): return [round(sum(q[0] for q in p) / len(p), 2), round(sum(q[1] for q in p) / len(p), 2)]
def biggest(k, n=1):
    g = sorted(by[k], key=lambda g: -g['rect'].width * g['rect'].height)[:n]
    return g[0] if n == 1 else g
def outer(g, tol=0.25): return poly(max(subpaths(g), key=lambda s: area([(x * K, y * K) for x, y in s])), tol)
def rings(g, tol=0.25, least=6): return [r for r in (poly(s, tol) for s in subpaths(g) if len(s) > 2) if area(r) > least]

# --- the 32 residential buildings: white fill, dark outline 0.96 pt
blds = [outer(g, 0.05) for g in by[((1.0, 1.0, 0.99), (0.11, 0.2, 0.21), 0.96)] if g['rect'].x1 < 790]
assert len(blds) == 32, len(blds)
# cluster labels as written on the sheet
labels = {}
for x0, y0, x1, y1, w, *_ in page.get_text('words'):
    if w in ('G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'R6', 'R7') and x0 < 790 and w not in labels:
        labels[w] = T(((x0 + x1) / 2, (y0 + y1) / 2))
assert len(labels) == 8, labels
buildings = []
for p in blds:
    c = cen(p)
    cl = min(labels, key=lambda k: math.hypot(labels[k][0] - c[0], labels[k][1] - c[1]))
    buildings.append({'cluster': cl, 'p': p, 'c': c, 'area': round(area(p), 1)})
buildings.sort(key=lambda b: (b['cluster'], -b['c'][1], b['c'][0]))
for cl in labels:
    for i, b in enumerate([b for b in buildings if b['cluster'] == cl]): b['id'] = f'{cl}-{i + 1}'
    assert i == 3, (cl, i)

road = biggest(((0.71, 0.75, 0.75), (0.36, 0.44, 0.46), 0.55))
walk = biggest(((0.96, 0.95, 0.91), (0.55, 0.59, 0.57), 0.6))
paths = biggest(((1.0, 0.98, 0.92), (0.68, 0.67, 0.53), 0.41))
comm_zone = biggest(((0.96, 0.78, 0.83), (0.62, 0.22, 0.4), 1.28))
comm_bld = biggest(((0.84, 0.43, 0.58), (0.47, 0.2, 0.32), 1.56))
tennis = biggest(((0.45, 0.66, 0.6), None, 0))
court = biggest(((0.32, 0.51, 0.64), None, 0))
spots = [outer(g, 0.05) for g in by.get(((0.9, 0.9, 0.87), (0.51, 0.57, 0.58), 0.3), []) if g['rect'].x1 < 790]

out = {
    'source': {'sheet': 'גיליון 01, תכנית בינוי מוצעת, מהדורה 05', 'date': '2026-12-23', 'scale': '1:1,000 על A3', 'fitMax': round(fit, 2), 'offset': [round(ox, 2), round(oy, 2)]},
    'boundary': [T(p) for p in bp[:-1]] if bp[0] == bp[-1] else [T(p) for p in bp],
    'labels': labels,
    'buildings': buildings,
    'road': rings(road, 0.2), 'walk': rings(walk, 0.2), 'paths': rings(paths, 0.3, 3),
    'community': {'zone': outer(comm_zone), 'building': outer(comm_bld, 0.05)},
    'tennis': {'area': outer(tennis, 0.05), 'court': outer(court, 0.05)},
    'spots': spots,
}
json.dump(out, open('src/data/alt.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('fit max', round(fit, 2), 'm; offset', round(ox, 2), round(oy, 2))
print('boundary area', round(area(out['boundary'])), 'deposited', round(area(sb)))
print('buildings', len(buildings), 'footprint', sorted({b['area'] for b in buildings})[:6], 'sum', round(sum(b['area'] for b in buildings)))
print('road rings', [round(area(r)) for r in out['road']], 'walk', [round(area(r)) for r in out['walk']], 'paths', len(out['paths']))
print('community zone', round(area(out['community']['zone'])), 'building', round(area(out['community']['building'])))
print('tennis', round(area(out['tennis']['area'])), 'court', round(area(out['tennis']['court'])), 'spots', len(spots))
import os; print('bytes', os.path.getsize('src/data/alt.json'))
