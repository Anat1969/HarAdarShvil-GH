/** Facts of plan 214-3-30 as printed in the deposited documents. Every item names its document and page. */
export type Level = 'fact' | 'computed' | 'reading' | 'assumed'
export const LEVEL_LABEL: Record<Level, string> = { fact: 'עובדה מהתוכנית', computed: 'חישוב', reading: 'פרשנות', assumed: 'הנחה' }

export const PLAN = {
  number: '214-3-30',
  name: 'תכנית מפורטת 214-3-30, שינוי לתכנית מתאר אזורית RJ-5',
  nickname: 'מתחם חסידים',
  place: 'הר אדר',
  areaDunam: 19.3,
  units: 90,
  unitsA: 10,
  unitsC: 80,
  committee: 'מועצת התכנון העליונה, ועדת המשנה להתיישבות',
  depositDecision: 'ישיבה 14/26 מיום 29.07.2026',
  depositDays: 60,
  updated: '10.11.2026',
  signed: '17.11.2026',
  developer: 'הר אדר שותפות מוגבלת ונדלנסי בע"מ',
  architect: 'אוריאל רוזנהיים, מקום אדריכלים',
  maxAbs: 893,
  excavation: 31300,
  fill: 9900,
  runoffBefore: 0.16,
  runoffAfter: 0.81,
  peakBefore: 0.05,
  peakAfter: 0.25,
  sealedShare: 81,
  trees: 29, treesCut: 19, treesKeep: 10,
  retaining: 6.5,
  roadWidth: 13.5,
}
export const SRC = {
  horaot: 'הוראות התכנית',
  tasrit: 'תשריט',
  drain: 'נספח ניקוז ונגר',
  drainSheet: 'תשריט ניקוז 1:500',
  env: 'מסמך סביבתי (4S, 8.6.2026)',
  trees: 'נספח עצים',
  council: 'פרוטוקול מועצה 1/2025',
}
export interface DocRef { doc: string; where: string }
export const DOCS: { name: string; what: string; status: string; file: string }[] = [
  { name: 'הוראות התכנית', what: '20 עמודים: ייעודים, טבלת זכויות, הוראות בינוי ותנאים להיתר', status: 'מחייב', file: 'הוראות.pdf' },
  { name: 'תשריט', what: 'מצב מאושר ומצב מוצע, קנה מידה 1:1000', status: 'מחייב', file: 'תשריט.pdf' },
  { name: 'נספח בינוי', what: 'העמדת המבנים והחתכים', status: 'מנחה, מחייב רק לעניין קווי בניין', file: 'לא הועלה למאגר' },
  { name: 'נספח ניקוז ונגר', what: 'חוברת של 16 עמודים ותשריט ניקוז 1:500, קופלוביץ פ.מ. מהנדסים', status: 'מנחה חלקית', file: 'נספח ניקוז - חוברת.pdf' },
  { name: 'נספח עצים', what: 'תשריט וחוברת תצלומים, אמיתי לביא', status: 'מחייב', file: 'נספח עצים.pdf' },
  { name: 'נספח תנועה וחניה', what: 'נזכר ברשימת מסמכי התכנית', status: 'מנחה', file: 'לא הועלה למאגר' },
  { name: 'מסמך סביבתי', what: 'כ-90 עמודים, חברת 4S, 8.6.2026', status: 'מסמך רקע', file: 'מסמך_חלק_1 עד 3.pdf' },
  { name: 'פרוטוקול מועצה 1/2025', what: 'הצגת הפרויקט לחברי המועצה, 7.1.2025', status: 'רקע', file: 'החלטת ועדה.pdf' },
]
