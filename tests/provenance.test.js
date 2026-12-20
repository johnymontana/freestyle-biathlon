import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkProvenance } from '../scripts/relate/provenance.mjs'
import { gameAssets } from '../scripts/release.mjs'

test('every shipped asset has a source, every third-party credit is in credits.txt and every source is used', async () => {
  const { noSource, missingCredit, unused, unknownSource } = await checkProvenance()
  assert.deepEqual(unknownSource, [])
  assert.deepEqual(noSource, [])
  assert.deepEqual(missingCredit, [])
  assert.deepEqual(unused, [])
})

test('an asset without an entry is named', async () => {
  const { noSource } = await checkProvenance({ assets: [...gameAssets, 'audio/new.mp3'] })
  assert.deepEqual(noSource, [{ asset: 'audio/new.mp3' }])
})

test('a missing credit line names the asset and the text', async () => {
  const text = 'Surface scans • Poly Haven, CC0'
  const creditsText = readFileSync(new URL('../public/credits.txt', import.meta.url), 'utf8').replace(
    text,
    '',
  )
  const { missingCredit } = await checkProvenance({ creditsText })
  assert.ok(missingCredit.length > 0)
  assert.ok(missingCredit.every((row) => row.text === text && row.asset.startsWith('surfaces/')))
})

test('a source no shipped asset uses is named', async () => {
  const { unused } = await checkProvenance({
    assets: gameAssets.filter((path) => path !== 'audio/booth.mp3' && path !== 'audio/calls.mp3'),
  })
  assert.deepEqual(unused, [{ source: 'Kokoro-82M announcer voice' }])
})

test('a source name that matches no source is named', async () => {
  const entries = JSON.parse(
    readFileSync(new URL('../scripts/relate/provenance.json', import.meta.url), 'utf8'),
  )
  const entry = entries.assets.find((a) => a.sources.length)
  entry.sources = [entry.sources[0] + ' (misspelt)', ...entry.sources.slice(1)]
  const { unknownSource } = await checkProvenance({ entries })
  assert.deepEqual(unknownSource, [{ source: entry.sources[0] }])
})
