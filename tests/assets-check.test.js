import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  GENERATORS,
  NEEDS,
  compareFile,
  differences,
  glbJson,
  glbStructure,
  missingFor,
} from '../scripts/assets-check.mjs'

const load = (path) => readFileSync(new URL('../' + path, import.meta.url))

// Rebuild a GLB with a changed JSON chunk and the original binary chunk.
function withJson(bytes, edit) {
  const json = glbJson(bytes)
  edit(json)
  let text = Buffer.from(JSON.stringify(json))
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
  const oldLength = bytes.readUInt32LE(12)
  const rest = bytes.subarray(20 + oldLength)
  const header = Buffer.alloc(20)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(20 + text.length + rest.length, 8)
  header.writeUInt32LE(text.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16)
  return Buffer.concat([header, text, rest])
}

test('the skier summary carries the bones, meshes and shape keys the game reads', () => {
  const skier = glbStructure(glbJson(load('src/assets/models/skier.glb')))
  assert.equal(skier.skins.length, 1)
  assert.equal(skier.skins[0].joints.length, 21)
  const keys = Object.fromEntries(skier.meshes.map((mesh) => [mesh.name, mesh.shapeKeys]))
  assert.deepEqual(keys.Anorak, ['Crouch', 'Turn'])
  assert.deepEqual(keys.SkiL, ['Edge', 'Flex'])
  assert.deepEqual(keys.SleeveR, ['Compress'])
  assert.ok(skier.meshes.every((mesh) => mesh.primitives[0].vertices > 0))
})

test('every tracked output is a file the generators table can compare', () => {
  for (const generator of GENERATORS) {
    assert.ok(NEEDS[generator.tool], generator.name)
    for (const path of generator.outputs) assert.ok(load(path).length > 0, path)
  }
})

test('a tracked GLB compares equal to itself and reports a renamed shape key or bone', () => {
  const bytes = load('src/assets/models/skier.glb')
  assert.deepEqual(compareFile('skier.glb', bytes, bytes), [])

  const anorak = (json) => json.meshes[json.nodes.find((node) => node.name === 'Anorak').mesh]
  const renamed = withJson(bytes, (json) => (anorak(json).extras.targetNames[1] = 'Twist'))
  assert.deepEqual(compareFile('skier.glb', bytes, renamed), ['.meshes[0].shapeKeys[1]: "Turn" → "Twist"'])

  const bone = withJson(bytes, (json) => (json.nodes[json.skins[0].joints[0]].name = 'Hips'))
  const problems = compareFile('skier.glb', bytes, bone)
  assert.ok(problems.some((line) => line.startsWith('.skins[0].joints[0]')))
})

test('cue sheets must match exactly; MP3s compare format and duration', () => {
  const sheet = load('src/assets/audio/slope.json')
  assert.deepEqual(compareFile('slope.json', sheet, sheet), [])
  const moved = Buffer.from(JSON.stringify({ ...JSON.parse(sheet), wind: [99, 99] }))
  assert.equal(compareFile('slope.json', sheet, moved).length, 2)

  const formats = {
    a: { sampleRate: 44100, channels: 1, bitRate: 128000, duration: 49.26 },
    b: { sampleRate: 44100, channels: 1, bitRate: 128000, duration: 49.286 },
    c: { sampleRate: 24000, channels: 1, bitRate: 128000, duration: 51 },
  }
  const probe = (name) => formats[name]
  assert.deepEqual(compareFile('x.mp3', null, null, { probe, tracked: 'a', regenerated: 'b' }), [])
  assert.deepEqual(compareFile('x.mp3', null, null, { probe, tracked: 'a', regenerated: 'c' }), [
    'sampleRate: 44100 → 24000',
    'duration: 49.26 s → 51 s',
  ])
})

test('differences lists added, removed and changed paths', () => {
  assert.deepEqual(differences({ a: [1, 2], b: 1 }, { a: [1], c: 1 }), [
    '.a.length: 2 → 1',
    '.a[1]: removed',
    '.b: removed',
    '.c: added',
  ])
})

test('a generator is ready only when every tool it needs is present', () => {
  const booth = GENERATORS.find((generator) => generator.name === 'booth')
  const skier = GENERATORS.find((generator) => generator.name === 'skier')
  const tools = { missing: { voiceModel: 'model files', blender: 'Blender' } }
  assert.deepEqual(missingFor(booth, tools), ['voiceModel'])
  assert.deepEqual(missingFor(skier, tools), ['blender'])
  assert.deepEqual(missingFor(skier, { missing: {} }), [])
})
