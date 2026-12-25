/** The alternative layout ("לב היישוב", edition 05, 23.12.2026): a model of its own, beside the deposited plan.
 *  Geometry: src/data/alt.json, built by tools/build-alt.py from the vector drawing of sheet 01.
 *  The same field names, units and knowledge levels as the deposited plan, so the two can be compared later.
 *  Nothing here reads or changes the data of the deposited plan, except the shared terrain and the existing houses. */
import raw from '../data/alt.json'
import { site, ground, centroid, polyDist, type Pt, type Part, type Building, type Neighbour } from './site'
import type { Level } from './facts'

interface AltBuilding { id: string; cluster: string; p: Pt[]; c: Pt; area: number }
export const altRaw = raw as unknown as {
  source: { sheet: string; date: string; scale: string; fitMax: number; offset: Pt }
  boundary: Pt[]; labels: Record<string, Pt>; buildings: AltBuilding[]
  road: Pt[][]; walk: Pt[][]; paths: Pt[][]
  community: { zone: Pt[]; building: Pt[] }; tennis: { area: Pt[]; court: Pt[] }; spots: Pt[][]
}

/** levels of the typical building, relative to its ±0.00, as printed on the section of sheet 02 */
export const ALT_LEVELS = { basement: -3.2, floor1: 3.2, ridge: 9.0 }
/** the eave is not dimensioned on the section; two storeys of 3.20 m are read from it */
export const ALT_EAVE = 6.4

/** The buildings in the shape the rest of the app understands. ±0.00 is not given as an absolute level,
 *  so each building is set on the existing ground at its centre: an assumption, marked as such wherever it shows. */
export const altBuildings: (Building & { cluster: string })[] = altRaw.buildings.map(b => {
  const level0 = +ground(b.c[0], b.c[1]).toFixed(1)
  const base = level0 + ALT_LEVELS.basement, eave = level0 + ALT_EAVE, top = level0 + ALT_LEVELS.ridge
  return {
    id: b.id, cluster: b.cluster, plot: 0, p: b.p, level0, above: 2, below: 1, floors: 3, units: 2, hmax: ALT_LEVELS.ridge, kind: 'house' as const,
    label: `מקבץ ${b.cluster}`, top, base, eave, parts: [{ p: b.p, z0: base, z1: (eave + top) / 2 }],
  }
})
/** what casts shadow, blocks wind and shows in a section: the same convention as the two-family houses of the deposited plan (mid-roof height) */
export const altParts: Part[] = altBuildings.flatMap(b => b.parts)
export const ALT_CLUSTERS = Object.keys(altRaw.labels).sort()

/* ---- playing with the alternative: a "what if" on top of the drawn layout. It is never the alternative as it was drawn:
 * the page marks every figure that comes from it as a game, and one press returns to the sheets. ---- */
export interface AltPlay { off: string[]; floors: number }
export const ALT_DRAWN: AltPlay = { off: [], floors: 2 }
export const isDrawn = (p: AltPlay) => !p.off.length && p.floors === 2
/** the buildings that stand in a play: whole clusters removed, and every building with the chosen number of storeys of 3.20 m under the same roof */
export function altPlayBuildings(p: AltPlay): (Building & { cluster: string })[] {
  const roof = ALT_LEVELS.ridge - ALT_EAVE
  return altBuildings.filter(b => !p.off.includes(b.cluster)).map(b => {
    const eave = b.level0 + ALT_LEVELS.floor1 * p.floors, top = eave + roof
    return { ...b, above: p.floors, floors: p.floors + 1, hmax: top - b.level0, eave, top, parts: [{ p: b.p, z0: b.base, z1: (eave + top) / 2 }] }
  })
}

const area = (p: Pt[]) => Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2

export interface AltAdjacent { n: Neighbour; b: (typeof altBuildings)[number]; d: number; a: Pt; b2: Pt; toEdge: number; rise: number }
/** every existing house within 45 m of the plan boundary, with the nearest building of the alternative: the same measure as on the sections page */
export const altAdjacent: AltAdjacent[] = site.neighbours.filter(n => !n.public && n.dist < 45).map(n => {
  let best: AltAdjacent | null = null
  const toEdge = polyDist(n.p, altRaw.boundary).d
  for (const b of altBuildings) {
    const r = polyDist(n.p, b.p)
    if (!best || r.d < best.d) best = { n, b, d: r.d, a: r.a, b2: r.b, toEdge, rise: b.top - n.ground }
  }
  return best!
}).sort((x, y) => x.d - y.d)

