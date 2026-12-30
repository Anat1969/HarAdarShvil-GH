import { useEffect, useMemo, useRef, useState } from 'react'
import { ARGS, type Ctx } from '../lib/args'
import { ENTRIES, cite } from '../lib/horaot'
import { PLAN, LEVEL_LABEL } from '../lib/facts'
import { analyse } from '../lib/shadow'
import { site, ground, apartments, sideOf, adjacent } from '../lib/site'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'
import { saveDraft, loadDraft, deviceKey, setDeviceKey } from '../lib/cloud'
import MicField from '../ui/MicField'
import PostCard from '../ui/PostCard'
import { profileOf, personalLetter, valueLetter, reasonsOf, type Who } from '../lib/letter'
import { useAddresses, unitsOf, addressOf, residentOf } from '../lib/address'
import { IcoPrint, IcoCopy, IcoDown } from '../icons'

interface Draft { name: string; address: string; phone: string; email: string; role: string; harm: string; group: string; yablonka: string; on: Record<string, boolean>; main: string }
const EMPTY: Draft = { name: '', address: '', phone: '', email: '', role: 'בעל/ת הזכויות בבית', harm: '', group: '', yablonka: '', on: Object.fromEntries(ARGS.map(a => [a.id, a.on])), main: 'reject' }
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))

