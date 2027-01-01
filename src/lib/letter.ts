/** The personal letters of one house: a short objection and a letter on loss of value.
 *  Every figure comes from the same engines as the pages (distance, heights, sun), and the key of the home chooses the wording and the build,
 *  so two homes never get the same letter, not even the two halves of one two-family house.
 *  A reason enters the letter only when the position of the house supports it. Each reason is built the same way:
 *  the claim, the figure of this house, why it matters, and what is asked. Figures are marked by level of knowledge. */
import { site, adjacent, apartments, sideOf, polyDist, ground, type Building, type Neighbour, type Pt } from './site'
import { analyse, yearFor, type HouseResult } from './shadow'
import { PLAN, SRC, LEVEL_LABEL, type Level } from './facts'
import ADDR from '../data/addresses.json'

export interface Profile {
  n: Neighbour; side: string; toEdge: number
  near: Building | null; dApt: number; rise: number; drop: number; angle: number; within: Building[]; units: number; dEnv: number
  sun: { lost: number; before: number; from: number; to: number; rank: number; env: number } | null
  open: { d: number; area: number } | null
  /** hours of direct sun lost on an average day of the year: as drawn, and by the largest volume the instructions allow */
  sunYear: { a: number; e: number }
  dRoad: number; dGate: number; street: string
  /** existing houses that stand between this house and the nearest building: the house is then in the second row. `over` is how far the building rises above their roofs */
  between: { label: string; over: number }[]
  /** the length of the side of the nearest building that faces the house, and the direction from the house to it */
  front: number; toward: string
}
const WIND = ['צפון', 'צפון מזרח', 'מזרח', 'דרום מזרח', 'דרום', 'דרום מערב', 'מערב', 'צפון מערב']
const cen = (q: Pt[]): Pt => [q.reduce((t, v) => t + v[0], 0) / q.length, q.reduce((t, v) => t + v[1], 0) / q.length]
const len = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** the distance from a point to a segment, and where along the segment (0 to 1) the nearest point is */
const toSeg = (q: Pt, a: Pt, b: Pt) => { const l = len(a, b) ** 2 || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)); return { d: len(q, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]), t } }
const labelOf = (id: string) => { const a = (ADDR as Record<string, { street?: string; no?: string }>)[id]; return a?.street && a.no ? `${a.street} ${a.no}` : '' }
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
  const bc = near ? cen(near.b.p) : null
  const between = !bc ? [] : site.neighbours.filter(m => m.id !== id && !m.public).map(m => ({ m, s: toSeg(m.c, n.c, bc) })).filter(x => x.s.d < 12 && x.s.t > 0.15 && x.s.t < 0.95 && labelOf(x.m.id))
    .map(x => ({ label: labelOf(x.m.id), over: near!.b.top - (x.m.ground + x.m.h) })).filter(x => x.over > 0)
  const edges = near ? near.b.p.map((a, i) => [a, near.b.p[(i + 1) % near.b.p.length]] as [Pt, Pt]).sort((x, y) => len(cen(x), n.c) - len(cen(y), n.c)) : []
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
    between, front: edges[0] ? len(edges[0][0], edges[0][1]) : 0, toward: bc ? WIND[Math.round((((Math.atan2(bc[0] - n.c[0], bc[1] - n.c[1]) * 180) / Math.PI + 360) % 360) / 45) % 8] : '',
    dRoad: polyDist(n.p, site.newRoad).d, dGate: polyDist(n.p, [site.newRoad[0], site.newRoad[0]]).d, // the southern end of the new road is the only entrance
  }
}

export interface Reason { id: string; title: string; claim: string; data: string; why: string; ask: string; level: Level; src: string }
const r0 = (v: number) => v.toFixed(0), r1 = (v: number) => v.toFixed(1)
const hm = (t: number) => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`
const num = (v: number) => v.toLocaleString('he-IL')

/* ---- one house, one wording ----
 * Every family sends its own letter, so no two may read as copies of one form. The seed is the key of the home (of the unit, in a two-family house).
 * It chooses, for each sentence, one of a few wordings that say the same thing, and it chooses the build of the letter: its headings, the order of
 * its reasons, whether the requests follow each reason or close the letter, a table or a list. The facts and the figures never depend on the seed. */
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const pick = <T,>(seed: string, salt: string, a: T[]): T => a[seed ? hash(`${seed}/${salt}`) % a.length : 0]
/** the second home of a two-family house is moved one step on, so that the two never share a build */
const turn = (seed: string, salt: string, n: number) => (seed ? (hash(`${seed.split('-')[0]}/${salt}`) + (Number(seed.split('-')[1]) || 1) - 1) % n : 0)
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ו${a[a.length - 1]}`)

