// Only the lazy ?relate=1&graphs=debug entry imports this module.
import { graphView } from './graph-view.js'
import { readGraph, unchangedGraph } from './graph-reads.js'
import { scheduler } from './scheduler.js'

const styles = import.meta.env
  ? import.meta.glob('./graph-overlay.css', { eager: true, query: '?inline', import: 'default' })[
      './graph-overlay.css'
    ]
  : ''

const el = (tag, text = '') => {
  const item = document.createElement(tag)
  item.textContent = text
  return item
}

function button(icon, label, action) {
  const b = el('button', icon)
  b.type = 'button'
  b.title = label
  b.setAttribute('aria-label', label)
  b.onclick = action
  return b
}

function metrics({ nodes, edges, ms, bytes }) {
  const time = ms == null ? '— ms' : ms.toFixed(2) + ' ms'
  const memory = bytes == null ? '— MiB' : (bytes / 1048576).toFixed(1) + ' MiB'
  return [nodes.length + ' nodes', edges.length + ' links', time, memory].join(' · ')
}

function panelFor(source, { focus, cycleRider, pin }) {
  const { id, title } = source
  const section = el('section')
  section.dataset.graph = id
  const row = el('div')
  row.append(el('strong', id === 'mind' ? 'Mind · ' + title : title))
  if (id === 'mind') {
    row.append(
      button('‹', 'Previous rider', () => cycleRider(-1)),
      button('›', 'Next rider', () => cycleRider(1)),
    )
  }
  if (id === 'world') {
    const key = el('span')
    key.append(el('b', 'Ice'), el('b', 'Well'))
    row.append(key)
  }
  const canvas = el('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', title + ' graph. Press Enter to inspect a node.')
  const stats = el('p', 'Waiting for a turn…')
  const info = el('pre')
  info.hidden = true
  section.append(row, canvas, stats, info)
  const view = graphView(canvas, {
    onSelect(node, links) {
      info.hidden = !node
      if (node) {
        const details = [node.id, JSON.stringify(node.props, null, 2)]
        for (const { from, to, type, props } of links) {
          details.push((from === node.id ? '→ ' + to : '← ' + from) + ' · ' + type)
          if (props && Object.keys(props).length) details.push(JSON.stringify(props))
        }
        info.textContent = details.join('\n')
      }
      pin(panel, node)
    },
  })
  let previous
  const panel = {
    id,
    title,
    mind: id === 'mind' ? source.handle : null,
    section,
    view,
    current(query) {
      return panel.once || unchangedGraph(previous, query)
    },
    async read(query) {
      let result
      try {
        result = await readGraph(id, query, previous)
      } catch {
        // The debug view must never interrupt a race on a timeout or a closed graph.
      }
      if (!section.isConnected) return
      if (!result) {
        previous = null
        stats.textContent = 'Read unavailable'
        return
      }
      stats.textContent = metrics(result)
      view.update(result)
      if (id === 'world' || id === 'paddock' || id === 'heat') {
        previous = { ...query, ...result }
      }
    },
    remove() {
      view.destroy()
      section.remove()
    },
  }
  section.onpointerdown = canvas.onfocus = () => focus(panel)
  canvas.onkeydown = (e) => {
    if (e.code !== 'Enter') return
    e.preventDefault()
    e.stopPropagation()
    view.select(e.shiftKey ? -1 : 1)
  }
  return panel
}

