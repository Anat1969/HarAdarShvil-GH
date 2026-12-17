import { useMemo } from 'react'
import Section from '../ui/Section'
import { PLAN } from '../lib/facts'
import { site, ground, centroid, apartments } from '../lib/site'
import { analyse } from '../lib/shadow'
import { useLocal } from '../lib/route'
import { IcoModel, IcoCut, IcoSun, IcoWind, IcoCar, IcoDoc, IcoSource } from '../icons'

function addDays(iso: string, n: number): Date | null {
  const d = new Date(iso + 'T12:00:00')
  if (isNaN(d.valueOf())) return null
  d.setDate(d.getDate() + n); return d
}

export default function Open() {
  const [pub, setPub] = useLocal<string>('haradar.published', '')
  const res = useMemo(() => analyse('appendix'), [])
  const hit = res.filter(r => r.winter.lost >= 1)
  const worst = res[0]
  const top = Math.max(...apartments.map(b => b.top))
    const topWest = Math.max(...apartments.filter(b => b.plot === 1106).map(b => b.top))
  const westLow = Math.min(...site.neighbours.filter(n => n.dist < 40 && n.c[0] < -30).map(n => n.ground))
  const tallest = apartments.reduce((m, b) => { const lows = Math.min(...b.p.map(q => ground(q[0], q[1]))); return Math.max(m, b.top - lows) }, 0)
  const deadline = pub ? addDays(pub, PLAN.depositDays) : null
  const left = deadline ? Math.ceil((deadline.valueOf() - Date.now()) / 864e5) : null
  void centroid
  return (
    <main className="page stack rise">
      <div className="golden">
        <div className="stack">
          <div>
            <div className="kicker">תוכנית {PLAN.number} · הופקדה להתנגדויות ל-{PLAN.depositDays} יום</div>
            <h1>{PLAN.units} דירות ועד 7 קומות, <mark>על קרקע חקלאית</mark> בלב שכונת צמודי קרקע</h1>
          </div>
          <p className="lead">התוכנית משנה ייעוד של <b className="num">{PLAN.areaDunam}</b> דונם מחקלאי למגורים. המסמך הסביבתי שלה מזכיר בכותרת "רוחות והצללה", ואין בו <b>ניתוח הצללה</b>, אין בו <b>נפחי תנועה</b> ואין בו <b>הדמיה</b> אחת. האפליקציה משלימה את החסר מתוך מסמכי התוכנית עצמם.</p>
          <div className="stats">
            <div className="stat"><span className="v">{PLAN.units}</span><span className="u">דירות</span><div className="t">בחמישה בניינים ובחמישה בתים</div><div className="s">80 בבנייה רוויה, 10 בדו משפחתי. <span className="tag fact">עובדה</span></div></div>
            <div className="stat"><span className="v">25</span><span className="u">מטר</span><div className="t">גובה הבנייה המותר במגרש 1106</div><div className="s">7 קומות: 2 מעל הכניסה ו-5 מתחתיה. <span className="tag fact">עובדה</span></div></div>
            <div className="stat"><span className="v">{Math.round(topWest - westLow)}</span><span className="u">מטר</span><div className="t">מהחצרות במערב עד קצה הגג</div><div className="s">גג ב-<span className="num">+{topWest.toFixed(0)}</span>, קרקע ב-<span className="num">+{westLow.toFixed(0)}</span>. <span className="tag computed">חישוב</span></div></div>
            <div className="stat"><span className="v">{hit.length}</span><span className="u">בתים</span><div className="t">מאבדים שעה ומעלה של שמש בחורף</div><div className="s">ב-21 בדצמבר, לפי נספח הבינוי. <span className="tag computed">חישוב</span></div></div>
          </div>
        </div>
        <div className="card stack">
          <h3>כמה זמן נשאר להתנגד</h3>
          <p className="small">ההחלטה להפקיד התקבלה ב{PLAN.depositDecision}, והמסמכים נחתמו ב-{PLAN.signed}. את <b>{PLAN.depositDays} הימים</b> סופרים ממועד פרסום ההודעה על ההפקדה, והמועד הזה לא כתוב במסמכים.</p>
          <div><label className="lab" htmlFor="pub">תאריך פרסום ההודעה על ההפקדה (מהעיתון או מלוח המודעות)</label><input id="pub" className="field" type="date" value={pub} onChange={e => setPub(e.target.value)} /></div>
          {deadline ? (
            <div className={'note ' + (left! < 14 ? 'red' : 'green')}>המועד האחרון להגשה: <b>{deadline.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. {left! >= 0 ? <>נשארו <b className="num">{left}</b> ימים.</> : <>המועד חלף. אפשר לבקש <b>הארכת מועד</b> מנומקת.</>}</div>
          ) : <div className="note">בלי התאריך הזה אי אפשר לדעת כמה זמן נשאר. <b>זה הדבר הראשון לברר</b> במועצה או בלשכת התכנון.</div>}
          <a className="press primary" href="#/objection">לכתב ההתנגדות</a>
        </div>
      </div>

      <div className="card stack">
        <div className="row"><h2 className="grow">הסרטון: התוכנית בדקה אחת</h2><a className="press" href="/video/haradar-214-3-30.mp4" download>הורדה לשיתוף</a></div>
        <video controls preload="metadata" playsInline poster="/video/poster.jpg" style={{ width: '100%', aspectRatio: '16 / 9', background: '#000', display: 'block' }} src="/video/haradar-214-3-30.mp4" />
        <p className="small">הסרטון צולם מתוך המודל שבאפליקציה: היום, התוכנית, מהלך הצל ב-21 בדצמבר, המבט מהבתים במערב ובצפון, והמעטפת המחייבת. בלי קול, עם כתוביות. <span className="tag computed">חישוב</span></p>
      </div>

      <div className="card stack">
        <div className="row"><h2 className="grow">החתך שהתוכנית לא מראה לשכנים</h2><span className="tag computed">חישוב מתוך נספח הבינוי והמדידה</span></div>
        <Section a={[-95, 52]} b={[125, -22]} height={300} labels={{ left: 'מערב', right: 'מזרח' }} />
        <div className="legend"><span><i style={{ background: '#7a1f2b' }} />בנייה רוויה מוצעת</span><span><i style={{ background: '#c9a24a' }} />דו משפחתי מוצע</span><span><i style={{ background: '#33332f' }} />בתים קיימים</span><span><i style={{ background: '#d9d5c7' }} />קרקע קיימת</span></div>
        <p className="small">הבניין הגבוה מתנשא <b className="num">{tallest.toFixed(0)}</b> מטר מעל הקרקע הקיימת שלמרגלותיו. בחתכים שבמסמך הסביבתי אין מידה אחת כזו, ואין בהם את הבתים הצמודים בקנה מידה. {worst && <>הבית הנפגע ביותר מאבד <b className="num">{worst.winter.lost.toFixed(1)}</b> שעות שמש ב-21 בדצמבר.</>}</p>
      </div>

      <div>
        <h2 style={{ marginBottom: 10 }}>מפת הדפים</h2>
        <div className="stats">
          {[
            { h: '/model', i: <IcoModel />, t: 'מודל', s: 'כל התוכנית בתלת ממד על צילום אוויר, בכל שעה ובכל חודש.' },
            { h: '/sections', i: <IcoCut />, t: 'חתכים', s: 'תוכנית וחתכים עם מידות: המרחק לגבול, המרחק לבניין והפרש הגובה.' },
            { h: '/shade', i: <IcoSun />, t: 'צל', s: 'כמה שעות שמש מאבד כל בית, בחורף, באביב ובקיץ.' },
            { h: '/wind', i: <IcoWind />, t: 'רוח', s: 'שושנת הרוחות של האתר, ואיפה הרוח מואצת בין הבניינים.' },
            { h: '/traffic', i: <IcoCar />, t: 'תנועה', s: 'כניסה אחת ל-90 דירות, ליד בית הספר.' },
            { h: '/objection', i: <IcoDoc />, t: 'התנגדות', s: 'בוחרים טיעונים, ממלאים פרטים, ומקבלים כתב התנגדות ותצהיר.' },
            { h: '/sources', i: <IcoSource />, t: 'מקורות', s: 'מאיפה כל מספר, ומה רמת הדיוק שלו.' },
          ].map(x => <a key={x.h} href={'#' + x.h} className="stat press" style={{ display: 'block', background: '#fff' }}><div className="row" style={{ color: 'var(--accent)' }}>{x.i}<b style={{ color: 'var(--ink)', fontFamily: 'var(--head)', fontWeight: 500 }}>{x.t}</b></div><div className="s">{x.s}</div></a>)}
        </div>
      </div>
    </main>
  )
}
