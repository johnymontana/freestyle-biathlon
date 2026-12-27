import { randomFrom } from '../botany.js'
import { crews as crewData, riders } from './cast.js'

// The built-in cast of AI riders, generated from the cast vault in docs/cast (#163, ADR 0031):
// edit a rider's note and run `pnpm cast`. Each `id` is permanent: never reuse, rename or
// derive it from list order, as with a course id. Persona numbers keep the meaning policy.js
// gives them and run from 0 to 1. Policy v2 (#152) reads two more: `mistake`, how often the
// rider picks a weaker tactic, and `form`, which moves its skill on the day (0.5 is usual form).
export const TRAITS = ['skill', 'risk', 'aggression', 'accuracy', 'flair', 'mistake', 'form']
// Policy v3 (#323) reads three more at the graded range: `prone` and `standing`, the rider's skill
// at each stage, and `composure`, how well it shoots under pressure. A note without them takes
// its accuracy for each.
export const SHOOTING = ['prone', 'standing', 'composure']
// The five livery slots the palette mask in #164 paints, and the outline choices #165 builds.
export const PALETTE = ['jacket', 'trousers', 'trim', 'headwear', 'skis']
export const SILHOUETTES = Object.freeze({
  build: ['lean', 'standard', 'broad'],
  headwear: ['helmet', 'beanie', 'bobble', 'cap', 'headband'],
  pack: ['none', 'hip', 'vest', 'daypack'],
})

const freeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v)
  return Object.freeze(o)
}

export const crews = freeze(
  crewData.map((c) => ({ ...c, members: riders.filter((r) => r.crew === c.id).map((r) => r.id) })),
)
export const cast = freeze(riders.map((r) => ({ ...r })))

// The cast member with this permanent id, or undefined.
export const persona = (id) => cast.find((p) => p.id === id)

// Throws on a malformed rider or a duplicate id or name.
export function validateCast(riders) {
  const ids = new Set()
  const names = new Set()
  for (const p of riders) {
    if (typeof p.id !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(p.id) || ids.has(p.id))
      throw new Error('Invalid or duplicate rider ID: ' + p.id)
    if (typeof p.name !== 'string' || !p.name.trim() || names.has(p.name))
      throw new Error('Invalid or duplicate rider name: ' + p.name)
    if (!/^#[0-9a-f]{6}$/.test(p.colour)) throw new Error(`Invalid colour for ${p.id}: ${p.colour}`)
    for (const t of TRAITS)
      if (!(typeof p[t] === 'number' && p[t] >= 0 && p[t] <= 1))
        throw new Error(`Invalid ${t} for ${p.id}: ${p[t]}`)
    for (const t of SHOOTING)
      if (t in p && !(typeof p[t] === 'number' && p[t] >= 0 && p[t] <= 1))
        throw new Error(`Invalid ${t} for ${p.id}: ${p[t]}`)
    ids.add(p.id)
    names.add(p.name)
  }
}

// Whether a rider starts a heat with a grudge against the player (#457, ADR 0066): one whose note gives them
// the stance 'rival', unless the player rides at Relaxed. difficulty: the player's own, 'easy', 'normal' or
// 'hard' (fromSetting in ./director.js), not the band that a Circuit's stage races, which is 'easy' at
// Standard. Without one nobody has a grudge.
export const resents = (p, difficulty) =>
  p.stance === 'rival' && (difficulty === 'normal' || difficulty === 'hard')

// n distinct riders from the cast, a seeded draw keyed by the course's permanent run number,
// so a course and seed always give the same field in the same order.
export function lineup(course, n, seed, riders = cast) {
  const random = randomFrom((Math.imul(seed >>> 0, 2654435761) ^ Math.imul(course.run, 40503)) >>> 0)
  const pool = [...riders]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, Math.max(0, Math.min(n, pool.length)))
}
