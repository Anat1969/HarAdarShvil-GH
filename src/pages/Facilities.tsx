import { useRef, useState } from 'react'
import { focusRow } from '../ui/House'
import MapCanvas from '../ui/MapCanvas'
import { site, centroid, type Pt } from '../lib/site'
import { HEAD } from '../lib/traffic'

type Level = 'עובדה' | 'פרשנות' | 'הנחה'
interface Layer { id: string; name: string; color: string; level: Level; where: string; src: string }

/** The engineering facilities that the plan documents mention, with the location the documents give (or do not give) */
const LAYERS: Layer[] = [
  { id: 'open', name: 'שצ"פ: עד 5% תכסית למתקנים הנדסיים', color: '#aad746', level: 'עובדה', where: 'כל שטח ציבורי פתוח. כ-90 מ"ר בכל אחד ממגרשים 2022 ו-2023 (חישוב). המיקום בתוך המגרש לא נקבע.', src: 'ההוראות, סעיף 4.1' },
  { id: 'detent', name: 'מתקני השהיה וריסון', color: '#1c6fd6', level: 'פרשנות', where: 'בסמוך לפינה הצפונית ולרחבת הסיבוב. סימון משוער לפי קריאת תשריט הניקוז, לא לפי מידה.', src: 'תשריט ניקוז, קופלוביץ 2/2026' },
  { id: 'pipe', name: 'קו ניקוז Ø40 אל רחוב נוף הרים', color: '#0b8f8f', level: 'פרשנות', where: 'מהפינה הצפון-מערבית לאורך הגבול, במורד לכיוון בתים קיימים. תוואי סכמטי.', src: 'תשריט ניקוז' },
  { id: 'pump', name: 'בורות שאיבה בחניונים', color: '#7a1f2b', level: 'עובדה', where: 'בנקודה הנמוכה של כל חניון תת-קרקעי, עם משאבות טבולות. הנקודה לא נקבעה, ולכן מסומן כל הבניין.', src: 'נספח הניקוז, סעיף יט; סעיף 4.7' },
  { id: 'trafo', name: 'חדר שנאים', color: '#f3c623', level: 'פרשנות', where: 'בפינה הדרום-מזרחית, צמוד לגבול, ליד הכיכר: סימון צהוב במפת הסביבה. מפה 42 מציגה מרחק 10.54 מ\' מפינת מגרש 1104, ומיקומו המדויק לא מסומן בה. בהוראות: "ככל שיידרש" ובאישור חברת החשמל.', src: 'מסמך סביבתי, מפות 13 ו-42' },
  { id: 'build3005', name: 'מבנה קטן במגרש 3005', color: '#8a6d3b', level: 'פרשנות', where: 'מלבן קטן בפינה הצפון-מערבית של שצ"פ וחניה 3005. התווית אינה קריאה, ואולי מדובר במבנה טכני.', src: 'תכנית בינוי' },
]
const OFFMAP = [
  ['תחנת שאיבת ביוב קיימת', 'מחוץ לתכנית. נמצאת "בקצה המערבי" במסמך אחד ו"בקצה הצפון-מערבי" באחר, ולכן אי אפשר למקם אותה בלי להמציא.', 'עובדה (הסתירה), מיקום לא ידוע'],
  ['מאגרי מים 1,000 ו-2,000 מ"ק', 'קיימים מחוץ לתכנית. חיבור חדש לקו 4 אינץ\' ברחוב נוף הרים.', 'עובדה'],
  ['מאספי ביוב (שלושה)', 'בתוואי הכביש ובין הבניינים, ומשם לרחוב נוף הרים. התוואי המדויק לא נקרא.', 'עובדה (קיום), תוואי לא נקרא'],
]
const aptB = site.buildings.filter(b => b.kind === 'apt')
const PIPE: Pt[] = [[-19, 92], [-21, 72], [-31, 50], [-47, 16], [-62, 3]]
/** where each facility is drawn: a click on the plan near one of these points chooses its row in the table */
const ANCHORS: Record<string, Pt[]> = {
  open: site.zones.filter(z => z.kind === 'open').map(z => centroid(z.p)), detent: [[4, 80], [HEAD.c[0] - 14, HEAD.c[1] + 6]], pipe: PIPE,
  pump: aptB.map(b => centroid(b.p)), trafo: [[76, -104]], build3005: [[-12, -60]],
}

