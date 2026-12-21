/** A small scene that draws one clause of the instructions as a measured object.
 *  It is a concept drawing: the measures are the printed ones, the rest (equal storey heights, a person for scale) is said beside it. */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Spec } from '../lib/horaotModels'

export type ClauseView = 'iso' | 'plan' | 'front' | 'section'

const INK = 0x1d1d1b, ACC = 0x7a1f2b, GRN = 0x2e6b3a, AMB = 0xb68a00, RED = 0xb3261e
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export class ClauseScene {
  private r: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(36, 1, 0.1, 2000)
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000)
  private cur: THREE.Camera = this.cam
  private ctl!: OrbitControls
  private view: ClauseView = 'iso'
  private isoDir = V(0.9, 0.62, 1.15)
  private use = new THREE.Box3()
  private clip = new THREE.Plane(V(0, 0, -1), 0)
  private caps: THREE.Object3D[] = []
  private g = new THREE.Group()
  private u = 1
  private raf = 0
  private ro: ResizeObserver

  constructor(private el: HTMLElement) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.appendChild(this.r.domElement)
    this.r.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'
    this.scene.add(this.g)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8b8, 1.5))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-30, 60, 40); this.scene.add(sun)
    this.r.localClippingEnabled = true
    this.bind(this.cam)
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(el)
    this.size()
    const loop = () => { this.raf = requestAnimationFrame(loop); this.ctl.update(); this.r.render(this.scene, this.cur) }
    loop()
  }

  private size() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 300
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
    if (this.view !== 'iso' && !this.use.isEmpty()) this.frame()
  }
  /** one OrbitControls per camera: the perspective one rotates, the flat views (plan, front, section) only pan and zoom */
  private bind(cam: THREE.Camera) {
    this.ctl?.dispose()
    this.cur = cam
    this.ctl = new OrbitControls(cam, this.r.domElement)
    this.ctl.enableDamping = true; this.ctl.dampingFactor = 0.08
    this.ctl.autoRotateSpeed = 1.6
    this.ctl.addEventListener('start', () => { this.ctl.autoRotate = false })
  }
  private hatch() {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32); g.strokeStyle = '#33332f'; g.lineWidth = 2.2
    g.beginPath(); g.moveTo(-4, 36); g.lineTo(36, -4); g.moveTo(-4, 20); g.lineTo(20, -4); g.moveTo(12, 36); g.lineTo(36, 12); g.stroke()
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t
  }
  setView(v: ClauseView) { this.view = v; this.frame() }
  /** frame the whole drawing in the current view; section cuts the solids through their middle */
  private frame() {
    const c = this.use.getCenter(V(0, 0, 0)), diag = this.use.getSize(V(0, 0, 0)).length()
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.g.traverse(o => {
      if (!o.userData.clip) return
      const m = (o as THREE.Mesh).material as THREE.Material
      m.clippingPlanes = this.view === 'section' ? [this.clip] : null
      if ((o as THREE.Mesh).isMesh) m.side = this.view === 'section' ? THREE.DoubleSide : THREE.FrontSide
      m.needsUpdate = true
    })
    this.clip.constant = c.z
    this.caps.forEach(o => { this.g.remove(o); (o as THREE.Mesh).geometry.dispose() }); this.caps = []
    if (this.view === 'section') {
      const hatch = this.hatch()
      this.g.children.slice().forEach(o => {
        const cut = o.userData.cut as { w: number; h: number; d: number; x: number; y: number; z: number; opacity: number } | undefined
        if (!cut || Math.abs(c.z - cut.z) > cut.d / 2) return
        const t = hatch.clone(); t.needsUpdate = true; t.repeat.set(cut.w / (1.4 * this.u), cut.h / (1.4 * this.u))
        const cap = new THREE.Mesh(new THREE.PlaneGeometry(cut.w, cut.h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: cut.opacity < 0.6 ? 0.45 : 0.9, side: THREE.DoubleSide }))
        cap.position.set(cut.x, cut.y, c.z + 0.02); cap.userData.ground = true; this.g.add(cap); this.caps.push(cap)
      })
    }
    if (this.view === 'iso') {
      this.bind(this.cam)
      this.cam.position.copy(c.clone().add(this.isoDir.clone().normalize().multiplyScalar(diag * 1.5)))
      this.ctl.target.copy(c); this.ctl.update(); this.ctl.autoRotate = !calm
      return
    }
    this.bind(this.ortho)
    this.ctl.enableRotate = false; this.ctl.screenSpacePanning = true
    const plan = this.view === 'plan'
    this.ortho.up.copy(plan ? V(0, 0, -1) : V(0, 1, 0))
    this.ortho.position.copy(c.clone().add(plan ? V(0, 1, 0).multiplyScalar(diag * 2) : V(0, 0, 1).multiplyScalar(diag * 2)))
    this.ortho.lookAt(c); this.ortho.updateMatrixWorld()
    const inv = this.ortho.matrixWorldInverse
    const b = new THREE.Box3()
    for (const x of [this.use.min.x, this.use.max.x]) for (const y of [this.use.min.y, this.use.max.y]) for (const z of [this.use.min.z, this.use.max.z]) b.expandByPoint(V(x, y, z).applyMatrix4(inv))
    const w = b.max.x - b.min.x, h = b.max.y - b.min.y, asp = (this.el.clientWidth || 300) / (this.el.clientHeight || 300)
    const hh = Math.max(h, w / asp) / 2 * 1.1, cx = (b.max.x + b.min.x) / 2, cy = (b.max.y + b.min.y) / 2
    this.ortho.left = cx - hh * asp; this.ortho.right = cx + hh * asp; this.ortho.top = cy + hh; this.ortho.bottom = cy - hh
    this.ortho.zoom = 1; this.ortho.updateProjectionMatrix()
    this.ctl.target.copy(c); this.ctl.update(); this.ctl.autoRotate = false
  }

  /* ----- drawing helpers ----- */
  private add<T extends THREE.Object3D>(o: T): T { this.g.add(o); return o }
  private solid(w: number, h: number, d: number, x: number, y: number, z: number, color: number, opacity = 1, edge = INK, dashed = false) {
    const geo = new THREE.BoxGeometry(w, h, d)
    const m = this.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity > 0.6, roughness: 0.9 })))
    m.position.set(x, y, z); m.userData.clip = true; m.userData.cut = { w, h, d, x, y, z, opacity }
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), dashed ? new THREE.LineDashedMaterial({ color: edge, dashSize: 0.5 * this.u, gapSize: 0.3 * this.u }) : new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.8 }))
    if (dashed) e.computeLineDistances()
    e.position.copy(m.position); e.userData.clip = true; this.add(e)
    return m
  }
  private line(pts: THREE.Vector3[], color = INK, dashed = false, loop = false) {
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.6 * this.u, gapSize: 0.4 * this.u }) : new THREE.LineBasicMaterial({ color })
    const l = loop ? new THREE.LineLoop(geo, mat) : new THREE.Line(geo, mat)
    if (dashed) l.computeLineDistances()
    return this.add(l)
  }
  /** text that always faces the viewer */
  private tag(text: string, p: THREE.Vector3, color = '#1d1d1b', size = 1.5) {
    const c = document.createElement('canvas'); const g = c.getContext('2d')!
    const px = 40; g.font = `500 ${px}px Assistant, system-ui, sans-serif`; g.direction = 'rtl'
    const w = Math.ceil(g.measureText(text).width) + 28; c.width = w; c.height = px + 22
    g.font = `500 ${px}px Assistant, system-ui, sans-serif`; g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = 'rgba(255,255,255,.58)'; g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = color; g.fillRect(0, 0, 4, c.height)
    g.fillText(text, c.width / 2, c.height / 2 + 2)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }))
    s.userData.size = size; s.userData.aspect = c.width / c.height; const hh = size * this.u; s.scale.set(hh * c.width / c.height, hh, 1); s.position.copy(p); s.renderOrder = 10
    return this.add(s)
  }
  /** a measured distance: a line with end ticks and its value */
  private dim(a: THREE.Vector3, b: THREE.Vector3, text: string, color = ACC, tick = V(0, 0, 0), lab = V(0, 0, 0)) {
    this.line([a, b], color)
    const t = tick.lengthSq() ? tick : (Math.abs(b.y - a.y) > 0.01 ? V(0.5 * this.u, 0, 0) : V(0, 0.5 * this.u, 0))
    ;[a, b].forEach(p => this.line([p.clone().sub(t), p.clone().add(t)], color))
    // the value sits outside the drawing, joined to the measure by an arrow; show() puts it there
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const sp = this.tag(text, mid.clone().add(lab.clone().multiplyScalar(0.0)), '#' + color.toString(16).padStart(6, '0'))
    sp.userData.anchor = mid; sp.userData.color = color
    ;[[a, b], [b, a]].forEach(([p, q]) => { const d = q.clone().sub(p); if (d.length() < 0.01) return; const ah = this.add(new THREE.ArrowHelper(d.normalize(), p, Math.min(d.length() / 2, 1.2 * this.u), color, 0.7 * this.u, 0.35 * this.u)); ah.traverse(o => { o.userData.ground = true }) })
  }
  private ground(w: number, d: number, color = 0xe9e7de, opacity = 0.6) {
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })))
    m.rotation.x = -Math.PI / 2; m.userData.ground = true
    const gr = new THREE.GridHelper(Math.max(w, d), Math.round(Math.max(w, d) / 5), 0xbdb9a8, 0xdcd9cc); (gr.material as THREE.Material).transparent = true; (gr.material as THREE.Material).opacity = 0.5; gr.position.y = 0.01
    this.add(gr)
  }
  private person(x: number, z: number) {
    const m = new THREE.MeshStandardMaterial({ color: 0x33332f })
    const body = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.45, 10), m)); body.position.set(x, 0.72, z)
    const head = this.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), m)); head.position.set(x, 1.6, z)
  }

  /* ----- one builder per kind ----- */
  show(spec: Spec) {
    this.g.clear();
    let dir = V(0.9, 0.62, 1.15)
    switch (spec.kind) {
      case 'env': this.u = Math.max(spec.w, spec.h) / 24; this.env(spec); break
      case 'setback': this.u = 2; this.setback(spec); dir = V(0.25, 1.35, 0.75); break
      case 'gap': this.u = 1.4; this.gap(spec); break
      case 'retain': this.u = 0.6; this.retain(spec); break
      case 'basement': this.u = 0.45; this.basement(spec); dir = V(0.8, 0.5, 1.2); break
      case 'pergola': this.u = 0.28; this.pergola(spec); break
      case 'power': this.u = 1.6; this.power(spec); dir = V(0.5, 0.95, 1.1); break
      case 'tree': this.u = 0.5; this.tree(spec); break
    }
    // labels are sized against the solid parts, so they read about the same in every model
    const solids = new THREE.Box3()
    this.g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.ground) solids.expandByObject(o) })
    const k = solids.getSize(V(0, 0, 0)).length() * 0.064
    const use = new THREE.Box3(), mid = solids.getCenter(V(0, 0, 0)), arrows: THREE.Object3D[] = []
    use.copy(solids)
    const dims: THREE.Sprite[] = []
    this.g.traverse(o => {
      const sp = o as THREE.Sprite; if (!sp.isSprite) return
      const hh = k * (sp.userData.size / 1.5); sp.scale.set(hh * sp.userData.aspect, hh, 1)
      const an = sp.userData.anchor as THREE.Vector3 | undefined
      if (!an) return
      // push the value out of the drawing, along the side it measures
      const o2 = an.clone().sub(mid); o2.y = 0; if (o2.lengthSq() < 1e-6) o2.set(1, 0, 0); o2.normalize()
      const dist = Math.abs(o2.x) * sp.scale.x / 2 + Math.abs(o2.z) * sp.scale.y + k * 1.9
      sp.position.copy(an.clone().add(o2.multiplyScalar(dist))); sp.position.y = an.y + sp.scale.y * 0.9
      dims.push(sp)
    })
    // labels that would sit on each other are moved apart, up and towards the viewer, so that plan, front and 3D all separate them
    for (let it = 0; it < 8; it++) {
      let moved = false
      for (let i = 0; i < dims.length; i++) for (let j = 0; j < i; j++) {
        const a = dims[i], c = dims[j]
        const ox = (a.scale.x + c.scale.x) / 2 - Math.abs(a.position.x - c.position.x)
        const oy = (a.scale.y + c.scale.y) / 2 - Math.abs(a.position.y - c.position.y)
        const oz = (a.scale.y + c.scale.y) / 2 - Math.abs(a.position.z - c.position.z)
        if (ox > 0 && (oy > 0 || oz > 0)) { a.position.y += a.scale.y * 1.15; a.position.z += a.scale.y * 1.15; moved = true }
      }
      if (!moved) break
    }
    this.g.traverse(o => {
      const sp = o as THREE.Sprite; if (!sp.isSprite) return
      const an = sp.userData.anchor as THREE.Vector3 | undefined
      if (an) {
        const toA = an.clone().sub(sp.position), len = toA.length(), u = toA.clone().normalize()
        const start = sp.position.clone().add(u.clone().multiplyScalar(Math.min(len * 0.7, (Math.abs(u.x) * sp.scale.x + Math.abs(u.y) * sp.scale.y) / 2 + 0.05)))
        const L = start.distanceTo(an)
        if (L > 0.05) arrows.push(new THREE.ArrowHelper(an.clone().sub(start).normalize(), start, L, sp.userData.color, Math.min(L * 0.5, k * 0.9), k * 0.4))
      }
      const h = V(sp.scale.x / 2, sp.scale.y / 2, 0); use.expandByPoint(sp.position.clone().add(h)); use.expandByPoint(sp.position.clone().sub(h))
    })
    arrows.forEach(a => { a.traverse(o => { o.userData.ground = true }); this.g.add(a) })
    this.use.copy(use); this.isoDir = dir.clone()
    this.frame()
  }

  private env(s: Extract<Spec, { kind: 'env' }>) {
    const { w, d, h, above, below } = s
    const floorA = s.fromGround ? h / above : h / (above + below)
    const aboveH = s.fromGround ? h : floorA * above
    const floorB = s.fromGround ? 2.5 : floorA
    const belowH = floorB * below
    this.ground(w * 2.4, d * 3.2, 0xe9e7de, 0.5)
    this.solid(w, aboveH, d, 0, aboveH / 2, 0, 0xd9c9a8, 0.9)
    if (below) this.solid(w, belowH, d, 0, -belowH / 2, 0, 0x9aa3ad, 0.32, 0x55606b, true)
    // storey lines
    for (let i = 1; i < above; i++) this.line([V(-w / 2, i * floorA, d / 2), V(w / 2, i * floorA, d / 2), V(w / 2, i * floorA, -d / 2), V(-w / 2, i * floorA, -d / 2)], 0x8a8478, false, true)
    for (let i = 1; i < below; i++) this.line([V(-w / 2, -i * floorB, d / 2), V(w / 2, -i * floorB, d / 2), V(w / 2, -i * floorB, -d / 2), V(-w / 2, -i * floorB, -d / 2)], 0x55606b, true, true)
    // the entrance level
    this.line([V(-w / 2 - 2, 0, d / 2 + 2), V(w / 2 + 2, 0, d / 2 + 2), V(w / 2 + 2, 0, -d / 2 - 2), V(-w / 2 - 2, 0, -d / 2 - 2)], ACC, false, true)
    this.tag(s.fromGround ? 'קרקע סופית' : 'כניסה קובעת 0.00', V(w / 2 + 2, 0.9, d / 2 + 2), '#7a1f2b')
    // height
    const x0 = -w / 2 - 3.5, z0 = d / 2 + 1
    if (s.fromGround) {
      this.dim(V(x0, 0, z0), V(x0, h, z0), `${h} מ' מהקרקע הסופית`, ACC)
      if (s.street) {
        const sy = h - s.street
        this.solid(w, 0.5, 8, 0, sy - 0.25, d / 2 + 5, 0x55554f, 0.9)
        this.tag('מפלס הרחוב', V(0, sy + 1.2 * this.u, d / 2 + 5), '#55554f')
        this.dim(V(w / 2 + 3.5, sy, z0), V(w / 2 + 3.5, h, z0), `${s.street} מ' מהרחוב`, GRN)
      }
      this.dim(V(x0, -belowH, z0), V(x0, 0, z0), 'מרתף 2.5 מ\'', 0x55606b, V(0, 0, 0), V(-3 * this.u, 0, 0))
    } else {
      this.dim(V(x0, -belowH, z0), V(x0, h - belowH, z0), `${h} מ' מהקומה התחתונה`, ACC)
      this.tag(`${above} קומות מעל`, V(w / 2 + 3.5 * this.u, aboveH / 2, z0), '#1d1d1b')
      if (below) this.tag(`${below} קומות מתחת`, V(w / 2 + 3.5 * this.u, -belowH / 2, z0), '#55606b')
    }
    const top = s.fromGround ? h : aboveH
    if (s.roof) {
      this.solid(w * 0.28, s.roof, d * 0.34, w * 0.18, top + s.roof / 2, -d * 0.1, 0xe8b93c, 0.95, AMB)
      this.dim(V(w * 0.18 + w * 0.14 + 1.2, top, -d * 0.1), V(w * 0.18 + w * 0.14 + 1.2, top + s.roof, -d * 0.1), `מבנה גג ${s.roof} מ'`, AMB, V(0, 0, 0), V(5 * this.u, 0.8 * this.u, 0))
      this.tag('לא נכלל בגובה ובקומות', V(w * 0.18, top + s.roof + 1.8 * this.u, -d * 0.1), '#8a6a00')
    }
    if (s.person) { this.person(-w / 2 + 3, d / 2 + 3.5); this.tag('אדם 1.75 מ\' (הנחה)', V(-w / 2 + 3, 3.6, d / 2 + 3.5), '#33332f', 1.5) }
  }

  private setback(s: Extract<Spec, { kind: 'setback' }>) {
    const W = 44, D = 30
    this.ground(W + 24, D + 30, 0xe9e7de, 0.5)
    this.solid(W, 0.15, D, 0, 0.07, 0, 0xf5f0c0, 0.95, 0x8a8478)
    this.solid(W + 16, 0.2, 7, 0, 0.05, D / 2 + 4.5, 0x55554f, 0.9, 0x33332f)
    this.tag('דרך', V(W / 2 + 6, 1.2, D / 2 + 4.5), '#55554f')
    const bw = W - 2 * s.side, bd = D - s.front - s.back
    const cz = (s.back - s.front) / 2 * -1 + 0
    // plot: front edge at +D/2, the building is pushed back by `front`
    const bz = -D / 2 + s.back + bd / 2
    this.solid(bw, 9, bd, 0, 4.5, bz, 0xd9c9a8, 0.88)
    void cz
    const yd = 0.4
    this.dim(V(0, yd, D / 2), V(0, yd, D / 2 - s.front), `קדמי ${s.front} מ'`, ACC, V(0.8, 0, 0), V(0, 1.8, 0))
    this.dim(V(0, yd, -D / 2), V(0, yd, -D / 2 + s.back), `אחורי ${s.back} מ'`, GRN, V(0.8, 0, 0), V(0, 1.8, 0))
    this.dim(V(-W / 2, yd, 0), V(-W / 2 + s.side, yd, 0), `צידי ${s.side} מ'`, AMB, V(0, 0, 0.8), V(-5, 1.8, 0))
    this.dim(V(W / 2, yd, 0), V(W / 2 - s.side, yd, 0), `צידי ${s.side} מ'`, AMB, V(0, 0, 0.8), V(5, 1.8, 0))
    this.tag(s.name + ' · תרשים עקרוני', V(0, 12, -D / 2 - 3), '#1d1d1b', 1.7)
  }

  private gap(s: Extract<Spec, { kind: 'gap' }>) {
    const bw = 14, bd = 18, h = s.h
    const x1 = -(bw + s.wide / 2) , x2 = 0, x3 = bw / 2 + s.narrow + bw / 2
    // blocks: A [x1], B [x2 centre], C [x3]. Wide gap between A and B, narrow between B and C
    const ax = -(bw + s.wide), bx = 0, cx = bw + s.narrow
    void x1; void x2; void x3
    this.ground(100, 60, 0xe9e7de, 0.5)
    ;[ax, bx, cx].forEach(x => this.solid(bw, h, bd, x, h / 2, 0, 0xd9c9a8, 0.9))
    // windows on the facing walls of the wide gap only
    const win = (x: number, side: 1 | -1) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.8), new THREE.MeshBasicMaterial({ color: 0x3c5a73 })))
        m.position.set(x + side * (bw / 2 + 0.03), 3 + i * 4.2, -5 + j * 5); m.rotation.y = side * Math.PI / 2
      }
    }
    win(ax, 1); win(bx, -1)
    const y = h * 0.55
    this.dim(V(ax + bw / 2, y, bd / 2 + 1), V(bx - bw / 2, y, bd / 2 + 1), `${s.wide} מ' · עם פתחים`, GRN, V(0, 0.8, 0), V(0, 3.2, 0))
    this.dim(V(bx + bw / 2, y, bd / 2 + 1), V(cx - bw / 2, y, bd / 2 + 1), `${s.narrow} מ' · ללא פתחים`, RED, V(0, 0.8, 0), V(0, 3.2, 0))
    this.dim(V(ax - bw / 2 - 2, 0, bd / 2 + 1), V(ax - bw / 2 - 2, h, bd / 2 + 1), `${h} מ' (להמחשה)`, ACC)
    this.person(bx + bw / 2 + s.narrow / 2, bd / 2 + 1)
  }

  private retain(s: Extract<Spec, { kind: 'retain' }>) {
    this.ground(70, 40, 0xe9e7de, 0.55)
    const t = 0.7, wl = 7, x1 = -17, x2 = 0, x3 = 17
    this.solid(wl, s.wall, t, x1, s.wall / 2, 0, 0xb8b09c, 0.95)
    this.dim(V(x1 - wl / 2 - 1.5, 0, 0), V(x1 - wl / 2 - 1.5, s.wall, 0), `${s.wall} מ' ברצף`, GRN)
    // fence on the first wall
    for (let i = 0; i < 6; i++) this.solid(0.12, s.fence, 0.12, x1 - wl / 2 + 0.6 + i * 1.7, s.wall + s.fence / 2, 0.2, 0x5c5c55, 1)
    this.line([V(x1 - wl / 2 + 0.6, s.wall + s.fence, 0.2), V(x1 - wl / 2 + 0.6 + 5 * 1.7, s.wall + s.fence, 0.2)], 0x5c5c55)
    this.dim(V(x1 + wl / 2 + 0.8, s.wall, 0.6), V(x1 + wl / 2 + 0.8, s.wall + s.fence, 0.6), `גדר ${s.fence} מ'`, ACC, V(0, 0, 0), V(2.4, 0, 0))
    this.solid(wl, s.max, t, x2, s.max / 2, 0, 0xb8b09c, 0.95, AMB)
    this.dim(V(x2 - wl / 2 - 1.5, 0, 0), V(x2 - wl / 2 - 1.5, s.max, 0), `${s.max} מ' באישור המהנדס`, AMB)
    // above 7: two walls with a horizontal step
    const lo = 4.4, up = 4.4, st = 3.2
    this.solid(wl, lo, t, x3, lo / 2, 0, 0xb8b09c, 0.95)
    this.solid(wl, 0.25, st, x3, lo + 0.12, -st / 2 - t / 2, 0xcfc9b3, 0.95)
    this.solid(wl, up, t, x3, lo + up / 2, -st - t, 0xb8b09c, 0.95, RED)
    this.tag('מעל 7 מ\': דירוג אופקי', V(x3, lo + up + 2.6 * this.u, -st / 2), '#b3261e')
    this.person(x1 + 3, 2.2); this.tag('אדם 1.75 מ\' (הנחה)', V(x1 + 3, 3.4 * this.u + 1.8, 2.2), '#33332f', 1.5)
  }

  private basement(s: Extract<Spec, { kind: 'basement' }>) {
    const w = 14, d = 11
    this.ground(46, 34, 0xe9e7de, 0.38)
    const top = s.slab, bot = s.slab - s.h
    this.solid(w, s.h, d, 0, (top + bot) / 2, 0, 0x9aa3ad, 0.5, 0x55606b)
    this.solid(w, 6, d, 0, top + 3, 0, 0xd9c9a8, 0.9)
    // the light well: s.yard deep, its wall s.gap from the building wall, along the front
    const yw = s.gap, yl = 8
    const zf = d / 2 + yw / 2 + 0.3
    this.solid(yl, s.yard, yw, 0, -s.yard / 2, zf, 0x2d2d29, 0.78, INK)
    const xr = w / 2 + 3.2
    this.dim(V(xr, bot, 0), V(xr, top, 0), `מרתף ${s.h} מ'`, 0x55606b, V(0, 0, 0), V(2.4, 0, 0))
    this.dim(V(-xr, 0, 0), V(-xr, top, 0), `תקרה עד ${s.slab} מ' מעל הקרקע`, ACC, V(0, 0, 0), V(-3, 1.4, 0))
    this.dim(V(-yl / 2 - 1.2, 0, zf), V(-yl / 2 - 1.2, -s.yard, zf), `חצר אנגלית ${s.yard} מ'`, AMB, V(0, 0, 0), V(-3, -1.2, 2))
    this.dim(V(yl / 2 + 1, 0.2, d / 2), V(yl / 2 + 1, 0.2, d / 2 + s.gap + 0.3), `עד ${s.gap} מ' מהקיר`, GRN, V(0.4, 0, 0), V(3.2, 1.2, 0))
  }

  private pergola(s: Extract<Spec, { kind: 'pergola' }>) {
    const L = 6, Wd = 4, h = s.h
    this.ground(22, 16, 0xe9e7de, 0.55)
    const post = (x: number, z: number) => this.solid(0.2, h, 0.2, x, h / 2, z, 0x5c5c55)
    ;[[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => post(a * L / 2, b * Wd / 2))
    const slat = 0.14, gap = slat * s.open / (1 - s.open)
    const n = Math.floor(L / (slat + gap))
    for (let i = 0; i < n; i++) this.solid(slat, 0.1, Wd + 0.4, -L / 2 + i * (slat + gap) + slat / 2, h + 0.05, 0, 0x8a6a3a)
    this.solid(L + 0.2, 0.12, 0.14, 0, h - 0.06, Wd / 2, 0x5c5c55); this.solid(L + 0.2, 0.12, 0.14, 0, h - 0.06, -Wd / 2, 0x5c5c55)
    this.dim(V(-L / 2 - 1, 0, Wd / 2 + 0.5), V(-L / 2 - 1, h, Wd / 2 + 0.5), `גובה עד ${h} מ'`, ACC)
    this.tag(`לפחות ${Math.round(s.open * 100)}% פתוח`, V(0, h + 1.6, 0), '#2e6b3a', 1.9)
    this.tag('ללא קירות או סגירה בהיקף', V(0, 0.6, Wd / 2 + 1.6), '#b3261e', 1.5)
    this.person(L / 2 + 1.5, 0)
  }

  private power(s: Extract<Spec, { kind: 'power' }>) {
    const R = s.rings[s.rings.length - 1].r
    this.ground(R * 2.5, R * 2.5, 0xe9e7de, 0.5)
    ;[...s.rings].reverse().forEach((r, i) => {
      const ring = this.add(new THREE.Mesh(new THREE.RingGeometry(r.r - 0.35 * this.u, r.r, 96), new THREE.MeshBasicMaterial({ color: r.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })))
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03 + i * 0.01
      const fill = this.add(new THREE.Mesh(new THREE.CircleGeometry(r.r, 96), new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })))
      fill.rotation.x = -Math.PI / 2; fill.position.y = 0.02 + i * 0.01
    })
    const pole = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 10, 10), new THREE.MeshStandardMaterial({ color: 0x4a4a44 }))); pole.position.y = 5
    this.solid(5, 0.25, 0.25, 0, 9.4, 0, 0x4a4a44)
    s.rings.forEach((r, i) => {
      const a = (i % 2 ? 0.15 : 0.85) * Math.PI
      const p = V(Math.cos(a) * r.r, 0.4, Math.sin(a) * r.r)
      this.tag(r.label, p, '#' + r.color.toString(16).padStart(6, '0'), 1.5)
    })
    this.person(2, 2)
  }

  private tree(s: Extract<Spec, { kind: 'tree' }>) {
    this.ground(30, 30, 0xe9e7de, 0.55)
    const trunk = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 4, 10), new THREE.MeshStandardMaterial({ color: 0x6b5233 }))); trunk.position.y = 2
    const crown = this.add(new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 16), new THREE.MeshStandardMaterial({ color: 0x5f8f3e, transparent: true, opacity: 0.88 }))); crown.position.y = 6.2
    const ring = this.add(new THREE.Mesh(new THREE.RingGeometry(s.r - 0.12, s.r, 80), new THREE.MeshBasicMaterial({ color: ACC, side: THREE.DoubleSide }))); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04
    const fill = this.add(new THREE.Mesh(new THREE.CircleGeometry(s.r, 80), new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }))); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.03
    this.dim(V(0, 0.2, 0), V(s.r, 0.2, 0), `${s.r} מ' מהגזע`, ACC, V(0, 0, 0.4), V(0, 1.2, 0))
    this.tag('בנייה ופיתוח בהנחיית מומחה', V(0, 9.6, 0), '#7a1f2b', 1.5)
    this.tag('גידור קשיח ושילוט', V(-s.r - 1.5, 0.8, 0), '#33332f', 1.2)
    this.person(s.r + 1.8, 1.5)
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose()
    this.g.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose() }) })
    this.r.dispose(); this.r.domElement.remove()
  }
}
