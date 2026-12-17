import { useEffect, useMemo, useRef, useState } from 'react'
import { loadClimate, solveFlow, sampleFlow, flowStats, prevailing, strongSector, SPEED_BINS, SEASONS, DIR16, FLOW_HALF, type Climate, type Rose, type Flow } from '../lib/wind'
import type { Scenario } from '../lib/shadow'
import MapCanvas from '../ui/MapCanvas'
import { MONTHS } from '../lib/sun'

const BIN_COL = ['#d9d5c7', '#b9c9d6', '#7fa3bf', '#3f6f96', '#7a1f2b']
const BIN_LAB = ['עד 1.5', '1.5 עד 3', '3 עד 5', '5 עד 8', 'מעל 8']

function RoseChart({ r, pick, onPick }: { r: Rose; pick: number; onPick: (k: number) => void }) {
  const R = 118, c = 150
  const max = Math.max(...r.dirs.map(d => d.reduce((a, b) => a + b, 0))) / r.n || 0.1
  return (
    <svg viewBox="0 0 300 300" style={{ width: '100%', maxWidth: 340, display: 'block', margin: '0 auto' }} role="img" aria-label="שושנת רוחות">
      {[0.25, 0.5, 0.75, 1].map(f => <circle key={f} cx={c} cy={c} r={R * f} fill="none" stroke="#e4e2da" />)}
      {r.dirs.map((d, k) => {
        const a0 = ((k * 22.5 - 9) * Math.PI) / 180, a1 = ((k * 22.5 + 9) * Math.PI) / 180
        let acc = 0
        const wedges = d.map((n, b) => {
          const r0 = (acc / r.n / max) * R; acc += n; const r1 = (acc / r.n / max) * R
          const P = (rr: number, a: number) => `${(c + rr * Math.sin(a)).toFixed(1)},${(c - rr * Math.cos(a)).toFixed(1)}`
          return <path key={b} d={`M${P(r0, a0)} L${P(r1, a0)} A${r1},${r1} 0 0 1 ${P(r1, a1)} L${P(r0, a1)} A${r0},${r0} 0 0 0 ${P(r0, a0)} Z`} fill={BIN_COL[b]} />
        })
        const a = (k * 22.5 * Math.PI) / 180
        return <g key={k} onClick={() => onPick(k)} style={{ cursor: 'pointer' }} opacity={pick === k ? 1 : 0.82}>
          <path d={`M${c},${c} L${c + (R + 6) * Math.sin(a0)},${c - (R + 6) * Math.cos(a0)} A${R + 6},${R + 6} 0 0 1 ${c + (R + 6) * Math.sin(a1)},${c - (R + 6) * Math.cos(a1)} Z`} fill={pick === k ? '#f6e7b0' : 'transparent'} />
          {wedges}
          {k % 4 === 0 && <text x={c + (R + 20) * Math.sin(a)} y={c - (R + 20) * Math.cos(a) + 4} fontSize="12" textAnchor="middle" fill="#55554f">{['צפון', 'מזרח', 'דרום', 'מערב'][k / 4]}</text>}
        </g>
      })}
      <text x={c + R * 1 + 2} y={c + 12} fontSize="10" fill="#8a8a82" fontFamily="Chivo" direction="ltr">{(max * 100).toFixed(0)}%</text>
    </svg>
  )
}

