// SCRATCH (an-hazards): one heat of one arm, watched for falls, snow crossings and plan following.
import { makeCourse } from '../../../src/geo.js'
import { rulesetOf } from '../../../src/race.js'
import { STEP, clamp } from '../../../src/terrain.js'
import { corridor, isGroomed } from '../../../src/speed.js'
import { targetAt } from '../../../src/rivals/follow.js'
import { LANES, cellId, courseLattice, stationAt } from '../../../src/relate/lattice.js'
import { laneAt, sightOf } from '../../../src/relate/senses.js'
import { mapGrid, nearest, pistePrices, prices } from '../../../src/relate/map.js'
import { snowCells, treeCells } from '../../../src/relate/mind.js'
import { grid, heatSetup, runHeat } from '../heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../minds-runner.mjs'
import { randomFrom } from '../../../src/botany.js'

const PUBLIC = { map: 'blind' }
const oracle = { know: 'oracle' }
const oracleTrees = { know: 'oracle-trees' }
const none = { map: 'blind', know: 'none', senses: false }
const all = (own) => ({ kit: () => own })
// Four riders of eight, drawn from the seed; `swap` gives the other four.
const half = (yes, no, swap) => (seed, heat) => {
  const random = randomFrom(seed * 7919 + 17)
  const order = heat.riders.map((r) => [random(), r.id]).sort((a, b) => a[0] - b[0])
  const chosen = new Set(order.slice(0, 4).map((o) => o[1]))
  return (rider) => (chosen.has(rider.id) !== swap ? yes : no)
}
// Mind arms. half: per-rider split, resolved once the heat exists.
export const ARMS = {
  full: {},
  noroutes: { routes: false },
  public: all(PUBLIC),
  none: all(none), // knows nothing: no scouting, no sight of snow, no tips, public prices
  oracle: all(oracle),
  oracletrees: all(oracleTrees),
  trees: all({ map: 'blind', know: 'trees' }),
  'full-blindfold': all({ senses: false }),
  'public-blindfold': all({ ...PUBLIC, senses: false }),
  'oracle-blindfold': all({ ...oracle, senses: false }),
  'public-path': all({ ...PUBLIC, follow: 'path' }),
  'oracle-path': all({ ...oracle, follow: 'path' }),
  'oracletrees-path': all({ ...oracleTrees, follow: 'path' }),
  // No fork trial, so no refusals; and a refused fork ridden down the piste centre, not its edge.
  notrials: { trials: false },
  'noroutes-notrials': { routes: false, trials: false },
  'public-notrials': { trials: false, ...all(PUBLIC) },
  'oracle-notrials': { trials: false, ...all(oracle) }, // skeptic: knowledge without the fork trial in the way
  'true-notrials': { trials: false, ...all({ map: 'blind', know: 'true' }) },
  'full-centre': { hook: { centre: true } },
  'noroutes-centre': { routes: false, hook: { centre: true } },
  'full-dodge': { hook: { dodge: 'known' } },
  // Skeptic: the learned and sight versions of the last word on the full mind.
  'full-heard': { hook: { dodge: 'heard' } },
  'full-saw': { hook: { dodge: 'saw' } },
  'full-sight': { hook: { dodge: 'sight' } },
  'notrials-heard': { trials: false, hook: { dodge: 'heard' } },
  'trees-path': all({ map: 'blind', know: 'trees', follow: 'path' }),
  true: all({ map: 'blind', know: 'true' }), // public prices, trees shut, and every cell at its true time
  'true-path': all({ map: 'blind', know: 'true', follow: 'path' }),
  trueA: { gossip: false, half: half({ map: 'blind', know: 'true' }, PUBLIC, false) },
  trueB: { gossip: false, half: half({ map: 'blind', know: 'true' }, PUBLIC, true) },
  splitA: { gossip: false, half: half(oracle, PUBLIC, false) },
  splitB: { gossip: false, half: half(oracle, PUBLIC, true) },
  treeA: { gossip: false, half: half(oracleTrees, PUBLIC, false) },
  treeB: { gossip: false, half: half(oracleTrees, PUBLIC, true) },
  treePathA: { gossip: false, half: half({ ...oracleTrees, follow: 'path' }, { ...PUBLIC, follow: 'path' }, false) },
  treePathB: { gossip: false, half: half({ ...oracleTrees, follow: 'path' }, { ...PUBLIC, follow: 'path' }, true) },
}
// Control arms: the rule policy, with one property taken out of the physics (not out of the policy,
// the baked lines or the snow's relief).
const without = (...keys) => (snow) => ({
  ...snow,
  sample: (d, x) => {
    const s = snow.sample(d, x)
    for (const k of keys) s[k] = 0
    return s
  },
})
export const PHYSICS = {
  control: null,
  'ctl-noice': without('ice'),
  'ctl-nowell': without('well'),
  'ctl-nopowder': without('powder'),
  'ctl-notrees': (snow) => ({ ...snow, bins: snow.bins.map(() => []) }),
}

