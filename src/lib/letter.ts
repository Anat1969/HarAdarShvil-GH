/** The personal letters of one house: a short objection and a letter on loss of value.
 *  Every figure comes from the same engines as the pages (distance, heights, sun), so two houses never get the same letter.
 *  A reason enters the letter only when the position of the house supports it. Each reason is built the same way:
 *  the claim, the figure of this house, why it matters, and what is asked. Figures are marked by level of knowledge. */
import { site, adjacent, apartments, sideOf, polyDist, ground, type Building, type Neighbour } from './site'
import { analyse, type HouseResult } from './shadow'
import { PLAN, SRC, LEVEL_LABEL, type Level } from './facts'

export interface Profile {
  n: Neighbour; side: string; toEdge: number
  near: Building | null; dApt: number; rise: number; drop: number; angle: number; within: Building[]; units: number; dEnv: number
  sun: { lost: number; before: number; from: number; to: number; rank: number; env: number } | null
  open: { d: number; area: number } | null
  dRoad: number; dGate: number; street: string
}
let SUN: { a: HouseResult[]; e: HouseResult[] } | null = null
const sunOf = () => (SUN ??= { a: analyse('appendix'), e: analyse('envelope') })

export function profileOf(id: string, street = ''): Profile | null {
  const n = site.neighbours.find(x => x.id === id); if (!n) return null
  const toEdge = adjacent.find(x => x.n.id === id)?.toEdge ?? polyDist(n.p, site.boundary).d
  const apt = apartments.map(b => ({ b, d: polyDist(n.p, b.p).d })).sort((x, y) => x.d - y.d)
  const near = apt[0] ?? null
  const within = apt.filter(x => x.d < 40).map(x => x.b)
  const env = site.envelopes.map(e => polyDist(n.p, e.p).d)
  const s = sunOf(), ra = s.a.find(r => r.n.id === id), re = s.e.find(r => r.n.id === id)
  const opens = site.zones.filter(z => z.kind === 'open').map(z => ({ d: polyDist(n.p, z.p).d, area: z.area })).sort((x, y) => x.d - y.d)
  return {
    n, side: sideOf(n.c), toEdge, street,
    near: near?.b ?? null, dApt: near?.d ?? 1e9, rise: near ? near.b.top - n.ground : 0,
    drop: near ? Math.min(...near.b.p.map(q => ground(q[0], q[1]))) - n.ground : 0,
    angle: near ? (Math.atan2(near.b.top - (n.ground + 1.6), Math.max(1, near.d)) * 180) / Math.PI : 0,
    within, units: within.reduce((t, b) => t + b.units, 0), dEnv: env.length ? Math.min(...env) : 1e9,
    sun: ra ? { lost: ra.winter.lost, before: ra.winter.sunBefore, from: ra.winter.firstLost ?? 0, to: ra.winter.lastLost ?? 0, rank: s.a.indexOf(ra) + 1, env: re?.winter.lost ?? ra.winter.lost } : null,
    open: opens[0] && opens[0].d < 30 ? opens[0] : null,
    dRoad: polyDist(n.p, site.newRoad).d, dGate: polyDist(n.p, [site.newRoad[0], site.newRoad[0]]).d, // the southern end of the new road is the only entrance
  }
}

