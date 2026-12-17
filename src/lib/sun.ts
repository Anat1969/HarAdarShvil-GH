import { LAT, LON } from './site'

const rad = Math.PI / 180
const dayMs = 864e5, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397

export interface Sun { az: number; alt: number; dir: [number, number, number] }

/** sun position for a UTC instant. az: radians clockwise from north. dir: unit vector (east, north, up) toward the sun */
export function sunAt(date: Date, lat = LAT, lon = LON): Sun {
  const d = date.valueOf() / dayMs - 0.5 + J1970 - J2000
  const M = rad * (357.5291 + 0.98560028 * d)
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M))
  const L = M + C + rad * 102.9372 + Math.PI
  const dec = Math.asin(Math.sin(L) * Math.sin(e))
  const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L))
  const lw = rad * -lon, phi = rad * lat
  const H = rad * (280.16 + 360.9856235 * d) - lw - ra
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H))
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI
  return { az, alt, dir: [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)] }
}

const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'shortOffset' })
/** Israel clock offset from UTC in hours on a given instant (2 in winter, 3 in summer) */
export function israelOffset(d: Date): number {
  const m = /GMT([+-]\d+)/.exec(fmt.format(d))
  return m ? parseInt(m[1], 10) : 2
}
/** Israel wall-clock (month 1-12, day, decimal hour) to a UTC Date, for the reference year 2027 */
export function israelTime(month: number, day: number, hour: number, year = 2027): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, 12))
  return new Date(Date.UTC(year, month - 1, day, 0) + (hour - israelOffset(guess)) * 3600e3)
}
/** day of year (1-365) to month/day */
export function fromDayOfYear(n: number, year = 2027): { month: number; day: number } {
  const d = new Date(Date.UTC(year, 0, n))
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}
export function dayOfYear(month: number, day: number, year = 2027): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / dayMs)
}
/** first and last quarter-hour (Israel clock) with the sun above the horizon */
export function daylight(month: number, day: number): { rise: number; set: number } {
  let rise = 12, set = 12
  for (let h = 3; h <= 22; h += 0.25) {
    if (sunAt(israelTime(month, day, h)).alt > 0) { if (h < rise) rise = h; if (h > set) set = h }
  }
  return { rise, set }
}
export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
export function hm(h: number): string {
  const m = Math.round(h * 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
