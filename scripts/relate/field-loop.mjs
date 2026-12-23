// What one drawn frame does to a heat: the ticks, the minds' frame() and the story, in the order of
// stepRace in src/main.js. Node heats that charge a device's time and the page that measures it both
// step through here, so they and the game cannot drift apart: tests/turn-trace.test.js runs the
// game's own stepRace beside it. No Node imports, so a page can load it.
import { SUBSTEP } from '../../src/race.js'
import { Storyteller } from '../../src/relate/stories.js'

// How many ticks the game steps a drawn frame of dt seconds in.
export const ticksIn = (dt) => Math.ceil(dt / SUBSTEP)

// The heat with `rider` as its player, for the heat graph and the storyteller, which need one: a Node
// heat may have none. Everything else is read through to the heat, and the heat itself is untouched.
export const playerView = (heat, rider = heat.player ?? heat.riders[0]) =>
  Object.create(heat, { player: { value: rider, enumerable: true } })

// The phase the loop follows without a player: 'count' until any rider is away, 'done' once all are.
const fieldPhase = (heat) =>
  heat.done ? 'done' : heat.riders.some((r) => r.race.phase !== 'count') ? 'ski' : 'count'

// Steps `heat` one drawn frame a call. player: the rider whose race the game would be following, by
// default the heat's own. With one, the race stops and the minds with it when that rider finishes, as
// in the game; with null they go on until the last finish.
// tick(dt) steps the race; frame() is the minds' frame(), stop() their stopTurns(), story() what the
// story does after them (storyTurn below). Each is called when due, so a mind may open late.
// -> step(dt, ticks), which gives the ticks it ran. Nothing in it waits: answers arrive between steps.
export function fieldLoop(
  heat,
  {
    player = heat.player,
    tick = (dt) => heat.update(dt, new Set(), 0),
    frame = () => {},
    stop = () => {},
    story = () => {},
  } = {},
) {
  const phase = () => (player ? player.race.phase : fieldPhase(heat))
  return function step(dt, ticks = ticksIn(dt)) {
    if (!(dt > 0) || !(Number.isInteger(ticks) && ticks > 0))
      throw new Error(`a draw needs a positive dt and a whole number of ticks, not ${dt} and ${ticks}`)
    const counting = phase() === 'count'
    if (counting) frame()
    let ran = 0
    for (; ran < ticks && phase() !== 'done'; ran++) tick(dt / ticks)
    if (phase() === 'done') stop()
    else if (!counting) frame()
    story()
    return ran
  }
}

// The story's part of a drawn frame, as tellStory in src/main.js has it: the heat graph takes the new
// events, then the storyteller looks. engine: the race engine, whose elapsed() the flush is told of.
// view: a heat with a player (playerView). The game tells stories in a Race and a Pursuit only.
// Make it as the loop starts: the first flush is told what the engine has spent since then, not what it
// spent before, on loading or on another heat. The game's own mark stands at 0 until its first story.
// attach(session) hands over an openHeatSession() once it is open, opened on the same view.
// tell() gives the story to tell, or null.
export function storyTurn(engine, view) {
  if (!view.player) throw new Error('a story needs a heat with a player: pass playerView(heat)')
  const stories = new Storyteller(view)
  let session = null
  let mark = engine?.elapsed() ?? 0
  return {
    stories,
    attach(opened) {
      session = opened
      if (session) stories.attach(session.ask)
    },
    tell() {
      const now = engine?.elapsed() ?? 0
      session?.flush(now - mark, !!stories.ask)
      mark = now
      return stories.tick(view.player.race.phase !== 'ski')
    },
  }
}
