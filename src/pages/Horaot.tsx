import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { PLAN, LEVEL_LABEL } from '../lib/facts'
import { useRoute } from '../lib/route'
import {
  ENTRIES, GAPS, ABSENT, KEYWORDS, GROUPS, CHAPTERS, segments, matcherOfQuery, matcherOfKeyword, matches, hitRes, insightOf, modelOf, quote, cite,
  type Entry, type Keyword, type Matcher,
} from '../lib/horaot'
import { MODELS, MODEL_BY_ID } from '../lib/horaotModels'
import { IcoExt, IcoCopy, IcoDown, IcoPrint, IcoModel, IcoPlan, IcoFront, IcoSection } from '../icons'
import type { ClauseView } from '../three/clause'

const ClauseModel = lazy(() => import('../ui/ClauseModel'))

const IMP = { 3: 'מכריע', 2: 'מהותי', 1: 'רקע' } as const
const TONE = { 3: '#000', 2: '#33332f', 1: '#6b6b64' } as const
const HL = 'background:#ffe96b;mso-highlight:yellow;font-weight:700;color:#000'
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
/** the first sentence of an insight is the insight, the rest explains it */
const firstSentence = (t: string) => { const i = t.search(/\.(\s|$)/); return i < 0 ? [t, ''] : [t.slice(0, i + 1), t.slice(i + 1).trim()] }

function Marked({ text, hits }: { text: string; hits: RegExp[] }): ReactNode {
  return segments(text, hits).map((g, i) => {
    const inner = g.par ? <b className="par">{g.s}</b> : g.s
    return g.hit ? <mark className="hit" key={i}>{inner}</mark> : <span key={i}>{inner}</span>
  })
}
/** the same, as a string with inline styles: it survives Word and print */
const markedHtml = (text: string, hits: RegExp[]) => segments(text, hits).map(g => {
  const s = esc(g.s), inner = g.par ? `<b>${s}</b>` : s
  return g.hit ? `<span style="${HL}">${inner}</span>` : inner
}).join('')

function Table({ rows, hits }: { rows: string[][]; hits: RegExp[] }) {
  const [head, ...body] = rows
  return (
    <div className="hx-table"><table>
      <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
      <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Marked text={c} hits={hits} /></td>)}</tr>)}</tbody>
    </table></div>
  )
}

const VIEWS3: [ClauseView, string, ReactNode][] = [['iso', 'איזומטריה', <IcoModel />], ['plan', 'תוכנית', <IcoPlan />], ['front', 'חזית', <IcoFront />], ['section', 'חתך', <IcoSection />]]

