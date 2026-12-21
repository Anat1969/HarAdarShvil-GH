/** The 20 pages of the plan instructions, as a searchable list of clauses.
 *  The text is the deposited text (a visual reading of the scan, see tools/data/horaot_extract.md); nothing is added to it.
 *  Everything this file adds on top is marked as such: importance (an assessment), insights (computed or reading). */
import raw from '../data/horaot.json'
import type { Level } from './facts'

export interface Entry {
  id: string; page: number; chapter: string; path: string[]; kind: 'clause' | 'table'
  no: string; head: string; text: string; rows?: string[][]; note?: string[]
  /** 3 = decisive for the objection, 2 = substantive (a quantity or a limit), 1 = background */
  imp: 1 | 2 | 3
}
export const ENTRIES: Entry[] = []
export const GAPS: string[] = raw.gaps
export const ABSENT: string[] = raw.absent

/* ---------- parameters: every quantity with its unit ---------- */
const NUM = String.raw`\d+(?:[.,]\d+)?`
const UNIT = String.raw`(?:%|מ"ר|מ"ק|ק"ו|ק"ג\/מ"ר|מ'|מטרים|מטר|דונם|יח"ד|קומות|קומה|ימים|יום|מקומות חניה|מקום חניה|מקומות)(?![א-ת])`
const PARAM_SRC = String.raw`(?:(?:עד|מעל|לפחות|פחות מ-?|יותר מ-?|מ-)\s*)?(?:%\s*${NUM}|${NUM}\s*${UNIT})`
export const PARAM = () => new RegExp(PARAM_SRC, 'g')

/* ---------- importance ---------- */
const DECISIVE = /גובה|קומ(?:ה|ות|ת)(?![א-ת])|יח"ד|יחידת משנה|ניוד|תכסית|קווי? בנ|מרווח|חני|מרתף|קיר(?:ות)? תמ|ערבות|אג"ת|שטחי? (?:ה)?בני|מעלית/
const POWER = /בסמכות|שיקול דעת|רשאית/
const FIRM = /לא תותר|אסור|אין |תנאי|לא יינתנ|חובה|יש ל/
function importance(e: Omit<Entry, 'imp'>): 1 | 2 | 3 {
  const t = e.head + ' ' + e.text
  if (e.page === 20 || e.page === 1) return 1
  if (e.kind === 'table') return e.page === 15 ? 2 : /יח"ד|קומות|גובה|חני|תכסית/.test(t) ? 3 : 2
  const hasP = PARAM().test(t)
  if (hasP && DECISIVE.test(t)) return 3
  if (POWER.test(t) && DECISIVE.test(t)) return 3
  if (/893/.test(t)) return 3
  if (hasP || POWER.test(t) || FIRM.test(t)) return 2
  return 1
}
for (const e of raw.entries as Omit<Entry, 'imp'>[]) ENTRIES.push({ ...e, imp: importance(e) })

/* ---------- search ---------- */
const QF = '["\'״׳\\u0591-\\u05C7]*'
const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
/** a typed word becomes a pattern that ignores quotation marks between letters: יחד finds יח"ד */
function termSrc(term: string): string {
  return term.trim().split('').filter(c => !'"\'״׳'.includes(c)).map(c => (/\s/.test(c) ? String.raw`\s+` : esc(c) + QF)).join('')
}
/** "a b | c": words separated by a space must all be in the clause, | or a comma starts an alternative */
export function parseQuery(q: string): string[][] {
  return q.split(/[|,،]/).map(g => g.trim().split(/\s+/).filter(Boolean).map(termSrc)).filter(g => g.length)
}
export const hay = (e: Entry) => e.path.join(' ') + ' ' + e.head + ' ' + e.text