/** the reasons that the position of this house supports, the heaviest first. The seed chooses the wording and the order, never the content. */
export function reasonsOf(p: Profile, seed = ''): Reason[] {
  const out: Reason[] = [], b = p.near, v = <T,>(salt: string, a: T[]) => pick(seed, salt, a)
  const row2 = p.between.length > 0, front = p.front > 8 ? ` החזית שפונה אל הבית ארוכה כ-${r0(p.front)} מטר.` : ''
  if (b && p.dApt < 60) {
    const extra = `${p.drop > 2 ? ` הקרקע שעליה הוא עומד גבוהה מהחצר בכ-${r0(p.drop)} מטר, ומעליה נוספים עד ${b.hmax} מטר של בנייה.` : ''}${p.within.length > 1 ? ` בטווח של 40 מטר מהבית מתוכננים ${p.within.length} בניינים ובהם ${p.units} דירות.` : ''}`
    const reach = p.dEnv < p.dApt - 1
    const over = row2 ? ` בין הבית למתחם ${p.between.length > 1 ? 'עומדים הבתים' : 'עומד הבית'} ${list(p.between.map(x => x.label))}, וראש הבניין גבוה ${p.between.length > 1 ? 'מגגותיהם' : 'מגגו'} בכ-${r0(Math.min(...p.between.map(x => x.over)))} מטר (הנחה: בית בגובה ${p.n.h} מטר).` : ''
    out.push({
      id: 'height', level: 'computed', src: `${SRC.tasrit}; ${SRC.horaot}, טבלה 2 (עמ' 11); החתכים שבמסמך הסביבתי`,
      title: row2 ? v('h.t2', ['קו הרקיע', 'בניין מעל גגות הרחוב', 'גובה הבינוי']) : v('h.t', ['גובה ומרחק', 'בניין גבוה בסמוך לבית', 'קרבה וגובה']),
      claim: row2 ? v('h.c2', ['הבניין יתנשא מעל גגות הבתים שמפרידים בינינו לבין המתחם.', 'שורת הבתים שלפנינו לא תסתיר את הבינוי, כי הוא גבוה ממנה.', 'מעל גגות השכנים, במקום שבו נראים היום שמיים, תעמוד חזית בנויה.'])
        : v('h.c', ['הבינוי המוצע חריג ביחס לבית בגובהו ובקרבתו.', 'בניין בגובה כזה, במרחק כזה, אינו מתאים לשכנות עם בית פרטי.', 'התכנית מציבה מול הבית בניין גבוה, במרחק קצר ממנו.']),
      data: v('h.d', [
        `הבניין הקרוב, במגרש ${b.plot}, מתוכנן כ-${r0(p.dApt)} מטר מהבית, מצד ${p.toward}. ראשו במפלס ${r1(b.top)}+ מטר, כ-${r0(p.rise)} מטר מעל מפלס הקרקע של הבית (${r1(p.n.ground)}+).`,
        `מפלס הקרקע של הבית הוא ${r1(p.n.ground)}+. ראש הבניין הקרוב, במגרש ${b.plot}, מתוכנן במפלס ${r1(b.top)}+, כלומר כ-${r0(p.rise)} מטר מעליו, ובמרחק של כ-${r0(p.dApt)} מטר לכיוון ${p.toward}.`,
      ]) + front + over + extra,
      why: v('h.w', [
        `מהחצר ייראה ראש הבניין בזווית של כ-${r0(p.angle)} מעלות מעל האופק: קיר בנוי במקום שמיים. קו הבניין המחייב הוא 3 מטר בלבד ונספח הבינוי מנחה${reach ? `, ולכן הבנייה רשאית להתקרב עד כ-${r0(p.dEnv)} מטר מהבית` : ''}.`,
        `מי שיעמוד בחצר יראה את קצה הבניין בזווית של כ-${r0(p.angle)} מעלות מעל האופק. נספח הבינוי מנחה בלבד, וקו הבניין המחייב הוא 3 מטר${reach ? `, כך שהבנייה בפועל יכולה להגיע עד כ-${r0(p.dEnv)} מטר מהבית` : ''}.`,
        `ראש הבניין ייראה מהחצר בזווית של כ-${r0(p.angle)} מעלות מעל האופק, במקום שבו נראים היום שמיים. הגובה והמיקום שבנספח הבינוי אינם מחייבים: קו הבניין הוא 3 מטר${reach ? `, והבנייה רשאית להתקרב עד כ-${r0(p.dEnv)} מטר מהבית` : ''}.`,
      ]),
      ask: row2 ? v('h.a2', [
        'לקבוע מפלס מוחלט מרבי לבניין, שלא יעלה על גגות הבתים הקיימים שלפניו, ולחייב נסיגה של הקומות שמעל קו זה.',
        'להנמיך את הבניין אל קו הגגות של הבתים הקיימים, או להסיג את קומותיו העליונות בחזית הפונה אלינו, ולעגן זאת במפלס מוחלט מחייב.',
      ]) : v('h.a', [
        "לקבוע קו בניין של 10 מטר לפחות מול הבתים הקיימים, להגביל את הגובה מולם לגובה של מגורים א' (12 מטר), ולקבוע מפלס מוחלט מרבי מחייב לכל בניין.",
        "להרחיק את הבינוי ל-10 מטר לפחות מגבול המגרשים הקיימים, להנמיך אותו מול הבתים לגובה של 12 מטר, כמו במגורים א', ולכתוב בהוראות מפלס עליון מחייב לכל בניין.",
        'שלושה תיקונים: קו בניין של 10 מטר לפחות מול הבתים הקיימים, גובה מרבי של 12 מטר בחזית הפונה אליהם, ומפלס מוחלט מרבי שיחייב כל בניין.',
      ]),
    })
    const bs = p.within.length ? p.within : [b], units = p.units || b.units, floors = Math.max(...bs.map(x => x.floors))
    out.push({
      id: 'privacy', level: 'computed', src: `${SRC.tasrit}; ${SRC.horaot}, טבלה 2 (עמ' 11)`,
      title: v('p.t', ['פרטיות', 'מבט אל החצר', 'חשיפה למבט מלמעלה']),
      claim: v('p.c', ['החצר וחדרי הבית ייחשפו למבט ישיר מלמעלה.', 'דירות רבות ישקיפו אל החצר ואל חלונות הבית.', 'הבית יהפוך מבית פרטי לבית שצופים עליו מלמעלה.']),
      data: v('p.d', [
        `${units} דירות בבניינים של עד ${floors} קומות, במרחק ${r0(p.dApt)} מטר ומעלה. הקומות העליונות גבוהות מהחצר בכ-${r0(p.rise)} מטר.`,
        `מול הבית מתוכננות ${units} דירות, בבניינים של עד ${floors} קומות. הקרוב שבהם ${r0(p.dApt)} מטר מהבית, וקומותיו העליונות כ-${r0(p.rise)} מטר מעל החצר.`,
      ]),
      why: v('p.w', [
        'מבט מלמעלה אי אפשר לחסום בגדר או בצמחייה. השימוש בחצר, במרפסות ובחדרים הפונים למתחם משתנה לצמיתות.',
        'גדר, פרגולה או עצים אינם חוסמים מבט שמגיע מגובה כזה. החצר והחדרים שפונים למתחם יאבדו את פרטיותם לתמיד.',
        'אין אמצעי סביר שמסתיר חצר מפני דירות שנמצאות מעליה. זהו שינוי קבוע באופן השימוש בבית ובחצר.',
      ]),
      ask: v('p.a', [
        'לחייב נסיגת קומות ואיסור מרפסות וחלונות ראשיים בחזית הפונה לבתים הקיימים, ורצועת נטיעות בוגרות כתנאי לאכלוס.',
        'לאסור מרפסות וחלונות ראשיים בחזית הפונה אל הבתים הקיימים, לחייב נסיגה של הקומות העליונות, ולהתנות את האכלוס בנטיעת עצים בוגרים לאורך הגבול.',
        'להפנות את הדירות לכיוון אחר, להסיג את הקומות העליונות, ולנטוע רצועת עצים בוגרים בגבול המתחם לפני האכלוס.',
      ]),
    })
  }
  if (p.sun && p.sun.lost >= 0.5) {
    const s = p.sun, when = s.from < 10.5 ? 'הבוקר' : s.from >= 14 ? 'אחר הצהריים' : 'הצהריים', share = r0((s.lost / s.before) * 100)
    const env = s.env > s.lost + 0.05, rank = s.rank <= 10 ? ` מבין בתי הסביבה, הבית במקום ה-${s.rank} בחומרת הפגיעה.` : ''
    out.push({
      id: 'sun', level: 'computed', src: `חישוב הצללה על בסיס ${SRC.tasrit} והחתכים; ${SRC.env} (אין בו ניתוח הצללה)`,
      title: v('s.t', ['שמש', 'הצללה', 'שמש בחורף']),
      claim: v('s.c', ['הבית מאבד שמש ישירה בחורף, והתכנית לא בדקה זאת.', `הבניינים יטילו צל על הבית בשעות ${when} של החורף.`, 'התכנית גורעת מהבית שעות שמש, ואין בה בדיקת הצללה.']),
      data: v('s.d', [
        `ב-21 בדצמבר מאבד הבית כ-${r1(s.lost)} שעות שמש מתוך ${r1(s.before)} (${share}%), בין ${hm(s.from)} ל-${hm(s.to)}.${env ? ` לפי הנפח המרבי שההוראות מתירות האובדן מגיע ל-${r1(s.env)} שעות.` : ''}${rank}`,
        `ביום הקצר בשנה, 21 בדצמבר, יש לבית היום ${r1(s.before)} שעות שמש. אחרי הבנייה ייגרעו מהן כ-${r1(s.lost)} שעות (${share}%), מ-${hm(s.from)} עד ${hm(s.to)}.${env ? ` אם ימוצה הנפח שההוראות מתירות, האובדן יגיע ל-${r1(s.env)} שעות.` : ''}${rank}`,
      ]),
      why: v('s.w', [
        'שמש החורף היא חימום, אור יום, דוד שמש ומערכת סולארית. במסמך הסביבתי יש כותרת "הצללה" ואין בו מפת צל אחת.',
        'בחורף השמש היא שמחממת את הבית ומאירה אותו, והיא שמפעילה את דוד השמש ואת הלוחות הסולאריים. במסמך הסביבתי מופיעה הכותרת "הצללה", אבל אין בו מפת צל.',
        'שעות שמש בחורף הן חום, אור ומים חמים. מגיש התכנית לא הציג ניתוח הצללה: במסמך הסביבתי יש כותרת כזו, ואין בו מפת צל אחת.',
      ]),
      ask: v('s.a', [
        'לחייב ניתוח הצללה מוסמך לבית, ולהתאים את הבינוי כך שלא ייגרעו ממנו שעות שמש בחורף.',
        'לדרוש ניתוח הצללה מוסמך לכל בית גובל, ולהנמיך או להרחיק את הבינוי עד שלא ייגרעו מהבית שעות שמש בחורף.',
        'להתנות את הדיון בתכנית בהגשת ניתוח הצללה מוסמך, ולתקן את הבינוי לפי תוצאותיו.',
      ]),
    })
  }
  if (p.drop > 3 && p.toEdge < 40) {
    const st = p.street === 'נוף הרים' ? ' קו הניקוז והביוב של המתחם מתחבר לרחוב נוף הרים, הרחוב של הבית.' : ''
    out.push({
      id: 'water', level: 'fact', src: `${SRC.drain}; ${SRC.drainSheet}; ${SRC.horaot}, הוראות פיתוח`,
      title: v('w.t', ['נגר, קירות תמך ויציבות', 'מים, קירות תמך ויציבות הקרקע']),
      claim: v('w.c', ['הבית נמצא במורד התכנית, והשפעת הנגר והחפירה עליו לא נבדקה.', 'הבית נמוך מהמתחם, ואיש לא בדק לאן יזרמו המים ומה יקרה לקרקע שמעליו.']),
      data: v('w.d', [
        `הבית נמוך מהקרקע שבמגרש הקרוב בכ-${r0(p.drop)} מטר (חישוב), במרחק ${r0(p.toEdge)} מטר מגבול התכנית. מקדם הנגר עולה מ-${PLAN.runoffBefore} ל-${PLAN.runoffAfter}, ספיקת השיא עולה פי חמישה, וההוראות מתירות קיר תמך רצוף של עד ${PLAN.retaining} מטר.`,
        `מקדם הנגר במתחם עולה מ-${PLAN.runoffBefore} ל-${PLAN.runoffAfter}, וספיקת השיא עולה פי חמישה. הבית נמצא ${r0(p.toEdge)} מטר מגבול התכנית, וכ-${r0(p.drop)} מטר מתחת לקרקע שבמגרש הקרוב (חישוב). ההוראות מתירות מעליו קיר תמך רצוף של עד ${PLAN.retaining} מטר.`,
      ]) + st,
      why: v('w.w', [
        'נספח הניקוז לא בודק מה קורה לבתים הנמוכים כשנפח האיגום מתמלא, וחוות הדעת הגיאולוגית נדחתה לשלב ההיתר.',
        'נספח הניקוז עוסק במתחם עצמו, ולא בבתים שמתחתיו. הבדיקה הגיאולוגית נדחתה לשלב ההיתר, כלומר אל אחרי שלב ההתנגדויות.',
      ]),
      ask: v('w.a', [
        'לחייב בדיקה הידרולוגית וגיאולוגית של הבתים שבמורד כבר בשלב התכנית, ולהגביל קירות תמך מולם ל-3 מטר בדירוג.',
        'להשלים כבר עכשיו בדיקה הידרולוגית וגיאולוגית לבתים שבמורד, ולקבוע שקירות התמך מולם יהיו מדורגים ולא יעלו על 3 מטר.',
      ]),
    })
  }
  if (p.toEdge < 60) out.push({
    id: 'build', level: 'fact', src: `${SRC.horaot}, פרקי עבודות עפר, חציבה ושלביות; ${SRC.env}`,
    title: v('b.t', ['תקופת הבנייה', 'חציבה ועבודות עפר', 'העבודות באתר']),
    claim: v('b.c', ['חציבה בסלע בהיקף גדול ליד הבית, בלי לוח זמנים.', 'העבודות יימשכו זמן שאיש לא הגדיר, והבית נמצא בטווח הרעש, האבק והרעידות.', 'התכנית מתירה חציבה וגריסה ליד הבית, ולא קובעת מתי הן יסתיימו.']),
    data: v('b.d', [
      `חפירה וחציבה של כ-${num(PLAN.excavation)} מטר מעוקב, בתחום שגבולו כ-${r0(p.toEdge)} מטר מהבית. ההוראות מתירות גריסה באתר ובנייה בשלבים, ואין בהן לוח זמנים.`,
      `היקף החפירה והחציבה הוא כ-${num(PLAN.excavation)} מ"ק, וגבול העבודות עובר כ-${r0(p.toEdge)} מטר מהבית. ההוראות מתירות גריסה באתר וביצוע בשלבים, בלי לוח זמנים.`,
    ]),
    why: v('b.w', [
      'רעש, אבק ורעידות פוגעים במבנה ובאיכות החיים, ואין בתכנית ערכי רעש צפויים ולא ניטור.',
      'בתכנית אין תחזית רעש, אין דרישת ניטור ואין הגנה על מבנים קיימים. הנזק לבית ולשגרת החיים יתברר רק תוך כדי העבודות.',
      'רעידות של חציבה עלולות לפגוע במבנה, והאבק והרעש בחיי היומיום. ההוראות לא מגבילות אותם ולא מחייבות מדידה.',
    ]),
    ask: v('b.a', [
      'לחייב סקר מצב קיים של הבית לפני העבודות, ניטור רעידות ואבק, איסור גריסה ופיצוצים, לוח זמנים מרבי וערבות לתיקון נזקים.',
      'תיעוד מצב הבית לפני תחילת העבודות, ניטור רציף של רעידות ואבק, איסור על גריסה ועל פיצוצים, משך ביצוע מרבי, וערבות לתיקון נזקים.',
      'לקבוע בהוראות: סקר מבנים מקדים, ניטור רעידות ואבק, בלי גריסה ובלי פיצוצים, לוח זמנים מחייב וערבות בנקאית לנזקים.',
    ]),
  })
  if (p.open) {
    const area = num(Math.round(p.open.area / 10) * 10)
    out.push({
      id: 'open', level: 'fact', src: `${SRC.horaot}, סעיף 4.1 והוראות השטח הציבורי הפתוח`,
      title: v('o.t', ['השטח הציבורי הפתוח שליד הבית', 'השטח הציבורי שבגבול החצר']),
      claim: v('o.c', ['מה שמוצג כגינה רשאי להפוך למגרש ספורט מואר או למתקן הנדסי.', 'השטח הציבורי שליד הבית אינו מובטח כגינה: ההוראות מתירות בו מגרש ספורט ומתקנים הנדסיים.']),
      data: v('o.d', [
        `שטח ציבורי פתוח של כ-${area} מ"ר נמצא כ-${r0(p.open.d)} מטר מהבית (חישוב). ההוראות מתירות בו מגרשי ספורט ומתקנים הנדסיים בתכסית של עד 5%, בלי הגבלת שעות, תאורה או רעש.`,
        `כ-${r0(p.open.d)} מטר מהבית (חישוב) מסומן שטח ציבורי פתוח של כ-${area} מ"ר. לפי ההוראות מותרים בו מגרשי ספורט, וגם מתקנים הנדסיים בתכסית של עד 5%. אין בהן הגבלה על שעות, על תאורה או על רעש.`,
      ]),
      why: v('o.w', [
        'מגרש ספורט מואר או חדר שנאים בגבול החצר הם מטרד קבוע, והמיקום ייקבע רק אחרי שלב ההתנגדויות.',
        'מגרש ספורט בלי הגבלת שעות, או חדר שנאים, במרחק כזה מהבית הם מטרד של רעש ואור. מיקומם ייקבע רק אחרי שלב ההתנגדויות.',
      ]),
      ask: v('o.a', [
        'לאסור בשטח זה מגרשי ספורט מוארים, הפעלה מסחרית ומתקנים הנדסיים, ולסמן בתשריט את מיקום המתקנים.',
        'לקבוע שהשטח ישמש גינה בלבד, בלי מגרשי ספורט מוארים ובלי מתקנים הנדסיים, ולסמן כבר בתשריט היכן ימוקם כל מתקן.',
      ]),
    })
  }
  if (p.dGate < 60 || p.dRoad < 40) out.push({
    id: 'traffic', level: 'reading', src: `${SRC.env}, פרק מערכת הדרכים; ${SRC.tasrit}`,
    title: v('t.t', ['תנועה ליד הבית', 'הכניסה למתחם']),
    claim: v('t.c', ['כל תנועת המתחם עוברת ליד הבית, ואיש לא בדק אותה.', 'הכניסה היחידה למתחם נמצאת ליד הבית, ואין בתכנית בדיקת תנועה.']),
    data: `הכניסה היחידה למתחם נמצאת כ-${r0(p.dGate)} מטר מהבית, והדרך החדשה כ-${r0(p.dRoad)} מטר ממנו (חישוב). ${PLAN.units + PLAN.unitsA} משקי בית, כולל יחידות המשנה, ייכנסו וייצאו בה, ואחריהם משאיות העפר.`,
    why: v('t.w', ['במסמכי התכנית אין ספירות, אין תחזית נסיעות ואין בדיקת קיבולת. נספח התנועה מנחה בלבד.', 'איש לא ספר תנועה, לא חזה נסיעות ולא בדק קיבולת. נספח התנועה שבתכנית מנחה בלבד.']),
    ask: v('t.a', ['לחייב בדיקת השפעה תחבורתית מלאה ותסקיר בטיחות, וחיבור שני לרשת הדרכים.', 'להשלים בדיקת השפעה תחבורתית ותסקיר בטיחות לפני ההכרעה, ולחייב חיבור נוסף לרשת הדרכים.']),
  })
  // the heaviest reason stays first, and the seed sets the order of the others
  return seed ? [out[0], ...out.slice(1).map(r => ({ r, k: hash(`${seed}/order/${r.id}`) })).sort((x, y) => x.k - y.k).map(x => x.r)].filter(Boolean) : out
}

