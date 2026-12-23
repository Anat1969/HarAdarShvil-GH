import { useMemo, useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import { focusRow } from '../ui/House'
import { addressOf, residentOf, setAddr, useAddresses, STREETS, typedBook, type Addr } from '../lib/address'
import { site, sideOf, polyDist, type Neighbour, type Pt } from '../lib/site'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'

const area = (p: Pt[]) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2
/** a house is in the first row when nothing stands between it and the blue line: no other house comes within 5 m of the shortest line from its outline to the boundary */
const NEAR = site.neighbours.filter(n => !n.public && n.dist < 45)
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
  ['family', 'שם המשפחה', 'משפחת'], ['owner', 'שם הבעלים', ''], ['plot', 'שטח מגרש', 'מ"ר'], ['built', 'שטח בנוי', 'מ"ר'], ['flat', 'שטח הדירה', 'מ"ר'], ['air', 'כיווני אוויר', 'מערב, דרום'],
]
/** rows pasted from the residents' Excel form: id, street, number, corrected address, family, owner, plot, built, flat, exposures, note */
function importRows(text: string): number {
  let done = 0
  for (const line of text.split(/\r?\n/)) {
    const c = line.split('\t').map(x => x.trim())
    const at = c.findIndex(x => /^\d{9}$/.test(x) && ROWS.some(r => r.n.id === x))
    if (at < 0) continue
    const [, , fix, family, owner, plot, built, flat, air, note] = c.slice(at + 1)
    const a: Addr = { family, owner, plot, built, flat, air, note }
    if (fix) { const st = STREETS.find(s => fix.includes(s)); const no = fix.replace(st ?? '', '').trim(); if (st) a.street = st; if (/\d/.test(no)) a.no = no }
    if (Object.values(a).some(Boolean)) { setAddr(c[at], Object.fromEntries(Object.entries(a).filter(e => e[1]))); done++ }
  }
  return done
}

