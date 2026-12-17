import { useEffect, useRef, useState } from 'react'
import { SiteScene, VIEWS, type SceneState, type Scenario } from '../three/scene'
import { MONTHS, hm, daylight, sunAt, israelTime } from '../lib/sun'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'
import { DIR16 } from '../lib/wind'
import { sideOf } from '../lib/site'
import { IcoPlay, IcoPause, IcoCamera, IcoHome } from '../icons'

const SCEN: { id: Scenario; label: string; hint: string }[] = [
  { id: 'existing', label: 'מצב קיים', hint: 'השטח הפתוח כפי שהוא היום, והבתים שסביבו.' },
  { id: 'appendix', label: 'נספח הבינוי', hint: 'הבינוי שהתוכנית מציגה. הנספח מנחה בלבד, ומחייב רק לעניין קווי הבניין.' },
  { id: 'envelope', label: 'המעטפת המחייבת', hint: 'מה שההוראות מתירות בפועל: קווי בניין של 3 מטר וגובה של 25 ו-19 מטר.' },
]
const WINDS = [270, 315, 0, 90, 135, 225]

export default function Model() {
  const host = useRef<HTMLDivElement>(null)
  const sc = useRef<SiteScene | null>(null)
  const [home, setHome] = useHome()
  const [carsPerHour] = useLocal<number>('haradar.cars', 60)
  const [st, setSt] = useState<SceneState>({ scenario: 'appendix', month: 12, day: 21, hour: 14, ground: 'sat', wind: false, windFrom: 270, traffic: false, carsPerHour, labels: true, home: home?.id ?? null })
  const [play, setPlay] = useState<'off' | 'day' | 'year'>('off')
  const [view, setView] = useState('air')

  useEffect(() => {
    const s = new SiteScene(host.current!, st)
    sc.current = s
    s.onPick = id => setHome(id)
    return () => { s.dispose(); sc.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { sc.current?.set({ ...st, home: home?.id ?? null }) }, [st, home])
  useEffect(() => {
    if (play === 'off') return
    const id = setInterval(() => setSt(p => {
      if (play === 'day') { const { rise, set } = daylight(p.month, p.day); const h = p.hour + 0.125; return { ...p, hour: h > set + 0.25 ? rise : h } }
      const m = p.month % 12 + 1; return { ...p, month: m }
    }), play === 'day' ? 60 : 900)
    return () => clearInterval(id)
  }, [play])

  const up = (p: Partial<SceneState>) => setSt(s => ({ ...s, ...p }))
  const sun = sunAt(israelTime(st.month, st.day, st.hour))
  const { rise, set } = daylight(st.month, st.day)
  const shot = () => {
    const a = document.createElement('a'); a.href = sc.current!.screenshot()
    a.download = `הדמיה-${SCEN.find(x => x.id === st.scenario)!.label}-${st.day}.${st.month}-${hm(st.hour).replace(':', '')}.jpg`; a.click()
  }
  const cur = SCEN.find(x => x.id === st.scenario)!
  return (
    <main className="page full">
      <div className="model">
        <div className="stage">
          <div ref={host} style={{ position: 'absolute', inset: 0 }} />
          <div className="hud">
            <div className="title"><b>{cur.label}</b><span className="small">{cur.hint}</span></div>
          </div>
          <div className="timebar">
            <span className="clock">{hm(st.hour)}</span>
            <input type="range" min={4.5} max={20} step={0.125} value={st.hour} onChange={e => { setPlay('off'); up({ hour: +e.target.value }) }} aria-label="שעה ביום" />
            <button className="press" aria-pressed={play === 'day'} onClick={() => setPlay(p => (p === 'day' ? 'off' : 'day'))} title="הרצת יום שלם">{play === 'day' ? <IcoPause /> : <IcoPlay />}יום</button>
            <span className="small" style={{ minWidth: 62 }}>{st.day} ב{MONTHS[st.month - 1]}</span>
            <input type="range" min={1} max={12} step={1} value={st.month} onChange={e => { setPlay('off'); up({ month: +e.target.value }) }} aria-label="חודש בשנה" />
            <button className="press" aria-pressed={play === 'year'} onClick={() => setPlay(p => (p === 'year' ? 'off' : 'year'))} title="הרצת שנה שלמה, באותה שעה">{play === 'year' ? <IcoPause /> : <IcoPlay />}שנה</button>
          </div>
        </div>
        <aside className="panel">
          <section>
            <h3>מה רואים</h3>
            <div className="chips">{SCEN.map(x => <button key={x.id} className="chip" aria-pressed={st.scenario === x.id} onClick={() => up({ scenario: x.id })}>{x.label}</button>)}</div>
            <div className="chips">
              <button className="chip" aria-pressed={st.ground === 'sat'} onClick={() => up({ ground: 'sat' })}>צילום אוויר</button>
              <button className="chip" aria-pressed={st.ground === 'plan'} onClick={() => up({ ground: 'plan' })}>ייעודי הקרקע</button>
              <button className="chip" aria-pressed={st.labels} onClick={() => up({ labels: !st.labels })}>כיתוב</button>
            </div>
            {st.ground === 'plan' && <div className="legend"><span><i style={{ background: 'var(--resC)' }} />מגורים ג'</span><span><i style={{ background: 'var(--resA)' }} />מגורים א'</span><span><i style={{ background: 'var(--open)' }} />שטח פתוח</span><span><i style={{ background: 'var(--road)' }} />דרך</span></div>}
          </section>
          <section>
            <h3>שמש וצל</h3>
            <p className="small">השמש כעת בגובה <b className="num">{Math.max(0, (sun.alt * 180) / Math.PI).toFixed(0)}°</b>, בכיוון <b className="num">{((sun.az * 180) / Math.PI).toFixed(0)}°</b>. זריחה <span className="num">{hm(rise)}</span>, שקיעה <span className="num">{hm(set)}</span>.</p>
            <div className="chips">{[[12, 'חורף'], [3, 'אביב'], [6, 'קיץ'], [9, 'סתיו']].map(([m, l]) => <button key={m} className="chip" aria-pressed={st.month === m} onClick={() => up({ month: m as number, day: 21 })}>21 ב{MONTHS[(m as number) - 1]} · {l}</button>)}</div>
            <div className="chips">{[8, 10, 12, 14, 16].map(h => <button key={h} className="chip" aria-pressed={st.hour === h} onClick={() => up({ hour: h })}><span className="num">{h}:00</span></button>)}</div>
          </section>
          <section>
            <h3>רוח ותנועה</h3>
            <div className="chips"><button className="chip" aria-pressed={st.wind} onClick={() => up({ wind: !st.wind })}>זרימת רוח</button><button className="chip" aria-pressed={st.traffic} onClick={() => up({ traffic: !st.traffic, scenario: st.scenario === 'existing' ? 'appendix' : st.scenario })}>תנועת רכבים</button></div>
            {st.wind && <><div className="chips">{WINDS.map(w => <button key={w} className="chip" aria-pressed={st.windFrom === w} onClick={() => up({ windFrom: w })}>מ{DIR16[w / 22.5]}</button>)}</div><p className="small">כחול: רוח חלשה מהרגיל. אדום: רוח מואצת. המחשה מפושטת, לא בדיקת רוחות הנדסית.</p></>}
          </section>
          <section>
            <h3>נקודת מבט</h3>
            <div className="chips">{VIEWS.map(v => <button key={v.id} className="chip" aria-pressed={view === v.id} onClick={() => { setView(v.id); sc.current?.setView(v.id) }}>{v.label}</button>)}</div>
            <div className="note"><b>הבית שלי:</b> לחיצה כפולה על בית במודל מסמנת אותו. {home ? <>נבחר בית ב{sideOf(home.c)} המתחם, <span className="num">{home.dist.toFixed(0)}</span> מטר מגבול התוכנית.</> : 'עדיין לא נבחר בית.'}</div>
            <div className="row">
              <button className="press" disabled={!home} onClick={() => { setView('home'); home && sc.current?.viewFrom(home) }}><IcoHome />המבט מהבית שלי</button>
              <button className="press primary" onClick={shot}><IcoCamera />שמירת הדמיה</button>
            </div>
          </section>
          <p className="small">המבנים המוצעים משורטטים לפי תשריט הניקוז בקנה מידה 1:500 ולפי החתכים שבמסמך הסביבתי. בתי השכונה לפי OpenStreetMap, בגובה משוער. פירוט ב<a href="#/sources">מקורות</a>.</p>
        </aside>
      </div>
    </main>
  )
}
