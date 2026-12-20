// Rider portraits (#169): one 512 px transparent WebP per rider, rendered from the skier model in
// the rider's livery and a pose from their own moves by scripts/cast-cards.mjs. The rider select
// and line-up (#185) show them. Only the URLs are bundled; an image loads when it is shown.
const portraits = import.meta.glob('./assets/cast/*.webp', { eager: true, query: '?url', import: 'default' })

// Pixels a side.
export const PORTRAIT_SIZE = 512

// The portrait URL for a rider id, or null when there is none.
export function portrait(id) {
  return portraits[`./assets/cast/${id}.webp`] ?? null
}
