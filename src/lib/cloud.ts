/** Drafts are kept in the cloud under a long private key that never leaves this device unless the resident copies it.
 *  The database stores only a hash of the key. */
const URL_ = 'https://ktqmwpbzcnzkhjskqisy.supabase.co', KEY = 'sb_publishable_IkreG7naPa1h-d4kGp1gpA_sLU4tg5q'
export function deviceKey(): string {
  let k = ''
  try { k = localStorage.getItem('haradar.key') ?? '' } catch { /* ignore */ }
  if (!/^[0-9a-f]{48,}$/.test(k)) {
    const b = new Uint8Array(32); crypto.getRandomValues(b)
    k = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
    try { localStorage.setItem('haradar.key', k) } catch { /* ignore */ }
  }
  return k
}
export function setDeviceKey(k: string): boolean {
  k = k.trim().toLowerCase()
  if (!/^[0-9a-f]{48,}$/.test(k)) return false
  try { localStorage.setItem('haradar.key', k) } catch { return false }
  return true
}
async function rpc<T>(fn: string, body: unknown): Promise<T> {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error('השמירה בענן נכשלה')
  return r.json()
}
export const saveDraft = (data: unknown) => rpc<string>('haradar_save', { p_key: deviceKey(), p_data: data })
export const loadDraft = <T,>() => rpc<T | null>('haradar_load', { p_key: deviceKey() })

/** A second document of the same device (the reply to the council's letter). It gets a key of its own, derived from the device key,
 *  so it never overwrites the objection draft, and "continue on another device" carries both. */
async function subKey(name: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(deviceKey() + ':' + name))
  return Array.from(new Uint8Array(h), x => x.toString(16).padStart(2, '0')).join('')
}
export const saveDoc = async (name: string, data: unknown) => rpc<string>('haradar_save', { p_key: await subKey(name), p_data: data })
export const loadDoc = async <T,>(name: string) => rpc<T | null>('haradar_load', { p_key: await subKey(name) })

/* ---- the list of the residents of the bordering streets ----
 * Two ways in. The holder of the key (the private link #/streets?g=<key>) reads and writes the whole list. A resident types a phone number,
 * and the server hands back only the home whose record holds that number: nobody else's name, phone or letter reaches the device.
 * The key is never in the bundle or the repo: it is taken from the link, remembered on the device, and removed from the address bar.
 * A phone number alone is known to neighbours, so entry also needs the code of the home: six digits that the holder of the key sends
 * to the phone of that home. */
let group = ''
try {
  const m = /[?&]g=([0-9a-f]{32,128})/.exec(location.hash)
  if (m) { localStorage.setItem('haradar.group', m[1]); history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/\?.*$/, '')) }
  group = localStorage.getItem('haradar.group') ?? ''
  if (!/^[0-9a-f]{32,128}$/.test(group)) group = ''
} catch { /* ignore */ }
export const groupKey = () => group
/** connect this device to the shared list: takes the private link, or the key itself, as it was pasted. False when there is no key in the text. */
export function joinGroup(text: string): boolean {
  const m = /(?:[?&]g=|^)\s*([0-9a-f]{32,128})\s*$/.exec(text.trim())
  if (!m) return false
  localStorage.setItem('haradar.group', m[1]); location.reload(); return true
}
/** a key that opens no list any more (the list moved to a new key) is forgotten, so that the device gets the way in by phone */
export function dropGroup() { try { localStorage.removeItem('haradar.group') } catch { return } location.reload() }
export const groupLink = () => `${location.origin}/#/streets?g=${group}`
let phone = '', code = ''
try { phone = localStorage.getItem('haradar.phone') ?? ''; code = localStorage.getItem('haradar.code') ?? '' } catch { /* ignore */ }
// the message that carries the code to the phone of a home also carries a link that enters at once: #/letters?e=<phone>-<code>.
// It is taken from the address bar and removed from it; a wrong pair opens nothing.
try {
  const m = /[?&]e=(0\d{8,9})-(\d{6})(?:&|$)/.exec(location.hash)
  if (m) {
    phone = m[1]; code = m[2]
    localStorage.setItem('haradar.phone', phone); localStorage.setItem('haradar.code', code)
    if (!/[?&]g=/.test(location.hash)) { localStorage.removeItem('haradar.group'); group = '' }
    history.replaceState(null, '', location.pathname + location.hash.replace(/\?.*$/, ''))
  }
} catch { /* ignore */ }
/** the phone number this device entered with, when it has no key. A number without its code opens nothing. */
export const phoneOf = () => (group || !code ? '' : phone)
/** enter with the phone number of the home and its code: 'ok' when they match a home of the list (the page reloads), 'none' when they do not,
 *  'wait' after too many tries or a fault */
export async function enterPhone(text: string, codeText: string): Promise<'ok' | 'none' | 'wait'> {
  const p = text.replace(/[^0-9+]/g, ''), c = codeText.replace(/\D/g, '')
  if (p.replace(/\D/g, '').length < 9 || c.length !== 6) return 'none'
  try {
    const r = await rpc<Record<string, unknown> | null>('haradar_res_mine', { p_phone: p, p_code: c })
    if (!r || !Object.keys(r).length) return 'none'
    localStorage.setItem('haradar.phone', p); localStorage.setItem('haradar.code', c); localStorage.removeItem('haradar.group'); location.reload(); return 'ok'
  } catch { return 'wait' }
}
export function leavePhone() { try { localStorage.removeItem('haradar.phone'); localStorage.removeItem('haradar.code') } catch { /* ignore */ } location.reload() }
export const resLoad = <T,>() => (group ? rpc<T>('haradar_res_load', { p_key: group }) : rpc<T>('haradar_res_mine', { p_phone: phone, p_code: code }))
export const resSet = (house: string, patch: Record<string, string>) => (group
  ? rpc<string>('haradar_res_set', { p_key: group, p_house: house, p_patch: patch })
  : rpc<string>('haradar_res_mine_set', { p_phone: phone, p_code: code, p_house: house, p_patch: patch }))
/** for the holder of the key: the code of every home that has a phone number, and a new code for one home */
export const resCodes = () => rpc<Record<string, string>>('haradar_res_codes', { p_key: group })
export const resCodeNew = (house: string) => rpc<string>('haradar_res_code_new', { p_key: group, p_house: house })
/** the link that enters at once, for the message that is sent to the phone of the home */
export const entryLink = (ph: string, c: string) => `${location.origin}/#/letters?e=${ph.replace(/\D/g, '')}-${c}`