export interface Reason { id: string; title: string; claim: string; data: string; why: string; ask: string; level: Level; src: string }
const r0 = (v: number) => v.toFixed(0), r1 = (v: number) => v.toFixed(1)
const hm = (t: number) => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`
const num = (v: number) => v.toLocaleString('he-IL')

/** the reasons that the position of this house supports, the heaviest first */
export function reasonsOf(p: Profile): Reason[] {
  const out: Reason[] = [], b = p.near
  if (b && p.dApt < 60) {
    out.push({
      id: 'height', title: 'גובה ומרחק', level: 'computed', src: `${SRC.tasrit}; ${SRC.horaot}, טבלה 2 (עמ' 11); החתכים שבמסמך הסביבתי`,
      claim: 'הבינוי המוצע חריג ביחס לבית בגובהו ובקרבתו.',
      data: `הבניין הקרוב, במגרש ${b.plot}, מתוכנן כ-${r0(p.dApt)} מטר מהבית. ראשו במפלס ${r1(b.top)}+ מטר, כ-${r0(p.rise)} מטר מעל מפלס הקרקע של הבית (${r1(p.n.ground)}+).${p.drop > 2 ? ` הקרקע שעליה הוא עומד גבוהה מהחצר בכ-${r0(p.drop)} מטר, ומעליה נוספים עד ${b.hmax} מטר של בנייה.` : ''}${p.within.length > 1 ? ` בטווח של 40 מטר מהבית מתוכננים ${p.within.length} בניינים ובהם ${p.units} דירות.` : ''}`,
      why: `מהחצר ייראה ראש הבניין בזווית של כ-${r0(p.angle)} מעלות מעל האופק: קיר בנוי במקום שמיים. קו הבניין המחייב הוא 3 מטר בלבד ונספח הבינוי מנחה, ולכן הבנייה רשאית להתקרב עד כ-${r0(p.dEnv)} מטר מהבית.`,
      ask: `לקבוע קו בניין של 10 מטר לפחות מול הבתים הקיימים, להגביל את הגובה מולם לגובה של מגורים א' (12 מטר), ולקבוע מפלס מוחלט מרבי מחייב לכל בניין.`,
    })
    out.push({
      id: 'privacy', title: 'פרטיות', level: 'computed', src: `${SRC.tasrit}; ${SRC.horaot}, טבלה 2 (עמ' 11)`,
      claim: 'החצר וחדרי הבית ייחשפו למבט ישיר מלמעלה.',
      data: `${p.units || b.units} דירות בבניינים של עד ${Math.max(...(p.within.length ? p.within : [b]).map(x => x.floors))} קומות, במרחק ${r0(p.dApt)} מטר ומעלה, שקומותיהן גבוהות מהחצר ב-${r0(Math.max(0, p.drop))} עד ${r0(p.rise)} מטר.`,
      why: 'מבט מלמעלה אי אפשר לחסום בגדר או בצמחייה. השימוש בחצר, במרפסות ובחדרים הפונים למתחם משתנה לצמיתות.',
      ask: 'לחייב נסיגת קומות ואיסור מרפסות וחלונות ראשיים בחזית הפונה לבתים הקיימים, ורצועת נטיעות בוגרות כתנאי לאכלוס.',
    })
  }
  if (p.sun && p.sun.lost >= 0.5) out.push({
    id: 'sun', title: 'שמש', level: 'computed', src: `חישוב הצללה על בסיס ${SRC.tasrit} והחתכים; ${SRC.env} (אין בו ניתוח הצללה)`,
    claim: 'הבית מאבד שמש ישירה בחורף, והתכנית לא בדקה זאת.',
    data: `ב-21 בדצמבר מאבד הבית כ-${r1(p.sun.lost)} שעות שמש מתוך ${r1(p.sun.before)} (${r0((p.sun.lost / p.sun.before) * 100)}%), בין ${hm(p.sun.from)} ל-${hm(p.sun.to)}. לפי הנפח המרבי שההוראות מתירות האובדן מגיע ל-${r1(p.sun.env)} שעות. מבין בתי הסביבה, הבית במקום ה-${p.sun.rank} בחומרת הפגיעה.`,
    why: 'שמש החורף היא חימום, אור יום, דוד שמש ומערכת סולארית. במסמך הסביבתי יש כותרת "הצללה" ואין בו מפת צל אחת.',
    ask: 'לחייב ניתוח הצללה מוסמך לבית, ולהתאים את הבינוי כך שלא ייגרעו ממנו שעות שמש בחורף.',
  })
  if (p.drop > 3 && p.toEdge < 40) out.push({
    id: 'water', title: 'נגר, קירות תמך ויציבות', level: 'fact', src: `${SRC.drain}; ${SRC.drainSheet}; ${SRC.horaot}, הוראות פיתוח`,
    claim: 'הבית נמצא במורד התכנית, והשפעת הנגר והחפירה עליו לא נבדקה.',
    data: `הבית נמוך מהקרקע שבמגרש הקרוב בכ-${r0(p.drop)} מטר (חישוב), במרחק ${r0(p.toEdge)} מטר מגבול התכנית. מקדם הנגר עולה מ-${PLAN.runoffBefore} ל-${PLAN.runoffAfter}, ספיקת השיא עולה פי חמישה, וההוראות מתירות קיר תמך רצוף של עד ${PLAN.retaining} מטר.${p.street === 'נוף הרים' ? ' קו הניקוז והביוב של המתחם מתחבר לרחוב נוף הרים, הרחוב של הבית.' : ''}`,
    why: 'נספח הניקוז לא בודק מה קורה לבתים הנמוכים כשנפח האיגום מתמלא, וחוות הדעת הגיאולוגית נדחתה לשלב ההיתר.',
    ask: 'לחייב בדיקה הידרולוגית וגיאולוגית של הבתים שבמורד כבר בשלב התכנית, ולהגביל קירות תמך מולם ל-3 מטר בדירוג.',
  })
  if (p.toEdge < 60) out.push({
    id: 'build', title: 'תקופת הבנייה', level: 'fact', src: `${SRC.horaot}, פרקי עבודות עפר, חציבה ושלביות; ${SRC.env}`,
    claim: 'שנים של חציבה בסלע בצמוד לבית, בלי לוח זמנים.',
    data: `חפירה וחציבה של כ-${num(PLAN.excavation)} מטר מעוקב, בתחום שגבולו כ-${r0(p.toEdge)} מטר מהבית. ההוראות מתירות גריסה באתר ובנייה בשלבים, ואין בהן לוח זמנים.`,
    why: 'רעש, אבק ורעידות פוגעים במבנה ובאיכות החיים, ואין בתכנית ערכי רעש צפויים ולא ניטור.',
    ask: 'לחייב סקר מצב קיים של הבית לפני העבודות, ניטור רעידות ואבק, איסור גריסה ופיצוצים, לוח זמנים מרבי וערבות לתיקון נזקים.',
  })
  if (p.open) out.push({
    id: 'open', title: 'השטח הציבורי הפתוח שליד הבית', level: 'fact', src: `${SRC.horaot}, סעיף 4.1 והוראות השטח הציבורי הפתוח`,
    claim: 'מה שמוצג כגינה רשאי להפוך למגרש ספורט מואר או למתקן הנדסי.',
    data: `שטח ציבורי פתוח של כ-${num(Math.round(p.open.area / 10) * 10)} מ"ר נמצא כ-${r0(p.open.d)} מטר מהבית (חישוב). ההוראות מתירות בו מגרשי ספורט ומתקנים הנדסיים בתכסית של עד 5%, בלי הגבלת שעות, תאורה או רעש.`,
    why: 'מגרש ספורט מואר או חדר שנאים בגבול החצר הם מטרד קבוע, והמיקום ייקבע רק אחרי שלב ההתנגדויות.',
    ask: 'לאסור בשטח זה מגרשי ספורט מוארים, הפעלה מסחרית ומתקנים הנדסיים, ולסמן בתשריט את מיקום המתקנים.',
  })
  if (p.dGate < 60 || p.dRoad < 40) out.push({
    id: 'traffic', title: 'תנועה ליד הבית', level: 'reading', src: `${SRC.env}, פרק מערכת הדרכים; ${SRC.tasrit}`,
    claim: 'כל תנועת המתחם עוברת ליד הבית, ואיש לא בדק אותה.',
    data: `הכניסה היחידה למתחם נמצאת כ-${r0(p.dGate)} מטר מהבית, והדרך החדשה כ-${r0(p.dRoad)} מטר ממנו (חישוב). ${PLAN.units + PLAN.unitsA} משקי בית, כולל יחידות המשנה, ייכנסו וייצאו בה, ואחריהם משאיות העפר.`,
    why: 'במסמכי התכנית אין ספירות, אין תחזית נסיעות ואין בדיקת קיבולת. נספח התנועה מנחה בלבד.',
    ask: 'לחייב בדיקת השפעה תחבורתית מלאה ותסקיר בטיחות, וחיבור שני לרשת הדרכים.',
  })
  return out
}