/** A ready-made keyword: a pattern for the Hebrew word with its prefixes and plural forms */
export interface Keyword { label: string; re: string; group: string; model?: string }
const W = (stem: string) => String.raw`(?<![א-ת])[הובלמכש]{0,2}${stem}`
export const KEYWORDS: Keyword[] = [
  { group: 'גובה ומסה', label: 'גובה', re: 'גובה', model: 'h1106' },
  { group: 'גובה ומסה', label: 'קומות', re: W(String.raw`קומ(?:ה|ות|ת)(?![א-ת])`), model: 'h1106' },
  { group: 'גובה ומסה', label: 'כניסה קובעת', re: 'כניסה קובעת', model: 'h1106' },
  { group: 'גובה ומסה', label: 'מרתף', re: 'מרתפ|מרתף', model: 'basement' },
  { group: 'גובה ומסה', label: 'גג', re: W(String.raw`גג(?:ות|ו)?(?![א-ת])`) },
  { group: 'גובה ומסה', label: 'רעפים', re: 'רעפים' },
  { group: 'גובה ומסה', label: 'מבנה גג, 2.5 מ\'', re: 'מבנה יציאה לגג|חדר טכני על הגג', model: 'roofTech' },
  { group: 'גובה ומסה', label: 'אג"ת, 893', re: `893|אג${QF}ת` },
  { group: 'זכויות ויחידות', label: 'יח"ד', re: `יח${QF}ד|יחידות דיור|יחידת דיור` },
  { group: 'זכויות ויחידות', label: 'יחידת משנה', re: 'יחידת משנה|יחידות משנה|יחידות המשנה' },
  { group: 'זכויות ויחידות', label: 'ניוד', re: 'ניוד' },
  { group: 'זכויות ויחידות', label: 'שטח בנייה', re: String.raw`שטח(?:י)?\s+(?:ה)?בני{1,2}ה` },
  { group: 'זכויות ויחידות', label: 'תכסית', re: 'תכסית' },
  { group: 'מרחקים וגבולות', label: 'קווי בניין', re: String.raw`קוו?י?\s+בני{1,2}ן`, model: 'setback1106' },
  { group: 'מרחקים וגבולות', label: 'מרווח בין מבנים', re: 'מרווח', model: 'gap' },
  { group: 'מרחקים וגבולות', label: 'קיר תומך', re: String.raw`קירות?\s+(?:ה)?תמך|קיר תומך`, model: 'retain' },
  { group: 'מרחקים וגבולות', label: 'גדר', re: W(String.raw`גדר`), model: 'retain' },
  { group: 'מרחקים וגבולות', label: 'פרגולה', re: 'פרגול|מצללה|מיצללה', model: 'pergola' },
  { group: 'מרחקים וגבולות', label: 'קווי חשמל', re: 'קווי חשמל|קו חשמל|תיל חשוף|ק"ו', model: 'power' },
  { group: 'סמכות ושיקול דעת', label: 'בסמכות הוועדה', re: 'בסמכות' },
  { group: 'סמכות ושיקול דעת', label: 'שיקול דעת', re: 'שיקול דעת' },
  { group: 'סמכות ושיקול דעת', label: 'אישור המהנדס', re: 'אישור (?:ה)?מהנדס' },
  { group: 'סמכות ושיקול דעת', label: 'אישור הוועדה', re: 'אישור הוו?עדה' },
  { group: 'סמכות ושיקול דעת', label: 'תכנית בינוי', re: 'תכנית (?:ה)?בינוי|ת\\.בינוי' },
  { group: 'תנועה וחניה', label: 'חניה', re: 'חניי?(?:ה|ות|ון)|חנייה' },
  { group: 'תנועה וחניה', label: 'מעלית', re: 'מעלי' },
  { group: 'תנועה וחניה', label: 'טעינה לרכב חשמלי', re: 'הטענה|טעינה' },
  { group: 'תנועה וחניה', label: 'דרכים', re: 'דרכים|דרך' },
  { group: 'סביבה ונוף', label: 'עצים', re: W(String.raw`עצים|עץ(?![א-ת])`), model: 'tree' },
  { group: 'סביבה ונוף', label: 'נגר וניקוז', re: 'נגר|ניקוז' },
  { group: 'סביבה ונוף', label: 'ביוב ושפכים', re: 'ביוב|שפכים' },
  { group: 'סביבה ונוף', label: 'רעש', re: 'רעש' },
  { group: 'סביבה ונוף', label: 'אבק וזיהום', re: 'אבק|זיהום' },
  { group: 'סביבה ונוף', label: 'עפר ופסולת', re: 'עפר|פסולת' },
  { group: 'סביבה ונוף', label: 'קרינה ושנאים', re: 'קרינה|שנאים|טרפו' },
  { group: 'סביבה ונוף', label: 'שפני סלע', re: 'שפני? ?(?:ה)?סלע' },
  { group: 'סביבה ונוף', label: 'עתיקות', re: 'עתיקות' },
  { group: 'סביבה ונוף', label: 'מתקנים הנדסיים', re: 'מתקנים הנדסיים|מתקן הנדסי|חדר שנאים' },
  { group: 'תנאים וביצוע', label: 'היתר בנייה', re: String.raw`היתר(?:י)?\s+(?:ה)?בני{1,2}ה` },
  { group: 'תנאים וביצוע', label: 'ערבות', re: 'ערבות' },
  { group: 'תנאים וביצוע', label: 'כיבוי אש', re: 'כיבוי|כבאות' },
  { group: 'תנאים וביצוע', label: 'מקלט ומיגון', re: 'מקלט|מרחב(?:ים)? מוגנ|מיגון' },
  { group: 'תנאים וביצוע', label: 'בריכה', re: 'בריכ' },
]
export const GROUPS = [...new Set(KEYWORDS.map(k => k.group))]

