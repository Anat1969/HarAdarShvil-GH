import { useMemo, useRef, useState } from 'react'
import MapCanvas from '../ui/MapCanvas'
import Section from '../ui/Section'
import { HouseName, HouseLinks, houseText, focusRow, HouseSearch, useHouseSearch } from '../ui/House'
import { useAddresses } from '../lib/address'
import { compare, type HouseCmp, type Side } from '../lib/compare'
import { adjacent, centroid, houseNo, sideOf, type Pt } from '../lib/site'
import { altAdjacent } from '../lib/alt'
import { useHome } from '../lib/home'
import { useLocal } from '../lib/route'
import { LEVEL_LABEL, PLAN } from '../lib/facts'

type Tab = 'metrics' | 'houses'
type Key = 'num' | 'dP' | 'dA' | 'riseP' | 'riseA' | 'sunP' | 'sunA'
const COLS: [Key, string][] = [['num', 'בית קיים'], ['dP', 'מרחק: מופקדת'], ['dA', 'מרחק: חלופה'], ['riseP', 'גובה מעל קרקע הבית: מופקדת'], ['riseA', 'גובה: חלופה'], ['sunP', 'שמש שנלקחת: מופקדת'], ['sunA', 'שמש: חלופה']]
const num = (v: number | null) => (v == null ? '' : v.toLocaleString('he-IL'))
const tag = (s: Side, alt = false) => s.level === 'missing' ? <span className="tag missing" title={s.source}>חסר</span> : <span className={'tag ' + s.level} title={s.source}>{alt && s.level === 'fact' ? 'עובדה מהגיליון' : LEVEL_LABEL[s.level]}</span>
const cutLine = (from: Pt[], to: Pt[]): { a: Pt; b: Pt } => {
  const c = centroid(from), t = centroid(to), dx = t[0] - c[0], dy = t[1] - c[1], l = Math.hypot(dx, dy) || 1
  return { a: [c[0] - (dx / l) * 14, c[1] - (dy / l) * 14], b: [t[0] + (dx / l) * 30, t[1] + (dy / l) * 30] }
}

