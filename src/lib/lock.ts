import { useEffect, useState } from 'react'
import { groupKey, resLoad } from './cloud'

/** The whole app is closed while it is being built: everyone gets one notice, and nothing else is drawn.
 *  Only the private link with the key opens it, and the key is checked against the server before anything is shown.
 *  To open the app to everyone again, set LOCKED to false. The tests run on a build made with VITE_LOCK=0. */
export const LOCKED = true && (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_LOCK !== '0'

/** 'open' with a key that the server knows, 'closed' without one, 'wait' while the key is checked */
export function useLock(): 'open' | 'closed' | 'wait' {
  const [s, setS] = useState<'open' | 'closed' | 'wait'>(!LOCKED ? 'open' : groupKey() ? 'wait' : 'closed')
  useEffect(() => {
    if (s !== 'wait') return
    resLoad<Record<string, unknown>>().then(r => setS(r && Object.keys(r).length ? 'open' : 'closed')).catch(() => setS('closed'))
  }, [s])
  return s
}
