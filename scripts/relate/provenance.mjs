// Builds the shipped-asset provenance graph in memory and runs the credit checks over it.
import { readFileSync } from 'node:fs'
import { gameAssets } from '../release.mjs'
import { loadEngine, rows, run } from './engine.mjs'
import {
  assetsWithoutSource,
  loadAssets,
  loadAssetSources,
  loadBuilds,
  loadCredits,
  loadSources,
  missingCredits,
  unusedSources,
} from '../../src/relate/statements/provenance.js'

const provenance = JSON.parse(readFileSync(new URL('./provenance.json', import.meta.url), 'utf8'))
const credits = readFileSync(new URL('../../public/credits.txt', import.meta.url), 'utf8')

const matcher = (pattern) =>
  new RegExp(
    '^' +
      pattern
        .split('*')
        .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*') +
      '$',
  )

// `assets` defaults to the release inventory; tests pass their own to build failing graphs.
export async function checkProvenance({
  assets = gameAssets,
  entries = provenance,
  creditsText = credits,
} = {}) {
  const { RelateDb } = await loadEngine()
  const db = new RelateDb()
  try {
    run(db, loadBuilds, { builds: [{ name: 'release' }] })
    run(db, loadAssets, { assets: assets.map((path) => ({ path, build: 'release' })) })
    run(db, loadSources, { sources: entries.sources })
    run(db, loadCredits, {
      credits: entries.sources.flatMap(({ name, credit }) => credit.map((text) => ({ name, text }))),
    })
    const pairs = entries.assets.flatMap(({ match, sources }) => {
      const tests = match.map(matcher)
      return assets
        .filter((path) => tests.some((test) => test.test(path)))
        .flatMap((path) => sources.map((name) => ({ path, name })))
    })
    run(db, loadAssetSources, { pairs })
    return {
      noSource: rows(db, assetsWithoutSource),
      missingCredit: rows(db, missingCredits, { credits: creditsText }),
      unused: rows(db, unusedSources),
    }
  } finally {
    db.free()
  }
}
