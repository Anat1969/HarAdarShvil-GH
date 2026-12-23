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
import { saveDoc, loadDoc } from './cloud'

export interface Addr { street?: string; no?: string; family?: string; owner?: string; plot?: string; built?: string; flat?: string; air?: string; note?: string }
export const RES_FIELDS = ['family', 'owner', 'plot', 'built', 'flat', 'air', 'note'] as const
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

/* ---- what the resident typed: kept on the device, and in the cloud under the device's private key ---- */
let book: Book = {}
try { book = JSON.parse(localStorage.getItem('haradar.addr') ?? '{}') } catch { /* ignore */ }
const subs = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
const emit = () => { book = { ...book }; subs.forEach(f => f()) }
loadDoc<Book>('addresses').then(r => { if (r && typeof r === 'object' && !Object.keys(book).length) { book = r; emit() } }).catch(() => {})
export function setAddr(id: string, a: Addr) {
  const cur: Addr = { ...book[id], ...a }
  if (!cur.no || cur.no === BAKED[id]?.no) delete cur.no
  for (const k of RES_FIELDS) if (!cur[k]) delete cur[k]
  if (!cur.street || cur.street === (BAKED[id]?.street ?? STREET.get(id))) delete cur.street
  if (Object.keys(cur).length) book[id] = cur; else delete book[id]
  try { localStorage.setItem('haradar.addr', JSON.stringify(book)) } catch { /* ignore */ }
  emit(); clearTimeout(timer); timer = setTimeout(() => { saveDoc('addresses', book).catch(() => {}) }, 900)
}
export function addressOf(id: string, b: Book = book): { street: string; no: string; text: string; known: boolean } {
  const a = { ...BAKED[id], ...b[id] }
  const street = a.street || STREET.get(id) || '', no = a.no ?? ''
  return { street, no, text: no ? `${street} ${no}` : street, known: !!no }
}
/** re-renders the caller whenever an address is typed anywhere on the page */
export function useAddresses(): Book { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => book) }
/** what the resident typed about a house, beyond its address */
export const residentOf = (id: string, b: Book = book): Addr => b[id] ?? {}
export const typedBook = () => book
export const typedCount = () => Object.values(book).filter(a => a.no).length
