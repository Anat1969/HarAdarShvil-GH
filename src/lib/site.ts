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