const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
/** the figures of a sentence in bold black, so that each clause can be read by its numbers alone. These letters carry no marker: the families sign and send them. */
const KEY = /(כ-)?\d[\d,.]*\+?\s?(?:מטר מעוקב|מיליון ש"ח|אלף ש"ח|ש"ח|מ"ק|מ"ר|מטר|מעלות|קומות|דירות|בניינים|שעות שמש|שעות|משקי בית|%)|\d+\.\d+ ל-\d+\.\d+|\d\d:\d\d|פי חמישה|מנחה בלבד|מנחה|אין בהן לוח זמנים|בלי לוח זמנים|לא נבדקה|במקום ה-\d+/g
const b = (t: string) => esc(t).replace(KEY, m => `<b>${m}</b>`)
export interface Who { name: string; address: string; phone: string; plot?: string; built?: string }
const where = (p: Profile) => `כ-${r0(p.toEdge)} מטר מגבול התכנית, מצד ${p.side}`

/** Rules of thumb of appraisers, each with its published source, and the share of the value it stands for at this house.
 *  The letter speaks for the resident, so each parameter takes the published range up to its high end.
 *  `extra` marks harm that is temporary, or whose place the plan has not fixed yet: it is shown, and added only to the upper total.
 *  The parameters are compounded, not added: each one takes its share from what the ones before it left. */
export interface ValueRow { id: string; name: string; data: string; rule: string; src: string; lo: number; hi: number; extra?: boolean }
export const SALES: { what: string; price: string; src: string }[] = [
  { what: 'נוף הרים 40, 275 מ"ר, 3.4.2025', price: '16,254 ש"ח למ"ר, כ-4.47 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'נוף הרים 45, 255 מ"ר, 21.11.2024', price: '18,039 ש"ח למ"ר, כ-4.60 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'נוף הרים 25, 204 מ"ר, 10.10.2024', price: '21,078 ש"ח למ"ר, כ-4.30 מיליון ש"ח', src: 'אתר מדלן, עמוד הר אדר' },
  { what: 'רחוב נוף הרים, 3 עסקאות בשנת 2023', price: 'ממוצע של 5.2 מיליון ש"ח', src: 'אתר מדדירות, לפי נתוני רשות המסים' },
]
/** the reference value for the sums: the average of the three dated sales on נוף הרים, in million shekels */
export const SALE_REF = 4.5
const SUN_RATE = 2.6

export function valueRows(p: Profile): ValueRow[] {
  const rs = reasonsOf(p), has = (id: string) => rs.some(r => r.id === id), nb = p.near, rows: ValueRow[] = []
  if (nb && has('height')) rows.push({ id: 'view', name: 'נוף פתוח שנחסם', data: `${p.between.length ? 'קו הרקיע שמעל גגות הבתים שלפנינו נחסם' : 'שטח חקלאי פתוח מוחלף'} בבניין שראשו ${r0(p.rise)} מטר מעל החצר, במרחק ${r0(p.dApt)} מטר, בזווית של ${r0(p.angle)} מעלות.`, lo: 18, hi: 28,
    rule: 'נוף לשטח ירוק שנחסם בבניין חדש מוריד 18% עד 28% משווי הנכס.', src: 'מחלקת המחקר של משרד השמאים המאירי ושות\', גלובס, 23.12.2018' })
  if (p.sun && has('sun')) rows.push({ id: 'sun', name: 'שמש', data: `אובדן של ${r1(p.sun.lost)} עד ${r1(p.sun.env)} שעות שמש ביום חורף, ובממוצע שנתי ${r1(p.sunYear.a)} עד ${r1(p.sunYear.e)} שעות ביום.`, lo: p.sunYear.a * SUN_RATE, hi: p.sunYear.e * SUN_RATE,
    rule: `כל שעת שמש יומית שווה ${SUN_RATE}% ממחיר הבית (מחקר על יותר מ-5,000 עסקאות, מובא בהיקש).`, src: "Fleming ואחרים, Regional Science and Urban Economics 68 (2018), עמ' 268 עד 276" })
  if (has('privacy')) rows.push({ id: 'privacy', name: 'פרטיות, אור ואוויר', data: `${p.units || nb?.units || 0} דירות מעל החצר, במרחק ${r0(p.dApt)} מטר ומעלה, בבניינים של עד ${Math.max(...(p.within.length ? p.within : nb ? [nb] : []).map(x => x.floors), 0)} קומות.`, lo: 6, hi: 15,
    rule: 'קומה אחת נוספת בבניין סמוך, שפגעה בנוף, באוויר ובשמש: המומחה מטעם בית המשפט קבע 6%, ושמאי התובע העריך 15%. כאן מדובר בבניינים שלמים.', src: 'בית משפט השלום בירושלים, ת"א 8773/04, 5.10.2006' })
  rows.push({ id: 'density', name: 'צפיפות ואופי הסביבה', data: `${PLAN.unitsC} דירות בבנייה רוויה ליד בית צמוד קרקע, ביישוב של צמודי קרקע.`, lo: 3, hi: 3,
    rule: 'תוספת קומות ליד בית פרטי הוערכה על ידי השמאי ב-3%.', src: 'ועדת הערר לפיצויים, מחוז מרכז (רחובות), מרכז הנדל"ן, 1.6.2026' })
  if (p.open) rows.push({ id: 'noise', name: 'רעש: מגרש ספורט ושימוש ציבורי', data: `שטח ציבורי שמותרים בו מגרשי ספורט, ${r0(p.open.d)} מטר מהבית, בלי הגבלת שעות ותאורה.`, lo: 5, hi: 10,
    rule: 'דירה צמודה למגרש משחקים: 5%. מגרש ציבורי צמוד לבית מגורים: לא פחות מ-10%.', src: 'לוי יצחק, ynet; המאירי ושות\', גלובס, 23.12.2018' })
  if (has('traffic')) rows.push({ id: 'traffic', name: 'תנועה וחניה', data: `הכניסה היחידה למתחם ${r0(p.dGate)} מטר מהבית, והדרך החדשה ${r0(p.dRoad)} מטר ממנו.`, lo: 5, hi: 10,
    rule: 'בית ברחוב סואן שווה 5% עד 10% פחות מבית ברחוב שקט.', src: 'השמאים ארז כהן ויריב דרורי, ynet 5.7.2014 ומרכז הנדל"ן 2024' })
  if (p.open) rows.push({ id: 'facility', name: 'מתקן הנדסי סמוך', data: `ההוראות מתירות חדר שנאים ומתקנים הנדסיים בשטח הציבורי, ${r0(p.open.d)} מטר מהבית. המיקום לא נקבע.`, lo: 5, hi: 7, extra: true,
    rule: 'חדר טרנספורמציה בבניין: מומחה מטעם בית המשפט העריך 5% עד 7%, ונקבעו 6%.', src: 'פסק דין המובא באתר עורכי הדין פרידמן, fridmanwork.com' })
  if (has('water')) rows.push({ id: 'water', name: 'סיכון הצפה ונגר', data: `הבית ${r0(p.drop)} מטר מתחת למגרש, ומקדם הנגר עולה מ-${PLAN.runoffBefore} ל-${PLAN.runoffAfter}.`, lo: 4.6, hi: 4.6, extra: true,
    rule: 'בית בתחום סיכון הצפה שווה 4.6% פחות (ניתוח של 37 מחקרים).', src: 'Beltrán, Maddison ו-Elliott, Ecological Economics 146 (2018)' })
  if (has('build')) rows.push({ id: 'build', name: 'תקופת הבנייה וסחירות', data: `חציבה של ${num(PLAN.excavation)} מ"ק בתחום שגבולו ${r0(p.toEdge)} מטר מהבית, בלי לוח זמנים.`, lo: 6.5, hi: 12.7, extra: true,
    rule: 'מודל הדחייה: נכס שאי אפשר למכור במחירו בזמן הפגיעה מאבד את היוון תקופת הדחייה, 6.5% לשנה ו-12.7% לשנתיים, בהיוון של 7%.', src: 'השמאי אהרון בוץ, סיכום שיעור על פיצויים לפי סעיף 197, מרץ 2025' })
  return rows
}
const compound = (v: number[]) => (1 - v.reduce((t, x) => t * (1 - x / 100), 1)) * 100
/** the expected loss of value, in per cent. lo and hi: the lasting harm, at the low and the high end of each published range.
 *  top: the high end with the temporary harm and the facilities as well. */
export function valueRange(p: Profile): { lo: number; hi: number; top: number } {
  const rows = valueRows(p), perm = rows.filter(r => !r.extra)
  return { lo: Math.round(compound(perm.map(r => r.lo))), hi: Math.round(compound(perm.map(r => r.hi))), top: Math.round(compound(rows.map(r => r.hi))) }
}
const pct = (lo: number, hi: number) => (Math.abs(hi - lo) < 0.05 ? `${r1(lo).replace(/\.0$/, '')}%` : `${r1(lo).replace(/\.0$/, '')}% עד ${r1(hi).replace(/\.0$/, '')}%`)
const money = (m: number) => (m >= 0.995 ? `${m.toFixed(2).replace(/0$/, '').replace(/\.$/, '')} מיליון ש"ח` : `${Math.round(m * 100) * 10} אלף ש"ח`)

/** how the letter of one home looks on paper: the typeface, its size, and whether headings are underlined and the title centred */
export interface LetterStyle { font: string; size: number; underline: boolean; center: boolean }
export const letterStyle = (seed: string): LetterStyle => ({
  font: pick(seed, 'font', ['David', 'Arial', 'Times New Roman', 'Calibri']), size: pick(seed, 'size', [12, 11.5, 12.5]),
  underline: turn(seed, 'underline', 2) === 0, center: turn(seed, 'center', 2) === 0,
})
const SMALL = 'font-size:.86em;color:#666'
const HEB = 'אבגדהוזחטי'
const h1 = (st: LetterStyle, t: string) => `<h1 style="text-align:${st.center ? 'center' : 'right'};text-decoration:${st.underline ? 'underline' : 'none'}">${t}</h1>`
const h2 = (st: LetterStyle, t: string) => `<h2 style="text-decoration:${st.underline ? 'underline' : 'none'}">${t}</h2>`
function head(date: string, seed: string): string {
  const to = '<b>מועצת התכנון העליונה, ועדת המשנה להתנגדויות</b><br>באמצעות לשכת התכנון המרכזית, המנהל האזרחי לאזור יהודה ושומרון, בית אל'
  return pick(seed, 'date', [`<p>תאריך: ${date}</p>`, `<p style="text-align:left">${date}</p>`, `<p>הר אדר, ${date}</p>`])
    + pick(seed, 'to', [`<p>לכבוד<br>${to}</p>`, `<p>אל: ${to}</p>`])
    + pick(seed, 'cc', ['<p>העתק: המועצה המקומית הר אדר</p>', '<p>העתק למועצה המקומית הר אדר</p>'])
}
/** the identity number is never collected: the line is left to be filled in by hand */
const sig = (w: Who, seed: string) => `<div class="sig"><p>${pick(seed, 'bye', ['בכבוד רב,', 'בברכה,', 'בכבוד,'])}</p><p><b>${esc(w.name.trim())}</b><br>${esc(w.address.trim())}, הר אדר${w.phone.trim() ? `<br>${pick(seed, 'tel', ['טלפון', 'נייד', 'טל\''])}: ${esc(w.phone.trim())}` : ''}</p><p>${pick(seed, 'sign', [
  'שם החותם/ת: ________________&nbsp;&nbsp; תעודת זהות: ________________&nbsp;&nbsp; חתימה: ________________',
  'חתימה: ________________&nbsp;&nbsp; שם מלא: ________________&nbsp;&nbsp; ת"ז: ________________',
  'שם: ________________&nbsp;&nbsp; ת"ז: ________________<br>חתימה: ________________',
])}</p></div>`

interface Item { title: string; claim: string; data: string; why: string; ask: string; src: string }
export function personalLetter(w: Who, p: Profile, date: string, seed = ''): string {
  const st = letterStyle(seed), v = <T,>(salt: string, a: T[]) => pick(seed, `pl.${salt}`, a), L = turn(seed, 'pl.layout', 3)
  const rs = reasonsOf(p, seed), val = valueRange(p), sum = money((SALE_REF * val.lo) / 100)
  const name = `<b>${esc(w.name.trim())}</b>`, addr = `<b>${esc(w.address.trim())}</b>`, at = `הבית נמצא <b>${where(p)}</b>.`
  const row2 = p.between.length ? ` בינינו לבין המתחם ${p.between.length > 1 ? 'עומדים הבתים' : 'עומד הבית'} ${list(p.between.map(x => x.label))}.` : ''
  const many = /\sו|^משפחת/.test(w.name.trim())
  const items: Item[] = rs.map(r => ({ ...r, src: `מקור: ${r.src}. רמת הידע: ${LEVEL_LABEL[r.level]}.` }))
  const during = val.top > val.hi ? v('v.during', [`, ובתקופת הבנייה ל-${val.top}%`, `, ובזמן הבנייה ל-${val.top}%`]) : ''
  items.push({
    title: v('v.t', ['ירידת ערך', 'שווי הבית', 'פגיעה בשווי הבית']),
    claim: v('v.c', [`להערכתנו, שווי הבית יירד ב-${val.lo}% לפחות.`, `אנו מעריכים שהתכנית תוריד את שווי הבית ב-${val.lo}% לפחות.`]),
    data: v('v.d', [
      `לפי עסקאות ברחוב נוף הרים, מדובר בכ-${sum} לפחות. בצד הגבוה של השיעורים שפורסמו הירידה מגיעה ל-${val.hi}%${during}.`,
      `בכסף, לפי מחירי עסקאות ברחוב נוף הרים, זו ירידה של כ-${sum} לפחות. לפי הצד הגבוה של השיעורים שפורסמו היא מגיעה ל-${val.hi}%${during}.`,
    ]),
    why: v('v.w', [
      'נוף, שמש, פרטיות וצפיפות הם הפרמטרים שלפיהם שמאי מקרקעין אומד שווי. החישוב מפורט במכתב נפרד המצורף להתנגדות זו.',
      'שמאי מקרקעין אומד שווי של בית לפי הנוף, השמש, הפרטיות והצפיפות שסביבו. פירוט החישוב מובא במכתב נפרד, המצורף להתנגדות.',
    ]),
    ask: v('v.a', ['לחייב את מגיש התכנית בחוות דעת שמאית על הבתים הגובלים, ובכתב שיפוי מלא.', 'להורות למגיש התכנית להגיש חוות דעת שמאית על הבתים הגובלים, ולהפקיד כתב שיפוי מלא.']),
    src: 'רמת הידע: הערכה של המתנגדים, על בסיס שיעורים שפורסמו.',
  })
  const topics = rs.map(r => `<b>${esc(r.title)}</b>`).join(v('sep', ['; ', ', ', ', ']))
  let h = head(date, seed) + h1(st, v('title', [
    `התנגדות לתכנית מפורטת מס' ${PLAN.number}, הר אדר ("${PLAN.nickname}")`,
    `הנדון: התנגדות לתכנית ${PLAN.number} ("${PLAN.nickname}"), הר אדר`,
    `תכנית ${PLAN.number} בהר אדר: התנגדות של הבית ברחוב ${esc(w.address.trim())}`,
  ]))
  h += h2(st, v('h.who', ['המתנגדים והבית', 'מי אנחנו, והיכן הבית', 'פתח דבר'])) + `<p>${v('intro', [
    `מכתב זה מוגש על ידי ${name}, מהבית שברחוב ${addr}, הר אדר. ${at}${row2} אנו עלולים להיפגע מאישור התכנית, ומכאן זכותנו להתנגד לה.`,
    many ? `אנו, ${name}, מהבית שברחוב ${addr} בהר אדר. ${at}${row2} התכנית פוגעת בנו במישרין, ולכן אנו מתנגדים לה.`
      : `ההתנגדות מוגשת על ידי ${name}, מרחוב ${addr} בהר אדר. ${at}${row2} התכנית פוגעת בנו במישרין, ולכן אנו מתנגדים לה.`,
    `שם: ${name}. כתובת: ${addr}, הר אדר. ${at}${row2} אנו מתנגדים לתכנית משום שהיא פוגעת בבית, כמפורט להלן.`,
  ])}</p>`
  h += h2(st, v('h.sum', ['תמצית', 'עיקר ההתנגדות', 'בקצרה'])) + `<p>${v('sum', [
    `התכנית פוגעת בבית שלנו ב-<b>${rs.length} דרכים שאפשר למדוד</b>: ${topics}. המספרים חושבו ממסמכי התכנית שהופקדו: התשריט, ההוראות והחתכים.`,
    `בדקנו מה התכנית עושה לבית שלנו, ולא ליישוב בכלל. מצאנו <b>${rs.length} פגיעות</b>: ${topics}. כל מספר במכתב חושב מהתשריט, מההוראות ומהחתכים שהופקדו.`,
    `ההתנגדות עוסקת בבית אחד, ובמה שמדדנו לגביו: ${topics}. המקור לכל נתון הוא מסמכי התכנית עצמם.`,
  ])}</p>`
  h += h2(st, v('h.rs', ['הנימוקים', 'הפגיעות בבית', 'נימוקי ההתנגדות']))
  if (L === 0) {
    const lab = v('labels', [['הנתון', 'ההסבר', 'המבוקש'], ['המספרים', 'למה זה פוגע', 'מה אנו מבקשים'], ['העובדות', 'המשמעות', 'הדרישה']])
    items.forEach((r, i) => {
      h += `<p style="margin-top:14px"><b>${i + 1}. ${esc(r.title)}: ${esc(r.claim)}</b></p>`
      h += `<p style="margin-inline-start:18px"><b>${lab[0]}:</b> ${b(r.data)}<br><b>${lab[1]}:</b> ${b(r.why)}<br><b>${lab[2]}:</b> ${b(r.ask)}<br><span style="${SMALL}">${esc(r.src)}</span></p>`
    })
  } else if (L === 1) {
    items.forEach(r => (h += `<p style="margin-top:12px"><b>${esc(r.title)}.</b> ${b(r.claim)} ${b(r.data)} ${b(r.why)}</p>`))
    h += h2(st, v('h.asks', ['מה אנו מבקשים לתקן', 'התיקונים המבוקשים', 'הדרישות שלנו'])) + `<p>${items.map((r, i) => `(${i + 1}) ${b(r.ask)}`).join('<br>')}</p>`
    h += `<p style="${SMALL}">${items.map((r, i) => `(${i + 1}) ${esc(r.title)}. ${esc(r.src)}`).join('<br>')}</p>`
  } else {
    const so = v('so', ['לפיכך נבקש', 'על כן אנו מבקשים', 'המבוקש'])
    items.forEach((r, i) => {
      h += `<p style="margin-top:14px"><b>${HEB[i]}. ${esc(r.claim)}</b></p><p>${b(r.data)}</p><p>${b(r.why)}</p><p><b>${so}:</b> ${b(r.ask)}</p><p style="${SMALL}">${esc(r.src)}</p>`
    })
  }
  const fix = L === 1 ? 'כמפורט למעלה' : v('fix', ['כמבוקש בכל נימוק', 'לפי המבוקש בכל סעיף'])
  h += h2(st, v('h.end', ['הסעדים', 'סיכום המבוקש', 'לסיכום'])) + `<p>${v('end', [
    `(1) <b>לדחות את התכנית.</b><br>(2) לחלופין, <b>לתקן אותה</b> ${fix} <b>ולהפקידה מחדש</b>.<br>(3) <b>לזמן אותנו לדיון</b> בהתנגדות, ולאפשר לנו להציג את החתך, מפת הצל וההדמיה של הבית.<br>(4) אנו שומרים על זכותנו להוסיף טענות ולצרף חוות דעת מקצועיות, ובהן חוות דעת של שמאי מקרקעין.`,
    `(1) <b>לדחות את התכנית</b> במתכונתה הנוכחית.<br>(2) אם לא תידחה, <b>לתקן אותה</b> ${fix}, ולפרסם אותה מחדש להתנגדויות.<br>(3) <b>להזמין אותנו לדיון</b>, כדי שנציג את החתך, את מפת הצל ואת ההדמיה של הבית.<br>(4) אנו שומרים על הזכות להשלים טענות ולהגיש חוות דעת מקצועיות, כולל חוות דעת שמאית.`,
    `אנו מבקשים מהוועדה <b>לדחות את התכנית</b>. לחלופין, <b>לתקן אותה</b> ${fix} ולהפקיד אותה מחדש. נבקש <b>להשמיע את טענותינו בדיון</b>, ולהציג בו את החתך, את מפת הצל ואת ההדמיה של הבית. אנו שומרים על זכותנו להוסיף טענות ולצרף חוות דעת, ובהן של שמאי מקרקעין.`,
  ])}</p>`
  return h + sig(w, seed)
}

export function valueLetter(w: Who, p: Profile, date: string, seed = ''): string {
  const st = letterStyle(seed), v = <T,>(salt: string, a: T[]) => pick(seed, `vl.${salt}`, a), L = turn(seed, 'vl.layout', 3)
  const rows = valueRows(p), val = valueRange(p), perm = rows.filter(r => !r.extra), extra = rows.filter(r => r.extra)
  const lo = money((SALE_REF * val.lo) / 100), hi = money((SALE_REF * val.hi) / 100), after = money(SALE_REF * (1 - val.lo / 100))
  const name = `<b>${esc(w.name.trim())}</b>`, addr = `<b>${esc(w.address.trim())}</b>`
  const areas = [w.plot?.trim() ? `שטח המגרש <b>${esc(w.plot.trim())} מ"ר</b>` : '', w.built?.trim() ? `השטח הבנוי <b>${esc(w.built.trim())} מ"ר</b>` : ''].filter(Boolean).join(', ')
  const top = extra.length ? v('top', [`, ובתקופת הבנייה${rows.some(r => r.id === 'facility') ? ', או אם יוקם מתקן הנדסי ליד הבית,' : ''} ל<b>-${val.top}%</b>`, `. בזמן הבנייה${rows.some(r => r.id === 'facility') ? ', ואם יוקם מתקן הנדסי ליד הבית,' : ''} היא מגיעה ל<b>-${val.top}%</b>`]) : ''
  const S = {
    sum: h2(st, v('h.sum', ['תמצית', 'השורה התחתונה', 'עיקרי הדברים'])) + `<p>${v('sum', [
      `<b>להערכתנו, אישור התכנית יוריד את שווי הבית ב-${val.lo}% לפחות</b>, שהם <b>כ-${lo}</b>. בצד הגבוה של השיעורים שפורסמו הירידה מגיעה ל<b>-${val.hi}%</b>${top}. ההערכה נשענת על <b>${rows.length} פרמטרים שמאיים</b>, שלכל אחד מהם שיעור שפורסם על ידי שמאים, בתי משפט או מחקר.`,
      `<b>אנו מעריכים שהתכנית תוריד את שווי הבית ב-${val.lo}% לפחות</b>, כלומר ב<b>כ-${lo}</b>. לפי הצד הגבוה של השיעורים שפורסמו הירידה היא <b>${val.hi}%</b>${top}. בדקנו <b>${rows.length} פרמטרים</b> שלפיהם שמאים אומדים שווי, ולכל אחד הצמדנו שיעור שפורסם.`,
      `<b>שווי הבית צפוי לרדת ב-${val.lo}% לפחות</b> אם התכנית תאושר: <b>כ-${lo}</b>. השיעורים הגבוהים שפורסמו למקרים דומים מביאים את הירידה ל<b>-${val.hi}%</b>${top}. זוהי הערכה לפי <b>${rows.length} פרמטרים שמאיים</b>, כל אחד עם המקור שלו.`,
    ])}</p>`,
    home: h2(st, v('h.home', ['הנכס', 'הבית', 'הבית, ומה משתנה סביבו'])) + `<p>${v('home', [
      `בית מגורים ברחוב ${addr}, הר אדר, של ${name}${areas ? `: ${areas}` : ''}. הבית נמצא <b>${where(p)}</b>.`,
      `המכתב עוסק בבית שברחוב ${addr} בהר אדר, של ${name}${areas ? ` (${areas})` : ''}. מיקומו: <b>${where(p)}</b>.`,
    ])}${p.near ? v('near', [` הבניין הקרוב מתוכנן <b>${r0(p.dApt)} מטר</b> מהבית, וראשו <b>${r0(p.rise)} מטר</b> מעל החצר.`, ` במרחק <b>${r0(p.dApt)} מטר</b> ממנו מתוכנן בניין של <b>${p.near.floors} קומות</b>, שראשו <b>${r0(p.rise)} מטר</b> מעל החצר.`]) : ''}</p>`,
    rule: h2(st, v('h.rule', ['העיקרון', 'איך מעריכים', 'שיטת ההערכה'])) + `<p>${v('rule', [
      '<b>ירידת ערך היא ההפרש בין שווי השוק של הבית ערב התכנית לבין שוויו אחריה.</b> זהו המבחן המקובל בשמאות המקרקעין: מצב קודם מול מצב חדש. פגיעה עקיפה נבחנת לפי נוף, שמש, פרטיות, צפיפות, רעש, נגישות וסחירות.',
      '<b>משווים את שווי הבית ערב התכנית לשוויו אחריה.</b> כך נוהגים שמאי מקרקעין. לכל פגיעה בבית הצמדנו שיעור שפורסם למקרה דומה, והשיעורים מצטברים זה על זה.',
      '<b>השאלה היא כמה היה קונה משלם על הבית לפני התכנית, וכמה ישלם אחריה.</b> ההפרש הוא ירידת הערך. כדי לאמוד אותו פירקנו את הפגיעה לפרמטרים שבהם שמאים משתמשים, ולכל אחד מהם מצאנו שיעור שפורסם.',
    ])}</p>`,
    cash: h2(st, v('h.cash', ['שווי הבית היום, ושוויו אחרי התכנית', 'כמה זה בכסף', 'מהאחוזים לשקלים'])) + `<p>עסקאות ברחוב נוף הרים, הר אדר:</p><p>${SALES.map((s, i) => `(${i + 1}) ${esc(s.what)}: <b>${esc(s.price)}</b>. <span style="${SMALL}">${esc(s.src)}.</span>`).join('<br>')}</p><p>${v('cash', [
      `<b>לפי שווי של כ-${SALE_REF} מיליון ש"ח, כל אחוז של פגיעה שווה כ-${Math.round(SALE_REF * 10)} אלף ש"ח.</b> ירידה של <b>${val.lo}%</b> היא <b>כ-${lo}</b>, ושווי הבית בסיום הפרויקט יהיה <b>כ-${after} לכל היותר</b>. בצד הגבוה, ירידה של <b>${val.hi}%</b> היא <b>כ-${hi}</b>.`,
      `העסקאות מצביעות על שווי של <b>כ-${SALE_REF} מיליון ש"ח</b> לבית ברחוב. ירידה של <b>${val.lo}%</b> פירושה הפסד של <b>כ-${lo}</b>, ובית ששווה <b>כ-${after} לכל היותר</b> בסיום הפרויקט. לפי הצד הגבוה, <b>${val.hi}%</b>, ההפסד הוא <b>כ-${hi}</b>.`,
    ])}</p>`,
  }
  const note = `<p style="font-size:.9em">${v('note', [
    `אופן החישוב: הפרמטרים מצטברים זה על זה ואינם מחוברים, כך שכל פרמטר נגרע מהשווי שנותר אחרי קודמיו. השיעור של השמש הוא ${SUN_RATE}% כפול שעות השמש שהבית מאבד ביום ממוצע בשנה. הנתונים של הבית חושבו ממסמכי התכנית שהופקדו.`,
    `הערה על החישוב: השיעורים אינם מחוברים זה לזה. כל שיעור מופחת מהשווי שנשאר אחרי השיעורים שלפניו. בשמש, השיעור הוא ${SUN_RATE}% לכל שעת שמש שהבית מאבד ביום ממוצע בשנה. נתוני הבית חושבו ממסמכי התכנית שהופקדו.`,
  ])}</p>`
  const hA = v('h.a', ['א. הפגיעה הקבועה', 'הפגיעה הקבועה בבית', 'חלק ראשון: הפגיעה הקבועה'])
  const hB = v('h.b', ['ב. פגיעות נוספות: תקופת הבנייה, ומה שהתכנית לא קבעה', 'פגיעות נוספות', 'חלק שני: תקופת הבנייה, ומה שעוד לא נקבע'])
  const totA = `${val.lo}% עד ${val.hi}%`, totB = `עד ${val.top}%`
  let T = ''
  if (L === 1) {
    const li = (r: ValueRow, i: number) => `<p style="margin-top:10px"><b>${i + 1}. ${r.name}: ${pct(r.lo, r.hi)}.</b> ${b(r.data)} ${b(r.rule)} <span style="${SMALL}">(${esc(r.src)})</span></p>`
    T += h2(st, hA) + perm.map(li).join('') + `<p><b>סך הכול, במצטבר: ${totA}.</b></p>`
    if (extra.length) T += h2(st, hB) + extra.map((r, i) => li(r, perm.length + i)).join('') + `<p><b>יחד עם הפגיעה הקבועה, בצד הגבוה: ${totB}.</b></p>`
  } else {
    const c = v('cols', [['הפרמטר', 'הנתון של הבית', 'כלל האצבע השמאי, והמקור', 'השיעור'], ['מה נפגע', 'מה קורה בבית', 'השיעור שפורסם, והמקור', 'השיעור']])
    const wide = L === 0
    const th = wide ? `<tr><th style="width:15%">${c[0]}</th><th style="width:30%">${c[1]}</th><th>${c[2]}</th><th style="width:15%">${c[3]}</th></tr>` : `<tr><th style="width:42%">${c[0]}</th><th>${c[2]}</th><th style="width:16%">${c[3]}</th></tr>`
    const tr = (r: ValueRow) => `<tr>${wide ? `<td><b>${r.name}</b></td><td>${b(r.data)}</td>` : `<td><b>${r.name}.</b> ${b(r.data)}</td>`}<td>${b(r.rule)}<br><span style="${SMALL}">${esc(r.src)}</span></td><td style="text-align:center"><b>${pct(r.lo, r.hi)}</b></td></tr>`
    const span = wide ? 3 : 2
    T += h2(st, hA) + `<table>${th}${perm.map(tr).join('')}<tr><td colspan="${span}"><b>סך הכול, במצטבר</b></td><td style="text-align:center"><b>${totA}</b></td></tr></table>`
    if (extra.length) T += h2(st, hB) + `<table>${th}${extra.map(tr).join('')}<tr><td colspan="${span}"><b>סך הכול עם הפגיעה הקבועה, בצד הגבוה</b></td><td style="text-align:center"><b>${totB}</b></td></tr></table>`
  }
  T += note
  let h = head(date, seed) + h1(st, v('title', [
    `תכנית ${PLAN.number}, הר אדר: ירידת הערך הצפויה של הבית ברחוב ${esc(w.address.trim())}`,
    `הנדון: ירידת ערך הבית ברחוב ${esc(w.address.trim())} בעקבות תכנית ${PLAN.number}`,
    `הערכת ירידת ערך: ${esc(w.address.trim())}, הר אדר (תכנית ${PLAN.number})`,
  ])) + `<p style="text-align:${st.center ? 'center' : 'right'}">${v('att', ['מצורף להתנגדות לתכנית, ומהווה חלק ממנה', 'נספח להתנגדות שהגשנו לתכנית', 'מכתב זה מצורף להתנגדות לתכנית'])}</p>`
  h += L === 0 ? S.sum + S.home + S.rule + T + S.cash : L === 1 ? S.home + S.sum + S.rule + T + S.cash : S.sum + S.home + S.cash + S.rule + T
  h += h2(st, v('h.ask', ['המבוקש', 'מה אנו מבקשים', 'הבקשות שלנו'])) + `<p>${v('ask', [
    '(1) <b>לדחות את התכנית</b>, או להפחית את הגובה והצפיפות מול הבית כך שהפגיעה תימנע.<br>(2) <b>לחייב את מגיש התכנית בחוות דעת שמאית</b> על ירידת הערך של הבתים הגובלים, לפני ההכרעה בהתנגדויות.<br>(3) להתנות את אישור התכנית ב<b>כתב שיפוי מלא</b> של היזם.<br>(4) אנו שומרים על זכותנו להגיש חוות דעת של שמאי מקרקעין, ועל כל זכות וסעד בגין ירידת הערך לפי הדין החל.',
    '(1) <b>לא לאשר את התכנית</b> כפי שהיא. לחלופין, להנמיך ולדלל את הבינוי שמול הבית עד שהפגיעה תימנע.<br>(2) לדרוש ממגיש התכנית <b>חוות דעת שמאית</b> על הבתים הגובלים, עוד לפני ההכרעה בהתנגדויות.<br>(3) לקבוע שהתכנית לא תאושר בלי <b>כתב שיפוי מלא</b> מהיזם.<br>(4) אנו שומרים על הזכות להגיש חוות דעת שמאית מטעמנו, ועל כל זכות וסעד לפי הדין החל בגין ירידת הערך.',
  ])}</p>`
  h += `<p style="${SMALL}">${v('own', ['ההערכה שבמכתב זה היא של המתנגדים, והיא נשענת על המקורות שצוינו. היא אינה חוות דעת של שמאי מקרקעין.', 'זוהי הערכה של המתנגדים עצמם, לפי המקורות שצוינו לצד כל שיעור. היא אינה חוות דעת של שמאי מקרקעין.'])}</p>`
  return h + sig(w, seed)
}
