/** The deposited plan and the alternative, measure against measure.
 *  Each row is one key of ALT_METRICS, with the value of the deposited plan under the same key and in the same unit.
 *  Nothing is completed: a value that one side does not have stays null and is shown as missing. No row says which is better. */
import { PLAN, type Level } from './facts'
import { site, area, adjacent, type Neighbour } from './site'
import { ALT_METRICS, ALT_TRAFFIC, altAdjacent } from './alt'
import { analyse } from './shadow'

export interface Side { value: number | null; level: Level | 'missing'; source: string; text?: string }
export interface CmpRow { key: string; group: string; label: string; unit: string; plan: Side; alt: Side }

const foot = site.buildings.reduce((s, b) => s + area(b.p), 0)
const TRP = { hh: PLAN.units, owned: Math.round(PLAN.units * ALT_TRAFFIC.cars) }
const TRS = 'אותן הנחות של דף התנועה, על 90 יחידות הדיור, בלי יחידות המשנה'
const APP = 'נספח הבינוי, כפי שהוא במודל'
const minD = adjacent.reduce((a, b) => (b.d < a.d ? b : a))
/** the deposited plan under the keys of the alternative */
const P: Record<string, Side & { label?: string }> = {
  'area.plan': { value: PLAN.areaDunam, level: 'fact', source: 'הוראות התוכנית' },
  'units.total': { value: PLAN.units, level: 'fact', source: 'הוראות התוכנית', text: `${PLAN.unitsC} בבנייה רוויה ו-${PLAN.unitsA} בדו משפחתיים` },
  'buildings.count': { value: site.buildings.length, level: 'reading', source: APP, text: `${site.buildings.filter(b => b.kind === 'apt').length} בנייני דירות ו-${site.buildings.filter(b => b.kind === 'house').length} בתים דו משפחתיים` },
  density: { value: +(PLAN.units / PLAN.areaDunam).toFixed(1), level: 'computed', source: 'יחידות דיור חלקי שטח התוכנית' },
  'footprint.total': { value: Math.round(foot), level: 'computed', source: 'קווי המתאר של הבניינים במודל, לפי נספח הבינוי' },
  coverage: { value: +((foot / (PLAN.areaDunam * 1000)) * 100).toFixed(1), level: 'computed', source: 'תכסית חלקי שטח התוכנית' },
  'floors.above': { value: Math.max(...site.buildings.map(b => b.above)), level: 'reading', source: APP, text: 'בבניין הגבוה, מעל מפלס הכניסה' },
  'floors.below': { value: Math.max(...site.buildings.map(b => b.below)), level: 'reading', source: APP, text: 'בבניין שיורד הכי הרבה במדרון' },
  'height.ridge': { value: +Math.max(...site.buildings.map(b => b.top - b.level0)).toFixed(1), level: 'computed', source: 'ראש הבניין פחות מפלס הכניסה, במודל' },
  access: { value: 1, level: 'fact', source: 'תשריט ונספח תנועה: חיבור אחד לכיכר נוף הרים' },
  'road.width': { value: PLAN.roadWidth, level: 'fact', source: 'הוראות התוכנית' },
  'traffic.cars': { value: TRP.owned, level: 'assumed', source: TRS },
  'traffic.daily': { value: Math.round(TRP.hh * ALT_TRAFFIC.daily), level: 'assumed', source: TRS },
  'traffic.rush': { value: Math.round(TRP.owned * ALT_TRAFFIC.share), level: 'assumed', source: TRS },
  'traffic.evening': { value: Math.round(TRP.hh * ALT_TRAFFIC.rate), level: 'assumed', source: TRS },
  'near.min': { value: +minD.d.toFixed(1), level: 'computed', source: 'מרחק בין קווי מתאר, כמו בדף החתכים' },
  'near.count30': { value: adjacent.filter(x => x.d < 30).length, level: 'computed', source: 'מרחק בין קווי מתאר, כמו בדף החתכים' },
  earthworks: { value: PLAN.excavation, level: 'fact', source: 'המסמך הסביבתי: חפירה', text: `ומילוי של ${PLAN.fill.toLocaleString('he-IL')} מ"ק` },
  trees: { value: PLAN.trees, level: 'fact', source: 'סקר העצים', text: `${PLAN.treesCut} לכריתה, ${PLAN.treesKeep} לשימור` },
}
const LABEL: Record<string, string> = {
  'height.ridge': 'הגובה המרבי של מבנה מעל מפלס הכניסה שלו', 'floors.above': 'קומות מעל מפלס הכניסה, במבנה הגבוה', 'floors.below': 'קומות מתחת למפלס הכניסה',
  'near.min': 'המרחק הקצר ביותר מבית קיים למבנה מוצע', 'near.count30': 'בתים קיימים במרחק של פחות מ-30 מ\' ממבנה מוצע', 'road.width': 'רוחב הדרך', earthworks: 'עבודות עפר: חפירה', trees: 'עצים בסקר העצים',
  'footprint.total': 'תכסית מבני המגורים', coverage: 'תכסית מבני המגורים מתוך שטח התוכנית', 'buildings.count': 'מבני מגורים',
}