export default function Compare() {
  useAddresses()
  const hs = useHouseSearch()
  const [home, setHome] = useHome()
  const [tab, setTab] = useLocal<Tab>('haradar.cmp.tab', 'metrics')
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'dP', dir: 1 })
  const box = useRef<HTMLDivElement>(null)
  const { rows, houses } = useMemo(() => compare(), [])
  const val = (h: HouseCmp, k: Key) => (k === 'num' ? houseNo(h.n.id) : h[k])
  const list = [...houses].sort((a, b) => (val(a, sort.k) - val(b, sort.k)) * sort.dir)
  const sel = (home && houses.find(h => h.n.id === home.id)) || list[0]
  const xp = adjacent.find(x => x.n.id === sel.n.id)!, xa = altAdjacent.find(x => x.n.id === sel.n.id)!
  const lp = useMemo(() => cutLine(xp.n.p, xp.b.p), [xp]), la = useMemo(() => cutLine(xa.n.p, xa.b.p), [xa])
  const groups = [...new Set(rows.map(r => r.group))]
  const both = rows.filter(r => r.plan.value != null && r.alt.value != null).length
  const pick = (id: string) => { if (!houses.some(h => h.n.id === id)) return; setHome(id); setTab('houses'); setTimeout(() => focusRow(box.current, id), 60) }
  const get = (k: string) => rows.find(r => r.key === k)!
  const u = get('units.total'), fl = get('floors.total')
  const line = (x: { a: Pt; b2: Pt }) => ({ ctx, X, Y }: { ctx: CanvasRenderingContext2D; X: (v: number) => number; Y: (v: number) => number }) => { ctx.strokeStyle = '#7a1f2b'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(X(x.a[0]), Y(x.a[1])); ctx.lineTo(X(x.b2[0]), Y(x.b2[1])); ctx.stroke() }
  return (
    <main className="page wide stack rise">
      <div className="ws">
        <div className="ws-head">
          <div>
            <div className="kicker">השוואה · מטרת הדף: התוכנית המופקדת והחלופה, מדד מול מדד ובית מול בית</div>
            <h1><mark>{num(u.plan.value)} יחידות דיור מול {num(u.alt.value)}</mark>, ועד {num(fl.plan.value)} קומות במבנה מול {num(fl.alt.value)}</h1>
          </div>
          <p className="lead">שני המודלים עומדים על <b>אותה קרקע, מול אותם בתים, באותם חישובים</b>. כל שורה היא מדד אחד באותה יחידה, ולצד כל ערך רמת הידע שלו. <b>מה שחסר באחד הצדדים נשאר חסר</b>, ולא הושלם. הדף מציג את המספרים, ולא קובע איזו תוכנית עדיפה.</p>
          <div className="row">
            <div className="chips"><button className="chip" aria-pressed={tab === 'metrics'} onClick={() => setTab('metrics')}>מדד מול מדד ({rows.length})</button><button className="chip" aria-pressed={tab === 'houses'} onClick={() => setTab('houses')}>בית מול בית ({houses.length})</button></div>
            <span className="small hlinks">המקורות: <a href="#/model">התוכנית המופקדת</a><a href="#/alt">החלופה</a></span>
          </div>
        </div>
        <div className="ws-map">
          <div className="cmp2">
            <div><div className="cmp-t"><b>התוכנית המופקדת</b> · {PLAN.units} יח"ד</div><MapCanvas scenario="appendix" half={128} cx={-4} cy={2} home={sel.n.id} addr={140} onPick={pick} deps={[sel.n.id]} draw={line(xp)} /></div>
            <div><div className="cmp-t"><b>החלופה</b> · 64 יח"ד</div><MapCanvas scenario="alt" half={128} cx={-4} cy={2} home={sel.n.id} addr={140} onPick={pick} deps={[sel.n.id]} draw={line(xa)} /></div>
          </div>
          <p className="small">אותו קנה מידה ואותו מרכז בשתי המפות, צפון למעלה. הקו האדום הוא המרחק הקצר ביותר מהבית הנבחר למבנה המוצע הקרוב, בכל תוכנית. לחיצה על בית בוחרת אותו בשתיהן.</p>
          <HouseLinks id={sel.n.id} here="streets">מרחק <b className="num">{sel.dP.toFixed(1)}</b> מ' בתוכנית המופקדת ו-<b className="num">{sel.dA.toFixed(1)}</b> מ' בחלופה</HouseLinks>
        </div>
        <div className="ws-side">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><span className="v">{both}</span><div className="t">מדדים שיש להם ערך בשני הצדדים</div></div>
            <div className="stat"><span className="v">{rows.length - both}</span><div className="t">מדדים שחסרים בחלופה</div></div>
            <div className="stat"><span className="v">{houses.length}</span><div className="t">בתים קיימים שנבדקו מול שתיהן</div></div>
          </div>
          {tab === 'metrics' && <div className="card scroll" style={{ padding: 0 }}>
            <table className="t cmp">
              <thead><tr><th>מדד</th><th>התוכנית המופקדת</th><th>החלופה</th><th>ההפרש</th></tr></thead>
              <tbody>{groups.map(g => [
                <tr key={g} className="grp"><td colSpan={4}>{g}</td></tr>,
                ...rows.filter(r => r.group === g).map(r => { const d = r.plan.value != null && r.alt.value != null ? +(r.alt.value - r.plan.value).toFixed(1) : null; return (
                  <tr key={r.key} style={{ cursor: 'default' }}>
                    <td><b>{r.label}</b><div className="small">{r.unit}</div></td>
                    <td><b className="num">{num(r.plan.value)}</b> {tag(r.plan)}{r.plan.text && <div className="small">{r.plan.text}</div>}</td>
                    <td><b className="num">{num(r.alt.value)}</b> {tag(r.alt, true)}{r.alt.text && r.alt.value != null && <div className="small">{r.alt.text}</div>}</td>
                    <td className="num nw">{d == null ? '' : d === 0 ? '0' : (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString('he-IL')}</td>
                  </tr>) }),
              ])}</tbody>
            </table>
          </div>}
          {tab === 'metrics' && <p className="small"><b>איך לקרוא:</b> ההפרש הוא החלופה פחות התוכנית המופקדת, באותה יחידה. ריחוף מעל רמת הידע מציג את המקור. <b>מדדי התנועה הם הנחה בשני הצדדים</b>, באותם מקדמים, ולכן הם משקפים רק את מספר יחידות הדיור. <b>מה שלא הושווה:</b> זכויות בנייה, ייעודי קרקע, חניה, ניקוז ותשתיות, כי החלופה היא תכנית בינוי ראשונית ואין בה הנתונים האלה. גם רוח לא הושוותה כאן: היא המחשה, והיא מוצגת בכל דף לחוד.</p>}

          {tab === 'houses' && <div className="card scroll" style={{ padding: 0 }} ref={box}>
            <HouseSearch /><p className="sortnow">ממוין לפי <b>{COLS.find(c => c[0] === sort.k)![1]}</b>, {sort.dir > 0 ? 'מהקטן לגדול' : 'מהגדול לקטן'}. מרחק וגובה במטרים, שמש בשעות ב-21 בדצמבר. <span className="tag computed">חישוב</span></p>
            <table className="t cmp">
              <thead><tr>{COLS.map(([k, l]) => <th key={k} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}><button className="sortbtn" onClick={() => setSort(v => ({ k, dir: v.k === k ? (v.dir > 0 ? -1 : 1) : k.startsWith('d') || k === 'num' ? 1 : -1 }))} title="מיון לפי העמודה">{l}<span className="arr">{sort.k === k ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span></button></th>)}</tr></thead>
              <tbody>{list.map(h => (
                <tr key={h.n.id} data-id={h.n.id} hidden={!hs.hit(h.n.id)} className={sel.n.id === h.n.id ? 'sel' : ''} onClick={() => setHome(h.n.id)} title="בחירת הבית בשתי המפות">
                  <td><HouseName id={h.n.id} /></td>
                  <td className="num">{h.dP.toFixed(1)}</td><td className="num alt">{h.dA.toFixed(1)}</td>
                  <td className="num">{h.riseP.toFixed(1)}</td><td className="num alt">{h.riseA.toFixed(1)}</td>
                  <td className="num">{h.sunP.toFixed(1)}</td><td className="num alt">{h.sunA.toFixed(1)}</td>
                </tr>))}</tbody>
            </table>
          </div>}
          {tab === 'houses' && <p className="small">העמודות הכהות הן של החלופה. <b>מרחק:</b> בין קו המתאר של הבית למבנה המוצע הקרוב, דיוק כ-2 מטר. <b>גובה:</b> ראש המבנה הקרוב מעל קרקע הבית. בחלופה הוא נשען על ההנחה שכל מבנה יושב על הקרקע הקיימת <span className="tag assumed">הנחה</span>, כי מפלסי הכניסה לא ניתנו. <b>שמש:</b> אותו חישוב של דף הצל. בבית דו משפחתי הערכים זהים לשתי הכתובות, כי הם מחושבים לבניין.</p>}
        </div>
      </div>
      <div className="card stack cutcard">
        <div className="row"><h2 className="grow">אותו בית, שני חתכים: <mark>{houseText(sel.n.id)}</mark> ב{sideOf(sel.n.c)}</h2></div>
        <div className="cmp-t"><b>התוכנית המופקדת</b> · המבנה הקרוב במרחק <span className="num">{sel.dP.toFixed(1)}</span> מ'</div>
        <Section a={lp.a} b={lp.b} scenario="appendix" height={230} dims labels={{ left: 'הבית הקיים', right: 'בניין מוצע' }} />
        <div className="cmp-t"><b>החלופה</b> · המבנה הקרוב במרחק <span className="num">{sel.dA.toFixed(1)}</span> מ'</div>
        <Section a={la.a} b={la.b} scenario="alt" height={230} dims labels={{ left: 'הבית הקיים', right: 'מבנה בחלופה' }} />
        <p className="small">שני החתכים בקנה מידה אחיד לאורך ולגובה, כל אחד דרך הבית הנבחר והמבנה הקרוב אליו באותה תוכנית. לכן קו החתך שונה בין השניים. הקרקע היא הקרקע הקיימת <span className="tag fact">טופוגרפיה</span>.</p>
      </div>
    </main>
  )
}
