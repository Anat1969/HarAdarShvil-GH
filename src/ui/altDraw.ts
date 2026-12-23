import { altRaw } from '../lib/alt'
import type { Pt } from '../lib/site'

/** the layers of the alternative layout: the legend, the switch of each layer and its colour */
export const ALT_LAYERS: { id: string; name: string; color: string }[] = [
  { id: 'homes', name: 'מבני מגורים', color: '#2f4f4a' },
  { id: 'road', name: 'רחוב ומקומות חניה', color: '#8d9a9a' },
  { id: 'paths', name: 'שבילי הולכי רגל', color: '#e9dcb4' },
  { id: 'community', name: 'מבנה קהילה וגינה ציבורית', color: '#c9577f' },
  { id: 'tennis', name: 'מגרש טניס', color: '#4f82a3' },
  { id: 'park', name: 'פארק ורצועות נטיעות', color: '#b9d79a' },
]

/** draws the alternative on a plan: used by the 2D map and by the ground of the 3D model, so both show the same drawing */
export function drawAlt(c: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, s: number, on: Record<string, boolean>, labels = true, pick: string | null = null) {
  const P = (rings: Pt[][]) => { c.beginPath(); for (const p of rings) { p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1])))); c.closePath() } }
  if (on.park) { c.fillStyle = 'rgba(185,215,154,.75)'; P([altRaw.boundary]); c.fill() }
  if (on.paths) { c.fillStyle = '#f3ead0'; P(altRaw.paths); c.fill('evenodd') }
  if (on.road) {
    c.fillStyle = '#e4e1d6'; P(altRaw.walk); c.fill()
    c.fillStyle = '#8d9a9a'; P(altRaw.road); c.fill()
    c.fillStyle = '#d5d8d2'; c.strokeStyle = '#6f7b7b'; c.lineWidth = 0.6
    for (const sp of altRaw.spots) { P([sp]); c.fill(); c.stroke() }
  }
  if (on.community) {
    c.fillStyle = 'rgba(240,190,205,.85)'; P([altRaw.community.zone]); c.fill()
    c.fillStyle = '#c9577f'; P([altRaw.community.building]); c.fill()
  }
  if (on.tennis) {
    c.fillStyle = '#74a898'; P([altRaw.tennis.area]); c.fill()
    c.fillStyle = '#4f82a3'; P([altRaw.tennis.court]); c.fill()
  }
  if (on.homes) for (const b of altRaw.buildings) {
    const hit = pick === b.cluster
    c.fillStyle = hit ? '#7a1f2b' : '#fdfcf6'; c.strokeStyle = hit ? '#7a1f2b' : '#2f4f4a'; c.lineWidth = Math.max(1, 0.45 * s)
    P([b.p]); c.fill(); c.stroke()
  }
  if (labels && on.homes) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${Math.max(10, 3.1 * s)}px Chivo`
    for (const [k, q] of Object.entries(altRaw.labels)) {
      const r = Math.max(9, 3.4 * s)
      c.fillStyle = pick === k ? '#7a1f2b' : k[0] === 'R' ? '#1d3134' : '#0f5c4d'; c.beginPath(); c.arc(X(q[0]), Y(q[1]), r, 0, 7); c.fill()
      c.fillStyle = '#fff'; c.fillText(k, X(q[0]), Y(q[1]) + 0.5)
    }
    if (on.community) { const q = altRaw.community.building; const cx = q.reduce((a, p) => a + p[0], 0) / q.length, cy = q.reduce((a, p) => a + p[1], 0) / q.length; c.fillStyle = '#fff'; c.fillText('C', X(cx), Y(cy)) }
    c.textBaseline = 'alphabetic'
  }
}
