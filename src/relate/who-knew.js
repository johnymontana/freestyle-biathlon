// After a heat (#456): the ice and tree wells that the player skied over, the rivals who knew of them and
// who had said so, as lines to read. No DOM and no graph: the places are those of ./ridden.js, and who knew
// and who told are the rows of knowledge() in ./paddock.js. Only here is a bluff named, from its source.
import { STEP } from '../terrain.js'
import { LANES } from './lanes.js'
import { HAZARD } from './lattice.js'
import { down, nameOf, people, placed, side, start, tipLines } from './tips.js'

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']
// The most rivals who knew and had not said so that a line names. More are counted, apart from those who had
// told the player nothing at all, who are named or counted on their own.
const NAMED = 2
const WORDS = {
  ice: { a: 'ice', the: 'the ice', crossed: 'rode over', fell: 'fell on ice' },
  well: { a: 'a tree well', the: 'the tree well', crossed: 'rode through', fell: 'fell in a tree well' },
}
// How a rival who knew of a place had spent their talk with the player, in the order of the words. They have two
// tips for a rider who is no friend, so most who knew had just used theirs up on other places.
const SPENT = {
  silent: 'knew and kept quiet',
  elsewhere: 'knew, but warned you of other places',
  bluffed: 'knew, but bluffed about another place',
}
const names = (riders) => people(riders.map(nameOf))
// others: whether the line has spoken of some already.
const count = (n, others) => `${COUNT[n]} ${others ? 'other' : 'rival'}${n === 1 ? '' : 's'}`
const key = ({ kind, spot }) => kind + '@' + spot

// Whether the snow has none of a kind where a lie's words point: on that side of the piste, for a station
// either way. Nobody lies about a shortcut.
function clear({ kind, station, fork, where }, course) {
  if (fork !== null) return false
  for (let d = (station - 1) * STEP; d <= (station + 1) * STEP; d++)
    for (let x = LANES[0]; x <= LANES.at(-1); x += 0.5)
      if (side(x) === where && course.snow.sample(d, x)[kind] > HAZARD[kind]) return false
  return true
}

