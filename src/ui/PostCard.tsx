import { useEffect, useRef, useState } from 'react'
import { IcoDown } from '../icons'

export interface PostData { kicker: string; lines: string[]; sub: string; stats: { v: string; l: string; tag: string }[]; reasons: string[]; cta: string; cta2: string; link: string }
type Item = { t: 'rect'; x: number; y: number; w: number; h: number; fill: string } | { t: 'text'; x: number; y: number; s: number; w: number; fill: string; text: string; al: 'c' | 'r'; ltr?: boolean }

const W = 1080, FONT = '"IBM Plex Sans Hebrew", "Heebo", Arial, sans-serif'
const C = { bg: '#f7f6f1', ink: '#1c1c1a', soft: '#3d3d39', acc: '#7a1f2b', yel: '#ffe96b', tile: '#ffffff' }

/** One layout list, drawn twice: on a canvas for the PNG, and as SVG text for editing in Canva, Figma or Illustrator */
function layout(d: PostData, m: CanvasRenderingContext2D): { items: Item[]; H: number } {
  const meas = (t: string, s: number, w: number) => { m.font = `${w} ${s}px ${FONT}`; return m.measureText(t).width }
  const wrap = (t: string, s: number, w: number, max: number, maxLines: number) => {
    const out: string[] = []; let cur = ''
    for (const word of t.split(' ')) { const n = cur ? cur + ' ' + word : word; if (meas(n, s, w) > max && cur) { out.push(cur); cur = word } else cur = n }
    if (cur) out.push(cur)
    if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/[ ,.:;]*$/, '') + '...' }
    return out
  }
  const it: Item[] = []
  const rect = (x: number, y: number, w: number, h: number, fill: string) => it.push({ t: 'rect', x, y, w, h, fill })
  const text = (x: number, y: number, s: number, w: number, fill: string, tx: string, al: 'c' | 'r' = 'c', ltr = false) => it.push({ t: 'text', x, y, s, w, fill, text: tx, al, ltr })
  rect(0, 0, W, 110, C.acc); text(W / 2, 68, 32, 500, '#fff', d.kicker)
  let y = 120
  d.lines.forEach((ln, i) => {
    y += 112
    if (i === d.lines.length - 1) { const w = meas(ln, 96, 600) + 40; rect((W - w) / 2, y - 86, w, 112, C.yel) }
    text(W / 2, y, 96, 600, C.ink, ln)
  })
  y += 62; wrap(d.sub, 32, 400, 900, 2).forEach(l => { text(W / 2, y, 32, 400, C.soft, l); y += 44 })
  y += 20
  const tw = 480, th = 200, gx = 40, x0 = (W - 2 * tw - gx) / 2
  d.stats.forEach((s, i) => {
    const x = x0 + (1 - (i % 2)) * (tw + gx), ty = y + Math.floor(i / 2) * (th + 24)
    rect(x, ty, tw, th, C.tile); rect(x + tw - 8, ty, 8, th, C.acc)
    text(x + tw / 2, ty + 84, 82, 600, C.acc, s.v)
    wrap(s.l, 27, 400, tw - 50, 2).forEach((l, k) => text(x + tw / 2, ty + 128 + k * 34, 27, 400, C.ink, l))
    text(x + tw - 34, ty + th - 12, 22, 500, C.soft, s.tag, 'r')
  })
  y += Math.ceil(d.stats.length / 2) * (th + 24) + 36
  text(W - 45, y, 44, 600, C.acc, 'למה מתנגדים', 'r'); y += 30
  d.reasons.forEach((r, i) => {
    const ls = wrap(`${i + 1}. ${r}`, 31, 500, 960, 2); y += 18
    ls.forEach(l => { y += 42; text(W - 45, y, 31, 500, C.ink, l, 'r') })
  })
  y += 50
  rect(0, y, W, 270, C.yel)
  text(W / 2, y + 86, 56, 700, C.ink, d.cta)
  text(W / 2, y + 150, 33, 500, C.ink, d.cta2)
  text(W / 2, y + 214, 32, 600, C.acc, d.link, 'c', true)
  return { items: it, H: y + 270 }
}

export default function PostCard({ data }: { data: PostData }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const lay = useRef<{ items: Item[]; H: number } | null>(null)
  const [ready, setReady] = useState(0)
  const key = JSON.stringify(data)
  useEffect(() => {
    let live = true
    ;(async () => {
      try { await Promise.all([document.fonts.load(`600 40px "IBM Plex Sans Hebrew"`), document.fonts.load(`400 30px "IBM Plex Sans Hebrew"`), document.fonts.load(`500 30px "IBM Plex Sans Hebrew"`)]) } catch { /* fallback font */ }
      if (!live || !cv.current) return
      const c = cv.current, x = c.getContext('2d')!
      const L = layout(data, x); lay.current = L
      c.width = W; c.height = L.H
      x.fillStyle = C.bg; x.fillRect(0, 0, W, L.H)
      for (const i of L.items) {
        if (i.t === 'rect') { x.fillStyle = i.fill; x.fillRect(i.x, i.y, i.w, i.h); continue }
        x.font = `${i.s > 80 ? 600 : 500} ${i.s}px ${FONT}`; x.fillStyle = i.fill; x.direction = i.ltr ? 'ltr' : 'rtl'; x.textAlign = i.al === 'c' ? 'center' : 'right'
        x.fillText(i.text, i.x, i.y)
      }
      setReady(n => n + 1)
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const save = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
  const png = () => cv.current?.toBlob(b => b && save(b, 'פוסט-התנגדות-214-3-30.png'), 'image/png')
  const svg = () => {
    const L = lay.current; if (!L) return
    const e = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    const body = L.items.map(i => i.t === 'rect' ? `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="${i.fill}"/>`
      : `<text x="${i.x}" y="${i.y}" font-size="${i.s}" font-weight="${i.s > 80 ? 600 : 500}" fill="${i.fill}" text-anchor="${i.al === 'c' ? 'middle' : 'start'}" direction="${i.ltr ? 'ltr' : 'rtl'}" unicode-bidi="plaintext">${e(i.text)}</text>`).join('\n')
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${L.H}" viewBox="0 0 ${W} ${L.H}" font-family="'IBM Plex Sans Hebrew', Heebo, Arial, sans-serif"><rect width="100%" height="100%" fill="${C.bg}"/>\n${body}\n</svg>`
    save(new Blob([s], { type: 'image/svg+xml' }), 'פוסט-התנגדות-214-3-30.svg')
  }
  void ready
  return (
    <div className="card stack">
      <div className="row"><h3 className="grow">הפוסט כתמונה לשיתוף</h3><button className="press primary" onClick={png}><IcoDown />PNG</button><button className="press" onClick={svg} title="קובץ וקטורי לעריכה בקנבה, פיגמה או אילוסטרייטור"><IcoDown />SVG לעריכה</button></div>
      <canvas ref={cv} style={{ width: 'auto', maxWidth: '100%', maxHeight: 'min(68vh, 620px)', objectFit: 'contain', boxShadow: 'var(--shadow2)', alignSelf: 'center' }} aria-label="הפוסט כתמונה" />
      <p className="small">תמונה אחת לשיתוף בקבוצות ובוואטסאפ. כל מספר בה נלקח מהדפים באפליקציה, ורמת הידע שלו רשומה בפינת הלוח. לעריכה בקנבה אפשר להוריד SVG.</p>
    </div>
  )
}
