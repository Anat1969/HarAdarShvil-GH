/** The personal letters of one house: a short objection and a letter on loss of value.
 *  Every figure comes from the same engines as the pages (distance, heights, sun), so two houses never get the same letter.
 *  A reason enters the letter only when the position of the house supports it. Each reason is built the same way:
 *  the claim, the figure of this house, why it matters, and what is asked. Figures are marked by level of knowledge. */
import { site, adjacent, apartments, sideOf, polyDist, ground, type Building, type Neighbour } from './site'
import { analyse, yearFor, type HouseResult } from './shadow'
import { PLAN, SRC, LEVEL_LABEL, type Level } from './facts'

export interface Profile {
  n: Neighbour; side: string; toEdge: number
  near: Building | null; dApt: number; rise: number; drop: number; angle: number; within: Building[]; units: number; dEnv: number
  sun: { lost: number; before: number; from: number; to: number; rank: number; env: number } | null
  open: { d: number; area: number } | null
  /** hours of direct sun lost on an average day of the year: as drawn, and by the largest volume the instructions allow */
  sunYear: { a: number; e: number }
  dRoad: number; dGate: number; street: string
}
let SUN: { a: HouseResult[]; e: HouseResult[] } | null = null
const sunOf = () => (SUN ??= { a: analyse('appendix'), e: analyse('envelope') })

