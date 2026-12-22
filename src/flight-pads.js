import * as T from 'three'
import { grow, paint } from './flight-mountain.js'
import { flatten } from './flight-snow.js'
import { RING_RADIUS } from './flight-sites.js'
import { mix } from './terrain.js'

// How flight rules 2's landing zones are drawn (#346, #348): rings sized by site, the toe-in bar,
// and a finely divided patch of snow over each raised shelf, whose edges the 2.5 m cells of the
// terrain mesh would round off. flightLandscape reaches it through the flight ground.
const BANDS = 4, // pieces across a painted ring or bar
  CELL = 0.5, // metres between the points of a raised shelf's patch
  APRON = 5, // metres of its sides the patch covers
  SKIRT = 3, // metres its rim drops below the snow
  PROUD = 0.02, // metres it stands over the surface, so the coplanar mesh stays under it
  // Metres over the surface where paint and shadows lie: the patch's 32-bit world coordinates,
  // tens of kilometres out, place it to within a centimetre or so.
  LAID = 0.05

// A rectangular frame, a by b metres from its centre to the middle of its band, turned to
// `heading`: the toe-in bar. Short pieces both ways, so it drapes over the snow.
function frame(a, b, width, heading) {
  const p = []
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  // A point on side k, t of the way along it and o metres out from the middle of the band.
  function at(k, t, o) {
    const [x0, z0] = corners[k],
      [x1, z1] = corners[(k + 1) % 4]
    p.push(mix(x0, x1, t) * (b + o), 0, mix(z0, z1, t) * (a + o))
  }
  for (let k = 0; k < 4; k++) {
    const n = Math.ceil(4 * (k % 2 ? a : b))
    for (let i = 0; i < n * BANDS; i++) {
      const j = i % n,
        o = (Math.floor(i / n) / BANDS - 0.5) * width
      for (const [t, r] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
        [1, 0],
      ])
        at(k, (j + t) / n, o + (r * width) / BANDS)
    }
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)).rotateY(-heading)
}

// The paint of a site's ring where rules 1 would draw one of `radius`: the same inset from this
// site's ring, or from the edge of its bar, which keeps its paint wholly on the bar.
export function outline(zone, radius, width) {
  const inset = RING_RADIUS - radius
  if (zone.kind === 'toe-in') {
    const { a, b } = zone.shape
    const out = (inset ? 0.9 : 0) + 0.65
    return frame(a - out, b - out, width, zone.site.heading)
  }
  const r = zone.ring - inset
  return new T.RingGeometry(r - width / 2, r + width / 2, 128, BANDS).rotateX(-Math.PI / 2)
}

function slab(zone, ground, material) {
  const { site, shape } = zone
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  const reach = APRON + CELL
  const a = (shape.r ?? shape.a) + reach,
    b = (shape.r ?? shape.b) + reach
  const rows = Math.round((2 * a) / CELL),
    cols = Math.round((2 * b) / CELL)
  const position = [],
    normal = [],
    index = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const u = i * CELL - a,
        v = j * CELL - b
      const x = site.x + u * s + v * c,
        z = site.z - u * c + v * s
      const drop = zone.outside(x, z) > APRON ? SKIRT : -PROUD
      position.push(x, ground.height(x, z) - drop, z)
      const up = ground.normal(x, z)
      normal.push(up.x, up.y, up.z)
      if (i === rows || j === cols) continue
      const k = i * (cols + 1) + j,
        l = k + cols + 1
      index.push(k, k + 1, l, k + 1, l + 1, l)
    }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  // Open snow throughout, as flight-terrain.js marks it.
  const biome = Array.from({ length: (position.length / 3) * 4 }, (_, i) => Number(i % 4 === 3))
  geometry.setAttribute('biome', new T.Float32BufferAttribute(biome, 4))
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Shelf ' + site.id
  return mesh
}

// Draw the raised shelves of `zones` and raise the terrain's own `height` to them, so the paint,
// the aircraft's shadow and the blown snow lie on what is seen.
export function dress(zones, ground, school, group, terrain, material) {
  ground.flatLight = flatten(material)
  // The snow, lakes and trees from the air (#361).
  Object.assign(ground, paint(material))
  ground.grow = grow(ground)
  const raised = zones.filter((zone) => zone.shape)
  for (const zone of raised) group.add(slab(zone, ground, material))
  // Flight school's boxes (#354).
  for (const { x, z } of school?.boxes ?? []) {
    const box = new T.Mesh(
      frame(school.box, school.box, 0.7, zones[0].site.heading),
      new T.MeshBasicMaterial({ color: 0xdbff19, polygonOffset: true, polygonOffsetFactor: -1 }),
    )
    box.position.set(x, ground.height(x, z) + 2 * LAID, z)
    group.add(box)
  }
  const { height } = terrain
  terrain.height = (x, z) => {
    const y = height(x, z)
    const zone = raised.find((zone) => zone.outside(x, z) <= APRON)
    return zone ? Math.max(y, ground.height(x, z) + LAID) : y
  }
}
