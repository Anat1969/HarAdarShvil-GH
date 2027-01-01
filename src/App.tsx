import { lazy, Suspense, createElement, useEffect } from 'react'
import { useRoute } from './lib/route'
import { useLock } from './lib/lock'
import { useProximity } from './lib/proximity'
import { IcoOpen, IcoHome, IcoCompare, IcoModel, IcoSun, IcoWind, IcoCar, IcoDoc, IcoSource, IcoCut, IcoAlt, IcoReply, IcoLaw } from './icons'
import Cover from './pages/Cover'
import Open from './pages/Open'
import Shade from './pages/Shade'
import Sections from './pages/Sections'
import Wind from './pages/Wind'
import Traffic from './pages/Traffic'
import Facilities from './pages/Facilities'
import Objection from './pages/Objection'
import Sources from './pages/Sources'
import Reply from './pages/Reply'
import Horaot from './pages/Horaot'
import Alt from './pages/Alt'
import Streets from './pages/Streets'
import Compare from './pages/Compare'
import Letters from './pages/Letters'

const Model = lazy(() => import('./pages/Model'))
declare const __SHA__: string

const NAV = [
  { href: '/open', label: 'פתיחה', icon: <IcoOpen /> },
  { href: '/streets', label: 'רחובות גובלים', icon: <IcoHome /> },
  { href: '/model', label: 'מודל', icon: <IcoModel /> },
  { href: '/sections', label: 'חתכים', icon: <IcoCut /> },
  { href: '/shade', label: 'צל', icon: <IcoSun /> },
  { href: '/wind', label: 'רוח', icon: <IcoWind /> },
  { href: '/traffic', label: 'תנועה', icon: <IcoCar /> },
  { href: '/facilities', label: 'מתקנים', icon: <IcoCut /> },
  { href: '/alt', label: 'חלופה תכנונית', icon: <IcoAlt /> },
  { href: '/compare', label: 'השוואה', icon: <IcoCompare /> },
  { href: '/horaot', label: 'הוראות התב"ע', icon: <IcoLaw /> },
  { href: '/objection', label: 'התנגדות', icon: <IcoDoc /> },
  { href: '/letters', label: 'מכתבים', icon: <IcoDoc /> },
  { href: '/reply', label: 'מענה', icon: <IcoReply /> },
  { href: '/sources', label: 'מקורות', icon: <IcoSource /> },
]

/** While the app is closed for building, this is all that anyone without the private link gets. */
export default function App() {
  const lock = useLock()
  if (lock === 'open') return <Shell />
  return (
    <main className="page" data-locked style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
      <div className="stack" style={{ gap: 14, alignItems: 'center' }}>
        <img src="./icon.svg" alt="" width={56} height={56} />
        <div className="small">מעל הבית</div>
        <h1 style={{ margin: 0 }}>{lock === 'wait' ? 'בודק...' : 'חסום לצורכי בנייה'}</h1>
      </div>
    </main>
  )
}

function Shell() {
  const route = useRoute()
  useProximity()
  const path = route.split('?')[0]
  // the bar scrolls sideways on a phone: keep the button of the open page in sight
  useEffect(() => { document.documentElement.dataset.topic = path.slice(1) || 'cover' }, [path])
  useEffect(() => { document.querySelector('.nav a[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [path])
  return (
    <>
      <header className="bar">
        <a className="brand" href="#/" aria-label="מעל הבית, לכריכה"><img src="./icon.svg" alt="" /><span>מעל הבית</span></a>
        <nav className="nav" aria-label="דפי האפליקציה">
          {NAV.map(n => <a key={n.href} href={'#' + n.href} title={n.label} aria-current={path === n.href ? 'page' : undefined}>{n.icon}<span>{n.label}</span></a>)}
        </nav>
        {createElement('ai-menu', { chat: 'https://claude.ai/code/session_018qeN1BFJ22BhgHZTXMJvQF' })}
      </header>
      {path === '/' && <Cover />}
      {path === '/open' && <Open />}
      {path === '/model' && <Suspense fallback={<main className="page"><p>טוען את המודל...</p></main>}><Model /></Suspense>}
      {path === '/sections' && <Sections />}
      {path === '/alt' && <Alt />}
      {path === '/streets' && <Streets />}
      {path === '/compare' && <Compare />}
      {path === '/shade' && <Shade />}
      {path === '/wind' && <Wind />}
      {path === '/traffic' && <Traffic />}
      {path === '/facilities' && <Facilities />}
      {path === '/horaot' && <Horaot />}
      {path === '/objection' && <Objection />}
      {path === '/letters' && <Letters />}
      {path === '/reply' && <Reply />}
      {path === '/sources' && <Sources />}
      {!['/', '/model'].includes(path) && <footer className="page foot" style={{ paddingTop: 0 }}><span>תוכנית 214-3-30, הר אדר. כל מספר מסומן במקורו: עובדה, חישוב, פרשנות או הנחה.</span><span className="num">גרסה {__SHA__}</span></footer>}
    </>
  )
}