// Hooks on the policy's steering (follow.js), for control and mind arms alike.
//   dodge   which trunks a rider steers round with the last word: 'known' all, 'sight' those in the
//           mind's view, 'heard' those anyone has hit in this heat, 'saw' those hit while the rider was
//           up to 120 m behind
//   fork    { type, take(rider) } forces that branch type
//   centre  a rider on the piste whose line runs down a fork rides the centre
const forced = (type, swap) => ({ centre: true, fork: { type, swap } })
export const HOOKS = {
  'ctl-centre': { centre: true },
  'ctl-dodge-known': { dodge: 'known' },
  'ctl-dodge-sight': { dodge: 'sight' },
  'ctl-dodge-heard': { dodge: 'heard' },
  'ctl-dodge-saw': { dodge: 'saw' },
  // Skeptic: no steering in the air, and foresight that is allowed to act far beyond the last moment.
  'ctl-ground-sight': { dodge: 'sight', ground: true },
  'ctl-ground-heard': { dodge: 'heard', ground: true },
  'ctl-far-known': { dodge: 'known', far: true },
  'ctl-shortA': forced('shortcut', false),
  'ctl-shortB': forced('shortcut', true),
  'ctl-airA': forced('air', false),
  'ctl-airB': forced('air', true),
}
function hooks(h, seed, ids, trees, struck) {
  if (!h) return null
  const chosen = h.fork && half(true, false, h.fork.swap)(seed, { riders: ids.map((id) => ({ id })) })
  const key = (t) => t.d + ':' + t.x
  const knows = (rider, t) => {
    if (h.dodge === 'known') return true
    if (h.dodge === 'sight') {
      const r = rider.race, s = sightOf(rider.persona), k = stationAt(t.d), st = stationAt(r.d)
      return k >= st && k < st + s.span && Math.abs(laneAt(t.x) - laneAt(r.lateral)) <= s.width
    }
    const hit = struck.get(key(t))
    return !!hit && (h.dodge === 'heard' || hit.has(rider.id))
  }
  return {
    chosen,
    centre: () => !!h.centre,
    fork: h.fork && ((rider, g) => (g.type === h.fork.type ? chosen(rider) : null)),
    avoid: h.dodge && ((rider, r, want, reach) => {
      if (h.ground && r.air) return null
      const span = h.far ? 150 : clamp(1.6 * r.speed, 20, 60)
      let t = null
      for (const q of trees) if (q.d > r.d && q.d - r.d < span && (!t || q.d < t.d) && knows(rider, q)) {
        const p = r.lateral + (want - r.lateral) * Math.min(1, (q.d - r.d) / reach)
        if (Math.abs(p - q.x) < 1.7) t = q
      }
      if (!t) return null
      const cost = (o) => Math.abs(o) > 9.3 ? 99 : Math.abs(o - r.lateral) + 0.3 * Math.abs(o - want)
      const a = t.x - 2.2, b = t.x + 2.2
      return [cost(a) <= cost(b) ? a : b, Math.max(6, Math.min(reach, t.d - r.d))]
    }),
  }
}

let engine
const SLOW = !!process.env.SLOW
const cache = new Map()
async function setting(id) {
  if (!cache.has(id)) {
    const course = makeCourse(grid, id)
    const lattice = courseLattice(course)
    if (!engine) {
      // Writes no race decision reads: the traffic links, the situation, the held intent. Leaving them
      // out changes no unpaced heat (checked in same.mjs) and saves about two fifths of the time.
      engine = await mindEngine()
      const { call } = engine
      const idle = new Set(['mind.perceive', 'mind.refreshNear', 'mind.situation', 'mind.intends'])
      engine.call = (h, st, p, m) => (!SLOW && idle.has(st.name) ? Promise.resolve([]) : call(h, st, p, m))
    }
    cache.set(id, { course, lattice, world: await courseWorld(engine, course) })
  }
  return cache.get(id)
}
export const getSetting = setting

