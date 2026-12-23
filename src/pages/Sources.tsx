import { DOCS, PLAN } from '../lib/facts'
import { site, LAT, LON } from '../lib/site'
import { downloadKml } from '../lib/kml'
import { IcoDown, IcoExt } from '../icons'

const METHODS: [string, string, string, string][] = [
  ['גבול התוכנית, ייעודים ומגרשים', 'התשריט המופקד, מעוגן לרשת ישראל לפי תשריט הניקוז 1:500', 'סטייה של עד 1.5 מטר. שטחי הייעודים במודל תואמים לטבלת השטחים בהוראות.', 'fact'],
  ['פני הקרקע', '46 נקודות גובה מהמדידה שבתשריט, ומודל גבהים ציבורי בין הנקודות', 'בתחום התוכנית כמטר. בבתים הרחוקים 3 עד 5 מטר.', 'computed'],
  ['נפחי הבניינים', 'חתכים A-A ו-B-B ותוכנית הבינוי שבמסמך הסביבתי, וטבלת הזכויות', 'נספח הבינוי מנחה. מפלסי הגג לפי החתכים, מיקום הבניינים בקירוב של 2 עד 4 מטר.', 'reading'],
  ['המעטפת המחייבת', 'קווי הבניין והגובה המותר בהוראות', 'מפלס 0.00 אינו קבוע בהוראות, ולכן נלקח מהחתכים.', 'reading'],
  ['הבתים הקיימים', 'טביעות מבנים מ-OpenStreetMap', 'גובה משוער: 7.5 מטר לבית, 9 מטר למבנה ציבור.', 'assumed'],
  ['החלופה התכנונית', 'שלושה גיליונות של החלופה "לב היישוב", מהדורה 05 מיום 23.12.2026', 'הגיאומטריה חולצה מהשרטוט הווקטורי של גיליון 01 והונחה על רשת האתר לפי קו גבול התכנית. המספרים הכתובים בגיליונות מסומנים כעובדה מהגיליון, ומה שנמדד מהשרטוט כחישוב. מפלס הכניסה המוחלט חסר, ולכן כל מבנה הונח על הקרקע הקיימת.', 'computed'],
  ['כתובות הבתים', 'מפת היישוב של המועצה (har-adar.muni.il/306, נקראה 23.12.2026) לשני צידי מבוא הבוסתן ולקצה הצפוני. בשאר הבתים: שם הרחוב מ-OpenStreetMap ומספר הבית מחיפוש הכתובת בגוגל מפות', 'מספר מוצג רק כשהנקודה של הכתובת נופלת בתוך קו המתאר של הבית או צמוד אליו. בית בלי התאמה מוצג בלי מספר.', 'reading'],
  ['שמש וצל', 'חישוב אסטרונומי של מיקום השמש לקו הרוחב של האתר, ובדיקת קרן לכל רבע שעה', 'מיקום השמש מדויק לחלקי מעלה. התוצאה תלויה בדיוק הגבהים.', 'computed'],
  ['רוח', 'שלוש שנים של נתוני ERA5, ומודל זרימה דו ממדי פשוט', 'האקלים אמין ברמה אזורית. מפת הזרימה היא המחשה בלבד.', 'assumed'],
  ['תנועה', 'מספר הדירות ותקן החניה מההוראות, ושיעורי נסיעות שהמשתמש קובע', 'הערכה. נתוני אמת דורשים ספירה.', 'assumed'],
]
const LV: Record<string, string> = { fact: 'עובדה מהתוכנית', computed: 'חישוב', reading: 'פרשנות', assumed: 'הנחה' }