// Emphasis in three degrees, so the page can be skimmed: plain text is slightly softer, the claim sentence is bold black,
// and the figures and the harm are bold on a yellow marker. The marker is inline so it survives Word and print.
const HL = 'background:#ffe96b;mso-highlight:yellow;font-weight:700;color:#000'
const KEY = /(\d[\d,.]*\s?(?:מטר מעוקב|מ"ק|מ"ר|מטר|מ'|קומות|יחידות דיור|יחידות משנה|יחידות|דירות|משקי בית|משאיות|שעות שמש|שעות|דונם|%)|\d+\.\d+ ל-\d+\.\d+|פי חמישה|פי שניים וחצי|כניסה אחת|חיבור אחד|בלי ניתוח הצללה|בלי בדיקת תנועה|בלי הדמיות|אין לוח זמנים|אינו מחייב|מנחה בלבד|אי פיצול|מתקנים הנדסיים|תחנות שנאים|רגישות הידרולוגית גבוהה)/g
const hiHtml = (html: string) => html.replace(KEY, m => `<span style="${HL}">${m}</span>`)
const hi = (t: string) => hiHtml(esc(t))
const emph = (t: string) => {
  const s = hi(t), m = s.match(/^(.*?\.)(\s|$)/)
  return m && m[1].length < 260 ? `<b>${m[1]}</b>${s.slice(m[1].length)}` : s
}
const blank = (s: string, what: string) => (s.trim() ? esc(s.trim()) : `<span class="todo">[${what}]</span>`)
const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
const DOCS = [['objection', 'כתב התנגדות'], ['personal', 'מכתב אישי לבית'], ['value', 'ירידת ערך'], ['affidavit', 'תצהיר'], ['extend', 'בקשת מסמכים והארכה'], ['sign', 'דף חתימות'], ['neighbours', 'הודעה לשכנים'], ['post', 'פוסט לשיתוף']] as const
type DocId = (typeof DOCS)[number][0]

/** the clauses on height, floors, units and building lines, quoted word for word. Checked against the printed instructions on 21.12.2026. */
const QUOTES = ['p9-1', 'p9-2', 'p9-3', 'p11-8', 'p11-9', 'p11-5'].map(id => ENTRIES.find(e => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e)

function build(doc: DocId, d: Draft, c: Ctx, homeLine: string): string {
  const chosen = ARGS.filter(a => d.on[a.id] && a.body(c).length > 0)
  const who = blank(d.name, 'שם מלא'), addr = blank(d.address, 'כתובת הבית בהר אדר')
  const head = `<p>תאריך: ${today()}</p><p>לכבוד<br><b>מועצת התכנון העליונה, ועדת המשנה להתנגדויות</b><br>המנהל האזרחי לאזור יהודה ושומרון <span class="todo">[לאמת את הנמען ואת כתובת ההגשה מול ההודעה על ההפקדה]</span></p><p>העתק: המועצה המקומית הר אדר, הוועדה המיוחדת לתכנון ולבנייה</p>`
  if (doc === 'objection') {
    let n = 0
    const p = (t: string) => `<p>${++n}. ${t}</p>`
    let h = head + `<h1>התנגדות לתכנית מפורטת מס' ${PLAN.number}, הר אדר</h1>`
    h += `<p style="text-align:center">שינוי לתכנית מתאר אזורית RJ-5, המכונה "${PLAN.nickname}"</p>`
    h += `<h2>המתנגד/ת</h2>`
    h += p(`אני, ${who}, ${esc(d.role)} ברחוב ${addr}, הר אדר. טלפון: ${blank(d.phone, 'טלפון')}. דואר אלקטרוני: ${blank(d.email, 'דואר אלקטרוני')}.`)
    if (d.group.trim()) h += p(`התנגדות זו מוגשת גם בשם התושבים החתומים בדף החתימות המצורף: ${esc(d.group.trim())}.`)
    h += p(hiHtml(`${homeLine} אני תושב/ת היישוב ועלול/ה להיפגע מאישור התכנית, ומכאן זכותי להתנגד לה. ההתנגדות מוגשת הן בשל הפגיעה בביתי והן בשל הפגיעה באינטרס של כלל תושבי הר אדר: בצביון היישוב, בתנועה בצירו הראשי, במוסדות החינוך ובשטחיו הפתוחים.`))
    if (d.harm.trim()) h += p(`<b><span style="${HL}">הפגיעה בי ובבני ביתי:</span> ${esc(d.harm.trim())}</b>`)
    h += `<h2>תמצית</h2>`
    h += p(emph(`התכנית מציבה בלב יישוב קהילתי של צמודי קרקע בינוי עירוני רווי, בצפיפות ובגובה שאינם הולמים את אופיו, על סמך מסמכים חסרים: בלי ניתוח הצללה, בלי בדיקת תנועה, בלי הדמיות ובלי בחינת חלופות של ממש. מה שמוצג לציבור אינו מחייב, ומה שמחייב מתיר הרבה יותר. התועלת הציבורית אינה מובטחת, והנזקים ודאיים. מהטעמים המפורטים להלן יש לדחות את התכנית.`))
    h += `<h2>התכנית בקצרה</h2>`
    h += p(emph(`התכנית משנה ייעוד של ${PLAN.areaDunam} דונם מקרקע חקלאית למגורים, ומציעה ${PLAN.units} יחידות דיור: ${PLAN.unitsA} יחידות בבתים דו משפחתיים במגרשים 1100 עד 1104, ו-${PLAN.unitsC} יחידות בבנייה רוויה במגרשים 1105 ו-1106, בגובה של עד 19 ו-25 מטר ובמספר קומות של עד 5 ו-7.`))
    h += p(`ההתנגדות נשענת על מסמכי התכנית שהופקדו בלבד. לכל טענה מצוין המסמך שעליו היא נשענת. חישובים שנערכו על בסיס המסמכים מסומנים כחישוב.`)
    h += `<h2>לשון ההוראות שעליה נשענת ההתנגדות</h2>`
    h += p(`<span style="${HL}">הגובה, מספר הקומות, מספר יחידות הדיור וקווי הבניין נקבעו בהוראות התכנית עצמן, ולהלן לשונן.</span> הציטוטים הושוו אחד לאחד לנוסח המודפס של ההוראות.`)
    h += p(`לפי טבלה 2 בהוראות (עמוד 11): במגרש 1105 הותרו <b>32 יחידות דיור</b> בגובה של עד <b>19 מטר</b>, בקווי בניין של <b>3 מטר</b> מכל צד. במגרש 1106 הותרו <b>48 יחידות דיור</b> בגובה של עד <b>25 מטר</b>, בקו בניין קדמי של 6 מטר ובקווי בניין אחורי וצידי של <b>3 מטר</b>.`)
    QUOTES.forEach(e => (h += `<p class="cite" style="margin-inline-start:18px">"${esc(e.text)}"<br><span style="font-size:.88em;color:#666">${esc(cite(e))}. רמת הידע: עובדה מהתכנית.</span></p>`))
    h += `<h2>נימוקי ההתנגדות</h2>`
    chosen.forEach((a, i) => {
      h += `<p class="atitle" style="font-size:1.1em;margin-top:16px"><span style="${HL}">${String.fromCharCode(0x5d0 + i)}. ${esc(a.title)}</span></p>`
      a.body(c).forEach(t => (h += p(emph(t))))
      h += `<p style="font-size:.88em;color:#666">מקור: ${esc(a.src)}. רמת הידע: ${LEVEL_LABEL[a.level]}.</p>`
    })
    h += `<h2>הסעדים המבוקשים</h2>`
    h += p(d.main === 'reject' ? 'לדחות את התכנית.' : 'להורות על תיקון התכנית כמפורט להלן ועל הפקדתה מחדש.')
    h += p(d.main === 'reject' ? 'לחלופין, להורות על תיקון התכנית ועל הפקדתה מחדש, ובכלל זה:' : 'במסגרת התיקון:')
    h += '<p>' + chosen.flatMap(a => a.ask).map((t, i) => `(${i + 1}) ${hi(t)}`).join('<br>') + '</p>'
    h += p('לזמן אותי לדיון בהתנגדות, ולאפשר לי להשמיע את טענותיי בעל פה ולהציג חומרים חזותיים.')
    h += p('אני שומר/ת על זכותי לצרף חוות דעת מקצועיות, ובהן חוות דעת של מתכנן ערים, יועץ תנועה, הידרולוג ושמאי מקרקעין.')
    h += p('אני שומר/ת על זכותי להוסיף ולפרט טענות לאחר שיימסרו לעיוני נספח הבינוי, נספח התנועה והחניה ויתר מסמכי התכנית במלואם.')
    h += `<div class="sig"><span>בכבוד רב,</span><span>${who}<br>חתימה: ____________</span></div>`
    h += `<p style="font-size:.88em">מצורפים: תצהיר; דף חתימות; תדפיסי חתך, מפת הצללה והדמיות מתוך המודל.</p>`
    return h
  }
  if (doc === 'affidavit') {
    return `<h1>תצהיר</h1><p>אני החתום/ה מטה, ${who}, נושא/ת תעודת זהות מס' ____________, לאחר שהוזהרתי כי עלי לומר את האמת וכי אהיה צפוי/ה לעונשים הקבועים בחוק אם לא אעשה כן, מצהיר/ה בזאת בכתב כדלקמן:</p>
<p>1. אני ${esc(d.role)} ברחוב ${addr}, הר אדר.</p>
<p>2. אני עושה תצהיר זה בתמיכה להתנגדותי לתכנית מפורטת מס' ${PLAN.number}.</p>
<p>3. ${homeLine}</p>
<p>4. העובדות המפורטות בהתנגדות בנוגע לביתי ולפגיעה הצפויה בי הן בידיעתי האישית. העובדות הנוגעות לתכנית לקוחות ממסמכי התכנית שהופקדו, והן נכונות למיטב ידיעתי ואמונתי.</p>
${d.harm.trim() ? `<p>5. ${esc(d.harm.trim())}</p>` : ''}
<p>זהו שמי, זו חתימתי, ותוכן תצהירי אמת.</p>
<div class="sig"><span></span><span>____________<br>חתימת המצהיר/ה</span></div>
<h2>אישור</h2><p>אני החתום/ה מטה, עו"ד ____________, מאשר/ת כי ביום ____________ הופיע/ה בפני ${who}, שזיהה/תה עצמו/ה בתעודת זהות מס' ____________, ולאחר שהזהרתיו/ה כי עליו/ה להצהיר את האמת וכי יהיה/תהיה צפוי/ה לעונשים הקבועים בחוק אם לא יעשה/תעשה כן, אישר/ה את נכונות הצהרתו/ה וחתם/ה עליה בפני.</p>
<div class="sig"><span></span><span>____________<br>חתימה וחותמת עורך/ת הדין</span></div>
<p class="todo">לבדוק מול ההודעה על ההפקדה אם נדרש תצהיר. גם אם לא נדרש, תצהיר מחזק את ההתנגדות.</p>`
  }
  if (doc === 'extend') {
    return head + `<h1>תכנית ${PLAN.number}, הר אדר: בקשה למסירת מסמכים ולהארכת המועד להגשת התנגדויות</h1>
<p>1. אני, ${who}, ${esc(d.role)} ברחוב ${addr}, הר אדר, בסמוך לתחום התכנית שבנדון.</p>
<p>2. בין מסמכי התכנית נמנים נספח בינוי ונספח תנועה וחניה. מסמכים אלה לא נמסרו לעיוני, ובלעדיהם אי אפשר לבחון את השפעת התכנית על ביתי.</p>
<p>3. בנוסף, במסמכים שפורסמו חסרים נתונים שהם תנאי לגיבוש התנגדות עניינית: אין ניתוח הצללה, אין נתוני תנועה, אין הדמיות, ובהוראות עצמן נותרו מקומות ריקים.</p>
<p>4. לפיכך אבקש:</p>
<p>(1) למסור לי בהקדם, בקבצים דיגיטליים, את כל מסמכי התכנית ונספחיה, לרבות נספח הבינוי, נספח התנועה והחניה וחוות הדעת של יועצי התכנית.</p>
<p>(2) להודיע לי מהו מועד פרסום ההודעה על ההפקדה ומהו המועד האחרון להגשת התנגדויות.</p>
<p>(3) להאריך את המועד להגשת התנגדויות ב-60 יום ממועד מסירת המסמכים המלאים.</p>
<p>5. אין בפנייה זו כדי לגרוע מזכותי להגיש התנגדות במועד, והיא מוגשת מטעמי זהירות בלבד.</p>
<div class="sig"><span>בכבוד רב,</span><span>${who}<br>${blank(d.phone, 'טלפון')}<br>חתימה: ____________</span></div>`
  }
  if (doc === 'sign') {
    return `<h1>דף חתימות: התנגדות לתכנית ${PLAN.number}, הר אדר</h1><p>אנו החתומים מטה, תושבי הר אדר, מצטרפים להתנגדות לתכנית המכונה "${PLAN.nickname}" ומבקשים לדחותה, מהנימוקים המפורטים בכתב ההתנגדות שהוגש על ידי ${who}.</p>
<table><tr><th style="width:5%">מס'</th><th>שם מלא</th><th>תעודת זהות</th><th>כתובת</th><th>טלפון</th><th>חתימה</th></tr>${Array.from({ length: 18 }, (_, i) => `<tr><td>${i + 1}</td><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>`).join('')}</table>
<p style="font-size:.88em">הפרטים נמסרים לצורך הגשת ההתנגדות בלבד.</p>`
  }
  if (doc === 'post') {
    // a post for a group or a feed: every argument that has content, one line each, the strongest figures first
    const all = ARGS.filter(a => a.body(c).length > 0)
    return hiHtml(`<h1>${PLAN.units} דירות, עד 7 קומות, יציאה אחת לכיכר: מתנגדים לתכנית ${PLAN.number} בהר אדר</h1>
<p>הופקדה תכנית "${PLAN.nickname}": <b>${PLAN.units} יחידות דיור</b> (ועוד אפשרות ליחידות משנה) על ${PLAN.areaDunam} דונם של קרקע חקלאית, בבניינים של <b>עד 7 קומות ו-25 מטר</b>, בלב יישוב של צמודי קרקע.</p>
<p><b>${all.length} סיבות להתנגד, כולן ממסמכי התכנית עצמם:</b></p>
<p>${all.map((a, i) => `${i + 1}. <b>${esc(a.title)}</b>: ${esc(a.hint)}`).join('<br>')}</p>
<p>יש <b>${PLAN.depositDays} ימים</b> להגשת התנגדות מיום פרסום ההפקדה. כל התנגדות נפרדת מחזקת את כולנו, ואפשר להפיק כתב התנגדות אישי בכמה דקות, בלי להירשם:<br>${location.origin + location.pathname}</p>`)
  }
  return hiHtml(`<p>שכנים יקרים,</p>
<p>הופקדה להתנגדויות תכנית ${PLAN.number}, "${PLAN.nickname}": <b>${PLAN.units} דירות</b> על ${PLAN.areaDunam} דונם של קרקע חקלאית בלב היישוב, בבניינים של <b>עד 7 קומות ו-25 מטר</b>.</p>
<p>מה מצאנו במסמכי התכנית עצמם:</p>
<p>1. אין בהם ניתוח הצללה. לפי חישוב שערכנו, ${c.hit1} בתים קיימים מאבדים שעה ומעלה של שמש בחורף.<br>2. אין בהם נתוני תנועה, ויש חיבור אחד לרחוב קיים, ליד בית הספר.<br>3. הנגר גדל פי חמישה, והשפעתו על הבתים שבמורד לא נבדקה.<br>4. נספח הבינוי מנחה בלבד: מה שמוצג אינו מה שמחייב.<br>5. בנוסף ל-90 הדירות מותרות יחידות משנה, ואין לוח זמנים לשנות החציבה והבנייה.<br>6. זה נוגע לכל היישוב: הצביון, שדרות הראל ובית הספר.</p>
<p>יש זמן מוגבל להתנגד, 60 יום מפרסום ההפקדה. כל בית שמגיש התנגדות משלו מחזק את כולנו.</p>
<p>באפליקציה אפשר לראות את התכנית בתלת ממד, לבדוק כמה שמש מאבד הבית שלכם, ולהפיק כתב התנגדות אישי בכמה דקות:<br>${location.origin + location.pathname}</p>
<p>${d.name.trim() ? esc(d.name.trim()) : ''}</p>`)
}

export default function Objection() {
  const [d, setD] = useLocal<Draft>('haradar.draft', EMPTY)
  const [doc, setDoc] = useState<DocId>('objection')
  const [home] = useHome()
  const [saved, setSaved] = useState('')
  const [keyBox, setKeyBox] = useState(false)
  const [msg, setMsg] = useState('')
  const [rate] = useLocal('haradar.tr.rate', 0.6)
  const paper = useRef<HTMLDivElement>(null)
  const loaded = useRef(false)
  const up = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }))
  useEffect(() => { const miss = ARGS.filter(a => d.on[a.id] === undefined); if (miss.length) setD(x => ({ ...x, on: { ...Object.fromEntries(miss.map(a => [a.id, a.on])), ...x.on } })) }, [])

  const res = useMemo(() => analyse('appendix'), [])
  const ctx: Ctx = useMemo(() => {
    const top = Math.max(...apartments.map(b => b.top))
    const topWest = Math.max(...apartments.filter(b => b.plot === 1106).map(b => b.top))
    const westLow = Math.min(...site.neighbours.filter(n => n.dist < 40 && n.c[0] < -30).map(n => n.ground))
    const tallest = apartments.reduce((m, b) => Math.max(m, b.top - Math.min(...b.p.map(q => ground(q[0], q[1])))), 0)
    const open = site.zones.filter(z => z.kind === 'open').reduce((s, z) => s + z.area, 0), road = site.zones.filter(z => z.kind === 'road').reduce((s, z) => s + z.area, 0)
    const all = site.zones.reduce((s, z) => s + z.area, 0)
    const mine = home ? res.find(r => r.n.id === home.id) : null
    return {
      hit1: res.filter(r => r.winter.lost >= 1).length, hit2: res.filter(r => r.winter.lost >= 2).length, worst: res[0]?.winter.lost ?? 0,
      westDrop: topWest - westLow, tallest, topAppendix: top, peakTrips: Math.round((PLAN.units + PLAN.unitsA) * rate), households: PLAN.units + PLAN.unitsA, within30: adjacent.filter(x => x.dApt < 30).length, closestApt: Math.min(...adjacent.map(x => x.dApt)), yablonka: d.yablonka ?? '',
      openShare: (4.93 / PLAN.areaDunam) * 100, openWithRoad: ((4.93 + 2.59) / PLAN.areaDunam) * 100, trucks: Math.round((PLAN.excavation - PLAN.fill) / 15 / 10) * 10,
      home: mine ? { lost: mine.winter.lost, sun: mine.winter.sunBefore, dist: mine.n.dist, side: sideOf(mine.n.c) } : null,
    }
    void open; void road; void all
  }, [res, home?.id, rate, d.yablonka])
  const homeLine = home ? `ביתי נמצא כ-${home.dist.toFixed(0)} מטר מגבול התכנית, מצד ${sideOf(home.c)}, ומפלס הקרקע שלו כ-${home.ground.toFixed(0)}+ מטר.` : 'ביתי נמצא בסמוך לתחום התכנית.'
  // the personal letters speak for the family of the marked house: its name and address come from the residents' list when it holds them, and from the form otherwise
  const book = useAddresses()
  const [unit, setUnit] = useLocal<string>('haradar.unit', '')
  const units = home ? unitsOf(home.id, book) : []
  const ukey = units.includes(unit) ? unit : units[0] ?? ''
  const prof = useMemo(() => (home ? profileOf(home.id, addressOf(home.id, book).street) : null), [home?.id, book])
  const who: Who = useMemo(() => {
    const r = ukey ? residentOf(ukey, book) : {}, a = ukey ? addressOf(ukey, book) : null
    const fam = (r.family ?? '').trim(), own = (r.owner ?? '').trim()
    const name = fam ? (own ? `${own} ${fam}` : `משפחת ${fam}`) : own ? (own.includes(' ') ? own : `משפחת ${own}`) : d.name
    return { name, address: a?.known ? a.text : d.address, phone: r.phone || d.phone, plot: r.plot, built: r.built }
  }, [ukey, book, d.name, d.address, d.phone])
  const personal = doc === 'personal' || doc === 'value'
  const html = useMemo(() => !personal ? build(doc, d, ctx, homeLine)
    : !prof ? '<p class="todo">כדי להפיק מכתב אישי מסמנים קודם את הבית: בדף "רחובות גובלים" לוחצים על השורה שלו, או על הבית במפת הצל.</p>'
    : !who.name.trim() || !who.address.trim() ? '<p class="todo">חסרים שם וכתובת. ממלאים אותם בשורה של הבית בדף "רחובות גובלים", או בשדות "מי מתנגד" שבדף הזה.</p>'
    : doc === 'personal' ? personalLetter(who, prof, today()) : valueLetter(who, prof, today()), [doc, d, ctx, homeLine, prof, who, personal])
  useEffect(() => { if (paper.current) paper.current.innerHTML = html }, [html])

  // cloud: load once, then save two seconds after the last change
  useEffect(() => {
    loadDraft<Draft>().then(r => { if (r && typeof r === 'object' && JSON.stringify(d) === JSON.stringify(EMPTY)) setD({ ...EMPTY, ...r }) }).catch(() => {}).finally(() => { loaded.current = true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!loaded.current || JSON.stringify(d) === JSON.stringify(EMPTY)) return
    const t = setTimeout(() => { saveDraft(d).then(() => setSaved('נשמר בענן ' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }))).catch(() => setSaved('נשמר במכשיר הזה בלבד')) }, 2000)
    return () => clearTimeout(t)
  }, [d])

  const text = () => paper.current?.innerText ?? ''
  const copy = async () => { try { await navigator.clipboard.writeText(text()); setMsg('הועתק') } catch { setMsg('ההעתקה נחסמה, אפשר לסמן ולהעתיק ידנית') } setTimeout(() => setMsg(''), 2500) }
  const save = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
  const wrap = (inner: string) => `<html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{color:#3d3d39;font-family:David,'Times New Roman',serif;font-size:12.5pt;line-height:1.6;direction:rtl}b,h1,h2{color:#000}h1{font-size:16pt;text-align:center;text-decoration:underline}h2{font-size:13pt;text-decoration:underline}td,th{border:1px solid #555;padding:4pt}table{border-collapse:collapse;width:100%}.sig{margin-top:30pt}</style></head><body>${inner}</body></html>`
  // the letter (Word) and the post (Word and plain text), built from the current form, whichever document is open
  const both = () => {
    const mk = (id: DocId) => build(id, d, ctx, homeLine)
    save(new Blob(['\ufeff', wrap(mk('objection'))], { type: 'application/msword' }), `כתב התנגדות ${PLAN.number}.doc`)
    const post = document.createElement('div'); post.innerHTML = mk('post').replace(/<br>/g, '\n').replace(/<\/p>/g, '\n\n').replace(/<\/h1>/g, '\n\n')
    setTimeout(() => save(new Blob(['\ufeff', (post.textContent ?? '').trim()], { type: 'text/plain;charset=utf-8' }), `פוסט נימוקים ${PLAN.number}.txt`), 400)
    setMsg('הורדו שני קבצים: כתב ההתנגדות והפוסט'); setTimeout(() => setMsg(''), 3500)
  }
  const word = () => {
    const body = `<html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{color:#3d3d39;font-family:David,'Times New Roman',serif;font-size:12.5pt;line-height:1.6;direction:rtl}b,h1,h2{color:#000}h1{font-size:16pt;text-align:center;text-decoration:underline}h2{font-size:13pt;text-decoration:underline}td,th{border:1px solid #555;padding:4pt}table{border-collapse:collapse;width:100%}.sig{margin-top:30pt}</style></head><body>${paper.current?.innerHTML ?? ''}</body></html>`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', body], { type: 'application/msword' }))
    a.download = `${DOCS.find(x => x[0] === doc)![1]} ${personal && who.address ? who.address + ' ' : ''}${PLAN.number}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const nOn = ARGS.filter(a => (d.on[a.id] ?? a.on) && a.body(ctx).length > 0).length
  const missing = [!d.name.trim() && 'שם', !d.address.trim() && 'כתובת', !home && 'סימון הבית במפה'].filter(Boolean)
  return (
    <main className="page stack rise">
      <div className="noprint">
        <div className="kicker">התנגדות · מטרת הדף: מסמכים מוכנים להגשה</div>
        <h1><mark>{nOn} נימוקים</mark>, כל אחד עם המקור שלו במסמכי התוכנית</h1>
      </div>
      <div className="work">
        <div className="steps">
          <div className="card stack">
            <h3>1. מי מתנגד</h3>
            <div className="grid2">
              <div><label className="lab" htmlFor="f-name">שם מלא</label><MicField id="f-name" value={d.name} onChange={v => up({ name: v })} /></div>
              <div><label className="lab" htmlFor="f-addr">רחוב ומספר בית</label><MicField id="f-addr" value={d.address} onChange={v => up({ address: v })} /></div>
              <div><label className="lab" htmlFor="f-phone">טלפון</label><MicField id="f-phone" type="tel" value={d.phone} onChange={v => up({ phone: v })} /></div>
              <div><label className="lab" htmlFor="f-mail">דואר אלקטרוני</label><MicField id="f-mail" type="email" value={d.email} onChange={v => up({ email: v })} /></div>
            </div>
            <div className="chips">{['בעל/ת הזכויות בבית', 'מתגורר/ת בבית', 'בעל/ת עסק או נכס'].map(r => <button key={r} className="chip" aria-pressed={d.role === r} onClick={() => up({ role: r })}>{r}</button>)}</div>
            <div className={'note ' + (home ? 'green' : '')}>{home ? <>הבית סומן: <b className="num">{home.dist.toFixed(0)}</b> מטר מגבול התוכנית, מצד {sideOf(home.c)}. {ctx.home && ctx.home.lost >= 0.25 && <>מאבד <b className="num">{ctx.home.lost.toFixed(1)}</b> שעות שמש בחורף.</>} <a href="#/shade">להחליף</a></> : <>כדי שההתנגדות תהיה אישית, <a href="#/shade"><b>מסמנים את הבית במפת הצל</b></a>. המרחק והפגיעה ייכנסו לבד.</>}</div>
            <div><label className="lab" htmlFor="f-harm">במילים שלך: איך התוכנית תפגע בבית ובמשפחה</label><MicField id="f-harm" rows={3} value={d.harm} onChange={v => up({ harm: v })} placeholder="למשל: הסלון והחצר פונים למתחם, והיום יש בהם שמש עד שעות אחר הצהריים" /></div>
            <div><label className="lab" htmlFor="f-yab">מתחם יבלונקה: מה הובטח, מה נבנה בפועל, ומה הנזק (ייכנס כנימוק תקדים)</label><MicField id="f-yab" rows={3} value={d.yablonka ?? ''} onChange={v => up({ yablonka: v })} placeholder="העובדות כפי שאת/ה מכיר/ה אותן. בלי הפרטים האלה הנימוק לא ייכנס למסמך" /></div>
            <div><label className="lab" htmlFor="f-group">מצטרפים נוספים (לא חובה)</label><MicField id="f-group" value={d.group} onChange={v => up({ group: v })} placeholder="שמות או תיאור, למשל: 14 משפחות מרחוב נוף הרים" /></div>
          </div>
          <div className="card stack">
            <div className="row"><h3 className="grow">2. הנימוקים</h3><span className="small">{nOn} מתוך {ARGS.length}</span></div>
            {ARGS.map(a => (
              <label key={a.id} className="arg" data-on={!!d.on[a.id]}>
                <input type="checkbox" checked={!!d.on[a.id]} onChange={e => up({ on: { ...d.on, [a.id]: e.target.checked } })} />
                <span className="h">{a.title} <span className={'tag ' + a.level}>{LEVEL_LABEL[a.level]}</span></span>
                <span className="d">{a.hint}</span>
              </label>
            ))}
          </div>
          <div className="card stack">
            <h3>3. מה מבקשים</h3>
            <div className="chips"><button className="chip" aria-pressed={d.main === 'reject'} onClick={() => up({ main: 'reject' })}>לדחות, ולחלופין לתקן</button><button className="chip" aria-pressed={d.main === 'fix'} onClick={() => up({ main: 'fix' })}>לתקן ולהפקיד מחדש</button></div>
            <p className="small">הניסוח נשען על מסמכי התוכנית בלבד. <b>לפני הגשה כדאי שעורך דין לתכנון ובנייה יעבור עליו</b>, ויאמת את הנמען, את דרך ההגשה ואת המועד מול ההודעה על ההפקדה.</p>
            <div className="row"><span className="saved grow">{saved}</span><button className="press" onClick={() => setKeyBox(x => !x)}>להמשיך במכשיר אחר</button></div>
            {keyBox && <div className="stack"><p className="small">הטיוטה שמורה בענן תחת קוד פרטי ארוך. מי שמחזיק בקוד רואה את הטיוטה, ולכן <b>לא לשתף אותו</b>. במכשיר השני מדביקים אותו כאן.</p><input className="field num" readOnly value={deviceKey()} onFocus={e => e.currentTarget.select()} style={{ direction: 'ltr', fontSize: 12 }} aria-label="הקוד הפרטי של המכשיר הזה" /><div className="row"><input id="newkey" className="field grow" placeholder="הדבקת קוד ממכשיר אחר" style={{ direction: 'ltr', fontSize: 12 }} /><button className="press" onClick={() => { const el = document.getElementById('newkey') as HTMLInputElement; if (setDeviceKey(el.value)) { loadDraft<Draft>().then(r => { if (r) setD({ ...EMPTY, ...r }); setMsg('הטיוטה נטענה') }).catch(() => setMsg('הטעינה נכשלה')) } else setMsg('הקוד לא תקין') }}>לטעון</button></div></div>}
          </div>
        </div>
        <div className="stack">
          <div className="row noprint">
            <div className="chips grow">{DOCS.map(([id, l]) => <button key={id} className="chip" aria-pressed={doc === id} onClick={() => setDoc(id)}>{l}</button>)}</div>
            <button className="press" onClick={copy} title="העתקה"><IcoCopy />העתקה</button>
            <button className="press" onClick={word} title="הורדה כקובץ Word"><IcoDown />Word</button>
            <button className="press" onClick={both} title="הורדת כתב ההתנגדות והפוסט יחד"><IcoDown />המכתב והפוסט</button>
            <button className="press" onClick={() => window.print()} title="הדפסה או שמירה כ-PDF"><IcoPrint />PDF</button>
          </div>
          {personal && prof && <div className="small picked noprint">המכתב נבנה לבית <b>{who.address || 'שסומן'}</b>{who.name && <>, {who.name}</>}: <b className="num">{reasonsOf(prof).length}</b> נימוקים שנגזרים מהמיקום שלו. {units.length > 1 && <span className="chips" style={{ display: 'inline-flex' }}>{units.map(k => <button key={k} className="chip" aria-pressed={k === ukey} onClick={() => setUnit(k)}>{addressOf(k, book).no}</button>)}</span>} לבית אחר: <a href="#/streets">בוחרים שורה ברחובות גובלים</a>.</div>}
          {(msg || missing.length > 0) && !personal && <div className="small noprint">{msg || <>חסר: {missing.join(', ')}. המקומות החסרים מסומנים בצהוב במסמך.</>}</div>}
          <div ref={paper} className="paper" contentEditable suppressContentEditableWarning dir="rtl" lang="he" aria-label="המסמך, ניתן לעריכה" />
          {doc === 'post' && <div className="noprint"><PostCard data={{
            kicker: `תכנית ${PLAN.number} · ${PLAN.nickname} · הר אדר`,
            lines: [`${PLAN.units} דירות.`, 'עד 7 קומות.', 'יציאה אחת לכיכר.'],
            sub: `${PLAN.areaDunam} דונם של קרקע חקלאית, מעל הבתים שלנו. כל המספרים ממסמכי התכנית עצמם.`,
            stats: [
              { v: String(PLAN.units), l: `יחידות דיור, ועוד אפשרות ליחידות משנה`, tag: 'עובדה מהתכנית' },
              { v: '25 מ\'', l: 'גובה בניין מרבי, עד 7 קומות', tag: 'עובדה מהתכנית' },
              { v: String(ctx.hit1), l: 'בתים קיימים מאבדים שעה ומעלה של שמש בחורף', tag: 'חישוב' },
              { v: ctx.trucks.toLocaleString('he-IL'), l: 'משאיות עפר דרך אותה כניסה, בלי לוח זמנים', tag: 'חישוב' },
            ],
            reasons: ARGS.filter(a => (d.on[a.id] ?? a.on) && a.body(ctx).length > 0).slice(0, 6).map(a => a.title),
            cta: `${PLAN.depositDays} ימים להגיש התנגדות`, cta2: 'מפיקים כתב התנגדות אישי בכמה דקות, בלי להירשם', link: location.host + location.pathname,
          }} /></div>}
          <p className="small noprint">המסמך ניתן לעריכה ישירה. שינוי בטופס מימין בונה אותו מחדש, ולכן <b>עורכים ביד רק בסוף</b>.</p>
        </div>
      </div>
    </main>
  )
}
