// What the rider portraits (#169) are drawn from, as hashes: each rider's livery and outline,
// the skier model and the renderer with its poses. scripts/cast-cards.mjs writes them beside the
// portraits, and tests/cast-portraits.test.js fails when they no longer match, on any machine.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { riders } from '../src/rivals/cast.js'

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16)
const file = (path) => hash(readFileSync(new URL(path, import.meta.url)))
// The renderer without its comment lines or blank lines, so rewording a comment does not force a
// rerender. The contact sheet lives apart in scripts/cast-sheet.js for the same reason.
const code = (path) =>
  hash(
    readFileSync(new URL(path, import.meta.url), 'utf8')
      .split('\n')
      .filter((line) => line.trim() && !line.trim().startsWith('//'))
      .join('\n'),
  )

// The code and art that pose, dress and light a rider, beside the model and the renderer.
export const DRAWN_BY = [
  '../src/rider.js',
  '../src/motion.js',
  '../src/tailoring.js',
  '../src/outfit.js',
  '../src/freestyle.js',
  '../src/geo.js',
  '../src/assets/art/divide.webp',
  '../node_modules/three/package.json',
]

export function castInputs() {
  return {
    model: file('../src/assets/models/skier.glb'),
    code: hash(DRAWN_BY.map(file).join()),
    renderer: code('./cast-cards.js'),
    riders: Object.fromEntries(
      riders.map((r) => [r.id, hash(JSON.stringify({ palette: r.palette, silhouette: r.silhouette }))]),
    ),
  }
}
