// The finish flow on a stub page, for tests/finish.test.js and tests/run-home.test.js.
import { register } from 'node:module'
import { FINISH_LIMIT } from '../src/rivals/field.js'
import { heatRun } from '../src/rivals/run.js'
import { awards, boardRows } from '../src/finish/awards.js'
import { PODIUM_HOLD } from '../src/finish/flow.js'

// finale.js imports its stylesheet, which Vite bundles and Node cannot load.
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export const load = (url, context, next) =>
        url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)`,
    ),
)
const { finale } = await import('../src/finish/finale.js')

// The finale on a stub page, as main.js runs it: a frame is 1/60 s, a panel's buttons are pressed
// by name, and every call out is counted. `log` keeps their order.
export function stageFinale(t, { heat, trace, run = heatRun(heat) }, { onSettled = () => {} } = {}) {
  // A node keeps its children and one node per selector, so a test can press the bar and see it go.
  const node = () => {
    const found = new Map()
    const self = {
      hidden: false,
      parent: null,
      children: [],
      append(child) {
        child.parent = self
        self.children.push(child)
      },
      remove() {
        if (self.parent) self.parent.children = self.parent.children.filter((c) => c !== self)
        self.parent = null
      },
      querySelector(selector) {
        if (!found.has(selector)) found.set(selector, node())
        return found.get(selector)
      },
    }
    return self
  }
  const page = node()
  const board = {}
  globalThis.document = {
    createElement: node,
    getElementById: (id) => (id === 'board' && buttons ? board : null),
  }
  t.after(() => delete globalThis.document)
  let buttons = null
  const log = []
  const world = {}
  const flow = finale({
    run,
    world,
    hud: { parentElement: page },
    panel: (kicker, title, html, actions) => (buttons = new Map(actions)),
    hidePanel: () => (buttons = null),
    time: String,
    trace,
    onSettled() {
      log.push('settled')
      onSettled(run)
    },
    onResults: () => log.push('results'),
    onLeave: () => log.push('left'),
  })
  return {
    flow,
    run,
    heat,
    trace,
    world,
    log,
    press: (name) => buttons.get(name)(),
    // The bar's own Skip button; the click reaches the bar too unless the button stops it.
    pressBar() {
      const [bar] = page.children
      let stopped = false
      bar.querySelector('button').onclick({ stopPropagation: () => (stopped = true) })
      if (!stopped) bar.onclick()
    },
    // The bars on the page: one while the flow runs, none after it.
    bars: () => page.children.length,
    // What the player sees of the bar, or null under the board: its caption and the buttons in it.
    bar() {
      const [bar] = page.children
      if (bar.hidden) return null
      const shown = (selector) => !bar.querySelector(selector).hidden
      return { says: bar.querySelector('b').textContent, skip: shown('button'), leave: shown('.leave') }
    },
    pressLeave: () => page.children[0].querySelector('.leave').onclick({ stopPropagation() {} }),
    panelOpen: () => buttons !== null,
    frames(n) {
      for (let i = 0; i < n; i++) flow.frame(1 / 60)
    },
    // Frames until the results show, or a second more than the longest fast-forward and the podium.
    finish() {
      let n = 0
      while (!log.includes('results') && n < FINISH_LIMIT / 2 + PODIUM_HOLD * 60 + 60) {
        flow.frame(1 / 60)
        n++
      }
      return n
    },
  }
}
// Everything the results, the career and the heat log read from a finished heat.
export const outcome = ({ heat, run, trace }) =>
  structuredClone({
    results: run.results(),
    board: boardRows(heat),
    awards: awards(heat, trace.worst),
    riders: heat.riders.map((r) => [r.id, r.finishedAt, r.race.score, r.race.hits, r.splits]),
    events: heat.events,
  })
