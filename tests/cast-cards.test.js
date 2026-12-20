import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { riders } from '../src/rivals/cast.js'
import { cardFacts } from '../src/cast-card-facts.js'

// Rider portraits (#169), rendered by scripts/cast-cards.mjs. `pnpm cast:cards --check` compares
// them with a fresh render; these checks need no browser.
const dir = new URL('../src/assets/cast/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.webp'))

// Width, height and alpha from an extended WebP header (RIFF, WEBP, VP8X).
function header(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8X')
  return {
    alpha: (bytes[20] & 0x10) !== 0,
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  }
}

test('every rider has a 512 px portrait with a transparent background, and nothing else is there', () => {
  assert.deepEqual(files.toSorted(), riders.map((r) => r.id + '.webp').toSorted())
  for (const f of files)
    assert.deepEqual(header(readFileSync(new URL(f, dir))), { alpha: true, width: 512, height: 512 }, f)
})

test('the twelve portraits total under 400 KB', () => {
  const total = files.reduce((sum, f) => sum + readFileSync(new URL(f, dir)).length, 0)
  assert.ok(total < 400 * 1024, `${(total / 1024).toFixed(1)} KB`)
})

test('every card has three stats in 0–1, its crew and a named signature trick', () => {
  for (const r of riders) {
    const facts = cardFacts(r.id)
    assert.deepEqual(
      facts.stats.map((s) => s.label),
      ['Pace', 'Shooting', 'Style'],
    )
    for (const { value } of facts.stats) assert.ok(value >= 0 && value <= 1, r.id)
    assert.ok(facts.crew && /^#[0-9a-f]{6}$/i.test(facts.crewColour), r.id)
    assert.notEqual(facts.signature, r.signature, `${r.id}: ${r.signature} has no trick name`)
  }
})