const avg = (m: { lost: number }[]) => m.reduce((t, x) => t + x.lost, 0) / Math.max(1, m.length)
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
    sunYear: { a: avg(yearFor(n, 'appendix')), e: avg(yearFor(n, 'envelope')) },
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
/** the figures of a sentence in bold black, so that each clause can be read by its numbers alone */
const KEY = /(כ-)?\d[\d,.]*\+?\s?(?:מטר מעוקב|מיליון ש"ח|אלף ש"ח|ש"ח|מ"ק|מ"ר|מטר|מעלות|קומות|דירות|בניינים|שעות שמש|שעות|משקי בית|%)|\d+\.\d+ ל-\d+\.\d+|\d\d:\d\d|פי חמישה|מנחה בלבד|מנחה|אין בהן לוח זמנים|בלי לוח זמנים|לא נבדקה|במקום ה-\d+/g
const b = (t: string) => esc(t).replace(KEY, m => `<b>${m}</b>`)
export interface Who { name: string; address: string; phone: string; plot?: string; built?: string }
const head = (date: string) => `<p>תאריך: ${date}</p><p>לכבוד<br><b>מועצת התכנון העליונה, ועדת המשנה להתנגדויות</b><br>באמצעות לשכת התכנון המרכזית, המנהל האזרחי לאזור יהודה ושומרון, בית אל</p><p>העתק: המועצה המקומית הר אדר</p>`
const sig = (w: Who) => `<div class="sig"><p>בכבוד רב,</p><p><b>${esc(w.name.trim())}</b><br>${esc(w.address.trim())}, הר אדר${w.phone.trim() ? `<br>טלפון: ${esc(w.phone.trim())}` : ''}</p><p>שם החותם/ת: ________________&nbsp;&nbsp; תעודת זהות: ________________&nbsp;&nbsp; חתימה: ________________</p></div>`
const where = (p: Profile) => `כ-${r0(p.toEdge)} מטר מגבול התכנית, מצד ${p.side}`

/** Rules of thumb of appraisers, each with its published source, and the share of the value it stands for at this house.
 *  A parameter with no published rate carries no percentage and stays out of the total, so the total is the low side. */
export interface ValueRow { id: string; name: string; data: string; rule: string; src: string; lo: number; hi: number }
export const SALES: { what: string; price: string; src: string }[] = [
  { what: 'נוף הרים 40, 275 מ"ר, 3.4.2025', price: '16,254 ש"ח למ"ר, כ-4.47 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'נוף הרים 45, 255 מ"ר, 21.11.2024', price: '18,039 ש"ח למ"ר, כ-4.60 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'נוף הרים 25, 204 מ"ר, 10.10.2024', price: '21,078 ש"ח למ"ר, כ-4.30 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'רחוב נוף הרים, 3 עסקאות בשנת 2023', price: 'ממוצע של 5.2 מיליון ש"ח', src: 'אתר מדדירות, לפי נתוני רשות המסים' },
]
/** the reference value for the sums: the average of the three dated sales on נוף הרים, in million shekels */
export const SALE_REF = 4.5
const SUN_RATE = 2.6, VIEW = [6, 13.5], DENSITY = 3

export function valueRows(p: Profile): ValueRow[] {
  const rs = reasonsOf(p), has = (id: string) => rs.some(r => r.id === id), nb = p.near, rows: ValueRow[] = []
  if (nb && has('height')) rows.push({ id: 'view', name: 'נוף ומבט פתוח', data: `ראש הבניין ${r0(p.rise)} מטר מעל החצר, במרחק ${r0(p.dApt)} מטר, בזווית של ${r0(p.angle)} מעלות.`, lo: VIEW[0], hi: VIEW[1],
    rule: 'מחקר השמאי הממשלתי (אודיש ופליישמן, 2,811 עסקאות): נוף פתוח שווה 6% עד 13.5% ממחיר הדירה. המחקר עסק בנוף לים, והוא מובא בהיקש.', src: 'TheMarker, themarker.com/realestate/1.2434474' })
  if (p.sun && has('sun')) rows.push({ id: 'sun', name: 'שמש ואור', data: `אובדן של ${r1(p.sun.lost)} עד ${r1(p.sun.env)} שעות שמש ביום חורף, ובממוצע שנתי ${r1(p.sunYear.a)} עד ${r1(p.sunYear.e)} שעות ביום.`, lo: p.sunYear.a * SUN_RATE, hi: p.sunYear.e * SUN_RATE,
    rule: `מחקר על יותר מ-5,000 עסקאות (Fleming ואחרים, 2018): כל שעת שמש יומית שווה ${SUN_RATE}% ממחיר הבית. מחקר מניו זילנד, מובא בהיקש.`, src: "Regional Science and Urban Economics 68 (2018), עמ' 268 עד 276" })
  rows.push({ id: 'density', name: 'צפיפות ואופי הסביבה', data: `${PLAN.unitsC} דירות בבנייה רוויה במקום שטח חקלאי פתוח, ליד בית צמוד קרקע.`, lo: DENSITY, hi: DENSITY,
    rule: `ועדת הערר לפיצויים, מחוז מרכז (רחובות, פורסם 1.6.2026): תוספת קומות ליד בית פרטי הוערכה על ידי השמאי ב-${DENSITY}%.`, src: 'מרכז הנדל"ן, nadlancenter.co.il/article/14629' })
  if (has('privacy')) rows.push({ id: 'privacy', name: 'פרטיות', data: `${p.units || nb?.units || 0} דירות מעל החצר, בטווח של 40 מטר.`, lo: 0, hi: 0, rule: 'שיעור שפורסם לא אותר. לא נכלל בסכום.', src: '' })
  if (has('open') || has('traffic')) rows.push({ id: 'noise', name: 'רעש ומטרדים קבועים', data: [p.open ? `שטח ציבורי שמותרים בו ספורט ומתקנים, ${r0(p.open.d)} מטר מהבית.` : '', has('traffic') ? `הכניסה למתחם ${r0(p.dGate)} מטר מהבית.` : ''].filter(Boolean).join(' '), lo: 0, hi: 0,
    rule: 'מחקר השמאי הממשלתי (2002): כל דציבל של רעש תחבורה מעל 46 דציבל מפחית כ-0.95% משווי דירה. בתכנית אין ערכי רעש, ולכן לא נכלל בסכום.', src: 'השמאי אהרון בוץ, חומר לימוד על סעיף 197, butz.co.il' })
  if (has('build')) rows.push({ id: 'build', name: 'תקופת הבנייה', data: `חציבה של ${num(PLAN.excavation)} מ"ק בתחום שגבולו ${r0(p.toEdge)} מטר מהבית, בלי לוח זמנים.`, lo: 0, hi: 0, rule: 'פגיעה זמנית בשווי ובסחירות. שיעור שפורסם לא אותר. לא נכלל בסכום.', src: '' })
  return rows
}
/** the expected loss of value, in per cent: the sum of the parameters that have a published rate */
export function valueRange(p: Profile): { lo: number; hi: number } {
  const rows = valueRows(p)
  return { lo: Math.round(rows.reduce((t, r) => t + r.lo, 0)), hi: Math.round(rows.reduce((t, r) => t + r.hi, 0)) }
}
const pct = (lo: number, hi: number) => (lo <= 0 && hi <= 0 ? 'לא כומת' : Math.abs(hi - lo) < 0.05 ? `${r1(lo).replace(/\.0$/, '')}%` : `${r1(lo).replace(/\.0$/, '')}% עד ${r1(hi).replace(/\.0$/, '')}%`)
const money = (m: number) => (m >= 0.995 ? `${m.toFixed(2).replace(/0$/, '').replace(/\.$/, '')} מיליון ש"ח` : `${Math.round(m * 100) * 10} אלף ש"ח`)

/** the short personal objection: who, where the house stands, the reasons of this house, what is asked */
export function personalLetter(w: Who, p: Profile, date: string): string {
  const rs = reasonsOf(p), v = valueRange(p)
  let h = head(date) + `<h1>התנגדות לתכנית מפורטת מס' ${PLAN.number}, הר אדר ("${PLAN.nickname}")</h1>`
  h += `<h2>המתנגדים והבית</h2><p>אנו, <b>${esc(w.name.trim())}</b>, בעלי הזכויות בבית ברחוב <b>${esc(w.address.trim())}</b>, הר אדר. ${mark(`הבית נמצא ${where(p)}.`)} אנו עלולים להיפגע מאישור התכנית, ומכאן זכותנו להתנגד לה.</p>`
  h += `<h2>תמצית</h2><p>${mark(`התכנית פוגעת בבית שלנו ב-${rs.length} דרכים שאפשר למדוד`)}: ${rs.map(r => `<b>${esc(r.title)}</b>`).join('; ')}. לכל נימוק מובאים הנתון של הבית, ההסבר והמבוקש. המספרים חושבו ממסמכי התכנית שהופקדו: התשריט, ההוראות והחתכים.</p>`
  h += `<h2>הנימוקים</h2>`
  rs.forEach((r, i) => {
    h += `<p style="margin-top:14px"><b>${i + 1}. ${esc(r.title)}: ${mark(esc(r.claim))}</b></p>`
    h += `<p style="margin-inline-start:18px"><b>הנתון:</b> ${b(r.data)}<br><b>ההסבר:</b> ${b(r.why)}<br><b>המבוקש:</b> ${b(r.ask)}<br><span style="font-size:.86em;color:#666">מקור: ${esc(r.src)}. רמת הידע: ${LEVEL_LABEL[r.level]}.</span></p>`
  })
  h += `<p style="margin-top:14px"><b>${rs.length + 1}. ירידת ערך: ${mark(`להערכתנו, שווי הבית יירד ב-${v.lo}% עד ${v.hi}%.`)}</b></p>`
  h += `<p style="margin-inline-start:18px"><b>הנתון:</b> לפי עסקאות ברחוב, מדובר ב<b>כ-${money((SALE_REF * v.lo) / 100)} עד ${money((SALE_REF * v.hi) / 100)}</b>.<br><b>ההסבר:</b> נוף, שמש, פרטיות וצפיפות הם הפרמטרים שלפיהם שמאי מקרקעין אומד שווי. החישוב מפורט במכתב נפרד המצורף להתנגדות זו.<br><b>המבוקש:</b> לחייב את מגיש התכנית בחוות דעת שמאית על הבתים הגובלים, ובכתב שיפוי מלא.</p>`
  h += `<h2>הסעדים</h2><p>(1) <b>לדחות את התכנית.</b><br>(2) לחלופין, <b>לתקן אותה</b> כמבוקש בכל נימוק <b>ולהפקידה מחדש</b>.<br>(3) <b>לזמן אותנו לדיון</b> בהתנגדות, ולאפשר לנו להציג את החתך, מפת הצל וההדמיה של הבית.<br>(4) אנו שומרים על זכותנו להוסיף טענות ולצרף חוות דעת מקצועיות, ובהן חוות דעת של שמאי מקרקעין.</p>`
  return h + sig(w)
}

export function valueLetter(w: Who, p: Profile, date: string): string {
  const rows = valueRows(p), v = valueRange(p), counted = rows.filter(r => r.hi > 0), rest = rows.filter(r => r.hi <= 0)
  const areas = [w.plot?.trim() ? `שטח המגרש <b>${esc(w.plot.trim())} מ"ר</b>` : '', w.built?.trim() ? `השטח הבנוי <b>${esc(w.built.trim())} מ"ר</b>` : ''].filter(Boolean).join(', ')
  let h = head(date) + `<h1>תכנית ${PLAN.number}, הר אדר: ירידת הערך הצפויה של הבית ברחוב ${esc(w.address.trim())}</h1>`
  h += `<p style="text-align:center">מצורף להתנגדות לתכנית, ומהווה חלק ממנה</p>`
  h += `<h2>תמצית</h2><p>${mark(`להערכתנו, אישור התכנית יוריד את שווי הבית ב-${v.lo}% עד ${v.hi}%`)}, שהם <b>כ-${money((SALE_REF * v.lo) / 100)} עד ${money((SALE_REF * v.hi) / 100)}</b>. ההערכה נשענת על <b>${counted.length} פרמטרים שמאיים</b> שיש להם שיעור שפורסם, ועל הנתון של הבית בכל אחד מהם. ${rest.length ? `<b>${rest.length} פרמטרים נוספים</b> לא כומתו ולא נכללו, ולכן ההערכה היא הצד הנמוך.` : ''}</p>`
  h += `<h2>הנכס</h2><p>בית מגורים ברחוב <b>${esc(w.address.trim())}</b>, הר אדר, של <b>${esc(w.name.trim())}</b>${areas ? `: ${areas}` : ''}. ${mark(`הבית נמצא ${where(p)}.`)}${p.near ? ` הבניין הקרוב מתוכנן <b>${r0(p.dApt)} מטר</b> מהבית, וראשו <b>${r0(p.rise)} מטר</b> מעל החצר.` : ''}</p>`
  h += `<h2>העיקרון</h2><p>${mark('ירידת ערך היא ההפרש בין שווי השוק של הבית ערב התכנית לבין שוויו אחריה.')} זהו המבחן המקובל בשמאות המקרקעין: <b>מצב קודם מול מצב חדש</b>. פגיעה עקיפה נבחנת לפי נוף, שמש, פרטיות, צפיפות, רעש ונגישות.</p>`
  h += `<h2>הפרמטרים השמאיים, והנתון של הבית בכל אחד מהם</h2><table><tr><th style="width:15%">הפרמטר</th><th style="width:30%">הנתון של הבית</th><th>כלל האצבע השמאי, והמקור</th><th style="width:15%">השיעור בבית</th></tr>`
  rows.forEach(r => (h += `<tr><td><b>${r.name}</b></td><td>${b(r.data)}</td><td>${b(r.rule)}${r.src ? `<br><span style="font-size:.86em;color:#666">${esc(r.src)}</span>` : ''}</td><td style="text-align:center"><b>${r.hi > 0 ? mark(pct(r.lo, r.hi)) : pct(r.lo, r.hi)}</b></td></tr>`))
  h += `<tr><td colspan="3"><b>סך הכול, בפרמטרים שכומתו</b></td><td style="text-align:center"><b>${mark(`${v.lo}% עד ${v.hi}%`)}</b></td></tr></table>`
  h += `<p style="font-size:.9em">אופן החישוב: השיעור של השמש הוא ${SUN_RATE}% כפול שעות השמש שהבית מאבד ביום ממוצע בשנה, לפי הבינוי המוצג ולפי הנפח המרבי שההוראות מתירות. הסכום הוא חיבור של הפרמטרים שכומתו. הנתונים של הבית חושבו ממסמכי התכנית שהופקדו.</p>`
  h += `<h2>שווי הבית היום, ושוויו אחרי התכנית</h2><p>עסקאות ברחוב נוף הרים, הר אדר:</p><p>${SALES.map((s, i) => `(${i + 1}) ${esc(s.what)}: <b>${esc(s.price)}</b>. <span style="font-size:.86em;color:#666">${esc(s.src)}.</span>`).join('<br>')}</p>`
  h += `<p>${mark(`לפי שווי של כ-${SALE_REF} מיליון ש"ח, כל אחוז של פגיעה שווה כ-${Math.round(SALE_REF * 10)} אלף ש"ח.`)} ירידה של <b>${v.lo}% עד ${v.hi}%</b> היא <b>כ-${money((SALE_REF * v.lo) / 100)} עד ${money((SALE_REF * v.hi) / 100)}</b>, ושווי הבית בסיום הפרויקט יהיה <b>כ-${money(SALE_REF * (1 - v.hi / 100))} עד ${money(SALE_REF * (1 - v.lo / 100))}</b>. זהו שוויו של בית צמוד קרקע שמעליו בניינים של <b>עד 7 קומות</b>, ולא של בית מול שטח פתוח.</p>`
  h += `<h2>המבוקש</h2><p>(1) <b>לדחות את התכנית</b>, או להפחית את הגובה והצפיפות מול הבית כך שהפגיעה תימנע.<br>(2) <b>לחייב את מגיש התכנית בחוות דעת שמאית</b> על ירידת הערך של הבתים הגובלים, לפני ההכרעה בהתנגדויות.<br>(3) להתנות את אישור התכנית ב<b>כתב שיפוי מלא</b> של היזם.<br>(4) אנו שומרים על זכותנו להגיש חוות דעת של שמאי מקרקעין, ועל כל זכות וסעד בגין ירידת הערך לפי הדין החל.</p>`
  h += `<p style="font-size:.86em;color:#666">ההערכה שבמכתב זה היא של המתנגדים, והיא נשענת על המקורות שצוינו. היא אינה חוות דעת של שמאי מקרקעין.</p>`
  return h + sig(w)
}