const HL = 'background:#ffe96b;mso-highlight:yellow;font-weight:700;color:#000'
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
const mark = (t: string) => `<span style="${HL}">${t}</span>`
const fill = (s: string, what: string) => (s.trim() ? esc(s.trim()) : `<span class="todo">[${what}]</span>`)
export interface Who { name: string; address: string; phone: string; plot?: string; built?: string }
const head = (date: string) => `<p>תאריך: ${date}</p><p>לכבוד<br><b>${PLAN.committee}</b><br>המנהל האזרחי לאזור יהודה ושומרון <span class="todo">[לאמת את הנמען ואת כתובת ההגשה מול ההודעה על ההפקדה]</span></p><p>העתק: המועצה המקומית הר אדר</p>`
const sig = (w: Who) => `<div class="sig"><p>בכבוד רב,</p><p>${fill(w.name, 'שם מלא')}<br>${fill(w.address, 'כתובת')}, הר אדר<br>טלפון: ${fill(w.phone, 'טלפון')}<br>חתימה: ____________</p></div>`
const where = (p: Profile) => `כ-${r0(p.toEdge)} מטר מגבול התכנית, מצד ${p.side}`

/** the short personal objection: who, where the house stands, the reasons of this house, what is asked */
export function personalLetter(w: Who, p: Profile, date: string): string {
  const rs = reasonsOf(p)
  let h = head(date) + `<h1>התנגדות לתכנית מפורטת מס' ${PLAN.number}, הר אדר ("${PLAN.nickname}")</h1>`
  h += `<h2>המתנגדים והבית</h2><p>אנו, ${fill(w.name, 'שם מלא')}, בעלי הזכויות בבית ברחוב ${fill(w.address, 'כתובת')}, הר אדר. ${mark(`הבית נמצא ${where(p)}.`)} מכאן זכותנו להתנגד.</p>`
  h += `<h2>תמצית</h2><p>${mark(`התכנית פוגעת בבית שלנו ב-${rs.length} דרכים שאפשר למדוד`)}: ${rs.map(r => r.title).join('; ')}. לכל נימוק מובאים להלן הנתון של הבית, ההסבר והמבוקש. המספרים מחושבים ממסמכי התכנית שהופקדו.</p>`
  h += `<h2>הנימוקים</h2>`
  rs.forEach((r, i) => {
    h += `<p style="margin-top:14px"><b>${i + 1}. ${esc(r.title)}: ${mark(esc(r.claim))}</b></p>`
    h += `<p style="margin-inline-start:18px"><b>הנתון:</b> ${esc(r.data)}<br><b>ההסבר:</b> ${esc(r.why)}<br><b>המבוקש:</b> ${esc(r.ask)}<br><span style="font-size:.86em;color:#666">מקור: ${esc(r.src)}. רמת הידע: ${LEVEL_LABEL[r.level]}.</span></p>`
  })
  h += `<h2>ירידת ערך</h2><p>${mark('הפגיעות האלה הן הפרמטרים שלפיהם שמאי מקרקעין אומד ירידת ערך.')} אנו שומרים על זכותנו להגיש חוות דעת שמאית ועל כל זכות לפיצוי לפי הדין החל. פירוט במכתב נפרד.</p>`
  h += `<h2>הסעדים</h2><p>(1) לדחות את התכנית.<br>(2) לחלופין, לתקן אותה כמבוקש בכל נימוק ולהפקידה מחדש.<br>(3) לזמן אותנו לדיון בהתנגדות ולאפשר לנו להציג את החתך, מפת הצל וההדמיה של הבית.</p>`
  return h + sig(w)
}

