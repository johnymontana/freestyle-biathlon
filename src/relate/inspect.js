// The developer panel (#62) takes a copy on demand. A replay uses only the
// copy taken at the finish (or at pause for an unfinished run).
import { STEP } from '../terrain.js'
import { stationAt } from './lattice.js'
import { readSnapshot } from './seed.js'
import { snowMarkers, markerColor } from './snow-markers.js'
import * as reads from './statements/inspect.js'

// Keep the styles in the same lazy chunk as this panel.
const css = import.meta.env
  ? import.meta.glob('./inspect.css', { eager: true, query: '?inline', import: 'default' })['./inspect.css']
  : ''

const entries = Object.entries(reads)

export async function inspectMind(engine, mind, d, clock) {
  if (!engine || !mind || mind.closed) return null
  const params = { run: mind.run, station: stationAt(d) }
  // One worker request per rider, including the transaction boundaries.
  const rows = await readSnapshot(
    engine,
    mind.handle,
    entries.map(([, statement]) => [statement, params]),
  )
  if (!rows || rows.some((part) => !part)) return null
  const copy = Object.fromEntries(entries.map(([name], i) => [name, rows[i]]))
  copy.snow = copy.snow[0].facts.map(([key, kind, conf, source, t, station, lane]) => ({
    key,
    kind,
    conf,
    source,
    t,
    station,
    lane,
  }))
  return { ...copy, d, clock, bytes: engine.memoryBytes?.() }
}

const pct = (n) => Math.round(n * 100) + '%'
const metres = (row) => row.station * STEP + ' m'
const position = (row) => metres(row) + ' · lane ' + (row.lane + 1)
const kind = (row) => (row.kind === 'goodLine' ? 'good line' : row.kind)
const tabs = {
  ahead: 'Snow',
  tips: 'Tips',
  feelings: 'Rivals',
  plan: 'Plan',
  episodes: 'Episodes',
  counts: 'Graph',
}

function add(parent, tag, text, cls) {
  const item = parent.ownerDocument.createElement(tag)
  if (cls) item.className = cls
  if (text != null) item.textContent = text
  parent.append(item)
  return item
}

// Menu up/down and the controller use the same targets as the results panel.
function button(parent, label, action, pressed) {
  const b = add(parent, 'button', label, 'watch')
  b.onclick = action
  if (pressed != null) b.setAttribute('aria-pressed', pressed)
  return b
}

function pair(parent, left, right) {
  const row = add(parent, 'div', null, 'mindPair')
  add(row, 'b', left)
  add(row, 'span', right)
}

function list(root, data, tab, names, finished, page = 0) {
  root.replaceChildren()
  const { clock, revisions } = data
  const all = finished && tab === 'ahead'
  const rows = all ? data.snow : data[tab]
  const time = (t) => Math.max(0, Math.round(clock - t)) + 's ago'
  const title = {
    ahead: all ? 'End-of-heat beliefs' : 'Most confident ahead',
    tips: 'Heard from other riders',
    feelings: 'Respect · Grudge · Trust',
    plan: 'Next plan steps',
    episodes: 'Last five episodes',
    counts: 'Nodes by label',
  }
  add(root, 'small', title[tab] + ' · ' + rows.length)
  if (tab === 'counts')
    pair(root, 'Engine memory', data.bytes ? (data.bytes / 1048576).toFixed(1) + ' MiB' : 'Unavailable')
  if (!rows.length) add(root, 'p', tab === 'episodes' ? 'No episodes recorded.' : 'Nothing to show here yet.')
  if (rows.length > 10) {
    const pages = add(root, 'div', null, 'mindRiders')
    const show = (i) => {
      list(root, data, tab, names, finished, i)
      root.querySelector('button:not(:disabled)')?.focus()
    }
    button(pages, 'Previous', () => show(page - 1)).disabled = !page
    button(pages, 'Next', () => show(page + 1)).disabled = (page + 1) * 10 >= rows.length
  }
  for (const row of rows.slice(page * 10, page * 10 + 10)) {
    if (tab === 'plan') pair(root, position(row), row.action)
    else if (tab === 'counts') pair(root, row.label, row.n)
    else if (tab === 'episodes') pair(root, row.kind + ' · ' + metres(row), row.action + ' · ' + row.outcome)
    else if (tab === 'feelings')
      pair(
        root,
        row.name + (row.mate ? ' · crew' : ''),
        [row.respect, row.grudge, row.trust].map(pct).join(' · '),
      )
    else {
      const changes = revisions.filter((r) => r.key === row.key)
      const b = button(root, null, () => {
        history.hidden = !history.hidden
        b.setAttribute('aria-expanded', !history.hidden)
      })
      b.classList.add('mindFact')
      const source = row.teller ? 'from ' + (names.get(row.teller) ?? row.teller) : row.source
      const mark = add(b, 'i')
      mark.style.background = markerColor(row)
      add(b, 'b', kind(row) + ' · ' + position(row))
      add(b, 'span', pct(row.conf))
      add(b, 'span', source + ' · ' + time(row.t))
      add(b, 'span', 'History ' + changes.length)
      const history = add(root, 'div', null, 'mindChanges')
      history.hidden = true
      b.setAttribute('aria-expanded', false)
      if (!changes.length) add(history, 'p', 'No recorded changes.')
      for (const c of changes) {
        const cause = c.cause + (c.teller ? ' by ' + (names.get(c.teller) ?? c.teller) : '')
        pair(history, cause + ' · ' + time(c.t), pct(c.prior) + ' → ' + pct(c.conf))
      }
    }
  }
}

