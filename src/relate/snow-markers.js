// A single draw for the visible part of a private snow snapshot (#62), or a
// spot selected in the live graph (#383). No Relate handle on the render path.
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  OctahedronGeometry,
} from 'three'
import { snowHeight } from '../snowpack.js'
import { STEP } from '../terrain.js'
import { GLADE_LANES, LANES } from './lattice.js'

const range = 150
const tint = {
  ice: ['#05bfff', '#ffb22a'],
  well: ['#8e47e4', '#ff6171'],
  powder: ['#25e9c3', '#ff8b38'],
  goodLine: ['#5bd734', '#ffcf36'],
  shortcut: ['#076bff', '#ff6744'],
  crossing: ['#306ccc', '#ff8e8e'],
}

export const markerColor = ({ kind, source }) => tint[kind]?.[source === 'told' ? 1 : 0] ?? '#ff34ad'

export function snowMarkers(world) {
  if (world.mindMarkers) return world.mindMarkers
  const course = world.race.course
  let mesh, colors, spot
  let first, last
  const cells = new Map()
  const matrix = new Matrix4()
  const color = new Color()

  function create() {
    const width = LANES.length + GLADE_LANES.length * course.glades.length
    const size = width * ((2 * range) / STEP + 1)
    const geo = new OctahedronGeometry(0.51)
    colors = new InstancedBufferAttribute(new Float32Array(size * 4), 4)
    geo.setAttribute('color', colors)
    const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
    mesh = new InstancedMesh(geo, mat, size)
    mesh.frustumCulled = false
    world.raceObjects.add(mesh)
    // Warm the shader while the panel is open, before the race resumes.
    world.renderer?.compile(mesh, world.camera, world.scene)
    // Three defers shader reflection until first use. Query the linked
    // program here so the first marker draw need not wait on the GPU.
    world.renderer?.properties?.get(mat).currentProgram?.getUniforms()
  }

  function draw(d) {
    if (!mesh) return
    const lo = Math.ceil((d - range) / STEP)
    const hi = Math.floor((d + range) / STEP)
    if (lo === first && hi === last) return
    first = lo
    last = hi
    mesh.count = 0
    for (const row of spot ? [spot] : cells.values()) {
      const { station, lane, conf = 1 } = row
      if (station < lo || station > hi) continue
      const at = station * STEP
      const p = course.at(at)
      const i = lane - LANES.length
      const glade = i >= 0 && course.glades[Math.floor(i / GLADE_LANES.length)]
      const x = glade ? glade.offset(at) + GLADE_LANES[i % GLADE_LANES.length] : LANES[lane]
      if (x == null) continue
      const height =
        (glade ? glade.height(at) : snowHeight(course, p, x, at)) + (course.snow?.sample(at, x).height ?? 0)
      matrix.makeTranslation(p.x - p.dz * x, p.y + height + 0.83, p.z + p.dx * x)
      mesh.setMatrixAt(mesh.count, matrix)
      color.set(markerColor(row))
      colors.setXYZW(mesh.count++, color.r, color.g, color.b, Math.max(0.1, conf))
    }
    colors.needsUpdate = mesh.instanceMatrix.needsUpdate = true
    mesh.visible = !!mesh.count
  }

  function refresh() {
    if (!mesh && (spot || cells.size)) create()
    first = null
    draw(world.race.d)
  }

  return (world.mindMarkers = {
    draw,
    set(rows) {
      cells.clear()
      for (const row of rows) {
        const key = row.station + ':' + row.lane
        if ((cells.get(key)?.conf ?? -1) < row.conf) cells.set(key, row)
      }
      refresh()
    },
    highlight(row) {
      const key = /(?:^|@)r\d+:s(\d+):l(\d+)$/.exec(row?.spot ?? row?.key)
      const station = row?.station ?? Number(key?.[1])
      const lane = row?.lane ?? Number(key?.[2])
      spot = Number.isInteger(station) && Number.isInteger(lane) ? { ...row, station, lane } : null
      refresh()
    },
    dispose() {
      if (world.mindMarkers !== this) return
      world.mindMarkers = null
      mesh?.removeFromParent()
      mesh?.geometry.dispose()
      mesh?.material.dispose()
      mesh?.dispose()
      cells.clear()
    },
  })
}
