// Shared by the live graph inspector and the development explorer. Coordinates
// stay in drawing units so resizing the canvas never restarts the simulation.
const width = 300
const height = 150
const flash = 500
const clamp = (n, max) => Math.max(10, Math.min(max - 10, n))

function seed(id) {
  let h = 2166136261
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return { x: 32 + ((h >>> 16) % 236), y: 20 + ((h & 65535) % 110) }
}

// Run a few spring steps only when new nodes arrive. Existing ids are
// stationary anchors, even when the query returns rows in a different order.
export function graphLayout({ nodes, edges }, previous, now) {
  const points = new Map()
  const links = new Map()
  for (const node of nodes) {
    const old = previous?.points.get(node.id)
    const { x, y } = old ?? seed(node.id)
    points.set(node.id, { node, x, y, dx: 0, dy: 0, since: old?.since ?? now })
  }
  for (const edge of edges) {
    const a = points.get(edge.from)
    const b = points.get(edge.to)
    if (a && b) links.set(edge.id, { edge, a, b, since: previous?.links.get(edge.id)?.since ?? now })
  }
  // A slice of the course already has a useful layout. Pan the window
  // along the track without mixing up adjacent lanes or glade branches.
  if (nodes.length && nodes.every((n) => n.label === 'Cell' && Number.isFinite(n.props?.station))) {
    const stations = nodes.map((n) => n.props.station)
    const lanes = [...new Set(nodes.map((n) => n.props.lane))].sort((a, b) => a - b)
    const first = Math.min(...stations)
    const span = Math.max(1, Math.max(...stations) - first)
    for (const p of points.values()) {
      p.x = 10 + ((p.node.props.station - first) * (width - 20)) / span
      p.y = 10 + (lanes.indexOf(p.node.props.lane) * (height - 20)) / Math.max(1, lanes.length - 1)
    }
    return { points, links }
  }
  const free = [...points.values()].filter((p) => !previous?.points.has(p.node.id))
  const span = Math.max(15, Math.min(55, Math.sqrt((width * height) / points.size)))
  for (let i = 0; free.length && i < 12; i++) {
    for (const p of free) {
      p.dx = (width / 2 - p.x) * 0.025
      p.dy = (height / 2 - p.y) * 0.025
      for (const other of points.values()) {
        const x = p.x - other.x
        const y = p.y - other.y
        const d2 = x * x + y * y
        if (d2 > 4 * span * span) continue
        const force = (0.23 * span * span) / (8 + d2)
        p.dx += x * force
        p.dy += y * force
      }
    }
    for (const { a, b } of links.values()) {
      const x = a.x - b.x
      const y = a.y - b.y
      if (x * x + y * y < span * span) continue
      a.dx -= x * 0.12
      a.dy -= y * 0.12
      b.dx += x * 0.12
      b.dy += y * 0.12
    }
    for (const p of free) {
      p.x = clamp(p.x + p.dx, width)
      p.y = clamp(p.y + p.dy, height)
    }
  }
  return { points, links }
}

const accent = '#ddff31'
const colors = {
  Rider: accent,
  Self: accent,
  Rival: '#ffbe73',
  Event: '#ff9661',
  Belief: '#85daff',
  Claim: '#dda4ff',
  Spot: '#ffc379',
  Tactic: '#e1ff71',
  MCell: '#67c7df',
  Step: '#83edc6',
}

export function graphColor({ label, props }) {
  if (label === 'Cell') {
    if (props?.ice > 0.3 && props.ice >= (props.well ?? 0)) return '#51caff'
    if (props?.well > 0.2) return '#ff9561'
    return '#b0d4dd'
  }
  return Object.hasOwn(colors, label) ? colors[label] : '#c7d7eb'
}

