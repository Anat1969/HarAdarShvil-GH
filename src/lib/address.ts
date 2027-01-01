/** The address of an existing house: street and house number.
 *  The street is the nearest named street on the map (OpenStreetMap), so it is a READING: a corner house may belong to the other street.
 *  House numbers: src/data/addresses.json holds the numbers that Google Maps places inside a house footprint, or within 7 m of it when no other house is near (searched 23.12.2026,
 *  street by street; a number whose point fell outside a footprint, or on a point shared by several numbers, was dropped as an
 *  interpolation). Two numbers on one footprint are a two-family house ("18-20"). This is a READING, and the resident can correct it.
 *  A house with no such match shows no number: numbers are never guessed.
 *  The two sides of מבוא הבוסתן and the houses at the northern tip were then set from the council's map of the village (har-adar.muni.il/306, read 23.12.2026):
 *  the ten odd numbers (19 to 1) were matched in order to the ten footprints along the blue line. The positions of all other labels on the map were then
 *  projected onto the site grid by a similarity fitted to those ten pairs (0.40 m per pixel, residual 1 to 8 m), and each label took the nearest footprint.
 *  Two labels on one footprint are a two-family house. מבוא הבוסתן 2 is on the map but has no footprint in the mapping, so it has no row.
 *  The record of a house may also carry what a resident typed about it (family, owner, areas, exposures): that part is private, never in the bundle. */
import { useSyncExternalStore } from 'react'
import baked from '../data/addresses.json'
import { site, type Pt } from './site'
import { saveDoc, loadDoc, groupKey, phoneOf, dropGroup, leavePhone, resLoad, resSet } from './cloud'

export interface Addr { street?: string; no?: string; family?: string; owner?: string; phone?: string; plot?: string; built?: string; flat?: string; air?: string; note?: string }
export const RES_FIELDS = ['family', 'owner', 'phone', 'plot', 'built', 'flat', 'air', 'note'] as const
type Book = Record<string, Addr>
const BAKED = baked as Book

const dSeg = (p: Pt, a: Pt, b: Pt) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }
const NAMED = site.roads.filter(r => r.name && r.kind !== 'service' && r.p.length > 1 && !r.name.startsWith('כיכר'))
export const STREETS = [...new Set(NAMED.map(r => r.name!))].sort((a, b) => a.localeCompare(b, 'he'))
const STREET = new Map(site.neighbours.map(n => {
  let best = '', d = 1e9
  for (const r of NAMED) for (let i = 0; i < r.p.length - 1; i++) { const x = dSeg(n.c, r.p[i], r.p[i + 1]); if (x < d) { d = x; best = r.name! } }
  return [n.id, best]
}))

/* ---- two-family houses: two addresses on one footprint, with a shared wall ----
 * A number written as a pair ("63-65", "59ג-ד") makes the house two units, each with its own key (<id>-1, <id>-2), its own address,
 * its own row in the tables and its own label on the maps. The shared wall runs ALONG the building, down its long axis (the resident's
 * correction), so the two homes lie side by side across it. Which side is which is a READING: the side that faces the neighbour with the
 * higher number on the same street gets the higher number. */
