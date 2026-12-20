import { placements } from '../venue.js'

// The finish flow's staging (#186): a camera at the finish line for the run-out, the top three
// stood on the venue's podium (#168) in their finish poses (#166), and a camera on the podium.
// The cameras follow World's race camera contract: update() each step, apply() each frame.

// The podium's steps in its own frame, from scripts/venue.py: across, and the step's height.
export const STEPS = [
  { across: 0, height: 0.9 },
  { across: -1.5, height: 0.6 },
  { across: 1.5, height: 0.4 },
]

// Where the course's podium stands: { d, x, turn }.
export function podiumSpot(course) {
  const finish = placements(course).find((s) => s.name === 'finish')
  return finish.items.find((i) => i.piece === 'Podium')
}

// Where a podium step puts a rider in course terms: d along, x across. The venue turns the piece
// by `turn` from the course's heading, so its own across axis leans along the course.
export function stepAt(spot, place) {
  const { across } = STEPS[place]
  return { d: spot.d + across * Math.sin(spot.turn), x: spot.x + across * Math.cos(spot.turn) }
}

// A rider's state standing on a podium step: the race state with its place, height and pose
// replaced, so World and the rival views place and pose it as any other. A rival stands on
// `lift`, as rivals are drawn; the player on `stand`, which World adds after the snow contact.
export function podiumState(race, spot, place, player = false) {
  const at = stepAt(spot, place)
  const s = Object.create(race)
  Object.assign(s, {
    d: at.d,
    x: at.x,
    line: null,
    air: null,
    ramp: null,
    down: null,
    jostle: null,
    glance: null,
    speed: 0,
    v: 0,
    turn: 0,
    phase: 'done',
    after: 5,
    mood: 1,
    podium: true,
    lift: player ? 0 : STEPS[place].height,
    stand: player ? STEPS[place].height : 0,
  })
  return s
}

// A rival who is not on the podium, kept far up the course where nothing draws it.
export function offStage(race) {
  const s = Object.create(race)
  Object.assign(s, { d: 0, x: 0, line: null, air: null, ramp: null, speed: 0, phase: 'done' })
  return s
}

// The player when not on the podium: hidden beside it, so the scene around the podium (terrain
// detail, rocks, trees, the sun's shadows and wildlife) still centres there.
export function besideStage(race, spot) {
  const s = Object.create(race)
  Object.assign(s, {
    d: spot.d,
    x: spot.x - 4,
    line: null,
    air: null,
    ramp: null,
    down: null,
    speed: 0,
    v: 0,
    turn: 0,
    phase: 'done',
    hidden: true,
  })
  return s
}

// World's stage for the podium: the player's state and every rival's, in the rivals' order.
// top: heat riders in finishing order.
export function podiumStage(heat, top, course) {
  const spot = podiumSpot(course)
  const placeOf = new Map(top.slice(0, STEPS.length).map((r, i) => [r, i]))
  const state = (r) =>
    placeOf.has(r)
      ? podiumState(r.race, spot, placeOf.get(r), r === heat.player)
      : r === heat.player
        ? besideStage(r.race, spot)
        : offStage(r.race)
  return {
    // Every rider on the podium is drawn as a skier, whatever the graphics profile.
    posed: STEPS.length,
    player: state(heat.player),
    rivals: heat.riders.filter((r) => r !== heat.player).map(state),
  }
}

// A camera fixed beside the finish, a few metres before the line and out towards the fence,
// looking across and down at the line: the arch's banner faces it, and riders cross the frame.
export function finishCamera(course) {
  const end = course.length
  const eye = course.at(end - 5)
  const at = course.at(end + 3)
  const across = (p, x) => [p.x - p.dz * x, p.z + p.dx * x]
  const [ex, ez] = across(eye, -9.5)
  const [ax, az] = across(at, 1.5)
  return {
    update() {},
    apply(camera) {
      camera.position.set(ex, eye.y + 2.4, ez)
      camera.fov = 55
      camera.lookAt(ax, at.y + 1.1, az)
      return true
    },
  }
}

// A camera in front of the podium, below it on the course and a little to the side, looking up
// at the three riders.
export function podiumCamera(course) {
  const spot = podiumSpot(course)
  const centre = course.at(spot.d)
  const eye = course.at(spot.d + 8)
  const across = (p, x) => [p.x - p.dz * x, p.z + p.dx * x]
  const [ex, ez] = across(eye, spot.x - 2.5)
  const [cx, cz] = across(centre, spot.x)
  return {
    update() {},
    apply(camera) {
      camera.position.set(ex, eye.y + 1.9, ez)
      camera.fov = 45
      camera.lookAt(cx, centre.y + 1.5, cz)
      return true
    },
  }
}