/** One appraisal parameter of the value letter: how it is measured at this house. The ranges and their sources are in VALUE_RULES. */
export interface ValueRule { id: string; name: string; rule: string; src: string }
/** Rules of thumb of appraisers, each with its published source. A rule without a verified source is not listed. */
export const VALUE_RULES: ValueRule[] = [
  { id: 'view', name: 'נוף', rule: 'במחקר השמאי הממשלתי (אודיש ופליישמן, 2,811 עסקאות) נוף פתוח היה שווה כ-6% עד 13.5% ממחיר הדירה, ועד 26%. המחקר עסק בנוף לים, והוא מובא כאן בהיקש. בערר (צפון) 9002/18 נקבעו 13% על חסימת נוף, וההכרעה בוטלה כי לא נשענה על עסקאות.', src: 'TheMarker, themarker.com/realestate/1.2434474; גלובס, did=1001333047' },
  { id: 'sun', name: 'שמש', rule: 'מחקר על יותר מ-5,000 עסקאות (Fleming ואחרים, 2018, ניו זילנד): כל שעת שמש יומית שווה כ-2.6% ממחיר הבית. מחקר מחו"ל, מובא בהיקש. שיעור שנפסק בישראל על הצללה לא אותר.', src: 'Regional Science and Urban Economics 68 (2018), עמ\' 268 עד 276' },
  { id: 'density', name: 'צפיפות', rule: 'בוועדת הערר מחוז מרכז (רחובות, פורסם 1.6.2026) נדונה תוספת קומות ליד בית פרטי: נטענו 23%, והשמאי מצא 3%. הטווח שנדון בהחלטות הוא אפוא רחב, והוא נקבע לפי עסקאות השוואה.', src: 'מרכז הנדל"ן, nadlancenter.co.il/article/14629' },
  { id: 'noise', name: 'רעש', rule: 'מחקר השמאי הממשלתי (אודיש ופליישמן, 2002): כל דציבל של רעש תחבורה מעל 46 דציבל מפחית כ-0.95% משווי דירה. מצוטט ממקור משני.', src: 'השמאי אהרון בוץ, חומר לימוד על סעיף 197 (butz.co.il)' },
]
/** published sale prices near the house, each with its source; empty until a verified transaction is entered */
export const SALES: { what: string; price: string; src: string }[] = [
  { what: 'נוף הרים 40, 275 מ"ר, 3.4.2025', price: '16,254 ש"ח למ"ר, כ-4.47 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר. לא אומת מול רשות המסים' },
  { what: 'נוף הרים 45, 255 מ"ר, 21.11.2024', price: '18,039 ש"ח למ"ר, כ-4.60 מיליון ש"ח', src: 'אתר מדלן, כנ"ל' },
  { what: 'נוף הרים 25, 204 מ"ר, 10.10.2024', price: '21,078 ש"ח למ"ר, כ-4.30 מיליון ש"ח', src: 'אתר מדלן, כנ"ל' },
  { what: 'רחוב נוף הרים, 3 עסקאות בשנת 2023', price: 'ממוצע של 5.2 מיליון ש"ח', src: 'אתר מדדירות, לפי נתוני רשות המסים' },
]
/** the value of one per cent, shown as an illustration only: the average of the three dated sales on the street */
export const SALE_REF = 4.5
export const VALUE_LAW = 'זהו המבחן המקובל בשמאות המקרקעין: מצב קודם מול מצב חדש, לפי עסקאות השוואה. פגיעה עקיפה נבחנת לפי צפיפות, פרטיות, רעש, הסתרת נוף, הצללה ונגישות.'

