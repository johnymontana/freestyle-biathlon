// Developer tools, imported only for ?relate=1 and one of the explicit debug flags.
// Keep their handles scoped to a single heat. No free text reaches a race store.
import { stationAt } from './lattice.js'
import { meter } from './scheduler.js'
import { snowMarkers } from './snow-markers.js'

// Gate tips arrive while the heat clock is still zero. Count up to the
// first start, including when the selected rider has a delayed start.
function overlayClock(heat) {
  if (heat.clock) return heat.clock
  let remaining = Infinity
  for (const { race } of heat.riders) {
    if (race.phase !== 'count') return 0
    remaining = Math.min(remaining, race.count)
  }
  return -remaining
}

export async function raceDebug({
  minds,
  graphs,
  engine,
  run,
  career,
  field,
  world,
  course,
  inspect,
  signal,
}) {
  const { heat } = run
  const clock = meter(engine)
  // Until now the riders kept no record of the traffic, which only these views read.
  field.watch?.()
  const [tools, graph] = await Promise.all([
    minds ? import('./inspect.js') : null,
    graphs ? import('./graph-overlay.js') : null,
  ])
  if (signal.aborted) return null
  // Prototype (#430, work 7): marks on struck trees, with &marks=natural, patrol, both or none.
  const look = new URLSearchParams(globalThis.location?.search).get('marks')
  const marks = look ? await (await import('./strike-marks.js')).strikeMarks({ world, run, look }) : null
  if (signal.aborted) {
    marks?.dispose()
    return null
  }
  const riders = field.minds()
  const ids = heat.riders.map((r) => (r === heat.player ? 'player' : r.id))
  const view = tools?.inspector({ engine, field, heat, world })
  const snow = view ?? snowMarkers(world)
  let index = 0
  function cycle(delta) {
    if (!riders.length) return
    const current = view ? riders.findIndex((r) => r.id === view.selected) : index
    index = (Math.max(0, current) + delta + riders.length) % riders.length
    view?.select(riders[index].id)
    snow?.highlight(null)
  }
  function panels(heatHandle = run.session?.handle) {
    const selected = riders.find((r) => r.id === view?.selected) ?? riders[index]
    const rider = heat.riders.find((r) => r.id === selected?.id)
    const choices = []
    function add(id, title, handle, args) {
      if (handle != null) choices.push({ id, title, engine, handle, ...args })
    }
    add('world', 'Course', course()?.handle, { d: heat.player.race.d })
    add('heat', 'Heat', heatHandle, { events: run.session?.events })
    if (rider) add('mind', rider.name, selected.mind?.handle, { station: stationAt(rider.race.d) })
    // Tips stop at Go. Refresh again at the finish for any settlement writes.
    add('paddock', 'Paddock', field.paddock?.handle, { racing: !done && overlayClock(heat) >= 0 })
    if (career) choices.push({ id: 'career', title: 'Career', field: ids, career })
    return choices
  }
  const overlay = graph?.graphOverlay({
    mark: (node) => snow?.highlight(node?.props ?? null),
    close: () => toggle(false),
    cycleRider: cycle,
  })
  function action(text, at, click) {
    const b = document.createElement('button')
    b.className = 'secondary'
    b.textContent = text
    b.style.cssText =
      'position:fixed;left:10px;top:' + at + 'px;z-index:16;min-height:32px;padding:5px 12px;font-size:13px'
    b.onclick = click
    document.body.append(b)
    return b
  }
  const open = overlay && action('Graphs', 96, () => toggle(true))
  const watch = view && action('Rider minds', 136, () => inspect(true))
  if (watch) watch.hidden = true
  if (open) open.hidden = true
  let replay = false
  let done = false
  let disposed = false
  let last = clock.frame()
  let frameBase = last
  let waiting = false
  let prev = new Set()
  let chord = false
  function toggle(on) {
    if (!overlay) return
    overlay.show(on)
    open.hidden = on
    if (!on) snow?.highlight(null)
  }
  function snapshot(end, heatHandle) {
    if (disposed || done) return
    done = end
    return Promise.allSettled([view?.snapshot(end), end ? overlay?.end(panels(heatHandle)) : null])
  }
  const live = () => overlay?.visible && !replay && !done && !disposed
  function refresh() {
    // A paced turn can span several frames. Charge the latest frame's
    // normal delta plus the work reported while waiting for its reply.
    const spent = clock.frame() - frameBase
    overlay.frame({ clock: overlayClock(heat), spent, panels, replay: false })
  }
  return {
    view,
    snapshot,
    replay(on) {
      if (!on) view?.hide()
      replay = on
      if (watch) watch.hidden = !on
      if (on && !done) snapshot(false)
      if (overlay && (on || done)) overlay.frame({ clock: heat.clock, spent: 0, panels, replay: on })
    },
    frame() {
      marks?.follow()
      if (!live()) return
      frameBase = last
      last = clock.frame()
      if (waiting) return
      if (!field.busy) return refresh()
      // The minds run first and may start a turn every frame. Wait once
      // for the recording to finish instead of queueing a read beside it.
      waiting = true
      field.settle().then(() => {
        waiting = false
        if (live() && !field.busy) refresh()
      })
    },
    key(code) {
      if (code === 'F2' && view && replay) inspect(true)
      else if (code === 'F3' && overlay) toggle(!overlay.visible)
      else if (code === 'PageUp' || code === 'PageDown') cycle(code === 'PageUp' ? -1 : 1)
      else if (!overlay?.visible) return false
      else if (code === 'F6') overlay.step(1)
      else if (code === 'F7') overlay.select(1)
      else return false
      return true
    },
    // Hold Back to use the D-pad without triggering the ordinary tricks.
    pad(pad) {
      const down = (i) => pad.buttons[i]?.pressed
      const current = new Set([0, 1, 8, 12, 13, 14, 15].filter(down))
      const old = prev
      const pressed = (i) => current.has(i) && !old.has(i)
      prev = current
      // Delay the normal replay shortcut until release so it can also be a modifier.
      if (!down(8)) return old.has(8) && !chord ? 'replay' : false
      if (pressed(8)) chord = false
      if (current.size > 1) chord = true
      if (pressed(0)) this.key('F3')
      if (pressed(1)) this.key('F2')
      if (pressed(12)) this.key('PageUp')
      if (pressed(13)) this.key('PageDown')
      if (pressed(14)) this.key('F6')
      if (pressed(15)) this.key('F7')
      return true
    },
    dispose() {
      disposed = true
      overlay?.destroy()
      open?.remove()
      watch?.remove()
      snow?.dispose()
      marks?.dispose()
    },
  }
}
