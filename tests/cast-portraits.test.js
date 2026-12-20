// Rider portraits (#169): one transparent 512 px WebP per rider, under 400 KB for all twelve, each
// rendered from the inputs it was made from. Bytes are not compared: another machine's renderer
// and encoder may differ. Rerender with `pnpm cast:cards`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { riders } from '../src/rivals/cast.js'
import { DRAWN_BY, castInputs } from '../scripts/cast-inputs.mjs'

const dir = new URL('../src/assets/cast/', import.meta.url)
const webp = readdirSync(dir).filter((f) => f.endsWith('.webp'))

// A VP8X header: the alpha flag and the canvas size.
function header(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', 'an extended WebP, as alpha needs')
  return {
    alpha: (bytes[20] & 0x10) !== 0,
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  }
}

test('every rider has a transparent 512 px portrait, and nothing else is there', () => {
  assert.deepEqual(webp.sort(), riders.map((r) => r.id + '.webp').sort())
  for (const file of webp)
    assert.deepEqual(header(readFileSync(new URL(file, dir))), { alpha: true, width: 512, height: 512 }, file)
})

test('the twelve portraits stay under 400 KB together', () => {
  const total = webp.reduce((n, f) => n + readFileSync(new URL(f, dir)).length, 0)
  assert.ok(total < 400 * 1024, `${(total / 1024).toFixed(1)} KB`)
})

test('the portraits were rendered from the current model, renderer and liveries', () => {
  const recorded = JSON.parse(readFileSync(new URL('inputs.json', dir), 'utf8'))
  assert.deepEqual(recorded, castInputs(), 'run pnpm cast:cards and commit the portraits')
})

test('every rider has a pose of their own in the renderer', () => {
  const renderer = readFileSync(new URL('../scripts/cast-cards.js', import.meta.url), 'utf8')
  for (const { id } of riders)
    assert.match(renderer, new RegExp(`'${id}': \\{\\s*pose: '[^']+',\\s*why: `), id)
})

test('the fingerprint covers every module a rider is drawn with', () => {
  for (const from of ['../src/rider.js', '../src/tailoring.js']) {
    const source = readFileSync(new URL(from, import.meta.url), 'utf8')
    for (const [, dep] of source.matchAll(/from '\.\/([\w-]+\.js)'/g))
      assert.ok(
        DRAWN_BY.includes('../src/' + dep) || dep === 'scene-assets.js',
        `${from} imports ${dep}; add it to DRAWN_BY in scripts/cast-inputs.mjs`,
      )
  }
})
