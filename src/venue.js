import * as T from 'three'
import { rangeLanes, shelterWidth } from './range-bank.js'
import { LOOP } from './race.js'

// The race venue (#168): start house and gates, range mats and target shelters, the finish arch,
// timing board, podium, fencing, crowd cards and fork signs, placed from course data. Pieces come
// from src/assets/models/venue.glb (scripts/venue.py), one mesh each with one shared material.
// Each site (the start, each range, each fork, the finish) instances its pieces, so a site out
// of view costs nothing and one in view costs a draw call per kind of piece. Sites cast shadows
// only within SHADOW_WITHIN metres of the camera.
export const PIECES = [
  'StartHouse',
  'StartGate',
  'FinishArch',
  'TimingBoard',
  'Fence',
  'RangeMat',
  'TargetShelter',
  'Podium',
  'ForkSign',
  'SignShortcut',
  'SignAir',
  'SignSafe',
  'CrowdCard',
]
export const SHADOW_WITHIN = 70
// Metres from the course line to the fences, and to the crowd behind them.
const FENCE = 11.5
export const CROWD = 13.5
const SIGNS = { shortcut: 'SignShortcut', air: 'SignAir', safe: 'SignSafe' }

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const upAxis = vec(0, 1, 0)

// The pieces of a loaded venue.glb scene, by name: { geometry, material }.
export function venuePieces(scene) {
  const pieces = {}
  scene.traverse((m) => {
    if (m.isMesh && PIECES.includes(m.name)) pieces[m.name] = { geometry: m.geometry, material: m.material }
  })
  for (const name of PIECES) if (!pieces[name]) throw new Error('venue.glb lacks ' + name)
  return pieces
}

// The sides of the course a field's penalty loops are on (#317): a loop on each side of the
// course with a lane, the right for a rider alone in the centre.
export const loopSides = (field) => (field > 1 ? [-1, 1] : [1])
// Metres across from a penalty loop's centre to its fence, outside the oval.
export const LOOP_FENCE = LOOP.radius + 0.6

// Where a piece stands: d along the course, x across it, turn about the vertical in radians, an
// optional vertical stretch and width, and the height of the ground there. loops: each range has
// its penalty loops (#317), fenced on the outside. graded: the graded range (#318) draws its own
// bank 50 m out, a plate per lane, so the 10 m bank's shelter, which would stand in the line of
// sight, is left out. lanes: the field races rules with lanes, so under the 10 m bank each rider
// shoots at a bank of its own (#264).
export function placements(course, field = 1, loops = false, graded = false, lanes = false) {
  const sites = []
  const site = (name, d) => {
    const s = { name, d, items: [] }
    sites.push(s)
    return s
  }
  const put = (s, piece, d, x, turn = 0, stretch = 1, across = 1) =>
    s.items.push({ piece, d, x, turn, stretch, across })
  // Fence segments from `from` to `to`, leaving a gap of 3 m either side of `clear`.
  const fences = (s, from, to, clear = null) => {
    for (let d = from + 2; d <= to - 2; d += 4)
      if (clear === null || Math.abs(d - clear) > 3) for (const x of [-FENCE, FENCE]) put(s, 'Fence', d, x)
  }
  const crowd = (s, ds) => {
    for (const d of ds) {
      put(s, 'CrowdCard', d, -CROWD, 0)
      put(s, 'CrowdCard', d, CROWD, Math.PI)
    }
  }

  const start = site('start', 0)
  for (const x of rangeLanes(field)) put(start, 'StartGate', 0.6, x)
  put(start, 'StartHouse', 3, FENCE + 2.5)
  fences(start, -6, 34)
  crowd(start, [12, 24])

  course.ranges.forEach((d, i) => {
    const s = site('range ' + (i + 1), d)
    for (const x of rangeLanes(field)) put(s, 'RangeMat', d, x)
    // The target bank hangs 10 m ahead at the range's own height; the shelter frames it, and under
    // lanes spans every lane's bank (#264). Rules 1 keeps one bank, so the shelter keeps its width.
    if (!graded) {
      const drop = Math.max(0, course.at(d).y - course.at(d + 10).y)
      put(s, 'TargetShelter', d + 10, 0, 0, (4.08 + drop) / 4.08, lanes ? shelterWidth(field) : 1)
      s.items.at(-1).height = course.at(d).y - drop
    }
    if (loops)
      for (const side of loopSides(field)) put(s, 'Fence', d - LOOP.back, side * (LOOP.out + LOOP_FENCE))
  })

  for (const wood of course.glades) {
    const s = site('fork ' + (wood.i + 1), wood.enter)
    const d = Math.max(0, wood.enter - 28)
    const x = wood.side * (FENCE - 1)
    put(s, 'ForkSign', d, x)
    put(s, SIGNS[wood.type] ?? 'SignSafe', d, x)
  }

  const end = course.length
  const finish = site('finish', end)
  put(finish, 'FinishArch', end, 0)
  put(finish, 'TimingBoard', end + 6, -FENCE - 3, -0.35)
  put(finish, 'Podium', end + 18, FENCE + 4, -0.5)
  fences(finish, end - 40, end + 24, end)
  crowd(finish, [end - 30, end - 18, end + 8])
  return sites
}