export default function Facilities() {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(LAYERS.map(l => [l.id, true])))
  const [solo, setSolo] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const flip = (id: string) => { setSolo(null); setOn(o => ({ ...o, [id]: !o[id] })) }
  /** what is drawn: one chosen facility alone, or every layer that is switched on */
  const vis: Record<string, boolean> = solo ? { [solo]: true } : on
  const choose = (id: string) => { setSolo(v => (v === id ? null : id)); focusRow(box.current, id) }
  const onPoint = (x: number, y: number) => {
    let best: string | null = null, bd = 16
    for (const l of LAYERS) if (on[l.id]) for (const a of ANCHORS[l.id]) { const d = Math.hypot(a[0] - x, a[1] - y); if (d < bd) { bd = d; best = l.id } }
    if (best) choose(best); else setSolo(null)
  }
  return (
    <main className="page wide stack rise">
      <div className="ws">
      <div className="ws-head">
      <div>
        <div className="kicker">מתקנים הנדסיים · מטרת הדף: איפה התוכנית שמה אותם, ואיפה היא שותקת</div>
        <h1><mark>אין מגרש ייעודי</mark> למתקנים הנדסיים, והם מוצבים בין הבתים ובתוך השצ"פים</h1>
      </div>
      <p className="lead">התוכנית לא מגדירה ייעוד קרקע למתקנים הנדסיים. ההוראות מתירות אותם <b>בשטח הציבורי הפתוח</b> ובדרכים, והמיקום נקבע <b>אחרי</b> ההתנגדויות. השכבות כאן מסמנות מה המסמכים כן אומרים, ובכל פריט רשומה רמת הידע שלו.</p>
      </div>
        <div className="ws-map">
          <MapCanvas scenario="appendix" half={125} cx={0} cy={5} deps={[on, solo]} addr={140} onPoint={onPoint} draw={({ ctx, X, Y, s }) => {
            const poly = (p: Pt[]) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.closePath() }
            const tag = (t: string, x: number, y: number, col: string) => { ctx.font = '500 17px "IBM Plex Sans Hebrew"'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(247,246,241,.95)'; ctx.lineWidth = 5; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y) }
            const dot = (p: Pt, col: string, r = 9, sq = false) => { ctx.fillStyle = col; ctx.strokeStyle = '#1c1c1a'; ctx.lineWidth = 1.5; ctx.beginPath(); if (sq) ctx.rect(X(p[0]) - r, Y(p[1]) - r, 2 * r, 2 * r); else ctx.arc(X(p[0]), Y(p[1]), r, 0, 7); ctx.fill(); ctx.stroke() }
            if (vis.open) for (const z of site.zones) if (z.kind === 'open') { ctx.save(); poly(z.p); ctx.clip(); ctx.fillStyle = 'rgba(170,215,70,.55)'; ctx.fillRect(0, 0, 900, 900); ctx.strokeStyle = '#4c7a12'; ctx.lineWidth = 1.5; for (let k = -900; k < 1800; k += 14) { ctx.beginPath(); ctx.moveTo(k, 900); ctx.lineTo(k + 900, 0); ctx.stroke() } ctx.restore() }
            if (vis.pump) for (const b of aptB) { poly(b.p); ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 3; ctx.setLineDash([8, 5]); ctx.stroke(); ctx.setLineDash([]); const c = centroid(b.p); dot(c, '#7a1f2b', 7, true); tag('בור שאיבה', X(c[0]), Y(c[1]) - 14, '#7a1f2b') }
            if (vis.pipe) { const path = PIPE; ctx.strokeStyle = '#0b8f8f'; ctx.lineWidth = 4; ctx.setLineDash([10, 6]); ctx.beginPath(); path.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1])))); ctx.stroke(); ctx.setLineDash([]); tag('Ø40, תוואי סכמטי', X(-52), Y(34), '#0b8f8f') }
            if (vis.detent) { for (const p of [[4, 80], [HEAD.c[0] - 14, HEAD.c[1] + 6]] as Pt[]) { dot(p, '#1c6fd6', 11); tag('השהיה', X(p[0]), Y(p[1]) - 17, '#1c6fd6') } }
            if (vis.trafo) { const p: Pt = [76, -104]; dot(p, '#f3c623', 10, true); tag('חדר שנאים', X(p[0]) - 6 * s, Y(p[1]) + 28, '#7a5b00') }
            if (vis.build3005) { const p: Pt = [-12, -60]; dot(p, '#8a6d3b', 8, true); tag('מבנה, מגרש 3005', X(p[0]), Y(p[1]) + 24, '#5c4a28') }
          }} />
          <div className="legend pick" role="group" aria-label="מקרא: שכבות המתקנים">
            {LAYERS.map(l => <button key={l.id} className="lg" aria-pressed={solo ? solo === l.id : on[l.id]} onClick={() => flip(l.id)} title="הצגה או הסתרה של השכבה בתוכנית"><i style={{ background: l.color }} />{l.name}</button>)}
            {solo && <button className="press" onClick={() => setSolo(null)}>הצגת הכול</button>}
          </div>
          <p className="small">תוכנית בקנה מידה, צפון למעלה. <b>המיקומים המסומנים כפרשנות משוערים</b>: הם נקראו מתשריטים סרוקים, ללא מידות, ואינם מיועדים למדידה. פריט שהמסמכים לא ממקמים בכלל לא צויר.</p>
        </div>
        <div className="ws-side">
        <p className="small picked">לחיצה על שורה בטבלה או על סימון בתוכנית <b>מציגה את המתקן הזה לבדו</b>. לחיצה על שכבה במקרא מדליקה ומכבה אותה. המספרים על הבתים הם מספרי הבית.</p>
        <div className="card scroll" style={{ padding: 0 }} ref={box}>
          <table className="t">
            <thead><tr><th>מתקן</th><th>מה המסמכים קובעים</th><th>רמת ידע</th><th>מקור</th></tr></thead>
            <tbody>{LAYERS.map(l => <tr key={l.id} data-id={l.id} className={solo === l.id ? 'sel' : ''} style={{ opacity: vis[l.id] ? 1 : 0.45 }} onClick={() => choose(l.id)} title="הצגת המתקן לבדו בתוכנית"><td><i style={{ background: l.color, display: 'inline-block', width: 10, height: 10, marginInlineEnd: 6 }} /><b>{l.name}</b></td><td>{l.where}</td><td>{l.level}</td><td className="small">{l.src}</td></tr>)}</tbody>
          </table>
        </div>
      <div className="card stack">
        <h2>מתקנים שלא ניתן למקם במפה</h2>
        <table className="t"><thead><tr><th>מתקן</th><th>למה אין נקודה</th><th>רמת ידע</th></tr></thead><tbody>{OFFMAP.map(r => <tr key={r[0]} style={{ cursor: 'default' }}><td><b>{r[0]}</b></td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table>
      </div>
        </div>
      </div>
      <p className="small">הדרישה שעולה מכאן, והיא מנוסחת גם במסמך ההתנגדות: לקבוע בתשריט מגרש ייעודי למתקנים, ולהציג מרחק מחזיתות מגורים, מבית הספר ומשטחי משחק. <b>הנחיית הסביבה</b> הקיימת היא 5 מטר לפחות מחזית מגורים, והיא הנחיה ולא הוראה.</p>
    </main>
  )
}
