// The wildlife and forest guides' range card (#296): a district map shading where the game puts
// the stop's species or tree form, its two lines, and for animals when the player saw it on
// this course and the park checklist. Built by the lazy map chunk (src/atlas.js).
import { species as treeNames } from './botany.js'
import { inUnits } from './carto/units.js'
import { ANIMAL_NOTES, NOTE_SOURCES, TREE_NOTES } from './field-notes.js'
import { flybyChances, rangeFor } from './carto/ranges.js'
import { checklist, dateOf, sightingsOn, speciesNamed } from './sightings.js'
import { districtOf } from './carto/districts.js'

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const treeType = (name) => Object.keys(treeNames).find((k) => treeNames[k] === name) ?? null

// What the card shows for a stop: { note, range } where range is the range layer's state.
export function guideRange(name, course, wild) {
  const type = wild ? null : treeType(name)
  const note = wild ? ANIMAL_NOTES[name] : TREE_NOTES[type]
  if (name === 'Bald eagle' || name === 'Golden eagle')
    return { note, range: { flybys: flybyChances(name, course) } }
  const at = rangeFor(name, course.grid, type)
  return { note, range: at ? { at, tree: !!type } : null }
}

// The card's HTML.
export function guideRangeHtml(name, course, wild, profile, courses, open = false) {
  const { note } = guideRange(name, course, wild)
  const district = districtOf(course).name
  const sources = (note?.sources ?? []).map((k) => NOTE_SOURCES[k])
  const rows = note
    ? '<p><b>In the game</b> ' +
      esc(inUnits(note.game)) +
      '</p>' +
      (note.park
        ? '<p><b>In the park</b> ' +
          esc(inUnits(note.park)) +
          ' <small>' +
          sources
            .map((url) => '<a href="' + esc(url) + '" target="_blank" rel="noopener">NPS</a>')
            .join(' · ') +
          '</small></p>'
        : '')
    : ''
  let seen = ''
  if (wild) {
    const own = speciesNamed(name)
    const here = own && sightingsOn(profile, course.id).find((s) => s.species.id === own.id)
    seen =
      '<p class="seen">' +
      (here
        ? 'Seen on ' +
          esc(course.name) +
          ' ' +
          dateOf(here.time) +
          (here.count > 1 ? ' · ' + here.count + ' times' : '')
        : 'Not yet seen on ' + esc(course.name)) +
      '</p>' +
      '<details class="checklist"><summary>Park checklist</summary><ul>' +
      checklist(profile, courses)
        .map(
          (d) =>
            '<li' +
            (d.name === district ? ' aria-current="true"' : '') +
            '><span>' +
            esc(d.name) +
            '</span><b>' +
            d.seen.length +
            ' / ' +
            d.total +
            '</b></li>',
        )
        .join('') +
      '</ul></details>'
  }
  // On a phone the card folds to this button, so the animal or tree shows (guide-range.css).
  return (
    '<button id="guideRangeToggle" aria-controls="guideRangeBody" aria-expanded="' +
    open +
    '"><span>Range · ' +
    esc(district) +
    '</span><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" /></svg></button>' +
    '<div id="guideRangeBody"><canvas class="rangeMap" aria-hidden="true"></canvas>' +
    '<small class="eyebrow">Range · ' +
    esc(district) +
    '</small>' +
    rows +
    seen +
    '</div>'
  )
}
