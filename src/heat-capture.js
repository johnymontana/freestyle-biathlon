import { results } from './rivals/standings.js'

// A heat capture (#68): what happened in one heat, in order, as a JSON file a tester attaches to a
// bug report and a developer loads into a relate with scripts/relate/load-capture.mjs. Only with
// ?capture=1, and built from heat.events, heat.splits and the riders when the player asks for it,
// never in the frame loop. No DOM, three, audio, network or Relate.
//
// The file holds no personal data: no player name (the player races as 'You'), no profile or
// settings, no storage contents, no input recording, and of the user agent only the browser family.

// Node tools and the web build understand the intent log. The offline build
// keeps writing the original capture without shipping mind support.
const withMinds = !import.meta.env?.PROD || __RELATE__
export const CAPTURE_FORMAT = withMinds ? 2 : 1

export const captureEnabled = (search) => new URLSearchParams(search).get('capture') === '1'

// The browser's family from a user agent string, and nothing more of it. Order matters: Chrome's
// and Edge's strings also name Safari, and Edge's names Chrome.
export function browserFamily(ua = '') {
  if (/Firefox\/|FxiOS\//.test(ua)) return 'firefox'
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'edge'
  if (/Chrome\/|CriOS\/|Chromium\//.test(ua)) return 'chrome'
  if (/Safari\//.test(ua)) return 'safari'
  return 'other'
}

// The build id the service worker caches under (src/offline-worker.js). A worker that controls
// the page is asked; a page with none reads the id from the deployed sw.js through `read`, which
// gives its text or null (the web build only: dev and the offline file have no sw.js). `fallback`
// when neither answers, or a worker does not answer in time.
export const workerBuild = (text) => /BUILD_ID="([0-9a-f]+)"/.exec(text ?? '')?.[1] ?? null
export async function buildId(
  fallback,
  { serviceWorker = globalThis.navigator?.serviceWorker, read = null, wait = 500 } = {},
) {
  const worker = serviceWorker?.controller
  if (!worker || typeof MessageChannel !== 'function') {
    if (!read) return fallback
    try {
      return workerBuild(await read()) ?? fallback
    } catch {
      return fallback
    }
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const answer = (build) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(build)
    }
    const timer = setTimeout(() => answer(fallback), wait)
    channel.port1.onmessage = ({ data }) => answer(typeof data?.build === 'string' ? data.build : fallback)
    worker.postMessage({ type: 'build' }, [channel.port2])
  })
}

// Plain copies, so the file never shares an object with the live heat.
const copy = (value) => (value == null ? null : JSON.parse(JSON.stringify(value)))

// The capture of `heat` (src/heat.js) as a plain object. build: buildId()'s answer, or 'dev';
// profile: the graphics profile chosen, detail: the one adaptive detail had reached; browser:
// browserFamily()'s answer, or null from a script. policy names the rivals' policy, penalties is
// the Heat option, event the event format (#193) and circuitDifficulty the circuit line-up's,
// which picked its cast and player skill. difficulty is startHeat's (#153): the rivals' mistake
// rates under it are in their personas, and a policy v2 heat with one ran under the heat
// director, which a script must run again to race the same field again (a player's input is not kept).
// A capture taken mid-heat has the standings so far, and settled false.
export function captureHeat(
  heat,
  {
    build = 'dev',
    profile = null,
    detail = profile,
    browser = null,
    policy = null,
    penalties = null,
    event = null,
    circuitDifficulty = null,
    difficulty = null,
    settled = heat.done,
  } = {},
) {
  const { course } = heat
  return {
    format: CAPTURE_FORMAT,
    build,
    browser,
    course: { id: course.id, run: course.run ?? null },
    rules: heat.rules,
    seed: heat.seed,
    start: copy(heat.start),
    race: heat.format,
    event,
    circuitDifficulty,
    difficulty,
    // The tape creates an empty list even for v2. Only a bound field can
    // identify a silent mind heat.
    policy: withMinds && (heat.minded || heat.intents?.length) ? 'mind' : policy,
    ...(withMinds && { intents: copy(heat.intents ?? []) }),
    penalties,
    profile,
    detail,
    clock: heat.clock,
    settled,
    riders: heat.riders.map((r) => ({
      id: r.id,
      name: r.name,
      player: r === heat.player,
      persona: copy(r.persona),
      lane: r.lane ?? null,
      start: r.start,
    })),
    events: heat.events.map(copy),
    // Under the graded range (#326): each rider's ranges left, as { rider, stage, hits, time, mat }.
    // Rules 1 and 2 captures have no such list.
    ...(heat.riders.some((r) => r.race.rangeLog) && {
      ranges: heat.riders.flatMap((r) =>
        (r.race.rangeLog ?? [])
          .filter((x) => x.time > 0)
          .map(({ stage, hits, time, mat }) => ({ rider: r.id, stage, hits, time, mat })),
      ),
    }),
    splits: heat.splits.map(({ rider, mark, d, t, pos }) => ({ rider, mark, d, t, pos })),
    result: results(heat).map(({ place, id, finished, time, held, score, behind }) => ({
      place,
      id,
      finished,
      time,
      held,
      score,
      behind,
    })),
  }
}

export const captureFileName = ({ course, seed }) => `glacier-rush-heat-${course.id}-${seed}.json`

export const captureText = (capture) => JSON.stringify(capture) + '\n'

// A capture read back from its text or parsed JSON. Throws, naming what is wrong, on a file of
// another format, a rider id given twice, or an event (its rider, passed, actor or victim), split
// or result that names no rider.
export function readCapture(source) {
  let capture = typeof source === 'string' ? JSON.parse(source) : source
  if (capture?.format === 1) capture = { ...capture, intents: [] }
  else if (capture?.format !== CAPTURE_FORMAT)
    throw new Error(`heat capture format ${capture?.format}, expected ${CAPTURE_FORMAT}`)
  for (const key of ['riders', 'events', 'splits', 'result', 'intents'])
    if (!Array.isArray(capture[key])) throw new Error(`heat capture has no ${key} list`)
  if (typeof capture.course?.id !== 'string') throw new Error('heat capture has no course id')
  const ids = new Set()
  for (const { id } of capture.riders) {
    if (typeof id !== 'string' || ids.has(id))
      throw new Error(`heat capture rider id ${id} is missing or repeated`)
    ids.add(id)
  }
  const named = (list, what, key = 'rider') => {
    for (const item of list)
      if (!ids.has(item[key]))
        throw new Error(`heat capture ${what} names rider ${item[key]}, who is not in the heat`)
  }
  named(capture.events, 'event')
  named(capture.intents, 'intent')
  named(
    capture.intents.filter((e) => e.target != null),
    'intent target',
    'target',
  )
  named(
    capture.events.filter((e) => e.passed != null),
    'pass',
    'passed',
  )
  // A bump's, shove's, knockdown's or fall's other riders (#147, #148).
  for (const key of ['actor', 'victim'])
    named(
      capture.events.filter((e) => e[key] != null),
      key,
      key,
    )
  named(capture.splits, 'split')
  named(capture.result, 'result', 'id')
  if (capture.ranges != null) {
    if (!Array.isArray(capture.ranges)) throw new Error('heat capture ranges is not a list')
    named(capture.ranges, 'range')
  }
  capture.events.forEach((e, i) => {
    if (e.seq !== i) throw new Error(`heat capture event ${i} has seq ${e.seq}`)
  })
  return capture
}
