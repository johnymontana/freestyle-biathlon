// Builds the shipped-asset provenance graph in memory and runs the credit checks over it.
import { readFileSync } from 'node:fs'
import { gameAssets } from '../release.mjs'
import { loadEngine, rows, script } from './engine.mjs'
import { assetsWithoutSource, missingCredits, unusedSources } from '../../src/relate/statements/provenance.js'

const provenance = JSON.parse(readFileSync(new URL('./provenance.json', import.meta.url), 'utf8'))
const credits = readFileSync(new URL('../../public/credits.txt', import.meta.url), 'utf8')
const q = (name, text) => ({ name, text })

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
    script(db, [q('build', "CREATE (:Build {name: 'release'})")])
    for (const path of assets)
      script(db, [q('asset', 'MATCH (b:Build) CREATE (:Asset {path: $path})-[:IN_BUILD]->(b)')], { path })
    for (const { name, licence, thirdParty, credit } of entries.sources) {
      script(
        db,
        [q('source', 'CREATE (:Source {name: $name, licence: $licence, thirdParty: $thirdParty})')],
        { name, licence, thirdParty },
      )
      for (const text of credit)
        script(
          db,
          [
            q(
              'credit',
              'MATCH (s:Source) WHERE s.name = $name CREATE (s)-[:CREDITED_BY]->(:Credit {text: $text})',
            ),
          ],
          { name, text },
        )
    }
    for (const { match, sources } of entries.assets) {
      const tests = match.map(matcher)
      for (const path of assets.filter((path) => tests.some((test) => test.test(path))))
        for (const name of sources)
          script(
            db,
            [
              q(
                'from',
                'MATCH (a:Asset) WHERE a.path = $path MATCH (s:Source) WHERE s.name = $name CREATE (a)-[:FROM]->(s)',
              ),
            ],
            { path, name },
          )
    }
    return {
      noSource: rows(db, assetsWithoutSource),
      missingCredit: rows(db, missingCredits, { credits: creditsText }),
      unused: rows(db, unusedSources),
    }
  } finally {
    db.free()
  }
}