export default function Sources() {
  return (
    <main className="page stack rise">
      <div>
        <div className="kicker">מקורות · מטרת הדף: מאיפה כל מספר, וכמה לסמוך עליו</div>
        <h1>כל מספר באפליקציה מסומן באחת מ<mark>ארבע רמות ידע</mark></h1>
      </div>
      <div className="stats">
        <div className="stat"><span className="tag fact">עובדה מהתוכנית</span><div className="s">כתוב במסמך שהופקד. אפשר לצטט אותו בוועדה עם שם המסמך.</div></div>
        <div className="stat"><span className="tag computed">חישוב</span><div className="s">נגזר מנתוני התוכנית בשיטה שמתוארת כאן. מי שיחזור על החישוב יקבל תוצאה דומה.</div></div>
        <div className="stat"><span className="tag reading">פרשנות</span><div className="s">קריאה של שרטוט או של נספח מנחה. ייתכן שהיזם יבנה אחרת.</div></div>
        <div className="stat"><span className="tag assumed">הנחה</span><div className="s">מספר שאינו במסמכים, ונבחר כדי להמחיש. מסומן כדי שלא יוצג כעובדה.</div></div>
      </div>
      <div className="golden">
        <div className="card stack">
          <h2>מסמכי התוכנית</h2>
          <div className="scroll"><table className="t"><thead><tr><th>מסמך</th><th>תוכן</th><th>מעמד</th><th>המסמך המקורי</th></tr></thead><tbody>
            {DOCS.map(x => <tr key={x.name} style={{ cursor: 'default' }}><td><b>{x.name}</b></td><td>{x.what}</td><td>{x.status}</td><td className={x.links ? '' : 'bad'}>{x.links ? <span className="doclinks">{x.links.map(([l, f]) => <a key={f} className="press" href={'/docs/plan/' + f} target="_blank" rel="noreferrer" title={'פתיחת המקור: ' + x.file}><IcoExt />{l}</a>)}</span> : x.file}</td></tr>)}
          </tbody></table></div>
          <p className="small">לחיצה על שם פותחת את <b>הקובץ המקורי כפי שהופקד</b>, בלשונית חדשה. הקבצים לא שונו. המסמך הסביבתי כבד: כ-17 מגה לכל חלק.</p>
          <div className="note red"><b>שני מסמכים חסרים:</b> נספח הבינוי ונספח התנועה והחניה לא היו בין הקבצים. הבינוי שוחזר מהעתק שלו בתוך המסמך הסביבתי. כדאי לדרוש אותם בכתב, והנוסח מוכן בדף ההתנגדות.</div>
          <p className="small">התוכנית: {PLAN.name}. מגיש: {PLAN.developer}. עורך: {PLAN.architect}. החלטה להפקיד: {PLAN.depositDecision}. ההוראות עודכנו ב-{PLAN.updated}.</p>
        </div>
        <div className="card stack">
          <div className="row"><h2 className="grow">המיקום במפת גוגל</h2><span className="tag fact">מעוגן לרשת ישראל</span></div>
          <iframe title="מיקום התוכנית במפת גוגל" loading="lazy" style={{ width: '100%', aspectRatio: '1.618', border: 0 }} src={`https://www.google.com/maps?q=${LAT.toFixed(5)},${LON.toFixed(5)}&z=18&t=k&output=embed`} />
          <div className="row"><button className="press" onClick={downloadKml}><IcoDown />קובץ לגוגל ארץ</button><a className="press" href={`https://earth.google.com/web/@${LAT.toFixed(5)},${LON.toFixed(5)},860a,600d,35y,60h,60t,0r`} target="_blank" rel="noreferrer">לפתוח את גוגל ארץ</a></div>
          <p className="small">הקובץ מכיל את <b>נפחי הבניינים בגובהם המוחלט</b>. בגוגל ארץ: קובץ, ייבוא קובץ KML, והבניינים מופיעים על הטופוגרפיה ועל צילום האוויר של גוגל. המודל שבאפליקציה מוצב על צילום אוויר של Esri, כי שכבת הצילום של גוגל דורשת מפתח בתשלום.</p>
        </div>
      </div>
      <div className="card stack">
        <h2>שיטה ודיוק</h2>
        <div className="scroll"><table className="t"><thead><tr><th>מה</th><th>מקור</th><th>דיוק ומגבלה</th><th>רמה</th></tr></thead><tbody>
          {METHODS.map(m => <tr key={m[0]} style={{ cursor: 'default' }}><td><b>{m[0]}</b></td><td>{m[1]}</td><td>{m[2]}</td><td><span className={'tag ' + m[3]}>{LV[m[3]]}</span></td></tr>)}
        </tbody></table></div>
        <p className="small">במודל <span className="num">{site.neighbours.length}</span> מבנים קיימים, <span className="num">{site.buildings.length}</span> מבנים מוצעים ו-<span className="num">{site.spots.length}</span> נקודות גובה. האפליקציה היא כלי של תושבים, ואינה חוות דעת מקצועית חתומה. היא מראה <b>מה חסר במסמכי התוכנית</b>, ומה סדר הגודל של מה שלא נבדק.</p>
      </div>
    </main>
  )
}
