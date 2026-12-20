// What a rider card (#169) says, without the DOM: src/cast-cards.js draws it.
import { crews, riders } from './rivals/cast.js'
import { moves } from './freestyle.js'

// The three bars, each from one trait in 0–1.
export const STATS = [
  { label: 'Pace', trait: 'skill' },
  { label: 'Shooting', trait: 'accuracy' },
  { label: 'Style', trait: 'flair' },
]

// rider: a cast rider or its id. Returns its name, crew, colours, stat values and signature trick.
export function cardFacts(rider) {
  const r = typeof rider === 'string' ? riders.find((p) => p.id === rider) : rider
  if (!r) throw new Error('No rider ' + rider)
  const crew = crews.find((c) => c.id === r.crew)
  return {
    id: r.id,
    name: r.name,
    crew: crew?.name ?? '',
    crewColour: crew?.trim ?? '#ffffff',
    livery: r.colour,
    stats: STATS.map(({ label, trait }) => ({ label, value: Math.max(0, Math.min(1, r[trait] ?? 0)) })),
    signature: moves[r.signature]?.name ?? r.signature,
  }
}
