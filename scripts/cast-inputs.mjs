// What the rider portraits (#169) are drawn from, as hashes: each rider's livery and outline,
// the skier model and the renderer with its poses. scripts/cast-cards.mjs writes them beside the
// portraits, and tests/cast-cards.test.js fails when they no longer match, on any machine.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { riders } from '../src/rivals/cast.js'

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16)
const file = (path) => hash(readFileSync(new URL(path, import.meta.url)))

export function castInputs() {
  return {
    model: file('../src/assets/models/skier.glb'),
    renderer: file('./cast-cards.js'),
    riders: Object.fromEntries(
      riders.map((r) => [r.id, hash(JSON.stringify({ palette: r.palette, silhouette: r.silhouette }))]),
    ),
  }
}
