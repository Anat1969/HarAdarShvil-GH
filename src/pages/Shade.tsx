import { useEffect, useMemo, useRef, useState } from 'react'
import { analyse, yearFor, DATES, type Scenario, type HouseResult } from '../lib/shadow'
import { site, centroid, sideOf, apartments, houseNo, type Pt } from '../lib/site'
import { useHome } from '../lib/home'
import { MONTHS, hm, sunAt, israelTime } from '../lib/sun'
import { HouseName, AddressBox, houseText } from '../ui/House'
import { useAddresses } from '../lib/address'
import MapCanvas from '../ui/MapCanvas'
import Section from '../ui/Section'

/** the legend: hours of winter sun taken. One list drives the map colours, the legend buttons and the highlight in the table. */
const BANDS: [string, string][] = [['#8f8c82', 'אין'], ['#e7b36a', 'עד שעה'], ['#de7b3a', '1 עד 2'], ['#c8452b', '2 עד 3'], ['#8e1420', 'מעל 3']]
const bandOf = (h: number) => (h <= 0.05 ? 0 : h < 1 ? 1 : h < 2 ? 2 : h < 3 ? 3 : 4)
const heat = (h: number) => BANDS[bandOf(h)][0]
type Key = 'num' | 'dist' | 'winter' | 'equinox' | 'summer' | 'from'
const VAL: Record<Exclude<Key, 'num'>, (r: HouseResult) => number> = { dist: r => r.n.dist, winter: r => r.winter.lost, equinox: r => r.equinox.lost, summer: r => r.summer.lost, from: r => r.winter.firstLost ?? 99 }

