// Outline check for the skier's lower levels and impostor (#171). Loaded in the page by
// scripts/skier-outline.mjs from the dev server. Each sample renders the full skier and a
// lower level at the same pose, distance and heading, then measures how far each outline
// pixel of one lies from the other's outline, in 1080p pixels. The levels are compared with
// the full skier 4× supersampled. The impostor's alpha cut depends on the mip level, so it
// and the full skier it replaces are both drawn at 1×, as the game draws them.
import * as T from 'three'
import { natureLoader } from '../src/nature.js'
import { skier } from '../src/rider.js'
import { skierCopy } from '../src/scene-assets.js'
import { impostor, impostorAtlas } from '../src/impostor.js'
import { flight, moves } from '../src/freestyle.js'
import url from '../src/assets/models/skier.glb?url'

const SS = 4
const WIN = 160 * SS
// A 60° view at 1080p, 6° above the rider, as the chase camera sees a rival ahead.
const camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 2000)
const ELEVATION = 0.105

function rng(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// Seeded carves and tucks at any lean, two landings and four tricks in the air.
function samples() {
  const rand = rng(7)
  const states = []
  for (let i = 0; i < 18; i++) {
    const turn = rand() * 2 - 1
    states.push({ speed: 24, turn, v: turn * 10, tuck: rand() < 0.3 ? 1 : 0, landing: 0 })
  }
  for (const impact of [
    { t: 0.1, speed: 20, stomp: true },
    { t: 0.2, speed: 14 },
  ])
    states.push({ speed: 24, turn: 0, tuck: 0, landing: 0, impact })
  for (const type of ['grab', 'spin', 'flip', 'daffy']) {
    const air = flight(30, { large: true }, true, 4.5, 180)
    air.rot.push({ type, t: 0.7, end: 0.7 + moves[type].duration, side: 1 })
    air.t = 0.7 + moves[type].duration * (0.3 + 0.4 * rand())
    states.push({ speed: 30, turn: 0, tuck: 0, landing: 0, air })
  }
  return states.map((state) => ({ state, heading: rand() * Math.PI * 2, t: 1 + rand() }))
}

function morph(m, r, grow) {
  const out = new Uint8Array(m.length)
  const disk = []
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) disk.push([dx, dy])
  for (let y = 0; y < WIN; y++)
    for (let x = 0; x < WIN; x++) {
      let hit = false
      for (const [dx, dy] of disk) {
        const u = x + dx
        const v = y + dy
        const s = u >= 0 && v >= 0 && u < WIN && v < WIN && m[v * WIN + u] === 1
        if (grow ? s : !s) {
          hit = true
          break
        }
      }
      out[y * WIN + x] = grow ? +hit : +!hit
    }
  return out
}

// Islands under 2 px² at 1080p are specks: a pole tip that flickers in and out at any level.
function despeck(m) {
  const seen = new Uint8Array(m.length)
  const islands = []
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i]) continue
    const island = [i]
    seen[i] = 1
    for (let k = 0; k < island.length; k++) {
      const x = island[k] % WIN
      const y = (island[k] - x) / WIN
      for (const [u, v] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        const n = v * WIN + u
        if (u >= 0 && v >= 0 && u < WIN && v < WIN && m[n] && !seen[n]) {
          seen[n] = 1
          island.push(n)
        }
      }
    }
    islands.push(island)
  }
  const biggest = Math.max(0, ...islands.map((i) => i.length))
  for (const island of islands)
    if (island.length < 2 * SS * SS && island.length < biggest) for (const j of island) m[j] = 0
  return m
}

function edge(m) {
  const at = (u, v) => u >= 0 && v >= 0 && u < WIN && v < WIN && m[v * WIN + u] === 1
  const out = []
  for (let y = 0; y < WIN; y++)
    for (let x = 0; x < WIN; x++)
      if (at(x, y) && !(at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1))) out.push([x, y])
  return out
}

// Each outline pixel's distance to the other outline, both ways, sorted.
function gaps(a, b) {
  const out = []
  for (const [p, q] of [
    [a, b],
    [b, a],
  ])
    for (const [x, y] of p) {
      let best = Infinity
      for (const [u, v] of q) best = Math.min(best, (x - u) ** 2 + (y - v) ** 2)
      out.push(Math.sqrt(best) / SS)
    }
  return out.sort((x, y) => x - y)
}

const at = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0

// plan: { level: [distances] } with level 1, 2 or 'impostor'. Riders in the air never use
// the impostor, so its samples are the ground ones.
export async function measure(plan) {
  const model = await natureLoader().loadAsync(url)
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(WIN, WIN)
  renderer.setClearColor(0x000000, 0)
  const views = { 0: skier(null, skierCopy(model.scene), 0) }
  for (const key of Object.keys(plan))
    views[key] =
      key === 'impostor'
        ? impostor(impostorAtlas(renderer, skier(null, skierCopy(model.scene), 0)))
        : skier(null, skierCopy(model.scene), Number(key))
  const scenes = {}
  for (const [key, view] of Object.entries(views))
    scenes[key] = new T.Scene().add(view.root, new T.HemisphereLight(0xffffff, 0xffffff, 2))
  const gl = renderer.getContext()
  const pixels = new Uint8Array(WIN * WIN * 4)
  function silhouette(key, d, { state, heading, t }, scale) {
    const view = views[key]
    view.root.rotation.y = heading
    view.pose(state, t)
    camera.position.set(0, 0.89 + Math.sin(ELEVATION) * d, Math.cos(ELEVATION) * d)
    camera.lookAt(0, 0.89, 0)
    const [w, h, side] = [1920 * scale, 1080 * scale, (WIN / SS) * scale]
    camera.setViewOffset(w, h, (w - side) / 2, (h - side) / 2, side, side)
    renderer.setViewport(0, 0, side, side)
    renderer.render(scenes[key], camera)
    gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const m = new Uint8Array(WIN * WIN)
    const k = SS / scale
    for (let i = 0; i < m.length; i++) {
      const x = Math.floor((i % WIN) / k)
      const y = Math.floor(Math.floor(i / WIN) / k)
      m[i] = pixels[(y * side + x) * 4 + 3] >= 128 ? 1 : 0
    }
    // Open by a disk one 1080p pixel across: what is thinner does not outline at 1080p. A 1×
    // image already holds nothing thinner.
    return despeck(scale === SS ? morph(morph(m, SS / 2, false), SS / 2, true) : m)
  }
  const all = samples()
  const rows = []
  for (const [key, distances] of Object.entries(plan))
    for (const d of distances) {
      const row = { level: key, distance: d, max: 0, p99: 0, p95: 0, worst: '' }
      for (const sample of key === 'impostor' ? all.filter((s) => !s.state.air) : all) {
        const scale = key === 'impostor' ? 1 : SS
        const g = gaps(edge(silhouette(0, d, sample, scale)), edge(silhouette(key, d, sample, scale)))
        const s = sample.state
        if (g.at(-1) > row.max) {
          row.max = g.at(-1)
          row.worst =
            s.air?.rot[0].type ?? (s.impact ? 'landing' : `${s.tuck ? 'tuck' : 'carve'} ${s.turn.toFixed(2)}`)
        }
        row.p99 = Math.max(row.p99, at(g, 0.99))
        row.p95 = Math.max(row.p95, at(g, 0.95))
      }
      for (const k of ['max', 'p99', 'p95']) row[k] = +row[k].toFixed(2)
      rows.push(row)
    }
  renderer.dispose()
  return rows
}
