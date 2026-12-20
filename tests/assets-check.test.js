import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  BLENDER_SERIES,
  GENERATORS,
  NEEDS,
  compareFile,
  detectTools,
  differences,
  glbJson,
  glbStructure,
  missingFor,
  parseArgs,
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
  // Twenty-one body bones and the Rifle (#165).
  assert.equal(skier.skins[0].joints.length, 22)
  assert.ok(skier.skins[0].joints.includes('Rifle'))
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

test('options: --run names generators; unknown options and names are refused', () => {
  assert.deepEqual(parseArgs([]), { run: false, names: [] })
  assert.deepEqual(parseArgs(['--', '--run', 'skier']), { run: true, names: ['skier'] })
  assert.throws(() => parseArgs(['--rn']), /Unknown option/)
  assert.throws(() => parseArgs(['--run', 'skiier']), /Unknown generator/)
  assert.throws(() => parseArgs(['skier']), /only with --run/)
})

test('a Blender other than the pinned 4.5 series is reported missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'assets-check-'))
  const fake = join(dir, 'python')
  writeFileSync(fake, '#!/bin/sh\necho 4.2.3\n')
  chmodSync(fake, 0o755)
  try {
    const tools = detectTools({ BLENDER_PYTHON: fake, BLENDER: '/nonexistent' })
    assert.equal(tools.blender, undefined)
    assert.match(tools.missing.blender, /is 4\.2\.3/)
    writeFileSync(fake, '#!/bin/sh\necho ' + BLENDER_SERIES + '4 LTS\n')
    assert.equal(detectTools({ BLENDER_PYTHON: fake }).blender.version, `bpy ${BLENDER_SERIES}4 LTS`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('glbJson refuses files that are not binary glTF', () => {
  assert.throws(() => glbJson(Buffer.from('not a model at all, just text')), /Not a binary glTF/)
  const bytes = Buffer.from(load('src/assets/models/helicopter.glb'))
  bytes.writeUInt32LE(0x004e4942, 16)
  assert.throws(() => glbJson(bytes), /not JSON/)
})

test('a changed vertex count is a structural difference', () => {
  const bytes = load('src/assets/models/helicopter.glb')
  const fewer = withJson(
    bytes,
    (json) => (json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count -= 1),
  )
  assert.ok(compareFile('helicopter.glb', bytes, fewer).some((line) => line.includes('.vertices')))
})