export function valueLetter(w: Who, p: Profile, date: string): string {
  const rs = reasonsOf(p), has = (id: string) => rs.some(r => r.id === id)
  const b = p.near
  const rows: [string, string, string][] = []
  if (b && has('height')) rows.push(['נוף ומבט פתוח', `ראש הבניין ${r0(p.rise)} מטר מעל החצר, במרחק ${r0(p.dApt)} מטר, בזווית ${r0(p.angle)} מעלות`, 'view'])
  if (has('privacy')) rows.push(['פרטיות', `${p.units || b?.units || 0} דירות מעל החצר, בטווח 40 מטר`, 'privacy'])
  if (p.sun && has('sun')) rows.push(['שמש ואור', `אובדן של ${r1(p.sun.lost)} עד ${r1(p.sun.env)} שעות שמש בחורף, מתוך ${r1(p.sun.before)}`, 'sun'])
  rows.push(['צפיפות ואופי הסביבה', `${PLAN.unitsC} דירות בבנייה רוויה במקום שטח חקלאי פתוח, ליד בית צמוד קרקע`, 'density'])
  if (has('open') || has('traffic')) rows.push(['רעש ומטרדים קבועים', [p.open ? `שטח ציבורי שמותרים בו ספורט ומתקנים, ${r0(p.open.d)} מטר מהבית` : '', has('traffic') ? `הכניסה למתחם ${r0(p.dGate)} מטר מהבית` : ''].filter(Boolean).join('; '), 'noise'])
  if (has('build')) rows.push(['תקופת הבנייה', `חציבה של ${num(PLAN.excavation)} מ"ק בתחום שגבולו ${r0(p.toEdge)} מטר מהבית, בלי לוח זמנים`, 'build'])
  const rule = (id: string) => VALUE_RULES.find(v => v.id === id)
  let h = head(date) + `<h1>תכנית ${PLAN.number}, הר אדר: ירידת ערך צפויה של הבית ברחוב ${fill(w.address, 'כתובת')}</h1>`
  h += `<h2>הנכס</h2><p>בית מגורים ברחוב ${fill(w.address, 'כתובת')}, הר אדר, בבעלות ${fill(w.name, 'שם מלא')}. שטח המגרש: ${fill(w.plot ?? '', 'שטח המגרש במ"ר')} מ"ר. שטח בנוי: ${fill(w.built ?? '', 'שטח בנוי במ"ר, לפי הארנונה')} מ"ר. ${mark(`הבית נמצא ${where(p)}.`)}</p>`
  h += `<h2>העיקרון</h2><p>${mark('ירידת ערך נמדדת כהפרש בין שווי השוק של הבית ערב התכנית לבין שוויו אחריה.')} ${VALUE_LAW}</p>`
  h += `<h2>הפרמטרים השמאיים, והנתון של הבית בכל אחד מהם</h2><table><tr><th style="width:17%">הפרמטר</th><th style="width:38%">הנתון של הבית (חישוב ממסמכי התכנית)</th><th>כלל האצבע השמאי, והמקור</th></tr>`
  rows.forEach(([name, data, id]) => { const v = rule(id); h += `<tr><td><b>${name}</b></td><td>${esc(data)}</td><td>${v ? `${esc(v.rule)}<br><span style="font-size:.86em;color:#666">${esc(v.src)}</span>` : 'שיעור שפורסם לא אותר. ייקבע בחוות הדעת השמאית.'}</td></tr>` })
  h += `</table>`
  h += `<h2>שווי הבית היום, ושוויו אחרי התכנית</h2>`
  h += SALES.length ? `<p>עסקאות ומחירים שפורסמו בהר אדר:</p><p>${SALES.map((s, i) => `(${i + 1}) ${esc(s.what)}: <b>${esc(s.price)}</b>. <span style="font-size:.86em;color:#666">${esc(s.src)}</span>`).join('<br>')}</p>` : ''
  h += `<p><b>להמחשה בלבד (הנחה):</b> לפי שווי של כ-${SALE_REF} מיליון ש"ח, כל אחוז של פגיעה שווה כ-${Math.round(SALE_REF * 10)} אלף ש"ח. בטווח שנדון בהחלטות שלעיל, 3% עד 13%, מדובר בכ-${Math.round(SALE_REF * 30)} עד ${Math.round(SALE_REF * 130)} אלף ש"ח.</p>`
  h += `<p><b>החישוב לבית:</b> שווי הבית היום <span class="todo">[שווי לפי שמאי או לפי עסקאות השוואה]</span> ש"ח, כפול שיעור הפגיעה המצטבר <span class="todo">[שיעור באחוזים, לפי חוות הדעת]</span>, שווה לירידת הערך. ${mark('שווי הבית בסיום הפרויקט הוא שוויו של בית צמוד קרקע שמעליו בניינים של עד 7 קומות, ולא של בית מול שטח פתוח.')}</p>`
  h += `<h2>המבוקש</h2><p>(1) לדחות את התכנית, או להפחית את הגובה והצפיפות מול הבית כך שהפגיעה תימנע.<br>(2) לחייב את מגיש התכנית להגיש חוות דעת שמאית על ירידת הערך של הבתים הגובלים, לפני ההכרעה בהתנגדויות.<br>(3) להתנות את אישור התכנית בכתב שיפוי מלא של היזם לכל תביעת פיצויים.<br>(4) אנו שומרים על זכותנו להגיש חוות דעת של שמאי מקרקעין, ועל כל זכות וסעד בגין ירידת הערך לפי הדין החל.</p>`
  h += `<p style="font-size:.86em;color:#666">מכתב זה אינו חוות דעת שמאית. הנתונים על הבית מחושבים ממסמכי התכנית שהופקדו. את שיעור הפגיעה ואת השווי קובע שמאי מקרקעין.</p>`
  return h + sig(w)
}