export default function Wind() {
  const [cl, setCl] = useState<Climate | null>(null)
  const [err, setErr] = useState('')
  const [season, setSeason] = useState(-1)
  const [dir, setDir] = useState(12)
  const [touched, setTouched] = useState(false)
  const [scn, setScn] = useState<Scenario | 'existing'>('appendix')
  useEffect(() => { loadClimate().then(setCl).catch(e => setErr(String(e.message ?? e))) }, [])
  const rose = cl ? (season < 0 ? cl.year : cl.seasons[season]) : null
  const prev = rose ? prevailing(rose) : null
  const strong = rose ? strongSector(rose) : null
  useEffect(() => { if (prev && !touched) setDir(prev.k) }, [prev?.k, touched])
  const before = useMemo(() => solveFlow('existing', dir * 22.5), [dir])
  const after = useMemo(() => solveFlow(scn === 'existing' ? 'appendix' : scn, dir * 22.5), [dir, scn])
  const flow: Flow = scn === 'existing' ? before : after
  const st = useMemo(() => flowStats(before, after), [before, after])
  const parts = useRef<{ x: number; y: number; life: number }[]>([])
  const share = rose ? rose.dirs[dir].reduce((a, b) => a + b, 0) / rose.n : null
  return (
    <main className="page stack rise">
      <div>
        <div className="kicker">רוח · מטרת הדף: מאיפה נושבת הרוח, ומה הבניינים עושים לה</div>
        <h1>{prev ? <>הרוח באה בעיקר מ<mark>{DIR16[prev.k]}</mark>, והמסמך הסביבתי לא בדק מה יקרה לה בין הבניינים</> : <>המסמך הסביבתי מציג מהירות רוח בגובה 100 מטר, ולא בודק מה קורה בגובה הולך הרגל</>}</h1>
      </div>
      <p className="lead">במסמך הסביבתי מופיע ממוצע של <b className="num">6.26</b> מטר לשנייה בגובה <b>100 מטר</b>, נתון שנועד לטורבינות. אין בו שושנת רוחות לאתר, ואין בדיקה של האצת רוח במעברים בין בניינים של 5 עד 7 קומות על קו רכס.</p>
      <div className="golden">
        <div className="card stack">
          <div className="row"><h3 className="grow">שושנת הרוחות של האתר</h3><span className="tag fact">נתוני ERA5</span></div>
          <div className="chips"><button className="chip" aria-pressed={season < 0} onClick={() => setSeason(-1)}>כל השנה</button>{SEASONS.map((s, i) => <button key={s} className="chip" aria-pressed={season === i} onClick={() => setSeason(i)}>{s}</button>)}</div>
          {rose ? <>
            <RoseChart r={rose} pick={dir} onPick={k => { setDir(k); setTouched(true) }} />
            <div className="legend">מטר לשנייה: {BIN_LAB.map((l, i) => <span key={l}><i style={{ background: BIN_COL[i] }} />{l}</span>)}</div>
            <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
              <div className="stat"><span className="v">{rose.mean.toFixed(1)}</span><div className="t">מטר לשנייה בממוצע, בגובה 10 מטר</div></div>
              <div className="stat"><span className="v">{(prev!.share * 100).toFixed(0)}%</span><div className="t">מהשעות מ{DIR16[prev!.k]}</div></div>
              <div className="stat"><span className="v">{rose.p95.toFixed(1)}</span><div className="t">מטר לשנייה ב-5% השעות החזקות</div></div>
            </div>
            {strong && strong.hours > 0 && <p className="small">הרוחות החזקות, מעל 8 מטר לשנייה, באות בעיקר מ<b>{DIR16[strong.k]}</b>.</p>}
            <svg viewBox="0 0 360 90" style={{ width: '100%' }} role="img" aria-label="מהירות רוח ממוצעת לפי חודש">
              {cl!.byMonth.map((v, i) => <g key={i} transform={`translate(${12 + i * 28.5},0)`}><rect x="0" y={66 - v * 11} width="20" height={v * 11} fill="#7fa3bf" /><text x="10" y={62 - v * 11} fontSize="9.5" textAnchor="middle" fontFamily="Chivo" fill="#33332f">{v.toFixed(1)}</text><text x="10" y="80" fontSize="9" textAnchor="middle" fill="#55554f">{MONTHS[i].slice(0, 3)}</text></g>)}
            </svg>
            <p className="small">מקור: מודל האקלים ERA5 דרך Open-Meteo, כל שעה בשנים {cl!.from.slice(0, 4)} עד {cl!.to.slice(0, 4)}, <span className="num">{rose.n.toLocaleString('he-IL')}</span> שעות. תא המודל גדול מהיישוב, ולכן זו רוח אזורית ולא מדידה באתר.</p>
          </> : err ? <div className="note">נתוני הרוח לא נטענו כרגע ({err}). מפת הזרימה שלצד עובדת גם בלעדיהם: בוחרים כיוון ידנית.</div> : <p className="small">טוען שלוש שנים של נתוני רוח...</p>}
          {!rose && <div className="chips">{[0, 2, 4, 6, 8, 10, 12, 14].map(k => <button key={k} className="chip" aria-pressed={dir === k} onClick={() => { setDir(k); setTouched(true) }}>{DIR16[k]}</button>)}</div>}
        </div>
        <div className="stack">
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={scn === 'existing'} onClick={() => setScn('existing')}>היום</button><button className="chip" aria-pressed={scn === 'appendix'} onClick={() => setScn('appendix')}>לפי נספח הבינוי</button><button className="chip" aria-pressed={scn === 'envelope'} onClick={() => setScn('envelope')}>לפי המעטפת</button></div>
            <span className="tag assumed">המחשה</span>
          </div>
          <MapCanvas scenario={scn} animate zones={false} half={FLOW_HALF} deps={[flow]} draw={({ ctx, X, Y, s }, _t, dt) => {
            const f = flow, n = f.n
            ctx.globalAlpha = 0.55
            for (let j = 1; j < n - 1; j += 1) for (let i = 1; i < n - 1; i += 1) {
              const k = j * n + i
              if (f.solid[k]) continue
              const r0 = scn === 'existing' ? 1 : f.ratio[k] / Math.max(0.15, before.ratio[k])
              const col = r0 > 1.2 ? `rgba(179,38,30,${Math.min(0.75, (r0 - 1.1) * 1.4)})` : r0 < 0.7 ? `rgba(63,111,150,${Math.min(0.6, (1 - r0) * 0.8)})` : ''
              if (!col) continue
              ctx.fillStyle = col
              ctx.fillRect(X(-f.half + (i - 0.5) * f.cell), Y(-f.half + (j + 0.5) * f.cell), f.cell * s + 0.6, f.cell * s + 0.6)
            }
            ctx.globalAlpha = 1
            const P = parts.current
            while (P.length < 520) P.push({ x: (Math.random() * 2 - 1) * f.half, y: (Math.random() * 2 - 1) * f.half, life: Math.random() * 4 })
            ctx.strokeStyle = 'rgba(28,28,26,.55)'; ctx.lineWidth = 1.2
            for (const p of P) {
              const [u, v, r] = sampleFlow(f, p.x, p.y)
              const nx = p.x + u * 26 * dt, ny = p.y + v * 26 * dt
              ctx.globalAlpha = Math.min(1, 0.25 + r * 0.6)
              ctx.beginPath(); ctx.moveTo(X(p.x - u * 3.2), Y(p.y - v * 3.2)); ctx.lineTo(X(nx), Y(ny)); ctx.stroke()
              p.x = nx; p.y = ny; p.life -= dt
              if (p.life < 0 || Math.abs(p.x) > f.half || Math.abs(p.y) > f.half || r < 0.02) { p.x = (Math.random() * 2 - 1) * f.half; p.y = (Math.random() * 2 - 1) * f.half; p.life = 2 + Math.random() * 4 }
            }
            ctx.globalAlpha = 1
          }} />
          <div className="legend"><span><i style={{ background: 'rgba(179,38,30,.7)' }} />הרוח מואצת ביותר מ-20% לעומת היום</span><span><i style={{ background: 'rgba(63,111,150,.6)' }} />הרוח נחלשת ביותר מ-30%</span></div>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{(st.faster * 100).toFixed(0)}%</span><div className="t">מהשטח הפתוח: רוח מואצת</div></div>
            <div className="stat"><span className="v">{(st.calmer * 100).toFixed(0)}%</span><div className="t">מהשטח הפתוח: צל רוח</div></div>
            <div className="stat"><span className="v">×{st.maxRatio.toFixed(1)}</span><div className="t">ההאצה הגבוהה, יחסית לרוח החופשית</div></div>
          </div>
          <p className="small">רוח מ<b>{DIR16[dir]}</b>{share != null && <>, <span className="num">{(share * 100).toFixed(0)}%</span> מהשעות</>}. לחיצה על גזרה בשושנה מחליפה כיוון.</p>
          <div className="note"><b>זו המחשה ולא חוות דעת.</b> המודל פותר זרימה דו ממדית סביב טביעות הבניינים ומוסיף צל רוח מאחוריהם. הוא לא מחשב מערבולות, רוח יורדת מחזית גבוהה או השפעת טופוגרפיה. הוא כן מראה <b>איפה צפויים מעברים צרים וצל רוח</b>, ולמה נדרשת בדיקת רוחות מוסמכת לפני אישור.</div>
        </div>
      </div>
    </main>
  )
}