/** One measure of a plan. `key` is the stable name a later comparison joins on; `value` stays null when the documents give nothing. */
export interface Metric { key: string; group: string; label: string; value: number | null; unit: string; text?: string; level: Level | 'missing'; source: string }
const S1 = 'גיליון 01', S2 = 'גיליון 02', S3 = 'גיליון 03', DRAW = 'מדידה מהשרטוט הווקטורי, גיליון 01'
const foot = altRaw.buildings.reduce((s, b) => s + b.area, 0)
const planArea = area(altRaw.boundary)
const roadArea = altRaw.road.reduce((s, r) => s + area(r), 0)
const minD = altAdjacent[0]

/** The traffic of the alternative: the same method and the same default assumptions as the traffic page (src/lib/traffic.ts), applied to the 64 units of the alternative.
 *  Every figure is an ASSUMPTION: the alternative has no traffic appendix. The key names and units match what a later comparison will need. */
const TR_IN = { hh: 64, cars: 1.8, daily: 7, share: 0.4, rate: 0.6 }
export const ALT_TRAFFIC = { ...TR_IN, owned: Math.round(TR_IN.hh * TR_IN.cars), dayTrips: Math.round(TR_IN.hh * TR_IN.daily), rushCars: Math.round(Math.round(TR_IN.hh * TR_IN.cars) * TR_IN.share), eveTrips: Math.round(TR_IN.hh * TR_IN.rate) }
const TR = 'אותן הנחות ואותה שיטה של דף התנועה. אין נספח תנועה לחלופה'
export const ALT_METRICS: Metric[] = [
  { key: 'area.plan', group: 'שטח וייעודים', label: 'שטח התכנית', value: 19.3, unit: 'דונם', level: 'fact', source: S1 },
  { key: 'area.plan.measured', group: 'שטח וייעודים', label: 'שטח התכנית לפי קו הגבול שבשרטוט', value: Math.round(planArea), unit: 'מ"ר', level: 'computed', source: DRAW },
  { key: 'area.road', group: 'שטח וייעודים', label: 'רחוב, מעגל סיבוב וחניה', value: Math.round(roadArea), unit: 'מ"ר', level: 'computed', source: DRAW },
  { key: 'area.public.building', group: 'שטח וייעודים', label: 'מתחם מבנה הקהילה והגינה הציבורית', value: Math.round(area(altRaw.community.zone)), unit: 'מ"ר', level: 'computed', source: DRAW },
  { key: 'area.sport', group: 'שטח וייעודים', label: 'מגרש הטניס כולל השוליים', value: 593, unit: 'מ"ר', text: '34.75 × 17.07 מ\'', level: 'fact', source: S3 },
  { key: 'area.zoning', group: 'שטח וייעודים', label: 'טבלת ייעודי קרקע ושטחי מגרשים', value: null, unit: 'מ"ר', level: 'missing', source: 'אין בגיליונות טבלת ייעודים או חלוקה למגרשים' },
  { key: 'area.open', group: 'שטח וייעודים', label: 'שטח ציבורי פתוח (פארק היקפי ורצועות נטיעות)', value: null, unit: 'מ"ר', level: 'missing', source: 'הפארק מסומן בשרטוט, בלי גבול מגרש ובלי שטח' },

  { key: 'units.total', group: 'יחידות דיור ומבנים', label: 'יחידות דיור', value: 64, unit: 'יח"ד', level: 'fact', source: S1 },
  { key: 'buildings.count', group: 'יחידות דיור ומבנים', label: 'מבני מגורים', value: 32, unit: 'מבנים', text: 'דו משפחתיים, 2 יחידות בכל מבנה', level: 'fact', source: S1 },
  { key: 'clusters.count', group: 'יחידות דיור ומבנים', label: 'מקבצי מגורים', value: 8, unit: 'מקבצים', text: '6 מחוץ לעיקול (48 יח"ד), 2 בתוכו (16 יח"ד)', level: 'fact', source: S1 },
  { key: 'units.secondary', group: 'יחידות דיור ומבנים', label: 'יחידות משנה', value: null, unit: 'יח"ד', level: 'missing', source: 'לא נזכרות בגיליונות' },
  { key: 'density', group: 'יחידות דיור ומבנים', label: 'צפיפות', value: +(64 / 19.3).toFixed(1), unit: 'יח"ד לדונם', level: 'computed', source: '64 יחידות חלקי 19.30 דונם' },

  { key: 'building.size', group: 'היקף הבנייה', label: 'מידות מבנה', value: 68.4, unit: 'מ"ר', text: '9.50 × 7.20 מ\'', level: 'fact', source: S2 },
  { key: 'cluster.size', group: 'היקף הבנייה', label: 'מידות מקבץ', value: 415.8, unit: 'מ"ר', text: '22.6 × 18.4 מ\'', level: 'fact', source: S1 },
  { key: 'footprint.total', group: 'היקף הבנייה', label: 'תכסית מבני המגורים', value: Math.round(foot), unit: 'מ"ר', level: 'computed', source: DRAW + ': סכום 32 קווי מתאר' },
  { key: 'coverage', group: 'היקף הבנייה', label: 'תכסית מבני המגורים מתוך שטח התכנית', value: +((foot / 19300) * 100).toFixed(1), unit: '%', level: 'computed', source: 'תכסית חלקי 19,300 מ"ר' },
  { key: 'footprint.public', group: 'היקף הבנייה', label: 'תכסית מבנה הקהילה', value: Math.round(area(altRaw.community.building)), unit: 'מ"ר', level: 'computed', source: DRAW },
  { key: 'floor.gross.above', group: 'היקף הבנייה', label: 'שטח ברוטו מעל הקרקע, שתי קומות', value: Math.round(foot * 2), unit: 'מ"ר', level: 'computed', source: 'תכסית כפול 2 קומות. לא זכויות בנייה' },
  { key: 'rights', group: 'היקף הבנייה', label: 'זכויות בנייה (עיקרי ושירות)', value: null, unit: 'מ"ר', level: 'missing', source: 'אין בגיליונות טבלת זכויות' },
  { key: 'unit.size', group: 'היקף הבנייה', label: 'שטח יחידת דיור', value: null, unit: 'מ"ר', level: 'missing', source: 'לא צוין. תוכנית הקומה שבגיליון 02 אינה ממוספרת בשטחים' },

  { key: 'floors.above', group: 'גובה וקומות', label: 'קומות מעל הקרקע', value: 2, unit: 'קומות', text: 'ומעליהן גג משופע', level: 'reading', source: S2 + ', חתך א-א' },
  { key: 'floors.below', group: 'גובה וקומות', label: 'קומות מתחת לקרקע', value: 1, unit: 'קומות', text: 'מפלס 3.20- מ\'', level: 'fact', source: S2 + ', חתך א-א' },
  { key: 'height.ridge', group: 'גובה וקומות', label: 'גובה רכס הגג מעל מפלס הכניסה', value: 9.0, unit: 'מ\'', level: 'fact', source: S2 + ', חתך א-א' },
  { key: 'height.floor', group: 'גובה וקומות', label: 'גובה קומה', value: 3.2, unit: 'מ\'', level: 'fact', source: S2 + ', חתך א-א' },
  { key: 'level.abs', group: 'גובה וקומות', label: 'מפלס 0.00 מוחלט של כל מבנה', value: null, unit: 'מ\' מעל פני הים', level: 'missing', source: 'החתך יחסי. במודל כל מבנה הונח על הקרקע הקיימת במרכזו (הנחה)' },
  { key: 'height.public', group: 'גובה וקומות', label: 'גובה מבנה הקהילה ומספר קומותיו', value: null, unit: 'מ\'', level: 'missing', source: 'לא צוין. במודל הוא מוצג כתכסית בלבד' },

  { key: 'parking.marked', group: 'דרכים, חניה ונגישות', label: 'מקומות חניה מסומנים לאורך הרחוב', value: altRaw.spots.length, unit: 'מקומות', level: 'fact', source: S2 + ' (20 מקומות), ונספרו בשרטוט' },
  { key: 'parking.total', group: 'דרכים, חניה ונגישות', label: 'סך מקומות החניה ותקן החניה', value: null, unit: 'מקומות', level: 'missing', source: 'לא צוין אם יש חניה במרתפים או במגרשים' },
  { key: 'access', group: 'דרכים, חניה ונגישות', label: 'כניסות לרכב', value: 1, unit: 'כניסות', text: 'כניסה דרומית, חיבור לדרך הקיימת', level: 'fact', source: S1 },
  { key: 'path.width', group: 'דרכים, חניה ונגישות', label: 'רוחב שביל בתוך מקבץ', value: 1.6, unit: 'מ\'', level: 'fact', source: S2 },
  { key: 'gap.in.cluster', group: 'דרכים, חניה ונגישות', label: 'מרווח בין מבנים במקבץ', value: 3.6, unit: 'מ\'', text: '3.60 מ\' בכיוון אחד, 4.00 מ\' בכיוון השני', level: 'fact', source: S2 },
  { key: 'road.width', group: 'דרכים, חניה ונגישות', label: 'רוחב הרחוב וזכות הדרך', value: null, unit: 'מ\'', level: 'missing', source: 'לא נכתב בגיליונות' },
  { key: 'traffic.appendix', group: 'דרכים, חניה ונגישות', label: 'נספח תנועה', value: null, unit: 'מסמך', level: 'missing', source: 'אין בחומרי החלופה. האומדן שבקבוצה "תנועה" מחושב מהנחות, ואינו מחליף נספח' },
  { key: 'traffic.cars', group: 'תנועה: אומדן מהנחות', label: 'מכוניות של הדיירים', value: ALT_TRAFFIC.owned, unit: 'מכוניות', text: `${ALT_TRAFFIC.hh} יחידות × ${ALT_TRAFFIC.cars} מכוניות ליחידה`, level: 'assumed', source: TR },
  { key: 'traffic.daily', group: 'תנועה: אומדן מהנחות', label: 'נסיעות ביממה, יציאות וכניסות יחד', value: ALT_TRAFFIC.dayTrips, unit: 'נסיעות ביממה', text: `${ALT_TRAFFIC.hh} יחידות × ${ALT_TRAFFIC.daily} נסיעות ליחידה`, level: 'assumed', source: TR },
  { key: 'traffic.rush', group: 'תנועה: אומדן מהנחות', label: 'מכוניות שיוצאות ב-07:30 עד 08:00', value: ALT_TRAFFIC.rushCars, unit: 'מכוניות בחצי שעה', text: `${Math.round(ALT_TRAFFIC.share * 100)}% מהמכוניות, דרך הכניסה הדרומית היחידה`, level: 'assumed', source: TR },
  { key: 'traffic.evening', group: 'תנועה: אומדן מהנחות', label: 'נסיעות בשעת שיא הערב, 17:00 עד 18:00', value: ALT_TRAFFIC.eveTrips, unit: 'נסיעות בשעה', text: `${ALT_TRAFFIC.hh} יחידות × ${ALT_TRAFFIC.rate} נסיעות ליחידה`, level: 'assumed', source: TR },

  { key: 'tennis.court', group: 'שימושים ציבוריים', label: 'תחום המשחק של מגרש הטניס', value: 260.8, unit: 'מ"ר', text: '23.77 × 10.97 מ\'', level: 'fact', source: S3 },
  { key: 'tennis.edge', group: 'שימושים ציבוריים', label: 'מרחק מגרש הטניס מגבול התכנית, בנקודה הצרה', value: 0.52, unit: 'מ\'', level: 'fact', source: S3 + ' ("כ-0.52 מ\'")' },
  { key: 'public.use', group: 'שימושים ציבוריים', label: 'שימושי מבנה הקהילה', value: null, unit: '', level: 'missing', source: 'נכתב רק "מבנה קהילה וגינה ציבורית"' },

  { key: 'near.min', group: 'היחס לבתים הקיימים', label: 'המרחק הקצר ביותר מבית קיים למבנה בחלופה', value: +minD.d.toFixed(1), unit: 'מ\'', level: 'computed', source: 'בין קווי מתאר: OpenStreetMap מול השרטוט. דיוק כ-2 מ\'' },
  { key: 'near.count30', group: 'היחס לבתים הקיימים', label: 'בתים קיימים במרחק של פחות מ-30 מ\' ממבנה בחלופה', value: altAdjacent.filter(x => x.d < 30).length, unit: 'בתים', level: 'computed', source: 'אותה מדידה' },

  { key: 'infra', group: 'תשתיות וסביבה', label: 'ניקוז, ביוב, מים, חשמל ומתקנים הנדסיים', value: null, unit: '', level: 'missing', source: 'אין בחומרי החלופה' },
  { key: 'earthworks', group: 'תשתיות וסביבה', label: 'עבודות עפר, קירות תמך ומפלסי פיתוח', value: null, unit: 'מ"ק', level: 'missing', source: 'הגיליון מציין שיש לבדוק אותם לפני העבודות' },
  { key: 'trees', group: 'תשתיות וסביבה', label: 'סקר עצים ועצים לשימור', value: null, unit: 'עצים', level: 'missing', source: 'העצים בשרטוט הם המחשה' },
]

