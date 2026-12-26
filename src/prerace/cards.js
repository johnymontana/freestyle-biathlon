import { along } from '../carto/units.js'
import { moves } from '../freestyle.js'
import { crews, PALETTE } from '../rivals/personas.js'

// The pre-race screens' cards as HTML (#185): rider cards for the rider select, the course card
// and the line-up card. Pure functions of the cast data, with no DOM, so tests read them.
//
// Three seams wait on other issues. Each is optional, and a card without it still looks
// finished: `portrait` (an image URL, from the rendered portraits in #169; until then the card
// shows the rider's initial on their livery), `locked` (from rider unlocks in #194) and `stance`
// (a line on how the rival sees the player, from the career store in #72).

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const crewName = new Map(crews.map((c) => [c.id, c.name]))

// The stats a card shows, from the cast's 0..1 traits.
export const STATS = [
  ['skill', 'Speed'],
  ['accuracy', 'Aim'],
  ['flair', 'Flair'],
  ['risk', 'Risk'],
]
// The player's own card: no persona, the base kit.
export const YOU = Object.freeze({ id: null, name: 'Your own kit', short: 'You', colour: '#ff6a1a' })

// The portrait, drawn over the livery, or the rider's initial on it.
function face(p, portrait) {
  if (portrait)
    return '<b class="face portrait" style="background-image:url(&#34;' + escape(portrait) + '&#34;)"></b>'
  return '<b class="face" style="--livery:' + p.colour + '">' + escape(p.short[0]) + '</b>'
}

function swatches(p) {
  if (!p.palette) return ''
  return (
    '<span class="swatches" aria-hidden="true">' +
    PALETTE.map((slot) => '<i style="background:' + p.palette[slot] + '"></i>').join('') +
    '</span>'
  )
}

function stats(p) {
  if (p.skill == null) return ''
  return (
    '<span class="stats">' +
    STATS.map(
      ([key, label]) =>
        '<span><small>' +
        label +
        '</small><b class="bar" role="meter" aria-label="' +
        label +
        '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
        Math.round(p[key] * 100) +
        '" style="--v:' +
        p[key] +
        '"></b></span>',
    ).join('') +
    '</span>'
  )
}

// One rider card, a button: choosing it rides as that rider. p: a cast persona, or YOU.
// options: { selected, portrait, locked, stance }.
export function riderCard(p, { selected = false, portrait = null, locked = false, stance = null } = {}) {
  const crew = p.crew ? crewName.get(p.crew) : 'Free rider'
  const signature = p.signature ? moves[p.signature]?.name : null
  return (
    '<button type="button" class="riderCard' +
    (selected ? ' chosen' : '') +
    '" data-rider="' +
    (p.id ?? '') +
    '" style="--livery:' +
    p.colour +
    '"' +
    (locked ? ' disabled aria-disabled="true"' : '') +
    ' aria-pressed="' +
    selected +
    '">' +
    face(p, portrait) +
    '<span class="who"><strong>' +
    escape(p.short) +
    '</strong><small>' +
    escape(crew) +
    (p.role ? ' · ' + escape(p.role) : '') +
    '</small></span>' +
    swatches(p) +
    stats(p) +
    (p.id ? '' : '<small class="kit">Your own kit and colours</small>') +
    (signature ? '<small class="signature">Signature · ' + escape(signature) + '</small>' : '') +
    (stance ? '<small class="stance">' + escape(stance) + '</small>' : '') +
    (locked ? '<small class="lock">Locked</small>' : '') +
    '</button>'
  )
}

// Who a Race is against: a field of n rivals, or nobody. Two buttons, the chosen one pressed.
export function companyChoice(n, alone) {
  const choice = (value, label) =>
    '<button type="button" class="watch" data-alone="' +
    value +
    '" aria-pressed="' +
    (value === alone) +
    '">' +
    label +
    '</button>'
  return (
    '<div class="company" role="group" aria-label="Rivals">' +
    choice(false, 'Race ' + n + (n === 1 ? ' rival' : ' rivals')) +
    choice(true, 'Ride alone') +
    '</div>'
  )
}

// What the line-up card says when the player has a best alone on the course and none against rivals
// yet, so nobody thinks it lost: the two are separate records. bests: { alone, rivals }, in points.
export const bestNote = ({ alone, rivals }) =>
  alone && !rivals
    ? '<p class="bestNote">Your best alone here, ' +
      alone.toLocaleString('en-US') +
      ', is safe. Races against rivals keep a best of their own. To beat this one, choose <b>Ride alone</b> when you start a Quick Run.</p>'
    : ''

// The rider select's cards: the player's own kit, then the cast. chosen: a persona id, or null.
// seams(p): { portrait, locked, stance } for a persona, or nothing.
export function riderCards(cast, chosen, seams = () => ({})) {
  return [YOU, ...cast]
    .map((p) => riderCard(p, { ...(p.id ? seams(p) : {}), selected: (p.id ?? null) === chosen }))
    .join('')
}

// A rival's form on the day as a word, from the cast's form trait (0.5 is usual form).
export function formWord(form = 0.5) {
  return form >= 0.6 ? 'Hot' : form <= 0.4 ? 'Cold' : 'Steady'
}

// The course card: name, length, par, forks and shortcuts, and the event. par: seconds, or null.
export function courseCard(course, { par = null, event = 'Race', time = (s) => s.toFixed(1) } = {}) {
  const shortcuts = course.glades.filter((g) => g.type === 'shortcut').length
  const items = [
    ['Length', along(course.km * 1000)],
    ['Par', par ? time(par) : '–'],
    ['Forks', course.glades.length],
    ['Shortcuts', shortcuts],
    ['Event', event],
  ]
  return (
    '<div class="courseCard"><h3>' +
    escape(course.name) +
    '</h3>' +
    items.map(([label, value]) => '<div><small>' + label + '</small><b>' + value + '</b></div>').join('') +
    '</div>'
  )
}

// The line-up card: every rider in the heat with crew and form, the player marked. riders: heat
// riders; player: the player's heat rider; rider: the persona the player rides as, or null.
// stance(persona): the seam for #72, a line or nothing.
export function lineupCard(riders, player, rider = null, stance = () => null) {
  const rows = riders
    .map((r) => {
      const you = r === player
      const p = you ? (rider ?? YOU) : r.persona
      const line = you ? null : stance(p)
      return (
        '<li' +
        (you ? ' class="you"' : '') +
        ' style="--livery:' +
        p.colour +
        '">' +
        '<i></i><strong>' +
        escape(you ? 'You' + (rider ? ' · ' + rider.short : '') : r.name) +
        '</strong><small>' +
        escape(p.crew ? crewName.get(p.crew) : 'Free rider') +
        '</small><small>' +
        (you ? '' : formWord(p.form)) +
        '</small>' +
        (line ? '<small class="stance">' + escape(line) + '</small>' : '') +
        '</li>'
      )
    })
    .join('')
  return '<ul class="lineupCard">' + rows + '</ul>'
}
