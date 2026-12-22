import test from 'node:test'
import assert from 'node:assert/strict'
import { LIGHT, LZ_KINDS, gradeFor, legGrade } from '../src/flight-grades.js'
import { sites } from '../src/flight-sites.js'
import { lines } from '../src/geo.js'

const drops = sites.filter((site) => site.role === 'drop').map((site) => gradeFor(site.id))

test('every site has a frozen grade record with the fields later issues read', () => {
  assert.ok(Object.isFrozen(LZ_KINDS) && Object.isFrozen(LIGHT))
  for (const site of sites) {
    const g = gradeFor(site.id)
    assert.ok(g, site.id)
    assert.ok(Object.isFrozen(g) && Object.isFrozen(g.wind), site.id)
    assert.deepEqual(Object.keys(g).toSorted(), [
      'aloft',
      'grade',
      'guests',
      'kind',
      'light',
      'powder',
      'ring',
      'slope',
      'wind',
    ])
    assert.ok(LZ_KINDS.includes(g.kind) && LIGHT.includes(g.light), site.id)
    assert.ok(g.ring >= 8, site.id + ': the skid points sit 1.8 m from centre')
    assert.ok(g.wind.gust >= g.wind.mean, site.id)
    assert.equal(g.aloft, g.wind.mean * 1.6)
    const served = site.role === 'drop' ? site.courses : site.role === 'pickup' ? [site.pickup] : []
    const runs = served.map((id) => lines.find((line) => line.id === id).run)
    assert.equal(g.grade, runs.length ? Math.min(...runs) : 0, site.id)
  }
  assert.deepEqual(gradeFor('west-glacier').wind, { mean: 0, gust: 0, off: 0 })
  assert.equal(gradeFor('hidden-lake-overlook').grade, 1)
  assert.equal(gradeFor('pickup-hidden-lake').grade, 2)
  assert.deepEqual(
    [gradeFor('pickup-hidden-lake').wind.mean, gradeFor('pickup-hidden-lake').wind.gust],
    [3, 4],
  )
  assert.equal(gradeFor('drop-rising-wolf').kind, 'toe-in')
  assert.equal(gradeFor('pickup-rising-wolf').kind, 'shelf')
  assert.equal(gradeFor('nowhere'), undefined)
})

test('across drops the ring never grows and the gust never falls as the grade rises', () => {
  const ordered = drops.toSorted((a, b) => a.grade - b.grade)
  assert.deepEqual(
    ordered.map((g) => g.grade),
    [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  )
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(ordered[i].ring <= ordered[i - 1].ring, 'ring at grade ' + ordered[i].grade)
    assert.ok(ordered[i].wind.gust >= ordered[i - 1].wind.gust, 'gust at grade ' + ordered[i].grade)
  }
})

test('the leg grade is the objective drop’s, and grades follow ids, not list order', async () => {
  assert.equal(legGrade('rising-wolf'), gradeFor('drop-rising-wolf'))
  assert.equal(legGrade('hidden-lake'), gradeFor('hidden-lake-overlook'))
  assert.equal(legGrade(null), gradeFor('west-glacier'))
  const before = Object.fromEntries(sites.map((site) => [site.id, gradeFor(site.id)]))
  sites.reverse()
  try {
    const fresh = await import('../src/flight-grades.js?reordered')
    for (const site of sites) assert.deepEqual(fresh.gradeFor(site.id), before[site.id], site.id)
  } finally {
    sites.reverse()
  }
})
