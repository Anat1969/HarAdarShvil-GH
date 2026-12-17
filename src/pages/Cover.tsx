import { createElement, useEffect, useRef, useState } from 'react'
import Section from '../ui/Section'
import { PLAN } from '../lib/facts'

const CONFIG = {
  name: 'מעל הבית',
  subtitle: 'מתחם חסידים, הר אדר',
  kicker: ['תוכנית 214-3-30', '90 דירות על ראש הגבעה'],
  haiku: ['שבע קומות עולות', 'מעל גג של רעפים', 'והשמש מתקצרת'],
  vision: 'שכונה שרואה את מה שמתוכנן מעליה לפני שהוא נבנה.',
  goal: 'להפוך את מסמכי התוכנית למודל, למספרים ולכתב התנגדות מנומק.',
  open: { label: 'פתיחה', href: '#/open' },
  video: null,
  share: { title: 'מעל הבית: מתחם חסידים, הר אדר', text: 'מודל תלת ממדי, הצללה, רוח ותנועה של תוכנית 214-3-30, ומחולל כתב התנגדות.' },
  credit: 'החתך מחושב ממסמכי התוכנית המופקדת ומהמדידה שבתשריט.',
  palette: { ink: '#1d1d1b', paper: '#ffffff', accent: '#7a1f2b', marker: '#ffe96b' },
}
/** the app's own art: the real cut from the houses in the west, through the terraced buildings, to the houses in the east */
function Art() {
  return <Section className="art" a={[-92, 51]} b={[28, 11]} animate height={380} />
}

export default function Cover() {
  const ref = useRef<HTMLElement>(null)
  const [shared, setShared] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    const check = () => { if (alive) setShared(!!customElements.get('app-cover')) }
    if (customElements.get('app-cover')) check()
    else { customElements.whenDefined('app-cover').then(check); setTimeout(() => { if (alive) setShared(s => (s === null ? false : s)) }, 1800) }
    return () => { alive = false }
  }, [])
  useEffect(() => { if (shared && ref.current) (ref.current as unknown as { config: unknown }).config = CONFIG }, [shared])
  const share = async () => {
    const data = { title: CONFIG.share.title, text: CONFIG.share.text, url: location.href.split('#')[0] }
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); alert('הקישור הועתק') } } catch { /* cancelled */ }
  }
  if (shared) return <main className="page" style={{ paddingTop: 'calc(var(--bar) + 4px)' }}>{createElement('app-cover', { ref, style: { '--topbar-h': '52px' } }, <div slot="art" style={{ display: 'grid', alignItems: 'center', padding: '4%' }}><Art /></div>)}</main>
  if (shared === null) return <main className="cover" aria-busy="true" />
  return (
    <main className="cover">
      <div className="txt">
        <div><div className="kicker">תוכנית {PLAN.number} · {PLAN.units} דירות על ראש הגבעה</div><h1>מעל הבית</h1><p className="lead">מתחם חסידים, הר אדר</p></div>
        <p className="haiku">{CONFIG.haiku.map(l => <span key={l}>{l}</span>)}</p>
        <div className="vg"><p><b>החזון: </b>{CONFIG.vision}</p><p><b>המטרה: </b>{CONFIG.goal}</p></div>
        <div className="row acts"><a className="press primary" href="#/open">פתיחה</a><button className="press" onClick={share}>שיתוף</button></div>
      </div>
      <Art />
    </main>
  )
}
