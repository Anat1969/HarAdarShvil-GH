import raw from '../data/site.json'

export type Pt = [number, number]
export interface Part { p: Pt[]; z0: number; z1: number }
export interface Building {
  id: string; plot: number; p: Pt[]; level0: number; above: number; below: number; floors: number
  units: number; hmax: number; kind: 'apt' | 'house'; label: string; top: number; base: number; eave?: number; parts: Part[]
}
export interface Neighbour { id: string; p: Pt[]; name: string | null; public: boolean; ground: number; h: number; dist: number; c: Pt }
export interface Zone { kind: 'resC' | 'resA' | 'open' | 'road'; p: Pt[]; area: number }
export interface Envelope { plot: number; p: Pt[]; z0: number; z1: number; hmax: number; area: number }
export interface Road { p: Pt[]; kind: string; name: string | null }

export const site = raw as unknown as {
  origin: { E: number; N: number; lon: number; lat: number }
  toLonLat: { lon0: number; lat0: number; dlon_dx: number; dlat_dx: number; dlon_dy: number; dlat_dy: number }
  boundary: Pt[]; zones: Zone[]; buildings: Building[]; envelopes: Envelope[]; neighbours: Neighbour[]
  roads: Road[]; newRoad: Pt[]; roundabout: { c: Pt; r: number }
  traffic: { ring: { c: Pt; r: number }; nw: Pt[]; nwRest: Pt[]; ne: Pt[]; sOut: Pt[]; sIn: Pt[]; connector: Pt[]; plan: Pt[] }
  terrain: { step: number; half: number; n: number; z: number[][] }
  spots: { x: number; y: number; h: number }[]; floorHeight: number; parapet: number
}

export const LAT = site.origin.lat
export const LON = site.origin.lon

/** local metres (x east, y north, origin at ITM 212550/637350) to WGS84 */
export function toLonLat(x: number, y: number): [number, number] {
  const t = site.toLonLat
  return [t.lon0 + t.dlon_dx * x + t.dlon_dy * y, t.lat0 + t.dlat_dx * x + t.dlat_dy * y]
}

const T = site.terrain
/** existing ground level (m above sea level): public elevation model corrected by the plan's survey spots */
export function ground(x: number, y: number): number {
  const fx = Math.min(Math.max((x + T.half) / T.step, 0), T.n - 1.001)
  const fy = Math.min(Math.max((y + T.half) / T.step, 0), T.n - 1.001)
  const i = Math.floor(fx), j = Math.floor(fy), dx = fx - i, dy = fy - j
  const z = T.z
  return (z[j][i] * (1 - dx) + z[j][i + 1] * dx) * (1 - dy) + (z[j + 1][i] * (1 - dx) + z[j + 1][i + 1] * dx) * dy
}

export function centroid(p: Pt[]): Pt {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]
    const f = x0 * y1 - x1 * y0
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f
  }
  return a ? [cx / (3 * a), cy / (3 * a)] : p[0]
}
export function area(p: Pt[]): number {
  let a = 0
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0 }
  return Math.abs(a / 2)
}
export function inside(p: Pt[], x: number, y: number): boolean {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

export const apartments = site.buildings.filter(b => b.kind === 'apt')
export const houses = site.buildings.filter(b => b.kind === 'house')
export const totalUnits = site.buildings.reduce((s, b) => s + b.units, 0)
/** plot number -> existing house the user may live in is unknown; neighbours are OpenStreetMap footprints */
export const nearNeighbours = site.neighbours.filter(n => n.dist < 140 && !n.public)

/** compass label for a neighbour relative to the plan centre */
export function sideOf(c: Pt): string {
  const [bx, by] = centroid(site.boundary)
  const a = (Math.atan2(c[0] - bx, c[1] - by) * 180) / Math.PI
  const names = ['צפון', 'צפון מזרח', 'מזרח', 'דרום מזרח', 'דרום', 'דרום מערב', 'מערב', 'צפון מערב']
  return names[Math.round(((a + 360) % 360) / 45) % 8]
}

function segDist(p: Pt, a: Pt, b: Pt): [number, Pt] {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  const q: Pt = [a[0] + dx * t, a[1] + dy * t]
  return [Math.hypot(p[0] - q[0], p[1] - q[1]), q]
}
/** shortest distance between two footprints, with the two closest points */
export function polyDist(p: Pt[], q: Pt[]): { d: number; a: Pt; b: Pt } {
  let best = { d: 1e9, a: p[0], b: q[0] }
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) {
    const [d1, c1] = segDist(p[i], q[j], q[(j + 1) % q.length])
    if (d1 < best.d) best = { d: d1, a: p[i], b: c1 }
    const [d2, c2] = segDist(q[j], p[i], p[(i + 1) % p.length])
    if (d2 < best.d) best = { d: d2, a: c2, b: q[j] }
  }
  return best
}
export interface Adjacent { n: Neighbour; b: Building; d: number; a: Pt; b2: Pt; toEdge: number; rise: number; dApt: number }
/** every existing house within 45 m of the plan, with the nearest proposed building.
 *  The two-family houses are placed approximately, so their distance is never shown as less than the binding 4 m building line allows. */
export const adjacent: Adjacent[] = site.neighbours.filter(n => !n.public && n.dist < 45).map(n => {
  let best: Adjacent | null = null, dApt = 1e9
  const toEdge = polyDist(n.p, site.boundary).d
  for (const b of site.buildings) {
    const r = polyDist(n.p, b.p)
    const d = b.kind === 'house' ? Math.max(r.d, toEdge + 4) : r.d
    if (b.kind === 'apt') dApt = Math.min(dApt, d)
    if (!best || d < best.d) best = { n, b, d, a: r.a, b2: r.b, toEdge, rise: b.top - n.ground, dApt: 0 }
  }
  best!.dApt = dApt
  return best!
}).sort((x, y) => x.d - y.d)

/** One number per existing house, the same on every page: its rank by distance from the plan boundary (1 is the closest).
 *  Public buildings are not numbered. Ties are broken by the map id, so the number never changes between visits. */
const HOUSE_NO = new Map(site.neighbours.filter(n => !n.public).slice().sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1)).map((n, i) => [n.id, i + 1]))
export const houseNo = (id: string): number => HOUSE_NO.get(id) ?? 0
