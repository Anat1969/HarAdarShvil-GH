import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TrafficSim } from '../lib/traffic'
import { site, ground, centroid, toLonLat, type Pt, type Part, type Neighbour } from '../lib/site'
import { altRaw, altPlayBuildings, ALT_DRAWN, type AltPlay } from '../lib/alt'
import { drawAlt } from '../ui/altDraw'
import { sunAt, israelTime } from '../lib/sun'
import { solveFlow, sampleFlow, type Flow } from '../lib/wind'

export type Scenario = 'existing' | 'appendix' | 'envelope' | 'alt'
export interface SceneState {
  scenario: Scenario
  month: number; day: number; hour: number
  ground: 'sat' | 'plan'
  wind: boolean; windFrom: number
  traffic: boolean; carsPerHour: number
  labels: boolean
  home: string | null
  /** the address of the chosen house, shown above it; and the addresses of the houses beside the plan, shown with the other labels */
  homeText?: string
  addr?: Record<string, string>
  /** a play with the alternative: clusters removed, another number of storeys. Absent: the alternative as drawn */
  altPlay?: AltPlay
}
export const VIEWS = [
  { id: 'air', label: 'מבט על', pos: [-170, -250, 190], look: [0, 15, 12] },
  { id: 'west', label: 'מהבתים במערב', pos: [-84, 42, 0], look: [-12, 30, 8] },
  { id: 'north', label: 'מהבתים בצפון', pos: [0, 113, 0], look: [6, 56, 10] },
  { id: 'east', label: 'מהבתים במזרח', pos: [95, -1, 0], look: [38, -20, 18] },
  { id: 'south', label: 'מכיוון בית הספר', pos: [70, -135, 0], look: [20, -20, 12] },
] as const

const H0 = 840 // scene height datum (m above sea level)
const HALF = site.terrain.half
const V = (x: number, y: number, h: number) => new THREE.Vector3(x, h - H0, -y)
const ZONE_FILL: Record<string, string> = { resC: 'rgba(245,160,70,.62)', resA: 'rgba(250,232,60,.62)', open: 'rgba(170,215,70,.6)', road: 'rgba(235,90,110,.62)' }

/* ---------- apartment facade, drawn to scale ----------
 * One texture holds two apartment fronts side by side (13.2 m each) and four floors (3.3 m each).
 * Every opening has the size of the room behind it: a living-room sliding door onto a balcony,
 * bedroom windows with roller shutters, a small bathroom window, a shelter-room window with a steel
 * shutter, a kitchen window and a laundry screen. Shutters and curtains differ from floor to floor. */
