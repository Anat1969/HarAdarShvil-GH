import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PLAN, LEVEL_LABEL } from '../lib/facts'
import { POINTS, GAPS, OMITTED, LETTER, VERDICT, OPENING, BOTTOM, POST, type Point } from '../lib/reply'
import { useLocal } from '../lib/route'
import { saveDoc, loadDoc } from '../lib/cloud'
import MicField from '../ui/MicField'
import { IcoCopy, IcoDown, IcoPrint, IcoEdit, IcoDoc } from '../icons'

/** Only what the resident changed is stored, so a point that was not touched keeps following the source text */
interface Edits { text: Record<string, { reply?: string; ask?: string }>; off: string[]; sign: string }
const EMPTY: Edits = { text: {}, off: [], sign: 'תושבות ותושבי הר אדר' }

const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
/** `**x**` is emphasis, a new line is a new paragraph */
const HL = 'background:#ffe96b;mso-highlight:yellow;font-weight:700;color:#000'
const rich = (t: string): ReactNode => t.split('\n').filter(l => l.trim()).map((l, i) => <p key={i}>{l.split(/(\*\*.+?\*\*|==.+?==)/g).map((s, j) => s.startsWith('**') ? <b key={j}>{s.slice(2, -2)}</b> : s.startsWith('==') ? <mark key={j}><b>{s.slice(2, -2)}</b></mark> : s)}</p>)
/** In the letter the marker is an inline style, so it survives Word and print */
const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/==(.+?)==/g, `<b style="${HL}">$1</b>`)
const richHtml = (t: string) => t.split('\n').filter(l => l.trim()).map(l => `<p>${inline(l)}</p>`).join('')
const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Reply() {
  const [e, setE] = useLocal<Edits>('haradar.reply2', EMPTY)
  const [view, setView] = useState<'points' | 'letter' | 'post'>('points')
  const [open, setOpen] = useState<Record<string, boolean>>({ [POINTS[0].id]: true })
  const [editing, setEditing] = useState('')
  const [showLetter, setShowLetter] = useState(false)
  const [saved, setSaved] = useState('')
  const [msg, setMsg] = useState('')
  const loaded = useRef(false)
  const paper = useRef<HTMLDivElement>(null)

  // cloud: load once, then save two seconds after the last change
  useEffect(() => {
    loadDoc<Edits>('reply2').then(r => { if (r && typeof r === 'object' && JSON.stringify(e) === JSON.stringify(EMPTY)) setE({ ...EMPTY, ...r }) }).catch(() => {}).finally(() => { loaded.current = true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!loaded.current || JSON.stringify(e) === JSON.stringify(EMPTY)) return
    const t = setTimeout(() => { saveDoc('reply2', e).then(() => setSaved('נשמר בענן ' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }))).catch(() => setSaved('נשמר במכשיר הזה בלבד')) }, 2000)
    return () => clearTimeout(t)
  }, [e])

  const replyOf = (p: Point) => e.text[p.id]?.reply ?? p.reply
  const askOf = (p: Point) => e.text[p.id]?.ask ?? p.ask
  const isEdited = (p: Point) => !!e.text[p.id] && (replyOf(p) !== p.reply || askOf(p) !== p.ask)
  const isOn = (p: Point) => !e.off.includes(p.id)
  const edit = (p: Point, k: 'reply' | 'ask', v: string) => setE(x => ({ ...x, text: { ...x.text, [p.id]: { ...x.text[p.id], [k]: v } } }))
  const restore = (p: Point) => setE(x => { const text = { ...x.text }; delete text[p.id]; return { ...x, text } })
  const flip = (p: Point) => setE(x => ({ ...x, off: x.off.includes(p.id) ? x.off.filter(i => i !== p.id) : [...x.off, p.id] }))
  const chosen = POINTS.filter(isOn)
  const nEdited = POINTS.filter(isEdited).length
  const allOpen = POINTS.every(p => open[p.id])
  const jump = (id: string) => { setView('points'); setOpen(o => ({ ...o, [id]: true })); setTimeout(() => document.getElementById('pt-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }

  const letterHtml = () => {
    let h = `<p>תאריך: ${today()}</p><p>לכבוד<br><b>אדריכלית ליאל רותם, מהנדסת המועצה</b><br>המועצה המקומית הר אדר</p><p>העתק: ראש המועצה וחברי המועצה</p>`
    h += `<h1>מענה למכתבך לתושבים בעניין תכנית ${PLAN.number}</h1>`
    h += `<p>${esc(OPENING)}</p>`
    chosen.forEach((p, i) => {
      h += `<h2><span style="${HL}">${i + 1}. ${esc(p.title)}</span></h2>`
      h += `<p class="cite">במכתב נכתב: "${esc(p.claim)}"</p>`
      h += richHtml(replyOf(p))
      h += `<p><b>המבוקש: ${inline(askOf(p))}</b></p>`
      h += `<p class="srcline">מקורות: ${esc(p.src.join('. '))}. רמת הידע: ${LEVEL_LABEL[p.level]}.</p>`
    })
    h += `<h2>סיכום</h2><p>${inline(BOTTOM)}</p><p>נודה על תשובה בכתב לכל אחת מהנקודות, ועל מפגש ציבורי פתוח לפני תום תקופת ההתנגדויות.</p>`
    h += `<div class="sig"><div>בכבוד רב,<br><b>${esc(e.sign.trim() || EMPTY.sign)}</b><br><br>חתימה: ____________________</div></div>`
    return h
  }
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2800) }
  const copy = async () => { try { await navigator.clipboard.writeText(paper.current?.innerText ?? ''); flash('הועתק') } catch { flash('ההעתקה נחסמה, אפשר לסמן ולהעתיק ידנית') } }
  // WhatsApp and Facebook take plain text: bold becomes *stars*, and the marker, which they cannot show, stays bold
  const postText = () => Array.from((paper.current ?? document.createElement('div')).querySelectorAll('p')).map(p => { const c = p.cloneNode(true) as HTMLElement; c.querySelectorAll('b').forEach(b => { b.textContent = '*' + (b.textContent ?? '').trim() + '*' }); return (c.textContent ?? '').trim() }).join('\n\n')
  const copyPost = async () => { try { await navigator.clipboard.writeText(postText()); flash('הועתק, מוכן להדבקה בוואטסאפ') } catch { flash('ההעתקה נחסמה, אפשר לסמן ולהעתיק ידנית') } }
  const word = () => {
    const body = `<html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{color:#3d3d39;font-family:David,'Times New Roman',serif;font-size:12.5pt;line-height:1.6;direction:rtl}b,h1,h2{color:#000}h1{font-size:16pt;text-align:center;text-decoration:underline}h2{font-size:13pt;margin-top:16pt}.cite{border-right:3pt solid #999;padding-right:8pt;color:#555;font-style:italic}.srcline{font-size:10pt;color:#666}.sig{margin-top:30pt}</style></head><body>${paper.current?.innerHTML ?? letterHtml()}</body></html>`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff', body], { type: 'application/msword' }))
    a.download = `${view === 'post' ? 'פוסט לתושבים' : 'מענה למכתב מהנדסת המועצה'} ${PLAN.number}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  return (
    <main className="page stack rise">
      <div className="noprint stack">
        <div>
          <div className="kicker">מענה למכתב מהנדסת המועצה · מטרת הדף: תשובה מקצועית לכל נקודה, מתוך מסמכי התוכנית</div>
          <h1>המכתב מתאר <mark>כוונות</mark>. ההוראות המחייבות קובעות דבר אחר</h1>
        </div>
        <div className="golden">
          <p className="lead">מהנדסת המועצה שלחה לתושבים מכתב שמסביר את התוכנית. בדקנו <b>כל טענה שבו מול ההוראות שהופקדו</b>. המטרות שבמכתב ראויות, אבל רובן <b>אינן כתובות בהוראות</b>, וחלקן סותרות אותן. כאן התשובה, נקודה מול נקודה, עם הסעיף והעמוד.</p>
          <div className="card stack" style={{ gap: 8 }}>
            <div className="row"><IcoDoc /><h3 className="grow">המסמך השמור: המכתב המקורי</h3></div>
            <p className="small">{LETTER.from}. {LETTER.what}.</p>
            <div className="row">
              <button className="press" aria-pressed={showLetter} onClick={() => setShowLetter(x => !x)}>{showLetter ? 'סגירת המכתב' : 'קריאת המכתב כאן'}</button>
              <a className="press" href={LETTER.pdf} target="_blank" rel="noopener"><IcoDown />PDF</a>
            </div>
          </div>
        </div>
        {showLetter && <div className="letter-scan">{LETTER.pages.map((s, i) => <img key={s} src={s} alt={`המכתב המקורי, עמוד ${i + 1}`} loading="lazy" />)}</div>}

        {view === 'points' && <div className="stats">
          {GAPS.map(g => (
            <div className="stat" key={g.t}>
              <span className="v">{g.v}</span><span className="u">{g.u}</span>
              <div className="t">{g.t}</div>
              <div className="s">במכתב: {g.said}. <span className={'tag ' + g.level}>{LEVEL_LABEL[g.level]}</span> <span className="small">{g.src}</span></div>
            </div>
          ))}
        </div>}

        <div className="row">
          <div className="chips" role="tablist" aria-label="תצוגה">
            <button className="chip" aria-pressed={view === 'points'} onClick={() => setView('points')}>נקודה מול נקודה</button>
            <button className="chip" aria-pressed={view === 'letter'} onClick={() => setView('letter')}>מכתב מוכן לשליחה</button>
            <button className="chip" aria-pressed={view === 'post'} onClick={() => setView('post')}>פוסט לתושבים</button>
          </div>
          <span className="small grow">{chosen.length} מתוך {POINTS.length} נקודות במכתב המלא{nEdited > 0 && <>, {nEdited} נערכו</>}</span>
          <span className="saved">{saved}</span>
          {view === 'points' && <button className="press" onClick={() => setOpen(allOpen ? {} : Object.fromEntries(POINTS.map(p => [p.id, true])))}>{allOpen ? 'סגירת הכול' : 'פתיחת הכול'}</button>}
        </div>
        {view === 'points' && <div className="legend">
          <span><i className="vd contra" />סותר את ההוראות</span><span><i className="vd unanchored" />לא מעוגן בהוראות</span><span><i className="vd partial" />תמונה חלקית</span><span><i className="vd agree" />מוסכם, בתנאים</span>
        </div>}
      </div>

      {view === 'points' && <>
        <div className="pts noprint">
          {POINTS.map((p, i) => {
            const isOpen = !!open[p.id], ed = editing === p.id
            return (
              <section className="pt" id={'pt-' + p.id} key={p.id} data-v={p.verdict} data-on={isOn(p)}>
                <button className="pt-head" aria-expanded={isOpen} onClick={() => setOpen(o => ({ ...o, [p.id]: !o[p.id] }))}>
                  <span className="n num">{i + 1}</span>
                  <span className="h">{p.title}</span>
                  {isEdited(p) && <span className="tag edited">נערך</span>}
                  <span className={'tag vd ' + p.verdict}>{VERDICT[p.verdict]}</span>
                </button>
                {isOpen && <div className="pt-body">
                  <div className="said">
                    <div className="lab">המכתב אומר</div>
                    <blockquote>{p.claim}</blockquote>
                  </div>
                  <div className="ans">
                    <div className="lab">המענה שלנו <span className={'tag ' + p.level}>{LEVEL_LABEL[p.level]}</span></div>
                    {ed ? <div className="stack" style={{ gap: 8 }}>
                      <MicField id={'r-' + p.id} rows={12} value={replyOf(p)} onChange={v => edit(p, 'reply', v)} />
                      <label className="lab" htmlFor={'a-' + p.id}>המבוקש</label>
                      <MicField id={'a-' + p.id} rows={3} value={askOf(p)} onChange={v => edit(p, 'ask', v)} />
                      <p className="small">שורה חדשה היא פסקה חדשה. מילים בין שתי <span className="num">**כוכביות**</span> מודגשות, ומילים בין <span className="num">==שני שוויונים==</span> מסומנות במרקר צהוב. השינוי נשמר מעצמו.</p>
                    </div> : <>
                      <div className="txt">{rich(replyOf(p))}</div>
                      <div className="note green"><b>המבוקש:</b> {rich(askOf(p))}</div>
                    </>}
                    <ul className="srcs">{p.src.map(s => <li key={s}>{s}</li>)}</ul>
                    <div className="row">
                      <button className="press" aria-pressed={ed} onClick={() => setEditing(ed ? '' : p.id)}><IcoEdit />{ed ? 'סיום עריכה' : 'עריכה'}</button>
                      {isEdited(p) && <button className="press" onClick={() => restore(p)}>שחזור הנוסח המקורי</button>}
                      <label className="incl"><input type="checkbox" checked={isOn(p)} onChange={() => flip(p)} />כלול במכתב</label>
                    </div>
                  </div>
                </div>}
              </section>
            )
          })}
        </div>

        <div className="golden noprint">
          <div className="card stack">
            <h2>מה המכתב לא מזכיר</h2>
            <p className="small">שישה נתונים שכתובים במסמכי התוכנית ואינם במכתב. כל אחד מהם מוצג במלואו בדף אחר באפליקציה.</p>
            <table className="t"><tbody>{OMITTED.map(o => <tr key={o.t} style={{ cursor: 'default' }}><td><b>{o.t}</b></td><td className="small">{o.src}</td><td><a className="chip" href={o.href}>{o.page}</a></td></tr>)}</tbody></table>
          </div>
          <div className="card stack">
            <h2>השורה התחתונה</h2>
            {rich(BOTTOM)}
            <div className="note">מכתב אינו מחייב איש. <b>ההוראות מחייבות.</b> כל הבטחה שבמכתב צריכה לקבל סעיף.</div>
            <div className="row"><button className="press primary" onClick={() => { setView('letter'); window.scrollTo(0, 0) }}>למכתב המוכן לשליחה</button><a className="press" href="#/objection">לכתב ההתנגדות</a></div>
          </div>
        </div>
      </>}

      {view === 'letter' && <div className="work">
        <div className="steps stack">
          <div className="card stack">
            <h3>המכתב נבנה מהנקודות</h3>
            <p className="small">כל נקודה מסומנת נכנסת למכתב בנוסח שערכתם. לחיצה על נקודה מחזירה אליה לעריכה.</p>
            <div className="stack" style={{ gap: 6 }}>
              {POINTS.map((p, i) => (
                <label className="arg" key={p.id} data-on={isOn(p)}>
                  <input type="checkbox" checked={isOn(p)} onChange={() => flip(p)} />
                  <span className="h">{i + 1}. {p.title}</span>
                  <span className="d"><button className="linkbtn" onClick={ev => { ev.preventDefault(); jump(p.id) }}>לעריכת הנקודה</button>{isEdited(p) && ' · נערך'}</span>
                </label>
              ))}
            </div>
            <div><label className="lab" htmlFor="sign">חתימה בשם</label><input id="sign" className="field" value={e.sign} onChange={ev => setE(x => ({ ...x, sign: ev.target.value }))} /></div>
          </div>
        </div>
        <div className="stack">
          <div className="row noprint">
            <button className="press" onClick={copy}><IcoCopy />העתקה</button>
            <button className="press" onClick={word}><IcoDown />Word</button>
            <button className="press primary" onClick={() => window.print()} title="הדפסה או שמירה כ-PDF"><IcoPrint />PDF</button>
            <span className="small">{msg}</span>
          </div>
          <div className="paper reply-paper" ref={paper} contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={{ __html: letterHtml() }} />
          <p className="small noprint">אפשר לערוך את המכתב גם ישירות כאן. שינוי בנקודות בונה אותו מחדש, ולכן <b>עורכים כאן ביד רק בסוף</b>.</p>
        </div>
      </div>}
      {view === 'post' && <div className="golden rev">
        <div className="card stack noprint">
          <h3>גרסה קצרה לקבוצות התושבים</h3>
          <p className="small">שבע נקודות בשפה פשוטה, כל אחת עם נושא. בוואטסאפ ההדגשות נשארות מודגשות. מרקר צהוב קיים רק כאן, ב-Word ובהדפסה.</p>
          <div className="row">
            <button className="press primary" onClick={copyPost}><IcoCopy />העתקה לוואטסאפ</button>
            <button className="press" onClick={word}><IcoDown />Word</button>
            <button className="press" onClick={() => window.print()}><IcoPrint />PDF</button>
          </div>
          <span className="small">{msg}</span>
          <p className="small">אפשר לערוך את הפוסט ישירות בדף שמשמאל לפני ההעתקה.</p>
        </div>
        <div className="paper reply-paper post-paper" ref={paper} contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={{ __html: richHtml(POST) }} />
      </div>}
    </main>
  )
}
