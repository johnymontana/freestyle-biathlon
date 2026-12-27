// End-to-end test hooks (#198), only with ?e2e. The frame loop then stops stepping the race,
// and window.__rush steps it in fixed SUBSTEP slices, either with the keys and touch the test
// holds or with a pilot: the rival policy driving the player. So a seeded heat plays out the
// same on any machine and at any frame rate, and software WebGL on a CI runner can race a whole
// heat in seconds. Without ?e2e nothing here runs and the game reads no seed from the URL.
import { TARGETS, sight } from './marksmanship.js'
import { SUBSTEP } from './race.js'
import { cast } from './rivals/personas.js'
import { PLAYER } from './rivals/field.js'

// -> { seed, finale, prerace, best, quickMs } with ?e2e, else null. ?seed=N fixes the heat's seed, 1 by default.
// ?finale keeps the finish flow (#186), which a piloted run otherwise skips for the results, and
// ?prerace the rider select and line-up card (#185), which it otherwise skips for the start. ?best lets
// the run set the player's best, which it otherwise only reads. ?device=quick takes any device for a quick
// one once its practice is over (src/relate/quick.js), and ?device=slow none.
export function e2eOptions(search) {
  const q = new URLSearchParams(search)
  if (!q.has('e2e')) return null
  const seed = Number.parseInt(q.get('seed') ?? '', 10)
  return {
    seed: Number.isFinite(seed) ? seed >>> 0 : 1,
    finale: q.has('finale'),
    prerace: q.has('prerace'),
    best: q.has('best'),
    quickMs: { quick: 1e9, slow: 0 }[q.get('device')],
  }
}

// The pilot's persona: a strong all-rounder from the cast, under the player's id.
export const pilotPersona = { ...cast[0], id: PLAYER, name: 'You' }

// A drive that fills its own input, then hands it to the heat as the player's keys and steer.
// It runs before heat.update counts the tick, so the pilot may think on the same update as the
// rider after it; the heat still plays out the same every time.
function pilotInput(drive, heat) {
  const input = { keys: new Set(), steer: 0 }
  return () => {
    const player = heat.player
    player.input = input
    drive(player, heat, SUBSTEP)
    return [player.input.keys, player.input.steer]
  }
}