const APT_W = 13.2, FLOOR_H = 3.3, TEX_W = 2 * APT_W, TEX_H = 4 * FLOOR_H
function stoneBase(g: CanvasRenderingContext2D, w: number, h: number, base: string, ppm: number, rnd: () => number) {
  g.fillStyle = base; g.fillRect(0, 0, w, h)
  const course = 0.3 * ppm
  for (let y = 0, r = 0; y < h; y += course, r++) {
    g.fillStyle = 'rgba(90,70,40,.13)'; g.fillRect(0, y, w, 1)
    for (let x = (r % 2 ? 0 : 0.3 * ppm) + rnd() * 6; x < w; x += (0.45 + rnd() * 0.35) * ppm) g.fillRect(x, y, 1, course)
  }
  for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,245,215,.05)' : 'rgba(80,65,45,.05)'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 9, 2 + rnd() * 3) }
}
function seeded(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296 } }
function plainTexture(base: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512
  stoneBase(c.getContext('2d')!, 512, 512, base, 512 / 6.6, seeded(7))
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}
function apartmentTexture(base: string, trim: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024
  const g = c.getContext('2d')!
  const ppm = c.width / TEX_W
  const rnd = seeded(214330)
  stoneBase(g, c.width, c.height, base, ppm, rnd)
  /** rectangle given in metres: x from the left of the texture, y above the floor of storey f */
  const R = (f: number, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => { g.fillStyle = fill; g.fillRect(x * ppm, c.height - (f * FLOOR_H + y + h) * ppm, w * ppm, h * ppm) }
  const glass = (f: number, x: number, y: number, w: number, h: number, dark = 0) => {
    const y0 = c.height - (f * FLOOR_H + y + h) * ppm
    const gr = g.createLinearGradient(0, y0, 0, y0 + h * ppm)
    gr.addColorStop(0, dark ? '#2a3640' : '#6f8fa3'); gr.addColorStop(1, dark ? '#10171d' : '#1f2e3a')
    R(f, x, y, w, h, gr)
    R(f, x, y + h * 0.82, w, h * 0.18, 'rgba(255,255,255,.13)')
  }
  /** an opening set into the wall: reveal shadow, frame, glass, mullions */
  const win = (f: number, x: number, sill: number, w: number, h: number, panes: number, opt: { shutter?: number; steel?: boolean; frosted?: boolean; curtain?: boolean } = {}) => {
    R(f, x - 0.07, sill - 0.09, w + 0.14, 0.09, trim)                       // sill stone
    R(f, x - 0.05, sill, w + 0.1, h + 0.05, 'rgba(40,32,22,.55)')             // reveal
    if (opt.shutter !== undefined) R(f, x - 0.05, sill + h, w + 0.1, 0.22, '#d9d6cc')   // shutter box
    R(f, x, sill, w, h, '#e9e7e0')                                             // frame
    if (opt.frosted) R(f, x + 0.05, sill + 0.05, w - 0.1, h - 0.1, '#b9c6c9')
    else glass(f, x + 0.05, sill + 0.05, w - 0.1, h - 0.1, rnd() > 0.6 ? 1 : 0)
    if (opt.curtain && rnd() > 0.45) R(f, x + 0.05, sill + 0.05, (w - 0.1) * (0.25 + rnd() * 0.3), h - 0.1, 'rgba(238,232,218,.78)')
    for (let k = 1; k < panes; k++) R(f, x + (w * k) / panes - 0.025, sill, 0.05, h, '#e9e7e0')
    if (opt.shutter) {
      const sh = (h - 0.1) * opt.shutter
      R(f, x + 0.05, sill + h - 0.05 - sh, w - 0.1, sh, opt.steel ? '#c9ccca' : '#e3dfd3')
      for (let yy = 0.06; yy < sh; yy += 0.07) R(f, x + 0.05, sill + h - 0.05 - yy, w - 0.1, 0.012, 'rgba(60,55,45,.35)')
    }
    if (opt.steel) { R(f, x - 0.1, sill - 0.02, 0.1, h + 0.04, '#b9bbb8'); R(f, x + w, sill - 0.02, 0.1, h + 0.04, '#b9bbb8') }
  }
  const balcony = (f: number, x: number, w: number, doorX: number, doorW: number) => {
    R(f, x - 0.1, 2.5, w + 0.2, 0.6, 'rgba(30,24,16,.09)')                  // shade of the balcony above
    R(f, doorX - 0.05, 0, doorW + 0.1, 2.3, 'rgba(40,32,22,.55)')
    R(f, doorX, 0.02, doorW, 2.22, '#e9e7e0')
    const leaves = doorW > 2.6 ? 3 : 2
    for (let k = 0; k < leaves; k++) glass(f, doorX + 0.05 + (k * (doorW - 0.05)) / leaves, 0.08, (doorW - 0.05) / leaves - 0.05, 2.1, k === 1 && rnd() > 0.4 ? 1 : 0)
    if (rnd() > 0.5) R(f, doorX + 0.06, 0.08, doorW * (0.2 + rnd() * 0.25), 2.1, 'rgba(236,230,216,.72)')
    R(f, x, 0.04, w, 1.05, 'rgba(150,185,198,.42)')                             // glass railing
    for (let px = x; px <= x + w + 0.01; px += w / 4) R(f, px - 0.02, 0.04, 0.04, 1.05, 'rgba(70,74,76,.8)')
    R(f, x - 0.03, 1.06, w + 0.06, 0.05, '#4a4d4e')                              // handrail
    R(f, x - 0.12, -0.2, w + 0.24, 0.22, trim)                                   // slab edge
    R(f, x - 0.12, -0.3, w + 0.24, 0.1, 'rgba(30,24,16,.38)')                    // its shadow
  }
  const louvre = (f: number, x: number, w: number) => {
    R(f, x, 0.35, w, 1.75, '#cfcabc')
    for (let yy = 0.4; yy < 2.05; yy += 0.11) R(f, x + 0.04, yy, w - 0.08, 0.045, 'rgba(70,62,48,.5)')
  }
  for (let f = 0; f < 4; f++) {
    // floor slab line
    R(f, 0, FLOOR_H - 0.12, TEX_W, 0.05, 'rgba(60,48,30,.16)')
    // front A: bathroom, bedroom, living room with balcony, shelter room, kitchen
    win(f, 0.95, 1.55, 0.6, 0.6, 1, { frosted: true })
    win(f, 2.45, 0.95, 1.4, 1.25, 2, { shutter: [0, 0.3, 0.65, 1][Math.floor(rnd() * 4)], curtain: true })
    balcony(f, 4.9, 4.3, 5.5, 3.1)
    win(f, 10.05, 1.0, 1.0, 1.0, 1, { steel: true, shutter: rnd() > 0.5 ? 0.5 : 0 })
    win(f, 11.75, 1.1, 0.9, 0.9, 1, { curtain: true })
    // front B, a mirrored plan with a narrower flat: kitchen and laundry screen, shelter room, living room, two bedrooms
    const o = APT_W
    louvre(f, o + 0.7, 1.15)
    win(f, o + 2.2, 1.1, 0.9, 0.9, 1)
    win(f, o + 3.6, 1.0, 1.0, 1.0, 1, { steel: true, shutter: rnd() > 0.6 ? 1 : 0 })
    balcony(f, o + 5.2, 3.4, o + 5.6, 2.4)
    win(f, o + 9.2, 0.95, 1.2, 1.25, 2, { shutter: [0, 0.4, 1][Math.floor(rnd() * 3)], curtain: true })
    win(f, o + 11.0, 0.95, 1.6, 1.25, 2, { shutter: [0, 0.25, 0.6][Math.floor(rnd() * 3)], curtain: true })
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

/** Walls of a prism. With apt=true the mesh takes two materials: [facade, plain stone].
 *  Each wall shows whole apartment fronts at true scale, centred on the wall; short end walls and the parapet stay plain. */
function wallGeometry(p: Pt[], z0: number, z1: number, bay = 3.3, apt = false, shift = 0): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const groups: [number, number, number][] = []
  let acc = 0
  const quad = (a: Pt, b: Pt, za: number, zb: number, u0: number, u1: number, v0: number, v1: number, mat: number) => {
    const k = pos.length / 3
    for (const q of [V(a[0], a[1], za), V(b[0], b[1], za), V(b[0], b[1], zb), V(a[0], a[1], zb)]) pos.push(q.x, q.y, q.z)
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    groups.push([idx.length, 6, mat])
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (!apt) quad(a, b, z0, z1, acc / bay, (acc + len) / bay, 0, (z1 - z0) / bay, 0)
    else {
      const floors = Math.max(0, Math.floor((z1 - z0) / FLOOR_H + 0.02)), zf = z0 + floors * FLOOR_H
      if (len < 6.5 || !floors) quad(a, b, z0, z1, acc / 6.6, (acc + len) / 6.6, z0 / 6.6, z1 / 6.6, 1)
      else {
        const n = Math.max(1, Math.round(len / APT_W))
        const scale = Math.min(1.12, Math.max(0.88, len / (n * APT_W)))
        const shown = len / scale                                   // metres of pattern across this wall
        const centre = (n % 2 ? APT_W / 2 : APT_W) + ((i + shift) % 2) * APT_W
        quad(a, b, z0, zf, (centre - shown / 2) / TEX_W, (centre + shown / 2) / TEX_W, shift / 4, shift / 4 + (floors * FLOOR_H) / TEX_H, 0)
        if (z1 - zf > 0.05) quad(a, b, zf, z1, acc / 6.6, (acc + len) / 6.6, zf / 6.6, z1 / 6.6, 1)
      }
    }
    acc += len
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  if (apt) for (const [s0, n, m] of groups) g.addGroup(s0, n, m)
  return g
}
function capGeometry(p: Pt[], z: number): THREE.BufferGeometry {
  const sh = new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1])))
  const g = new THREE.ShapeGeometry(sh)
  g.rotateX(-Math.PI / 2); g.translate(0, z - H0, 0)
  return g
}
function hipRoof(p: Pt[], z: number, rise: number): THREE.BufferGeometry {
  const c = centroid(p)
  const pos: number[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length]
    for (const q of [V(a[0], a[1], z), V(b[0], b[1], z), V(c[0], c[1], z + rise)]) pos.push(q.x, q.y, q.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
  return g
}
function ccw(p: Pt[]): Pt[] {
  let a = 0
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1] }
  return a > 0 ? p : [...p].reverse()
}