// parent: the race group. course: the race's course. ground(d, point): the snow height at a point,
// or null off the snow. pieces: from venuePieces. loops: lay the penalty loops (#317). graded: the
// graded range's own bank (#318). Returns { sites, update(camera), setField(n, lanes), dispose() }.
export function venue(parent, course, ground, pieces, loops = false, graded = false) {
  const root = new T.Group()
  root.name = 'Venue'
  parent.add(root)
  const matrix = new T.Matrix4()
  const rotation = new T.Quaternion()
  const scale = vec()
  let built = []

  function build(field, lanes) {
    // An InstancedMesh holds its own instance buffers; the pieces' geometry and material stay.
    for (const s of built)
      for (const m of s.meshes) {
        m.removeFromParent()
        m.dispose()
      }
    built = placements(course, field, loops, graded, lanes).map((s) => {
      const groups = new Map()
      for (const item of s.items) {
        if (!groups.has(item.piece)) groups.set(item.piece, [])
        groups.get(item.piece).push(item)
      }
      const centre = vec()
      const meshes = [...groups].map(([name, items]) => {
        const { geometry, material } = pieces[name]
        const mesh = new T.InstancedMesh(geometry, material, items.length)
        mesh.name = 'Venue ' + s.name + ' ' + name
        items.forEach((item, i) => {
          const p = course.at(item.d)
          const at = vec(p.x - p.dz * item.x, p.y, p.z + p.dx * item.x)
          at.y = item.height ?? ground(item.d, at) ?? p.y
          rotation.setFromAxisAngle(upAxis, p.yaw + item.turn)
          mesh.setMatrixAt(i, matrix.compose(at, rotation, scale.set(item.across, item.stretch, 1)))
          centre.add(at)
        })
        mesh.computeBoundingSphere()
        mesh.castShadow = false
        mesh.receiveShadow = true
        root.add(mesh)
        return mesh
      })
      centre.divideScalar(s.items.length)
      return { name: s.name, centre, meshes, shadow: false }
    })
  }
  let field = 1,
    laned = false
  build(field, laned)

  return {
    root,
    get sites() {
      return built
    },
    // The start gates and range mats follow the field's lanes, and under rules with lanes the
    // target shelters widen to span every bank.
    setField(n, lanes = false) {
      n = Math.max(1, n)
      if (n !== field || lanes !== laned) build((field = n), (laned = lanes))
    },
    update(camera) {
      for (const s of built) {
        const shadow = s.centre.distanceTo(camera.position) < SHADOW_WITHIN
        if (shadow === s.shadow) continue
        s.shadow = shadow
        for (const m of s.meshes) m.castShadow = shadow
      }
    },
    dispose() {
      for (const s of built) for (const m of s.meshes) m.dispose()
      root.removeFromParent()
      const seen = new Set()
      for (const { geometry, material } of Object.values(pieces))
        for (const r of [geometry, material]) if (!seen.has(r)) seen.add(r) && r.dispose()
    },
  }
}
