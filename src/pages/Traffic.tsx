import { useEffect, useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import { site, type Pt } from '../lib/site'
import { TrafficSim, T, RING, HEAD, planAt, bgAt, dayTable, HOUR_W, type DayInput } from '../lib/traffic'
import { DayClock } from '../ui/Dials'
import { hm } from '../lib/sun'
import { IcoPlay, IcoPause } from '../icons'
import { PLAN } from '../lib/facts'
import { useLocal } from '../lib/route'

const school = site.neighbours.find(n => n.name?.includes('בית ספר'))
/** the legend of the cars: each entry is also a filter on the plan */
const KINDS: [string, string, string][] = [['plan-out', '#f3c623', 'יוצאות מהתוכנית'], ['plan-in', '#ffffff', 'נכנסות לתוכנית'], ['bg', '#9aa3ad', 'התנועה הקיימת'], ['stop', '#b3261e', 'עומדות']]
/** what the clock shows: a window of the day, and where in it the time-lapse starts */
const WINS = { am: { label: 'הבוקר', from: 6.5, to: 9, start: 7.25 }, pm: { label: 'אחר הצהריים', from: 16, to: 19, start: 16.75 }, day: { label: 'יום שלם', from: 5, to: 23, start: 5 } } as const
type Win = keyof typeof WINS
/** how many times faster than real time. The whole model is sped up together, cars and arrivals alike, so the gaps and the queue stay true. */
const SPEEDS = [8, 30, 60, 120]

export default function Traffic() {
  const [rate, setRate] = useLocal('haradar.tr.rate', 0.6)
  const [daily, setDaily] = useLocal('haradar.tr.daily', 7)
  const [cars, setCars] = useLocal('haradar.tr.cars', 1.8)
  const [win, setWin] = useLocal<Win>('haradar.tr.win', 'am')
  const [speed, setSpeed] = useLocal('haradar.tr.speed2', 1)
  const [run, setRun] = useState(true)
  const [clock, setClock] = useState<number>(WINS[win].start)
  const [maxQ, setMaxQ] = useState(0)
  const [kind, setKind] = useState<string | null>(null)
  const kindRef = useRef<string | null>(null); kindRef.current = kind
  const [sub, setSub] = useLocal('haradar.tr.sub', true)
  const [share, setShare] = useLocal('haradar.tr.share', 0.4)
  const [bg, setBg] = useLocal('haradar.tr.bg2', 100)
  const [queue, setQueue] = useState(0)
  const sim = useRef(new TrafficSim())
  const tm = useRef<number>(WINS[win].start), mq = useRef(0)
  const live = useRef({ speed: SPEEDS[speed] ?? 30, run, win })
  live.current = { speed: SPEEDS[speed] ?? 30, run, win }
  const jump = (t: number, w: Win = win) => { tm.current = t; setClock(t); mq.current = 0; setMaxQ(0); sim.current = new TrafficSim(); if (w !== win) setWin(w) }
  useEffect(() => { if (tm.current < WINS[win].from || tm.current >= WINS[win].to) jump(WINS[win].start) }, [win]) // eslint-disable-line react-hooks/exhaustive-deps
  const tick = useRef(0)
  const [months, setMonths] = useLocal('haradar.tr.months', 8)
  const surplus = PLAN.excavation - PLAN.fill
  const trucks = Math.round(surplus / 15 / 10) * 10
  const perDay = Math.round((trucks * 2) / (months * 22))
  // every household that exits through the one connection: the 90 units, and the secondary units the instructions allow in plots 1100-1104
  const hh = PLAN.units + (sub ? PLAN.unitsA : 0)
  const owned = Math.round(hh * cars)
  const peakTrips = Math.round(hh * rate)
  const rushTrips = Math.round(owned * share * 2)   // the share of all cars that leave inside the busiest half hour, as an hourly rate
  const dayTrips = Math.round(hh * daily)
  const reqRes = PLAN.unitsA * 2 + PLAN.unitsC * 1.5
  const reqGuest = PLAN.units * 0.3
  const gap = Math.round(owned - reqRes)
  const rushCars = Math.round(owned * share)
  const dayIn: DayInput = { dayTrips, rushCars, eveTrips: peakTrips, bgPeak: bg }
  const day = useRef(dayIn); day.current = dayIn
  const now = planAt(clock, dayIn), perHour = now.perHour
  const table = dayTable(dayIn), tMax = Math.max(1, ...table.map(r => r.out + r.inn))
  const restTrips = Math.max(0, dayTrips - rushCars - peakTrips)
  return (
    <main className="page wide stack rise">
      <div className="ws ctl">
      <div className="ws-head">
      <div>
        <div className="kicker">תנועה · מטרת הדף: כמה מכוניות, ולאן הן יוצאות</div>
        <h1><mark>{hh} יחידות דיור</mark>, עד {owned} מכוניות, יוצאות דרך חיבור אחד אל הכיכר</h1>
      </div>
      <p className="lead">במסמך הסביבתי אין <b>נפח תנועה אחד</b>: לא נסיעות ליום, לא שעת שיא ולא בדיקת צומת. נספח התנועה מוגדר <b>מנחה</b>, והוא לא היה בין המסמכים שעמדו לרשותי. המספרים כאן הם הערכה שקופה: מזיזים את ההנחות ורואים את התוצאה.</p>
      </div>
        <div className="ws-map">
          <MapCanvas scenario="appendix" animate half={115} cx={50} cy={-62} deps={[win]} addr={140} draw={({ ctx, X, Y, s }, _t, dt) => {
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
            // a true time-lapse: the clock, the arrivals and the cars all run at the same factor, in steps of a tenth of a second
            const L = live.current, W = WINS[L.win]
            let left = L.run ? Math.min(dt, 0.05) * L.speed : 0
            while (left > 1e-6) {
              const h = Math.min(0.1, left), p = planAt(tm.current, day.current)
              sim.current.step(h, { perHour: p.perHour, pOut: p.pOut, bgPerHour: bgAt(tm.current, day.current), compress: 1 })
              tm.current += h / 3600; left -= h
              if (tm.current >= W.to) { tm.current = W.from; sim.current = new TrafficSim(); mq.current = 0 }
            }
            mq.current = Math.max(mq.current, sim.current.waiting)
            for (const c of sim.current.cars) {
              ctx.save(); ctx.translate(X(c.x), Y(c.y)); ctx.rotate(Math.atan2(-c.hy, c.hx))
              ctx.globalAlpha = kindRef.current == null || (kindRef.current === 'stop' ? c.v < 0.4 : c.kind === kindRef.current) ? 1 : 0.13
              ctx.fillStyle = c.kind === 'plan-out' ? '#f3c623' : c.kind === 'plan-in' ? '#ffffff' : '#9aa3ad'
              ctx.strokeStyle = '#1c1c1a'; ctx.lineWidth = 0.35 * s
              ctx.fillRect(-3.6 * s, -1.6 * s, 7.2 * s, 3.2 * s); ctx.strokeRect(-3.6 * s, -1.6 * s, 7.2 * s, 3.2 * s)
              if (c.v < 0.4) { ctx.fillStyle = '#b3261e'; ctx.fillRect(-3.6 * s, -1.6 * s, 1.5 * s, 3.2 * s) }   // brake lights: a standing car
              ctx.restore()
            }
            ctx.globalAlpha = 1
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
            label('הדרך המוצעת', X(62), Y(-45)); label('פניית סיבוב', X(HEAD.c[0]), Y(HEAD.c[1]) - 15 * s)
            const hall = site.neighbours.find(n => n.name?.includes('ספורט'))
            if (hall) label(hall.name!, X(hall.c[0]), Y(hall.c[1]) - 10)
            if (school) label(school.name!, X(school.c[0]), Y(school.c[1]) - 10)
            tick.current += dt
            if (tick.current > 0.25) { tick.current = 0; setQueue(Math.round(sim.current.waiting * 10) / 10); setClock(tm.current); setMaxQ(Math.round(mq.current * 10) / 10) }
          }} />
          <div className="clockrow">
            <DayClock hour={clock} marks={[[7.5, 8], [17, 18]]} onPick={t => jump(t, t >= WINS[win].from && t < WINS[win].to ? win : 'day')} />
            <div className="stack" style={{ gap: 6, minWidth: 0 }}>
              <div className="chips">{(Object.keys(WINS) as Win[]).map(w => <button key={w} className="chip" aria-pressed={win === w} title={`${hm(WINS[w].from)} עד ${hm(WINS[w].to)}`} onClick={() => jump(WINS[w].start, w)}>{WINS[w].label}</button>)}<button className="press" aria-pressed={sub} onClick={() => setSub(!sub)}>כולל {PLAN.unitsA} יחידות משנה</button></div>
              <div className="chips"><button className="press" aria-pressed={!run} onClick={() => setRun(r => !r)}>{run ? <IcoPause /> : <IcoPlay />}{run ? 'עצירה' : 'המשך'}</button><span className="small">מהירות</span>{SPEEDS.map((x, i) => <button key={x} className="chip" aria-pressed={speed === i} onClick={() => setSpeed(i)} title={`שעה נראית כ-${Math.round(3600 / x / 6) / 10} דקות`}><span className="num">×{x}</span></button>)}</div>
              <span className="small">השעה <b className="num">{hm(clock)}</b>: <b className="num">{Math.round(perHour)}</b> מכוניות בשעה מהתוכנית, <b className="num">{Math.round(now.pOut * 100)}%</b> מהן יוצאות. שעה נראית כ-<span className="num">{Math.round(3600 / (SPEEDS[speed] ?? 30) / 6) / 10}</span> דקות. צהוב: יוצאים. לבן: נכנסים. אפור: התנועה הקיימת. אדום: מכונית עומדת. הקשתות האדומות בשעון: שעות השיא.</span>
            </div>
          </div>
          <div className="legend pick" role="group" aria-label="מקרא: המכוניות בהמחשה">
            {KINDS.map(([k, c, l]) => <button key={k} className="lg" aria-pressed={kind === k} onClick={() => setKind(v => (v === k ? null : k))} title="הבלטת המכוניות האלה בתוכנית"><i style={{ background: c, boxShadow: 'inset 0 0 0 1px #55554f' }} />{l}</button>)}
            {kind != null && <button className="press" onClick={() => setKind(null)}>הצגת הכול</button>}
          </div>
        </div>
        <div className="ws-side">
          <div className="card stack">
            <div className="row"><h3 className="grow">הנסיעות של התוכנית לפי שעה</h3><span className="tag assumed">הנחה</span></div>
            <svg viewBox="0 0 380 132" style={{ width: '100%' }} role="img" aria-label="נסיעות לפי שעה, יוצאות ונכנסות">
              {table.map((r, i) => { const k = 92 / tMax, x = 8 + i * 20.5, on = Math.floor(clock) === r.h; return (
                <g key={r.h} onClick={() => jump(r.h, r.h >= WINS[win].from && r.h < WINS[win].to ? win : 'day')} style={{ cursor: 'pointer' }}>
                  <rect x={x - 1.5} y="0" width="20" height="132" fill={on ? 'rgba(185,85,59,.12)' : 'transparent'} />
                  <rect x={x} y={104 - (r.out + r.inn) * k} width="17" height={r.inn * k} fill="#fff" stroke="#55554f" strokeWidth=".7" />
                  <rect x={x} y={104 - r.out * k} width="17" height={r.out * k} fill="#f3c623" stroke="#55554f" strokeWidth=".7" />
                  <text x={x + 8.5} y={100 - (r.out + r.inn) * k} fontSize="8.5" textAnchor="middle" fontFamily="Chivo" fill="#33332f">{Math.round(r.out + r.inn)}</text>
                  <text x={x + 8.5} y="117" fontSize="9" textAnchor="middle" fontFamily="Chivo" fill={on ? '#b9553b' : '#55554f'} fontWeight={on ? 700 : 400}>{r.h}</text>
                </g>) })}
              <line x1={8 + (clock - 5) * 20.5} x2={8 + (clock - 5) * 20.5} y1="4" y2="106" stroke="#b9553b" strokeWidth="1.5" />
              <text x="190" y="130" fontSize="9" textAnchor="middle" fill="#8a8a82">שעה ביום. לחיצה על עמודה מקפיצה את השעון לשם</text>
            </svg>
            <div className="legend"><span><i style={{ background: '#f3c623' }} />יוצאות מהתוכנית</span><span><i style={{ background: '#fff', boxShadow: 'inset 0 0 0 1px #55554f' }} />נכנסות</span><span>סך הכול <b className="num">{Math.round(table.reduce((a, r) => a + r.out + r.inn, 0))}</b> נסיעות ביממה</span></div>
          </div>
          <div className="card stack" aria-label="כל המכוניות של הפרויקט">
            <b>כל המכוניות של {hh} יחידות הדיור: {owned}</b>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>{Array.from({ length: owned }, (_, i) => <span key={i} style={{ width: 11, height: 6, background: i < Math.round(owned * share) ? '#f3c623' : '#c9c6ba', boxShadow: '0 0 0 .5px #1c1c1a' }} />)}</div>
            <span className="small"><b>צהוב: {Math.round(owned * share)} מכוניות</b> שיוצאות בחצי השעה הצפופה של הבוקר, מתוך {owned}. כל ריבוע הוא מכונית אחת. <span className="tag assumed">הנחה</span> כולם יוצאים מאותה כניסה אל אותה כיכר.</span>
          </div>
          <p className="small"><b>איך לקרוא את ההמחשה:</b> הכביש והפנייה שבראשו נלקחו מתשריט התוכנית (<span className="tag fact">עובדה</span>). הכיכר והרחובות הקיימים לקוחים מ-OpenStreetMap. <b>הקטע הקצר</b> שמחבר את קצה הדרך לרחוב הקיים שורטט לפי התשריט, ומסומן בקו צהוב מקווקו (<span className="tag reading">פרשנות</span>). הנסיעות והתנועה הקיימת הן הנחות. <b>ההמחשה מואצת באופן אחיד</b>: השעון, קצב ההגעה ומהירות המכוניות מואצים באותו יחס, ולכן המרווחים בין המכוניות והתור בכיכר הם תוצאת המודל ולא אפקט של ההאצה.</p>
          <div className="card stack">
            <h3>איך חושבו הכמויות, ומהן הנחות היסוד</h3>
            <p><mark>אין במסמכי התוכנית נפח תנועה אחד, ולכן הכמויות כאן מחושבות מהנחות גלויות.</mark> אפשר לשנות כל הנחה במחוונים שלצד, והגרף והמכוניות מתעדכנים.</p>
            <ol className="how">
              <li><b>משקי בית:</b> <span className="num">{hh}</span>. {PLAN.units} יחידות הדיור שבתוכנית{sub ? <>, ועוד {PLAN.unitsA} יחידות משנה שההוראות מתירות במגרשים 1100 עד 1104</> : null}. <span className="tag fact">עובדה מהתוכנית</span></li>
              <li><b>מכוניות:</b> <span className="num">{hh}</span> × <span className="num">{cars.toFixed(1)}</span> לדירה = <b className="num">{owned}</b>. <span className="tag assumed">הנחה</span></li>
              <li><b>נסיעות ביממה:</b> <span className="num">{hh}</span> × <span className="num">{daily.toFixed(1)}</span> = <b className="num">{dayTrips}</b>, יציאות וכניסות יחד. <span className="tag assumed">הנחה</span></li>
              <li><b>07:30 עד 08:00, חצי השעה הצפופה:</b> <span className="num">{Math.round(share * 100)}%</span> מהמכוניות יוצאות, כלומר <b className="num">{rushCars}</b> מכוניות בחצי שעה, קצב של <span className="num">{rushCars * 2}</span> בשעה. ההיגיון: עבודה ובתי ספר מתחילים באותה שעה, ויש יציאה אחת. <span className="tag assumed">הנחה</span></li>
              <li><b>17:00 עד 18:00, שיא הערב:</b> <span className="num">{hh}</span> × <span className="num">{rate.toFixed(2)}</span> = <b className="num">{peakTrips}</b> נסיעות, 75% מהן חוזרות הביתה. <span className="tag assumed">הנחה</span></li>
              <li><b>שאר היום:</b> <span className="num">{dayTrips}</span> − <span className="num">{rushCars}</span> − <span className="num">{peakTrips}</span> = <b className="num">{restTrips}</b> נסיעות, שמתחלקות בין השעות 05:00 עד 23:00 לפי משקלות: {Object.entries(HOUR_W).map(([h, w]) => `${h}:00 (${w})`).join(', ')}. בין 23:00 ל-05:00 לא הונחה תנועה. <span className="tag assumed">הנחה</span></li>
              <li><b>כיוון:</b> עד 10:00 יוצאות 85% מהנסיעות (95% בחצי השעה הצפופה), בצהריים חצי וחצי, ומ-15:00 יוצאות 30%. <span className="tag assumed">הנחה</span></li>
              <li><b>התנועה הקיימת בכיכר:</b> <span className="num">{bg}</span> מכוניות בשעה בשעות השיא, 60% מזה באמצע היום, ופחות בערב ובלילה. לא נערכה ספירה. <span className="tag assumed">הנחה</span></li>
              <li><b>פיזור:</b> 70% מהנסיעות פונות דרומה אל שדרות הראל, ו-30% לצפון מזרח. <span className="tag assumed">הנחה</span></li>
              <li><b>ההתנהגות בכביש:</b> מהירות עד 8 מטר לשנייה (כ-30 קמ"ש), האטה ליד הכיכר, שמירת מרחק מהמכונית שלפנים, ומתן זכות קדימה למי שכבר בכיכר. <span className="tag assumed">הנחה</span></li>
            </ol>
            <div className="note"><b>מה נבדק, ומה ההמחשה לא יודעת.</b> נבדק שמספר המכוניות שמופיעות בחלון תואם לגרף, ושההאצה אינה מאריכה את התור. ההמחשה אינה בדיקת קיבולת: אין בה הולכי רגל, הסעות תלמידים, חניה בצד הדרך או רכב כבד, וכל אלה <b>מוסיפים</b> עומס ליד בית הספר ואולם הספורט. את המספרים המחייבים צריך לדרוש מהיזם. <span className="tag reading">פרשנות</span></div>
          </div>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{perHour > 0 ? Math.round(perHour) : 0}</span><div className="t">מכוניות בשעה מהתוכנית, בשעה <span className="num">{hm(clock)}</span></div><div className="s">מכונית כל <span className="num">{Math.round(3600 / Math.max(1, perHour))}</span> שניות מ-{hh} יחידות דיור. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className={'v ' + (queue >= 2 ? 'bad' : '')}>{queue.toFixed(1)}</span><div className="t">מכוניות עומדות עכשיו ליד הכיכר. השיא מתחילת ההרצה: <span className="num">{maxQ.toFixed(1)}</span></div><div className="s">הכניסה לכיכר נותנת זכות קדימה לתנועה שבתוכה. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{dayTrips}</span><div className="t">נסיעות ביממה</div><div className="s">ברחוב שהיום אין בו תנועה עוברת. <span className="tag assumed">הנחה</span></div></div>
            <div className="stat"><span className="v">{reqRes + Math.round(reqGuest)}</span><div className="t">מקומות חניה לפי ההוראות</div><div className="s"><span className="num">{reqRes}</span> לדיירים ועוד <span className="num">{Math.round(reqGuest)}</span> לאורחים לאורך הדרכים. <span className="tag fact">עובדה</span></div></div>
            <div className="stat"><span className={'v ' + (gap > 0 ? 'bad' : '')}>{gap > 0 ? gap : 0}</span><div className="t">מכוניות בלי מקום במגרש</div><div className="s"><span className="num">{owned}</span> מכוניות מול <span className="num">{reqRes}</span> מקומות. <span className="tag computed">חישוב</span></div></div>
          </div>
          <div className="card stack">
            <h3>ההנחות, ניתנות לשינוי</h3>
            <label className="lab">אחוז המכוניות שיוצאות בחצי השעה הצפופה של הבוקר: <b className="num">{Math.round(share * 100)}%</b><input type="range" min="0.2" max="0.5" step="0.05" value={share} onChange={e => setShare(+e.target.value)} style={{ width: '100%' }} /></label>
            <label className="lab">נסיעות לדירה בשעת שיא רגילה: <b className="num">{rate.toFixed(2)}</b><input type="range" min="0.3" max="1" step="0.05" value={rate} onChange={e => setRate(+e.target.value)} style={{ width: '100%' }} /></label>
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