export default function Shade() {
  const [scn, setScn] = useState<Scenario>('appendix')
  const [roof, setRoof] = useState(false)
  const [home, setHome] = useHome()
  useAddresses()
  const [band, setBand] = useState<number | null>(null)
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'winter', dir: -1 })
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const height = roof ? 7.5 : 2
  const res = useMemo(() => analyse(scn, height), [scn, height])
  const sel: HouseResult | undefined = (home && res.find(r => r.n.id === home.id)) || res[0]
  const year = useMemo(() => (sel ? yearFor(sel.n, scn, height) : []), [sel?.n.id, scn, height])
  const hit1 = res.filter(r => r.winter.lost >= 1).length, hit2 = res.filter(r => r.winter.lost >= 2).length
  const totalWinter = res.reduce((s, r) => s + r.winter.lost, 0)
  const max = Math.max(0.5, ...res.map(r => r.winter.lost))
  // a house keeps the one number it carries on every page; only houses that lose sun are labelled on the map
  const num = useMemo(() => new Map(res.filter(r => r.score > 0.05 && houseNo(r.n.id)).map(r => [r.n.id, houseNo(r.n.id)])), [res])
  const inBand = (r: HouseResult) => band == null || bandOf(r.winter.lost) === band
  const rows = useMemo(() => {
    const list = res.filter(r => (band === 0 ? bandOf(r.winter.lost) === 0 : r.score > 0.05 || r.n.id === home?.id))
    const v = (r: HouseResult) => (sort.k === 'num' ? num.get(r.n.id) ?? 999 : VAL[sort.k](r))
    return [...list].sort((a, b) => (band != null ? Number(inBand(b)) - Number(inBand(a)) : 0) || (v(a) - v(b)) * sort.dir)
  }, [res, band, sort, num, home?.id])
  const counts = BANDS.map((_, i) => res.filter(r => bandOf(r.winter.lost) === i).length)
  // a click on the map brings the row of that house into view and marks it
  const pick = (id: string) => { setHome(id); setFocus(f => ({ id, n: (f?.n ?? 0) + 1 })) }
  useEffect(() => {
    if (!focus) return
    const el = box.current?.querySelector<HTMLElement>(`tr[data-id="${focus.id}"]`); if (!el) return
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash')
  }, [focus, rows])
  useEffect(() => { if (band != null) box.current?.scrollTo({ top: 0 }) }, [band])
  const th = (k: Key, l: string) => (
    <th key={k} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : k === 'num' || k === 'dist' || k === 'from' ? 1 : -1 }))} title="מיון לפי העמודה">{l}<span className="arr" data-on={sort.k === k}>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '▲▼'}</span></button>
    </th>)
  const target: Pt | null = useMemo(() => {
    if (!sel) return null
    let best: Pt = [0, 0], bd = 1e9
    for (const b of apartments) { const c = centroid(b.p); const d = Math.hypot(c[0] - sel.n.c[0], c[1] - sel.n.c[1]); if (d < bd) { bd = d; best = c } }
    return best
  }, [sel?.n.id])
  const tHour = sel?.winter.firstLost != null ? (sel.winter.firstLost + (sel.winter.lastLost ?? sel.winter.firstLost)) / 2 : 12
  const sunMid = sunAt(israelTime(12, 21, tHour))
  // elevation angle of the sun as seen along the cut toward the building
  const cutAlt = useMemo(() => {
    if (!sel || !target) return null
    const dx = target[0] - sel.n.c[0], dy = target[1] - sel.n.c[1], l = Math.hypot(dx, dy)
    const along = (sunMid.dir[0] * dx + sunMid.dir[1] * dy) / l
    return along > 0.05 ? Math.atan2(sunMid.dir[2], along) : null
  }, [sel?.n.id, tHour])
  const far: Pt | null = sel && target ? [target[0] + (target[0] - sel.n.c[0]) * 0.35, target[1] + (target[1] - sel.n.c[1]) * 0.35] : null
  const start: Pt | null = sel && target ? [sel.n.c[0] - (target[0] - sel.n.c[0]) * 0.12, sel.n.c[1] - (target[1] - sel.n.c[1]) * 0.12] : null
  const s0 = sel && start ? Math.hypot(sel.n.c[0] - start[0], sel.n.c[1] - start[1]) : 0
  return (
    <main className="page stack rise">
      <div className="row">
        <div className="grow">
          <div className="kicker">צל · מטרת הדף: כמה שמש מאבד כל בית</div>
          <h1><mark>{hit1} בתים</mark> מאבדים שעה ומעלה של שמש ביום הקצר בשנה</h1>
        </div>
      </div>
      <p className="lead">במסמכי התוכנית אין ניתוח הצללה. כאן הוא מחושב: לכל בית, בכל רבע שעה, נבדק אם קרן השמש אל החלון נחסמת על ידי הבינוי המוצע. צל שהגבעה עצמה מטילה כבר היום <b>לא נספר</b>.</p>
      <div className="row">
        <div className="chips"><button className="chip" aria-pressed={scn === 'appendix'} onClick={() => setScn('appendix')}>לפי נספח הבינוי</button><button className="chip" aria-pressed={scn === 'envelope'} onClick={() => setScn('envelope')}>לפי המעטפת המחייבת</button></div>
        <div className="chips"><button className="chip" aria-pressed={!roof} onClick={() => setRoof(false)}>בגובה חלון, 2 מטר</button><button className="chip" aria-pressed={roof} onClick={() => setRoof(true)}>בגובה הגג, לדוד שמש ולפאנלים</button></div>
        <span className="tag computed">חישוב</span>
      </div>
      <div className="golden rev">
        <div className="stack">
          <MapCanvas scenario={scn} home={sel?.n.id} onPick={pick} zones={false} deps={[res, band, num]} draw={({ ctx, X, Y }) => {
            if (band != null) { ctx.fillStyle = 'rgba(247,246,241,.72)'; ctx.fillRect(0, 0, 900, 900) }
            for (const r of res) { if (!inBand(r)) continue; ctx.fillStyle = heat(r.winter.lost); ctx.beginPath(); r.n.p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.fill() }
            if (sel) { ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.beginPath(); sel.n.p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.stroke() }
            ctx.textAlign = 'center'; ctx.font = '600 12px Chivo'
            for (const r of res) {
              const k = num.get(r.n.id); if (!k || !inBand(r)) continue
              const cx = X(r.n.c[0]), cy = Y(r.n.c[1])
              ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 9.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#33332f'; ctx.lineWidth = 1; ctx.stroke()
              ctx.fillStyle = '#1d1d1b'; ctx.fillText(String(k), cx, cy + 4.2)
            }
          }} />
          <div className="legend pick" role="group" aria-label="מקרא: שעות שמש שנלקחות ב-21 בדצמבר">
            <span>שעות שמש שנלקחות ב-21 בדצמבר:</span>
            {BANDS.map(([c, l], i) => <button key={l} className="lg" aria-pressed={band === i} onClick={() => setBand(b => (b === i ? null : i))} title="הבלטה במפה ובטבלה"><i style={{ background: c }} />{l}<span className="num hx-n">{counts[i]}</span></button>)}
            {band != null && <button className="press" onClick={() => setBand(null)}>הצגת הכול</button>}
          </div>
          {sel && <p className="small picked"><span className="hnum num">{houseNo(sel.n.id) || '·'}</span><b>{sel.n.name ?? houseText(sel.n.id)}</b>: <b className="bad">{sel.winter.lost.toFixed(1)} שעות</b> נלקחות בחורף, במרחק <span className="num">{sel.n.dist.toFixed(0)} m</span>. <a href="#/shade" onClick={e => { e.preventDefault(); document.getElementById('shade-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>לחתך ולפירוט השנתי</a></p>}
          {sel && !sel.n.public && <AddressBox id={sel.n.id} />}
          <p className="small">לחיצה על בית במפה <b>ממקדת את השורה שלו בטבלה</b> ובוחרת אותו כ"בית שלי". לחיצה על צבע במקרא מבליטה את הבתים של אותה דרגה במפה ובטבלה.</p>
        </div>
        <div className="stack">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{hit1}</span><div className="t">בתים, שעה ומעלה</div></div>
            <div className="stat"><span className="v">{hit2}</span><div className="t">בתים, שעתיים ומעלה</div></div>
            <div className="stat"><span className="v">{totalWinter.toFixed(0)}</span><div className="t">שעות בית ביום חורף אחד</div></div>
          </div>
          <div className="card scroll" style={{ padding: 0 }} ref={box}>
            <p className="sortnow">ממוין לפי <b>{({ num: 'מספר הבית', dist: 'מרחק', winter: '21 בדצמבר', equinox: '21 במרץ', summer: '21 ביוני', from: 'תחילת חלון הצל' })[sort.k]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}. הדירוג הוא המקום לפי המיון הזה. הכתובת והמספר במפה זהים בכל הדפים.</p>
            <table className="t">
              <thead><tr><th title="המקום בטבלה לפי המיון הנוכחי. 1 הוא הראשון במיון">דירוג</th>{th('num', 'בית')}{th('dist', 'מרחק')}{DATES.map(d => th(d.key as Key, d.label))}{th('from', 'חלון הצל בחורף')}</tr></thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={r.n.id} data-id={r.n.id} className={(sel?.n.id === r.n.id ? 'sel' : '') + (band != null ? (inBand(r) ? ' inband' : ' dim') : '')} style={{ '--band': heat(r.winter.lost) } as React.CSSProperties} onClick={() => setHome(r.n.id)}>
                    <td className="rank num">{ri + 1}</td><td>{r.n.name ? <><span className="hnum num">·</span>{r.n.name}</> : <HouseName id={r.n.id} fallback={sideOf(r.n.c)} />}</td>
                    <td className="num">{r.n.dist.toFixed(0)} m</td>
                    <td><div className="barcell"><span className="b" style={{ width: (r.winter.lost / max) * 70 }} /><span className="num">{r.winter.lost.toFixed(1)}</span></div></td>
                    <td className="num">{r.equinox.lost.toFixed(1)}</td>
                    <td className="num">{r.summer.lost.toFixed(1)}</td>
                    <td className="num">{r.winter.firstLost != null ? `${hm(r.winter.firstLost)}–${hm(r.winter.lastLost!)}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {sel && target && start && far && (
        <div className="card stack cutcard" id="shade-detail">
          <div className="row"><h2 className="grow">{sel.n.name ?? houseText(sel.n.id)}: <span className="bad">{sel.winter.lost.toFixed(1)} שעות</span> מתוך {sel.winter.sunBefore.toFixed(1)} שעות שמש בחורף</h2><a className="press" href="#/model">לראות במודל</a></div>
          <div className="golden">
            <div>
              <Section a={start} b={far} scenario={scn} height={250} sunAlt={cutAlt} eye={{ s: s0, z: sel.n.ground + height }} />
              <p className="small">חתך מהבית אל הבניין הקרוב. הקו המקווקו: קרן השמש ב-21 בדצמבר בשעה <span className="num">{hm(tHour)}</span>, כשהשמש בגובה <span className="num">{((sunMid.alt * 180) / Math.PI).toFixed(0)}°</span>.</p>
            </div>
            <div>
              <svg viewBox="0 0 360 170" style={{ width: '100%' }} role="img" aria-label="שעות שמש שנלקחות ב-21 בכל חודש">
                {year.map((m, i) => { const H = 120, k = H / 14; return (
                  <g key={i} transform={`translate(${14 + i * 28},0)`}>
                    <rect x="0" y={140 - m.sun * k} width="20" height={m.sun * k} fill="#f3e3a0" />
                    <rect x="0" y={140 - m.sun * k} width="20" height={m.lost * k} fill="#b3261e" />
                    {m.lost > 0.2 && <text x="10" y={136 - m.sun * k} fontSize="10" textAnchor="middle" fontFamily="Chivo" fill="#b3261e">{m.lost.toFixed(1)}</text>}
                    <text x="10" y="154" fontSize="9.5" textAnchor="middle" fill="#55554f">{MONTHS[i].slice(0, 3)}</text>
                  </g>) })}
              </svg>
              <div className="legend"><span><i style={{ background: '#f3e3a0' }} />שעות שמש היום, ב-21 בחודש</span><span><i style={{ background: '#b3261e' }} />נלקחות על ידי הבינוי</span></div>
            </div>
          </div>
        </div>
      )}
      <div className="note">שיטה ומגבלות: גובה הבתים הקיימים משוער (7.5 מטר), מפלס הקרקע שלהם מהמדידה שבתשריט וממודל גבהים ציבורי, והבינוי לפי נספח מנחה. <b>לדיון בוועדה כדאי לדרוש מהיזם ניתוח הצללה מוסמך</b>, והחישוב כאן מראה למה הוא נדרש. {site.neighbours.length} בתים במודל.</div>
    </main>
  )
}
