// The riders of a tooling heat, made without reading a file, so a page can race the same field as
// ./heat-runner.mjs does in Node. The caller brings the course's baked lines.
import { baseline, rival, v2, v3 } from '../../src/rivals/policy.js'
import { minded } from '../../src/rivals/minded.js'
import { castEntries, heatRules } from '../../src/rivals/field.js'
import { cast as castList } from '../../src/rivals/personas.js'
import { difficultyCast, directed, director } from '../../src/rivals/director.js'
import { randomFrom } from '../../src/botany.js'
import { rulesetOf } from '../../src/race.js'
import { formatOf } from '../../src/formats.js'
import { player } from './players.mjs'

export const entriesFromPersonas = (personas) =>
  personas.map((persona, i) => ({
    id: 'r' + (i + 1),
    name: 'Rider ' + (i + 1),
    persona,
    drive: baseline(persona),
  }))

// The fields a heats file can race: seeded baseline riders, or riders from the cast on the
// tuned rival policy, policy v2 (#152) or policy v3 (#323) and the baked lines, as a Quick Run
// heat races them (#52, #53).
const CAST_POLICIES = { rival, v2, v3 }
export const POLICIES = ['baseline', ...Object.keys(CAST_POLICIES), 'mind']

// Whether a policy's riders come from the cast and so need the course's baked lines.
export const needsLines = (policy) => policy === 'mind' || Object.hasOwn(CAST_POLICIES, policy)

const between = (random, lo, hi) => lo + (hi - lo) * random()

// The seeded field of the heats and quality tools, so a course and seed always give the same riders.
export function fieldFor(run, seed, riders) {
  const random = randomFrom(Math.imul(seed, 7919) + run)
  return entriesFromPersonas(
    Array.from({ length: riders }, () => ({
      skill: between(random, 0.45, 0.95),
      risk: random(),
      aggression: random(),
      accuracy: between(random, 0.4, 0.95),
      flair: random(),
    })),
  )
}

// The fields a minds heat races (#59): riders from the cast on the minded policy, policy v2
// whose tactic a rider's mind may name. Only simulateMinds in ./minds-runner.mjs races it, since
// a mind answers asynchronously; to simulate() it is policy v2. Under the graded range a minded rider
// shoots as policy v3 does, as src/main.js races it (#328).
const mindedUnder = (rules) => {
  const graded = rulesetOf(rules).range === 2
  return (p, baked) => minded(p, baked, undefined, { graded })
}

// One heat of the seeded field but for its start delays: heatSetup in ./heat-runner.mjs adds those.
// lines: the course's baked lines, for a policy that needsLines. make() returns fresh entries each
// call. startType is a type name; a mass or interval heat starts with { type: startType }.
export function fieldSetup(
  course,
  { seed, riders, level = null, rules = '1', start = 'mass', policy = 'baseline', difficulty = null, format },
  lines,
) {
  if (!POLICIES.includes(policy)) throw new Error(`unknown policy ${policy}; expected one of ${POLICIES}`)
  if (difficulty && policy !== 'v2' && policy !== 'v3' && policy !== 'mind')
    throw new Error('a difficulty needs policy v2, v3 or mind')
  const cast = CAST_POLICIES[policy] ?? (policy === 'mind' ? mindedUnder(rules) : undefined)
  const baked = cast && lines
  if (cast && !baked) throw new Error(`${course.id} has no baked lines for the ${policy} policy`)
  // A cast field races as a Quick Run heat does, with its lanes and miss holds.
  const event = format && formatOf(format)
  const options = {
    ...(cast ? heatRules : {}),
    ...(event && { format: event.heat, penalties: event.misses }),
  }
  if (event) {
    start = event.start
    if (event.solo) riders = 1
  }
  // A minded field's brains by rider id, for simulateMinds: the director's wrapper hides drive.brain.
  const make = () => {
    const field = difficulty ? { cast: difficultyCast(difficulty, castList) } : {}
    const brains = new Map()
    const drive = (p) => {
      const d = cast(p, baked)
      if (d.brain) brains.set(p.id, d.brain)
      return d
    }
    const entries = cast
      ? castEntries(course, riders, seed, { ...field, drive })
      : fieldFor(course.run, seed, riders)
    // The scripted player replaces rider r1, mind and all.
    if (level) brains.delete(entries[0].id)
    if (level)
      Object.assign(entries[0], {
        id: 'you',
        name: 'Player (' + level + ')',
        persona: null,
        // The scripted player keeps the centre, as the player does in the game.
        lane: undefined,
        drive: player(level),
      })
    const made = difficulty ? directed(entries, director({ player: 'you' })) : entries
    return Object.assign(made, { brains })
  }
  return { make, options, startType: start, lines: baked }
}
