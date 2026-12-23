import type { ReactNode } from 'react'
const I = ({ children }: { children: ReactNode }) => (
  <svg className="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
export const IcoOpen = () => <I><path d="M4 19V6l8-3 8 3v13" /><path d="M9 19v-6h6v6" /></I>
export const IcoModel = () => <I><path d="M12 3 3 8v8l9 5 9-5V8z" /><path d="M3 8l9 5 9-5M12 13v8" /></I>
export const IcoSun = () => <I><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></I>
export const IcoWind = () => <I><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" /></I>
export const IcoCar = () => <I><path d="M4 16V12l2-5h12l2 5v4" /><path d="M3 16h18v2H3z" /><circle cx="7.5" cy="18" r="1.5" /><circle cx="16.5" cy="18" r="1.5" /></I>
export const IcoDoc = () => <I><path d="M7 3h8l4 4v14H7z" /><path d="M15 3v4h4M10 12h6M10 16h6" /></I>
export const IcoSource = () => <I><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M8 20a3 3 0 0 1 0-6h11" /></I>
export const IcoPlay = () => <I><path d="M7 4l13 8-13 8z" /></I>
export const IcoPause = () => <I><path d="M8 4v16M16 4v16" /></I>
export const IcoCamera = () => <I><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></I>
export const IcoPrint = () => <I><path d="M7 8V3h10v5M7 17H4v-7h16v7h-3" /><path d="M7 14h10v7H7z" /></I>
export const IcoCopy = () => <I><rect x="8" y="8" width="12" height="12" /><path d="M16 8V4H4v12h4" /></I>
export const IcoDown = () => <I><path d="M12 3v13M6 11l6 6 6-6M4 21h16" /></I>
export const IcoHome = () => <I><path d="M3 11l9-7 9 7" /><path d="M6 10v10h12V10" /></I>
export const IcoMic = () => <I><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></I>
export const IcoCut = () => <I><path d="M3 18h18" /><path d="M5 18V9l4-3 4 3v9" /><path d="M15 18V4h5v14" /><path d="M13 12h2" /></I>
export const IcoReply = () => <I><path d="M3 4h12v8H9l-3 3v-3H3z" /><path d="M18 9h3v8h-2v3l-3-3h-5v-2" /></I>
export const IcoEdit = () => <I><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></I>
export const IcoLaw = () => <I><path d="M12 3v18M6 21h12" /><path d="M5 7h14" /><path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z" /></I>
export const IcoPlan = () => <I><rect x="4" y="5" width="16" height="14" /><path d="M4 12h16M12 5v14" /></I>
export const IcoFront = () => <I><path d="M4 20V8h16v12" /><path d="M2 20h20M9 20v-6h6v6" /></I>
export const IcoSection = () => <I><path d="M4 20V6h16v14" /><path d="M2 20h20M12 3v18" strokeDasharray="2 2" /><path d="M7 10h3M14 10h3M7 14h3M14 14h3" /></I>
export const IcoLabel = () => <I><path d="M4 12V4h8l8 8-8 8z" /><circle cx="8" cy="8" r="1" /></I>
export const IcoLayers = () => <I><path d="M12 3 3 8l9 5 9-5z" /><path d="M3 12l9 5 9-5M3 16l9 5 9-5" /></I>

export const IcoExt = () => <I><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></I>
/** two plans side by side, with the line between them */
export const IcoCompare = () => <I><rect x="3" y="5" width="7" height="14" rx="1" /><rect x="14" y="9" width="7" height="10" rx="1" /><path d="M12 3v18" strokeDasharray="2 2.5" /></I>
export const IcoAlt = () => <I><path d="M4 11l4-3 4 3v6H4z" /><path d="M12 11l4-3 4 3v6h-8" /><path d="M3 20h18" /></I>
