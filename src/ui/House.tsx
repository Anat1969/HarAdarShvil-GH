import { useState } from 'react'
import { addressOf, setAddr, useAddresses, STREETS, typedCount } from '../lib/address'
import { houseNo, site } from '../lib/site'
import { IcoCopy } from '../icons'

/** A house, by its address. The small badge is its number on the map, the same on every page. */
export function HouseName({ id, fallback }: { id: string; fallback?: string }) {
  useAddresses()
  const a = addressOf(id), n = houseNo(id)
  return <span className="hname"><span className="hnum num" title="המספר של הבית במפה">{n || '·'}</span><span>{a.street || fallback}{a.known ? <> <b className="num">{a.no}</b></> : <span className="hmiss" title="מספר הבית עוד לא הוזן"> מס' ?</span>}</span></span>
}
/** plain text, for titles and for canvas labels */
export const houseText = (id: string) => { const a = addressOf(id); return a.known ? a.text : `${a.street}, בית ${houseNo(id)} במפה` }

/** The resident fills in the house number once; the street can be corrected. */
export function AddressBox({ id }: { id: string }) {
  const book = useAddresses()
  const a = addressOf(id, book)
  const [msg, setMsg] = useState('')
  const copy = async () => {
    const lines = site.neighbours.filter(n => book[n.id]?.no).map(n => `בית ${houseNo(n.id)} במפה: ${addressOf(n.id, book).text}`)
    try { await navigator.clipboard.writeText(lines.join('\n')); setMsg(`הועתקו ${lines.length} כתובות`) } catch { setMsg('ההעתקה נחסמה') }
    setTimeout(() => setMsg(''), 2600)
  }
  return (
    <div className="addrbox">
      <span className="hnum num">{houseNo(id)}</span>
      <label>רחוב<select value={a.street} onChange={e => setAddr(id, { street: e.target.value })}>{STREETS.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>מספר הבית<input inputMode="numeric" size={4} value={a.no} placeholder="?" onChange={e => setAddr(id, { no: e.target.value.trim().slice(0, 6) })} /></label>
      {typedCount() > 0 && <button className="press" onClick={copy}><IcoCopy />העתקת הכתובות שמילאתי</button>}
      <span className="saved">{msg}</span>
      <p className="small">שם הרחוב נגזר מהרחוב הקרוב במפה (<span className="tag reading">פרשנות</span>), ואפשר לתקן. <b>מספר הבית נלקח מגוגל מפות</b>, רק כשהנקודה של הכתובת נופלת בתוך קו המתאר של הבית או צמוד אליו (<span className="tag reading">פרשנות</span>). בית שאין לו התאמה כזו מוצג בלי מספר, ואפשר להזין או לתקן כאן. התיקון נשמר במכשיר ובענן ומופיע בכל הדפים.</p>
    </div>
  )
}

/** The chosen house, by address, with the way to the same house on every other screen. The choice is kept on the device, so each screen opens on it. */
export function HouseLinks({ id, here, children }: { id: string; here: 'sections' | 'shade' | 'wind' | 'model' | 'streets'; children?: React.ReactNode }) {
  useAddresses()
  const L: [string, string][] = [['streets', 'כתובות ודיירים'], ['sections', 'חתך'], ['shade', 'צל'], ['wind', 'רוח'], ['model', 'מודל תלת ממדי']]
  return (
    <p className="small picked"><b>{houseText(id)}</b>{children ? <>: {children}</> : null} <span className="hlinks">אותו בית ב: {L.filter(l => l[0] !== here).map(([r, l]) => <a key={r} href={'#/' + r}>{l}</a>)}</span></p>
  )
}

/** bring the row of a house into view and flash it; the plan is sticky, so it stays in view beside the row */
export function focusRow(box: HTMLElement | null, id: string, flash = true) {
  requestAnimationFrame(() => {
    const el = box?.querySelector<HTMLElement>(`tr[data-id="${id}"]`); if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top < 70 || r.bottom > innerHeight - 10) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
    if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
  })
}
