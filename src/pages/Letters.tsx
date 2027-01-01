import { useEffect, useMemo, useRef, useState } from 'react'
import { useAddresses, whoOf, isShared } from '../lib/address'
import { joinGroup } from '../lib/cloud'
import { site } from '../lib/site'
import { useLocal } from '../lib/route'
import { useHome } from '../lib/home'
import { profileOf, personalLetter, valueLetter, letterStyle, reasonsOf, valueRange } from '../lib/letter'
import { saveDocx } from '../lib/docx'
import { IcoDown, IcoPrint } from '../icons'

/** The letters of the families, one home at a time. The page opens from the private link of the group (#/letters?g=<key>): the names come from the
 *  shared residents' list, so whoever enters without the link sees no name. Each home gets its own figures, its own wording and its own build.
 *  The letter is edited on the page or in Word, and the download is what stands on the page at that moment. */
type Kind = 'personal' | 'value'
const KINDS: [Kind, string][] = [['personal', 'מכתב התנגדות'], ['value', 'מכתב ירידת ערך']]
const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
const order = (t: string) => { const m = /^(.*?)\s*(\d+)/.exec(t); return m ? [m[1], Number(m[2])] as const : [t, 0] as const }

export default function Letters() {
  const book = useAddresses()
  const [sel, setSel] = useLocal<string>('haradar.letter', '')
  const [kind, setKind] = useState<Kind>('personal')
  const [join, setJoin] = useState('')
  const [msg, setMsg] = useState('')
  const [, setHome] = useHome()
  const paper = useRef<HTMLDivElement>(null)
  // every home of the list that has a name, in the order of the street
  const homes = useMemo(() => Object.keys(book).filter(k => site.neighbours.some(n => n.id === k.split('-')[0])).map(k => ({ key: k, who: whoOf(k, book) }))
    .filter(h => h.who.name && h.who.address).sort((a, b) => { const x = order(a.who.address), y = order(b.who.address); return x[0].localeCompare(y[0], 'he') || x[1] - y[1] || a.key.localeCompare(b.key) }), [book])
  const cur = homes.find(h => h.key === sel) ?? null
  const prof = useMemo(() => (cur ? profileOf(cur.key.split('-')[0], cur.who.address.replace(/\s+\S+$/, '')) : null), [cur?.key, cur?.who.address])
  const html = (k: Kind) => (cur && prof ? (k === 'personal' ? personalLetter : valueLetter)(cur.who, prof, today(), cur.key) : '')
  const st = letterStyle(cur?.key ?? '')
  useEffect(() => { if (paper.current) paper.current.innerHTML = html(kind) }, [cur?.key, kind, prof, cur?.who.name, cur?.who.phone])
  const file = (k: Kind) => `${k === 'personal' ? 'התנגדות' : 'ירידת ערך'} ${cur?.who.address ?? ''}`
  const say = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 4000) }
  const one = () => { saveDocx(paper.current?.innerHTML || html(kind), file(kind), st); say('הקובץ ירד. אפשר לפתוח אותו ב-Word, ב-Google Docs או בטלפון, ולערוך.') }
  const both = () => {
    KINDS.forEach(([k], i) => setTimeout(() => saveDocx(k === kind ? paper.current?.innerHTML || html(k) : html(k), file(k), st), i * 500))
    say('ירדו שני קבצים: מכתב ההתנגדות ומכתב ירידת הערך.')
  }
  const val = prof ? valueRange(prof) : null
  return (
    <main className="page stack rise">
      <div className="noprint">
        <div className="kicker">מכתבים · מטרת הדף: כל משפחה מורידה את שני המכתבים שלה, עורכת ושולחת</div>
        <h1><mark>מכתב לכל בית</mark>, לפי המיקום שלו מול המתחם</h1>
      </div>
      {!isShared() ? (
        <div className="card stack noprint">
          <div className="note">הדף נפתח מהקישור הפרטי שנשלח בקבוצה. בלי הקישור אין כאן שמות ואין מכתבים.</div>
          <div className="row"><input className="field" style={{ flex: '1 1 220px', direction: 'ltr' }} value={join} placeholder="הקישור הפרטי" aria-label="הדבקת הקישור הפרטי" onChange={e => setJoin(e.target.value)} /><button className="press primary" onClick={() => { if (!joinGroup(join)) say('לא נמצא מפתח בקישור שהודבק') }}>חיבור</button></div>
          {msg && <div className="small">{msg}</div>}
        </div>
      ) : (
        <div className="work">
          <div className="steps noprint">
            <div className="card stack">
              <h3>1. בוחרים את הבית</h3>
              {homes.length === 0 && <p className="small">הרשימה נטענת. אם היא נשארת ריקה, ממלאים שם משפחה בדף "רחובות גובלים".</p>}
              <div className="chips" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                {homes.map(h => <button key={h.key} className="chip" style={{ textAlign: 'start', padding: '7px 10px' }} aria-pressed={h.key === sel} onClick={() => { setSel(h.key); setHome(h.key.split('-')[0]) }}><b>{h.who.address}</b> · {h.who.name}</button>)}
              </div>
            </div>
            <div className="card stack">
              <h3>2. קוראים ומתקנים</h3>
              <p className="small">המכתב נבנה מהנתונים של הבית: מרחק, גובה, שמש וכיוון. <b>אפשר לתקן אותו כאן, ישר על הדף</b>, או אחרי ההורדה. כדאי להוסיף משפט אישי: אילו חדרים פונים למתחם, ומה רואים היום מהחצר.</p>
              <h3>3. מורידים, חותמים ושולחים</h3>
              <p className="small">הקובץ הוא Word רגיל, שנפתח גם בטלפון. <b>ההערכה של ירידת הערך היא של המתנגדים, ואינה חוות דעת של שמאי.</b> לפני שליחה מאמתים את הנמען ואת המועד מול ההודעה על ההפקדה.</p>
            </div>
          </div>
          <div className="stack">
            {!cur ? <div className="note noprint">בוחרים בית מהרשימה, והמכתב שלו מופיע כאן.</div> : <>
              <div className="row noprint">
                <div className="chips grow">{KINDS.map(([k, l]) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
                <button className="press primary" onClick={one} title="הורדת המכתב שעל הדף כקובץ Word"><IcoDown />Word לעריכה</button>
                <button className="press" onClick={both} title="הורדת שני המכתבים"><IcoDown />שני המכתבים</button>
                <button className="press" onClick={() => window.print()} title="הדפסה או שמירה כ-PDF"><IcoPrint />PDF</button>
              </div>
              <div className="small picked noprint">{msg || <>המכתב של <b>{cur.who.address}</b>, {cur.who.name}: <b className="num">{prof ? reasonsOf(prof).length : 0}</b> נימוקים שנגזרים מהמיקום של הבית{val && <>, וירידת ערך מוערכת של <b className="num">{val.lo}%</b> לפחות</>}.</>}</div>
              <div ref={paper} className="paper" contentEditable suppressContentEditableWarning dir="rtl" lang="he" aria-label="המכתב, ניתן לעריכה" style={{ fontFamily: `'${st.font}', 'David Libre', serif` }} />
            </>}
          </div>
        </div>
      )}
    </main>
  )
}
