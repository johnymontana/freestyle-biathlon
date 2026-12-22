// The place card (#297) on the loading and results screens: the course's
// district, range, valley, drainage, side of the Divide, nearest glacier and
// bedrock, two facts with their agency, and a locator map of the district.
// Built by the lazy map chunk (src/atlas.js) from src/carto/places.js.
import { SOURCES } from './carto/places.js'
import { distance, inUnits } from './carto/units.js'

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const agency = (key) => SOURCES[key]?.split(/[ ,]/)[0] ?? ''

// HTML for a card. `map`: the id of the locator canvas, or null for none;
// `facts`: how many facts to show.
export function placeCardHtml(card, { map = 'placeMap', facts = 2 } = {}) {
  const rows = [
    ['District', card.district],
    ['Range', card.range],
    ['Valley', card.valley],
    ['Drains to', card.drains],
    ['Divide', card.sideText],
    ['Ice', card.glacier && card.glacier.name + ' · ' + distance(card.glacier.km * 1000)],
    ['Bedrock', card.bedrock],
  ].filter(([, v]) => v)
  return (
    '<section class="placeCard" aria-label="Where you are">' +
    (map ? '<canvas id="' + map + '" class="placeMap" aria-hidden="true"></canvas>' : '') +
    '<div class="placeText"><small class="eyebrow">Where you are</small>' +
    '<dl>' +
    rows.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('') +
    '</dl>' +
    card.facts
      .slice(0, facts)
      .map((f) => '<p>' + esc(inUnits(f.text)) + ' <small>' + esc(agency(f.source)) + '</small></p>')
      .join('') +
    '</div></section>'
  )
}
