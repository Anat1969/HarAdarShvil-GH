import { useEffect } from 'react'
/** Sets --near (0 far, 1 touching) on content buttons as the pointer approaches, so they rise and their shadow deepens before the click. */
export function useProximity() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const R = 90; let raf = 0, x = 0, y = 0
    const run = () => {
      raf = 0
      document.querySelectorAll<HTMLElement>('.chip,.nav a,.press.primary,.press[aria-pressed]').forEach(el => {
        const r = el.getBoundingClientRect()
        const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
        el.style.setProperty('--near', d >= R ? '0' : (1 - d / R).toFixed(2))
      })
    }
    const move = (e: PointerEvent) => { if (e.pointerType === 'touch') return; x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(run) }
    addEventListener('pointermove', move)
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [])
}
