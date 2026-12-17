import { useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import { site, type Pt } from '../lib/site'
import { PLAN } from '../lib/facts'
import { useLocal } from '../lib/route'

const road = site.newRoad as Pt[]
const seg = road.slice(1).map((p, i) => Math.hypot(p[0] - road[i][0], p[1] - road[i][1]))
const LEN = seg.reduce((a, b) => a + b, 0)
function at(d: number): [number, number, number, number] {
  let k = 0
  while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++ }
  const t = Math.max(0, Math.min(1, d / seg[k])), a = road[k], b = road[k + 1]
  const dx = (b[0] - a[0]) / seg[k], dy = (b[1] - a[1]) / seg[k]
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, dx, dy]
}
const school = site.neighbours.find(n => n.name?.includes('בית ספר'))

export default function Traffic() {
  const [rate, setRate] = useLocal('haradar.tr.rate', 0.6)
  const [daily, setDaily] = useLocal('haradar.tr.daily', 7)
  const [cars, setCars] = useLocal('haradar.tr.cars', 1.8)
  const [peak, setPeak] = useState(true)
  const [months, setMonths] = useLocal('haradar.tr.months', 8)
  const surplus = PLAN.excavation - PLAN.fill
  const trucks = Math.round(surplus / 15 / 10) * 10
  const perDay = Math.round((trucks * 2) / (months * 22))
  const peakTrips = Math.round(PLAN.units * rate)
  const dayTrips = Math.round(PLAN.units * daily)
  const owned = Math.round(PLAN.units * cars)
  const reqRes = PLAN.unitsA * 2 + PLAN.unitsC * 1.5
  const reqGuest = PLAN.units * 0.3
  const gap = Math.round(owned - reqRes)
  const perMin = (peak ? peakTrips : dayTrips / 16) / 60
  const fleet = useRef<{ d: number; dir: 1 | -1; v: number }[]>([])
  const acc = useRef(0)
  const entry = road[0]
  return (
    <main className="page stack rise">
      <div>
        <div className="kicker">תנועה · מטרת הדף: כמה מכוניות, ולאן הן יוצאות</div>
        <h1><mark>{peakTrips} נסיעות</mark> בשעת שיא, דרך חיבור אחד לרחוב קיים</h1>
      </div>
      <p className="lead">במסמך הסביבתי אין <b>נפח תנועה אחד</b>: לא נסיעות ליום, לא שעת שיא ולא בדיקת צומת. נספח התנועה מוגדר <b>מנחה</b>, והוא לא היה בין המסמכים שעמדו לרשותי. המספרים כאן הם הערכה שקופה: מזיזים את ההנחות ורואים את התוצאה.</p>
      <div className="golden rev">
        <div className="stack">
          <MapCanvas scenario="appendix" animate half={150} deps={[perMin]} draw={({ ctx, X, Y, s }, _t, dt) => {
            ctx.strokeStyle = '#33332f'; ctx.lineWidth = 6.5 * s; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
            ctx.beginPath(); road.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.stroke()
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.35 * s; ctx.setLineDash([3 * s, 3 * s])
            ctx.beginPath(); road.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.stroke(); ctx.setLineDash([])
            ctx.fillStyle = '#33332f'; ctx.beginPath(); ctx.arc(X(site.roundabout.c[0]), Y(site.roundabout.c[1]), site.roundabout.r * s, 0, 7); ctx.fill()
            ctx.fillStyle = '#aad746'; ctx.beginPath(); ctx.arc(X(site.roundabout.c[0]), Y(site.roundabout.c[1]), site.roundabout.r * 0.45 * s, 0, 7); ctx.fill()
            // the single connection
            ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(entry[0]), Y(entry[1]), 15 * s, 0, 7); ctx.stroke()
            ctx.fillStyle = '#b3261e'; ctx.font = '500 19px "IBM Plex Sans Hebrew"'; ctx.textAlign = 'center'; ctx.fillText('החיבור היחיד', X(entry[0]), Y(entry[1]) + 15 * s + 22)
            if (school) { ctx.fillStyle = '#1c1c1a'; ctx.font = '400 17px "IBM Plex Sans Hebrew"'; ctx.fillText(school.name!, X(school.c[0]), Y(school.c[1]) - 8) }
            // cars: the animation runs 30 times faster than the clock, so a minute passes in two seconds
            acc.current += perMin * dt * 30
            while (acc.current >= 1) { acc.current -= 1; const out = Math.random() < (peak ? 0.75 : 0.5); fleet.current.push({ d: out ? LEN : 0, dir: out ? -1 : 1, v: 7 + Math.random() * 2 }) }
            const F = fleet.current
            for (const c of F) {
              let v = c.v
              for (const o of F) if (o !== c && o.dir === c.dir) { const gapd = (o.d - c.d) * c.dir; if (gapd > 0 && gapd < 9) v = Math.min(v, Math.max(0, (gapd - 5) * 2)) }
              c.d += v * dt * 2.2 * c.dir
              const [x, y, dx, dy] = at(Math.max(0, Math.min(LEN, c.d)))
              const ox = -dy * 1.6 * c.dir, oy = dx * 1.6 * c.dir
              ctx.save(); ctx.translate(X(x + ox), Y(y + oy)); ctx.rotate(Math.atan2(-dy, dx))
              ctx.fillStyle = c.dir < 0 ? '#f3c623' : '#fff'; ctx.fillRect(-2.2 * s, -0.95 * s, 4.4 * s, 1.9 * s); ctx.restore()
            }
            fleet.current = F.filter(c => c.d > -1 && c.d < LEN + 1)
          }} />
          <div className="row"><div className="chips"><button className="chip" aria-pressed={peak} onClick={() => setPeak(true)}>שעת שיא בבוקר</button><button className="chip" aria-pressed={!peak} onClick={() => setPeak(false)}>שעה רגילה</button></div><span className="small">דקה עוברת בשתי שניות. צהוב: יוצאים. לבן: נכנסים.</span></div>
        </div>
        <div className="stack">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{peakTrips}</span><div className="t">נסיעות בשעת השיא</div><div className="s">מכונית כל <span className="num">{Math.round(3600 / peakTrips)}</span> שניות. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{dayTrips}</span><div className="t">נסיעות ביממה</div><div className="s">ברחוב שהיום אין בו תנועה עוברת. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{reqRes + Math.round(reqGuest)}</span><div className="t">מקומות חניה לפי ההוראות</div><div className="s"><span className="num">{reqRes}</span> לדיירים ועוד <span className="num">{Math.round(reqGuest)}</span> לאורחים לאורך הדרכים. <span className="tag fact">עובדה</span></div></div>
            <div className="stat"><span className={'v ' + (gap > 0 ? 'bad' : '')}>{gap > 0 ? gap : 0}</span><div className="t">מכוניות בלי מקום במגרש</div><div className="s"><span className="num">{owned}</span> מכוניות מול <span className="num">{reqRes}</span> מקומות. <span className="tag computed">חישוב</span></div></div>
          </div>
          <div className="card stack">
            <h3>ההנחות, ניתנות לשינוי</h3>
            <label className="lab">נסיעות לדירה בשעת השיא: <b className="num">{rate.toFixed(2)}</b><input type="range" min="0.3" max="1" step="0.05" value={rate} onChange={e => setRate(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">נסיעות לדירה ביממה: <b className="num">{daily.toFixed(1)}</b><input type="range" min="4" max="10" step="0.5" value={daily} onChange={e => setDaily(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">מכוניות לדירה ביישוב כפרי בלי רכבת: <b className="num">{cars.toFixed(1)}</b><input type="range" min="1" max="2.5" step="0.1" value={cars} onChange={e => setCars(+e.target.value)} style={{ width: '100%' }} /></label>
            <p className="small">ברירות המחדל הן טווח מקובל למגורים ביישוב פרברי תלוי רכב, ואינן לקוחות מהתוכנית. <b>את המספרים המחייבים צריך לדרוש מהיזם</b>: ספירת תנועה ברחוב הקיים ובדיקת קיבולת הצומת.</p>
          </div>
          <div className="note">
            <b>מה לדרוש בהתנגדות:</b> בדיקת השפעה תחבורתית עם ספירות, בדיקת מעגל התנועה והיציאה ליד בית הספר בשעות ההסעה, ותקן חניה שמתאים ליישוב שרמת המינוע בו גבוהה. לפי ההוראות התקן הוא 1.5 מקומות לדירה בבניין של 5 דירות ומעלה, ועוד 0.3 לאורחים <b>ברחוב</b>.
          </div>
          <p className="small">החיבור לרחוב הקיים והמעגל שורטטו מתוך התשריט ותשריט הניקוז. <span className="tag reading">פרשנות</span> רוחב הדרך המוצעת: <span className="num">{PLAN.roadWidth}</span> מטר.</p>
        </div>
      </div>
      <div className="card stack">
        <h2>תקופת הבנייה: <mark>{trucks.toLocaleString('he-IL')} משאיות עפר</mark>, דרך אותה כניסה</h2>
        <div className="stats">
          <div className="stat"><span className="v">{PLAN.excavation.toLocaleString('he-IL')}</span><div className="t">מטר מעוקב חפירה וחציבה</div><div className="s">ומילוי של <span className="num">{PLAN.fill.toLocaleString('he-IL')}</span>. <span className="tag fact">עובדה מהתוכנית</span></div></div>
          <div className="stat"><span className="v">{trucks.toLocaleString('he-IL')}</span><div className="t">משאיות מלאות לפינוי העודף</div><div className="s"><span className="num">{surplus.toLocaleString('he-IL')}</span> מ"ק, 15 מ"ק למשאית, בלי תפיחת הסלע. <span className="tag computed">חישוב</span></div></div>
          <div className="stat"><span className="v bad">{perDay}</span><div className="t">מעברי משאית ביום עבודה</div><div className="s">הלוך וחזור, אם עבודות העפר נמשכות <span className="num">{months}</span> חודשים. <span className="tag assumed">הנחה</span></div></div>
          <div className="stat"><span className="v">0</span><div className="t">שורות של לוח זמנים בהוראות</div><div className="s">הלוח נדחה לתכנית הבינוי, ומותר לבנות בשלבים. <span className="tag fact">עובדה מהתוכנית</span></div></div>
        </div>
        <label className="lab">משך עבודות העפר, בחודשים: <b className="num">{months}</b><input type="range" min="3" max="24" step="1" value={months} onChange={e => setMonths(+e.target.value)} style={{ width: '100%' }} /></label>
        <p className="small"><b>מה כתוב בהוראות:</b> חציבה וגריסה מותרות בתחום התוכנית באישורים. עבודות רועשות ליד בית הספר יימנעו בשעות הפעילות רק "ככל הניתן". אין ערכי רעש או אבק צפויים בבתים הגובלים. <b>משך הבנייה אינו ידוע</b>: כל מספר של חודשים כאן הוא הנחה לשינוי, ולא נתון מהתוכנית. משאיות הבטון, הברזל והציוד אינן כלולות בחישוב.</p>
      </div>
    </main>
  )
}
