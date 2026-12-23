import { useEffect, useMemo, useState } from 'react'
import Section from '../ui/Section'
import { HouseName, AddressBox, houseText } from '../ui/House'
import { useAddresses } from '../lib/address'
import MapCanvas from '../ui/MapCanvas'
import { adjacent, centroid, sideOf, site, houseNo, type Pt, type Adjacent } from '../lib/site'
import { useHome } from '../lib/home'

const HEB = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז']
/** the number of a house: the one number it carries on every page */
const NUM = { get: (id: string) => houseNo(id) }
type Key = 'num' | 'edge' | 'd' | 'floors' | 'rise' | 'ratio'
const VAL: Record<Key, (x: Adjacent) => number> = { num: x => NUM.get(x.n.id)!, edge: x => x.toEdge, d: x => x.d, floors: x => (x.b.kind === 'apt' ? x.b.floors ?? 0 : 0), rise: x => x.rise, ratio: x => x.rise / Math.max(1, x.d) }
const COLS: [Key, string][] = [['num', 'בית קיים'], ['edge', 'עד גבול התוכנית'], ['d', 'עד הבניין המוצע'], ['floors', 'הבניין'], ['rise', 'קצה הגג מעל קרקע הבית'], ['ratio', 'יחס גובה למרחק']]
const segDist = (p: Pt, a: Pt, b: Pt) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }
/** a cut that starts behind the house, passes through its closest point to the new building, and ends beyond that building */
function lineFor(x: Adjacent): { a: Pt; b: Pt } {
  const c = centroid(x.n.p), t = centroid(x.b.p)
  const dx = t[0] - c[0], dy = t[1] - c[1], l = Math.hypot(dx, dy) || 1
  return { a: [c[0] - (dx / l) * 16, c[1] - (dy / l) * 16], b: [t[0] + (dx / l) * 26, t[1] + (dy / l) * 26] }
}

