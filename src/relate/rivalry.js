// Race graphs are read only during loading and settlement. A player revisiting
// the results gets the same field, even if another heat has started to load.
import { circuitFeelings } from './feelings.js'
import { graphView } from './graph-view.js'
import { ask } from './paddock.js'
import { readDossier } from './dossier.js'
import { feelings } from './statements/mind-memory.js'
import { grudges } from './statements/feelings.js'

export function stance(row, cause) {
  if (!row) return null
  if (row.grudge > 0 && cause?.kind === 'shove')
    return cause.victim === cause.rider ? 'Remembers your shove' : 'You shoved a teammate'
  if (row.grudge >= 0.6) return 'Holding a grudge from a previous race'
  if (row.respect >= 0.7) return 'Respects your racing'
  return null
}

export async function readStances(engine, field, player) {
  const rows = await Promise.all(
    field.minds().map(async ({ id, mind }) => {
      const playerRow = (await engine.call(mind.handle, feelings))?.find((f) => f.id === player)
      const cause =
        playerRow?.grudge > 0 &&
        (await engine.call(mind.handle, grudges, { threshold: 0 }))?.findLast((e) => e.target === player)
      return [id, stance(playerRow, cause)]
    }),
  )
  return new Map(rows)
}

// The next Circuit field has no open graphs yet. Project the same witnessed
// causes its riders will carry into the next heat, including quiet-heat decay.
export function circuitStances(event, rivals) {
  const next = circuitFeelings(event)
  return rivals.map((rider) => {
    const {
      rivals: [player],
      causes,
    } = next.seed(rider, [{ id: 'player', name: 'You' }])
    const shove = causes.findLast((e) => e.rider === 'player' && e.kind === 'shove')
    return stance(player, shove && { kind: shove.kind, victim: shove.other, rider: rider.id })
  })
}

export function showCircuitStances(table, event, rivals) {
  if (!table?.isConnected) return
  const labels = circuitStances(event, rivals)
  for (const [i, label] of labels.entries()) {
    if (!label) continue
    const cell = table.rows[i + 1].cells[0] // The first row is the player.
    const text = table.ownerDocument.createElement('small')
    text.textContent = label
    cell.append(text)
  }
}

export function webGraph({ riders, shows, tips }) {
  const nodes = riders.map(({ id, name, crew, player }) => ({
    id,
    label: player ? 'Self' : 'Rider',
    props: { name, crew },
  }))
  const edges = []
  function add(from, to, type, props) {
    edges.push({ id: [from, type, to].join('|'), from, to, type, props })
  }
  const groups = new Set()
  for (const { id, crew } of riders) {
    if (!crew) continue
    const key = 'crew:' + crew
    if (!groups.has(crew)) nodes.push({ id: key, label: 'Crew', props: { name: crew } })
    groups.add(crew)
    add(id, key, 'CREW', {})
  }
  const active = new Set(riders.map((r) => r.id))
  const latest = new Map()
  for (const pair of shows)
    if (active.has(pair.from) && active.has(pair.to)) latest.set(pair.from + '|' + pair.to, pair)
  for (const { from, to, grudge, respect } of latest.values()) add(from, to, 'SHOWS', { grudge, respect })
  for (const { from, to, n } of tips) add(from, to, 'SHARED_WITH', { n })
  return { nodes, edges }
}

export async function readRivals(engine, field, heat) {
  const paddock = field.paddock
  const cards = new Map()
  const names = new Map(heat.riders.map((r) => [r.id, r.name]))
  // Each rider has a separate handle. Queue the snapshots in one pass
  // and keep the field order even if the worker replies out of order.
  const riders = field.minds().filter(({ mind }) => !mind.closed)
  const [graph, ...reports] = await Promise.all([
    ask(engine, paddock, 'web'),
    ...riders.map(({ mind }) => readDossier(engine, mind, paddock)),
  ])
  const web = graph?.[0]
  for (const [i, lines] of reports.entries()) {
    if (lines?.length) cards.set(riders[i].id, lines)
  }
  return cards.size ? { cards, names, web } : null
}

// The same choice can be made on the graph or with a controller button.
// Render all names and copy from the snapshot as text.
export function rivalryPanel({ cards, names, web }, panel, back) {
  let view
  const close = () => {
    view?.destroy()
    back()
  }
  panel(
    'Race report',
    'Rivals',
    '<div id="rivalCards" class="heatStory"></div>',
    [['Back to results', close]],
    close,
  )
  const root = document.getElementById('rivalCards')
  function add(parent, tag, text) {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    parent.append(el)
    return el
  }
  const buttons = new Map()
  for (const id of cards.keys()) {
    const button = add(root, 'button', names.get(id))
    button.className = 'watch'
    button.onclick = () => show(id)
    buttons.set(id, button)
  }
  const heading = add(root, 'h3')
  const details = add(root, 'ul')
  details.setAttribute('aria-live', 'polite')
  const relationships = add(root, 'p')
  function show(id) {
    if (!cards.has(id)) return
    for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(key === id))
    heading.textContent = names.get(id)
    details.replaceChildren()
    for (const line of cards.get(id)) add(details, 'li', line.text)
    const facts = []
    const crew = web?.riders.find((x) => x.id === id)?.crew
    if (crew) facts.push('Crew · ' + crew)
    for (const tip of web?.tips ?? [])
      if (tip.from === id)
        facts.push('Told ' + names.get(tip.to) + ' about ' + tip.n + (tip.n === 1 ? ' spot' : ' spots'))
    for (const pair of web?.shows ?? [])
      if (pair.from === id) {
        if (pair.grudge >= 0.6) facts.push('Holds a grudge against ' + names.get(pair.to))
        else if (pair.respect >= 0.7) facts.push('Respects ' + names.get(pair.to))
      }
    relationships.textContent = facts.join(' · ')
  }
  if (web) {
    add(root, 'h3', 'Rivalry web')
    const chart = add(root, 'canvas')
    chart.style.cssText = 'display:block;width:100%;height:170px;background:#061628;border-radius:10px'
    chart.setAttribute('aria-label', 'Crews, public rivalries and tips in orange')
    view = graphView(chart, { onSelect: (node) => show(node?.id) })
    view.update(webGraph(web))
  }
  show(cards.keys().next().value)
  return { dispose: () => view?.destroy() }
}
