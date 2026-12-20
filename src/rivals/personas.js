import { randomFrom } from '../botany.js'

// The built-in cast of AI riders. Each `id` is permanent: never reuse, rename or derive it
// from list order, as with a course id. Names, crews and looks are placeholders until the
// cast bible (#163) lands; replace them then and keep every id.
// Each rider's mistake and form (#152) are start values until then too.
// Traits run from 0 to 1. Policy v2 (#152) reads two more: `mistake`, how often the rider picks a
// weaker tactic, and `form`, which moves its skill on the day (0.5 is usual form).
export const TRAITS = ['skill', 'risk', 'aggression', 'accuracy', 'flair', 'mistake', 'form']

const rider = (id, name, colour, [skill, risk, aggression, accuracy, flair, mistake, form], role) => ({
  id,
  name,
  colour,
  role,
  crew: null, // set from the cast bible (#163)
  skill,
  risk,
  aggression,
  accuracy,
  flair,
  mistake,
  form,
})

export const cast = Object.freeze(
  [
    rider('rider-01', 'Rider One', '#d6342c', [0.95, 0.55, 0.65, 0.85, 0.5, 0.2, 0.6], 'expert'),
    rider('rider-02', 'Rider Two', '#1f6fd1', [0.9, 0.6, 0.75, 0.75, 0.55, 0.25, 0.45], 'expert'),
    rider('rider-03', 'Rider Three', '#f2b818', [0.45, 0.45, 0.35, 0.6, 0.4, 0.7, 0.55], 'novice'),
    rider('rider-04', 'Rider Four', '#3aa655', [0.5, 0.35, 0.3, 0.55, 0.3, 0.65, 0.4], 'novice'),
    rider('rider-05', 'Rider Five', '#7b3fc4', [0.75, 0.35, 0.4, 0.97, 0.25, 0.35, 0.5], 'sharpshooter'),
    rider('rider-06', 'Rider Six', '#ff7a1a', [0.75, 0.6, 0.55, 0.6, 0.95, 0.6, 0.65], 'showman'),
    rider('rider-07', 'Rider Seven', '#111827', [0.7, 0.95, 0.85, 0.45, 0.6, 0.75, 0.5], 'bold'),
    rider('rider-08', 'Rider Eight', '#14b8c4', [0.7, 0.08, 0.2, 0.75, 0.15, 0.3, 0.4], 'cautious'),
    rider('rider-09', 'Rider Nine', '#e5489b', [0.8, 0.5, 0.6, 0.7, 0.65, 0.4, 0.6], null),
    rider('rider-10', 'Rider Ten', '#8a5a2b', [0.65, 0.4, 0.5, 0.8, 0.45, 0.45, 0.35], null),
    rider('rider-11', 'Rider Eleven', '#9ca3af', [0.6, 0.7, 0.7, 0.65, 0.7, 0.55, 0.55], null),
    rider('rider-12', 'Rider Twelve', '#a3d93b', [0.85, 0.3, 0.45, 0.85, 0.35, 0.3, 0.45], null),
  ].map((p) => Object.freeze(p)),
)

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
    ids.add(p.id)
    names.add(p.name)
  }
}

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
