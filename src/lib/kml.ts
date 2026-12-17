import { site, toLonLat } from './site'
/** The massing as extruded polygons at absolute heights, for Google Earth */
export function kml(): string {
  const pm = (name: string, p: number[][], z: number, color: string) => {
    const ring = [...p, p[0]].map(q => { const [lon, lat] = toLonLat(q[0], q[1]); return `${lon.toFixed(7)},${lat.toFixed(7)},${z.toFixed(1)}` }).join(' ')
    return `<Placemark><name>${name}</name><Style><PolyStyle><color>${color}</color></PolyStyle><LineStyle><color>ff2b1f7a</color><width>1.5</width></LineStyle></Style><Polygon><extrude>1</extrude><altitudeMode>absolute</altitudeMode><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`
  }
  const b = site.buildings.flatMap(x => x.parts.map((part, i) => pm(`${x.label ?? x.id} ${i + 1}`, part.p, part.z1, x.kind === 'apt' ? 'e62b1f7a' : 'e64aa2c9')))
  const [lon, lat] = toLonLat(0, 0)
  const edge = [...site.boundary, site.boundary[0]].map(q => { const [lo, la] = toLonLat(q[0], q[1]); return `${lo.toFixed(7)},${la.toFixed(7)},0` }).join(' ')
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>תכנית 214-3-30 הר אדר, נפחי הבינוי לפי נספח הבינוי המנחה</name><LookAt><longitude>${lon}</longitude><latitude>${lat}</latitude><altitude>860</altitude><heading>60</heading><tilt>62</tilt><range>420</range><altitudeMode>absolute</altitudeMode></LookAt><Placemark><name>גבול התכנית</name><Style><LineStyle><color>ffd66f1c</color><width>3</width></LineStyle></Style><LineString><tessellate>1</tessellate><coordinates>${edge}</coordinates></LineString></Placemark>${b.join('')}</Document></kml>`
}
export function downloadKml() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([kml()], { type: 'application/vnd.google-earth.kml+xml' }))
  a.download = 'har-adar-214-3-30.kml'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