/** the pattern a query or a keyword makes, as a list of alternatives; each alternative is a list of patterns that must all appear */
export type Matcher = { all: RegExp[] }[]
export function matcherOfQuery(q: string): Matcher { return parseQuery(q).map(g => ({ all: g.map(s => new RegExp(s)) })) }
export function matcherOfKeyword(k: Keyword): Matcher { return [{ all: [new RegExp(k.re)] }] }
export const matches = (e: Entry, m: Matcher) => { const h = hay(e); return m.some(g => g.all.every(r => r.test(h))) }
/** the patterns that should be marked inside the text */
export const hitRes = (m: Matcher) => m.flatMap(g => g.all.map(r => new RegExp(r.source, 'g')))

/* ---------- segments: text split into runs of (hit, parameter) ---------- */
export interface Seg { s: string; hit: boolean; par: boolean }
export function segments(text: string, hits: RegExp[]): Seg[] {
  const n = text.length
  const hit = new Uint8Array(n), par = new Uint8Array(n)
  const mark = (re: RegExp, arr: Uint8Array) => { re.lastIndex = 0; let m: RegExpExecArray | null; while ((m = re.exec(text))) { if (!m[0]) { re.lastIndex++; continue } arr.fill(1, m.index, m.index + m[0].length) } }
  hits.forEach(r => { r.lastIndex = 0; mark(r, hit) })
  mark(PARAM(), par)
  const out: Seg[] = []
  for (let i = 0; i < n; i++) {
    const h = !!hit[i], p = !!par[i], last = out[out.length - 1]
    if (last && last.hit === h && last.par === p) last.s += text[i]; else out.push({ s: text[i], hit: h, par: p })
  }
  return out
}

