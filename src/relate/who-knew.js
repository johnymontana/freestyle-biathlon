// After a heat (#456): the ice and tree wells that the player skied over, the rivals who knew of them and
// who had said so, as lines to read. No DOM and no graph: the places are those of ./ridden.js, and who knew
// and who told are the rows of knowledge() in ./paddock.js. Only here is a bluff named, from its source.
import { STEP } from '../terrain.js'
import { UNDERFOOT } from '../ski-contact.js'
import { LANES } from './lanes.js'
import { down, nameOf, near, people, places, start, whereabouts } from './tips.js'

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']
// The most rivals who kept quiet that a line names. More are counted.
const NAMED = 2
const WORDS = {
  ice: { a: 'ice', the: 'the ice', crossed: 'rode over', fell: 'fell on ice' },
  well: { a: 'a tree well', the: 'the tree well', crossed: 'rode through', fell: 'fell in a tree well' },
}
const names = (riders) => people(riders.map(nameOf))

// Whether the snow has none of a kind where a tip's words point: on its side of the piste, near enough to
// be the same place.
function clear(spots, course) {
  const side = whereabouts(spots, course)
  for (const { kind, station } of spots)
    for (let d = (station - 1) * STEP; d <= (station + 1) * STEP; d += STEP / 5)
      for (const [lane, x] of LANES.entries())
        if (
          whereabouts([{ lane, fork: null }], course) === side &&
          course.snow.sample(d, x)[kind] > UNDERFOOT[kind]
        )
          return false
  return true
}

// ridden: the places. tips and claims: the rows. riders: the heat's, in the order of the line-up, with the
// player's id. -> up to three of { text, kind, fork, d, spots, warned, quiet }, where d is in metres and the
// last two are ids: those who had told the player, and those who knew and had not.
export function knewLines(ridden, { tips, claims }, { course, riders, player }) {
  const rivals = riders.filter((r) => r.id !== player)
  // A rider has one claim at most on a kind and a spot. Where from, or undefined.
  const key = (id, { kind, spot }) => id + '|' + kind + '@' + spot
  const sources = new Map(
    claims.flatMap(({ id, kind, source, spots }) => spots.map((spot) => [key(id, { kind, spot }), source])),
  )
  const source = (id, spot) => sources.get(key(id, spot))
  const lied = (id, spot) => source(id, spot) === 'bluff'
  const holds = (id, spot) => !!source(id, spot) && !lied(id, spot)
  const told = places(tips)
  const honest = (tip) => rivals.filter((r) => tip.some((s) => s.tellers.includes(r.id) && !lied(r.id, s)))
  const at = (spots, d = start(spots)) =>
    (spots[0].fork === null ? '' : whereabouts(spots, course) + ' ') + 'at ' + down(d)

  const met = ridden.map((place) => {
    const heard = told.filter((tip) => tip.some((t) => place.spots.some((s) => near(s, t))))
    const warned = rivals.filter((r) => heard.some((tip) => honest(tip).includes(r)))
    const quiet = rivals.filter((r) => !warned.includes(r) && place.spots.some((s) => holds(r.id, s)))
    // The tip that most of them gave, for its distance.
    const [tip] = heard.toSorted((a, b) => honest(b).length - honest(a).length)
    return { ...place, tip, warned, quiet }
  })

  function silence({ warned, quiet, tip, trouble }) {
    if (!quiet.length) return trouble && !tip ? ' Nobody warned you.' : ''
    if (quiet.length <= NAMED) return ` ${names(quiet)} knew and did not tell you.`
    if (warned.length) return ` ${COUNT[quiet.length]} others knew and did not tell you.`
    return ` ${COUNT[quiet.length]} rivals knew.${tip ? '' : ' Nobody told you.'}`
  }
  function line(place) {
    const { kind, spots, warned, quiet, tip, trouble } = place
    const words = WORDS[kind]
    const d = trouble ? place.at.station * STEP : start(warned.length ? tip : spots)
    let text = `You ${words.crossed} ${words.a} ${at(spots, d)}.`
    if (trouble) {
      text = `You ${trouble === 'tree' ? 'hit a tree in its well' : words.fell} ${at(spots, d)}.`
      if (warned.length) text += ` ${names(warned)} warned you.`
    } else if (warned.length)
      text = `${names(warned)} warned you of ${words.the} ${at(tip)}, and you ${words.crossed} it.`
    return {
      text: text + silence(place),
      kind,
      fork: spots[0].fork,
      d,
      spots: spots.map((s) => s.spot),
      warned: warned.map((r) => r.id),
      quiet: quiet.map((r) => r.id),
    }
  }
  function bluff({ teller, kind, spot }) {
    const tip = told.find((t) => t.some((s) => s.kind === kind && s.spot === spot))
    const spots = tip.filter((s) => s.spot === spot)
    const [{ fork }] = spots
    const d = start(tip)
    const where = `${whereabouts(tip, course)} at ${down(d)}`
    const none = clear(spots, course) ? ' There was none.' : ''
    return {
      text: `${names(rivals.filter((r) => r.id === teller))} warned you of ${WORDS[kind].a} ${where}. It was a bluff.${none}`,
      kind,
      fork,
      d,
      spots: [spot],
      warned: [],
      quiet: [],
    }
  }

  // A fall or a tree comes first, then the place that most rivals knew, and then a bluff or else a warning
  // that the player skied past.
  const by = (score) => (a, b) => score(b) - score(a) || start(a.spots) - start(b.spots)
  const bluffs = tips.flatMap((tip) =>
    tip.tellers.filter((id) => lied(id, tip)).map((teller) => ({ ...tip, teller })),
  )
  const known = (p) => p.warned.length + p.quiet.length
  const [trouble] = met.filter((p) => p.trouble).sort(by((p) => (p.trouble === 'fall' ? 10 : 0) + known(p)))
  const [most] = met.filter((p) => p !== trouble && known(p)).sort(by(known))
  const [missed] = met
    .filter((p) => p !== trouble && p !== most && p.warned.length)
    .sort(by((p) => p.warned.length))
  return [
    trouble && line(trouble),
    most && line(most),
    bluffs.length ? bluff(bluffs[0]) : missed && line(missed),
  ].filter(Boolean)
}
