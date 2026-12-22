// A stub 2D context that records every canvas call and style change, and the
// smallest fake DOM the Atlas needs. tests/map-golden.test.js hashes the logs
// so a refactor of the map renderer can prove it draws exactly what it drew.
import { createHash } from 'node:crypto'
import * as style from '../src/carto/style.js'

// Every string the style module exports, however deep: the only colours map code may use.
export function tokenColours() {
  const out = new Set()
  const walk = (v) => {
    if (typeof v === 'string') out.add(v)
    else if (v && typeof v === 'object') for (const w of Object.values(v)) walk(w)
  }
  for (const v of Object.values(style)) walk(v)
  return out
}

const round = (v) => {
  if (typeof v !== 'number') return v
  const r = Math.round(v * 100) / 100
  return Object.is(r, -0) ? 0 : r
}
const describe = (v) => {
  if (typeof v === 'number') return round(v)
  if (typeof v === 'string' || typeof v === 'boolean' || v == null) return v
  if (Array.isArray(v)) return v.map(describe)
  if (v.__id) return v.__id
  return typeof v
}

// Style properties worth recording. Anything else set on the context is logged too.
export function recorder(name = 'canvas') {
  const log = []
  const state = {}
  const gradient = (kind) => {
    const g = { __id: kind, stops: [] }
    g.addColorStop = (at, colour) => log.push(['stop', round(at), colour])
    return g
  }
  const target = {
    canvas: { __id: name },
    createLinearGradient: (...args) => {
      log.push(['createLinearGradient', ...args.map(describe)])
      return gradient('linear')
    },
    createRadialGradient: (...args) => {
      log.push(['createRadialGradient', ...args.map(describe)])
      return gradient('radial')
    },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (text) => ({ width: String(text).length * 7 }),
  }
  const ctx = new Proxy(target, {
    get(obj, key) {
      if (key in state) return state[key]
      if (key in obj) return obj[key]
      if (typeof key === 'symbol') return undefined
      return (...args) => {
        log.push([key, ...args.map(describe)])
      }
    },
    set(obj, key, value) {
      state[key] = value
      log.push(['=' + String(key), describe(value)])
      return true
    },
  })
  return { ctx, log }
}

export const hashLog = (log) => createHash('sha256').update(JSON.stringify(log)).digest('hex').slice(0, 20)

// Fake DOM for new Atlas(...). Each canvas id records into its own log.
export function fakeDom(width = 760, height = 640, search = '?run=13') {
  const ids = {}
  const logs = {}
  function element(tag, id) {
    const el = {
      id,
      tag,
      clientWidth: width,
      clientHeight: height,
      width,
      height,
      value: '',
      hidden: true,
      textContent: '',
      innerHTML: '',
      options: [],
      children: [],
      classList: { toggle() {} },
      style: { setProperty() {} },
      append(...children) {
        for (const child of children) {
          this.children.push(child)
          if (child.id) ids[child.id] = child
        }
      },
      replaceChildren(...children) {
        this.children = children
      },
      querySelector: () => ({}),
      getContext() {
        const key = this.id ?? 'anonymous'
        this.recorder ??= recorder(key)
        logs[key] = this.recorder.log
        return this.recorder.ctx
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
      setAttribute(name, value) {
        this[name] = value
      },
      focus() {},
      setPointerCapture() {},
    }
    return el
  }
  const $ = (id) => (ids[id] ??= element('div', id))
  const install = () => {
    globalThis.document = { getElementById: $, createElement: (tag) => element(tag) }
    globalThis.window = { location: { search }, addEventListener() {} }
    globalThis.Option = class {
      constructor(text, value) {
        this.text = text
        this.value = value
      }
    }
  }
  const remove = () => {
    delete globalThis.document
    delete globalThis.window
    delete globalThis.Option
  }
  // Start a fresh log for a canvas and return it.
  const reset = (id) => {
    const el = $(id)
    el.recorder = null
    el.getContext()
    return logs[id]
  }
  return { $, ids, logs, install, remove, reset }
}

// The relief painter's stand-in: records the view it was given, no pixels.
export function stubRelief(ctx, view) {
  ctx.drawImage({ __id: 'relief' }, ...view.xy(0, 0), view.k, view.w, view.h, view.band)
}
