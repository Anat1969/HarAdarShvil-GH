import { useEffect, useMemo, useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import Section from '../ui/Section'
import { ALT_LAYERS } from '../ui/altDraw'
import { HouseName, houseText, focusRow, HouseSearch, useHouseSearch } from '../ui/House'
import { useAddresses } from '../lib/address'
import { altAdjacent, altRaw, altBuildings, ALT_METRICS, ALT_DOCS, ALT_CLUSTERS, ALT_TRAFFIC, ALT_DRAWN, isDrawn, altPlayBuildings, type AltPlay, type AltAdjacent, type Metric } from '../lib/alt'
import { loadClimate, solveFlow, sampleFlow, flowStats, houseWind, prevailing, DIR16, type Climate } from '../lib/wind'
import { dayTable, HOUR_W, type DayInput } from '../lib/traffic'
import { analyse, dayFor } from '../lib/shadow'
import { polyDist } from '../lib/site'
import { centroid, houseNo, sideOf, type Pt } from '../lib/site'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'
import { LEVEL_LABEL } from '../lib/facts'
import { hm } from '../lib/sun'
import type { SiteScene } from '../three/scene'

type Tab = 'data' | 'houses' | 'wind' | 'traffic' | 'missing' | 'docs'
const TABS: [Tab, string][] = [['data', 'נתוני החלופה'], ['houses', 'הבתים הסמוכים'], ['wind', 'רוח'], ['traffic', 'תנועה'], ['missing', 'מה חסר'], ['docs', 'מה נקרא']]
const TR_DAY: DayInput = { dayTrips: ALT_TRAFFIC.dayTrips, rushCars: ALT_TRAFFIC.rushCars, eveTrips: ALT_TRAFFIC.eveTrips, bgPeak: 0 }
const TR_TABLE = dayTable(TR_DAY), TR_MAX = Math.max(1, ...TR_TABLE.map(r => r.out + r.inn))
const xr = (v: number) => '×' + v.toFixed(2)
type Key = 'num' | 'd' | 'edge' | 'rise' | 'sun'
const COLS: [Key, string][] = [['num', 'בית קיים'], ['d', 'עד המבנה הקרוב'], ['edge', 'עד גבול התכנית'], ['rise', 'רכס הגג מעל קרקע הבית'], ['sun', 'שמש שנלקחת, 21 בדצמבר']]
const fmt = (m: Metric) => (m.value == null ? '' : m.value.toLocaleString('he-IL'))
const SEASONS: [number, string][] = [[12, 'חורף'], [3, 'אביב'], [6, 'קיץ'], [9, 'סתיו']]

export default function Alt() {
  useAddresses()
  const hs = useHouseSearch()
  const [home, setHome] = useHome()
  const [view, setView0] = useLocal<'plan' | 'model' | 'wind'>('haradar.alt.view', 'plan')
  const [tab, setTab0] = useLocal<Tab>('haradar.alt.tab', 'data')
  // the wind map and the wind table are one view: choosing either opens both
  const setView = (v: 'plan' | 'model' | 'wind') => { setView0(v); if (v === 'wind') setTab0('wind'); else if (tab === 'wind') setTab0('houses') }
  const setTab = (t: Tab) => { setTab0(t); if (t === 'wind') setView0('wind'); else if (view === 'wind') setView0('plan') }
  const [cl0, setCl0] = useState<Climate | null>(null)
  const [dir, setDir] = useState(12), [touched, setTouched] = useState(false)
  useEffect(() => { if (view === 'wind' && !cl0) loadClimate().then(setCl0).catch(() => {}) }, [view, cl0])
  const prev = cl0 ? prevailing(cl0.year) : null
  useEffect(() => { if (prev && !touched) setDir(prev.k) }, [prev?.k, touched])
  const windOn = view === 'wind'
  // the same flow solver as the wind page: today, and with the buildings of the alternative
  const before = useMemo(() => (windOn ? solveFlow('existing', dir * 22.5) : null), [windOn, dir])
  const after = useMemo(() => (windOn ? solveFlow('alt', dir * 22.5) : null), [windOn, dir])
  const wst = useMemo(() => (before && after ? flowStats(before, after) : null), [before, after])
  const hw = useMemo(() => (before && after ? altAdjacent.map(x => ({ x, ...houseWind(before, after, x.n.p) })).sort((a, b) => (b.after - b.before) - (a.after - a.before)) : []), [before, after])
  const parts = useRef<{ x: number; y: number; life: number }[]>([])
  const share = cl0 ? cl0.year.dirs[dir].reduce((a, b) => a + b, 0) / cl0.year.n : null
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(ALT_LAYERS.map(l => [l.id, true])))
  const [cluster, setCluster] = useState<string | null>(null)
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'd', dir: 1 })
  const [hour, setHour] = useState(14)
  const [month, setMonth] = useState(12)
  // playing with the alternative in the 3D model: clusters taken out, another number of storeys. Never the alternative as drawn.
  const [play, setPlay] = useState<AltPlay>(ALT_DRAWN)
  const box = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const sc = useRef<SiteScene | null>(null)

  // sun taken from each existing house by the buildings of the alternative: the same calculation as on the shade page
  const sun = useMemo(() => new Map(analyse('alt', 2).map(r => [r.n.id, r.winter.lost])), [])
  const val = (x: AltAdjacent, k: Key) => (k === 'num' ? houseNo(x.n.id) : k === 'd' ? x.d : k === 'edge' ? x.toEdge : k === 'rise' ? x.rise : sun.get(x.n.id) ?? 0)
  const rows = [...altAdjacent].sort((a, b) => (val(a, sort.k) - val(b, sort.k)) * sort.dir)
  const sel = (home && altAdjacent.find(x => x.n.id === home.id)) || altAdjacent[0]
  const line = useMemo(() => {
    const c = centroid(sel.n.p), t = centroid(sel.b.p), dx = t[0] - c[0], dy = t[1] - c[1], l = Math.hypot(dx, dy) || 1
    return { a: [c[0] - (dx / l) * 14, c[1] - (dy / l) * 14] as Pt, b: [t[0] + (dx / l) * 30, t[1] + (dy / l) * 30] as Pt }
  }, [sel])

  // the 3D model is the same scene as the model page, showing the alternative only
  useEffect(() => {
    if (view !== 'model') return
    let dead = false
    import('../three/scene').then(({ SiteScene }) => {
      if (dead || !host.current) return
      const s = new SiteScene(host.current, { scenario: 'alt', month, day: 21, hour, ground: 'sat', wind: false, windFrom: 270, traffic: false, carsPerHour: 0, labels: true, altPlay: play, home: home?.id ?? null, homeText: home && !home.public ? houseText(home.id) : '' })
      sc.current = s; s.onPick = id => setHome(id); s.setView('alt', true)
    })
    return () => { dead = true; sc.current?.dispose(); sc.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])
  useEffect(() => { sc.current?.set({ hour, month, altPlay: play, home: home?.id ?? null, homeText: home && !home.public ? houseText(home.id) : '' }) }, [hour, month, home, play])

  const pickHouse = (id: string) => { setHome(id); setTab('houses'); setTimeout(() => focusRow(box.current, id), 60) }
  const onPoint = (x: number, y: number) => {
    let best: string | null = null, bd = 13
    for (const [k, q] of Object.entries(altRaw.labels)) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = k } }
    if (best) { setCluster(c => (c === best ? null : best)); return }
    let id: string | null = null; bd = 12
    for (const a of altAdjacent) { const d = Math.hypot(a.n.c[0] - x, a.n.c[1] - y); if (d < bd) { bd = d; id = a.n.id } }
    if (id) pickHouse(id); else setCluster(null)
  }
  // the figures of a play, by the same engines: distance between outlines, height above the ground of the house, sun on 21 December
  const game = useMemo(() => {
    const bs = altPlayBuildings(play), parts = bs.flatMap(b => b.parts)
    const of = (n: (typeof altAdjacent)[number]['n']) => {
      let d = Infinity, top = 0
      for (const b of bs) { const r = polyDist(n.p, b.p).d; if (r < d) { d = r; top = b.top } }
      return { d, rise: top - n.ground, sun: bs.length ? dayFor(n, 12, 21, parts, 2).lost : 0 }
    }
    const all = altAdjacent.map(a => of(a.n))
    return { units: bs.length * 2, buildings: bs.length, of, sunAll: all.reduce((t, x) => t + x.sun, 0), near30: all.filter(x => x.d < 30).length, trips: Math.round(bs.length * 2 * ALT_TRAFFIC.daily), ridge: bs.length ? bs[0].hmax : 0 }
  }, [play])
  const drawn = isDrawn(play), mine = game.of(sel.n)
  const cl = cluster ? { b: altBuildings.filter(b => b.cluster === cluster), near: altAdjacent.filter(a => a.b.cluster === cluster) } : null
  const known = ALT_METRICS.filter(m => m.level !== 'missing'), missing = ALT_METRICS.filter(m => m.level === 'missing')
  const groups = [...new Set(known.map(m => m.group))]

  return (
    <main className="page wide stack rise">
      <div className="ws">
        <div className="ws-head">
          <div>
            <div className="kicker">חלופה תכנונית · מטרת הדף: מודל עצמאי של החלופה, באותה שיטה של התוכנית המופקדת</div>
            <h1><mark>64 יחידות דיור</mark> ב-32 מבנים דו משפחתיים, בשמונה מקבצים סביב רחוב אחד</h1>
          </div>
          <p className="lead">זו החלופה "לב היישוב", <b>מהדורה 05 מיום 23.12.2026</b>, לאותו שטח של תוכנית 214-3-30. הדף מציג <b>אותה בלבד</b>: הנתונים, התוכנית, המודל והחישובים שלה נפרדים מאלה של התוכנית המופקדת, ואין כאן השוואה ביניהן. הגיליונות מגדירים אותה <b>תכנון ראשוני</b>, שמידותיו משוערות.</p>
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>תוכנית</button><button className="chip" aria-pressed={view === 'model'} onClick={() => setView('model')}>מודל תלת ממדי</button><button className="chip" aria-pressed={view === 'wind'} onClick={() => setView('wind')}>רוח</button></div>
            <span className="small hlinks"><a href="#/compare">השוואה מול התוכנית המופקדת</a> התוכנית המופקדת: <a href="#/model">מודל</a><a href="#/sections">חתכים</a><a href="#/shade">צל</a></span>
          </div>
        </div>
        <div className="ws-map">
          {view === 'plan' ? <>
            <MapCanvas scenario="alt" half={128} cx={-4} cy={2} home={home?.id} addr={140} onPoint={onPoint} altOn={on} altPick={cluster} deps={[sel.n.id]} draw={({ ctx, X, Y }) => {
              // the shortest distance from the chosen house to the alternative, as on the sections page
              ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(sel.a[0]), Y(sel.a[1])); ctx.lineTo(X(sel.b2[0]), Y(sel.b2[1])); ctx.stroke()
              ctx.strokeStyle = '#111'; ctx.lineWidth = 1.2; ctx.setLineDash([9, 4, 2, 4]); ctx.beginPath(); ctx.moveTo(X(line.a[0]), Y(line.a[1])); ctx.lineTo(X(line.b[0]), Y(line.b[1])); ctx.stroke(); ctx.setLineDash([])
            }} />
            <div className="legend pick" role="group" aria-label="מקרא: שכבות החלופה">
              {ALT_LAYERS.map(l => <button key={l.id} className="lg" aria-pressed={on[l.id]} onClick={() => setOn(o => ({ ...o, [l.id]: !o[l.id] }))} title="הצגה או הסתרה של השכבה בתוכנית"><i style={{ background: l.color }} />{l.name}</button>)}
              <span><i style={{ background: '#1c6fd6' }} />גבול התכנית</span>
            </div>
            <p className="small">תוכנית בקנה מידה, צפון למעלה. הגיאומטריה חולצה מהשרטוט הווקטורי של גיליון 01, והונחה על רשת האתר לפי קו גבול התכנית: סטייה מרבית <span className="num">{altRaw.source.fitMax}</span> מ'. <span className="tag computed">חישוב</span> לחיצה על עיגול של מקבץ מבליטה אותו, ולחיצה על בית קיים בוחרת אותו בטבלה.</p>
          </> : view === 'wind' && before && after ? <>
            <MapCanvas scenario="alt" animate half={128} cx={-4} cy={2} home={home?.id} addr={140} onPoint={onPoint} altOn={on} altPick={cluster} deps={[after, before]} draw={({ ctx, X, Y, s }, _t, dt) => {
              const f = after, n = f.n
              ctx.globalAlpha = 0.55
              for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
                const k = j * n + i
                if (f.solid[k]) continue
                const r0 = f.ratio[k] / Math.max(0.15, before.ratio[k])
                const col = r0 > 1.2 ? `rgba(179,38,30,${Math.min(0.75, (r0 - 1.1) * 1.4)})` : r0 < 0.7 ? `rgba(63,111,150,${Math.min(0.6, (1 - r0) * 0.8)})` : ''
                if (!col) continue
                ctx.fillStyle = col
                ctx.fillRect(X(-f.half + (i - 0.5) * f.cell), Y(-f.half + (j + 0.5) * f.cell), f.cell * s + 0.6, f.cell * s + 0.6)
              }
              const P = parts.current
              while (P.length < 420) P.push({ x: (Math.random() * 2 - 1) * f.half, y: (Math.random() * 2 - 1) * f.half, life: Math.random() * 4 })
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
            <div className="row">
              <label className="small">הרוח באה מ: <select value={dir} onChange={e => { setDir(+e.target.value); setTouched(true) }} aria-label="כיוון הרוח">{DIR16.map((d, k) => <option key={k} value={k}>{d}{prev?.k === k ? ' (השכיח)' : ''}</option>)}</select></label>
              <div className="legend"><span><i style={{ background: 'rgba(179,38,30,.7)' }} />רוח מואצת ביותר מ-20% לעומת היום</span><span><i style={{ background: 'rgba(63,111,150,.6)' }} />רוח נחלשת ביותר מ-30%</span></div>
            </div>
            <p className="small">רוח מ<b>{DIR16[dir]}</b>{share != null && <>, <span className="num">{(share * 100).toFixed(0)}%</span> מהשעות בשנה</>}. אותו מנוע זרימה של דף הרוח, עם מבני החלופה בגובה אמצע הגג. הצבע מראה את השינוי לעומת המצב היום, בלי בינוי בשטח. <span className="tag assumed">המחשה</span></p>
          </> : view === 'wind' ? <p className="small">מחשב את הזרימה.</p> : <>
            <div className="alt3d"><div ref={host} style={{ position: 'absolute', inset: 0 }} /></div>
            <div className="row">
              <span className="clock num">{hm(hour)}</span>
              <input className="grow" type="range" min={6} max={19} step={0.25} value={hour} onChange={e => setHour(+e.target.value)} aria-label="שעה ביום" />
              <div className="chips">{SEASONS.map(([m, l]) => <button key={m} className="chip" aria-pressed={month === m} onClick={() => setMonth(m)}>{l}</button>)}</div>
            </div>
            <div className="play stack">
              <div className="row"><b>לשחק עם החלופה</b>{drawn ? <span className="tag fact">כפי ששורטטה</span> : <><span className="tag assumed">תרחיש משחק, לא החלופה שהוגשה</span><button className="press" onClick={() => setPlay(ALT_DRAWN)}>חזרה לחלופה כפי ששורטטה</button></>}</div>
              <div className="row"><span className="small">מקבצים:</span><div className="chips">{ALT_CLUSTERS.map(k => <button key={k} className="chip" aria-pressed={!play.off.includes(k)} title={play.off.includes(k) ? 'החזרת המקבץ' : 'הסרת המקבץ, 8 דירות'} onClick={() => setPlay(p => ({ ...p, off: p.off.includes(k) ? p.off.filter(x => x !== k) : [...p.off, k] }))}>{k}</button>)}</div></div>
              <div className="row"><span className="small">קומות מעל הקרקע:</span><div className="chips">{[1, 2, 3].map(f => <button key={f} className="chip" aria-pressed={play.floors === f} onClick={() => setPlay(p => ({ ...p, floors: f }))}>{f}</button>)}</div>
                <span className="small">מבט:</span><div className="chips"><button className="chip" onClick={() => sc.current?.setView('alt')}>מלמעלה</button><button className="chip" onClick={() => sc.current?.viewFrom(sel.n)} title={'מבט מהבית הנבחר: ' + houseText(sel.n.id)}>מהבית הנבחר</button></div></div>
              <div className="stats" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
                <div className="stat"><span className="v">{game.units}</span><div className="t">יחידות דיור ב-{game.buildings} מבנים</div></div>
                <div className="stat"><span className="v">{game.ridge.toFixed(1)}</span><div className="t">מ' גובה הרכס מעל הכניסה</div></div>
                <div className="stat"><span className="v">{game.sunAll.toFixed(1)}</span><div className="t">שעות שמש שנלקחות מ-{altAdjacent.length} הבתים, 21 בדצמבר</div></div>
                <div className="stat"><span className="v">{game.trips}</span><div className="t">נסיעות ביממה <span className="tag assumed">הנחה</span></div></div>
              </div>
              <p className="small"><b>{houseText(sel.n.id)}:</b> {game.buildings ? <>המבנה הקרוב במרחק <b className="num">{mine.d.toFixed(1)}</b> מ', ראשו <b className="num">{mine.rise.toFixed(1)}</b> מ' מעל קרקע הבית, ושמש שנלקחת <b className="num">{mine.sun.toFixed(1)}</b> שעות ב-21 בדצמבר.</> : 'לא נשאר מבנה בתרחיש.'} <span className="tag computed">חישוב</span> לחיצה על בית במודל בוחרת אותו. גרירה מסובבת, גלגלת מקרבת.</p>
              {!drawn && <p className="small">המשחק משנה רק את מה שמוצג כאן. <b>נתוני החלופה, הטבלאות ודף ההשוואה נשארים לפי הגיליונות.</b> קומה נוספת היא 3.20 מ', מתחת לאותו גג.</p>}
            </div>
            <p className="small">אותו מודל של דף המודל: אותה קרקע, אותם בתים קיימים ואותה שמש, והפעם עם מבני החלופה בלבד. גובה הרכס 9.00 מ' מעל מפלס הכניסה <span className="tag fact">גיליון 02</span>. מפלס הכניסה עצמו לא ניתן, ולכן כל מבנה הונח על הקרקע הקיימת במרכזו <span className="tag assumed">הנחה</span>. מבנה הקהילה מוצג כתכסית בלבד, כי גובהו לא צוין.</p>
          </>}
        </div>
        <div className="ws-side">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">64</span><div className="t">יחידות דיור</div></div>
            <div className="stat"><span className="v">32</span><div className="t">מבנים, 2 יחידות בכל אחד</div></div>
            <div className="stat"><span className="v">9.0</span><div className="t">מטר: רכס הגג מעל הכניסה</div></div>
            <div className="stat"><span className="v">{missing.length}</span><div className="t">נתונים חסרים בגיליונות</div></div>
          </div>
          {cl && <p className="small picked"><b>מקבץ {cluster}</b>: 4 מבנים, 8 יחידות דיור, {cluster![0] === 'R' ? 'בתוך העיקול של הרחוב' : 'בצד החיצוני של הרחוב'}. {cl.near.length ? <>הוא המקבץ הקרוב ביותר ל-<b className="num">{cl.near.length}</b> בתים קיימים, והקרוב שבהם במרחק <b className="num">{Math.min(...cl.near.map(a => a.d)).toFixed(1)} m</b>.</> : 'אין בית קיים שהוא המקבץ הקרוב אליו.'}</p>}
          <div className="chips">{TABS.map(([k, l]) => <button key={k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}{k === 'missing' && <span className="num hx-n"> ({missing.length})</span>}{k === 'houses' && <span className="num hx-n"> ({altAdjacent.length})</span>}</button>)}</div>

          {tab === 'data' && <div className="card scroll" style={{ padding: 0 }}>
            <table className="t">
              <thead><tr><th>מדד</th><th>ערך</th><th>רמת ידע</th><th>מקור</th></tr></thead>
              <tbody>{groups.map(g => [
                <tr key={g} className="grp"><td colSpan={4}>{g}</td></tr>,
                ...known.filter(m => m.group === g).map(m => <tr key={m.key} style={{ cursor: 'default' }}><td><b>{m.label}</b>{m.text && <div className="small">{m.text}</div>}</td><td className="num nw"><b>{fmt(m)}</b> {m.unit}</td><td><span className={'tag ' + m.level}>{m.level === 'fact' ? 'עובדה מהגיליון' : LEVEL_LABEL[m.level as keyof typeof LEVEL_LABEL]}</span></td><td className="small">{m.source}</td></tr>),
              ])}</tbody>
            </table>
          </div>}

          {tab === 'houses' && <div className="card scroll" style={{ padding: 0 }} ref={box}>
            <HouseSearch /><p className="sortnow">ממוין לפי <b>{COLS.find(c => c[0] === sort.k)![1]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}. הכתובת והמספר במפה זהים לשאר הדפים. <span className="tag computed">חישוב</span></p>
            <table className="t">
              <thead><tr><th>דירוג</th>{COLS.map(([k, l]) => <th key={k} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}><button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : k === 'sun' || k === 'rise' ? -1 : 1 }))} title="מיון לפי העמודה">{l}<span className="arr" data-on={sort.k === k}>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '▲▼'}</span></button></th>)}<th>המקבץ הקרוב</th></tr></thead>
              <tbody>{rows.map((x, i) => (
                <tr key={x.n.id} data-id={x.n.id} hidden={!hs.hit(x.n.id)} className={sel.n.id === x.n.id ? 'sel' : ''} onClick={() => { setHome(x.n.id); setCluster(x.b.cluster) }} title="בחירת הבית בתוכנית">
                  <td className="rank num">{i + 1}</td>
                  <td><HouseName id={x.n.id} /></td>
                  <td className="num"><b>{x.d.toFixed(1)} m</b></td>
                  <td className="num">{x.toEdge.toFixed(1)} m</td>
                  <td className="num">{x.rise.toFixed(1)} m</td>
                  <td className="num">{(sun.get(x.n.id) ?? 0).toFixed(1)} שעות</td>
                  <td className="nw">{x.b.cluster}</td>
                </tr>))}</tbody>
            </table>
          </div>}
          {tab === 'houses' && <p className="small">המרחק נמדד בין קווי המתאר: הבתים הקיימים לפי OpenStreetMap, ומבני החלופה לפי השרטוט. <b>דיוק: כ-2 מטר.</b> גובה הרכס מעל קרקע הבית נשען על ההנחה שכל מבנה יושב על הקרקע הקיימת <span className="tag assumed">הנחה</span>. שעות השמש חושבו כמו בדף הצל: כל רבע שעה, בגובה חלון 2 מטר.</p>}

          {tab === 'wind' && wst && <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{(wst.faster * 100).toFixed(0)}%</span><div className="t">מהשטח הפתוח: רוח מואצת</div></div>
            <div className="stat"><span className="v">{(wst.calmer * 100).toFixed(0)}%</span><div className="t">מהשטח הפתוח: צל רוח</div></div>
            <div className="stat"><span className="v">×{wst.maxRatio.toFixed(1)}</span><div className="t">ההאצה הגבוהה, יחסית לרוח החופשית</div></div>
          </div>}
          {tab === 'wind' && <div className="card scroll" style={{ padding: 0 }} ref={box}>
            <HouseSearch /><p className="sortnow">ממוין לפי <b>השינוי ברוח</b>, מהגדול לקטן. רוח מ{DIR16[dir]}. ×1.00 היא הרוח החופשית. <span className="tag assumed">המחשה</span></p>
            <table className="t">
              <thead><tr><th>דירוג</th><th>בית קיים</th><th>הרוח היום</th><th>עם החלופה</th><th>השינוי</th><th>הנקודה החזקה ליד הבית</th><th>המקבץ הקרוב</th></tr></thead>
              <tbody>{hw.map((r, i) => (
                <tr key={r.x.n.id} data-id={r.x.n.id} hidden={!hs.hit(r.x.n.id)} className={sel.n.id === r.x.n.id ? 'sel' : ''} onClick={() => { setHome(r.x.n.id); setCluster(r.x.b.cluster) }}>
                  <td className="rank num">{i + 1}</td><td><HouseName id={r.x.n.id} /></td>
                  <td className="num">{xr(r.before)}</td><td className="num"><b>{xr(r.after)}</b></td>
                  <td className="num">{(r.after - r.before >= 0 ? '+' : '−') + Math.abs((r.after - r.before) * 100).toFixed(0)}</td>
                  <td className="num">{xr(r.top)}</td><td className="nw">{r.x.b.cluster}</td>
                </tr>))}</tbody>
            </table>
          </div>}
          {tab === 'wind' && <p className="small"><b>איך זה מחושב:</b> זרימה דו ממדית סביב קווי המתאר של המבנים, בגובה הולך הרגל, לכיוון רוח אחד בכל פעם. הערך ליד בית הוא ממוצע המהירות ברצועה של 8 מטר סביבו, יחסית לרוח החופשית, והשינוי נמדד בנקודות אחוז. אין כאן טופוגרפיה, צמחייה או גדרות, ולכן זו המחשה של הכיוון והסדר, ולא מדידה. <span className="tag assumed">המחשה</span></p>}

          {tab === 'traffic' && <div className="stats" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{ALT_TRAFFIC.dayTrips}</span><div className="t">נסיעות ביממה</div></div>
            <div className="stat"><span className="v">{ALT_TRAFFIC.rushCars}</span><div className="t">מכוניות יוצאות ב-07:30 עד 08:00</div></div>
            <div className="stat"><span className="v">{ALT_TRAFFIC.eveTrips}</span><div className="t">נסיעות ב-17:00 עד 18:00</div></div>
            <div className="stat"><span className="v">1</span><div className="t">כניסה לרכב, מדרום</div></div>
          </div>}
          {tab === 'traffic' && <div className="card stack">
            <div className="row"><h3 className="grow">הנסיעות של החלופה לפי שעה</h3><span className="tag assumed">הנחה</span></div>
            <svg viewBox="0 0 380 132" style={{ width: '100%' }} role="img" aria-label="נסיעות לפי שעה, יוצאות ונכנסות">
              {TR_TABLE.map((r, i) => { const k = 92 / TR_MAX, x = 8 + i * 20.5; return (
                <g key={r.h}>
                  <rect x={x} y={104 - (r.out + r.inn) * k} width="17" height={r.inn * k} fill="#fff" stroke="#55554f" strokeWidth=".7" />
                  <rect x={x} y={104 - r.out * k} width="17" height={r.out * k} fill="#f3c623" stroke="#55554f" strokeWidth=".7" />
                  <text x={x + 8.5} y={100 - (r.out + r.inn) * k} fontSize="8.5" textAnchor="middle" fontFamily="Chivo" fill="#33332f">{Math.round(r.out + r.inn)}</text>
                  <text x={x + 8.5} y="117" fontSize="9" textAnchor="middle" fontFamily="Chivo" fill="#55554f">{r.h}</text>
                </g>) })}
            </svg>
            <div className="legend"><span><i style={{ background: '#f3c623' }} />יוצאות</span><span><i style={{ background: '#fff', outline: '1px solid #55554f' }} />נכנסות</span><span>הציר: שעה ביום. המספר מעל העמודה: נסיעות בשעה.</span></div>
          </div>}
          {tab === 'traffic' && <div className="card stack">
            <p><mark>לחלופה אין נספח תנועה, ולכן כל המספרים כאן מחושבים מהנחות גלויות.</mark> אלה אותן הנחות ואותה שיטה של דף התנועה, על 64 יחידות הדיור של החלופה.</p>
            <ol className="small">
              <li><b>מכוניות:</b> <span className="num">{ALT_TRAFFIC.hh}</span> × <span className="num">{ALT_TRAFFIC.cars}</span> ליחידה = <b className="num">{ALT_TRAFFIC.owned}</b>. <span className="tag assumed">הנחה</span></li>
              <li><b>נסיעות ביממה:</b> <span className="num">{ALT_TRAFFIC.hh}</span> × <span className="num">{ALT_TRAFFIC.daily}</span> = <b className="num">{ALT_TRAFFIC.dayTrips}</b>, יציאות וכניסות יחד. <span className="tag assumed">הנחה</span></li>
              <li><b>07:30 עד 08:00:</b> <span className="num">{Math.round(ALT_TRAFFIC.share * 100)}%</span> מהמכוניות יוצאות, כלומר <b className="num">{ALT_TRAFFIC.rushCars}</b> מכוניות בחצי שעה. <span className="tag assumed">הנחה</span></li>
              <li><b>17:00 עד 18:00:</b> <span className="num">{ALT_TRAFFIC.hh}</span> × <span className="num">{ALT_TRAFFIC.rate}</span> = <b className="num">{ALT_TRAFFIC.eveTrips}</b> נסיעות, 75% מהן חוזרות הביתה. <span className="tag assumed">הנחה</span></li>
              <li><b>שאר היום:</b> יתר הנסיעות מתחלקות בין 05:00 ל-23:00 לפי אותם משקלות של דף התנועה ({Object.keys(HOUR_W).length} שעות). <span className="tag assumed">הנחה</span></li>
              <li><b>הכניסה:</b> כניסה אחת לרכב, מדרום, וחיבור לדרך הקיימת. <span className="tag fact">גיליון 01</span></li>
            </ol>
            <p className="small"><b>מה לא נבנה:</b> הדמיה של מכוניות על הרחוב. בגיליונות אין רוחב דרך, אין ציר דרך ואין פירוט של החיבור לכיכר, ובלי אלה ההדמיה הייתה ממציאה גיאומטריה. גם התנועה הקיימת בכיכר לא נכללת כאן.</p>
          </div>}

          {tab === 'missing' && <div className="card scroll" style={{ padding: 0 }}>
            <table className="t">
              <thead><tr><th>מה חסר</th><th>יחידה</th><th>מה כן נמצא בגיליונות</th></tr></thead>
              <tbody>{missing.map(m => <tr key={m.key} style={{ cursor: 'default' }}><td><b>{m.label}</b><div className="small">{m.group}</div></td><td className="small">{m.unit}</td><td className="small">{m.source}</td></tr>)}</tbody>
            </table>
          </div>}
          {tab === 'missing' && <p className="small">שום נתון חסר לא הושלם בהערכה. במקום שהמודל נזקק לנתון חסר כדי לצייר, ההנחה כתובה לידו ומסומנת.</p>}

          {tab === 'docs' && <div className="card scroll" style={{ padding: 0 }}>
            <table className="t">
              <thead><tr><th>מסמך</th><th>מה יש בו</th><th>מה נלקח ממנו</th></tr></thead>
              <tbody>{ALT_DOCS.map(d => <tr key={d.name} style={{ cursor: 'default' }}><td><b>{d.name}</b></td><td>{d.what}</td><td className="small">{d.used}</td></tr>)}</tbody>
            </table>
          </div>}
          {tab === 'docs' && <p className="small">הערת הגיליונות עצמם: "תכנון ראשוני בלבד. יש לאמת את גבולות המגרש, השיפועים, הגישה והחניה על סמך מדידה עדכנית." מקבצים: {ALT_CLUSTERS.join(', ')}.</p>}
        </div>
      </div>
      <div className="card stack cutcard">
        <div className="row"><h2 className="grow">חתך: <mark>{houseText(sel.n.id)}</mark> ב{sideOf(sel.n.c)} מול מקבץ {sel.b.cluster}</h2><span className="small">המרחק הקצר ביותר <b className="num">{sel.d.toFixed(1)} m</b></span></div>
        <Section a={line.a} b={line.b} scenario="alt" height={250} dims labels={{ left: 'הבית הקיים', right: 'מבנה בחלופה' }} />
        <p className="small">אותו חתך של דף החתכים, בקנה מידה אחיד לאורך ולגובה, דרך הבית הנבחר והמבנה הקרוב אליו בחלופה. הקרקע היא הקרקע הקיימת <span className="tag fact">טופוגרפיה</span>. המבנה מוצג עד אמצע גובה הגג, כמו הבתים הדו משפחתיים במודל המקורי, ומפלס הכניסה שלו הוא <span className="tag assumed">הנחה</span>.</p>
      </div>
    </main>
  )
}
