import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Let Vite resolve the real MP3 imports and cue sheets without opening a port.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Sound } = await vite.ssrLoadModule('/src/audio.js')
await vite.close()

const cruise = { power: 0.8, rotor: 1, speed: 80, view: 'chase' }

function node(...params) {
  const audio = {
    connect(to) {
      this.output = to
      return to
    },
  }
  for (const name of params) {
    audio[name] = {
      setTargetAtTime(value, time, seconds) {
        assert.ok(Number.isFinite(value) && seconds > 0)
        this.target = value
      },
    }
  }
  return audio
}

async function fixture(t) {
  const players = []
  const sources = []
  globalThis.window = globalThis
  globalThis.Audio = class {
    constructor() {
      players.push(this)
    }
    async play() {}
  }
  globalThis.AudioContext = class {
    state = 'running'
    currentTime = 1
    createDynamicsCompressor = () => node('threshold', 'knee', 'ratio', 'attack', 'release')
    createGain = () => node('gain')
    createBiquadFilter = () => node('frequency', 'Q')
    createStereoPanner = () => node('pan')
    createMediaElementSource = () => node()
    decodeAudioData = async (buffer) => buffer
    createBufferSource() {
      const source = node('playbackRate')
      source.start = () => sources.push(source)
      return source
    }
  }
  t.mock.method(globalThis, 'fetch', async (url) => new Response(url))
  t.after(() => {
    delete globalThis.window
    delete globalThis.Audio
    delete globalThis.AudioContext
  })
  const sound = new Sound()
  sound.play()
  sound.flight(cruise)
  await sound.ready
  sound.flight(cruise)
  const { rotor, turbine, wind } = sound.loops
  const volume = () => [rotor.gain.target, turbine.gain.target, wind.gain.target]
  return { sound, players, sources, volume }
}

test('flight and handoff tolerate a browser without Web Audio', (t) => {
  globalThis.window = {}
  t.after(() => delete globalThis.window)
  const sound = new Sound()
  sound.play()
  sound.flight(cruise)
  sound.mute()
  sound.mix('pause')
  sound.begin()
  assert.equal(sound.ctx, undefined)
})

test('rotor speed, turbine power, airflow and cockpit each change the effects mix', async (t) => {
  const { sound, volume } = await fixture(t)
  const { rotor, turbine, wind } = sound.loops
  for (const loop of [rotor, turbine, wind]) {
    assert.equal(loop.source.output.output.output, sound.bus.effects)
    assert.ok(loop.source.loop && loop.source.loopEnd > loop.source.loopStart)
  }
  assert.equal(sound.bus.effects.output, sound.master)
  const outside = volume()
  const rpm = rotor.source.playbackRate.target
  const pitch = turbine.source.playbackRate.target
  sound.flight({ ...cruise, rotor: 0.3 })
  assert.ok(rotor.gain.target < outside[0] && rotor.source.playbackRate.target < rpm)
  sound.flight({ ...cruise, power: 0.4 })
  assert.ok(turbine.gain.target < outside[1] && turbine.source.playbackRate.target < pitch)
  sound.flight({ ...cruise, speed: 0 })
  assert.deepEqual(volume(), [outside[0], outside[1], 0])
  sound.flight({ ...cruise, view: 'cockpit' })
  assert.ok(volume().every((level, i) => level > 0 && level < outside[i]))
  sound.flight({ power: 0, rotor: 0, speed: 0, view: 'chase' })
  assert.deepEqual(volume(), [0, 0, 0])
})

test('mute and effects level survive repeated entry, pause, map return and exit', async (t) => {
  const { sound, players, sources, volume } = await fixture(t)
  const flying = volume()
  sound.level('effects', 25)
  sound.mute()
  for (const mode of ['pause', 'menu', 'pause']) {
    sound.mix(mode)
    assert.deepEqual(volume(), [0, 0, 0])
    sound.play()
    sound.flight(cruise)
    assert.deepEqual(volume(), flying)
    assert.equal(sound.master.gain.target, 0)
    assert.equal(sound.bus.effects.gain.target, 0.25)
  }
  sound.mute()
  assert.ok(sound.master.gain.target > 0)
  assert.equal(players.length, 1)
  assert.equal(sources.length, 6)
})

test('countdown fades out aircraft and replay only restores ski sounds', async (t) => {
  const { sound, sources, volume } = await fixture(t)
  const { rotor, turbine, wind, snow } = sound.loops
  const ski = { speed: 25, turn: 0, v: 0, bend: 0, braking: 0, edgeChange: 0 }
  sound.begin()
  assert.equal(sound.mode, 'count')
  assert.deepEqual(volume(), [0, 0, 0])
  for (const mode of ['ski', 'replay']) {
    sound.mix(mode, ski)
    assert.ok(wind.gain.target > 0 && snow.gain.target > 0)
    assert.equal(rotor.gain.target + turbine.gain.target, 0)
  }
  assert.equal(sources.length, 6)
})
