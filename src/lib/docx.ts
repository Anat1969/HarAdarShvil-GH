/** A real Word file (.docx) from the HTML of a document, so that it opens on a phone, in Google Docs and in Word, and can be edited there.
 *  The earlier download was an HTML page under the name .doc: Word on a desktop opened it, and phones did not.
 *  Only what the documents of the app use is read: headings, paragraphs, bold, underline, line breaks, small grey notes, the yellow marker and tables.
 *  Everything is written right to left. */
import { zipSync, strToU8 } from 'fflate'

export interface DocxStyle { font?: string; size?: number }
interface Run { t: string; b?: boolean; u?: boolean; small?: boolean; grey?: boolean; mark?: boolean; br?: boolean }
interface Fmt { b?: boolean; u?: boolean; small?: boolean; grey?: boolean; mark?: boolean }
const x = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const BLOCK = new Set(['P', 'H1', 'H2', 'H3', 'DIV', 'LI', 'TABLE', 'UL', 'OL', 'BLOCKQUOTE'])
const css = (e: Element, k: string) => new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]+)`, 'i').exec(e.getAttribute('style') ?? '')?.[1]?.trim() ?? ''

function runs(node: Node, f: Fmt, out: Run[]) {
  node.childNodes.forEach(c => {
    if (c.nodeType === 3) { const t = (c.textContent ?? '').replace(/\s+/g, ' '); if (t) out.push({ t, ...f }); return }
    if (c.nodeType !== 1) return
    const e = c as Element, tag = e.tagName
    if (tag === 'BR') { out.push({ t: '', br: true }); return }
    const g: Fmt = { ...f }
    if (tag === 'B' || tag === 'STRONG' || /^(700|bold)$/.test(css(e, 'font-weight'))) g.b = true
    if (tag === 'U' || css(e, 'text-decoration').includes('underline')) g.u = true
    if (/\.\d+em|^\d{1,2}px$/.test(css(e, 'font-size')) && parseFloat(css(e, 'font-size')) < 1) g.small = true
    if (/#666|#777|#888/.test(css(e, 'color'))) g.grey = true
    if (css(e, 'background') || tag === 'MARK' || e.classList.contains('todo')) g.mark = true
    runs(e, g, out)
  })
}
const LATIN = /[A-Za-z][A-Za-z0-9 ,.()'&:;\/-]*[A-Za-z0-9)]|[A-Za-z]/g
function runXml(r: Run, st: Required<DocxStyle>, base: number): string {
  if (r.br) return '<w:r><w:br/></w:r>'
  const size = Math.round((r.small ? base * 0.86 : base) * 2)
  const pr = (rtl: boolean) => `<w:rPr><w:rFonts w:ascii="${x(st.font)}" w:hAnsi="${x(st.font)}" w:cs="${x(st.font)}"/>${r.b ? '<w:b/><w:bCs/>' : ''}${r.u ? '<w:u w:val="single"/>' : ''}${r.grey ? '<w:color w:val="666666"/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${r.mark ? '<w:highlight w:val="yellow"/>' : ''}${rtl ? '<w:rtl/>' : ''}</w:rPr>`
  // Latin words (names of journals, addresses of sites) are written as left-to-right runs, so that their letters keep their order inside a Hebrew line
  const parts: { t: string; rtl: boolean }[] = []
  let at = 0
  for (const m of r.t.matchAll(LATIN)) { if (m.index! > at) parts.push({ t: r.t.slice(at, m.index), rtl: true }); parts.push({ t: m[0], rtl: false }); at = m.index! + m[0].length }
  if (at < r.t.length) parts.push({ t: r.t.slice(at), rtl: true })
  return parts.map(q => `<w:r>${pr(q.rtl)}<w:t xml:space="preserve">${x(q.t)}</w:t></w:r>`).join('')
}
function para(e: Element, st: Required<DocxStyle>, f: Fmt = {}, inCell = false): string {
  const tag = e.tagName, rs: Run[] = []
  const head = tag === 'H1' || tag === 'H2' || tag === 'H3'
  runs(e, { ...f, ...(head ? { b: true, u: css(e, 'text-decoration') ? css(e, 'text-decoration').includes('underline') : true } : {}) }, rs)
  while (rs.length && !rs[0].br && !rs[0].t.trim()) rs.shift()
  while (rs.length && !rs[rs.length - 1].br && !rs[rs.length - 1].t.trim()) rs.pop()
  if (!rs.length) return ''
  rs[0].t = rs[0].t.replace(/^\s+/, ''); rs[rs.length - 1].t = rs[rs.length - 1].t.replace(/\s+$/, '')
  const align = css(e, 'text-align') || (tag === 'H1' ? 'center' : '')
  // in a right-to-left paragraph Word reads "left" as the leading edge, which is the right one: "right" puts the text at the left of the page
  const jc = align === 'center' ? '<w:jc w:val="center"/>' : align === 'left' ? '<w:jc w:val="right"/>' : ''
  const base = tag === 'H1' ? st.size + 3.5 : tag === 'H2' || tag === 'H3' ? st.size + 1 : inCell ? st.size - 1.5 : st.size
  const indent = css(e, 'margin-inline-start') || e.classList.contains('cite') ? '<w:ind w:start="360"/>' : ''
  const space = head ? `<w:spacing w:before="${tag === 'H1' ? 240 : 200}" w:after="80"/><w:keepNext/>` : inCell ? '<w:spacing w:after="0"/>' : `<w:spacing w:before="${css(e, 'margin-top') ? 160 : 0}" w:after="120" w:line="320" w:lineRule="auto"/>`
  return `<w:p><w:pPr><w:bidi/>${space}${indent}${jc}</w:pPr>${rs.map(r => runXml(r, st, base)).join('')}</w:p>`
}
function table(e: Element, st: Required<DocxStyle>): string {
  const rows = [...e.querySelectorAll('tr')], cols = Math.max(1, ...rows.map(r => [...r.children].reduce((t, c) => t + (Number(c.getAttribute('colspan')) || 1), 0)))
  const first = rows[0] ? [...rows[0].children] : [], W = 9000
  // the widths of the first row, where it gives them in per cent; the rest of the width is shared by the other columns
  const given = first.map(c => parseFloat(css(c, 'width')) || 0), left = Math.max(10, 100 - given.reduce((t, v) => t + v, 0)), free = given.filter(v => !v).length || 1
  const w = Array.from({ length: cols }, (_, i) => Math.round((W * (given[i] || left / free)) / 100))
  const edge = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="666666"/>`
  const body = rows.map(r => `<w:tr>${(() => { let at = 0; return [...r.children].map(c => {
    const span = Number(c.getAttribute('colspan')) || 1, width = w.slice(at, at + span).reduce((t, v) => t + v, 0); at += span
    const fmt: Fmt = c.tagName === 'TH' ? { b: true } : {}
    const inner = blocks(c, st, fmt, true) || '<w:p><w:pPr><w:bidi/></w:pPr></w:p>'
    return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${c.tagName === 'TH' ? '<w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/>' : ''}</w:tcPr>${inner}</w:tc>`
  }).join('') })()}</w:tr>`).join('')
  return `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${W}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${body}</w:tbl><w:p><w:pPr><w:bidi/><w:spacing w:after="60"/></w:pPr></w:p>`
}
/** the blocks of an element, in order. Text that stands between blocks becomes a paragraph of its own. */
function blocks(e: Element, st: Required<DocxStyle>, f: Fmt = {}, inCell = false): string {
  if (![...e.children].some(c => BLOCK.has(c.tagName))) return para(e, st, f, inCell)
  let out = '', loose: Node[] = []
  const flush = () => { if (!loose.length) return; const d = e.ownerDocument.createElement('p'); loose.forEach(n => d.appendChild(n.cloneNode(true))); out += para(d, st, f, inCell); loose = [] }
  e.childNodes.forEach(c => {
    if (c.nodeType === 1 && BLOCK.has((c as Element).tagName)) {
      flush(); const el = c as Element
      out += el.tagName === 'TABLE' ? table(el, st) : ['DIV', 'UL', 'OL', 'BLOCKQUOTE', 'LI'].includes(el.tagName) ? blocks(el, st, f, inCell) : para(el, st, f, inCell)
    } else loose.push(c)
  })
  flush()
  return out
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
/** the bytes of a .docx that holds this HTML */
export function docx(html: string, style: DocxStyle = {}): Uint8Array {
  const st = { font: style.font ?? 'David', size: style.size ?? 12 }
  const dom = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html')
  const body = blocks(dom.getElementById('root')!, st)
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1300" w:bottom="1300" w:left="1300" w:header="708" w:footer="708" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${x(st.font)}" w:hAnsi="${x(st.font)}" w:cs="${x(st.font)}"/><w:sz w:val="${st.size * 2}"/><w:szCs w:val="${st.size * 2}"/><w:lang w:val="he-IL" w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/_rels/document.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    'word/document.xml': strToU8(doc), 'word/styles.xml': strToU8(styles),
  })
}
/** hand the file to the browser for download */
export function saveDocx(html: string, name: string, style?: DocxStyle) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([docx(html, style) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  a.download = name.endsWith('.docx') ? name : `${name}.docx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
