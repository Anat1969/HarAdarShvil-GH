import { useState } from 'react'
import { enterPhone } from '../lib/cloud'

/** The way in for a resident: the phone number that the list holds for the family. The server answers with that home only. */
export default function PhoneGate({ what }: { what: string }) {
  const [v, setV] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (busy) return
    setBusy(true); setMsg('')
    const r = await enterPhone(v)
    setBusy(false)
    if (r === 'none') setMsg('המספר לא נמצא ברשימה. בודקים שהוקלד נכון, ואם כן פונים לענת כדי שתוסיף אותו.')
    if (r === 'wait') setMsg('יותר מדי ניסיונות, או תקלה בחיבור. אפשר לנסות שוב בעוד שעה.')
  }
  return (
    <div className="card stack noprint" data-gate>
      <h3>כניסה עם מספר הטלפון שלך</h3>
      <p className="small">{what} <b>כל משפחה רואה רק את הבית שלה.</b> מקלידים את מספר הטלפון שנמסר לרשימת הדיירים.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); go() }}>
        <input className="field num" type="tel" inputMode="tel" autoComplete="tel" style={{ flex: '1 1 200px', direction: 'ltr' }} value={v} placeholder="05X-XXXXXXX" aria-label="מספר הטלפון שלך" onChange={e => setV(e.target.value)} />
        <button className="press primary" type="submit" disabled={busy}>{busy ? 'בודק...' : 'כניסה'}</button>
      </form>
      {msg && <div className="note red">{msg}</div>}
    </div>
  )
}
