import { useState } from 'react'
import { enterPhone } from '../lib/cloud'

/** The way in for a resident: the phone number that the list holds for the home, and the code that was sent to that phone.
 *  The server answers with that home only. */
export default function PhoneGate({ what }: { what: string }) {
  const [v, setV] = useState('')
  const [c, setC] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (busy) return
    setBusy(true); setMsg('')
    const r = await enterPhone(v, c)
    setBusy(false)
    if (r === 'none') setMsg('המספר והקוד לא תואמים לבית ברשימה. בודקים שהוקלדו נכון. מי שלא קיבל קוד פונה לענת.')
    if (r === 'wait') setMsg('יותר מדי ניסיונות, או תקלה בחיבור. אפשר לנסות שוב בעוד שעה.')
  }
  return (
    <div className="card stack noprint" data-gate>
      <h3>כניסה עם הטלפון והקוד האישי</h3>
      <p className="small">{what} <b>כל משפחה רואה רק את הבית שלה.</b> מקלידים את מספר הטלפון, ואת הקוד בן 6 הספרות שנשלח אליו בווטסאפ. הקישור שבהודעה נכנס לבד.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); go() }}>
        <input className="field num" type="tel" inputMode="tel" autoComplete="tel" style={{ flex: '2 1 180px', direction: 'ltr' }} value={v} placeholder="05X-XXXXXXX" aria-label="מספר הטלפון שלך" onChange={e => setV(e.target.value)} />
        <input className="field num" inputMode="numeric" autoComplete="one-time-code" maxLength={7} style={{ flex: '1 1 110px', direction: 'ltr' }} value={c} placeholder="קוד, 6 ספרות" aria-label="הקוד האישי" onChange={e => setC(e.target.value)} />
        <button className="press primary" type="submit" disabled={busy}>{busy ? 'בודק...' : 'כניסה'}</button>
      </form>
      {msg && <div className="note red">{msg}</div>}
    </div>
  )
}