export default function Horaot() {
  const route = useRoute()
  const [query, setQuery] = useState(() => new URLSearchParams(route.split('?')[1] ?? '').get('q') ?? '')
  const [kw, setKw] = useState<Keyword | null>(null)
  const [mview, setMview] = useState<ClauseView>('iso')
  const [min, setMin] = useState<1 | 2 | 3 | null>(null)
  const [chap, setChap] = useState<string | null>(null)
  const [sort, setSort] = useState<'imp' | 'doc'>('doc')
  const [model, setModel] = useState<string>('h1106')
  const [showModel, setShowModel] = useState(false)
  const [limit, setLimit] = useState(1e9)
  const [msg, setMsg] = useState('')
  const [wide, setWide] = useState(() => matchMedia('(min-width: 901px)').matches)
  useEffect(() => { const m = matchMedia('(min-width: 901px)'); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])

  const matcher: Matcher | null = useMemo(() => kw ? matcherOfKeyword(kw) : query.trim() ? matcherOfQuery(query) : null, [kw, query])
  const hits = useMemo(() => matcher ? hitRes(matcher) : [], [matcher])
  useEffect(() => { const t = setTimeout(() => { const q = kw ? kw.label : query.trim(); history.replaceState(null, '', '#/horaot' + (q ? '?q=' + encodeURIComponent(q) : '')) }, 400); return () => clearTimeout(t) }, [kw, query])
  useEffect(() => { setLimit(sort === 'doc' ? 1e9 : 40) }, [matcher, min, chap, sort])

  const counts = useMemo(() => Object.fromEntries(KEYWORDS.map(k => { const m = matcherOfKeyword(k); return [k.label, ENTRIES.filter(e => matches(e, m)).length] })), [])
  const chapCounts = useMemo(() => Object.fromEntries(CHAPTERS.map(c => [c, ENTRIES.filter(e => e.chapter === c).length])), [])
  const floor = min ?? 1
  /** the whole document, in its own order: nothing filtered, nothing sorted */
  const whole = !matcher && floor === 1 && !chap && sort === 'doc'
  const found = useMemo(() => {
    const list = ENTRIES.filter(e => (!matcher || matches(e, matcher)) && e.imp >= floor && (!chap || e.chapter === chap))
    return sort === 'imp' ? [...list].sort((a, b) => b.imp - a.imp) : list
  }, [matcher, floor, chap, sort])
  const gapHits = useMemo(() => matcher ? GAPS.filter(g => matcher.some(m => m.all.every(r => r.test(g)))) : [], [matcher])
  const pages = new Set(found.map(e => e.page)).size
  const label = kw ? kw.label : query.trim()
  const nDecisive = ENTRIES.filter(e => e.imp === 3).length

  const pick = (k: Keyword) => { setKw(k); setQuery(''); setMin(null); setSort('imp'); if (k.model) { setModel(k.model) } }
  const type = (v: string) => { setKw(null); setQuery(v); setMin(null) }
  const show = (id: string) => { setModel(id); setShowModel(true); if (!wide) document.getElementById('hx-side')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2600) }
  const copyOne = async (e: Entry) => { try { await navigator.clipboard.writeText(quote(e)); flash('הציטוט הועתק עם המקור') } catch { flash('ההעתקה נחסמה') } }
  const copyAll = async () => { try { await navigator.clipboard.writeText(found.map(quote).join('\n\n')); flash(`הועתקו ${found.length} ציטוטים עם מקורות`) } catch { flash('ההעתקה נחסמה') } }
  const word = () => {
    const body = found.map(e => {
      const ins = insightOf(e), [a, b] = ins ? firstSentence(ins.text) : ['', '']
      return `<div style="margin:0 0 12pt;border-right:${e.imp === 3 ? 4 : 2}pt solid ${e.imp === 1 ? '#bbb' : '#000'};padding-right:8pt;color:${TONE[e.imp]}">` +
        `<p style="font-size:9.5pt;color:#666;margin:0">${esc(cite(e))} · ${IMP[e.imp]}</p>` +
        (e.head ? `<p style="margin:2pt 0"><b>${esc((e.no ? e.no + ' ' : '') + e.head)}</b></p>` : '') +
        (e.kind === 'table' && e.rows ? `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:10pt">${e.rows.map((r, i) => `<tr>${r.map(c => i ? `<td>${markedHtml(c, hits)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>` : `<p style="margin:2pt 0">${markedHtml(e.text, hits)}</p>`) +
        (ins ? `<p style="margin:4pt 0;color:#000"><span style="${HL}">${esc(a)}</span> ${esc(b)} <i>(${LEVEL_LABEL[ins.level]})</i></p>` : '') + `</div>`
    }).join('')
    const html = `<html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{font-family:David,'Times New Roman',serif;font-size:12pt;line-height:1.55;direction:rtl}h1{font-size:16pt}</style></head><body><h1>הוראות תכנית ${PLAN.number}${label ? ': ' + esc(label) : ''}</h1><p>${found.length} סעיפים. הציטוטים מהוראות התכנית כפי שהופקדו, עמודים ${[...new Set(found.map(e => e.page))].sort((a, b) => a - b).join(', ')}.</p>${body}</body></html>`
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }))
    a.download = `הוראות התב"ע ${PLAN.number}${label ? ' - ' + label : ''}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  const headline = whole
    ? <>הוראות התב"ע במלואן, <mark>כסדרן במסמך</mark>: {ENTRIES.length} סעיפים ב-20 עמודים</>
    : !matcher
    ? <>מתוך {ENTRIES.length} סעיפים בהוראות, <mark>{nDecisive} מכריעים</mark> להתנגדות</>
    : found.length
      ? <>"{label}" מופיע ב-<mark>{found.length} סעיפים</mark>, ב-{pages} עמודים מתוך 20</>
      : <>"{label}" <mark>אינו מופיע</mark> בהוראות. גם זה ממצא</>
  const cur = MODEL_BY_ID[model]

  return (
    <main className="page stack rise horaot">
      <div className="noprint stack">
        <div>
          <div className="kicker">הוראות התב"ע · תכנית {PLAN.number} · עדכון {PLAN.updated} · 20 עמודים, מהנוסח שהופקד</div>
          <h1>{headline}</h1>
        </div>
        <p className="lead">כברירת מחדל מוצג <b>המסמך כולו, בסדר שבו נכתב</b>: עמוד אחר עמוד ופרק אחר פרק. חפשו מילה, ו<b>כל מקום שבו היא כתובה בהוראות</b> יוצג כציטוט מדויק, עם הפרק, הסעיף והעמוד. מידות מודגשות, ולכל הוראה שקובעת מידה במרחב יש <b>המחשה תלת ממדית</b>. כל ציטוט אפשר להעתיק עם המקור שלו, ישר לכתב ההתנגדות.</p>
        <div className="hx-bar">
          <label className="hx-search">
            <span className="sr">חיפוש חופשי בהוראות</span>
            <input type="search" value={kw ? kw.label : query} onChange={e => type(e.target.value)} placeholder='חיפוש חופשי: גובה, יח"ד, 893, "קווי בניין | מרווח"' enterKeyHint="search" autoComplete="off" />
          </label>
          <div className="chips" role="group" aria-label="חשיבות">
            {([1, 2, 3] as const).map(n => <button key={n} className="chip" aria-pressed={floor === n} onClick={() => setMin(n)}>{n === 3 ? 'רק מכריעים' : n === 2 ? 'מהותיים ומעלה' : 'הכול'}</button>)}
          </div>
          <div className="chips" role="group" aria-label="מיון">
            <button className="chip" aria-pressed={sort === 'doc'} onClick={() => setSort('doc')}>לפי סדר המסמך</button>
            <button className="chip" aria-pressed={sort === 'imp'} onClick={() => setSort('imp')}>לפי חשיבות</button>
          </div>
          <div className="chips">
            <a className="press" href="/docs/plan/horaot.pdf" target="_blank" rel="noreferrer"><IcoExt />המסמך המקורי, PDF</a>
          </div>
        </div>
      </div>

      <div className="hx-grid">
        <aside className="hx-legend noprint" aria-label="מקרא">
          <details open={wide} key={String(wide)}>
            <summary><h3>מקרא: מילות מפתח</h3></summary>
            <button className="chip hx-all" aria-pressed={whole} onClick={() => { setKw(null); setQuery(''); setMin(null); setChap(null); setSort('doc') }}>הכול: המסמך כסדרו <span className="num hx-n">{ENTRIES.length}</span></button>
            <p className="small hx-nkey"><span className="num hx-n">12</span> המספר שליד כל מילה: <b>בכמה סעיפים</b> בהוראות היא מופיעה. ליד פרק: כמה סעיפים יש בו.</p>
            {GROUPS.map(g => (
              <div key={g} className="hx-group">
                <div className="hx-gname">{g}</div>
                <div className="chips wrap">
                  {KEYWORDS.filter(k => k.group === g).map(k => (
                    <button key={k.label} className="chip" title={`"${k.label}" מופיע ב-${counts[k.label]} סעיפים`} aria-pressed={kw?.label === k.label} onClick={() => kw?.label === k.label ? (setKw(null), setMin(null)) : pick(k)} disabled={!counts[k.label]}>
                      {k.label} <span className="num hx-n">{counts[k.label]}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="hx-group">
              <div className="hx-gname">פרקים</div>
              <div className="hx-chaps">
                {CHAPTERS.map(c => <button key={c} className="hx-chap" aria-pressed={chap === c} onClick={() => setChap(chap === c ? null : c)}><span>{c}</span><span className="num hx-n">{chapCounts[c]}</span></button>)}
              </div>
            </div>
            <div className="hx-group hx-key">
              <div className="hx-gname">איך לקרוא</div>
              <p><mark className="hit">צהוב</mark> המילה שחיפשת</p>
              <p><b className="par">12 מ'</b> מידה או פרמטר</p>
              <p><span className="t3">כהה וחזק</span> סעיף מכריע</p>
              <p><span className="t2">כהה</span> סעיף מהותי: מידה או מגבלה</p>
              <p><span className="t1">אפור</span> רקע והגדרות</p>
              <p><mark><b>תובנה</b></mark> מה ההוראה אומרת, עם רמת הידע</p>
              <p className="small">החשיבות היא הערכה שלנו, לפי השפעה על התושבים. הנוסח עצמו הוא מהמסמך המופקד (קריאה חזותית של הסריקה; <span className="num">(?)</span> מסמן תו שלא נקרא בוודאות).</p>
            </div>
          </details>
        </aside>

        <section className="hx-main" aria-live="polite">
          <div className="hx-tools noprint">
            <span className="small grow">{found.length} סעיפים{chap ? ` בפרק ${chap}` : ''}{floor > 1 ? ` · מוצגים ${floor === 3 ? 'המכריעים' : 'המהותיים והמכריעים'}` : ''}</span>
            <span className="saved">{msg}</span>
            <button className="press" onClick={copyAll} disabled={!found.length}><IcoCopy />העתקת הציטוטים</button>
            <button className="press" onClick={word} disabled={!found.length}><IcoDown />Word</button>
            <button className="press" onClick={() => { setLimit(1e9); setTimeout(() => window.print(), 250) }} disabled={!found.length}><IcoPrint />הדפסה</button>
          </div>

          {found.slice(0, limit).map((e, i) => {
            const ins = insightOf(e), mid = modelOf(e)
            const [a, b] = ins ? firstSentence(ins.text) : ['', '']
            const prev = i ? found[i - 1] : null, doc = sort === 'doc'
            return (<Fragment key={e.id}>
              {doc && (!prev || prev.page !== e.page) && <div className="hx-page" id={'pg-' + e.page}>עמוד <span className="num">{e.page}</span> מתוך 20</div>}
              {doc && e.chapter && (!prev || prev.chapter !== e.chapter) && <h2 className="hx-chaphead">פרק {e.chapter}</h2>}
              <article className={'hx-e imp' + e.imp} id={'e-' + e.id}>
                <header className="hx-crumb">
                  <span className={'hx-imp i' + e.imp}>{IMP[e.imp]}</span>
                  <span className="hx-where">{e.chapter && <>פרק {e.chapter}</>}{e.path.map((p, i) => <span key={i}> · <Marked text={p} hits={hits} /></span>)} · עמוד <span className="num">{e.page}</span></span>
                </header>
                {(e.head || e.no) && <h4>{e.no && <span className="num hx-no">{e.no}</span>}<Marked text={e.head} hits={hits} /></h4>}
                {e.kind === 'table' && e.rows ? <Table rows={e.rows} hits={hits} /> : <p className="hx-text"><Marked text={e.text} hits={hits} /></p>}
                {ins && <div className="hx-insight"><p><mark><b>{a}</b></mark> {b} <span className={'tag ' + ins.level}>{LEVEL_LABEL[ins.level]}</span></p></div>}
                {e.note?.map((n, i) => <p className="hx-note" key={i}>הערת קריאה, לא מהמסמך: {n}</p>)}
                <div className="hx-act noprint">
                  {mid && <button className="press" onClick={() => show(mid)}><IcoModel />הצג במודל</button>}
                  <button className="press" onClick={() => copyOne(e)}><IcoCopy />העתקת ציטוט</button>
                </div>
              </article>
            </Fragment>)
          })}
          {found.length > limit && <button className="press noprint" onClick={() => setLimit(l => l + 60)}>עוד {Math.min(60, found.length - limit)} מתוך {found.length - limit} סעיפים</button>}
          {!found.length && <div className="note red"><p>אין סעיף שמכיל את "{label}" ברמת החשיבות שנבחרה. אפשר לבחור "הכול", או לנסות שורש אחר של המילה: "קומ" במקום "קומות".</p></div>}

          {matcher && gapHits.length > 0 && (
            <div className="hx-gaps"><h3>בנוסח עצמו: ליקויים שנמצאו <span className="tag reading">פרשנות</span></h3>
              <ol>{gapHits.map(g => <li key={g}><Marked text={g} hits={hits} /></li>)}</ol></div>
          )}
          {!matcher && (
            <details className="hx-gaps noprint">
              <summary><h3>מה שלא כתוב, ומה שנכתב בטעות: {GAPS.length} ליקויים ו-{ABSENT.length} היעדרויות <span className="tag reading">פרשנות</span></h3></summary>
              <ol>{GAPS.map(g => <li key={g}>{g}</li>)}</ol>
              <p className="small">נבדק בכל 20 העמודים, ואינו כתוב בהם:</p>
              <ul>{ABSENT.map(g => <li key={g}>{g}</li>)}</ul>
            </details>
          )}
        </section>

        <aside className="hx-side noprint" id="hx-side" aria-label="המחשה תלת ממדית" data-open={showModel || wide}>
          <div className="hx-modelhead">
            <h3>המחשה תלת ממדית</h3>
            {!wide && <button className="chip" onClick={() => setShowModel(s => !s)}>{showModel ? 'הסתרה' : 'הצגה'}</button>}
          </div>
          {(wide || showModel) && <>
            <div className="chips wrap">{MODELS.map(m => <button key={m.id} className="chip" aria-pressed={model === m.id} onClick={() => setModel(m.id)}>{m.label}</button>)}</div>
            <div className="hx-views" role="group" aria-label="סוג התצוגה">
              {VIEWS3.map(([id, label, ico]) => <button key={id} className="press" aria-pressed={mview === id} onClick={() => setMview(id)}>{ico}{label}</button>)}
            </div>
            <Suspense fallback={<div className="hx-3d"><p className="small" style={{ padding: 16 }}>טוען את המודל...</p></div>}><ClauseModel spec={cur.spec} view={mview} /></Suspense>
            <h4 className="hx-mt">{cur.title}</h4>
            <ul className="hx-says">{cur.says.map(s => <li key={s}>{s}</li>)}</ul>
            <p className="small"><span className={'tag ' + cur.level}>{LEVEL_LABEL[cur.level]}</span> {cur.src}. המחשה ברעיון, לא תכנית עבודה. אפשר לסובב בגרירה.</p>
          </>}
        </aside>
      </div>
    </main>
  )
}
