// Only the evidence that prompted the move reaches the tape. A blank rel
// names a node directly. A non-empty rel records a relationship read at
// that turn, including incoming edges. No handle, private vector or score.
import { persona } from '../rivals/personas.js'

const id = /^[a-zA-Z0-9_-]{1,48}$/
const cell = /^(ice|well)@r\d{1,3}:s(\d{1,5}):l(\d{1,3})$/
const number = /^\d{1,12}$/
const actions = {
  tuck: 'tucking',
  brake: 'braking',
  carveL: 'turning left',
  carveR: 'turning right',
  jump: 'lining up the jump',
  fork: 'taking the fork',
}
const step = (label, key, rel = '') => ({ label, key: String(key), rel })
const is = (s, label, rel = '') => s?.label === label && s.rel === rel

export function riderName(key) {
  if (key === 'you' || key === 'player') return 'you'
  return persona(key)?.short ?? key[0].toUpperCase() + key.slice(1)
}

// An untrusted replay cannot add properties, free-form text, or a new
// relationship to a reason. Check whole paths, including their endpoints.
export function validPath(path) {
  if (!Array.isArray(path) || !path.length || path.length > 4) return false
  for (const s of path)
    if (
      !s ||
      typeof s !== 'object' ||
      Object.keys(s).length !== 3 ||
      typeof s.key !== 'string' ||
      typeof s.rel !== 'string' ||
      typeof s.label !== 'string'
    )
      return false
  const [a, b, c, d] = path
  if (is(a, 'Belief'))
    return (
      cell.test(a.key) &&
      is(b, 'Revision', 'WAS') &&
      number.test(b.key) &&
      (!d || (is(c, 'Revision', 'BEFORE') && number.test(c.key))) &&
      is(d ?? c, 'Seen', 'BECAUSE') &&
      number.test((d ?? c).key)
    )
  if (!is(a, 'Tactic')) return false
  if (!b) return a.key === 'recover'
  if (d) return false
  if (is(b, 'Rival', 'FEELS'))
    return (
      ['draft', 'block', 'shove', 'settle'].includes(a.key) &&
      id.test(b.key) &&
      (!c ||
        (['block', 'shove'].includes(a.key) &&
          is(c, 'Cause', 'BECAUSE') &&
          /^\d{1,10}:\d{1,10}$/.test(c.key)))
    )
  if (is(b, 'Belief'))
    return (
      a.key === 'settle' &&
      cell.test(b.key) &&
      (!c ||
        (is(c, 'Rival', 'HEARD_FROM') && id.test(c.key)) ||
        (is(c, 'Revision', 'WAS') && number.test(c.key)) ||
        (is(c, 'Spot', 'ABOUT') && c.key === b.key.split('@')[1]))
    )
  if (is(b, 'Payoff'))
    return (
      a.key === 'settle' &&
      is(c, 'Rival', 'AGAINST') &&
      id.test(c.key) &&
      /^[a-zA-Z0-9_/-]{1,96}\|shove\|[a-zA-Z0-9_-]{1,48}$/.test(b.key) &&
      b.key.endsWith('|' + c.key)
    )
  if (c) return false
  if (is(b, 'MCell')) return a.key === 'conserve' && number.test(b.key)
  if (is(b, 'Episode'))
    return (
      Object.hasOwn(actions, b.key) &&
      a.key === (b.key === 'fork' ? 'send' : b.key === 'brake' ? 'conserve' : 'settle')
    )
  return is(b, 'Tendency') && a.key === 'settle' && ['forkLeft', 'forkRight'].includes(b.key)
}

