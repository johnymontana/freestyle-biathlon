// Map credits (#302): every layer any map draws has a row in docs/cartography/credits.md, and
// the short line on the map dialog keeps what the licences and the maintainer ask for.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { presets } from '../src/carto/compose.js'
import { CREDIT } from '../src/run-map.js'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const doc = read('docs/cartography/credits.md')
const credits = read('public/credits.txt')
const sources = JSON.parse(read('scripts/park-sources.json'))

const rows = doc
  .slice(doc.indexOf('| Layer '))
  .split('\n')
  .slice(2)
  .filter((l) => l.startsWith('|'))
  .map((l) =>
    l
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim()),
  )

test('every map layer has one credits row with a source, a date and a licence', () => {
  const drawn = new Set(Object.values(presets).flatMap((p) => p.layers.map((l) => l.name)))
  const listed = rows.flatMap(([names]) => [...names.matchAll(/`([^`]+)`/g)].map((m) => m[1]))
  assert.equal(new Set(listed).size, listed.length, 'a layer has two rows')
  assert.deepEqual([...listed].sort(), [...drawn].sort())
  for (const cells of rows) {
    assert.equal(cells.length, 4)
    for (const cell of cells) assert.ok(cell, cells[0] + ' has an empty cell')
  }
})

test('the dates are the ones the repository records', () => {
  const downloads = new Set(Object.values(sources.sources).map((s) => s.downloaded))
  for (const [, date] of doc.matchAll(/[Aa]ccessed (\d{4}-\d{2}-\d{2})/g))
    assert.ok(downloads.has(date), date)
  assert.ok(doc.includes('GNIS published ' + sources.gnis.published))
  const text = JSON.stringify(sources)
  for (const s of ['GLAC_Boundary_2019', 'GLAC_Trails_2019', 'January 1, 2026', '1966', '2015'])
    assert.ok(doc.includes(s) && text.includes(s), s)
  for (const s of ['2020-04-24', 'ESA WorldCover 10 m 2021 v200']) assert.ok(credits.includes(s), s)
})

test('the map dialog and the saved image say what the maps are', () => {
  const html = read('index.html').replace(/\s+/g, ' ')
  const line = html.match(/<div class="credit">(.*?)<details>/)[1]
  for (const text of [line, CREDIT]) {
    for (const s of [
      'USGS 3DEP',
      'NPS',
      'ESA WorldCover 2021',
      'Glacier ice as of 2015',
      'Fictional races',
      'Not for navigation',
    ])
      assert.ok(text.includes(s), s)
  }
  // The attributions the licences ask for stay on the page, folded away.
  const folded = html.match(/<details>(.*?)<\/details>/)[1]
  for (const s of ['Contains modified Copernicus Sentinel data', 'CC BY 4.0', 'Open Government Licence'])
    assert.ok(folded.includes(s), s)
  for (const s of [
    'https://www.nps.gov/glac/',
    'as of 2015',
    'not for navigation',
    'Heli-skiing is not allowed',
  ])
    assert.ok(credits.toLowerCase().includes(s.toLowerCase()), s)
})