const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100)
const AIMED = new Set(['draft', 'slingshot', 'undercut', 'block', 'recover'])

// Plans on the same grid and prices as a mind's graph, in plain code, to compare what two states of
// knowledge would plan from the same place. Ties go to the straighter, then the lower lane.
export function planner(lattice, persona) {
  const g = mapGrid(lattice, persona)
  const glide = pistePrices(lattice, persona)
  const base = new Map()
  const cost = (st, lane, delta) => {
    const k = st * 100 + lane * 10 + delta + 1
    let c = base.get(k)
    if (c === undefined) {
      const mid = cellId(st - 1, lane - delta)
      const span = g.stride
      const from = cellId(st - span, lane - delta * span)
      c = glide(mid, cellId(st, lane)) + (span === 2 ? glide(from, mid) : 0)
      base.set(k, c)
    }
    return c
  }
  return (station, lane, factors) => {
    const first = Math.floor(station / g.stride) * g.stride
    const end = Math.min(g.last - (g.last % g.stride), Math.ceil((station + 20) / g.stride) * g.stride)
    const l0 = nearest(g, lane)
    let row = new Map([[l0, { w: 0, path: [l0] }]])
    for (let st = first + g.stride; st <= end; st += g.stride) {
      const next = new Map()
      for (const l of g.lanes) {
        const f = factors?.get(cellId(st, l))?.factors
        const m = f ? Object.values(f).reduce((v, x) => v * x, 1) : 1
        for (const delta of [0, -1, 1]) {
          const p = row.get(l - delta * g.stride)
          if (!p) continue
          const w = p.w + cost(st, l, delta) * m
          const b = next.get(l)
          if (!b || w < b.w - 1e-9) next.set(l, { w, path: [...p.path, l] })
        }
      }
      row = next
    }
    const best = row.get(l0)
    return best && { stride: g.stride, first, lanes: best.path, w: best.w }
  }
}

