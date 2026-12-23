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
import { saveDoc, loadDoc, groupKey, resLoad, resSet } from './cloud'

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
export const isShared = () => !!groupKey()
let lastSync = 0
export const sharedSyncedAt = () => lastSync
function pull() {
  resLoad<Book>().then(r => {
    if (!r || typeof r !== 'object') return
    shared = r; for (const id of Object.keys(pending)) patchInto(shared, id, pending[id])
    lastSync = Date.now(); emit()
  }).catch(() => {})
}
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
  if (isShared()) {
    const p: Record<string, string> = {}
    for (const [k, v0] of Object.entries(a)) {
      let v = (v0 ?? '').toString()
      if (k === 'no' && v === (BAKED[id]?.no ?? '')) v = ''
      if (k === 'street' && v === (BAKED[id]?.street ?? STREET.get(id))) v = ''
      p[k] = v
    }
    pending[id] = { ...pending[id], ...p }; patchInto(shared, id, p); emit()
    flush(id, 700)
    return
  }
  const cur: Addr = { ...book[id], ...a }
  if (!cur.no || cur.no === BAKED[id]?.no) delete cur.no
  for (const k of RES_FIELDS) if (!cur[k]) delete cur[k]
  if (!cur.street || cur.street === (BAKED[id]?.street ?? STREET.get(id))) delete cur.street
  if (Object.keys(cur).length) book[id] = cur; else delete book[id]
  try { localStorage.setItem('haradar.addr', JSON.stringify(book)) } catch { /* ignore */ }
  emit(); clearTimeout(timer); timer = setTimeout(() => { saveDoc('addresses', book).catch(() => {}) }, 900)
}
export function addressOf(id: string, b: Book = view): { street: string; no: string; text: string; known: boolean } {
  const a = { ...BAKED[id], ...b[id] }
  const street = a.street || STREET.get(id) || '', no = a.no ?? ''
  return { street, no, text: no ? `${street} ${no}` : street, known: !!no }
}
/** re-renders the caller whenever an address is typed anywhere on the page */
export function useAddresses(): Book { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => view) }
/** what the resident typed about a house, beyond its address */
export const residentOf = (id: string, b: Book = view): Addr => b[id] ?? {}
export const typedBook = () => view
export const typedCount = () => Object.values(book).filter(a => a.no).length
