import { useEffect, useMemo, useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import Section from '../ui/Section'
import { ALT_LAYERS } from '../ui/altDraw'
import { HouseName, houseText, focusRow } from '../ui/House'
import { useAddresses } from '../lib/address'
import { altAdjacent, altRaw, altBuildings, ALT_METRICS, ALT_DOCS, ALT_CLUSTERS, type AltAdjacent, type Metric } from '../lib/alt'
import { analyse } from '../lib/shadow'
import { centroid, houseNo, sideOf, type Pt } from '../lib/site'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'
import { LEVEL_LABEL } from '../lib/facts'
import { hm } from '../lib/sun'
import type { SiteScene } from '../three/scene'

type Tab = 'data' | 'houses' | 'missing' | 'docs'
const TABS: [Tab, string][] = [['data', 'נתוני החלופה'], ['houses', 'הבתים הסמוכים'], ['missing', 'מה חסר'], ['docs', 'מה נקרא']]
type Key = 'num' | 'd' | 'edge' | 'rise' | 'sun'
const COLS: [Key, string][] = [['num', 'בית קיים'], ['d', 'עד המבנה הקרוב'], ['edge', 'עד גבול התכנית'], ['rise', 'רכס הגג מעל קרקע הבית'], ['sun', 'שמש שנלקחת, 21 בדצמבר']]
const fmt = (m: Metric) => (m.value == null ? '' : m.value.toLocaleString('he-IL'))
const SEASONS: [number, string][] = [[12, 'חורף'], [3, 'אביב'], [6, 'קיץ'], [9, 'סתיו']]

export default function Alt() {
  useAddresses()
  const [home, setHome] = useHome()
  const [view, setView] = useLocal<'plan' | 'model'>('haradar.alt.view', 'plan')
  const [tab, setTab] = useLocal<Tab>('haradar.alt.tab', 'data')
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(ALT_LAYERS.map(l => [l.id, true])))
  const [cluster, setCluster] = useState<string | null>(null)
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'd', dir: 1 })
  const [hour, setHour] = useState(14)
  const [month, setMonth] = useState(12)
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
      const s = new SiteScene(host.current, { scenario: 'alt', month, day: 21, hour, ground: 'sat', wind: false, windFrom: 270, traffic: false, carsPerHour: 0, labels: true, home: home?.id ?? null, homeText: home && !home.public ? houseText(home.id) : '' })
      sc.current = s; s.onPick = id => setHome(id); s.setView('alt', true)
    })
    return () => { dead = true; sc.current?.dispose(); sc.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])
  useEffect(() => { sc.current?.set({ hour, month, home: home?.id ?? null, homeText: home && !home.public ? houseText(home.id) : '' }) }, [hour, month, home])

  const pickHouse = (id: string) => { setHome(id); setTab('houses'); setTimeout(() => focusRow(box.current, id), 60) }
  const onPoint = (x: number, y: number) => {
    let best: string | null = null, bd = 13
    for (const [k, q] of Object.entries(altRaw.labels)) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = k } }
    if (best) { setCluster(c => (c === best ? null : best)); return }
    let id: string | null = null; bd = 12
    for (const a of altAdjacent) { const d = Math.hypot(a.n.c[0] - x, a.n.c[1] - y); if (d < bd) { bd = d; id = a.n.id } }
    if (id) pickHouse(id); else setCluster(null)
  }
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
            <div className="chips"><button className="chip" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>תוכנית</button><button className="chip" aria-pressed={view === 'model'} onClick={() => setView('model')}>מודל תלת ממדי</button></div>
            <span className="small hlinks">התוכנית המופקדת: <a href="#/model">מודל</a><a href="#/sections">חתכים</a><a href="#/shade">צל</a></span>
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
          </> : <>
            <div className="alt3d"><div ref={host} style={{ position: 'absolute', inset: 0 }} /></div>
            <div className="row">
              <span className="clock num">{hm(hour)}</span>
              <input className="grow" type="range" min={6} max={19} step={0.25} value={hour} onChange={e => setHour(+e.target.value)} aria-label="שעה ביום" />
              <div className="chips">{SEASONS.map(([m, l]) => <button key={m} className="chip" aria-pressed={month === m} onClick={() => setMonth(m)}>{l}</button>)}</div>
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
            <p className="sortnow">ממוין לפי <b>{COLS.find(c => c[0] === sort.k)![1]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}. הכתובת והמספר במפה זהים לשאר הדפים. <span className="tag computed">חישוב</span></p>
            <table className="t">
              <thead><tr><th>דירוג</th>{COLS.map(([k, l]) => <th key={k} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}><button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : k === 'sun' || k === 'rise' ? -1 : 1 }))} title="מיון לפי העמודה">{l}<span className="arr" data-on={sort.k === k}>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '▲▼'}</span></button></th>)}<th>המקבץ הקרוב</th></tr></thead>
              <tbody>{rows.map((x, i) => (
                <tr key={x.n.id} data-id={x.n.id} className={sel.n.id === x.n.id ? 'sel' : ''} onClick={() => { setHome(x.n.id); setCluster(x.b.cluster) }} title="בחירת הבית בתוכנית">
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
