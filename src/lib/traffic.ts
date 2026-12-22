import { site, type Pt } from './site'

/**
 * Traffic network and a small car simulation, used by the traffic page and by the 3D model.
 *
 * Geometry (all from drawn data, see tools/build-data.py):
 *   plan road      centre line of the plan's road zone (13.5 m wide), from its south tip up to the head
 *   head circle    the turning circle at the head of the plan road, read from the building plan
 *   connector      a straight link from the tip of the plan road to the existing street. READING of the drawing.
 *   ring           the existing roundabout, OSM way "כיכר נוף הרים", the one the plan connects to
 *   legs           the existing streets that leave the ring: north-west (towards the sports hall), north-east,
 *                  and the south pair (one-way out, one-way in) towards שדרות הראל
 * The simulation is an illustration: the arrival rates are scaled up in time so that a few cars per hour can be seen,
 * and the existing traffic is an assumption. It shows where cars meet, not how many minutes they wait.
 */
export const T = site.traffic
export const RING = T.ring
export const HEAD = { c: site.roundabout.c, r: 7 }
export const COMPRESS = 8

type P = [number, number]
const norm = (x: number, y: number): P => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] }
const rev = (p: P[]): P[] => p.slice().reverse()

/** shift a polyline to the right of its direction of travel; the shift grows from 0 over r0 / shrinks to 0 over r1 */
function offset(pts: P[], full: number, r0 = 0, r1 = 0): P[] {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const L = cum[cum.length - 1]
  return pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const [dx, dy] = norm(b[0] - a[0], b[1] - a[1])
    const k = Math.min(1, r0 ? cum[i] / r0 : 1, r1 ? (L - cum[i]) / r1 : 1)
    return [q[0] + dy * full * k, q[1] - dx * full * k] as P
  })
}
const ang = (c: Pt, p: P | Pt) => Math.atan2(p[1] - c[1], p[0] - c[0])
const ccw = (a: number, b: number) => { while (b <= a) b += 2 * Math.PI; return b }
function arc(c: Pt, r: number, a0: number, a1: number): P[] {
  const n = Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / 2.5))
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as P })
}
function chaikin(p: P[], rounds: number): P[] {
  let q = p
  for (let k = 0; k < rounds; k++) {
    const o: P[] = [q[0]]
    for (let i = 0; i < q.length - 1; i++) {
      const a = q[i], b = q[i + 1]
      o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    o.push(q[q.length - 1]); q = o
  }
  return q
}

export type Kind = 'plan-in' | 'plan-out' | 'bg'
export interface Route { id: string; kind: Kind; pts: P[]; cum: number[]; total: number; entryS: number; entryAngle: number }

function route(id: string, kind: Kind, pieces: P[][], entry: P | null): Route {
  const all: P[] = []
  for (const pc of pieces) for (const q of pc) { const l = all[all.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.05) all.push(q) }
  const pts = chaikin(all, 2)
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  let entryS = -1, entryAngle = 0
  if (entry) {
    let bd = 1e9
    pts.forEach((q, i) => { const d = Math.hypot(q[0] - entry[0], q[1] - entry[1]); if (d < bd) { bd = d; entryS = cum[i] } })
    entryAngle = ang(RING.c, entry)
  }
  return { id, kind, pts, cum, total: cum[cum.length - 1], entryS, entryAngle }
}

const LANE = 1.9      // half a lane on the existing two-way streets, m
const PLANLANE = 3.2  // lane offset inside the 13.5 m plan road, m

export function buildRoutes(): Route[] {
  const rc = RING.c, R = RING.r
  const aNW = ang(rc, T.nw[0]), aNE = ang(rc, T.ne[0]), aSin = ang(rc, T.sIn[T.sIn.length - 1]), aSout = ang(rc, T.sOut[0])
  const ringPt = (a: number): P => [rc[0] + R * Math.cos(a), rc[1] + R * Math.sin(a)]
  const sIn = T.sIn as P[], sOut = T.sOut as P[], ne = T.ne as P[]
  const street = [...(T.nw as P[]), ...(T.nwRest as P[]).slice(1)]               // ring -> junction -> far west
  const upTo = (T.nw as P[])                                                      // ring -> junction
  const conn = T.connector as P[]                                                  // plan tip -> junction
  const plan = T.plan as P[]
  const hc = HEAD.c, hr = HEAD.r
  const aH = ang(hc, plan[plan.length - 1])
  const hEntry: P = [hc[0] + hr * Math.cos(aH), hc[1] + hr * Math.sin(aH)]
  const LAP = 1.35 * Math.PI
  // the way into the plan, from the ring's north-west leg
  const intoPlan: P[][] = [offset(upTo, LANE, 10, 0), offset(rev(conn), LANE), offset([...plan, hEntry], PLANLANE), arc(hc, hr, aH, aH + LAP)]
  // and out of it
  const outOfPlan: P[][] = [arc(hc, hr, aH - LAP, aH), offset(rev([...plan, hEntry]), PLANLANE), offset(conn, LANE), offset(rev(upTo), LANE, 0, 10)]
  const eNW = ringPt(aNW), eNE = ringPt(aNE), eS = ringPt(aSin)
  const R_: Route[] = []
  R_.push(route('plan-in-S', 'plan-in', [sIn, arc(rc, R, aSin, ccw(aSin, aNW)), ...intoPlan], eS))
  R_.push(route('plan-in-NE', 'plan-in', [offset(rev(ne), LANE, 0, 10), arc(rc, R, aNE, ccw(aNE, aNW)), ...intoPlan], eNE))
  R_.push(route('plan-out-S', 'plan-out', [...outOfPlan, arc(rc, R, aNW, ccw(aNW, aSout)), sOut], eNW))
  R_.push(route('plan-out-NE', 'plan-out', [...outOfPlan, arc(rc, R, aNW, ccw(aNW, aNE)), offset(ne, LANE, 10, 0)], eNW))
  // existing traffic: through the ring, and along the street towards the sports hall and the school
  R_.push(route('bg-S-NE', 'bg', [sIn, arc(rc, R, aSin, ccw(aSin, aNE)), offset(ne, LANE, 10, 0)], eS))
  R_.push(route('bg-NE-S', 'bg', [offset(rev(ne), LANE, 0, 10), arc(rc, R, aNE, ccw(aNE, aSout)), sOut], eNE))
  R_.push(route('bg-S-W', 'bg', [sIn, arc(rc, R, aSin, ccw(aSin, aNW)), offset(street, LANE, 10, 0)], eS))
  R_.push(route('bg-W-S', 'bg', [offset(rev(street), LANE, 0, 10), arc(rc, R, aNW, ccw(aNW, aSout)), sOut], eNW))
  return R_
}

export interface Flow { perHour: number; pOut: number; bgPerHour: number; compress?: number }
export interface CarState { id: number; x: number; y: number; hx: number; hy: number; v: number; kind: Kind; route: string }
interface Car extends CarState { r: Route; s: number; stuck: number }

export class TrafficSim {
  routes = buildRoutes()
  cars: Car[] = []
  private acc: Record<string, number> = {}
  private nid = 1
  /** moving average of cars standing near the ring, for the page's counter */
  waiting = 0
  private waitSmooth = 0
  dropped = 0

  private place(c: Car) {
    const r = c.r, s = Math.min(c.s, r.total - 0.01)
    let lo = 0, hi = r.cum.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.cum[m] <= s) lo = m; else hi = m }
    const a = r.pts[lo], b = r.pts[hi], f = (s - r.cum[lo]) / Math.max(1e-6, r.cum[hi] - r.cum[lo])
    c.x = a[0] + (b[0] - a[0]) * f; c.y = a[1] + (b[1] - a[1]) * f
    const [hx, hy] = norm(b[0] - a[0], b[1] - a[1]); c.hx = hx; c.hy = hy
  }
  private rate(id: string, f: Flow): number {
    const k = f.compress ?? COMPRESS, planPerSec = (f.perHour * k) / 3600, bgPerSec = (f.bgPerHour * k) / 3600
    switch (id) {
      case 'plan-in-S': return planPerSec * (1 - f.pOut) * 0.7
      case 'plan-in-NE': return planPerSec * (1 - f.pOut) * 0.3
      case 'plan-out-S': return planPerSec * f.pOut * 0.7
      case 'plan-out-NE': return planPerSec * f.pOut * 0.3
      case 'bg-S-NE': case 'bg-NE-S': return bgPerSec * 0.3
      default: return bgPerSec * 0.2
    }
  }
  /** is any car on the ring just upstream of the entry point, so that an entering car must give way */
  private ringBusy(entryAngle: number, self: Car): boolean {
    let onRing = 0
    for (const o of this.cars) if (o !== self && Math.abs(Math.hypot(o.x - RING.c[0], o.y - RING.c[1]) - RING.r) < 2.4) onRing++
    if (onRing >= 8) return true                 // do not block the box: a ring with eight cars is full
    for (const o of this.cars) {
      if (o === self) continue
      const d = Math.hypot(o.x - RING.c[0], o.y - RING.c[1])
      if (Math.abs(d - RING.r) > 2.4) continue
      let da = entryAngle - ang(RING.c, [o.x, o.y])
      while (da < -0.5) da += 2 * Math.PI
      while (da > 2 * Math.PI - 0.5) da -= 2 * Math.PI
      if (da > -0.35 && da < 0.9) return true
    }
    return false
  }

  step(dt: number, f: Flow) {
    // arrivals
    for (const r of this.routes) {
      this.acc[r.id] = (this.acc[r.id] ?? 0) + this.rate(r.id, f) * dt
      while (this.acc[r.id] >= 1) {
        this.acc[r.id] -= 1
        const st = r.pts[0]
        // the start is occupied: the car waits at the source, it does not vanish (a vanished car would understate the load)
        if (this.cars.some(o => Math.hypot(o.x - st[0], o.y - st[1]) < 9)) { this.acc[r.id] = Math.min(this.acc[r.id] + 1, 60); this.dropped++; break }
        const c: Car = { id: this.nid++, x: st[0], y: st[1], hx: 0, hy: 1, v: 5, kind: r.kind, route: r.id, r, s: 0, stuck: 0 }
        this.place(c); this.cars.push(c)
      }
    }
    // movement: each car looks at the one ahead in its lane, and gives way at the ring
    for (const c of this.cars) {
      let gap = 99
      for (const o of this.cars) {
        if (o === c || c.stuck > 14) continue    // after a long stop a car edges forward, so a jam can always clear
        const dx = o.x - c.x, dy = o.y - c.y, ahead = dx * c.hx + dy * c.hy
        if (ahead <= 0 || ahead > 16) continue
        if (Math.abs(-dx * c.hy + dy * c.hx) > 1.7 || o.hx * c.hx + o.hy * c.hy < 0.2) continue
        gap = Math.min(gap, ahead - 4.6)
      }
      const dRing = Math.hypot(c.x - RING.c[0], c.y - RING.c[1]), dHead = Math.hypot(c.x - HEAD.c[0], c.y - HEAD.c[1])
      let vmax = dRing < RING.r + 6 ? 5.2 : dHead < 12 ? 4.2 : 8
      if (gap < 16) vmax = Math.min(vmax, Math.max(0, (gap - 1.2) * 0.9))
      if (c.r.entryS > 0) {
        const toEntry = c.r.entryS - c.s
        // the stop line is 4.5 m before the ring; a car that is already past it has committed and does not stop on the ring
        if (toEntry > 4.5 && toEntry < 16 && this.ringBusy(c.r.entryAngle, c)) vmax = Math.min(vmax, Math.max(0, (toEntry - 4.5) * 0.9))
      }
      c.v += Math.max(-7 * dt, Math.min(2.6 * dt, vmax - c.v))
      c.stuck = c.v < 0.3 ? c.stuck + dt : c.stuck > 16 ? 0 : c.stuck * 0.98
      c.s += c.v * dt
    }
    this.cars = this.cars.filter(c => c.s < c.r.total - 0.5)
    let w = 0
    for (const c of this.cars) {
      this.place(c)
      if (c.v < 0.4 && Math.hypot(c.x - RING.c[0], c.y - RING.c[1]) < 70) w++
    }
    this.waitSmooth += (w - this.waitSmooth) * Math.min(1, dt / 2)
    this.waiting = this.waitSmooth
  }
}

