import { site, ground, inside, toLonLat, type Part } from './site'
import { partsOf, type Scenario } from './shadow'

/* ---------- climate: hourly reanalysis for the site, fetched in the browser and cached ---------- */
export interface Rose { dirs: number[][]; calm: number; mean: number; n: number; p95: number }
export interface Climate { year: Rose; seasons: Rose[]; byMonth: number[]; from: string; to: string }
export const SPEED_BINS = [1.5, 3, 5, 8, 99]
export const SEASONS = ['חורף', 'אביב', 'קיץ', 'סתיו']
export const DIR16 = ['צפון', 'צפון צפון מזרח', 'צפון מזרח', 'מזרח צפון מזרח', 'מזרח', 'מזרח דרום מזרח', 'דרום מזרח', 'דרום דרום מזרח', 'דרום', 'דרום דרום מערב', 'דרום מערב', 'מערב דרום מערב', 'מערב', 'מערב צפון מערב', 'צפון מערב', 'צפון צפון מערב']

function emptyRose(): Rose { return { dirs: Array.from({ length: 16 }, () => new Array(SPEED_BINS.length).fill(0)), calm: 0, mean: 0, n: 0, p95: 0 } }
function finish(r: Rose, speeds: number[]) {
  if (!r.n) return
  r.mean /= r.n
  speeds.sort((a, b) => a - b)
  r.p95 = speeds[Math.floor(speeds.length * 0.95)] ?? 0
}

