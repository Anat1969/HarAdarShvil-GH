import { useEffect, useRef, useState } from 'react'
import { site, type Pt } from '../lib/site'
import { addressOf, unitLayout, useAddresses } from '../lib/address'
import { altRaw } from '../lib/alt'
import { drawAlt } from './altDraw'

export interface MapApi { ctx: CanvasRenderingContext2D; X: (x: number) => number; Y: (y: number) => number; s: number; size: number }
interface Props { half?: number; cx?: number; cy?: number; scenario: 'existing' | 'appendix' | 'envelope' | 'alt'; altOn?: Record<string, boolean>; altPick?: string | null; draw?: (m: MapApi, t: number, dt: number) => void; animate?: boolean; home?: string | null; onPick?: (id: string) => void; zones?: boolean; deps?: unknown[]; onPoint?: (x: number, y: number) => void
  /** label every private house closer to the plan than this many metres with its house number, and name the streets */
  addr?: number
  /** which of those houses to label (the page's legend filter) */
  addrFilter?: (id: string) => boolean }
const ZC: Record<string, string> = { resC: '#f5a046', resA: '#fae83c', open: '#aad746', road: '#eb5a6e' }

/** North-up plan view of the site drawn from the same data as the 3D model */
export default function MapCanvas({ half = 190, cx = 0, cy = 0, scenario, draw, animate = false, home, onPick, zones = true, deps = [], onPoint, addr = 0, addrFilter, altOn, altPick = null }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const book = useAddresses()
  const [zoom, setZoom] = useState(false)
  const filt = useRef(addrFilter); filt.current = addrFilter
  useEffect(() => {
    const cv = ref.current!
    const size = 900
    // the drawing is made in a 900-unit space and rendered sharper, so labels stay readable on a large map
    const K = 1.7
    cv.width = cv.height = size * K
    const ctx = cv.getContext('2d')!
    ctx.setTransform(K, 0, 0, K, 0, 0)
    const s = size / (2 * half)
    const X = (x: number) => (x - cx + half) * s, Y = (y: number) => (half - (y - cy)) * s
    const poly = (p: Pt[]) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath() }
    const base = document.createElement('canvas'); base.width = base.height = size * K
    const b = base.getContext('2d')!
    b.setTransform(K, 0, 0, K, 0, 0)
    const render = (c: CanvasRenderingContext2D) => {
      const keep = ctx
      c.fillStyle = '#f7f6f1'; c.fillRect(0, 0, size, size)
      c.strokeStyle = '#dddacd'; c.lineWidth = 6 * s; c.lineCap = 'round'; c.lineJoin = 'round'
      for (const r of site.roads) { c.beginPath(); r.p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.stroke() }
      const P = (p: Pt[]) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath() }
      // the alternative layout is drawn from its own data; the zones and buildings of the deposited plan stay out of it
      if (scenario === 'alt') drawAlt(c, X, Y, s, altOn ?? { homes: true, road: true, paths: true, community: true, tennis: true, park: true }, true, altPick)
      if (scenario !== 'existing' && scenario !== 'alt' && zones) for (const z of site.zones) { c.globalAlpha = 0.5; c.fillStyle = ZC[z.kind]; P(z.p); c.fill(); c.globalAlpha = 1 }
      for (const n of site.neighbours) { c.fillStyle = n.id === home ? '#7a1f2b' : n.public ? '#b9b6aa' : '#8f8c82'; P(n.p); c.fill() }
      if (scenario === 'appendix') for (const bl of site.buildings) { c.fillStyle = bl.kind === 'apt' ? '#33332f' : '#6d6a60'; P(bl.p); c.fill() }
      if (scenario === 'envelope') { for (const e of site.envelopes) { c.fillStyle = 'rgba(122,31,43,.75)'; P(e.p); c.fill() } for (const bl of site.buildings) if (bl.kind === 'house') { c.fillStyle = '#6d6a60'; P(bl.p); c.fill() } }
      c.strokeStyle = '#1c6fd6'; c.lineWidth = 2.5; c.setLineDash(scenario === 'existing' ? [8, 6] : []); P(scenario === 'alt' ? altRaw.boundary : site.boundary); c.stroke(); c.setLineDash([])
      // north arrow
      c.fillStyle = '#33332f'; c.beginPath(); c.moveTo(size - 30, 18); c.lineTo(size - 22, 42); c.lineTo(size - 30, 36); c.lineTo(size - 38, 42); c.closePath(); c.fill()
      // street names, once per street, along its longest stretch inside the view
      if (addr) {
        const best = new Map<string, { l: number; a: Pt; b: Pt }>()
        for (const r of site.roads) {
          if (!r.name || r.kind === 'service') continue
          for (let i = 0; i < r.p.length - 1; i++) {
            const a = r.p[i], q = r.p[i + 1], mx = X((a[0] + q[0]) / 2), my = Y((a[1] + q[1]) / 2)
            if (mx < 60 || my < 30 || mx > size - 60 || my > size - 30) continue
            const l = Math.hypot(q[0] - a[0], q[1] - a[1]), cur = best.get(r.name)
            if (!cur || l > cur.l) best.set(r.name, { l, a, b: q })
          }
        }
        c.font = '500 12.5px "IBM Plex Sans Hebrew"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
        for (const [name, g] of best) {
          let ang = Math.atan2(-(g.b[1] - g.a[1]), g.b[0] - g.a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI
          c.save(); c.translate(X((g.a[0] + g.b[0]) / 2), Y((g.a[1] + g.b[1]) / 2)); c.rotate(ang)
          c.strokeStyle = 'rgba(247,246,241,.9)'; c.lineWidth = 4; c.strokeText(name, 0, 0); c.fillStyle = '#55554f'; c.fillText(name, 0, 0); c.restore()
        }
        c.textBaseline = 'alphabetic'
      }
      void keep
    }
    /** the house numbers: the same address as in the tables */
    const numbers = () => {
      if (!addr) return
      ctx.save(); ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.font = '600 11.5px Chivo'
      for (const n of site.neighbours) {
        if (n.public || n.dist >= addr || (filt.current && !filt.current(n.id))) continue
        const mine = n.id === home, lay = unitLayout(n.id)
        // a two-family house: the shared wall, and one label for each of its two addresses
        if (lay.wall) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(X(lay.wall[0][0]), Y(lay.wall[0][1])); ctx.lineTo(X(lay.wall[1][0]), Y(lay.wall[1][1])); ctx.stroke(); ctx.strokeStyle = '#33332f'; ctx.lineWidth = 0.9; ctx.stroke() }
        for (const u of lay.units) {
          const a = addressOf(u.key), t = a.known ? a.no : '?'
          const w = Math.max(15, ctx.measureText(t).width + 7), x = X(u.c[0]), y = Y(u.c[1])
          if (!a.known && !mine) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(t, x, y + 0.5); continue }
          ctx.fillStyle = mine ? '#7a1f2b' : '#fff'; ctx.strokeStyle = mine ? '#fff' : '#33332f'; ctx.lineWidth = mine ? 2 : 0.9
          ctx.beginPath(); ctx.roundRect(x - w / 2, y - 7.5, w, 15, 7.5); ctx.fill(); ctx.stroke()
          ctx.fillStyle = mine ? '#fff' : '#1d1d1b'; ctx.fillText(t, x, y + 0.8)
        }
      }
      ctx.restore()
    }
    render(b)
    let raf = 0, last = performance.now(), t = 0
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      ctx.drawImage(base, 0, 0, size, size)
      draw?.({ ctx, X, Y, s, size }, t, dt)
      numbers()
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
  }, [half, cx, cy, scenario, animate, home, zones, addr, book, altOn, altPick, ...deps])
  // on a narrow screen the plan can be enlarged and dragged, so the house numbers are readable
  return (
    <div className={'mapbox' + (zoom ? ' zoom' : '')}>
      <div className="mapscroll" ref={el => { if (el && zoom) { el.scrollLeft = -(el.scrollWidth - el.clientWidth) / 2; el.scrollTop = (el.scrollHeight - el.clientHeight) / 2 } }}>
        <canvas ref={ref} className="map" style={{ cursor: onPick || onPoint ? 'pointer' : undefined }} />
      </div>
      <button className="press mapzoom" onClick={() => setZoom(z => !z)} aria-pressed={zoom}>{zoom ? 'הקטנה' : 'הגדלה'}</button>
    </div>
  )
}
