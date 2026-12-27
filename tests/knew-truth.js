// What the results' lines of who knew (#456) say, held against the race itself: where the skis were and the
// snow there, and the claims and tips in the riders' paddock. The lines are read as a player reads them, by
// their words, with nothing of the code that makes them.
const LIMIT = { ice: 0.42, well: 0.2 }
const LANES = [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10]
const FORK = [-4, -2, 0, 2, 4]
const NUMBER = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5, Six: 6, Seven: 7 }
const sideOf = (x) => (x < -4 ? 'on the left' : x > 4 ? 'on the right' : 'in the middle')
const nearest = (lanes, x) => lanes.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a))

// course and events: the heat's. riders: [{ id, short }]. ride: where the player was on the snow at each step
// of the race, [{ d, x, fork, ice, well }], with x from the middle of the line. claims: the paddock's,
// [{ rider, kind, conf, source, station, lane, told, offered }], where the last two say whether it was
// delivered to the player, or was still to be when they left. shown: the lines that they had before the start,
// [{ kind, spots }]. -> a function that gives all that is wrong with a line.
export function truth({ course, events, riders, ride, claims, shown }) {
  const snow = claims
    .filter((c) => c.kind in LIMIT)
    .map((c) => {
      const fork = c.lane < 9 ? null : Math.floor((c.lane - 9) / 5)
      const spot = `r${course.run}:s${c.station}:l${c.lane}`
      const read = c.told && shown.some((l) => l.kind === c.kind && l.spots.includes(spot))
      return {
        ...c,
        fork,
        read,
        d: c.station * 10,
        x: fork === null ? LANES[c.lane] : FORK[(c.lane - 9) % 5],
      }
    })
  const short = (id) => riders.find((r) => r.id === id).short
  const at = (d, x, fork, kind) =>
    course.snow.sample(d, x + (fork === null ? 0 : course.glades[fork].offset(d)))[kind]

  // The patches of a kind that the skis were on: cells of a metre by half a metre that hang together, down to
  // half the limit, for the edge of a patch belongs to it. Each with its part of the ride.
  function patches(kind, fork) {
    const left = ride.filter((p) => p.fork === fork && p[kind] > LIMIT[kind])
    const cellOf = (p) => [Math.round(p.d), Math.round(p.x * 2)]
    const found = []
    while (left.length) {
      const todo = [cellOf(left[0])]
      const cells = new Set(todo.map(String))
      for (const [d, half] of todo)
        for (const next of [
          [d - 1, half],
          [d + 1, half],
          [d, half - 1],
          [d, half + 1],
        ]) {
          if (cells.has(String(next)) || Math.abs(next[1]) > (fork === null ? 24 : 12)) continue
          if (!(at(next[0], next[1] / 2, fork, kind) > LIMIT[kind] / 2)) continue
          cells.add(String(next))
          todo.push(next)
        }
      const steps = left.filter((p) => cells.has(String(cellOf(p))))
      for (const p of steps) left.splice(left.indexOf(p), 1)
      found.push({ kind, fork, steps, has: (c) => cells.has(String([c.d, c.x * 2])) })
    }
    return found
  }

  // The trouble that the snow of a patch had a part in: the first fall there, or else the first tree.
  function trouble({ kind, steps }) {
    const hits = events
      .filter((e) => e.rider === 'player' && ['tree', 'fall'].includes(e.kind))
      .map((e) => ({
        ...e,
        tree: e.kind === 'tree' || e.cause === 'tree',
        from: ride.findLast((p) => p.d <= e.d),
      }))
      .filter((e) => steps.includes(e.from) && e.d - e.from.d <= 5)
      .filter((e) => (e.tree ? kind === 'well' : e.cause === 'balance' && !e.actor))
    return hits.find((e) => e.kind === 'fall') ?? hits[0]
  }

  function bluff(text, kind, said) {
    const [, who, side] = text.match(
      /^(\S+) warned you of (?:ice|a tree well) (on the \w+|in the middle) at /,
    )
    const lies = snow.filter((c) => c.source === 'bluff' && c.read && c.kind === kind && c.d === said)
    if (!lies.some((c) => short(c.rider) === who && c.fork === null && sideOf(c.x) === side))
      return ['no such lie was read at the start']
    let most = 0
    for (let d = said - 10; d <= said + 10; d++)
      for (let x = -10; x <= 10; x += 0.5) if (sideOf(x) === side) most = Math.max(most, at(d, x, null, kind))
    return most > 0.3 === / There was none\.$/.test(text) ? [`up to ${most.toFixed(2)} of it there`] : []
  }

  function faults(text, said, patch) {
    const wrong = []
    const check = (ok, what) => ok || wrong.push(what)
    const sentences = text.slice(0, -1).split('. ')
    // The riders that a sentence names, and how many more.
    function people(words) {
      const who = sentences.map((s) => s.match(words)?.[1]).find((s) => s && s !== 'Nobody') ?? ''
      const ids = riders.filter((r) => r.short && who.split(/, | and /).includes(r.short)).map((r) => r.id)
      return { ids, n: ids.length + Number(who.match(/(\d) others$/)?.[1] ?? 0) }
    }
    const about = snow.filter((c) => c.kind === patch.kind && c.fork === patch.fork && patch.has(c))
    const ofRiders = (claims) => [...new Set(claims.map((c) => c.rider))]

    const warners = ofRiders(about.filter((c) => c.read && c.source !== 'bluff'))
    const warned = people(/^(.+) warned you(?: of the .+)?$/)
    for (const id of warned.ids) check(warners.includes(id), short(id) + ' had not named this patch')
    check(warned.n === warners.length, `${warners.length} had warned the player`)

    // Who could have told of a spot that the skis passed, had their say, and said nothing of this patch.
    const passed = ({ d, x, fork }) =>
      patch.steps.some((p) => Math.abs(p.d - d) <= 5.01 && nearest(fork === null ? LANES : FORK, p.x) === x)
    const spoke = ofRiders(about.filter((c) => c.told))
    const cut = ofRiders(snow.filter((c) => c.offered))
    const others = ofRiders(
      about.filter((c) => c.conf > 0.5 && !['told', 'bluff'].includes(c.source) && passed(c)),
    ).filter((id) => !spoke.includes(id) && !cut.includes(id))
    const tips = (id) => snow.filter((c) => c.rider === id && c.told)
    const honest = (id) => tips(id).some((c) => c.read && c.source !== 'bluff')
    const spent = {
      'knew and kept quiet': (id) => !tips(id).length,
      'knew, but warned you of other places': honest,
      'knew, but bluffed about another place': (id) => tips(id).some((c) => c.read) && !honest(id),
    }
    // "Three rivals knew", "One other knew", "Four others knew and kept quiet".
    const counts = sentences
      .map((s) => s.match(/^(\w+) (rival|other)(s?) knew( and kept quiet)?$/))
      .filter((m) => m?.[1] in NUMBER)
      .map(([, n, whom, many, quiet]) => ({ n: NUMBER[n], whom, many: !!many, quiet: !!quiet }))
    const count = counts.length > 0
    check(count === others.length > 2, `${others.length} others knew`)
    if (count) {
      // Those who told the player nothing at all are named, or from three on counted, apart from the rest.
      const quiet = others.filter(spent['knew and kept quiet'])
      const named = people(/^(.+) knew and kept quiet$/)
      const told = (of) => counts.filter((c) => c.quiet === of).reduce((sum, c) => sum + c.n, 0)
      check(named.n === (quiet.length > 2 ? 0 : quiet.length), `${quiet.length} kept quiet, not ${named.n}`)
      for (const id of named.ids) check(quiet.includes(id), short(id) + ' knew and kept quiet')
      check(told(true) === (quiet.length > 2 ? quiet.length : 0), `${quiet.length} kept quiet`)
      check(told(false) === others.length - quiet.length, `${others.length - quiet.length} others knew`)
      counts.forEach((c, i) => {
        check(c.many === c.n > 1, 'one or many')
        check((c.whom === 'other') === warners.length + named.n + i > 0, 'others than whom')
      })
    } else {
      const named = Object.entries(spent).flatMap(([words, is]) => {
        const { ids, n } = people(new RegExp(`^(.+) ${words}$`))
        check(ids.length === n, 'more than two named')
        for (const id of ids) check(others.includes(id) && is(id), `${short(id)} ${words}`)
        return ids
      })
      for (const id of others)
        check(named.includes(id) || (tips(id).length && !tips(id).some((c) => c.read)), short(id) + ' knew')
    }
    const nobody = /Nobody (told|warned) you$/.test(sentences.at(-1))
    if (nobody) check(!about.some((c) => c.told || c.offered), 'somebody had said so, or was about to')
    check(nobody || count || / warned you| knew/.test(text), 'nothing of who knew')

    const hit = trouble(patch)
    const words = { ice: 'fell on ice', well: 'fell in a tree well' }
    const verb = text.match(/^You (hit a tree|fell on ice|fell in a tree well) /)?.[1]
    check(verb === (hit && (hit.tree ? 'hit a tree' : words[patch.kind])), 'the trouble there: ' + hit?.cause)
    if (hit) check(Math.abs(hit.from.d - said) <= 5.01, 'the trouble was at ' + hit.d)
    return wrong
  }

  return ({ text }) => {
    const kind = /tree/.test(text) ? 'well' : 'ice'
    const [, number, unit] = text.match(/ at ([\d.]+) (m|km)\b/)
    const said = Math.round(unit === 'km' ? number * 100 : number / 10) * 10
    if (/ It was a bluff\./.test(text)) return bluff(text, kind, said)
    const shortcut = text.match(/ in the (.+) shortcut at /)?.[1]
    const fork = shortcut ? course.glades.findIndex((g) => g.name === shortcut) : null
    // A warning has the metres that were named, and else they are where the skis met the patch or fell.
    const meant = patches(kind, fork).filter((patch) =>
      /^You /.test(text)
        ? patch.steps.some((p) => Math.abs(p.d - said) <= 5.01)
        : snow.some((c) => c.read && c.kind === kind && c.fork === fork && c.d === said && patch.has(c)),
    )
    if (!meant.length) return ['the skis were on no such snow']
    const all = meant.map((patch) => faults(text, said, patch))
    return all.find((wrong) => !wrong.length) ?? all[0]
  }
}