// Tactic nodes are seeded before the first turn. INTENDS itself is only
// committed after the decision, so it is never claimed as prior evidence.
export function decisionPath(it, decision, belief) {
  const path = [step('Tactic', it.tactic)]
  if (it.reason === 'hazard' || it.reason === 'map') {
    if (!belief?.key) return null
    path.push(step('Belief', belief.key))
    if (belief.teller) path.push(step('Rival', belief.teller, 'HEARD_FROM'))
    else if (belief.crash != null) path.push(step('Revision', belief.crash, 'WAS'))
    else path.push(step('Spot', belief.key.split('@')[1], 'ABOUT'))
  } else if (it.reason === 'grudge' || it.reason === 'respect') {
    const other = decision.near.find((r) => r.id === it.target)
    if (!other) return null
    path.push(step('Rival', other.id, 'FEELS'))
    if (it.reason === 'grudge' && other.cause)
      path.push(step('Cause', other.cause.heat + ':' + other.cause.seq, 'BECAUSE'))
  } else if (it.reason === 'payoff') {
    path.push(
      step('Payoff', decision.learn.context + '|shove|' + it.target),
      step('Rival', it.target, 'AGAINST'),
    )
  } else if (it.reason === 'recall') path.push(step('Episode', it.action))
  else if (it.reason === 'piste') path.push(step('MCell', decision.entry))
  else if (it.reason === 'shadow') path.push(step('Tendency', decision.section))
  return validPath(path) ? path : null
}

function explain(path) {
  if (!validPath(path)) return [null, '']
  const [a, b, c] = path
  if (a.label === 'Belief') return ['surprise', 'I didn’t know about ' + snow(a.key) + ' here']
  if (!b) return [null, 'Getting back on my skis']
  if (b.label === 'Belief') {
    const hazard = snow(b.key)
    if (c?.label === 'Revision') return ['learned', 'I fell here before. Avoiding ' + hazard]
    if (c?.label === 'Rival')
      return ['avoid', 'Avoiding ' + hazard + ' ' + riderName(c.key) + ' warned me about']
    return ['avoid', 'Steering clear of ' + hazard]
  }
  if (b.label === 'Rival') {
    const who = riderName(b.key)
    if (a.key === 'settle') return ['follow', 'Giving my teammate ' + who + ' room']
    if (a.key === 'draft') return ['follow', 'Following ' + (who === 'you' ? 'your' : who + '’s') + ' line']
    const move = a.key === 'block' ? 'Holding the line against ' : 'Shoving '
    return ['block', move + who + (c ? ' after that shove' : '')]
  }
  if (b.label === 'Payoff') return ['learned', 'Holding back after past shoves against ' + riderName(c.key)]
  if (b.label === 'MCell') return ['fork', 'Staying on the piste. My map favours it.']
  if (b.label === 'Tendency') return ['fork', 'Covering the side you usually take']
  return [
    b.key === 'fork' ? 'fork' : 'learned',
    'I’ve done well ' + actions[b.key] + ' in similar conditions',
  ]
}

const snow = (key) => (key.startsWith('ice@') ? 'ice' : 'a tree well')
export const reasonKind = (path) => explain(path)[0]
export const reasonText = (path) => explain(path)[1]

const recent = new WeakMap()
function memory(heat, id) {
  if (!recent.has(heat)) recent.set(heat, new Map())
  const riders = recent.get(heat)
  if (!riders.has(id)) riders.set(id, { last: -Infinity, signature: null })
  return riders.get(id)
}

function append(heat, rider, path, t, at) {
  const state = memory(heat, rider.id)
  if (t - state.last < 2) return null
  const [kind, text] = explain(path)
  if (!kind) return null
  const spot = cell.exec(path.find((s) => s.label === 'Belief')?.key)
  const station = spot ? Number(spot[2]) : at.station
  const lane = spot ? Number(spot[3]) : at.lane
  const reason = { t, rider: rider.id, kind, text, station, lane, path }
  ;(heat.reasons ??= []).push(reason)
  state.last = t
  return reason
}

// Record at adoption, never when a pending decision misses its deadline.
export function recordReason(heat, rider, it, at) {
  const state = memory(heat, rider.id)
  const signature = it && [it.tactic, it.reason, it.target, it.lane, it.action].join('|')
  if (signature === state.signature) return null
  state.signature = signature
  return it?.because ? append(heat, rider, it.because, heat.clock, at) : null
}

export function recordCrashReason(heat, rider, hit, row) {
  if (!row) return null
  const path = [step('Belief', row.key), step('Revision', row.head, 'WAS')]
  if (row.head !== row.revision) path.push(step('Revision', row.revision, 'BEFORE'))
  path.push(step('Seen', row.event, 'BECAUSE'))
  return append(heat, rider, path, hit.t, hit)
}