export default function Sections() {
  const [home] = useHome()
  useAddresses()
  const [scn, setScn] = useState<'appendix' | 'envelope'>('appendix')
  const [extra, setExtra] = useState<string | null>(null)
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'd', dir: 1 })
  const [go, setGo] = useState<{ id: string; n: number } | null>(null)
  // one cut per side of the plan: the house closest to a proposed building on that side
  const cuts = useMemo(() => {
    const seen = new Set<string>(), out: Adjacent[] = []
    const mine = home ? adjacent.find(x => x.n.id === home.id) : null
    if (mine) { out.push(mine); seen.add(sideOf(mine.n.c)) }
    for (const x of adjacent) { const k = sideOf(x.n.c); if (!seen.has(k) && x.b.kind === 'apt') { seen.add(k); out.push(x) } }
    for (const x of adjacent) { const k = sideOf(x.n.c); if (!seen.has(k)) { seen.add(k); out.push(x) } }
    const six = out.slice(0, 6)
    const more = extra && !six.some(x => x.n.id === extra) ? adjacent.find(x => x.n.id === extra) : null
    return (more ? [...six, more] : six).map(x => ({ x, ...lineFor(x) }))
  }, [home?.id, extra])
  // jump to the drawing of a house's cut; a house that has none gets one
  const jump = (id: string) => { setExtra(e => (cuts.some(c => c.x.n.id === id) ? e : id)); setGo(g => ({ id, n: (g?.n ?? 0) + 1 })) }
  useEffect(() => {
    if (!go) return
    const el = document.getElementById('cut-' + go.id); if (!el) return
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash')
  }, [go, cuts])
  const onPoint = (x: number, y: number) => {
    const p: Pt = [x, y]
    let best: string | null = null, bd = 9
    for (const c of cuts) { const d = segDist(p, c.a, c.b); if (d < bd) { bd = d; best = c.x.n.id } }
    if (!best) { let hd = 11; for (const h of near) { const d = Math.hypot(h.n.c[0] - x, h.n.c[1] - y); if (d < hd) { hd = d; best = h.n.id } } }
    if (best) jump(best)
  }
  const letter = (id: string) => { const i = cuts.findIndex(c => c.x.n.id === id); return i < 0 ? '' : HEB[i] }
  const near = adjacent.filter(x => x.d < 40)
  const rows = [...near].sort((a, b) => (VAL[sort.k](a) - VAL[sort.k](b)) * sort.dir)
  const closest = adjacent[0]
  const within30 = adjacent.filter(x => x.dApt < 30).length
  return (
    <main className="page stack rise">
      <div>
        <div className="kicker">חתכים · מטרת הדף: המרחק והגובה בין כל בית קיים לבניין החדש</div>
        <h1><mark>{within30} בתים</mark> נמצאים במרחק של פחות מ-30 מטר מבניין של 5 עד 7 קומות</h1>
      </div>
      <p className="lead">בחתכים שבמסמכי התוכנית אין מידת מרחק אחת אל הבתים הקיימים. לכל בית <b>מספר</b>, זהה במפה, בטבלה ובחתכים. לחיצה על קו חתך או על בית במפה, או על שורה בטבלה, <b>קופצת לשרטוט החתך</b>. כאן כל חתך עובר דרך בית קיים, <b>גבול התוכנית</b> והבניין החדש הקרוב לו, בקנה מידה אחיד לאורך ולגובה.</p>
      <div className="row"><div className="chips"><button className="chip" aria-pressed={scn === 'appendix'} onClick={() => setScn('appendix')}>לפי נספח הבינוי</button><button className="chip" aria-pressed={scn === 'envelope'} onClick={() => setScn('envelope')}>לפי המעטפת המחייבת</button></div><span className="tag computed">חישוב מהתשריט ומהחתכים</span></div>
      <div className="golden rev">
        <div className="stack">
          <MapCanvas scenario={scn} zones half={150} home={home?.id} deps={[cuts, scn]} onPoint={onPoint} draw={({ ctx, X, Y }) => {
            ctx.lineWidth = 1.4; ctx.font = '500 15px Chivo'; ctx.textAlign = 'center'
            for (const x of near) {
              ctx.strokeStyle = '#7a1f2b'; ctx.beginPath(); ctx.moveTo(X(x.a[0]), Y(x.a[1])); ctx.lineTo(X(x.b2[0]), Y(x.b2[1])); ctx.stroke()
              const mx = (X(x.a[0]) + X(x.b2[0])) / 2, my = (Y(x.a[1]) + Y(x.b2[1])) / 2, t = x.d.toFixed(0)
              ctx.fillStyle = '#fff'; ctx.fillRect(mx - 13, my - 9, 26, 17); ctx.fillStyle = '#7a1f2b'; ctx.fillText(t, mx, my + 5)
            }
            cuts.forEach((c, i) => {
              ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.setLineDash([10, 4, 2, 4]); ctx.beginPath(); ctx.moveTo(X(c.a[0]), Y(c.a[1])); ctx.lineTo(X(c.b[0]), Y(c.b[1])); ctx.stroke(); ctx.setLineDash([])
              for (const q of [c.a, c.b]) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(X(q[0]), Y(q[1]), 13, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '500 16px "IBM Plex Sans Hebrew"'; ctx.fillText(HEB[i], X(q[0]), Y(q[1]) + 5) }
              ctx.font = '500 15px Chivo'; ctx.lineWidth = 1.4
            })
            // every house of the table carries its number, so a cut can be traced to its house
            for (const x of [...near, ...cuts.map(c => c.x).filter(x => !near.includes(x))]) {
              const cx = X(x.n.c[0]), cy = Y(x.n.c[1]), t = String(NUM.get(x.n.id))
              ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 10.5, 0, 7); ctx.fill()
              ctx.strokeStyle = '#33332f'; ctx.lineWidth = 1.2; ctx.stroke()
              ctx.fillStyle = '#1d1d1b'; ctx.font = '600 13px Chivo'; ctx.fillText(t, cx, cy + 4.5)
            }
          }} />
          <div className="legend"><span><i style={{ background: '#7a1f2b' }} />המרחק הקצר ביותר מבית קיים לבניין מוצע, במטרים</span><span><i style={{ background: '#111' }} />קו חתך: לחיצה עליו קופצת לשרטוט</span><span><i style={{ background: '#fff', boxShadow: 'inset 0 0 0 1px #33332f', borderRadius: '50%' }} />מספר הבית, כמו בטבלה</span><span><i style={{ background: '#1c6fd6' }} />גבול התוכנית</span></div>
          <p className="small">תוכנית בקנה מידה, צפון למעלה. המידות נמדדות בין קווי המתאר של המבנים: הבתים הקיימים לפי מיפוי OpenStreetMap, והבניינים המוצעים לפי תשריט הניקוז 1:500. <b>דיוק: כ-2 מטר.</b> הבתים הדו משפחתיים המוצעים ממוקמים בקירוב, ולכן המרחק אליהם מוצג לפי קו הבניין המחייב של 4 מטר.</p>
        </div>
        <div className="card scroll" style={{ padding: 0 }}>
          <p className="sortnow">ממוין לפי <b>{COLS.find(c => c[0] === sort.k)![1]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}. הדירוג הוא המקום לפי המיון הזה. הכתובת והמספר במפה זהים בכל הדפים.</p>
          <table className="t">
            <thead><tr><th title="המקום בטבלה לפי המיון הנוכחי. 1 הוא הראשון במיון">דירוג</th>{COLS.map(([k, l]) => (
              <th key={k} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : 1 }))} title="מיון לפי העמודה">{l}<span className="arr" data-on={sort.k === k}>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '▲▼'}</span></button>
              </th>))}<th>חתך</th></tr></thead>
            <tbody>{rows.map((x, ri) => (
              <tr key={x.n.id} className={home?.id === x.n.id ? 'sel' : ''} onClick={() => jump(x.n.id)} title="לשרטוט החתך של הבית">
                <td className="rank num">{ri + 1}</td><td><HouseName id={x.n.id} fallback={sideOf(x.n.c)} /></td>
                <td className="num">{x.toEdge.toFixed(1)} m</td>
                <td className="num"><b>{x.d.toFixed(1)} m</b></td>
                <td>{x.b.kind === 'apt' ? `${x.b.floors} קומות, מגרש ${x.b.plot}` : `דו משפחתי, מגרש ${x.b.plot}`}</td>
                <td className="num">{x.rise.toFixed(1)} m</td>
                <td className="num">{(x.rise / Math.max(1, x.d)).toFixed(1)}</td>
                <td>{letter(x.n.id) ? <b>{letter(x.n.id)}-{letter(x.n.id)}</b> : <span className="small">הצגה</span>}</td>
              </tr>))}</tbody>
          </table>
          {home && !home.public && <AddressBox id={home.id} />}
        </div>
      </div>
      {cuts.map((c, i) => (
        <div className="card stack cutcard" key={c.x.n.id} id={'cut-' + c.x.n.id}>
          <div className="row"><h2 className="grow">חתך {HEB[i]}-{HEB[i]}: <mark>{houseText(c.x.n.id)}</mark> ב{sideOf(c.x.n.c)} מול {c.x.b.kind === 'apt' ? `בניין של ${c.x.b.floors} קומות` : 'בית דו משפחתי מוצע'}{home?.id === c.x.n.id ? ' · הבית שלי' : ''}</h2><span className="small">המרחק הקצר ביותר <b className="num">{c.x.d.toFixed(1)} m</b></span><a className="press" href="#/sections" onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>חזרה למפה</a></div>
          <Section a={c.a} b={c.b} scenario={scn} height={260} dims />
          <p className="small">שחור: המרחק מקיר הבית הקיים עד גבול התוכנית. בורדו: המרחק מהגבול עד הבניין המוצע. <b>Δ</b>: כמה גבוה קצה הבנייה המוצעת מעל גג הבית הקיים. מפלסי הגג המוצעים לפי החתכים שבמסמך הסביבתי, גובה הבית הקיים משוער (7.5 מטר).</p>
        </div>
      ))}
      {closest && <div className="note">הבית הקרוב ביותר נמצא <b className="num">{closest.d.toFixed(1)}</b> מטר מבניין מוצע. קווי הבניין שנקבעו בהוראות הם <b>3 מטר</b> במגרש 1105 וברוב צדדיו של מגרש 1106, כלומר המעטפת המחייבת מתירה להתקרב עוד. {site.neighbours.length} מבנים במודל.</div>}
    </main>
  )
}
