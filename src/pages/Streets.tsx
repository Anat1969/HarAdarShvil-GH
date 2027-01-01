import { useMemo, useRef, useState } from 'react'
import { IcoDown } from '../icons'
import MapCanvas from '../ui/MapCanvas'
import { focusRow, HouseLinks, HouseSearch, useHouseSearch } from '../ui/House'
import { addressOf, residentOf, setAddr, useAddresses, unitsOf, STREETS, typedBook, isShared, isAdmin, isMine, refreshShared, sharedSyncedAt, sharedCount, type Addr } from '../lib/address'
import { groupLink, joinGroup, leavePhone } from '../lib/cloud'
import PhoneGate from '../ui/PhoneGate'
import Codes from '../ui/Codes'
import { site, sideOf, polyDist, type Neighbour, type Pt } from '../lib/site'
import { useHome } from '../lib/home'
import baked from '../data/addresses.json'
import { useLocal } from '../lib/route'

const area = (p: Pt[]) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2
/** a house is in the first row when nothing stands between it and the blue line: no other house comes within 5 m of the shortest line from its outline to the boundary */
/* every house of מבוא הבוסתן is listed, also the even side across the road, which is farther than 45 m: the street as a whole borders the plan */
const WHOLE = 'מבוא הבוסתן'
const NEAR = site.neighbours.filter(n => !n.public && (n.dist < 45 || (baked as Record<string, { street?: string }>)[n.id]?.street === WHOLE))
interface Row { n: Neighbour; edge: number; foot: number; touch: boolean }
const ROWS: Row[] = NEAR.map(n => {
  const k = polyDist(n.p, site.boundary)
  const blocked = k.d > 6 && NEAR.some(o => o.id !== n.id && polyDist(o.p, [k.a, k.b]).d < 5)
  return { n, edge: k.d, foot: area(n.p), touch: !blocked }
})
const COLOR: Record<string, string> = { 'מבוא הבוסתן': '#7a1f2b', 'נוף הרים': '#1b5e8f' }
const colorOf = (street: string) => COLOR[street] ?? '#6b5a2e'
const num = (s: string) => { const m = /\d+/.exec(s); return m ? +m[0] : 999 }
const FIELDS: [keyof Addr, string, string][] = [
  ['family', 'שם המשפחה', 'משפחת'], ['owner', 'שם הבעלים', ''], ['phone', 'טלפון', ''], ['plot', 'שטח מגרש', 'מ"ר'], ['built', 'שטח בנוי', 'מ"ר'], ['flat', 'שטח הדירה', 'מ"ר'], ['air', 'כיווני אוויר', 'מערב, דרום'],
]
/** the columns of the residents' Excel form, found by their headers; a pasted block with no header row is read in the form's own order */
const COLS: [keyof Addr | 'fix', string][] = [['street', 'רחוב'], ['no', 'מספר'], ['fix', 'תיקון'], ['family', 'שם המשפחה'], ['owner', 'שם הבעלים'], ['phone', 'טלפון'], ['plot', 'שטח מגרש'], ['built', 'שטח בנוי'], ['flat', 'שטח הדירה'], ['air', 'כיווני'], ['note', 'הערות']]
function importTable(rows: string[][]): number {
  let done = 0
  let map = new Map<string, number>(COLS.map((c, i) => [c[0], i + 1]))
  for (const row0 of rows) {
    const c = row0.map(x => (x ?? '').toString().trim())
    const h = c.findIndex(x => x.startsWith('מזהה'))
    if (h >= 0) { map = new Map(); COLS.forEach(([k, t]) => { const i = c.findIndex(x => x.startsWith(t)); if (i >= 0) map.set(k, i - h) }); continue }
    const idAt = c.findIndex(x => /^\d{9}(-[12])?$/.test(x) && ROWS.some(r => unitsOf(r.n.id).includes(x)))
    if (idAt < 0) continue
    const get = (k: string) => { const i = map.get(k); return i == null ? '' : c[idAt + i] ?? '' }
    const a: Addr = {}
    for (const k of ['family', 'owner', 'phone', 'plot', 'built', 'flat', 'air', 'note'] as const) { const v = get(k); if (v) a[k] = v }
    if (a.phone && /^[1-9]\d{8}$/.test(a.phone)) a.phone = '0' + a.phone
    const fix = get('fix')
    if (fix) { const st = STREETS.find(s => fix.includes(s)); const no = fix.replace(st ?? '', '').trim(); if (st) a.street = st; if (/\d/.test(no)) a.no = no }
    if (Object.keys(a).length) { setAddr(c[idAt], a); done++ }
  }
  return done
}
/** read every sheet of an .xlsx file into rows of text (the file is a zip of XML) */
async function readXlsx(file: File): Promise<string[][]> {
  const { unzipSync, strFromU8 } = await import('fflate')
  const z = unzipSync(new Uint8Array(await file.arrayBuffer()))
  const xml = (n: string) => new DOMParser().parseFromString(strFromU8(z[n]), 'application/xml')
  const strings = z['xl/sharedStrings.xml'] ? [...xml('xl/sharedStrings.xml').getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent ?? '').join('')) : []
  const out: string[][] = []
  for (const name of Object.keys(z).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()) {
    for (const row of xml(name).getElementsByTagName('row')) {
      const r: string[] = []
      for (const c of row.getElementsByTagName('c')) {
        const ref = c.getAttribute('r') ?? '', letters = ref.replace(/\d/g, '')
        const col = [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent ?? ''
        r[col < 0 ? r.length : col] = t === 's' ? strings[+v] ?? '' : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent ?? '').join('') : v
      }
      out.push(Array.from(r, x => x ?? ''))
    }
  }
  return out
}
export default function Streets() {
  const book = useAddresses()
  const [home, setHome] = useHome()
  const [all, setAll] = useLocal<boolean>('haradar.streets.all2', true)
  const hs = useHouseSearch()
  // the tables sort by any column; the default is the first row before the others, then by house number
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: 'street', dir: 1 })
  const SORTS: [string, string][] = [['street', 'רחוב'], ['no', 'מספר הבית'], ...FIELDS.map(f => [f[0] as string, f[1]] as [string, string]), ['foot', 'תכסית'], ['edge', 'המרחק מהקו הכחול']]
  const sb = (k: string, label: string) => <button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : 1 }))} title="מיון לפי העמודה">{label}<span className="arr" data-on={sort.k === k}>{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span></button>
  const th = (k: string, label: string, title?: string) => <th key={k} title={title} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>{sb(k, label)}</th>
  const [copied, setCopied] = useState(false)
  const [paste, setPaste] = useState(''), [got, setGot] = useState<number | null>(null), [linked, setLinked] = useState(false), [join, setJoin] = useState(''), [joinErr, setJoinErr] = useState(false)
  const shared = isShared()
  // names, phones and areas are private: the holder of the key sees all of them, a resident sees the row of the own home, and anyone else sees addresses only
  const adm = isAdmin(), cols = adm || shared
  const upload = async (f?: File) => { if (!f) return; try { setGot(importTable(await readXlsx(f))) } catch { setGot(-1) } }
  const box = useRef<HTMLDivElement>(null)
  // one row for each address: a two-family house gives two rows, one for each family
  const rows = useMemo(() => ROWS.filter(r => all || r.touch).flatMap(r => { const u = unitsOf(r.n.id, book); return u.map(key => ({ ...r, key, duo: u.length > 1, foot: r.foot / u.length, a: addressOf(key, book), res: isMine(key) ? residentOf(key, book) : {} as ReturnType<typeof residentOf> })) }), [book, all])
  const streets = useMemo(() => [...new Set(rows.map(r => r.a.street))].sort((a, b) => rows.filter(r => r.a.street === b && r.touch).length - rows.filter(r => r.a.street === a && r.touch).length), [rows])
  const shown = new Set(rows.map(r => r.n.id))
  const filled = rows.filter(r => r.res.family || r.res.owner).length
  const pick = (id: string) => { if (!shown.has(id)) setAll(true); setHome(id); setTimeout(() => focusRow(box.current, id), 60) }
  const copy = async () => {
    const head = ['מזהה', 'רחוב', 'מספר', 'תיקון כתובת', ...FIELDS.map(f => f[1]), 'הערות']
    const b = typedBook()
    const lines = ROWS.flatMap(r => unitsOf(r.n.id)).filter(k => b[k]).map(k => { const a = addressOf(k), x = b[k]; return [k, a.street, a.no, '', ...FIELDS.map(f => x[f[0]] ?? ''), x.note ?? ''].join('\t') })
    try { await navigator.clipboard.writeText([head.join('\t'), ...lines].join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { /* ignore */ }
  }
  return (
    <main className="page wide stack rise">
      <div className="ws">
        <div className="ws-head">
          <div>
            <div className="kicker">רחובות גובלים · מטרת הדף: מי גר על הקו הכחול, בית אחרי בית</div>
            <h1><mark>{ROWS.filter(r => r.touch).length} בתים</mark> גובלים בקו הכחול של התוכנית, במבוא הבוסתן ובנוף הרים</h1>
          </div>
          <p className="lead">הכתובות לפי <b>מפת היישוב של המועצה</b>. מה שהאפליקציה יודעת כבר מולא: כתובת, מרחק מהקו הכחול ותכסית הבית. את <b>שם המשפחה, הבעלים, השטחים וכיווני האוויר</b> ממלאים כאן או בטופס האקסל, ואפשר גם לתקן כתובת.</p>
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={!all} onClick={() => setAll(false)}>גובלים בקו הכחול</button><button className="chip" aria-pressed={all} onClick={() => setAll(true)}>כל הבתים, כולל הצד הזוגי</button></div>
            <a className="press primary" href="/docs/residents-form.xlsx" download="טופס-דיירים-רחובות-גובלים.xlsx" title="קובץ אקסל עם כל הכתובות, למילוי על ידי הדיירים: משפחה, בעלים, טלפון, שטחים וכיווני אוויר"><IcoDown />הורדת האקסל לדיירים</a>
            {adm && <>
            <label className="press" style={{ cursor: 'pointer' }}>העלאת אקסל מלא<input type="file" accept=".xlsx" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} /></label>
            <button className="press" onClick={copy}>{copied ? 'הועתק' : 'העתקת הטבלה המלאה'}</button>
            {got !== null && <span className="small">{got < 0 ? 'הקובץ לא נקרא. צריך קובץ xlsx.' : `הוזנו ${got} שורות.`}</span>}
            </>}
          </div>
        </div>
        <div className="ws-map">
          <MapCanvas scenario="existing" zones={false} half={150} home={home?.id} addr={140} onPick={pick} deps={[all, rows]} draw={({ ctx, X, Y }) => {
            for (const r of rows) {
              ctx.fillStyle = colorOf(r.a.street); ctx.globalAlpha = r.touch ? 0.95 : 0.45
              ctx.beginPath(); r.n.p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.fill()
              if (r.n.id === home?.id) { ctx.globalAlpha = 1; ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke() }
            }
            ctx.globalAlpha = 1
            ctx.strokeStyle = '#1c6fd6'; ctx.lineWidth = 3; ctx.beginPath(); site.boundary.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath(); ctx.stroke()
          }} />
          <div className="legend">
            {Object.entries(COLOR).map(([s, c]) => <span key={s}><i style={{ background: c }} />{s}</span>)}
            <span><i style={{ background: '#6b5a2e' }} />רחוב אחר</span><span><i style={{ background: '#1c6fd6' }} />הקו הכחול: גבול התוכנית</span><span><i style={{ background: '#8f8c82' }} />בתים רחוקים יותר</span>
          </div>
          <p className="small">צבע מלא: בית בשורה הראשונה, ששום בית אחר לא עומד בינו לבין הקו הכחול. צבע חלש: שורה שנייה עד 45 מטר, וכל שאר בתי מבוא הבוסתן, כולל המספרים הזוגיים שמעבר לכביש. המספר על הבית הוא מספר הבית. לחיצה על בית בוחרת את השורה שלו. <span className="tag reading">פרשנות</span> ההתאמה בין מספר לבית נעשתה לפי מפת המועצה, בדיוק של כ-8 מטר. בית דו משפחתי מסומן בקו של הקיר המשותף, ולכל אחת משתי הכתובות שלו יש תווית ושורה משלה. הקיר עובר לאורך הבניין. איזה צד שייך לאיזה מספר נקבע לפי כיוון עליית המספרים ברחוב. מבוא הבוסתן 2 מופיע במפת המועצה, אבל אין לו בית במיפוי ולכן אין לו שורה.</p>
        </div>
        <div className="ws-side">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{ROWS.filter(r => r.touch).length}</span><div className="t">בתים גובלים בקו הכחול</div></div>
            <div className="stat"><span className="v">{ROWS.flatMap(r => unitsOf(r.n.id, book)).length}</span><div className="t">כתובות ב-{ROWS.length} בניינים: עד 45 מטר, וכל מבוא הבוסתן</div></div>
            {adm && <div className="stat"><span className="v">{filled}</span><div className="t">שורות שמולא בהן שם</div></div>}
          </div>
          {home && shown.has(home.id) && <HouseLinks id={home.id} here="streets" />}
          {shared && !isAdmin()
            ? <div className="small picked"><b>נכנסת עם הטלפון והקוד של הבית.</b> מוצגים כאן הפרטים של הבית שלך בלבד, ומה שתתקני בשורה שלו נשמר ברשימה. בשאר השורות מוצגות כתובות בלבד. <button className="chip" onClick={leavePhone}>יציאה</button></div>
            : shared
            ? <div className="small picked stack" style={{ gap: 6 }}>
                <div><b>המכשיר מחובר לרשימה המשותפת.</b> כל מה שדייר ממלא דרך הקישור הפרטי נשמר מיד בענן ומופיע כאן, וגם מה שנכתב כאן מופיע אצלו. <b className="num">{sharedCount()}</b> כתובות מולאו עד עכשיו ברשימה. {sharedSyncedAt() ? <>נקרא לאחרונה ב-<span className="num">{new Date(sharedSyncedAt()).toLocaleTimeString('he-IL')}</span>, ומתעדכן מעצמו כל 20 שניות.</> : 'קורא את הרשימה...'}</div>
                <div className="row"><button className="press" onClick={async () => { try { await navigator.clipboard.writeText(groupLink()); setLinked(true); setTimeout(() => setLinked(false), 2500) } catch { /* ignore */ } }}>{linked ? 'הקישור הועתק' : 'העתקת הקישור הפרטי שלי'}</button><button className="press" onClick={refreshShared}>רענון עכשיו</button></div>
                <div>כדי לראות את הרשימה ממכשיר נוסף, פותחים בו פעם אחת את אותו קישור פרטי. מי שנכנס בלי הקישור רואה כתובות בלבד, ודייר שמקליד את הטלפון שלו רואה רק את הבית שלו.</div>
              </div>
            : <div className="small picked stack" style={{ gap: 6 }}>
                <PhoneGate what="בטבלה מוצגות כתובות בלבד. השמות והפרטים של המשפחות אינם גלויים." />
                <div><b>למנהלת הרשימה:</b> מדביקים כאן את הקישור הפרטי, והרשימה המלאה נפתחת.</div>
                <div className="row"><input className="in" style={{ flex: '1 1 220px', padding: '7px 10px', background: '#fff', direction: 'ltr' }} value={join} placeholder="הקישור הפרטי" aria-label="הדבקת הקישור הפרטי" onChange={e => { setJoin(e.target.value); setJoinErr(false) }} /><button className="press primary" onClick={() => setJoinErr(!joinGroup(join))}>פתיחת הרשימה המלאה</button></div>
                {joinErr && <div><b>לא נמצא מפתח בקישור.</b> צריך להדביק את הקישור המלא, כולל החלק שאחרי g=.</div>}
              </div>}
          {adm && <Codes />}
          <HouseSearch found={rows.filter(r => hs.hit(r.key)).length} total={rows.length} />
          <div className="stack" ref={box} style={{ gap: 14 }}>
            {(() => {
              const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
                if (sort.k === 'street') return (streets.indexOf(a.a.street) - streets.indexOf(b.a.street)) * sort.dir
                if (sort.k === 'no') return (num(a.a.no) - num(b.a.no) || a.a.no.localeCompare(b.a.no, 'he')) * sort.dir
                if (sort.k === 'foot' || sort.k === 'edge') return (a[sort.k] - b[sort.k]) * sort.dir
                const x = String(a.res[sort.k as keyof Addr] ?? ''), y = String(b.res[sort.k as keyof Addr] ?? '')
                if (!x || !y) return x ? -1 : y ? 1 : 0 // empty cells stay at the bottom, whichever way the column is sorted
                const nx = parseFloat(x), ny = parseFloat(y)
                return (sort.k !== 'family' && sort.k !== 'owner' && sort.k !== 'air' && isFinite(nx) && isFinite(ny) ? nx - ny : x.localeCompare(y, 'he')) * sort.dir
              }
              // one table for every address. Within a street: the first row before the others, then by house number.
              const list = rows.filter(r => hs.hit(r.key)).sort((a, b) => cmp(a, b) || streets.indexOf(a.a.street) - streets.indexOf(b.a.street) || Number(b.touch) - Number(a.touch) || num(a.a.no) - num(b.a.no) || a.a.no.localeCompare(b.a.no, 'he'))
              return (
                <div className="card scroll" style={{ padding: 0 }}>
                  <p className="sortnow">{streets.map(st => <span key={st} style={{ borderInlineStart: `4px solid ${colorOf(st)}`, paddingInlineStart: 5, marginInlineEnd: 10 }}><b>{st}</b> <span className="num">{rows.filter(r => r.a.street === st).length}</span></span>)}שורה לכל כתובת, ממוין לפי <b>{SORTS.find(c => c[0] === sort.k)![1]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}.{hs.q && <> מוצגות <b className="num">{list.length}</b> מתוך <span className="num">{rows.length}</span>.</>}</p>
                  <table className="t st">
                    <colgroup>{(cols ? [21, 11, 11, 14, 7, 7, 6, 10, 7, 6] : [52, 24, 24]).map((w, i) => <col key={i} style={{ width: w + '%' }} />)}</colgroup>
                    <thead><tr><th aria-sort={sort.k === 'street' || sort.k === 'no' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>{sb('street', 'רחוב')} {sb('no', 'מספר')}</th>{cols && FIELDS.map(f => th(f[0] as string, f[1]))}{th('foot', 'תכסית, מ"ר', 'שטח קו המתאר של הבית לפי המיפוי. לא שטח בנוי')}{th('edge', "עד הקו, מ'")}</tr></thead>
                    <tbody>{list.map(r => (
                      <tr key={r.key} data-id={r.n.id} data-unit={r.key} className={(home?.id === r.n.id ? 'sel' : '') + (r.touch ? '' : ' dim2')} onClick={() => { setHome(r.n.id); try { localStorage.setItem('haradar.unit', JSON.stringify(r.key)) } catch { /* ignore */ } }}>
                        <td className="nw" style={{ boxShadow: `inset -4px 0 0 ${colorOf(r.a.street)}` }}>
                          <select className="in" value={r.a.street} onChange={e => setAddr(r.key, { street: e.target.value })} aria-label="רחוב" disabled={!adm} onClick={e => e.stopPropagation()}>{STREETS.map(s => <option key={s}>{s}</option>)}</select>
                          <input className="in no" value={r.a.no} placeholder="מס'" onChange={e => setAddr(r.key, { no: e.target.value })} aria-label="מספר בית" readOnly={!adm} onClick={e => e.stopPropagation()} />
                        </td>
                        {cols && FIELDS.map(f => !isMine(r.key) ? <td key={f[0]} /> : <td key={f[0]}><input className="in" disabled={!adm && f[0] === 'phone'} value={r.res[f[0]] ?? ''} placeholder={f[2]} onChange={e => setAddr(r.key, { [f[0]]: e.target.value })} aria-label={f[1]} onClick={e => e.stopPropagation()} /></td>)}
                        <td className="num nw" title={(r.duo ? 'חצי מתכסית הבניין הדו משפחתי. ' : '') + 'מ' + sideOf(r.n.c) + ' לתוכנית'}>{Math.round(r.foot)}</td>
                        <td className="num nw"><b>{r.edge.toFixed(1)}</b></td>
                      </tr>))}</tbody>
                  </table>
                  {!list.length && <p className="small" style={{ padding: 10 }}>לא נמצאה שורה מתאימה לחיפוש.</p>}
                </div>
              )
            })()}
          </div>
          {adm && <details className="card" style={{ padding: '10px 14px' }}>
            <summary><b>הזנה בהדבקה, במקום העלאת קובץ</b></summary>
            <p className="small">מסמנים באקסל את השורות המלאות, כולל העמודה הראשונה (מזהה), מעתיקים ומדביקים כאן. רק תאים מלאים נכנסים, ושום דבר לא נמחק.</p>
            <textarea className="in" style={{ width: '100%', minHeight: 70, border: '1px solid #d9d6cb' }} value={paste} onChange={e => setPaste(e.target.value)} aria-label="הדבקה מהאקסל" />
            <div className="row"><button className="press" onClick={() => { setGot(importTable(paste.split(/\r?\n/).map(l => l.split('\t')))); setPaste('') }}>הזנה לטבלה</button></div>
          </details>}
          <p className="small"><b>מה מולא מהאפליקציה:</b> רחוב ומספר <span className="tag reading">מפת המועצה</span>, תכסית הבית לפי OpenStreetMap <span className="tag computed">חישוב</span>, המרחק מהקו הכחול <span className="tag computed">חישוב, דיוק כ-2 מ'</span>, והצד של התוכנית שבו הבית עומד. <b>מה לא ידוע לאפליקציה:</b> שם המשפחה והבעלים, שטח המגרש, השטח הבנוי, שטח הדירה וכיווני האוויר. אלה לא הושלמו בהערכה. תכסית אינה שטח בנוי: היא שטח קו המתאר של הבית במבט מלמעלה.</p>
        </div>
      </div>
    </main>
  )
}
