import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeCourse } from '../src/geo.js'
import {
  bestNote,
  companyChoice,
  courseCard,
  formWord,
  lineupCard,
  riderCard,
  riderCards,
  YOU,
} from '../src/prerace/cards.js'
import { cast } from '../src/rivals/personas.js'
import { startHeat, rivals } from '../src/rivals/field.js'
import { grid } from './grid.js'

// The pre-race screens (#185) as HTML from the cast data, and the field without the rider the
// player rides as. prerace.js itself imports CSS, so its storage helpers are checked in the
// browser test (tests/e2e/smoke.e2e.js).

const logan = makeCourse(grid, 'logan-pass')
const juno = cast.find((p) => p.short === 'Juno')

test('the rider select has your own kit then all twelve riders, the chosen one marked', () => {
  const html = riderCards(cast, juno.id)
  assert.equal(html.match(/class="riderCard/g).length, cast.length + 1)
  assert.equal(html.match(/riderCard chosen/g).length, 1)
  assert.match(html, new RegExp(`riderCard chosen" data-rider="${juno.id}"`))
  assert.match(riderCards(cast, null), /riderCard chosen" data-rider=""/)
})

test('a card without portrait, lock or stance is still whole: initial, crew, swatches, stats', () => {
  const html = riderCard(juno)
  assert.match(html, /<b class="face"[^>]*>J<\/b>/)
  assert.match(html, /Iceline/)
  assert.equal(html.match(/class="swatches"/g).length, 1)
  assert.equal(html.match(/role="meter"/g).length, 4)
  assert.match(html, /Signature · Cross mute/)
  assert.doesNotMatch(html, /disabled|class="stance"|class="lock"|portrait/)
  // Your own kit has no stats.
  assert.doesNotMatch(riderCard(YOU), /role="meter"/)
})

test('the seams: a portrait image (#169), a lock (#194) and a stance line (#72)', () => {
  const html = riderCard(juno, { portrait: 'juno.webp', locked: true, stance: 'Wants a rematch' })
  assert.match(html, /class="face portrait" style="background-image:url\(&#34;juno.webp&#34;\)"/)
  assert.match(html, /disabled aria-disabled="true"/)
  assert.match(html, /class="lock">Locked/)
  assert.match(html, /class="stance">Wants a rematch/)
  // The select passes seams to cast cards only.
  const seams = riderCards(cast, null, () => ({ locked: true }))
  assert.equal(seams.match(/ disabled /g).length, cast.length)
})

test('names and stances are escaped', () => {
  assert.match(riderCard(juno, { stance: '<b>"x"</b>' }), /&#60;b&#62;&#34;x&#34;&#60;\/b&#62;/)
})

test('a Race against rivals or alone is one choice of two, the current one pressed (ADR 0063)', () => {
  const pressed = (html) => html.match(/aria-pressed="true">[^<]*/g).map((s) => s.split('>')[1])
  const field = companyChoice(5, false)
  assert.equal(field.match(/<button/g).length, 2)
  assert.deepEqual(pressed(field), ['Race 5 rivals'])
  assert.deepEqual(pressed(companyChoice(5, true)), ['Ride alone'])
  assert.deepEqual(pressed(companyChoice(1, false)), ['Race 1 rival'])
})

test('the line-up card says where a best alone is until there is one against rivals', () => {
  assert.match(bestNote({ alone: 9350, rivals: 0 }), /9,350, is safe\..*<b>Ride alone<\/b>/)
  assert.equal(bestNote({ alone: 9350, rivals: 4100 }), '')
  assert.equal(bestNote({ alone: 0, rivals: 0 }), '')
})

test('the course card shows length, par, forks, shortcuts and the event', () => {
  const html = courseCard(logan, { par: 81.83, event: 'Pursuit', time: (s) => s.toFixed(2) })
  assert.match(html, /Logan Pass/)
  assert.match(html, new RegExp(logan.km + ' km'))
  assert.match(html, /81\.83/)
  assert.match(html, new RegExp('<small>Forks</small><b>' + logan.glades.length))
  assert.match(html, /Pursuit/)
  assert.match(courseCard(logan), /<small>Par<\/small><b>–/)
})

test('form reads hot, steady or cold', () => {
  assert.equal(formWord(0.7), 'Hot')
  assert.equal(formWord(0.5), 'Steady')
  assert.equal(formWord(0.3), 'Cold')
  assert.equal(formWord(), 'Steady')
})

test('riding as a cast rider takes them out of the field, and the line-up names you as them', () => {
  const base = startHeat(logan, 7, { seed: 3, difficulty: 'normal' })
  const field = startHeat(logan, 7, { seed: 3, difficulty: 'normal', without: juno.id })
  assert.ok(!rivals(field).some((r) => r.id === juno.id))
  // Without a rider the draw is as it was.
  const same = startHeat(logan, 7, { seed: 3, difficulty: 'normal', without: null })
  assert.deepEqual(
    rivals(same).map((r) => r.id),
    rivals(base).map((r) => r.id),
  )
  const html = lineupCard(field.riders, field.player, juno, (p) => (p.id === 'rider-01' ? 'Old rival' : null))
  assert.equal(html.match(/<li/g).length, field.riders.length)
  assert.match(html, /You · Juno/)
  assert.equal(html.match(/class="you"/g).length, 1)
  if (rivals(field).some((r) => r.id === 'rider-01')) assert.match(html, /Old rival/)
  // Your own kit: no crew, no form.
  assert.match(
    lineupCard(base.riders, base.player),
    /<strong>You<\/strong><small>Free rider<\/small><small><\/small>/,
  )
})
