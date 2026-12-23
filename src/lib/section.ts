import { site, ground, inside, type Pt } from './site'
import { partsOf, type Scenario } from './shadow'

export interface Box { s0: number; s1: number; z0: number; z1: number; kind: 'new' | 'house' | 'old' }
export interface SectionData { len: number; ground: number[]; boxes: Box[]; zmin: number; zmax: number; edges: number[] }

/** vertical cut from a to b (local metres), sampled every metre */
export function cut(a: Pt, b: Pt, scenario: Scenario | 'existing' = 'appendix'): SectionData {
  const len = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))
  const at = (s: number): Pt => [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len]
  const g: number[] = []
  for (let s = 0; s <= len; s++) { const p = at(s); g.push(ground(p[0], p[1])) }
  const boxes: Box[] = []
  const scan = (p: Pt[], z0: number | null, z1: number, kind: Box['kind']) => {
    let start = -1
    for (let s = 0; s <= len + 0.25; s += 0.25) {
      const q = at(Math.min(s, len))
      const inn = s <= len && inside(p, q[0], q[1])
      if (inn && start < 0) start = s
      if (!inn && start >= 0) {
        const lo = z0 ?? Math.min(...g.slice(Math.floor(start), Math.ceil(s) + 1)) - 0.5
        boxes.push({ s0: start, s1: s, z0: lo, z1, kind }); start = -1
      }
    }
  }
  for (const n of site.neighbours) if (n.dist < 200) scan(n.p, null, n.ground + n.h, 'old')
  if (scenario !== 'existing') {
    const houseParts = new Set(site.buildings.filter(x => x.kind === 'house').flatMap(x => x.parts))
    for (const part of partsOf(scenario)) scan(part.p, part.z0, part.z1, scenario === 'alt' || houseParts.has(part) ? 'house' : 'new')
    // retaining base under the apartment buildings, down to the existing ground
    if (scenario === 'appendix') for (const bl of site.buildings) if (bl.kind === 'apt') scan(bl.p, null, bl.base, 'new')
  }
  const tops = boxes.map(x => x.z1)
  const edges: number[] = []
  let was = inside(site.boundary, a[0], a[1])  // the alternative keeps the boundary of the deposited plan
  for (let s = 0.25; s <= len; s += 0.25) { const q = at(s); const now = inside(site.boundary, q[0], q[1]); if (now !== was) { edges.push(s); was = now } }
  return { len, ground: g, boxes, edges, zmin: Math.min(...g) - 4, zmax: Math.max(...g, ...tops) + 6 }
}