/** what was read, and what each sheet gave */
export const ALT_DOCS: { name: string; what: string; used: string }[] = [
  { name: 'גיליון 01: תכנית בינוי מוצעת, 1:1,000', what: 'העמדת 8 המקבצים, הרחוב, מבנה הקהילה, מגרש הטניס והפארק. טבלת חלוקת יחידות הדיור.', used: 'כל הגיאומטריה של המודל חולצה מהשרטוט הווקטורי של הגיליון הזה.' },
  { name: 'גיליון 02: מקבץ מגורים טיפוסי, 1:100, חתך 1:200', what: 'ארבעה מבנים דו משפחתיים סביב מפגש שבילים, מידות, וחתך א-א עם מפלסים.', used: 'מידות המבנה, המרווחים, גובה הקומה וגובה הרכס.' },
  { name: 'גיליון 03: הפארק המערבי, 1:300', what: 'מגרש הטניס ליד מקבץ G1, מידותיו והמרחק מגבול התכנית.', used: 'מידות המגרש והמרחק מהגבול.' },
  { name: 'תיקיית "תבע": תשריט והוראות', what: 'מסמכי התוכנית המופקדת. זהים בגודלם לקבצים שכבר באתר.', used: 'לא שימשו לחלופה. הם המקור של התוכנית המקורית.' },
]
