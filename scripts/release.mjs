// Keep this independent of glob results. A missing source must fail both builds.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { lines } from '../src/geo.js'
import { titleArt } from '../src/title-art.js'
import { regions } from '../src/surface-regions.js'

export const gameAssets = [
  'geo/glacier.bin',
  'geo/park.bin',
  'geo/bedrock-lines.bin',
  'models/helicopter.glb',
  'models/skier.glb',
  'models/forest.glb',
  'models/wildlife.glb',
  'models/venue.glb',
  ...lines.map(({ id }) => 'geo/crests/' + id + '.bin'),
  ...['snow', 'drift', 'cliff', 'slate'].map((name) => 'surfaces/' + name + '.webp'),
  ...[...titleArt, 'divide', 'boughs', 'stands'].map((name) => 'art/' + name + '.webp'),
  ...['booth', 'calls', 'cold-snap', 'lift-off', 'night-line', 'slope'].map(
    (name) => 'audio/' + name + '.mp3',
  ),
  // The race music stems and stingers (#180).
  ...['cold-snap', 'lift-off', 'night-line'].flatMap((name) =>
    ['drums', 'bass', 'harmony', 'lead'].map((stem) => `audio/stems/${name}-${stem}.mp3`),
  ),
  'audio/stems/stingers.mp3',
]
for (const region of Object.keys(regions)) {
  gameAssets.push('surfaces/' + region + '.webp', 'surfaces/' + region + '-light.webp')
  const layers = ['relief', 'canopy', 'lakes', 'winter', 'stone', 'texture', 'texture-fine']
  if (region === 'divide' || region === 'two') layers.push('relief-light')
  if (region === 'divide') layers.push('texture-reynolds')
  for (const layer of layers) gameAssets.push('scenery/' + region + '-' + layer + '.bin')
}

// The course packs (#44) the web build opens. Never precached or embedded offline.
export const relateAssets = lines.map(({ id }) => 'packs/' + id + '.rl.gz')

// Relate and its packs are best effort, and the bench page exists only in preview builds, so the
// service worker leaves them out of the precache, which must save every file or none. So is the
// analytics chunk (ADR 0067), which is no use offline and which an ad blocker may refuse.
export const lazyAsset = (file) =>
  file === 'scripts/relate/bench.html' || /^assets\/(?:relate\/|analytics-)/.test(file)

// What a heat's Relate loads up to the results, for the page to fetch from the title (ADR 0062): the
// lazy chunks of these modules with what they import, then the engine. A course's pack loads with
// the course, and the debug tools and the bench page load on request.
const heatModules =
  /\/src\/relate\/(boot|race-client|race-worker|minds|scheduler|gate-tips|knew-card|pack|heat-session|career|career-worker)\.js$/
export function relateDownloads(bundle) {
  const files = new Set()
  const add = (name) => {
    if (!lazyAsset(name) || files.has(name)) return
    files.add(name)
    bundle[name].imports?.forEach(add)
  }
  for (const [name, file] of Object.entries(bundle))
    if (file.type === 'chunk' && file.moduleIds.some((id) => heatModules.test(id))) add(name)
  return [...files, ...Object.keys(bundle).filter((name) => lazyAsset(name) && name.endsWith('.wasm'))]
}
export const downloadsMeta = (files) => ({ tag: 'meta', attrs: { name: 'relate', content: files.join(' ') } })

const pack = /\.rl-[\w-]{8}\.(?:gz|js)$/
// What the page fetches, read back from it.
export const pageDownloads = (html) =>
  html.match(/<meta name="relate" content="([^"]+)"/)?.[1].split(' ') ?? []

// `files` are all those of the built `dir`. The precache takes the ones the game cannot do without;
// the service worker saves what the page fetches of Relate, and the packs, on their own.
export function workerSource(dir, files) {
  const worker = readFileSync(new URL('../src/offline-worker.js', import.meta.url), 'utf8')
  const core = files.filter((file) => !lazyAsset(file)).sort()
  const relate = [
    ...pageDownloads(readFileSync(join(dir, 'index.html'), 'utf8')),
    ...files.filter((file) => lazyAsset(file) && pack.test(file)).sort(),
  ]
  const hash = createHash('sha256').update(worker).update(relate.join())
  for (const file of core) hash.update(file).update(readFileSync(join(dir, file)))
  const id = hash.digest('hex').slice(0, 16)
  const lists = `FILES=${JSON.stringify(core)}, RELATE=${JSON.stringify(relate)}`
  return `const BUILD_ID="${id}", ${lists};\n` + worker
}

// Vite compiles the JSON cue sheet into JS alongside the player.
export function checkFlightCues(code) {
  const cues = JSON.parse(readFileSync('src/assets/audio/slope.json', 'utf8'))
  for (const name of ['rotor', 'turbine']) {
    const pair = cues[name]
    assert.ok(pair?.length === 2 && code.includes(JSON.stringify(pair)), 'Missing flight cue: ' + name)
  }
}
