// Rider cards (#169): a portrait rendered from the model (scripts/cast-cards.mjs), the rider's
// name, crew, three stat bars, signature trick and, when known, their stance toward the player.
// Portraits are fetched only when a card is shown. The rider select and line-up (#185) use these.
import './cast-cards.css'
import { cardFacts } from './cast-card-facts.js'

export { STATS, cardFacts } from './cast-card-facts.js'

const portraits = import.meta.glob('./assets/cast/*.webp', { eager: true, query: '?url', import: 'default' })

// The portrait URL for a rider id, or null when there is none.
export function portrait(id) {
  return portraits[`./assets/cast/${id}.webp`] ?? null
}

// rider: a cast rider or its id. stance: an optional { label, line } toward the player, from the
// career store (#72) or the cast. Returns an <article> to place in any menu.
export function riderCard(rider, { stance = null } = {}) {
  const facts = cardFacts(rider)
  const card = el('article', 'rider-card')
  card.dataset.rider = facts.id
  card.style.setProperty('--livery', facts.livery)
  card.style.setProperty('--crew', facts.crewColour)
  const url = portrait(facts.id)
  if (url) {
    const img = el('img', 'rider-card-portrait')
    Object.assign(img, { src: url, alt: '', width: 512, height: 512, decoding: 'async', loading: 'lazy' })
    card.append(img)
  }
  const body = el('div', 'rider-card-body')
  body.append(el('h3', 'rider-card-name', facts.name), el('p', 'rider-card-crew', facts.crew))
  const stats = el('dl', 'rider-card-stats')
  for (const { label, value } of facts.stats) {
    const bar = el('dd')
    bar.style.setProperty('--value', value)
    bar.setAttribute('aria-label', `${label} ${Math.round(value * 10)} of 10`)
    stats.append(el('dt', '', label), bar)
  }
  body.append(stats)
  const trick = el('p', 'rider-card-signature')
  trick.append(el('span', '', 'Signature'), ' ', facts.signature)
  body.append(trick)
  if (stance) {
    const s = el('p', 'rider-card-stance')
    s.append(el('strong', '', stance.label))
    if (stance.line) s.append(' ', stance.line)
    body.append(s)
  }
  card.append(body)
  return card
}

function el(tag, className = '', text = null) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== null) node.textContent = text
  return node
}