export async function race(id, rules, seed, arm, { passages = false, probe = false } = {}) {
  const { course: real, lattice, world } = await setting(id)
  const mind = Object.hasOwn(ARMS, arm)
  let course = real
  if (!mind && PHYSICS[arm]) {
    course = makeCourse(grid, id)
    course.snow = PHYSICS[arm](course.snow)
  }
  const cells = lattice.cells
  const ice = (st, l) => cells[cellId(st, l)]?.ice > 0.3
  const well = (st, l) => cells[cellId(st, l)]?.well > 0.2
  const hazard = (st, l) => ice(st, l) || well(st, l)
  const trees = lattice.trees.filter((t) => t.line === -1)
  const rule = rulesetOf(rules).range === 2 ? 'v3' : 'v2'
  const setup = heatSetup(real, { seed, riders: 8, rules, difficulty: 'normal', policy: mind ? 'mind' : rule })
  const entries = setup.make()
  const struck = new Map()
  const hook = hooks(mind ? ARMS[arm].hook : HOOKS[arm], seed, entries.map((e) => e.id), trees, struck)
  globalThis.SCRATCH = hook
  const track = new Map()
  const falls = []
  let seen = 0
  const groomed = isGroomed(course)
  const groomLine = (d) => (groomed ? corridor(course, d) : 0)
  const contacts = new Map()
  const init = (r) => {
    const s = {
      ring: [], station: -1, rows: [], inView: new Map(), sight: sightOf(r.persona), held: null, route: null,
      n: { ticks: 0, planTicks: 0, onPlan: 0, within1: 0, wantMove: 0, wantMoveMap: 0, wantMoveAim: 0,
        cells: 0, ice: 0, well: 0, knownCross: 0, planAvoided: 0, planThrough: 0, noPlan: 0, dodgedAim: 0, dodgedMap: 0,
        replans: 0, diffPath: 0, diffNear: 0, diffStep: 0, pubHaz20: 0, ownHaz20: 0, pubHaz4: 0, pubNear4: 0, ownHaz4: 0,
        pubAny20: 0, pubAny4: 0, gapSum: 0, nearSum: 0, side1: 0 },
    }
    track.set(r.id, s)
    return s
  }
  const plans = new Map()
  const treeKnown = treeCells(lattice)
  const snowKnown = snowCells(lattice)
  const factorsOf = (rider, st) => {
    const ms = rider.mindState
    const know = ms.mind.kit.know
    const blind = ms.mind.map.blind
    const list = []
    if (!blind)
      for (const [k, conf] of ms.mind.known) {
        const [s, l, kind] = k.split(':')
        if (+s >= st - 1 && +s <= st + 22) list.push({ station: +s, lane: +l, kind, conf })
      }
    if (know === 'trees' || know === 'oracle-trees' || know === 'true') list.push(...treeKnown)
    if (know === 'true') list.push(...snowKnown)
    return prices({ ...ms.mind.map, blind: false }, list)
  }
  const watch = (h) => {
    const t = h.clock
    const fresh = h.events.slice(seen)
    seen = h.events.length
    for (const e of fresh)
      if (e.kind === 'bump' || e.kind === 'shove' || e.kind === 'knockdown')
        for (const who of [e.rider, e.other, e.victim, e.actor])
          if (who) contacts.set(who, { t, kind: e.kind })
    for (const r of h.riders) {
      const s = track.get(r.id) ?? init(r)
      const c = r.race
      const st = stationAt(c.d, lattice.meta.stations)
      const lane = laneAt(c.lateral)
      const ms = r.mindState
      if (r.target && c.phase === 'ski') {
        // Trees in view, and since when.
        if (!c.line)
          for (const tree of trees) {
            const k = stationAt(tree.d)
            const v = k >= st && k < st + s.sight.span && Math.abs(laneAt(tree.x) - lane) <= s.sight.width
            if (!v) s.inView.delete(tree)
            else if (!s.inView.has(tree)) s.inView.set(tree, t)
          }
      }
      for (const e of fresh) {
        if (e.kind !== 'fall' || e.rider !== r.id) continue
        const back = (sec) => s.ring.find((q) => q.t >= t - sec - 1e-6)
        const at = s.ring.at(-1)
        const b1 = back(1), b2 = back(2)
        const last2 = s.ring.filter((q) => q.t >= t - 2)
        const last30 = s.ring.filter((q) => q.d >= c.d - 30 && !q.air)
        let tree = null
        if (e.cause === 'tree') {
          const hit = trees.filter((q) => at.line < 0 && q.d <= c.d + 1 && q.d > c.d - 60)
            .map((q) => ({ q, near: Math.min(...s.ring.filter((p) => Math.abs(p.d - q.d) < 2).map((p) => Math.abs(p.lat - q.x))) }))
            .sort((a, b) => a.near - b.near)[0]
          if (hit && hit.near < 2.5) {
            const q = hit.q
            const plan = ms?.route?.find((p) => p.st * STEP >= q.d)
            tree = { d: r2(q.d), x: r2(q.x), seen: s.inView.has(q) ? r2(t - s.inView.get(q)) : s.lastTree?.q === q ? s.lastTree.dt : null,
              line: r2(targetAt(r.target, q.d) + r.side - q.x), plan: plan ? r2(LANES[plan.lane] - q.x) : null }
          }
        }
        if (tree) {
          const k = trees.find((q) => r2(q.d) === tree.d && r2(q.x) === tree.x)
          const key = k.d + ':' + k.x
          if (!struck.has(key)) struck.set(key, new Set([r.id]))
          for (const o of h.riders) if (o === r || (o.race.d < c.d && c.d - o.race.d < 120)) struck.get(key).add(o.id)
        }
        const touch = contacts.get(r.id)
        falls.push({
          rider: r.id, t: r2(t), d: r2(c.d), lat: r2(at.lat), cause: e.cause, actor: e.actor ?? null,
          line: at.line, kind: at.lineType, speed: r2(at.v), bal: r2(at.bal),
          g0: r2(at.lat - groomLine(at.d)), g1: b1 && r2(b1.lat - groomLine(b1.d)), g2: b2 && r2(b2.lat - groomLine(b2.d)),
          o0: r2(at.lat - at.want), o1: b1 && r2(b1.lat - b1.want), o2: b2 && r2(b2.lat - b2.want),
          tac: at.tac, tacs: [...new Set(last2.map((q) => q.tac))], tac1: b1?.tac,
          it: at.it, it1: b1?.it, its: [...new Set(last2.map((q) => q.it))],
          air: last2.some((q) => q.air), airNow: at.air, land: last2.some((q) => q.air) && !at.air,
          touch: !!touch && t - touch.t <= 2 ? touch.kind : null,
          ice: last30.some((q) => q.ice > 0.3), well: last30.some((q) => q.well > 0.2),
          gate: at.gate, fork: at.fork, tree,
        })
      }
      if (c.phase !== 'ski') {
        s.ring.length = 0
        s.station = -1
        s.prev = null
        continue
      }
      if (mind) {
        for (; (s.seenI ??= 0) < h.intents.length; s.seenI++) if (h.intents[s.seenI].rider === r.id) s.held = h.intents[s.seenI]
      }
      const held = s.held && s.held.tactic && s.held.expiry > t ? s.held : null
      const surface = course.snow && !c.line ? course.snow.sample(c.d, c.lateral) : null
      const gate = c.items.find((q) => q.kind === 'gate' && !q.done && q.d > c.d && q.d - c.d < 30)
      const g = course.glades[c.next]
      for (const [q, since] of s.inView) if (Math.abs(q.d - c.d) < 6) s.lastTree = { q, dt: r2(t - since) }
      s.ring.push({ t, d: c.d, lat: c.lateral, v: c.speed, tac: r.tactic ?? null, it: held ? held.reason : null, bal: c.balance,
        air: !!c.air, line: c.line ? c.line.i : -1, lineType: c.line?.type ?? null, ice: surface?.ice ?? 0, well: surface?.well ?? 0,
        want: r.target ? (c.line ? c.lateral : targetAt(r.target, c.d) + r.side) : 0, gate: !!gate,
        fork: !!g && g.enter > c.d && g.enter - c.d < 40 })
      while (s.ring.length && s.ring[0].t < t - 4) s.ring.shift()
      const n = s.n
      n.ticks++
      // How close the field is: riders within 20 m along, and side by side.
      for (const o of h.riders) {
        if (o === r || o.race.phase !== 'ski' || o.race.line !== c.line) continue
        const along = Math.abs(o.race.d - c.d)
        if (along < 20) n.nearSum++
        if (along < 2 && Math.abs(o.race.lateral - c.lateral) <= 1.2) n.side1++
      }
      if (mind && ms?.route && ms.route !== s.route) {
        s.route = ms.route
        if (course.snow) {
          if (!plans.has(r.id)) plans.set(r.id, planner(lattice, r.persona))
          const own = plans.get(r.id)(st, lane, factorsOf(r, st))
          const pub = plans.get(r.id)(st, lane, null)
          if (own && pub) {
            n.replans++
            const steps = Math.max(1, Math.floor(4 / pub.stride))
            const onH = (p, i) => {
              const k = p.first + i * p.stride
              return hazard(k, p.lanes[i]) || (p.stride === 2 && hazard(k - 1, Math.round((p.lanes[i] + p.lanes[i - 1]) / 2)))
            }
            let a20 = 0, a4 = 0, near4 = 0
            for (let i = 1; i < pub.lanes.length; i++) {
              const x = onH(pub, i)
              a20 += x
              n.ownHaz20 += onH(own, i)
              if (i <= steps) {
                a4 += x
                n.ownHaz4 += onH(own, i)
                const k = pub.first + i * pub.stride
                near4 ||= [-1, 0, 1].some((dl) => pub.lanes[i] + dl >= 0 && pub.lanes[i] + dl < 9 && hazard(k, pub.lanes[i] + dl))
              }
            }
            n.pubHaz20 += a20; n.pubHaz4 += a4; n.pubAny20 += a20 > 0; n.pubAny4 += a4 > 0; n.pubNear4 += near4
            n.diffPath += own.lanes.some((l, i) => l !== pub.lanes[i])
            n.diffNear += own.lanes.slice(0, steps + 1).some((l, i) => l !== pub.lanes[i])
            n.diffStep += own.lanes[1] !== pub.lanes[1]
          }
        }
      }
      const free = !c.line && !c.air && !c.down
      let planned = null
      if (mind && ms?.route && (ms.mind.kit.routes ?? ARMS[arm].routes) !== false) {
        const i = ms.route.findIndex((p) => p.st * STEP >= c.d)
        if (i >= 1) {
          const a = ms.route[i - 1], b = ms.route[i]
          const la = i - 1 === 0 && a.lane === ms.route[0].lane ? ms.routeOrigin : a.lane
          const lb = b.lane === ms.route[0].lane ? ms.routeOrigin : b.lane
          planned = Math.round(la + ((lb - la) * (c.d / STEP - a.st)) / (b.st - a.st))
          if (free) {
            n.planTicks++
            n.onPlan += planned === lane
            n.within1 += Math.abs(planned - lane) <= 1
            if (lb !== lane) {
              n.wantMove++
              if (AIMED.has(r.tactic)) n.wantMoveAim++
              else if (held?.reason === 'map') n.wantMoveMap++
            }
          }
        }
      }
      if (st !== s.station && !c.line) {
        s.station = st
        const x = cells[cellId(st, lane)]
        if (free && x) {
          n.cells++
          n.ice += ice(st, lane)
          n.well += well(st, lane)
          if (mind && hazard(st, lane)) {
            const known = ms.mind.known
            const conf = Math.max(known.get(st + ':' + lane + ':ice') ?? 0, known.get(st + ':' + lane + ':well') ?? 0)
            if (conf >= 0.3) {
              n.knownCross++
              if (planned === null) n.noPlan++
              else if (hazard(st, planned)) n.planThrough++
              else {
                n.planAvoided++
                if (AIMED.has(r.tactic)) n.dodgedAim++
                else if (held?.reason === 'map') n.dodgedMap++
              }
            }
          }
        }
        if (passages && x)
          s.rows.push({ st, lane, t, v: c.speed, ice: x.ice, well: x.well, pow: x.powder, mog: x.moguls, air: !!c.air, down: !!c.down, fall: null })
      }
    }
  }
  let heat, stats, probed
  if (!mind) heat = runHeat(course, entries, { seed, rules, start: setup.start, each: watch, ...setup.options }).heat
  else {
    const { half: split, hook: _, ...opts } = ARMS[arm]
    let picked
    const kit = split ? (rider) => (picked ??= split(seed, { riders: entries.map((e) => ({ id: e.id })) }))(rider) : opts.kit
    const run = await runMindHeat(real, entries, {
      seed, rules, start: setup.start, engine, world, lattice, lines: setup.lines, brains: entries.brains,
      each: watch, history: SLOW, ...opts, kit: kit ?? (() => ({})), ...setup.options,
    })
    heat = run.heat
    if (probe) probed = run.field.stats.calls
    stats = { turns: run.field.stats.turns, errors: run.field.stats.errors, failed: run.field.failed }
  }
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  const passes = heat.events.filter((e) => e.kind === 'overtake')
  const reasons = {}
  for (const e of heat.intents ?? []) reasons[e.reason] = (reasons[e.reason] ?? 0) + 1
  const riders = heat.riders.map((r) => {
    const s = track.get(r.id)
    const mine = falls.filter((f) => f.rider === r.id)
    return {
      id: r.id, skill: r.persona.skill, risk: r.persona.risk, time: r.finishedAt, place: place.get(r.id),
      know: r.mindState?.mind.kit.know ?? (hook?.chosen?.(r) || null),
      falls: mine.length, tree: mine.filter((f) => f.cause === 'tree').length,
      made: passes.filter((e) => e.rider === r.id).length, lost: passes.filter((e) => e.passed === r.id).length,
      short: heat.events.filter((e) => e.kind === 'fork' && e.branch === 'shortcut' && e.rider === r.id).length,
      treeHits: r.race.treeHits, tow: r2(r.towSeconds), n: s.n,
    }
  })
  let rows
  if (passages) {
    rows = heat.riders.flatMap((r) => {
      const list = track.get(r.id).rows
      const mine = falls.filter((f) => f.rider === r.id)
      const stops = [...real.ranges, real.length]
      const at = new Map(list.map((q) => [q.st, q]))
      return list.filter((q) => !q.air && !q.down).map((q) => {
        const f = mine.find((m) => m.t > q.t && m.t <= q.t + 2)
        const e = at.get(q.st + 6)
        const crosses = stops.some((x) => x > q.st * STEP - 5 && x - 28 <= (q.st + 6) * STEP + 5)
        const fell = mine.some((m) => m.t > q.t && e && m.t <= e.t)
        return [r.id, q.st, q.lane, r2(q.v), q.ice, q.well, q.pow, q.mog, f?.cause ?? 0,
          e && !crosses ? Math.round((e.t - q.t) * 1000) / 1000 : null, fell ? 1 : 0, e ? r2(e.v - q.v) : null]
      })
    })
  }
  return {
    course: id, rules, seed, arm, km: Number(real.km), riders, falls, stats, reasons,
    ...(probe && { calls: probed }),
    shoves: heat.events.filter((e) => e.kind === 'shove').length, bumps: heat.events.filter((e) => e.kind === 'bump').length,
    downs: heat.events.filter((e) => e.kind === 'knockdown').length,
    overtakes: passes.length, ...(rows && { rows }),
  }
}