/** sun taken from the existing houses on 21 December: the same calculation, once for each scenario */
export interface HouseCmp { n: Neighbour; dP: number; dA: number; riseP: number; riseA: number; sunP: number; sunA: number }
let memo: { rows: CmpRow[]; houses: HouseCmp[] } | null = null
export function compare(): { rows: CmpRow[]; houses: HouseCmp[] } {
  if (memo) return memo
  const sp = new Map(analyse('appendix', 2).map(r => [r.n.id, r.winter.lost])), sa = new Map(analyse('alt', 2).map(r => [r.n.id, r.winter.lost]))
  const houses: HouseCmp[] = adjacent.flatMap(x => { const y = altAdjacent.find(q => q.n.id === x.n.id); return y ? [{ n: x.n, dP: x.d, dA: y.d, riseP: x.rise, riseA: y.rise, sunP: sp.get(x.n.id) ?? 0, sunA: sa.get(x.n.id) ?? 0 }] : [] })
  const rows: CmpRow[] = ALT_METRICS.filter(m => P[m.key]).map(m => ({ key: m.key, group: m.group, label: LABEL[m.key] ?? m.label, unit: m.unit, plan: P[m.key], alt: { value: m.value, level: m.level, source: m.source, text: m.text } }))
  const SUN = 'אותו חישוב של דף הצל, 21 בדצמבר, בגובה 2 מ\' מעל קרקע הבית'
  const sum = (f: (h: HouseCmp) => number) => +houses.reduce((s, h) => s + f(h), 0).toFixed(1)
  const sun = (key: string, label: string, unit: string, f: (k: 'sunP' | 'sunA') => number): CmpRow => ({ key, group: 'שמש בבתים הקיימים', label, unit, plan: { value: f('sunP'), level: 'computed', source: SUN }, alt: { value: f('sunA'), level: 'computed', source: SUN } })
  // the whole building, from its lowest floor: the count that the slope hides when floors are counted from the entrance
  const tall = site.buildings.reduce((a, b) => (b.floors > a.floors ? b : a))
  const at = rows.findIndex(r => r.key === 'floors.below') + 1
  rows.splice(at, 0, { key: 'floors.total', group: 'גובה וקומות', label: 'סך הקומות במבנה הגבוה, כולל אלה שמתחת למפלס הכניסה', unit: 'קומות',
    plan: { value: tall.floors, level: 'reading', source: 'נספח הבינוי, כפי שהוא במודל', text: `${tall.label}: ${tall.above} מעל הכניסה ו-${tall.below} מתחתיה, במדרון` },
    alt: { value: 3, level: 'reading', source: 'גיליון 02: מפלסים 3.20-, 0.00 ו-3.20+', text: 'שתי קומות ומרתף, ומעליהן גג משופע' } })
  rows.push(
    sun('sun.total', `שעות שמש שנלקחות מ-${houses.length} הבתים הסמוכים, יחד`, 'שעות', k => sum(h => h[k])),
    sun('sun.max', 'הבית שמאבד הכי הרבה שמש', 'שעות', k => +Math.max(...houses.map(h => h[k])).toFixed(1)),
    sun('sun.count1', 'בתים שמאבדים שעה או יותר', 'בתים', k => houses.filter(h => h[k] >= 1).length),
  )
  return (memo = { rows, houses })
}
/** the measures of the alternative's list that the deposited plan was not mapped to, and those the alternative lacks */
export const altOnly = ALT_METRICS.filter(m => !P[m.key] && m.level !== 'missing')
