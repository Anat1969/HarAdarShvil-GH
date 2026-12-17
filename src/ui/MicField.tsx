import { useRef, useState } from 'react'
import { IcoMic } from '../icons'

interface Props { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; id?: string; type?: string }
/** A text field with a dictation button (Hebrew speech recognition, where the browser offers it) */
export default function MicField({ value, onChange, rows, placeholder, id, type = 'text' }: Props) {
  const [on, setOn] = useState(false)
  const rec = useRef<{ stop: () => void } | null>(null)
  const SR = typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Record<string, unknown> & { start: () => void; stop: () => void }) | undefined : undefined
  const toggle = () => {
    if (on) { rec.current?.stop(); return }
    if (!SR) return
    const r = new SR()
    r.lang = 'he-IL'; r.interimResults = false; r.continuous = true
    const base = value
    let said = ''
    r.onresult = (e: { resultIndex: number; results: { 0: { transcript: string }; isFinal: boolean }[] }) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript + ' '
      onChange((base ? base.trimEnd() + ' ' : '') + said.trim())
    }
    r.onend = () => setOn(false); r.onerror = () => setOn(false)
    rec.current = r; r.start(); setOn(true)
  }
  return (
    <div className="mic">
      {rows ? <textarea id={id} className="field" rows={rows} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} style={{ paddingInlineEnd: 34 }} />
        : <input id={id} className="field" type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} style={{ paddingInlineEnd: 34 }} />}
      <button type="button" className="micbtn" aria-pressed={on} onClick={toggle} disabled={!SR} title={SR ? (on ? 'לעצור הקלטה' : 'להכתיב בקול') : 'הדפדפן הזה לא תומך בהכתבה'} aria-label="הכתבה בקול"><IcoMic /></button>
    </div>
  )
}