export class SiteScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  state: SceneState
  private el: HTMLElement
  private sun = new THREE.DirectionalLight(0xfff4e0, 3)
  private hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8a7f6a, 0.9)
  private gProposed = new THREE.Group()
  private gEnvelope = new THREE.Group()
  private gAlt = new THREE.Group()
  private altPlaster?: THREE.MeshStandardMaterial
  private altTile?: THREE.MeshStandardMaterial
  private gRoad = new THREE.Group()
  private gCars = new THREE.Group()
  private gWind = new THREE.Group()
  private neighbourMeshes: THREE.Mesh[] = []
  private homeMarker: THREE.Mesh
  private groundCanvas = document.createElement('canvas')
  private groundTex: THREE.CanvasTexture
  private tiles: { img: HTMLImageElement; x0: number; y0: number; x1: number; y1: number }[] = []
  private flow: Flow | null = null
  private flowKey = ''
  private windPos!: Float32Array; private windCol!: Float32Array; private windAge!: Float32Array; private windPts!: Float32Array
  private windLines!: THREE.LineSegments
  private cars: { mesh: THREE.Mesh; kind: string }[] = []
  private sim = new TrafficSim()
  private path: { p: THREE.Vector3[]; len: number[]; total: number }
  private labels: { el: HTMLElement; at: THREE.Vector3; group: 'proposed' | 'always' | 'alt'; id?: string }[] = []
  private homeLabel!: { el: HTMLElement; at: THREE.Vector3; group: 'proposed' | 'always' | 'alt'; id?: string }
  private labelLayer: HTMLElement
  private raf = 0
  private clock = new THREE.Clock()
  private fly: { from: THREE.Vector3; to: THREE.Vector3; lf: THREE.Vector3; lt: THREE.Vector3; t: number } | null = null
  private disposed = false
  onPick?: (id: string) => void
  onReady?: () => void

  constructor(el: HTMLElement, state: SceneState) {
    this.el = el; this.state = { ...state }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(this.renderer.domElement)
    this.labelLayer = document.createElement('div'); this.labelLayer.className = 'scene-labels'; el.appendChild(this.labelLayer)
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 2500)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI / 2 - 0.02
    this.controls.minDistance = 4; this.controls.maxDistance = 900
    this.scene.fog = new THREE.Fog(0xcfe0ee, 500, 1600)
    this.scene.add(this.hemi)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    const sc = this.sun.shadow.camera
    sc.left = -300; sc.right = 300; sc.top = 300; sc.bottom = -300; sc.near = 50; sc.far = 1500
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.6
    this.scene.add(this.sun, this.sun.target)
    this.sun.target.position.copy(V(0, 0, 855))

    this.groundCanvas.width = this.groundCanvas.height = 2048
    this.groundTex = new THREE.CanvasTexture(this.groundCanvas)
    this.groundTex.colorSpace = THREE.SRGBColorSpace; this.groundTex.anisotropy = 8
    this.buildTerrain()
    this.buildNeighbours()
    this.buildProposed()
    this.buildEnvelope()
    this.buildAlt()
    this.path = this.buildRoad()
    this.buildCars()
    this.buildWind()
    this.homeMarker = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6, 4), new THREE.MeshBasicMaterial({ color: 0x7a1f2b }))
    this.homeMarker.rotation.x = Math.PI; this.homeMarker.visible = false
    this.scene.add(this.homeMarker, this.gProposed, this.gEnvelope, this.gAlt, this.gRoad, this.gCars, this.gWind)
    this.buildLabels()
    this.drawGround()
    this.loadTiles()
    this.setView('air', true)
    this.apply()
    this.resize()
    window.addEventListener('resize', this.resize)
    this.renderer.domElement.addEventListener('dblclick', this.pick)
    this.loop()
  }

  /* ---------------- ground ---------------- */
  private buildTerrain() {
    const n = site.terrain.n - 1
    const g = new THREE.PlaneGeometry(2 * HALF, 2 * HALF, n, n)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), -pos.getZ(i)) - H0)
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.groundTex, roughness: 1, metalness: 0 }))
    m.receiveShadow = true
    this.scene.add(m)
    // far ground, so the horizon does not end at the edge of the model
    const far = new THREE.Mesh(new THREE.CircleGeometry(1600, 48), new THREE.MeshStandardMaterial({ color: 0x9aa58a, roughness: 1 }))
    far.rotation.x = -Math.PI / 2; far.position.y = 770 - H0
    this.scene.add(far)
  }
  private px = (x: number) => ((x + HALF) / (2 * HALF)) * this.groundCanvas.width
  private py = (y: number) => ((HALF - y) / (2 * HALF)) * this.groundCanvas.height
  private poly(g: CanvasRenderingContext2D, p: Pt[]) {
    g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(this.px(q[0]), this.py(q[1])) : g.moveTo(this.px(q[0]), this.py(q[1])))); g.closePath()
  }
  private drawGround() {
    const g = this.groundCanvas.getContext('2d')!
    const W = this.groundCanvas.width
    g.fillStyle = '#b9b59c'; g.fillRect(0, 0, W, W)
    if (this.tiles.length) {
      for (const t of this.tiles) g.drawImage(t.img, this.px(t.x0), this.py(t.y1), this.px(t.x1) - this.px(t.x0) + 1, this.py(t.y0) - this.py(t.y1) + 1)
    } else {
      // schematic base until imagery arrives: roads and house plots
      g.strokeStyle = '#8d8a80'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round'
      for (const r of site.roads) { g.beginPath(); r.p.forEach((q, i) => (i ? g.lineTo(this.px(q[0]), this.py(q[1])) : g.moveTo(this.px(q[0]), this.py(q[1])))); g.stroke() }
    }
    const proposed = this.state.scenario !== 'existing'
    if (this.state.scenario === 'alt') {
      // the alternative layout: the same drawing as on its 2D plan, laid on the ground
      const k = this.groundCanvas.width / (2 * HALF)
      drawAlt(g, this.px, this.py, k, { homes: false, road: true, paths: true, community: true, tennis: true, park: true }, false)
      g.strokeStyle = '#1c6fd6'; g.lineWidth = 7; this.poly(g, altRaw.boundary); g.stroke()
      this.groundTex.needsUpdate = true
      return
    }
    if (this.state.ground === 'plan') {
      for (const z of site.zones) { g.fillStyle = ZONE_FILL[z.kind]; this.poly(g, z.p); g.fill() }
    } else if (proposed) {
      // graded and paved site: the open land is replaced by development
      g.fillStyle = 'rgba(205,198,180,.82)'; this.poly(g, site.boundary); g.fill()
      for (const z of site.zones) if (z.kind === 'open') { g.fillStyle = 'rgba(120,150,80,.75)'; this.poly(g, z.p); g.fill() }
      for (const z of site.zones) if (z.kind === 'road') { g.fillStyle = 'rgba(70,70,72,.92)'; this.poly(g, z.p); g.fill() }
      // the link from the tip of the plan road to the existing street (a reading of the drawing)
      g.strokeStyle = 'rgba(70,70,72,.92)'; g.lineWidth = Math.abs(this.px(6.5) - this.px(0)); g.lineCap = 'butt'
      g.beginPath(); site.traffic.connector.forEach((q, i) => (i ? g.lineTo(this.px(q[0]), this.py(q[1])) : g.moveTo(this.px(q[0]), this.py(q[1])))); g.stroke()
    }
    g.strokeStyle = proposed || this.state.ground === 'plan' ? '#1c6fd6' : 'rgba(28,111,214,.75)'
    g.lineWidth = 7; g.setLineDash(proposed ? [] : [26, 16]); this.poly(g, site.boundary); g.stroke(); g.setLineDash([])
    this.groundTex.needsUpdate = true
  }
  private loadTiles() {
    const z = 18, n = 2 ** z
    const t = site.toLonLat
    const det = t.dlon_dx * t.dlat_dy - t.dlon_dy * t.dlat_dx
    const toLocal = (lon: number, lat: number): Pt => {
      const a = lon - t.lon0, b = lat - t.lat0
      return [(a * t.dlat_dy - b * t.dlon_dy) / det, (b * t.dlon_dx - a * t.dlat_dx) / det]
    }
    const tx = (lon: number) => ((lon + 180) / 360) * n
    const ty = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n
    const lonOf = (x: number) => (x / n) * 360 - 180
    const latOf = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
    const [lw, ls] = toLonLat(-HALF, -HALF), [le, ln] = toLonLat(HALF, HALF)
    const x0 = Math.floor(tx(lw)), x1 = Math.floor(tx(le)), y0 = Math.floor(ty(ln)), y1 = Math.floor(ty(ls))
    let pending = 0
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const img = new Image(); img.crossOrigin = 'anonymous'
      const a = toLocal(lonOf(x), latOf(y + 1)), b = toLocal(lonOf(x + 1), latOf(y))
      pending++
      const done = () => { if (--pending === 0 && !this.disposed) { this.drawGround(); this.onReady?.() } }
      img.onload = () => { this.tiles.push({ img, x0: a[0], y0: a[1], x1: b[0], y1: b[1] }); done() }
      img.onerror = done
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
    }
  }

  /* ---------------- buildings ---------------- */
  private buildNeighbours() {
    const wall = new THREE.MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.95, side: THREE.DoubleSide })
    const roof = new THREE.MeshStandardMaterial({ color: 0xa5563c, roughness: 0.9, side: THREE.DoubleSide })
    const flat = new THREE.MeshStandardMaterial({ color: 0xcfcabd, roughness: 1 })
    for (const n of site.neighbours) {
      const p = ccw(n.p)
      const lows = Math.min(...p.map(q => ground(q[0], q[1])))
      const eave = n.ground + n.h - (n.public ? 0 : 2)
      const w = new THREE.Mesh(wallGeometry(p, lows - 0.5, eave), wall)
      w.castShadow = w.receiveShadow = true; w.userData.id = n.id
      this.scene.add(w); this.neighbourMeshes.push(w)
      const simple = !n.public && p.length <= 8
      const r = new THREE.Mesh(simple ? hipRoof(p, eave, 2) : capGeometry(p, eave), simple ? roof : flat)
      r.castShadow = r.receiveShadow = true; r.userData.id = n.id
      this.scene.add(r); this.neighbourMeshes.push(r)
    }
  }
  private buildProposed() {
    const stone = [new THREE.MeshStandardMaterial({ map: apartmentTexture('#dccfb3', '#efe7d4'), roughness: 0.85, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ map: plainTexture('#dccfb3'), roughness: 0.9, side: THREE.DoubleSide })]
    const plaster = [new THREE.MeshStandardMaterial({ map: apartmentTexture('#efece4', '#dcd6c8'), roughness: 0.9, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ map: plainTexture('#efece4'), roughness: 0.9, side: THREE.DoubleSide })]
    const cap = new THREE.MeshStandardMaterial({ color: 0xcfc9ba, roughness: 1 })
    const base = new THREE.MeshStandardMaterial({ color: 0xa9a294, roughness: 1, side: THREE.DoubleSide })
    const tile = new THREE.MeshStandardMaterial({ color: 0xa5563c, roughness: 0.9, side: THREE.DoubleSide })
    const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; this.gProposed.add(x); return x }
    for (const b of site.buildings) {
      const lows = Math.min(...b.p.map(q => ground(q[0], q[1])))
      if (b.kind === 'house') {
        const p = ccw(b.p)
        add(wallGeometry(p, b.base, b.eave!, 3.3, true, site.buildings.indexOf(b)), plaster)
        if (lows - 0.5 < b.base) add(wallGeometry(p, lows - 0.5, b.base, 60), base)
        add(hipRoof(p, b.eave!, b.top - b.eave!), tile)
        continue
      }
      // retaining base down to the existing ground: what the neighbours below will see
      if (lows < b.base) add(wallGeometry(ccw(b.p), lows - 1, b.base, 60), base)
      for (const part of b.parts) {
        const p = ccw(part.p)
        add(wallGeometry(p, part.z0, part.z1, 3.3, true, site.buildings.indexOf(b) + b.parts.indexOf(part)), stone)
        add(capGeometry(p, part.z1), cap)
      }
    }
  }
  private buildEnvelope() {
    const m = new THREE.MeshStandardMaterial({ color: 0x7a1f2b, transparent: true, opacity: 0.55, roughness: 0.8, side: THREE.DoubleSide })
    const line = new THREE.LineBasicMaterial({ color: 0x4a0f18 })
    for (const e of site.envelopes) {
      const p = ccw(e.p)
      const lows = Math.min(...p.map(q => ground(q[0], q[1])))
      const z0 = Math.min(e.z0, lows)
      for (const g of [wallGeometry(p, z0, e.z1), capGeometry(p, e.z1)]) {
        const x = new THREE.Mesh(g, m); x.castShadow = true; this.gEnvelope.add(x)
        this.gEnvelope.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), line))
      }
    }
    // the two-family houses are part of both scenarios
    const plaster = new THREE.MeshStandardMaterial({ color: 0xefece4, roughness: 0.9, side: THREE.DoubleSide }), tile = new THREE.MeshStandardMaterial({ color: 0xa5563c, roughness: 0.9, side: THREE.DoubleSide })
    for (const b of site.buildings) if (b.kind === 'house') {
      const p = ccw(b.p)
      const w = new THREE.Mesh(wallGeometry(p, b.base - 1, b.eave!), plaster), r = new THREE.Mesh(hipRoof(p, b.eave!, b.top - b.eave!), tile)
      w.castShadow = r.castShadow = true; this.gEnvelope.add(w, r)
    }
  }
  /** the 32 two-family buildings of the alternative: walls to the eave and a pitched roof to the ridge of the section (+9.00) */
  private buildAlt() {
    for (const o of [...this.gAlt.children]) { this.gAlt.remove(o); (o as THREE.Mesh).geometry?.dispose() }
    this.altPlaster ??= new THREE.MeshStandardMaterial({ color: 0xf3f0e6, roughness: 0.9, side: THREE.DoubleSide })
    this.altTile ??= new THREE.MeshStandardMaterial({ color: 0xa5563c, roughness: 0.9, side: THREE.DoubleSide })
    for (const b of altPlayBuildings(this.state?.altPlay ?? ALT_DRAWN)) {
      const p = ccw(b.p)
      const w = new THREE.Mesh(wallGeometry(p, b.base, b.eave!), this.altPlaster), r = new THREE.Mesh(hipRoof(p, b.eave!, b.top - b.eave!), this.altTile)
      w.castShadow = r.castShadow = true; w.receiveShadow = true; this.gAlt.add(w, r)
    }
  }
  private buildRoad() {
    const pts = site.newRoad.map(q => V(q[0], q[1], ground(q[0], q[1]) + 0.35))
    const curve = new THREE.CatmullRomCurve3(pts)
    const sm = curve.getPoints(80)
    const len: number[] = [0]
    for (let i = 1; i < sm.length; i++) len.push(len[i - 1] + sm[i].distanceTo(sm[i - 1]))
    // trees along the road and in the open space: illustration only
    const trunk = new THREE.CylinderGeometry(0.25, 0.3, 3, 6), crown = new THREE.IcosahedronGeometry(2.4, 1)
    const tm = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 }), cm = new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 1 })
    const spots: Pt[] = []
    for (let i = 6; i < sm.length - 8; i += 9) {
      const t = sm[i + 1].clone().sub(sm[i]).normalize()
      spots.push([sm[i].x + t.z * 6.5, -sm[i].z + t.x * 6.5])
    }
    for (const z of site.zones) if (z.kind === 'open' && z.area > 1500) {
      const c = centroid(z.p)
      for (let k = 0; k < 9; k++) spots.push([c[0] + Math.cos(k * 2.4) * (8 + k * 2.6), c[1] + Math.sin(k * 2.4) * (6 + k * 2)])
    }
    for (const [x, y] of spots) {
      const h = ground(x, y)
      const a = new THREE.Mesh(trunk, tm), b = new THREE.Mesh(crown, cm)
      a.position.copy(V(x, y, h + 1.5)); b.position.copy(V(x, y, h + 4.6)); b.scale.y = 1.15
      a.castShadow = b.castShadow = true
      this.gRoad.add(a, b)
    }
    return { p: sm, len, total: len[len.length - 1] }
  }
  private buildCars() {
    const geo = new THREE.BoxGeometry(1.8, 1.4, 4.3)
    for (let i = 0; i < 90; i++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.3 }))
      mesh.castShadow = true; mesh.visible = false
      this.gCars.add(mesh)
      this.cars.push({ mesh, kind: '' })
    }
  }
  private buildWind() {
    const N = 1400
    this.windPts = new Float32Array(N * 2); this.windAge = new Float32Array(N)
    this.windPos = new Float32Array(N * 6); this.windCol = new Float32Array(N * 6)
    for (let i = 0; i < N; i++) { this.windPts[i * 2] = (Math.random() * 2 - 1) * 185; this.windPts[i * 2 + 1] = (Math.random() * 2 - 1) * 185; this.windAge[i] = Math.random() * 6 }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.windPos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.windCol, 3))
    this.windLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 }))
    this.windLines.frustumCulled = false
    this.gWind.add(this.windLines)
  }
  private buildLabels() {
    const mk = (text: string, at: THREE.Vector3, group: 'proposed' | 'always' | 'alt', cls = '') => {
      const el = document.createElement('div'); el.className = 'scene-label ' + cls; el.textContent = text
      this.labelLayer.appendChild(el); this.labels.push({ el, at, group })
    }
    for (const b of site.buildings) if (b.kind === 'apt') {
      const c = centroid(b.p)
      mk(`${b.floors} קומות · ${b.units} דירות`, V(c[0], c[1], b.top + 3), 'proposed')
    }
    for (const n of site.neighbours) if (n.name && n.dist < 220) mk(n.name, V(n.c[0], n.c[1], n.ground + n.h + 3), 'always', 'quiet')
    mk('צפון', V(0, 235, ground(0, 235) + 8), 'always', 'north')
    for (const [k, q] of Object.entries(altRaw.labels)) mk(`מקבץ ${k} · 8 דירות`, V(q[0], q[1], ground(q[0], q[1]) + 12), 'alt')
    { const c = centroid(altRaw.community.building); mk('מבנה קהילה · גובה לא צוין', V(c[0], c[1], ground(c[0], c[1]) + 3), 'alt'); const t = centroid(altRaw.tennis.court); mk('מגרש טניס', V(t[0], t[1], ground(t[0], t[1]) + 3), 'alt') }
    // one label per house beside the plan (its address), and one for the chosen house; the text is filled in apply()
    for (const n of site.neighbours) if (!n.public && n.dist < 60) { mk('', V(n.c[0], n.c[1], n.ground + n.h + 2), 'always', 'addr'); this.labels[this.labels.length - 1].id = n.id }
    mk('', V(0, 0, 0), 'always', 'home'); this.homeLabel = this.labels[this.labels.length - 1]
  }

  /* ---------------- state ---------------- */
  set(patch: Partial<SceneState>) {
    const prev = this.state
    this.state = { ...prev, ...patch }
    if (prev.scenario !== this.state.scenario || prev.ground !== this.state.ground) this.drawGround()
    if (JSON.stringify(prev.altPlay ?? null) !== JSON.stringify(this.state.altPlay ?? null)) this.buildAlt()
    this.apply()
  }
  private apply() {
    const s = this.state
    this.gProposed.visible = s.scenario === 'appendix'
    this.gEnvelope.visible = s.scenario === 'envelope'
    this.gAlt.visible = s.scenario === 'alt'
    this.gRoad.visible = s.scenario !== 'existing' && s.scenario !== 'alt'
    this.gCars.visible = s.traffic && s.scenario !== 'existing' && s.scenario !== 'alt'
    this.gWind.visible = s.wind
    for (const l of this.labels) l.el.style.display = s.labels && (l.group === 'always' || (l.group === 'alt' ? s.scenario === 'alt' : s.scenario !== 'existing' && s.scenario !== 'alt')) ? '' : 'none'
    // a cluster that was taken out of the play loses its label
    for (const l of this.labels) if (l.group === 'alt' && s.altPlay?.off.some(k => l.el.textContent?.startsWith(`מקבץ ${k} `))) l.el.style.display = 'none'
    for (const l of this.labels) if (l.id) { const t = l.id === s.home ? '' : s.addr?.[l.id] ?? ''; l.el.textContent = t; if (!t) l.el.style.display = 'none' }
    // sun
    const sun = sunAt(israelTime(s.month, s.day, s.hour))
    const up = Math.max(0, Math.sin(sun.alt))
    const d = new THREE.Vector3(sun.dir[0], Math.max(sun.dir[2], 0.02), -sun.dir[1]).normalize()
    this.sun.position.copy(this.sun.target.position).addScaledVector(d, 700)
    this.sun.intensity = sun.alt > 0 ? 0.6 + 3.2 * Math.pow(up, 0.55) : 0
    const warm = new THREE.Color(0xffb070).lerp(new THREE.Color(0xfff6e8), Math.min(1, up * 2.2))
    this.sun.color.copy(warm)
    this.hemi.intensity = 0.18 + 0.85 * Math.min(1, Math.max(0, sun.alt + 0.1) * 2.5)
    const sky = new THREE.Color(0x0b1220).lerp(new THREE.Color(0xf0b98a), Math.min(1, Math.max(0, sun.alt + 0.12) * 5)).lerp(new THREE.Color(0xbfd9f2), Math.min(1, Math.max(0, sun.alt) * 3))
    this.scene.background = sky
    ;(this.scene.fog as THREE.Fog).color.copy(sky)
    // home marker
    const h = s.home ? site.neighbours.find(n => n.id === s.home) : null
    this.homeMarker.visible = !!h
    if (h) this.homeMarker.position.copy(V(h.c[0], h.c[1], h.ground + h.h + 6))
    // the chosen house always carries its address, with or without the other labels
    this.homeLabel.el.textContent = h ? s.homeText ?? '' : ''
    this.homeLabel.el.style.display = h && s.homeText ? '' : 'none'
    if (h) this.homeLabel.at.copy(V(h.c[0], h.c[1], h.ground + h.h + 11))
    // wind field
    if (s.wind) {
      const key = s.scenario + '|' + s.windFrom
      if (key !== this.flowKey) { this.flowKey = key; this.flow = solveFlow(s.scenario, s.windFrom) }
    }
  }
  setView(id: string, instant = false) {
    // a closer aerial view for the low buildings of the alternative
    const v = id === 'alt' ? { id, label: '', pos: [-70, -170, 95] as [number, number, number], look: [5, 5, 4] as [number, number, number] } : VIEWS.find(x => x.id === id) ?? VIEWS[0]
    const eye = v.pos[2] === 0
    const pos = V(v.pos[0], v.pos[1], eye ? ground(v.pos[0], v.pos[1]) + 1.7 : H0 + v.pos[2] + 20)
    const look = V(v.look[0], v.look[1], H0 + v.look[2] + (eye ? 10 : 0))
    this.flyTo(pos, look, instant)
  }
  /** stand in front of a neighbour's house, facing the plan */
  viewFrom(n: Neighbour) {
    const c = centroid(site.boundary)
    const dx = c[0] - n.c[0], dy = c[1] - n.c[1], l = Math.hypot(dx, dy) || 1
    const x = n.c[0] + (dx / l) * 9, y = n.c[1] + (dy / l) * 9
    // the nearest apartment building is what fills the view
    let best = site.buildings[0], bd = 1e9
    for (const b of site.buildings) if (b.kind === 'apt') { const q = centroid(b.p); const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = b } }
    const q = centroid(best.p)
    this.flyTo(V(x, y, n.ground + 4.5), V(q[0], q[1], (best.top + best.base) / 2 + 3))
  }
  private flyTo(pos: THREE.Vector3, look: THREE.Vector3, instant = false) {
    if (instant) { this.camera.position.copy(pos); this.controls.target.copy(look); this.controls.update(); return }
    this.fly = { from: this.camera.position.clone(), to: pos, lf: this.controls.target.clone(), lt: look, t: 0 }
  }
  private pick = (e: MouseEvent) => {
    const r = this.renderer.domElement.getBoundingClientRect()
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    const rc = new THREE.Raycaster(); rc.setFromCamera(m, this.camera)
    const hit = rc.intersectObjects(this.neighbourMeshes, false)[0]
    if (hit?.object.userData.id) this.onPick?.(hit.object.userData.id)
  }
  screenshot(): string { this.render(); return this.renderer.domElement.toDataURL('image/jpeg', 0.92) }

  /* ---------------- loop ---------------- */
  private resize = () => {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 600
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  private step(dt: number) {
    const s = this.state
    if (this.fly) {
      this.fly.t = Math.min(1, this.fly.t + dt / 1.6)
      const k = this.fly.t < 0.5 ? 2 * this.fly.t * this.fly.t : 1 - Math.pow(-2 * this.fly.t + 2, 2) / 2
      this.camera.position.lerpVectors(this.fly.from, this.fly.to, k)
      this.controls.target.lerpVectors(this.fly.lf, this.fly.lt, k)
      if (this.fly.t >= 1) this.fly = null
    }
    if (this.gCars.visible) {
      // the same simulation as the traffic page: the plan road, the connector, the existing roundabout and its streets
      // a uniform time-lapse, eight times real time: arrivals and movement are sped up together, so the gaps between cars stay true
      for (let left = Math.min(dt, 0.05) * 8; left > 1e-6; left -= 0.1) this.sim.step(Math.min(0.1, left), { perHour: s.carsPerHour, pOut: 0.75, bgPerHour: 100, compress: 1 })
      const COL: Record<string, number> = { 'plan-out': 0xf3c623, 'plan-in': 0xf2f2f0, bg: 0x6f7780 }
      this.cars.forEach((c, i) => {
        const o = this.sim.cars[i]
        c.mesh.visible = !!o
        if (!o) return
        if (c.kind !== o.kind) { c.kind = o.kind; (c.mesh.material as THREE.MeshStandardMaterial).color.setHex(COL[o.kind]) }
        c.mesh.position.copy(V(o.x, o.y, ground(o.x, o.y) + 0.8))
        c.mesh.rotation.y = Math.atan2(o.hx, -o.hy)
      })
    }
    if (this.gWind.visible && this.flow) {
      const N = this.windAge.length, f = this.flow
      for (let i = 0; i < N; i++) {
        let x = this.windPts[i * 2], y = this.windPts[i * 2 + 1]
        const [u, v, r] = sampleFlow(f, x, y)
        this.windAge[i] -= dt
        if (this.windAge[i] < 0 || Math.abs(x) > 188 || Math.abs(y) > 188 || r < 0.02) {
          x = (Math.random() * 2 - 1) * 186; y = (Math.random() * 2 - 1) * 186; this.windAge[i] = 3 + Math.random() * 5
        } else { x += u * 22 * dt; y += v * 22 * dt }
        this.windPts[i * 2] = x; this.windPts[i * 2 + 1] = y
        const h = ground(x, y) + 2.2 - H0
        const o = i * 6
        this.windPos[o] = x; this.windPos[o + 1] = h; this.windPos[o + 2] = -y
        this.windPos[o + 3] = x - u * 5; this.windPos[o + 4] = h; this.windPos[o + 5] = -(y - v * 5)
        // calm = blue, unchanged = white, accelerated = red
        const cr = r > 1 ? 1 : 0.35 + 0.65 * r, cg = r > 1 ? Math.max(0.2, 1 - (r - 1) * 1.6) : 0.55 + 0.45 * r, cb = r > 1 ? Math.max(0.15, 1 - (r - 1) * 1.8) : 1
        this.windCol[o] = this.windCol[o + 3] = cr; this.windCol[o + 1] = this.windCol[o + 4] = cg; this.windCol[o + 2] = this.windCol[o + 5] = cb
      }
      this.windLines.geometry.attributes.position.needsUpdate = true
      this.windLines.geometry.attributes.color.needsUpdate = true
    }
  }
  private render() {
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
    const w = this.el.clientWidth, h = this.el.clientHeight
    for (const l of this.labels) {
      if (l.el.style.display === 'none') continue
      const p = l.at.clone().project(this.camera)
      const vis = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05
      l.el.style.opacity = vis ? '1' : '0'
      if (vis) l.el.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2) * w}px,${((1 - p.y) / 2) * h}px)`
    }
  }
  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    this.step(Math.min(0.05, this.clock.getDelta()))
    this.render()
  }
  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    this.renderer.domElement.removeEventListener('dblclick', this.pick)
    this.controls.dispose(); this.renderer.dispose()
    this.el.innerHTML = ''
  }
}
export type { Part }