export default function Streets() {
  const book = useAddresses()
  const [home, setHome] = useHome()
  const [all, setAll] = useLocal<boolean>('haradar.streets.all', false)
  const [copied, setCopied] = useState(false)
  const [paste, setPaste] = useState(''), [got, setGot] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => ROWS.filter(r => all || r.touch).map(r => ({ ...r, a: addressOf(r.n.id, book), res: residentOf(r.n.id, book) })), [book, all])
  const streets = useMemo(() => [...new Set(rows.map(r => r.a.street))].sort((a, b) => rows.filter(r => r.a.street === b && r.touch).length - rows.filter(r => r.a.street === a && r.touch).length), [rows])
  const shown = new Set(rows.map(r => r.n.id))
  const filled = rows.filter(r => r.res.family || r.res.owner).length
  const pick = (id: string) => { if (!shown.has(id)) setAll(true); setHome(id); setTimeout(() => focusRow(box.current, id), 60) }
  const copy = async () => {
    const head = ['מזהה', 'רחוב', 'מספר', 'תיקון כתובת', ...FIELDS.map(f => f[1]), 'הערה']
    const b = typedBook()
    const lines = ROWS.filter(r => b[r.n.id]).map(r => { const a = addressOf(r.n.id), x = b[r.n.id]; return [r.n.id, a.street, a.no, '', ...FIELDS.map(f => x[f[0]] ?? ''), x.note ?? ''].join('\t') })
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
            <div className="chips"><button className="chip" aria-pressed={!all} onClick={() => setAll(false)}>גובלים בקו הכחול</button><button className="chip" aria-pressed={all} onClick={() => setAll(true)}>כל הבתים עד 45 מטר</button></div>
            <a className="press" href="/docs/residents-form.xlsx" download="טופס-דיירים-רחובות-גובלים.xlsx">טופס אקסל לדיירים</a>
            <button className="press" onClick={copy}>{copied ? 'הועתק' : 'העתקת מה שמילאתי'}</button>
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
          <p className="small">צבע מלא: בית בשורה הראשונה, ששום בית אחר לא עומד בינו לבין הקו הכחול. צבע חלש: שורה שנייה, עד 45 מטר. המספר על הבית הוא מספר הבית. לחיצה על בית בוחרת את השורה שלו. <span className="tag reading">פרשנות</span> ההתאמה בין מספר לבית נעשתה לפי מפת המועצה, בדיוק של כ-8 מטר. שני מספרים על בית אחד הם בית דו משפחתי. מבוא הבוסתן 2 מופיע במפת המועצה, אבל אין לו בית במיפוי ולכן אין לו שורה.</p>
        </div>
        <div className="ws-side">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{ROWS.filter(r => r.touch).length}</span><div className="t">בתים גובלים בקו הכחול</div></div>
            <div className="stat"><span className="v">{ROWS.length}</span><div className="t">בתים עד 45 מטר</div></div>
            <div className="stat"><span className="v">{filled}</span><div className="t">שורות שמולא בהן שם</div></div>
          </div>
          <p className="small picked"><b>השמות לא מתפרסמים.</b> מה שממלאים כאן נשמר במכשיר הזה ובענן תחת המפתח הפרטי שלו, ואינו חלק מהאתר שאחרים רואים. מה שאפשר לחשב כבר מולא ומסומן.</p>
          <div className="stack" ref={box} style={{ gap: 14 }}>
            {streets.map(st => {
              const list = rows.filter(r => r.a.street === st).sort((a, b) => Number(b.touch) - Number(a.touch) || num(a.a.no) - num(b.a.no))
              return (
                <div key={st} className="card scroll" style={{ padding: 0 }}>
                  <p className="sortnow" style={{ borderInlineStart: `4px solid ${colorOf(st)}` }}><b>{st}</b>: <span className="num">{list.filter(r => r.touch).length}</span> בתים גובלים{all && <>, ועוד <span className="num">{list.filter(r => !r.touch).length}</span> בשורה השנייה</>}. ממוין לפי מספר הבית.</p>
                  <table className="t st">
                    <colgroup><col style={{ width: '23%' }} /><col style={{ width: '13%' }} /><col style={{ width: '13%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '12%' }} /><col style={{ width: '8%' }} /><col style={{ width: '7%' }} /></colgroup>
                    <thead><tr><th>רחוב ומספר</th>{FIELDS.map(f => <th key={f[0]}>{f[1]}</th>)}<th title="שטח קו המתאר של הבית לפי המיפוי. לא שטח בנוי">תכסית, מ"ר</th><th>עד הקו, מ'</th></tr></thead>
                    <tbody>{list.map(r => (
                      <tr key={r.n.id} data-id={r.n.id} className={(home?.id === r.n.id ? 'sel' : '') + (r.touch ? '' : ' dim2')} onClick={() => setHome(r.n.id)}>
                        <td className="nw">
                          <select className="in" value={r.a.street} onChange={e => setAddr(r.n.id, { street: e.target.value })} aria-label="רחוב" onClick={e => e.stopPropagation()}>{STREETS.map(s => <option key={s}>{s}</option>)}</select>
                          <input className="in no" value={r.a.no} placeholder="מס'" onChange={e => setAddr(r.n.id, { no: e.target.value })} aria-label="מספר בית" onClick={e => e.stopPropagation()} />
                        </td>
                        {FIELDS.map(f => <td key={f[0]}><input className="in" value={r.res[f[0]] ?? ''} placeholder={f[2]} onChange={e => setAddr(r.n.id, { [f[0]]: e.target.value })} aria-label={f[1]} onClick={e => e.stopPropagation()} /></td>)}
                        <td className="num nw" title={'מ' + sideOf(r.n.c) + ' לתוכנית'}>{Math.round(r.foot)}</td>
                        <td className="num nw"><b>{r.edge.toFixed(1)}</b></td>
                      </tr>))}</tbody>
                  </table>
                </div>
              )
            })}
          </div>
          <details className="card" style={{ padding: '10px 14px' }}>
            <summary><b>הזנה מהאקסל שחזר מהדיירים</b></summary>
            <p className="small">מסמנים באקסל את השורות המלאות, כולל העמודה הראשונה (מזהה), מעתיקים ומדביקים כאן. רק תאים מלאים נכנסים, ושום דבר לא נמחק.</p>
            <textarea className="in" style={{ width: '100%', minHeight: 70, border: '1px solid #d9d6cb' }} value={paste} onChange={e => setPaste(e.target.value)} aria-label="הדבקה מהאקסל" />
            <div className="row"><button className="press" onClick={() => { setGot(importRows(paste)); setPaste('') }}>הזנה לטבלה</button>{got !== null && <span className="small">הוזנו {got} שורות.</span>}</div>
          </details>
          <p className="small"><b>מה מולא מהאפליקציה:</b> רחוב ומספר <span className="tag reading">מפת המועצה</span>, תכסית הבית לפי OpenStreetMap <span className="tag computed">חישוב</span>, המרחק מהקו הכחול <span className="tag computed">חישוב, דיוק כ-2 מ'</span>, והצד של התוכנית שבו הבית עומד. <b>מה לא ידוע לאפליקציה:</b> שם המשפחה והבעלים, שטח המגרש, השטח הבנוי, שטח הדירה וכיווני האוויר. אלה לא הושלמו בהערכה. תכסית אינה שטח בנוי: היא שטח קו המתאר של הבית במבט מלמעלה.</p>
        </div>
      </div>
    </main>
  )
}
