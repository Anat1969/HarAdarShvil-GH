import { useEffect, useRef } from 'react'
import { site, type Pt } from '../lib/site'

export interface MapApi { ctx: CanvasRenderingContext2D; X: (x: number) => number; Y: (y: number) => number; s: number; size: number }
interface Props { half?: number; cx?: number; cy?: number; scenario: 'existing' | 'appendix' | 'envelope'; draw?: (m: MapApi, t: number, dt: number) => void; animate?: boolean; home?: string | null; onPick?: (id: string) => void; zones?: boolean; deps?: unknown[]; onPoint?: (x: number, y: number) => void }
const ZC: Record<string, string> = { resC: '#f5a046', resA: '#fae83c', open: '#aad746', road: '#eb5a6e' }

/** North-up plan view of the site drawn from the same data as the 3D model */
export default function MapCanvas({ half = 190, cx = 0, cy = 0, scenario, draw, animate = false, home, onPick, zones = true, deps = [], onPoint }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!
    const size = 900
    cv.width = cv.height = size
    const ctx = cv.getContext('2d')!
    const s = size / (2 * half)
    const X = (x: number) => (x - cx + half) * s, Y = (y: number) => (half - (y - cy)) * s
    const poly = (p: Pt[]) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath() }
    const base = document.createElement('canvas'); base.width = base.height = size
    const b = base.getContext('2d')!
    const render = (c: CanvasRenderingContext2D) => {
      const keep = ctx
      c.fillStyle = '#f7f6f1'; c.fillRect(0, 0, size, size)
      c.strokeStyle = '#dddacd'; c.lineWidth = 6 * s; c.lineCap = 'round'; c.lineJoin = 'round'
      for (const r of site.roads) { c.beginPath(); r.p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.stroke() }
      const P = (p: Pt[]) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath() }
      if (scenario !== 'existing' && zones) for (const z of site.zones) { c.globalAlpha = 0.5; c.fillStyle = ZC[z.kind]; P(z.p); c.fill(); c.globalAlpha = 1 }
      for (const n of site.neighbours) { c.fillStyle = n.id === home ? '#7a1f2b' : n.public ? '#b9b6aa' : '#8f8c82'; P(n.p); c.fill() }
      if (scenario === 'appendix') for (const bl of site.buildings) { c.fillStyle = bl.kind === 'apt' ? '#33332f' : '#6d6a60'; P(bl.p); c.fill() }
      if (scenario === 'envelope') { for (const e of site.envelopes) { c.fillStyle = 'rgba(122,31,43,.75)'; P(e.p); c.fill() } for (const bl of site.buildings) if (bl.kind === 'house') { c.fillStyle = '#6d6a60'; P(bl.p); c.fill() } }
      c.strokeStyle = '#1c6fd6'; c.lineWidth = 2.5; c.setLineDash(scenario === 'existing' ? [8, 6] : []); P(site.boundary); c.stroke(); c.setLineDash([])
      // north arrow
      c.fillStyle = '#33332f'; c.beginPath(); c.moveTo(size - 30, 18); c.lineTo(size - 22, 42); c.lineTo(size - 30, 36); c.lineTo(size - 38, 42); c.closePath(); c.fill()
      void keep
    }
    render(b)
    let raf = 0, last = performance.now(), t = 0
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      ctx.drawImage(base, 0, 0)
      draw?.({ ctx, X, Y, s, size }, t, dt)
      if (animate) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const click = (e: MouseEvent) => {
      if (!onPick && !onPoint) return
      const r = cv.getBoundingClientRect()
      const x = ((e.clientX - r.left) / r.width) * size / s - half + cx, y = half - ((e.clientY - r.top) / r.height) * size / s + cy
      onPoint?.(x, y)
      if (!onPick) return
      let best: string | null = null, bd = 12
      for (const n of site.neighbours) { const d = Math.hypot(n.c[0] - x, n.c[1] - y); if (d < bd) { bd = d; best = n.id } }
      if (best) onPick(best)
    }
    cv.addEventListener('click', click)
    void poly
    return () => { cancelAnimationFrame(raf); cv.removeEventListener('click', click) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [half, cx, cy, scenario, animate, home, zones, ...deps])
  return <canvas ref={ref} className="map" style={{ cursor: onPick || onPoint ? 'pointer' : undefined }} />
}