export const splitNo = (no: string): string[] => {
  const m = /^(\d+)([א-ת]?)\s*-\s*(\d*)([א-ת]?)$/.exec((no ?? '').trim())
  return m && (m[3] || m[4]) ? [m[1] + m[2], (m[3] || m[1]) + m[4]] : [no ?? '']
}
const baseOf = (id: string) => id.split('-')[0]
/** the address a key has before anyone typed anything about that key itself */
function defOf(id: string, b: Book): { street: string; no: string } {
  const base = baseOf(id), u = id.includes('-') ? +id.split('-')[1] : 0
  const a0 = { ...BAKED[base], ...(u ? b[base] : {}) }
  const street = a0.street || STREET.get(base) || ''
  return { street, no: u ? splitNo(a0.no ?? '')[u - 1] ?? '' : BAKED[base]?.no ?? '' }
}
/** the keys of the units of a house: one, or two for a two-family house */
export function unitsOf(id: string, b: Book = view): string[] {
  const a0 = { ...BAKED[id], ...b[id] }
  return splitNo(a0.no ?? '').length === 2 ? [id + '-1', id + '-2'] : [id]
}
const NB = new Map(site.neighbours.map(n => [n.id, n]))
const num1 = (s: string) => { const m = /\d+/.exec(s); return m ? +m[0] : NaN }
/** where each unit of a house sits: a point for its label, and the line of the shared wall */
export function unitLayout(id: string, b: Book = view): { units: { key: string; c: Pt }[]; wall: [Pt, Pt] | null } {
  const n = NB.get(id), keys = unitsOf(id, b)
  if (!n || keys.length < 2) return { units: [{ key: id, c: n ? n.c : [0, 0] }], wall: null }
  // the long axis of the footprint: the direction of its longest spread
  let sxx = 0, sxy = 0, syy = 0
  for (const q of n.p) { const dx = q[0] - n.c[0], dy = q[1] - n.c[1]; sxx += dx * dx; sxy += dx * dy; syy += dy * dy }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(th), ay = Math.sin(th)
  // the extent of the footprint along the axis and across it
  let l0 = 1e9, l1 = -1e9, w0 = 1e9, w1 = -1e9
  for (const q of n.p) { const dx = q[0] - n.c[0], dy = q[1] - n.c[1], u = dx * ax + dy * ay, v = -dx * ay + dy * ax; l0 = Math.min(l0, u); l1 = Math.max(l1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v) }
  const wm = (w0 + w1) / 2, lm = (l0 + l1) / 2, W = (w1 - w0) / 2, L = (l1 - l0) / 2
  const pt = (u: number, v: number): Pt => [n.c[0] + ax * u - ay * v, n.c[1] + ay * u + ax * v]
  // the neighbour on the same street with the nearest different number says which way the numbers rise
  const me = addressOf(keys[1], b), mine = num1(me.no)
  let sign = 1, bd = 70
  for (const o of site.neighbours) {
    if (o.id === id || o.public) continue
    const a = addressOf(o.id, b), v = num1(a.no)
    if (a.street !== me.street || !isFinite(v) || !isFinite(mine) || v === mine) continue
    const d = Math.hypot(o.c[0] - n.c[0], o.c[1] - n.c[1])
    if (d < bd) { bd = d; const across = -(o.c[0] - n.c[0]) * ay + (o.c[1] - n.c[1]) * ax; sign = (v > mine ? 1 : -1) * (across >= 0 ? 1 : -1) }
  }
  // the wall runs along the long axis, in the middle of the width; each home sits to one side of it.
  // The two labels are staggered along the wall so that they do not cover each other on a narrow building.
  // the wall ends where its line leaves the outline of the building
  let c0 = 1e9, c1 = -1e9
  const uv = n.p.map(q => { const dx = q[0] - n.c[0], dy = q[1] - n.c[1]; return [dx * ax + dy * ay, -dx * ay + dy * ax] })
  for (let i = 0; i < uv.length; i++) { const a = uv[i], b = uv[(i + 1) % uv.length]; if ((a[1] - wm) * (b[1] - wm) > 0 || a[1] === b[1]) continue; const u = a[0] + ((wm - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); c0 = Math.min(c0, u); c1 = Math.max(c1, u) }
  if (c0 > c1) { c0 = l0; c1 = l1 }
  const at = (k: number): Pt => pt(lm + L * 0.34 * k, wm + W * 0.5 * k)
  return { units: [{ key: keys[0], c: at(-sign) }, { key: keys[1], c: at(sign) }], wall: [pt(c0, wm), pt(c1, wm)] }
}

/* ---- what the resident typed: kept on the device, and in the cloud under the device's private key ---- */
let book: Book = {}
try { book = JSON.parse(localStorage.getItem('haradar.addr') ?? '{}') } catch { /* ignore */ }
const subs = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
/** the shared list: what everyone with the private link typed. It lies over the device's own book. */
let shared: Book = {}
const pending: Record<string, Record<string, string>> = {}
let view: Book = book
const emit = () => {
  view = { ...book }
  for (const id of Object.keys(shared)) view[id] = { ...view[id], ...shared[id] }
  subs.forEach(f => f())
}
const patchInto = (b: Book, id: string, p: Record<string, string>) => {
  const cur = { ...b[id] } as Record<string, string>
  for (const [k, v] of Object.entries(p)) { if (v) cur[k] = v; else delete cur[k] }
  if (Object.keys(cur).length) b[id] = cur; else delete b[id]
}
/** the device reads the list from the cloud: all of it with the key, or its own home with a phone number */
export const isShared = () => !!groupKey() || !!phoneOf()
/** the holder of the key sees and edits every home */
export const isAdmin = () => !!groupKey()
/** the private details of a home are shown to the holder of the key, and to the resident who entered with the phone number of that home */
export const isMine = (key: string) => isAdmin() || (!!phoneOf() && !!shared[key])
let lastSync = 0
export const sharedSyncedAt = () => lastSync
function pull() {
  resLoad<Book>().then(r => {
    // a phone number whose code was replaced opens nothing: the device goes back to the way in
    if (!isAdmin() && phoneOf() && (!r || typeof r !== 'object' || !Object.keys(r).length)) { leavePhone(); return }
    if (!r || typeof r !== 'object') return
    if (isAdmin() && !Object.keys(r).length && !Object.keys(pending).length) { dropGroup(); return }
    shared = r; for (const id of Object.keys(pending)) patchInto(shared, id, pending[id])
    lastSync = Date.now(); emit()
    // what was typed on this device before it joined the list is added to it once, and never over what someone else wrote
    if (isAdmin() && !localStorage.getItem('haradar.group.merged')) {
      try { localStorage.setItem('haradar.group.merged', '1') } catch { /* ignore */ }
      for (const id of Object.keys(book)) {
        const p: Record<string, string> = {}
        for (const [k, v] of Object.entries(book[id])) if (v && !(shared[id] as Record<string, string> | undefined)?.[k]) p[k] = String(v)
        if (Object.keys(p).length) { pending[id] = { ...pending[id], ...p }; patchInto(shared, id, p); flush(id, 300) }
      }
      emit()
    }
  }).catch(() => {})
}
/** read the shared list now, without waiting for the next round */
export const refreshShared = () => { if (isShared()) pull() }
/** how many addresses of the shared list hold something that a person typed */
export const sharedCount = () => Object.values(shared).filter(a => RES_FIELDS.some(k => a[k])).length
const flushT: Record<string, ReturnType<typeof setTimeout>> = {}
/** send what was typed about one house; a failed send is kept and tried again */
function flush(id: string, wait: number) {
  clearTimeout(flushT[id])
  flushT[id] = setTimeout(() => {
    const send = pending[id]; if (!send) return
    delete pending[id]
    resSet(id, send).catch(() => { pending[id] = { ...send, ...pending[id] }; flush(id, 6000) })
  }, wait)
}
if (isShared()) {
  pull(); setInterval(() => { if (document.visibilityState === 'visible') pull() }, 20000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull() })
}
loadDoc<Book>('addresses').then(r => { if (r && typeof r === 'object' && !Object.keys(book).length) { book = r; emit() } }).catch(() => {})
export function setAddr(id: string, a: Addr) {
  // with a phone number only the resident's own home is written to the cloud; anything else stays on the device
  if (isAdmin() || (isShared() && shared[id])) {
    const p: Record<string, string> = {}
    for (const [k, v0] of Object.entries(a)) {
      let v = (v0 ?? '').toString()
      const d = defOf(id, view)
      if (k === 'no' && v === d.no) v = ''
      if (k === 'street' && v === d.street) v = ''
      p[k] = v
    }
    pending[id] = { ...pending[id], ...p }; patchInto(shared, id, p); emit()
    flush(id, 700)
    return
  }
  const cur: Addr = { ...book[id], ...a }
  const d0 = defOf(id, view)
  if (!cur.no || cur.no === d0.no) delete cur.no
  for (const k of RES_FIELDS) if (!cur[k]) delete cur[k]
  if (!cur.street || cur.street === d0.street) delete cur.street
  if (Object.keys(cur).length) book[id] = cur; else delete book[id]
  try { localStorage.setItem('haradar.addr', JSON.stringify(book)) } catch { /* ignore */ }
  emit(); clearTimeout(timer); timer = setTimeout(() => { saveDoc('addresses', book).catch(() => {}) }, 900)
}
export function addressOf(id: string, b: Book = view): { street: string; no: string; text: string; known: boolean } {
  const d = defOf(id, b), o = b[id] ?? {}
  const street = o.street || d.street
  let no = o.no ?? d.no
  // a two-family house, asked about as one building: both numbers, as its units now read
  if (!id.includes('-')) { const parts = splitNo(no); if (parts.length === 2) no = parts.map((p, i) => b[`${id}-${i + 1}`]?.no ?? p).join('-') }
  return { street, no, text: no ? `${street} ${no}` : street, known: !!no }
}
/** re-renders the caller whenever an address is typed anywhere on the page */
export function useAddresses(): Book { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => view) }
/** what the resident typed about a house, beyond its address */
export const residentOf = (id: string, b: Book = view): Addr => b[id] ?? {}
export const typedBook = () => view
export const typedCount = () => Object.values(book).filter(a => a.no).length
/** the name, the address and the details that the letters of one home carry, as the residents' list holds them. The name is empty when nobody typed one. */
export function whoOf(key: string, b: Book = view): { name: string; address: string; phone: string; plot?: string; built?: string } {
  const r = b[key] ?? {}, a = addressOf(key, b), fam = (r.family ?? '').trim(), own = (r.owner ?? '').trim()
  const name = fam ? (own ? `${own} ${fam}` : `משפחת ${fam}`) : own ? (own.includes(' ') ? own : `משפחת ${own}`) : ''
  return { name, address: a.known ? a.text : '', phone: r.phone ?? '', plot: r.plot, built: r.built }
}