// Supply descriptors only for open stores, with a stable id per panel. Never
// store the descriptor or its handles on the DOM. Replay reads the last picture.
export function graphOverlay({ mark, cycleRider, close }) {
  const style = el('style', styles)
  const dock = el('aside')
  dock.id = 'graphOverlay'
  dock.setAttribute('aria-label', 'Relate graphs')
  const head = el('div')
  const mode = el('span', 'Live')
  head.append(el('strong', 'Relate graphs'), mode, button('×', 'Close graphs', close))
  const list = el('div')
  dock.append(head, list)
  document.head.append(style)
  document.body.append(dock)

  const panels = new Map()
  const turns = scheduler(1, { rate: 4 })
  let active, selected, busy, last
  let next = 0
  let counting = false
  let ended = false
  function status(replay) {
    const text = replay
      ? ended
        ? 'Replay · End of heat'
        : 'Replay · Captured at pause'
      : ended
        ? 'End of heat'
        : 'Live'
    if (mode.textContent === text) return
    mode.textContent = text
    for (const button of dock.querySelectorAll('[data-graph="mind"] button')) button.hidden = replay || ended
  }
  function focus(panel) {
    active?.section.removeAttribute('data-current')
    active = panel
    panel.section.dataset.current = ''
  }
  function pin(panel, node) {
    if (node && selected && selected !== panel) selected.view.clear()
    selected = node ? panel : null
    mark(node?.props?.station != null && node.props.lane != null ? node : null)
  }
  function sync(sources) {
    for (const panel of panels.values()) {
      // Rebuilding the paddock changes its handle, not the panel. A switch
      // to another rider, in contrast, must discard the old private graph.
      const same = sources.find((s) => s.id === panel.id)
      if (same && same.title === panel.title && (panel.id !== 'mind' || same.handle === panel.mind)) continue
      if (panel === selected) panel.view.clear()
      if (panel === active) active = null
      panel.remove()
      panels.delete(panel.id)
    }
    for (const source of sources) {
      if (panels.has(source.id)) continue
      const panel = panelFor(source, { focus, cycleRider, pin })
      panels.set(source.id, panel)
      if (ended) for (const button of panel.section.querySelectorAll('button')) button.hidden = true
      list.insertBefore(panel.section, list.children[sources.indexOf(source)] ?? null)
      if (!active) focus(panel)
    }
  }
  function read(panel, source) {
    if (panel.id === 'career') panel.once = true
    return panel.read(source)
  }
  return {
    get visible() {
      return !dock.hidden
    },
    show(visible) {
      if (visible === !dock.hidden) return
      dock.hidden = !visible
      if (!visible) selected?.view.clear()
      if (visible && panels.has('career')) panels.get('career').once = false
    },
    frame({ clock, spent, panels: sourcesForTurn, replay }) {
      status(replay)
      if (dock.hidden || ended || replay || busy) return
      if (turns.pick({ clock, spent, count: clock < 0 ? -clock : null }) === null) return
      const sources = sourcesForTurn()
      sync(sources)
      // Catch tips delivered in the quiet half second just before Go.
      if (counting && clock >= 0) {
        const gate = sources.findIndex((s) => s.id === 'paddock')
        if (gate >= 0) next = gate
      }
      // Give newly committed events the next turn after a different panel.
      // Keep the normal rotation between them, even in a pack of overtakes.
      const urgent = !counting && clock > 0 && last !== 'heat' && sources.find((s) => s.id === 'heat')
      counting = clock < 0
      for (let i = urgent ? -1 : 0; i < sources.length; i++) {
        const source = i < 0 ? urgent : sources[next++ % sources.length]
        const panel = panels.get(source.id)
        if ((source.id === 'heat' && last === 'heat') || panel.current(source)) continue
        last = source.id
        busy = read(panel, source).finally(() => (busy = null))
        return
      }
      last = null
    },
    // Freeze each graph just before the game releases the heat's handles.
    async end(sources) {
      if (ended) return
      ended = true
      status(false)
      await busy
      if (!dock.isConnected) return
      sync(sources)
      for (const source of sources) {
        const panel = panels.get(source.id)
        if (!panel) return
        if (!panel.current(source)) await read(panel, source)
      }
    },
    step(delta) {
      if (!panels.size) return
      const items = [...list.children].map((section) => panels.get(section.dataset.graph))
      focus(items[(items.indexOf(active) + delta + items.length) % items.length])
      active.section.scrollIntoView({ block: 'nearest' })
    },
    select(delta) {
      active?.view.select(delta)
    },
    destroy() {
      ended = true
      selected?.view.clear()
      for (const panel of panels.values()) panel.remove()
      panels.clear()
      dock.remove()
      style.remove()
    },
  }
}