// Call update with { nodes: [{id,label,props}], edges: [{id,from,to,type,props}] }.
// A pin retains its properties while the node moves outside the query window.
export function graphView(canvas, { onSelect } = {}) {
  const ctx = canvas.getContext('2d')
  let graph, pin, timer
  const sx = () => canvas.clientWidth / width
  const sy = () => canvas.clientHeight / height

  function draw() {
    clearTimeout(timer)
    if (!graph || !canvas.clientWidth || !canvas.clientHeight) return
    const now = performance.now()
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio)
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, w, h)
    let until = Infinity
    function fresh(item) {
      const end = item.since + flash
      if (now >= end) return false
      until = Math.min(until, end)
      return true
    }
    const x = sx(),
      y = sy()
    const focus = graph.points.get(pin?.id)
    for (const link of graph.links.values()) {
      const { a, b, edge } = link
      const active = a === focus || b === focus
      const signal = ['PASSED', 'SHARED_WITH', 'BEAT', 'INTENDS'].includes(edge.type)
      ctx.strokeStyle = fresh(link) ? accent : active ? '#fff' : signal ? '#ff9f63' : '#6992ab88'
      ctx.lineWidth = active || signal ? 2 : 1
      ctx.beginPath()
      ctx.moveTo(a.x * x, a.y * y)
      ctx.lineTo(b.x * x, b.y * y)
      ctx.stroke()
    }
    const radius = graph.points.size > 65 ? 3 : 4.5
    for (const p of graph.points.values()) {
      const { label, props } = p.node
      const name = ['Self', 'Rider', 'Rival', 'Tactic'].includes(label) && props?.name
      ctx.fillStyle = graphColor(p.node)
      ctx.beginPath()
      ctx.arc(p.x * x, p.y * y, name ? 5 : radius, 0, Math.PI * 2)
      ctx.fill()
      if (fresh(p) || p === focus) {
        ctx.strokeStyle = p === focus ? '#fff' : accent
        ctx.lineWidth = 2
        ctx.stroke()
      }
      if (name) {
        ctx.font = 'bold 11px Barlow, sans-serif'
        ctx.textAlign = 'center'
        ctx.lineWidth = 3
        ctx.strokeStyle = '#061628'
        const left = Math.min(w - 24, Math.max(24, p.x * x))
        const top = p.y * y > 18 ? p.y * y - 8 : p.y * y + 15
        const first = String(name).split(' ')[0]
        ctx.strokeText(first, left, top, 52)
        ctx.fillText(first, left, top, 52)
      }
    }
    if (until < Infinity) timer = setTimeout(draw, Math.ceil(until - now))
  }

  const observer = new ResizeObserver(draw)
  observer.observe(canvas)
  function describe() {
    const links = []
    if (pin)
      for (const { edge } of graph.links.values()) {
        if (edge.from === pin.id || edge.to === pin.id) links.push(edge)
      }
    onSelect?.(pin, links)
  }
  function choose(node) {
    pin = node
    describe()
    draw()
  }
  canvas.onclick = (event) => {
    if (!graph) return
    let nearest = null,
      distance = 20 * 20
    const x = sx(),
      y = sy()
    for (const p of graph.points.values()) {
      const dx = p.x * x - event.offsetX
      const dy = p.y * y - event.offsetY
      const d = dx * dx + dy * dy
      if (d < distance) {
        nearest = p.node
        distance = d
      }
    }
    choose(nearest?.id === pin?.id ? null : nearest)
  }
  return {
    update(data) {
      graph = graphLayout(data, graph, performance.now())
      if (pin && graph.points.has(pin.id)) {
        pin = graph.points.get(pin.id).node
        describe()
      }
      draw()
    },
    select(delta) {
      if (!graph?.points.size) return
      const list = [...graph.points.values()]
      let i = list.findIndex((p) => p.node.id === pin?.id)
      if (i < 0 && delta < 0) i = 0
      choose(list[(i + delta + list.length) % list.length].node)
    },
    clear: () => choose(null),
    destroy() {
      observer.disconnect()
      clearTimeout(timer)
      canvas.onclick = null
    },
  }
}
