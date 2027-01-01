import { useEffect, useState } from 'react'
import { resCodes, resCodeNew, entryLink } from '../lib/cloud'
import { useAddresses, whoOf } from '../lib/address'

const phones = (t: string) => t.split(/[;,/]/).map(s => s.replace(/\D/g, '')).filter(s => /^0\d{8,9}$/.test(s))
/** the message to the phone of a home: the link that enters at once, and the number and the code for typing */
const text = (address: string, ph: string, code: string) => `שלום, המכתבים של הבית שלכם (${address}) להתנגדות לתוכנית "מתחם חסידים" מוכנים: מכתב התנגדות ומכתב ירידת ערך, לעריכה ולהורדה.

כניסה ישירה:
${entryLink(ph, code)}

או באתר, עם הטלפון הזה והקוד האישי: ${code}

הקישור והקוד אישיים לבית שלכם. נא לא להעביר אותם הלאה.`

/** For the holder of the key: the code of each home, and a button that opens WhatsApp to the phone of that home with the message ready.
 *  The code reaches only the phone that the list holds for the home, which is what ties the person to the number. */
export default function Codes() {
  const book = useAddresses()
  const [codes, setCodes] = useState<Record<string, string> | null>(null)
  const [err, setErr] = useState(false)
  const load = () => resCodes().then(setCodes).catch(() => setErr(true))
  useEffect(() => { load() }, [])
  const rows = Object.keys(codes ?? {}).map(key => ({ key, who: whoOf(key, book), code: codes![key] })).filter(r => r.who.address && phones(r.who.phone).length)
    .sort((a, b) => a.who.address.localeCompare(b.who.address, 'he', { numeric: true }))
  return (
    <details className="card" style={{ padding: '10px 14px' }} data-codes onToggle={e => { if ((e.target as HTMLDetailsElement).open) load() }}>
      <summary><b>קודי כניסה למשפחות, ושליחה בווטסאפ</b></summary>
      <p className="small">לכל בית קוד של 6 ספרות. הכפתור פותח ווטסאפ <b>לטלפון של הבית</b>, עם הודעה מוכנה: קישור שנכנס לבד, והקוד. בית בלי טלפון לא מופיע כאן. קוד חדש מבטל את הקודם.</p>
      {err && <div className="note red">הקודים לא נקראו. מנסים שוב בעוד רגע.</div>}
      {codes && !rows.length && <p className="small">אין ברשימה בית עם טלפון.</p>}
      <div className="stack" style={{ gap: 6 }}>
        {rows.map(r => (
          <div key={r.key} className="row small" style={{ alignItems: 'center', gap: 8 }}>
            <span style={{ flex: '1 1 200px' }}><b>{r.who.address}</b> · {r.who.name}</span>
            <b className="num" style={{ direction: 'ltr', letterSpacing: 1 }}>{r.code}</b>
            {phones(r.who.phone).map(ph => <a key={ph} className="chip" target="_blank" rel="noreferrer" href={`https://wa.me/972${ph.slice(1)}?text=${encodeURIComponent(text(r.who.address, ph, r.code))}`}>ווטסאפ ל-<span className="num">{ph}</span></a>)}
            <button className="chip" onClick={() => { if (confirm('קוד חדש יבטל את הקוד שנשלח לבית הזה. להחליף?')) resCodeNew(r.key).then(load).catch(() => setErr(true)) }}>קוד חדש</button>
          </div>
        ))}
      </div>
    </details>
  )
}
