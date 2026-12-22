import type { KeyboardEvent, PointerEvent } from 'react'
import { DIR16 } from '../lib/wind'

/** Clock for the hour of the day: noon at the top, midnight at the bottom, the lit arc is the daylight. Click or drag to set the hour. */
export function SunDial({ hour, rise, set, onPick }: { hour: number; rise: number; set: number; onPick: (h: number) => void }) {
  const C = 52, R = 40
  const ang = (h: number) => ((h - 12) / 24) * 2 * Math.PI
  const pt = (h: number, r = R) => [C + r * Math.sin(ang(h)), C - r * Math.cos(ang(h))]
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2)
    let h = 12 + (Math.atan2(x, -y) / (2 * Math.PI)) * 24; h = ((h % 24) + 24) % 24
    onPick(Math.round(Math.min(20, Math.max(4.5, h)) * 4) / 4)
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onPick(Math.max(4.5, hour - 0.25)); if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onPick(Math.min(20, hour + 0.25)) }
  const [sx, sy] = pt(rise), [ex, ey] = pt(set), [hx, hy] = pt(hour), [hx2, hy2] = pt(hour, 26)
  const large = set - rise > 12 ? 1 : 0
  return (
    <svg className="dial" viewBox="0 0 104 104" role="slider" tabIndex={0} aria-label="שעה ביום" aria-valuemin={4.5} aria-valuemax={20} aria-valuenow={hour}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pick(e) }} onPointerMove={e => { if (e.buttons) pick(e) }} onKeyDown={key}>
      <circle cx={C} cy={C} r={R + 5} className="dial-face" />
      <path d={`M${sx} ${sy} A${R} ${R} 0 ${large} 1 ${ex} ${ey}`} className="dial-day" />
      {[0, 3, 6, 9, 12, 15, 18, 21].map(h => { const [a, b] = pt(h, R + 5), [c, d] = pt(h, R - 4); return <line key={h} x1={a} y1={b} x2={c} y2={d} className="dial-tick" /> })}
      {[6, 12, 18].map(h => { const [a, b] = pt(h, R - 12); return <text key={h} x={a} y={b + 3} textAnchor="middle" className="dial-n">{h}</text> })}
      <line x1={C} y1={C} x2={hx2} y2={hy2} className="dial-hand" />
      <circle cx={hx} cy={hy} r="6.5" className="dial-sun" />
      <circle cx={C} cy={C} r="2.5" className="dial-hub" />
    </svg>
  )
}

/** Compass rose for the wind: each petal is a direction the wind comes from. */
export function WindRose({ from, onPick }: { from: number; onPick: (deg: number) => void }) {
  const C = 52
  const petal = (deg: number) => {
    const a = (deg * Math.PI) / 180, L = 40, W = 11
    const p = (r: number, off: number) => [C + r * Math.sin(a + off), C - r * Math.cos(a + off)]
    const [tx, ty] = p(L, 0), [lx, ly] = p(W, -1.05), [rx, ry] = p(W, 1.05)
    return `M${C} ${C} L${lx} ${ly} L${tx} ${ty} L${rx} ${ry} Z`
  }
  return (
    <svg className="dial" viewBox="0 0 104 104" role="group" aria-label="כיוון הרוח">
      <circle cx={C} cy={C} r="47" className="dial-face" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map(d => (
        <path key={d} d={petal(d)} className={'rose-petal' + (from === d ? ' on' : '')} role="button" tabIndex={0} aria-pressed={from === d} aria-label={'רוח מ' + DIR16[d / 22.5]}
          onClick={() => onPick(d)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d) } }}><title>{'מ' + DIR16[d / 22.5]}</title></path>
      ))}
      <text x={C} y="8.5" textAnchor="middle" className="dial-n">צ</text>
    </svg>
  )
}

/** A small 24-hour clock for a time-lapse: midnight at the top, the busy hours marked on the rim. Click or drag to jump to an hour. */
export function DayClock({ hour, marks = [], onPick, size = 84 }: { hour: number; marks?: [number, number][]; onPick?: (h: number) => void; size?: number }) {
  const C = 52, R = 42
  const ang = (h: number) => (h / 24) * 2 * Math.PI
  const pt = (h: number, r = R) => [C + r * Math.sin(ang(h)), C - r * Math.cos(ang(h))]
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    if (!onPick) return
    const b = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2)
    onPick(Math.round(((((Math.atan2(x, -y) / (2 * Math.PI)) * 24) % 24 + 24) % 24) * 4) / 4)
  }
  const [hx, hy] = pt(hour, 30)
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60)
  return (
    <svg className="dial dayclock" style={{ width: size, height: size }} viewBox="0 0 104 104" role="img" aria-label={`השעה בהמחשה ${hh}:${String(mm).padStart(2, '0')}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pick(e) }} onPointerMove={e => { if (e.buttons) pick(e) }}>
      <circle cx={C} cy={C} r={R + 6} className="dial-face" />
      {marks.map(([a, b]) => { const [x0, y0] = pt(a), [x1, y1] = pt(b); return <path key={a} d={`M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}`} className="dial-peak" /> })}
      {[0, 3, 6, 9, 12, 15, 18, 21].map(h => { const [a, b] = pt(h, R + 6), [c, d] = pt(h, R - 2); return <line key={h} x1={a} y1={b} x2={c} y2={d} className="dial-tick" /> })}
      {[0, 6, 12, 18].map(h => { const [a, b] = pt(h, R - 11); return <text key={h} x={a} y={b + 3.5} textAnchor="middle" className="dial-n">{h === 0 ? 24 : h}</text> })}
      <line x1={C} y1={C} x2={hx} y2={hy} className="dial-hand" /><circle cx={C} cy={C} r="2.5" className="dial-hub" />
      <text x={C} y={C + 21} textAnchor="middle" className="dial-time">{hh}:{String(mm).padStart(2, '0')}</text>
    </svg>
  )
}