// ridden: the places. tips, claims and unsaid: the rows. riders: the heat's, in the order of the line-up, with
// the player's id. -> up to three of { text, kind, fork, d, spots, warned, quiet }, where d is in metres and
// the last two are the ids of those whom the line names or counts: who had warned the player of the place, and
// who knew of it and had not.
export function knewLines(ridden, { tips, claims, unsaid }, { course, riders, player }) {
  const rivals = riders.filter((r) => r.id !== player)
  // What the riders knew, or with `true` what they made up.
  const claimed = (lies) =>
    new Set(
      claims
        .filter((c) => (c.source === 'bluff') === lies)
        .flatMap(({ id, kind, spots }) => spots.map((spot) => id + '|' + key({ kind, spot }))),
    )
  const [known, made] = [claimed(false), claimed(true)]
  // Each rival's tips apart, with the line that the player read them on before the start. There were three
  // lines at most, and a tip on none of them never reached the player.
  const lines = tipLines(tips, { course, riders })
  const readOn = (tip) => lines.find((l) => l.kind === tip.kind && l.spots.includes(tip.spot))
  const told = tips.flatMap(({ tellers, ...tip }) =>
    tellers.map((id) => ({
      ...tip,
      ...placed(tip.lane, course.glades),
      id,
      read: readOn(tip),
      lie: made.has(id + '|' + key(tip)),
    })),
  )
  // The start cut these off before they had said all to the player: nothing they left out is their silence.
  const cut = new Set(unsaid.map((t) => t.id))
  // One of SPENT, or null where the player never read what they said.
  function spent({ id }) {
    const mine = told.filter((t) => t.id === id)
    if (!mine.length) return 'silent'
    if (mine.some((t) => t.read && !t.lie)) return 'elsewhere'
    return mine.some((t) => t.read) ? 'bluffed' : null
  }

  const met = ridden.map((place) => {
    const { kind, spots, patch } = place
    const about = (t) => t.kind === kind && patch.has(t.spot)
    const heard = told.filter(about)
    const warnings = heard.filter((t) => t.read && !t.lie)
    // Nearly everyone knows some spot of nearly every patch, so only the spots that the skis passed count.
    const passed = spots.filter((s) => patch.has(s.spot)).map(({ spot }) => key({ kind, spot }))
    const knew = (r) => passed.some((spot) => known.has(r.id + '|' + spot))
    const others = rivals.filter((r) => knew(r) && !cut.has(r.id) && !heard.some((t) => t.id === r.id))
    const counted = others.length > NAMED
    return {
      ...place,
      warnings,
      warned: rivals.filter((r) => warnings.some((t) => t.id === r.id)),
      counted,
      quiet: counted ? others : others.filter(spent),
      // Whether nobody had said a word of the place, or was about to.
      untold: !heard.length && !unsaid.some(about),
    }
  })

  function silence({ warned, quiet, counted, untold, trouble }) {
    if (counted) {
      const silent = quiet.filter((r) => spent(r) === 'silent')
      const rest = quiet.length - silent.length
      if (!silent.length)
        return [`${count(rest, warned.length > 0)} knew.`, ...(untold ? ['Nobody told you.'] : [])]
      const who = silent.length > NAMED ? count(silent.length, warned.length > 0) : names(silent)
      return [`${who} ${SPENT.silent}.`, ...(rest ? [`${count(rest, true)} knew.`] : [])]
    }
    if (!quiet.length) return trouble && untold ? ['Nobody warned you.'] : []
    return Object.entries(SPENT).flatMap(([how, words]) => {
      const who = quiet.filter((r) => spent(r) === how)
      return who.length ? [`${names(who)} ${words}.`] : []
    })
  }
  function line(place) {
    const { kind, fork, spots, warnings, warned, quiet, trouble } = place
    const words = WORDS[kind]
    // A warning has the distance at which they named this patch.
    const d = trouble ? trouble.station * STEP : start(warned.length ? warnings : spots)
    const at = (fork === null ? '' : `in the ${course.glades[fork].name} shortcut `) + 'at ' + down(d)
    const said = [`You ${words.crossed} ${words.a} ${at}.`]
    if (trouble) {
      said[0] = `You ${trouble.tree ? 'hit a tree' : words.fell} ${at}.`
      if (warned.length) said.push(`${names(warned)} warned you.`)
    } else if (warned.length)
      said[0] = `${names(warned)} warned you of ${words.the} ${at}, and you ${words.crossed} it.`
    return {
      text: [...said, ...silence(place)].join(' '),
      kind,
      fork,
      d,
      spots: spots.map((s) => s.spot),
      warned: warned.map((r) => r.id),
      quiet: quiet.map((r) => r.id),
    }
  }
  function bluff(lie) {
    const { id, kind, spot, fork, station, where } = lie
    const d = station * STEP
    const none = clear(lie, course) ? ' There was none.' : ''
    return {
      text: `${names(rivals.filter((r) => r.id === id))} warned you of ${WORDS[kind].a} ${where} at ${down(d)}. It was a bluff.${none}`,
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
  const chosen = []
  // Two patches can have stood on one line before the start. It is quoted once.
  const quoted = (p) => p.warnings.some((t) => chosen.some((c) => c.warnings.some((w) => w.read === t.read)))
  function choose(fits, score) {
    const from = met.filter((p) => !chosen.includes(p) && fits(p) && !quoted(p))
    const [best] = from.sort((a, b) => score(b) - score(a) || start(a.spots) - start(b.spots))
    if (best) chosen.push(best)
  }
  const knowing = (p) => p.warned.length + p.quiet.length
  choose(
    (p) => p.trouble && (knowing(p) || p.untold),
    (p) => (p.trouble.fell ? 10 : 0) + knowing(p),
  )
  choose(knowing, knowing)
  const lie = told.find((t) => t.read && t.lie)
  if (!lie)
    choose(
      (p) => p.warned.length,
      (p) => p.warned.length,
    )
  return [...chosen.map(line), ...(lie ? [bluff(lie)] : [])]
}
