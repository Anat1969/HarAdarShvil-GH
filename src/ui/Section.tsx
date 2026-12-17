import { useMemo } from 'react'
import type { Pt } from '../lib/site'
import { cut } from '../lib/section'
import type { Scenario } from '../lib/shadow'

interface Props { a: Pt; b: Pt; scenario?: Scenario | 'existing'; height?: number; sunAlt?: number | null; eye?: { s: number; z: number } | null; labels?: { left?: string; right?: string }; animate?: boolean; className?: string; dims?: boolean }

/** A true-scale vertical cut through the model: existing ground, existing houses, proposed buildings */
export default function Section({ a, b, scenario = 'appendix', height = 300, sunAlt = null, eye = null, labels, animate = false, className, dims = false }: Props) {
  const d = useMemo(() => cut(a, b, scenario), [a[0], a[1], b[0], b[1], scenario])
  const W = 1000, pad = 34
  const sx = (W - 2 * pad) / d.len
  const H = Math.max(height, (d.zmax - d.zmin) * sx + 40)
  const X = (s: number) => pad + s * sx, Y = (z: number) => H - 22 - (z - d.zmin) * sx
  const gpath = `M${X(0)},${H} ` + d.ground.map((z, s) => `L${X(s).toFixed(1)},${Y(z).toFixed(1)}`).join(' ') + ` L${X(d.len)},${H} Z`
  const levels: number[] = []
  for (let z = Math.ceil(d.zmin / 10) * 10; z < d.zmax; z += 10) levels.push(z)
  const newTop = Math.max(0, ...d.boxes.filter(x => x.kind === 'new').map(x => x.z1))
  const firstNew = d.boxes.filter(x => x.kind === 'new').sort((p, q) => p.s0 - q.s0)[0]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="חתך בקנה מידה אמיתי דרך המתחם והבתים הקיימים" style={{ width: '100%', height: 'auto', display: 'block' }}>
      {levels.map(z => (
        <g key={z}><line x1={pad} x2={W - pad} y1={Y(z)} y2={Y(z)} stroke="#e4e2da" strokeWidth="1" /><text x={W - pad + 4} y={Y(z) + 4} fontSize="11" fill="#8a8a82" fontFamily="Chivo" direction="ltr">+{z}</text></g>
      ))}
      {sunAlt != null && eye && (
        <g className="sunpath-g">
          <line x1={X(eye.s)} y1={Y(eye.z)} x2={X(eye.s) + 900 * Math.cos(sunAlt)} y2={Y(eye.z) - 900 * Math.sin(sunAlt)} stroke="#e2a400" strokeWidth="1.6" strokeDasharray="7 5" />
          <circle cx={X(eye.s)} cy={Y(eye.z)} r="4" fill="#7a1f2b" />
        </g>
      )}
      {d.boxes.filter(x => x.kind !== 'old').map((x, i) => (
        <rect key={'n' + i} className={animate ? 'grow-b' : undefined} style={animate ? { animationDelay: `${0.5 + i * 0.07}s` } : undefined}
          x={X(x.s0)} y={Y(x.z1)} width={(x.s1 - x.s0) * sx} height={Math.max(0, x.z1 - x.z0) * sx} fill={x.kind === 'new' ? '#7a1f2b' : '#c9a24a'} opacity={x.kind === 'new' ? 0.92 : 0.9} stroke="#fff" strokeWidth="0.6" />
      ))}
      {d.boxes.filter(x => x.kind === 'old').map((x, i) => (
        <g key={'o' + i}>
          <rect x={X(x.s0)} y={Y(x.z1 - 2)} width={(x.s1 - x.s0) * sx} height={Math.max(0, x.z1 - 2 - x.z0) * sx} fill="#33332f" />
          <path d={`M${X(x.s0) - 2},${Y(x.z1 - 2)} L${X((x.s0 + x.s1) / 2)},${Y(x.z1)} L${X(x.s1) + 2},${Y(x.z1 - 2)} Z`} fill="#33332f" />
        </g>
      ))}
      <path d={gpath} fill="#d9d5c7" stroke="#55554f" strokeWidth="1.4" />
      {!dims && firstNew && newTop > 0 && (
        <g fontFamily="Chivo" fontSize="12" fill="#7a1f2b">
          <line x1={X(firstNew.s0) - 10} x2={X(firstNew.s0) - 10} y1={Y(newTop)} y2={Y(d.ground[firstNew.s0])} stroke="#7a1f2b" strokeWidth="1.2" />
          <text x={X(firstNew.s0) - 14} y={(Y(newTop) + Y(d.ground[firstNew.s0])) / 2} textAnchor="end" direction="ltr">{(newTop - d.ground[firstNew.s0]).toFixed(0)} m</text>
        </g>
      )}
      {dims && d.edges.map((e, i) => {
        // nearest existing house outside the boundary and nearest proposed building inside it, on either side of this crossing
        const olds = d.boxes.filter(x => x.kind === 'old'), news = d.boxes.filter(x => x.kind !== 'old' && x.z1 - x.z0 > 2.5)
        const left = (arr: typeof olds) => arr.filter(x => x.s1 <= e + 1.5).sort((p, q) => q.s1 - p.s1)[0]
        const right = (arr: typeof olds) => arr.filter(x => x.s0 >= e - 1.5).sort((p, q) => p.s0 - q.s0)[0]
        const oL = left(olds), nR = right(news), nL = left(news), oR = right(olds)
        const pair = oL && nR && (!nL || nL.s1 < oL.s1) ? { o: oL, n: nR, os: oL.s1, ns: nR.s0 } : oR && nL ? { o: oR, n: nL, os: oR.s0, ns: nL.s1 } : null
        const yD = 34 + (i % 2) * 16
        const dim = (s0: number, s1: number, y: number, col: string) => Math.abs(s1 - s0) < 0.8 ? null : (
          <g stroke={col} fill={col} fontFamily="Chivo" fontSize="12.5">
            <line x1={X(s0)} x2={X(s1)} y1={y} y2={y} strokeWidth="1.2" />
            <line x1={X(s0)} x2={X(s0)} y1={y - 4} y2={y + 4} strokeWidth="1.2" /><line x1={X(s1)} x2={X(s1)} y1={y - 4} y2={y + 4} strokeWidth="1.2" />
            <text x={(X(s0) + X(s1)) / 2} y={y - 5} textAnchor="middle" stroke="none" direction="ltr" style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{Math.abs(s1 - s0).toFixed(1)} m</text>
          </g>)
        const topNew = pair ? Math.max(...news.filter(x => Math.abs(x.s0 - pair.n.s0) < 45).map(x => x.z1)) : 0
        return (
          <g key={'e' + i}>
            <line x1={X(e)} x2={X(e)} y1={22} y2={H - 22} stroke="#1c6fd6" strokeWidth="1.6" strokeDasharray="6 4" />
            <text x={X(e)} y={16} fontSize="12" fill="#1c6fd6" textAnchor="middle">גבול התוכנית</text>
            {pair && <>
              {dim(pair.os, e, yD, '#33332f')}
              {dim(e, pair.ns, yD, '#7a1f2b')}
              <line x1={X(pair.os)} x2={X(pair.os)} y1={yD} y2={Y(pair.o.z1 - 2)} stroke="#33332f" strokeWidth="0.6" strokeDasharray="2 3" />
              <line x1={X(pair.ns)} x2={X(pair.ns)} y1={yD} y2={Y(pair.n.z1)} stroke="#7a1f2b" strokeWidth="0.6" strokeDasharray="2 3" />
              <g fontFamily="Chivo" fontSize="12" direction="ltr">
                <text x={X((pair.o.s0 + pair.o.s1) / 2)} y={Y(pair.o.z1) - 6} textAnchor="middle" fill="#33332f">+{pair.o.z1.toFixed(1)}</text>
                <text x={X(pair.ns) + (pair.ns > e ? 6 : -6)} y={Y(topNew) - 6} textAnchor={pair.ns > e ? 'start' : 'end'} fill="#7a1f2b">+{topNew.toFixed(1)}</text>
              </g>
              <line x1={X(pair.os)} x2={X(pair.ns)} y1={Y(topNew)} y2={Y(topNew)} stroke="#7a1f2b" strokeWidth="0.6" strokeDasharray="2 3" />
              <line x1={X(pair.os)} x2={X(pair.os)} y1={Y(topNew)} y2={Y(pair.o.z1)} stroke="#7a1f2b" strokeWidth="1.2" />
              <text x={X(pair.os) + (pair.ns > e ? -6 : 6)} y={(Y(topNew) + Y(pair.o.z1)) / 2 + 4} textAnchor={pair.ns > e ? 'end' : 'start'} fontFamily="Chivo" fontSize="12.5" fill="#7a1f2b" direction="ltr">Δ {(topNew - pair.o.z1).toFixed(1)} m</text>
            </>}
          </g>)
      })}
      {labels?.left && <text x={pad} y={14} fontSize="13" fill="#55554f" textAnchor="end">{labels.left}</text>}
      {labels?.right && <text x={W - pad} y={14} fontSize="13" fill="#55554f" textAnchor="start">{labels.right}</text>}
      <g fontFamily="Chivo" fontSize="11" fill="#8a8a82"><line x1={pad} x2={pad + 20 * sx} y1={H - 8} y2={H - 8} stroke="#55554f" strokeWidth="2" /><text x={pad + 20 * sx + 5} y={H - 4} direction="ltr">20 m</text></g>
    </svg>
  )
}