/* ---------- the day: how the trips of the plan are spread over the hours ----------
 * Every number here is an ASSUMPTION, shown and explained on the traffic page. Nothing is taken from the plan, which has no traffic volumes.
 *   1. trips per day            = households x trips per household
 *   2. 07:30-08:00, the crowded half hour: a share of all the cars leaves (work and school start together)
 *   3. 17:00-18:00, the evening peak hour: households x trips per household in a peak hour, most of them coming home
 *   4. the rest of the day's trips are spread over the other hours by the weights below; 23:00-05:00 is taken as empty */
export interface DayInput { dayTrips: number; rushCars: number; eveTrips: number; bgPeak: number }
/** relative weight of each hour for the trips that are not in the two peaks (hour 7 counts for 07:00-07:30 only, hour 17 is the peak) */
export const HOUR_W: Record<number, number> = { 5: 1, 6: 3, 7: 6, 8: 6, 9: 4, 10: 3, 11: 3, 12: 4, 13: 5, 14: 5, 15: 6, 16: 7, 18: 7, 19: 6, 20: 5, 21: 3, 22: 2 }
const W_SUM = Object.entries(HOUR_W).reduce((s, [h, w]) => s + w * (+h === 7 ? 0.5 : 1), 0)
/** plan cars per hour (both directions) and the share that is leaving, at clock time t (hours) */
export function planAt(t: number, d: DayInput): { perHour: number; pOut: number } {
  const h = Math.floor(t)
  if (t >= 7.5 && t < 8) return { perHour: d.rushCars * 2, pOut: 0.95 }
  if (h === 17) return { perHour: d.eveTrips, pOut: 0.25 }
  const rest = Math.max(0, d.dayTrips - d.rushCars - d.eveTrips)
  return { perHour: (rest * (HOUR_W[h] ?? 0)) / W_SUM, pOut: t < 10 ? 0.85 : t < 15 ? 0.5 : 0.3 }
}
/** existing traffic on the roundabout: the peak figure in the two peaks, less in between, little at night */
export function bgAt(t: number, d: DayInput): number {
  const f = t < 5 || t >= 23 ? 0.05 : t < 6.5 ? 0.3 : t < 9 ? 1 : t < 15.5 ? 0.6 : t < 18.5 ? 1 : t < 21 ? 0.5 : 0.25
  return d.bgPeak * f
}
/** trips in each clock hour, split into leaving and arriving: the bars of the day chart */
export function dayTable(d: DayInput): { h: number; out: number; inn: number }[] {
  return Array.from({ length: 18 }, (_, i) => {
    const h = i + 5; let out = 0, inn = 0
    for (let q = 0; q < 4; q++) { const p = planAt(h + q / 4 + 0.01, d); out += (p.perHour / 4) * p.pOut; inn += (p.perHour / 4) * (1 - p.pOut) }
    return { h, out, inn }
  })
}
