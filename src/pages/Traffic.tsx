import { useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import { site, type Pt } from '../lib/site'
import { TrafficSim, T, RING, HEAD, COMPRESS } from '../lib/traffic'
import { PLAN } from '../lib/facts'
import { useLocal } from '../lib/route'

const school = site.neighbours.find(n => n.name?.includes('בית ספר'))

export default function Traffic() {
  const [rate, setRate] = useLocal('haradar.tr.rate', 0.6)
  const [daily, setDaily] = useLocal('haradar.tr.daily', 7)
  const [cars, setCars] = useLocal('haradar.tr.cars', 1.8)
  const [peak, setPeak] = useState(true)
  const [bg, setBg] = useLocal('haradar.tr.bg', 160)
  const [queue, setQueue] = useState(0)
  const sim = useRef(new TrafficSim())
  const flow = useRef({ perHour: 0, pOut: 0.75, bgPerHour: 160 })
  const tick = useRef(0)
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
  const perHour = peak ? peakTrips : dayTrips / 16
  flow.current = { perHour, pOut: peak ? 0.75 : 0.5, bgPerHour: bg }
  return (
    <main className="page stack rise">
      <div>
        <div className="kicker">תנועה · מטרת הדף: כמה מכוניות, ולאן הן יוצאות</div>
        <h1><mark>{peakTrips} נסיעות</mark> בשעת שיא, דרך חיבור אחד לרחוב קיים</h1>
      </div>
      <p className="lead">במסמך הסביבתי אין <b>נפח תנועה אחד</b>: לא נסיעות ליום, לא שעת שיא ולא בדיקת צומת. נספח התנועה מוגדר <b>מנחה</b>, והוא לא היה בין המסמכים שעמדו לרשותי. המספרים כאן הם הערכה שקופה: מזיזים את ההנחות ורואים את התוצאה.</p>
      <div className="golden rev">
        <div className="stack">
          <MapCanvas scenario="appendix" animate half={115} cx={50} cy={-62} deps={[perHour, peak, bg]} draw={({ ctx, X, Y, s }, _t, dt) => {
            const line = (p: Pt[], w: number, col: string, dash: number[] = []) => { ctx.strokeStyle = col; ctx.lineWidth = w * s; ctx.setLineDash(dash.map(d => d * s)); ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.stroke(); ctx.setLineDash([]) }
            ctx.lineJoin = 'round'; ctx.lineCap = 'round'
            // the plan's road zone, as drawn in the plan, in asphalt colour
            for (const z of site.zones) if (z.kind === 'road') { ctx.fillStyle = '#3a3a37'; ctx.beginPath(); z.p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.fill() }
            // the existing roundabout and the streets that leave it
            ctx.strokeStyle = '#3a3a37'; ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.arc(X(RING.c[0]), Y(RING.c[1]), RING.r * s, 0, 7); ctx.stroke()
            for (const l of [T.nw, T.nwRest, T.ne, T.sOut, T.sIn]) line(l, 5.5, '#3a3a37')
            ctx.fillStyle = '#aad746'; ctx.beginPath(); ctx.arc(X(RING.c[0]), Y(RING.c[1]), (RING.r - 4.5) * s, 0, 7); ctx.fill()
            // the connector between the tip of the plan road and the street: a reading of the drawing, so dashed
            line(T.connector, 6.5, '#3a3a37'); line(T.connector, 0.5, '#f3c623', [1.5, 1.5])
            // the turning circle at the head of the plan road
            ctx.strokeStyle = '#3a3a37'; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.arc(X(HEAD.c[0]), Y(HEAD.c[1]), HEAD.r * s, 0, 7); ctx.stroke()
            ctx.fillStyle = '#aad746'; ctx.beginPath(); ctx.arc(X(HEAD.c[0]), Y(HEAD.c[1]), (HEAD.r - 3.6) * s, 0, 7); ctx.fill()
            line(T.plan, 0.4, 'rgba(255,255,255,.8)', [3, 3])
            // cars
            sim.current.step(Math.min(dt, 0.05), flow.current)
            for (const c of sim.current.cars) {
              ctx.save(); ctx.translate(X(c.x), Y(c.y)); ctx.rotate(Math.atan2(-c.hy, c.hx))
              ctx.fillStyle = c.kind === 'plan-out' ? '#f3c623' : c.kind === 'plan-in' ? '#ffffff' : '#9aa3ad'
              ctx.strokeStyle = '#1c1c1a'; ctx.lineWidth = 0.35 * s
              ctx.fillRect(-3.6 * s, -1.6 * s, 7.2 * s, 3.2 * s); ctx.strokeRect(-3.6 * s, -1.6 * s, 7.2 * s, 3.2 * s)
              if (c.v < 0.4) { ctx.fillStyle = '#b3261e'; ctx.fillRect(-3.6 * s, -1.6 * s, 1.5 * s, 3.2 * s) }   // brake lights: a standing car
              ctx.restore()
            }
            // the entrance to the roundabout, where the load shows
            const ex = T.nw[0]
            ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(ex[0]), Y(ex[1]), 17 * s, 0, 7); ctx.stroke()
            ctx.textAlign = 'center'; ctx.lineJoin = 'round'
            const label = (t: string, x: number, y: number, col = '#1c1c1a', px = 17) => {
              ctx.font = `${col === '#b3261e' ? 500 : 400} ${px}px "IBM Plex Sans Hebrew"`
              ctx.strokeStyle = 'rgba(247,246,241,.95)'; ctx.lineWidth = 5; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y)
            }
            label('הכניסה לכיכר', X(ex[0]) - 60 * s, Y(ex[1]) + 6, '#b3261e', 20)
            label('כיכר נוף הרים', X(RING.c[0]) + 40 * s, Y(RING.c[1]) + 4)
            label('הדרך המוצעת', X(88), Y(-45)); label('פניית סיבוב', X(HEAD.c[0]), Y(HEAD.c[1]) - 15 * s)
            const hall = site.neighbours.find(n => n.name?.includes('ספורט'))
            if (hall) label(hall.name!, X(hall.c[0]), Y(hall.c[1]) - 10)
            if (school) label(school.name!, X(school.c[0]), Y(school.c[1]) - 10)
            tick.current += dt
            if (tick.current > 0.6) { tick.current = 0; setQueue(Math.round(sim.current.waiting * 10) / 10) }
          }} />
          <div className="row"><div className="chips"><button className="chip" aria-pressed={peak} onClick={() => setPeak(true)}>שעת שיא בבוקר</button><button className="chip" aria-pressed={!peak} onClick={() => setPeak(false)}>שעה רגילה</button></div><span className="small">שעה נראית כ-{Math.round(3600 / COMPRESS / 60)} דקות. צהוב: יוצאים מהתוכנית. לבן: נכנסים. אפור: התנועה הקיימת בכיכר. אורות אדומים: מכונית שעומדת.</span></div>
          <p className="small"><b>איך לקרוא את ההמחשה:</b> הכביש והפנייה שבראשו נלקחו מתשריט התוכנית (<span className="tag fact">עובדה</span>). הכיכר והרחובות הקיימים לקוחים מ-OpenStreetMap. <b>הקטע הקצר</b> שמחבר את קצה הדרך לרחוב הקיים שורטט לפי התשריט, ומסומן בקו צהוב מקווקו (<span className="tag reading">פרשנות</span>). הנסיעות והתנועה הקיימת הן הנחות, והמהירות מואצת: ההמחשה מראה <b>איפה מכוניות נפגשות</b>, לא כמה דקות מחכים.</p>
        </div>
        <div className="stack">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{peakTrips}</span><div className="t">נסיעות בשעת השיא</div><div className="s">מכונית כל <span className="num">{Math.round(3600 / peakTrips)}</span> שניות. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className={'v ' + (queue >= 2 ? 'bad' : '')}>{queue.toFixed(1)}</span><div className="t">מכוניות עומדות עכשיו ליד הכיכר, בהמחשה</div><div className="s">הכניסה לכיכר נותנת זכות קדימה לתנועה שבתוכה. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{dayTrips}</span><div className="t">נסיעות ביממה</div><div className="s">ברחוב שהיום אין בו תנועה עוברת. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{reqRes + Math.round(reqGuest)}</span><div className="t">מקומות חניה לפי ההוראות</div><div className="s"><span className="num">{reqRes}</span> לדיירים ועוד <span className="num">{Math.round(reqGuest)}</span> לאורחים לאורך הדרכים. <span className="tag fact">עובדה</span></div></div>
            <div className="stat"><span className={'v ' + (gap > 0 ? 'bad' : '')}>{gap > 0 ? gap : 0}</span><div className="t">מכוניות בלי מקום במגרש</div><div className="s"><span className="num">{owned}</span> מכוניות מול <span className="num">{reqRes}</span> מקומות. <span className="tag computed">חישוב</span></div></div>
          </div>
          <div className="card stack">
            <h3>ההנחות, ניתנות לשינוי</h3>
            <label className="lab">נסיעות לדירה בשעת השיא: <b className="num">{rate.toFixed(2)}</b><input type="range" min="0.3" max="1" step="0.05" value={rate} onChange={e => setRate(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">נסיעות לדירה ביממה: <b className="num">{daily.toFixed(1)}</b><input type="range" min="4" max="10" step="0.5" value={daily} onChange={e => setDaily(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">מכוניות לדירה ביישוב כפרי בלי רכבת: <b className="num">{cars.toFixed(1)}</b><input type="range" min="1" max="2.5" step="0.1" value={cars} onChange={e => setCars(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">התנועה הקיימת בכיכר בשעת השיא, מכוניות בשעה: <b className="num">{bg}</b><input type="range" min="0" max="300" step="10" value={bg} onChange={e => setBg(+e.target.value)} style={{ width: '100%' }} /></label>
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
