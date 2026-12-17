import { useEffect, useState } from 'react'
export function useRoute(): string {
  const get = () => location.hash.replace(/^#/, '') || '/'
  const [r, setR] = useState(get)
  useEffect(() => { const f = () => { setR(get()); window.scrollTo(0, 0) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return r
}
export function useLocal<T>(key: string, init: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : init } catch { return init } })
  const set = (n: T | ((p: T) => T)) => setV(p => { const x = typeof n === 'function' ? (n as (p: T) => T)(p) : n; try { localStorage.setItem(key, JSON.stringify(x)) } catch { /* ignore */ } return x })
  return [v, set]
}