export function inspector({ engine, field, heat, world }) {
  const names = new Map(heat.riders.map((r) => [r.id, r.name]))
  const minds = new Map(field.minds().map(({ id, mind }) => [id, mind]))
  let selected = minds.keys().next().value
  let tab = 'ahead'
  let enabled = true
  let disposed = false
  let finished = false
  let frozen = new Map()
  let markers, menu
  const snow = () => (markers ??= snowMarkers(world))

  function take(id) {
    const rider = heat.riders.find((r) => r.id === id)
    return inspectMind(engine, minds.get(id), rider.race.d, heat.clock).catch(() => null)
  }

  // Replay borrows the hidden results or pause panel. Preserve its actual
  // nodes, including the controls' event listeners and scroll position.
  function hide() {
    const old = menu
    menu = null
    if (!old?.el.contains(old.view)) return false
    if (old.children) {
      old.el.replaceChildren(...old.children)
      old.el.scrollTop = old.scroll
    }
    old.close()
    return true
  }

  return {
    hide,
    get selected() {
      return selected
    },
    select(id) {
      if (!minds.has(id) || id === selected) return
      selected = id
      if (menu?.el.contains(menu.view) && !menu.el.parentElement.hidden) return menu.load(id)
      markers?.set([])
    },
    highlight(row) {
      if (!disposed) snow().highlight(row)
    },
    snapshot(end = true) {
      if (disposed) return
      finished = end
      frozen = new Map([...minds.keys()].map((id) => [id, take(id)]))
      return Promise.all(frozen.values())
    },
    show({ panel, el, close, replay = false, id }) {
      if (disposed) return
      if (menu?.el.contains(menu.view) && !menu.el.parentElement.hidden) return this.select(id)
      if (minds.has(id)) selected = id
      const children = replay ? [...el.childNodes] : null
      const scroll = el.scrollTop
      const end = replay && finished
      const label = replay ? (end ? 'Replay · End of heat' : 'Replay · Captured at pause') : 'Paused heat'
      panel(label, 'Rider minds', '<div class="mindView"></div>', [['Back', hide]], hide)
      const view = el.querySelector('.mindView')
      menu = { el, view, children, scroll, close, load }
      add(view, 'style', css)
      const choices = add(view, 'div', null, 'mindRiders')
      const sections = add(view, 'div', null, 'mindTabs')
      const controls = add(view, 'div', null, 'mindControls')
      const status = add(controls, 'b')
      const overlay = button(
        controls,
        'Snow markers',
        () => {
          enabled = !enabled
          overlay.setAttribute('aria-pressed', enabled)
          if (data) snow().set(enabled ? data.snow : [])
        },
        enabled,
      )
      const body = add(view, 'div', null, 'mindList')
      body.setAttribute('aria-live', 'polite')
      const cache = replay ? frozen : new Map()
      let data
      const buttons = new Map()
      const nav = new Map()
      const activate = (group, value) => {
        for (const [key, b] of group) b.setAttribute('aria-pressed', key === value)
      }
      const render = () => {
        activate(nav, tab)
        if (data) list(body, data, tab, names, end)
      }
      async function load(id) {
        selected = id
        activate(buttons, id)
        status.textContent = 'Reading…'
        body.replaceChildren()
        data = null
        if (!replay && !cache.has(id)) cache.set(id, take(id))
        const copy = await cache.get(id)
        if (disposed || selected !== id || !el.contains(view)) return
        data = copy
        status.textContent = copy
          ? Math.round(copy.d) + ' m · ' + Math.round(copy.clock) + ' s'
          : 'Mind unavailable'
        snow().set(enabled && copy ? copy.snow : [])
        render()
      }
      for (const rider of minds.keys())
        buttons.set(
          rider,
          button(choices, names.get(rider), () => load(rider)),
        )
      for (const [key, text] of Object.entries(tabs))
        nav.set(
          key,
          button(
            sections,
            text,
            () => {
              tab = key
              render()
            },
            key === tab,
          ),
        )
      buttons.get(selected)?.focus({ preventScroll: true })
      return load(selected)
    },
    dispose() {
      if (menu?.children) hide()
      disposed = true
      markers?.dispose()
      frozen.clear()
    },
  }
}