export async function loadClimate(): Promise<Climate> {
  const KEY = 'haradar.wind.v1'
  try { const c = localStorage.getItem(KEY); if (c) return JSON.parse(c) } catch { /* ignore */ }
  const [lon, lat] = toLonLat(0, 0)
  const y = new Date().getFullYear() - 1
  const from = `${y - 2}-01-01`, to = `${y}-12-31`
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${from}&end_date=${to}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=Asia%2FJerusalem`
  const res = await fetch(url)
  if (!res.ok) throw new Error('שירות נתוני הרוח לא זמין כרגע')
  const j = await res.json()
  const t: string[] = j.hourly.time, sp: (number | null)[] = j.hourly.wind_speed_10m, di: (number | null)[] = j.hourly.wind_direction_10m
  const year = emptyRose(), seasons = [emptyRose(), emptyRose(), emptyRose(), emptyRose()]
  const all: number[] = [], per: number[][] = [[], [], [], []]
  const mSum = new Array(12).fill(0), mN = new Array(12).fill(0)
  for (let i = 0; i < t.length; i++) {
    const s = sp[i], d = di[i]
    if (s == null || d == null) continue
    const m = parseInt(t[i].slice(5, 7), 10) - 1
    const se = m === 11 || m < 2 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3
    mSum[m] += s; mN[m]++
    for (const [r, list] of [[year, all], [seasons[se], per[se]]] as [Rose, number[]][]) {
      r.n++; r.mean += s; list.push(s)
      if (s < 0.5) { r.calm++; continue }
      const k = Math.round(d / 22.5) % 16
      r.dirs[k][SPEED_BINS.findIndex(b => s < b)]++
    }
  }
  finish(year, all); seasons.forEach((r, i) => finish(r, per[i]))
  const out: Climate = { year, seasons, byMonth: mSum.map((s, i) => (mN[i] ? s / mN[i] : 0)), from, to }
  try { localStorage.setItem(KEY, JSON.stringify(out)) } catch { /* ignore */ }
  return out
}
export function prevailing(r: Rose): { k: number; share: number } {
  let k = 0, best = -1
  r.dirs.forEach((d, i) => { const s = d.reduce((a, b) => a + b, 0); if (s > best) { best = s; k = i } })
  return { k, share: r.n ? best / r.n : 0 }
}
/** strongest sector: direction with the most hours above 8 m/s */
export function strongSector(r: Rose): { k: number; hours: number } {
  let k = 0, best = -1
  r.dirs.forEach((d, i) => { if (d[4] > best) { best = d[4]; k = i } })
  return { k, hours: best }
}

/* ---------- simplified pedestrian-level flow: 2D potential flow around the buildings, plus a lee wake ---------- */
export interface Flow { n: number; cell: number; half: number; u: Float32Array; v: Float32Array; ratio: Float32Array; solid: Uint8Array; from: number }
export const FLOW_HALF = 190, FLOW_CELL = 3.8

function obstacles(s: Scenario | 'existing'): { p: Part['p']; h: number }[] {
  const obs: { p: Part['p']; h: number }[] = site.neighbours.filter(n => n.dist < 190).map(n => ({ p: n.p, h: n.h }))
  if (s === 'existing') return obs
  for (const part of partsOf(s)) {
    const g = ground(part.p[0][0], part.p[0][1])
    const h = part.z1 - Math.max(g, part.z0)
    if (h > 3) obs.push({ p: part.p, h })
  }
  return obs
}

/** fromDeg: direction the wind blows FROM, degrees clockwise from north */
export function solveFlow(s: Scenario | 'existing', fromDeg: number): Flow {
  const n = Math.round((2 * FLOW_HALF) / FLOW_CELL) + 1
  const N = n * n
  const solid = new Uint8Array(N), height = new Float32Array(N)
  const obs = obstacles(s)
  for (const o of obs) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
    for (const [x, y] of o.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const i0 = Math.max(0, Math.floor((x0 + FLOW_HALF) / FLOW_CELL)), i1 = Math.min(n - 1, Math.ceil((x1 + FLOW_HALF) / FLOW_CELL))
    const j0 = Math.max(0, Math.floor((y0 + FLOW_HALF) / FLOW_CELL)), j1 = Math.min(n - 1, Math.ceil((y1 + FLOW_HALF) / FLOW_CELL))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (inside(o.p, -FLOW_HALF + i * FLOW_CELL, -FLOW_HALF + j * FLOW_CELL)) { solid[j * n + i] = 1; height[j * n + i] = Math.max(height[j * n + i], o.h) }
    }
  }
  // wind blows toward (wx, wy)
  const a = (fromDeg * Math.PI) / 180, wx = -Math.sin(a), wy = -Math.cos(a)
  const phi = new Float32Array(N)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) phi[j * n + i] = (wx * i + wy * j) * FLOW_CELL
  for (let it = 0; it < 260; it++) {
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i
      if (solid[k]) continue
      const c = phi[k]
      const e = solid[k + 1] ? c : phi[k + 1], w = solid[k - 1] ? c : phi[k - 1]
      const no = solid[k + n] ? c : phi[k + n], so = solid[k - n] ? c : phi[k - n]
      phi[k] = c + 1.7 * ((e + w + no + so) / 4 - c)
    }
  }
  const u = new Float32Array(N), v = new Float32Array(N), ratio = new Float32Array(N)
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i
    if (solid[k]) continue
    const c = phi[k]
    const e = solid[k + 1] ? c : phi[k + 1], w = solid[k - 1] ? c : phi[k - 1]
    const no = solid[k + n] ? c : phi[k + n], so = solid[k - n] ? c : phi[k - n]
    u[k] = (e - w) / (2 * FLOW_CELL); v[k] = (no - so) / (2 * FLOW_CELL)
  }
  // lee wake: walk upwind; a building within about six of its heights shelters the cell
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i
    if (solid[k]) continue
    let f = 1
    for (let sdist = FLOW_CELL; sdist < 150; sdist += FLOW_CELL) {
      const ii = Math.round(i - (wx * sdist) / FLOW_CELL), jj = Math.round(j - (wy * sdist) / FLOW_CELL)
      if (ii < 0 || jj < 0 || ii >= n || jj >= n) break
      const hh = height[jj * n + ii]
      if (hh > 0) { f = Math.min(f, 0.25 + 0.75 * Math.min(1, sdist / (6 * hh))); break }
    }
    u[k] *= f; v[k] *= f
    ratio[k] = Math.hypot(u[k], v[k])
  }
  return { n, cell: FLOW_CELL, half: FLOW_HALF, u, v, ratio, solid, from: fromDeg }
}
export function sampleFlow(f: Flow, x: number, y: number): [number, number, number] {
  const i = Math.round((x + f.half) / f.cell), j = Math.round((y + f.half) / f.cell)
  if (i < 1 || j < 1 || i >= f.n - 1 || j >= f.n - 1) { const a = (f.from * Math.PI) / 180; return [-Math.sin(a), -Math.cos(a), 1] }
  const k = j * f.n + i
  return [f.u[k], f.v[k], f.ratio[k]]
}
/** share of open cells inside a radius of the plan where the speed changes by more than the threshold */
export function flowStats(before: Flow, after: Flow): { faster: number; calmer: number; maxRatio: number; at: [number, number] } {
  let faster = 0, calmer = 0, tot = 0, maxRatio = 0, at: [number, number] = [0, 0]
  for (let j = 2; j < after.n - 2; j++) for (let i = 2; i < after.n - 2; i++) {
    const k = j * after.n + i
    if (after.solid[k] || before.solid[k]) continue
    const x = -after.half + i * after.cell, y = -after.half + j * after.cell
    if (Math.hypot(x, y) > 150) continue
    tot++
    const r = after.ratio[k] / Math.max(0.15, before.ratio[k])
    if (r > 1.2) faster++
    if (r < 0.7) calmer++
    if (after.ratio[k] > maxRatio) { maxRatio = after.ratio[k]; at = [x, y] }
  }
  return { faster: faster / tot, calmer: calmer / tot, maxRatio, at }
}

/** Wind around one house: the open cells within 8 m of its outline. Speeds are relative to the free wind (1 = undisturbed).
 *  before / after are the averages today and with the plan, top is the fastest point with the plan,
 *  fast / calm say whether any point there turns red or blue on the map (more than +20% or less than -30% against today). */
export function houseWind(before: Flow, after: Flow, p: [number, number][]): { before: number; after: number; top: number; fast: boolean; calm: boolean } {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const n = after.n, c = after.cell, h = after.half, R = 8
  let sb = 0, sa = 0, cells = 0, top = 0, fast = false, calm = false
  for (let j = Math.max(2, Math.floor((y0 - R + h) / c)); j <= Math.min(n - 3, Math.ceil((y1 + R + h) / c)); j++)
    for (let i = Math.max(2, Math.floor((x0 - R + h) / c)); i <= Math.min(n - 3, Math.ceil((x1 + R + h) / c)); i++) {
      const k = j * n + i
      if (after.solid[k] || before.solid[k]) continue
      const r = after.ratio[k] / Math.max(0.15, before.ratio[k])
      sb += before.ratio[k]; sa += after.ratio[k]; cells++; top = Math.max(top, after.ratio[k])
      if (r > 1.2) fast = true
      if (r < 0.7) calm = true
    }
  return cells ? { before: sb / cells, after: sa / cells, top, fast, calm } : { before: 1, after: 1, top: 1, fast: false, calm: false }
}