// FNV-1a over numbers rounded to 1e-4, as 8 hex digits.
function hash(values) {
  let h = 2166136261
  for (const v of values) {
    const s = String(Math.round(v * 1e4))
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    h = Math.imul(h ^ 44, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

// One hash per skier in the race group, the player first, then each rival in rider order: of
// every bone's local position and rotation and the skier's place in the world, or 'hidden'.
function poseHashes(world) {
  return (world?.raceObjects?.children ?? []).flatMap((root) => {
    const bones = new Set()
    root.traverse((o) => o.isSkinnedMesh && o.skeleton.bones.forEach((b) => bones.add(b)))
    if (!bones.size) return []
    // A hidden skier keeps whatever pose it last had, which no one sees.
    if (!root.visible) return ['hidden']
    root.updateMatrixWorld(true)
    const values = [...root.matrixWorld.elements]
    for (const b of bones) values.push(...b.position.toArray(), ...b.quaternion.toArray())
    return [hash(values)]
  })
}

// game: what main.js lends the hooks. run() is the current run once its world has loaded, else
// null; world() is the world;
// step(dt, keys, steer) steps the race one slice as the frame loop would; live() gives the
// keys and steer the page holds now; pilot() gives the player's policy drive, or null; minds() is the
// field of open rider minds, or null; waited() is what the start spent on Relate, in ms;
// tips() reads what they told the player; knew() is the results' card of who knew, once the player has
// finished, or null;
// fetched() is whether the page has downloaded what a heat needs of it, and quick() whether the device has
// shown itself quick enough for minds, or null while that is open.
export function installE2E(game) {
  const counts = (events) => events.reduce((n, e) => ((n[e.kind] = (n[e.kind] ?? 0) + 1), n), {})
  const state = () => {
    const run = game.run()
    const race = run?.race
    if (!race) return null
    const heat = run.heat
    return {
      phase: race.phase,
      d: race.d,
      length: race.course.length,
      elapsed: race.elapsed,
      speed: race.speed,
      tuck: race.tuck,
      hits: race.hits,
      score: race.score,
      // The graded range (ADR 0050): the wind, the sight's clicks, the rounds and each hit.
      range: race.shooting
        ? {
            wind: race.shooting.wind,
            clicks: race.clicks ?? 0,
            ammo: race.ammo,
            chamber: race.chamber ?? null,
            canFire: race.canFire,
            fired: race.fired,
            impacts: race.impacts.map((p) => p ?? null),
            lastShot: race.lastShot ?? null,
            aim: { ...race.shooting.aim },
            stage: race.stage,
          }
        : null,
      course: race.course.id,
      rivals: run.rivals.length,
      minds: game.minds()?.size ?? 0,
      waited: game.waited(),
      // The turns those minds took, and the decisions of theirs that riders acted on.
      turns: game.minds()?.stats.turns ?? 0,
      intents: heat?.intents?.length ?? 0,
      seed: heat?.seed ?? null,
      settled: run.settled,
      events: heat ? counts(heat.events) : {},
      standings: run.results(),
    }
  }
  window.__rush = {
    state,
    // Whether the page has downloaded all that a heat needs of Relate.
    fetched: () => game.fetched(),
    // What the rivals told the player at the start (#455): playerTips of ./relate/paddock.js, or null.
    tips: () => game.tips(),
    // The lines of the results' card of who knew (#456) once they are in, or null without a card.
    async knew() {
      const card = game.knew()
      await card?.ready
      return card?.lines ?? null
    },
    quick: () => game.quick(),
    // Steps `seconds` of race time, or until the player finishes. With pilot the policy drives
    // the player; without it the keys and touch the page holds do. Once the player has finished,
    // the rest of the field is run out at once, as the results panel would over many frames, and
    // waits for the answers of the riders' minds as they do; with settle false it is left to the
    // finish flow.
    async advance(seconds, { pilot = false, settle = true } = {}) {
      const run = game.run()
      if (!run?.race) throw new Error('no race to advance')
      const drive = pilot ? game.pilot() : null
      if (pilot && !drive) throw new Error('no pilot: the pilot needs a heat')
      const input = drive ? pilotInput(drive, run.heat) : game.live
      for (let t = 0; t < seconds && run.race.phase !== 'done'; t += SUBSTEP) game.step(SUBSTEP, ...input())
      while (settle && run.race.phase === 'done' && !run.finish())
        await new Promise((resolve) => setTimeout(resolve, 4))
      return state()
    },
    poseHashes: () => poseHashes(game.world()),
    // The graded range's sight picture (#318): the camera, its field of view, the snow under the
    // eye as the world draws it, and pixels per target unit on the player's plate, or null.
    sight() {
      const world = game.world()
      const race = game.run()?.race
      if (!world?.rangeBank || !race) return null
      const { position, fov } = world.camera
      const snow = world.contact(race.d, position.clone())?.point.y ?? null
      // The rendered snow's worst rise above the line from the eye to the plate's centre.
      const target = world.rangeBank.node.getWorldPosition(position.clone())
      let block = -Infinity
      for (let t = 0.02; t < 1; t += 0.01) {
        const at = position.clone().lerp(target, t)
        const y = world.contact(race.d + t * 50, at.clone())?.point.y
        if (y != null) block = Math.max(block, y - at.y)
      }
      return {
        block,
        camera: position.toArray(),
        fov,
        snow,
        perUnit: world.rangeScale(1),
        centre: world.rangePoint({ x: 0, y: 0 }),
        // The player's plate on screen (#319), for checking the HUD stays clear of it.
        plate: world.rangePlate?.(race.setup?.radius ?? 1) ?? null,
        // Each target's centre and the sight on screen (#320), for scripted aiming.
        targets: TARGETS.map((t) => world.rangePoint(t)),
        sight: race.shooting ? world.rangePoint(sight(race.shooting)) : null,
      }
    },
  }
}
