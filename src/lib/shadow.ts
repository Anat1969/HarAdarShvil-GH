import { site, ground, centroid, type Part, type Pt, type Neighbour } from './site'
import { altParts } from './alt'
import { sunAt, israelTime, daylight } from './sun'

export type Scenario = 'appendix' | 'envelope' | 'alt'

export function partsOf(s: Scenario): Part[] {
  // the alternative layout is a model of its own: none of the deposited buildings take part in it
  if (s === 'alt') return altParts
  const houses = site.buildings.filter(b => b.kind === 'house').flatMap(b => b.parts)
  if (s === 'envelope') return [...site.envelopes.map(e => ({ p: e.p, z0: e.z0, z1: e.z1 })), ...houses]
  return site.buildings.flatMap(b => b.parts)
}

/** does a ray from (x,y,z) toward d hit a vertical prism */
function hitsPart(x: number, y: number, z: number, d: [number, number, number], part: Part): boolean {
  const p = part.p
  const ts: number[] = []
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], ay = p[j][1], ex = p[i][0] - ax, ey = p[i][1] - ay
    const den = d[0] * ey - d[1] * ex
    if (Math.abs(den) < 1e-9) continue
    const t = ((ax - x) * ey - (ay - y) * ex) / den
    const u = ((ax - x) * d[1] - (ay - y) * d[0]) / den
    if (t > 0 && u >= 0 && u < 1) ts.push(t)
  }
  if (ts.length < 2) return false
  ts.sort((a, b) => a - b)
  for (let k = 0; k + 1 < ts.length; k += 2) {
    // inside the footprint between ts[k] and ts[k+1]; compare with the height range
    const zin = z + d[2] * ts[k], zout = z + d[2] * ts[k + 1]
    if (zin < part.z1 && zout > part.z0) return true
  }
  return false
}

/** is the point already in the shade of the existing ground (the hill itself) */
function terrainShade(x: number, y: number, z: number, d: [number, number, number]): boolean {
  const hl = Math.hypot(d[0], d[1])
  if (hl < 1e-6) return false
  for (let s = 6; s < 420; s += 6) {
    const t = s / hl
    const px = x + d[0] * t, py = y + d[1] * t
    if (Math.abs(px) > 255 || Math.abs(py) > 255) break
    if (ground(px, py) > z + d[2] * t + 0.5) return true
  }
  return false
}

export interface DayResult { lost: number; sunBefore: number; firstLost: number | null; lastLost: number | null; byHour: number[] }
export interface HouseResult { n: Neighbour; winter: DayResult; equinox: DayResult; summer: DayResult; score: number }

export const DATES = [
  { key: 'winter', label: '21 בדצמבר', month: 12, day: 21 },
  { key: 'equinox', label: '21 במרץ', month: 3, day: 21 },
  { key: 'summer', label: '21 ביוני', month: 6, day: 21 },
] as const

const STEP = 0.25

/** sample points of a house: centre and four points toward the corners, at window height */
function samples(n: Neighbour): Pt[] {
  const c = centroid(n.p)
  const pts: Pt[] = [c]
  const k = Math.max(1, Math.floor(n.p.length / 4))
  for (let i = 0; i < n.p.length; i += k) pts.push([c[0] + (n.p[i][0] - c[0]) * 0.85, c[1] + (n.p[i][1] - c[1]) * 0.85])
  return pts.slice(0, 5)
}

export function dayFor(n: Neighbour, month: number, day: number, parts: Part[], height = 2): DayResult {
  const { rise, set } = daylight(month, day)
  const pts = samples(n)
  const byHour: number[] = new Array(24).fill(0)
  let lost = 0, sunBefore = 0, first: number | null = null, last: number | null = null
  for (let h = rise; h <= set; h += STEP) {
    const sun = sunAt(israelTime(month, day, h + STEP / 2))
    if (sun.alt < 0.035) continue // below 2 degrees the sun is not counted
    let lit = 0, taken = 0
    for (const [x, y] of pts) {
      const z = n.ground + height
      if (terrainShade(x, y, z, sun.dir)) continue
      lit++
      for (const part of parts) if (hitsPart(x, y, z, sun.dir, part)) { taken++; break }
    }
    const fBefore = lit / pts.length, fLost = taken / pts.length
    sunBefore += fBefore * STEP
    lost += fLost * STEP
    byHour[Math.floor(h)] += fLost * STEP
    if (fLost >= 0.4) { if (first === null) first = h; last = h + STEP }
  }
  return { lost, sunBefore, firstLost: first, lastLost: last, byHour }
}

const cache = new Map<string, HouseResult[]>()
export function analyse(s: Scenario, height = 2): HouseResult[] {
  const key = s + height
  const hit = cache.get(key)
  if (hit) return hit
  const parts = partsOf(s)
  const out: HouseResult[] = []
  for (const n of site.neighbours) {
    if (n.dist > 150) continue
    const winter = dayFor(n, 12, 21, parts, height)
    const equinox = dayFor(n, 3, 21, parts, height)
    const summer = dayFor(n, 6, 21, parts, height)
    out.push({ n, winter, equinox, summer, score: winter.lost * 2 + equinox.lost + summer.lost * 0.5 })
  }
  out.sort((a, b) => b.score - a.score)
  cache.set(key, out)
  return out
}

/** monthly profile for one house: hours of direct sun taken on the 21st of each month */
export function yearFor(n: Neighbour, s: Scenario, height = 2): { lost: number; sun: number }[] {
  const parts = partsOf(s)
  return Array.from({ length: 12 }, (_, m) => { const r = dayFor(n, m + 1, 21, parts, height); return { lost: r.lost, sun: r.sunBefore } })
}