/* ---------- insights: what a clause means. Each one says how it was reached. ---------- */
export interface Insight { re: RegExp; page?: number; level: Level; text: string }
export const INSIGHTS: Insight[] = [
  { re: /עד 7 קומות/, page: 9, level: 'computed', text: 'המספר 7 הוא סך הקומות במגרש 1106 בלבד: 2 מעל הכניסה הקובעת ו-5 מתחתיה. במגרש 1105 הסך הוא 5 (4 מעל ו-1 מתחת). ההוראות אינן קובעות כמה מהקומות התחתונות ייחשפו בפועל. המפלס 0.00 ייקבע רק בתכנית בינוי עתידית.' },
  { re: /הגובה הנמדד אנכית מכל נקודה ונקודה/, level: 'reading', text: 'הגובה נמדד אל הקומה התחתונה בבניין, ולכן 25 המטרים במגרש 1106 כוללים גם את הקומות שמתחת לכניסה הקובעת. בקרקע משופעת הקומות התחתונות נחשפות בחזית הנמוכה.' },
  { re: /מבנה בגובה שלא יעלה על 2\.5 מטר/, level: 'reading', text: 'מבנה גג של עד 2.5 מ\' אינו נכלל בגובה ולא במספר הקומות. הוועדה רשאית להגביה אותו בכל הייעודים חוץ ממגורים א\' ו-ב\', כלומר גם במגורים ג\', וההוראה אינה קובעת תקרה להגבהה.' },
  { re: /המרווח המינימלי בין המבנים/, level: 'computed', text: 'מרווח של 3 מטר בין בניינים מותר כשהקיר ללא פתחים. מול גובה של עד 25 מטר זה יחס של כ-1 ל-8 בין המרווח לגובה.' },
  { re: /ניוד יח"ד וזכויות בנייה עד 20%/, level: 'reading', text: 'עד 20% מ-80 יחידות הם 16 יחידות (חישוב, בהנחה שהבסיס הוא כלל היחידות במגורים ג\'). הניוד נעשה בתכנית בינוי בסמכות הוועדה המקומית, בלי שינוי תכנית. הגובה ומספר הקומות לא יכולים לגדול, אבל הצפיפות במגרש אחד כן.' },
  { re: /בסמכות הועדה לנייד קומות[^.]*ובלבד שגובה בניה מירבי לא יגדל/, page: 11, level: 'fact', text: 'מספר הקומות ניתן להזזה בשיקול דעת הוועדה, והתנאי היחיד הוא שהגובה המרבי לא יגדל. המגבלה המחייבת היא הגובה, 19 ו-25 מטר, ולא מספר הקומות.' },
  { re: /יחידת משנה אחת בלבד לכל יח"ד/, level: 'computed', text: '10 יחידות משנה נוספות על 10 יחידות הדיור במגורים א\': עד 100 משקי בית בתכנית שמוצגת כ-90 יחידות. כל יחידה עד 80 מ"ר, עם מקום חניה אחד.' },
  { re: /תקן החנייה הינו כדלקמן/, level: 'computed', text: 'מגרש 1105 (32 יח"ד): 48 חניות במגרש ועוד 9.6 לאורחים בדרך. מגרש 1106 (48 יח"ד): 72 ועוד 14.4. סך הכול 120 חניות במגרשים ו-24 לאורחים בדרכים. התקן בבניינים הוא 1.5 לדירה, לעומת 2 במגורים א\'.' },
  { re: /גובה קיר תומך ברצף/, level: 'assumed', text: 'קיר של 6.5 מ\' ברצף הוא בגובה שתי קומות מגורים (בהנחה של 3.3 מ\' לקומה). הוועדה רשאית לאשר עד 7 מ\', ומעל זה נדרש דירוג אופקי.' },
  { re: /תותר בנית גג שטוח בלבד/, level: 'fact', text: 'במגורים ג\' מותר גג שטוח בלבד, ובמגורים א\' גגות רעפים בלבד. שני טיפוסי בינוי וגג שונים באותה תכנית.' },
  { re: /יעד נפח לטיפול 1650/, level: 'computed', text: 'אוגר של 200 מ"ק הוא כ-12% מנפח היעד (200 מחולק ב-1,650).' },
  { re: /מתקנים הנדסיים למיניהם/, page: 9, level: 'computed', text: '5% משטח מגרש שצ"פ של 1.81 דונם הם כ-90 מ"ר, ובמגרש של 1.85 דונם כ-92 מ"ר. מעל זה נדרשת רק תכנית בינוי באישור הוועדה.' },
  { re: /לא יינתנו היתרי בנייה בשטח התכנית אלא לאחר הבטחת ביצוען של התשתיות הבאות/, level: 'fact', text: 'ההוראה מפנה לרשימת תשתיות שאינה קיימת בנוסח ההפקדה. תנאי להיתר שאין בו פירוט אינו תנאי שאפשר לאכוף.' },
  { re: /גובה בניה מירבי לגג רעפים/, page: 11, level: 'computed', text: 'מגורים א\': 250 מ"ר ליחידה ועוד יחידת משנה של עד 80 מ"ר, כלומר עד 330 מ"ר לכל יחידת דיור. עד 12 מ\' ושלוש קומות.' },
  { re: /שטח מרתף למגרש שלא נכלל/, page: 11, level: 'computed', text: 'מגורים ג\': 5,120 מ"ר ב-32 יחידות הם 160 מ"ר ליחידה, ו-8,640 ב-48 הם 180 מ"ר. בנוסף, 10,000 מ"ר מרתפים (4,000 ו-6,000) אינם נכללים בזכויות.' },
  { re: /מגורים ג.*80/, page: 7, level: 'computed', text: '80 יחידות על 7.73 דונם הן 10.3 יחידות לדונם, פי 2.6 מהרף של 4 יחידות לדונם שחל על צמודי קרקע באותה טבלה.' },
  { re: /קו לאורך חזית המגרש/, level: 'computed', text: 'מרפסות, מסתורי כביסה וגגות עד 0.75 מ\' חורגים מקו הבניין. בקו בניין של 3 מ\' נשארים בפועל 2.25 מ\' עד הבליטה.' },
]
export const insightOf = (e: Entry): Insight | undefined => INSIGHTS.find(i => (i.page == null || i.page === e.page) && i.re.test(e.text))

/* ---------- which clause is shown by which model ---------- */
export const modelOf = (e: Entry): string | undefined => {
  const t = e.head + ' ' + e.text
  if (e.kind === 'table') {
    if (e.page === 11) return /מגורים ב'.*0\.03|שטח מגרש מינמאלי/.test(t) ? 'hA' : 'h1106'
    if (e.page === 15 && /קו חשמל/.test(t)) return 'power'
    return undefined
  }
  if (/במגרש 1106 סה"כ|עד 7 קומות/.test(t)) return 'h1106'
  if (/במגרש 1105 סה"כ/.test(t)) return 'h1105'
  if (/סה"כ גובה בנין ממפלס פיתוח/.test(t)) return 'hA'
  if (/מבנה יציאה לגג/.test(t)) return 'roofTech'
  if (/^גובה בנייה מירבי|^מספר קומות מירבי/.test(e.head)) return 'h1106'
  if (/המרווח המינימלי בין המבנים/.test(t)) return 'gap'
  if (/קירות? תמך|קיר תומך|גדרות ייבנו/.test(t)) return 'retain'
  if (/^מרתף|חצר אנגלית|קומות מרתפים/.test(e.head + ' ' + t)) return 'basement'
  if (/פרגול|מצללה|מיצללה/.test(t)) return 'pergola'
  if (/^קו בניין/.test(e.head)) return 'setback1106'
  if (/110|400 ק"ו|על-עליון/.test(t) && /ק"ו/.test(t)) return 'powerHigh'
  if (/קווי חשמל|תיל חשוף|חפירה, חציבה/.test(t)) return 'power'
  if (/עץ המסומן לשימור|4 מ' לגזעו/.test(t)) return 'tree'
  return undefined
}

/** how a clause is cited in the objection */
export const cite = (e: Entry) => {
  const where = [e.chapter && 'פרק ' + e.chapter.split(' ')[0], ...e.path, e.no && (e.head ? e.no + ' ' + e.head : 'סעיף ' + e.no) || e.head].filter(Boolean).join(', ')
  return `הוראות תכנית 214-3-30, ${where}, עמוד ${e.page}`
}
export const quote = (e: Entry) => `"${e.text}"\n(${cite(e)})`

export const CHAPTERS = [...new Set(ENTRIES.map(e => e.chapter).filter(Boolean))]
