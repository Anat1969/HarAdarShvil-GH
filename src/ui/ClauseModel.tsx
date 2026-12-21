import { useEffect, useRef, useState } from 'react'
import { ClauseScene } from '../three/clause'
import type { Spec } from '../lib/horaotModels'

/** The 3D view of one clause. Loaded on demand, so the page opens without three.js. */
export default function ClauseModel({ spec }: { spec: Spec }) {
  const host = useRef<HTMLDivElement>(null)
  const sc = useRef<ClauseScene | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    try { sc.current = new ClauseScene(host.current!); (window as unknown as { __clause?: ClauseScene }).__clause = sc.current }
    catch { setErr('הדפדפן הזה אינו מציג תלת ממד.') }
    return () => { sc.current?.dispose(); sc.current = null }
  }, [])
  useEffect(() => { sc.current?.show(spec) }, [spec])
  return <div className="hx-3d" ref={host} role="img" aria-label="המחשה תלת ממדית של ההוראה. אפשר לסובב בגרירה.">{err && <p className="small" style={{ padding: 16 }}>{err}</p>}</div>
}
