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

/* ---- the shared list of the residents of the bordering streets ----
 * A private link (#/streets?g=<key>) carries a group key. Whoever opens it reads and writes one shared list, kept in the cloud under a hash of the key.
 * The key is never in the bundle or the repo: it is taken from the link, remembered on the device, and removed from the address bar. */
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
export const groupLink = () => `${location.origin}/#/streets?g=${group}`
export const resLoad = <T,>() => rpc<T>('haradar_res_load', { p_key: group })
export const resSet = (house: string, patch: Record<string, string>) => rpc<string>('haradar_res_set', { p_key: group, p_house: house, p_patch: patch })
