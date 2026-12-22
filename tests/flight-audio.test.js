import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { fly } from '../scripts/flight/pilot.mjs'

// Let Vite resolve the real MP3 imports and cue sheets without opening a port.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Sound } = await vite.ssrLoadModule('/src/audio.js')
const { hear } = await vite.ssrLoadModule('/src/audio/flight-sound.js')
const { beds, cues, slap } = await vite.ssrLoadModule('/src/audio/flight-cues.js')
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

// Flight rules 2 (#360): src/audio/flight-cues.js decides and src/audio/flight-sound.js plays.
const level = { power: 0.6, rotor: 1, vy: 0, bank: 0, pitch: 0, speed: 20, height: 100, airspeed: 20 }
const flying = (state) => ({ ...level, x: 0, y: 100, z: 0, clock: 0, rough: 0, cloud: 0, ...state })

test('the slap rises with power from nothing at 0.6, and with a descending turn or a flare (#360)', () => {
  assert.equal(slap(flying()), 0)
  let last = 0
  for (const power of [0.8, 0.85, 0.9, 1, 1.05]) {
    const now = slap(flying({ power }))
    assert.ok(now > last && now <= 1)
    last = now
  }
  const bank = (20 * Math.PI) / 180
  assert.equal(slap(flying({ bank })), 0)
  assert.equal(slap(flying({ vy: -5 })), 0)
  assert.ok(slap(flying({ bank: -bank, vy: -5 })) > 0.3)
  assert.ok(slap(flying({ pitch: 0.25, height: 20 })) > 0.3)
  assert.equal(slap(flying({ pitch: 0.25, height: 20, speed: 0 })), 0)
})

test('the wind follows airspeed, the hiss the snow cloud, and the rotor sags 3% at the limit (#360)', () => {
  const wind = (state) => beds(flying(state), 'chase').wind
  // A hover in a headwind is heard, and running with the wind is not.
  assert.ok(wind({ speed: 0, airspeed: 12 }) > 0.1)
  assert.equal(wind({ speed: 12, airspeed: 0 }), 0)
  assert.ok(wind({ airspeed: 60 }) > wind({ airspeed: 20 }))
  assert.notEqual(wind({ rough: 1, clock: 0.2 }), wind({ rough: 1, clock: 0.4 }))
  assert.equal(beds(flying(), 'chase').hiss, 0)
  assert.ok(beds(flying({ cloud: 1 }), 'chase').hiss > 0.1)
  const flight = flying()
  assert.equal(beds(flight, 'chase').turn, 1)
  Object.assign(flight, { overTorque: true, clock: 1 })
  assert.equal(beds(flight, 'chase').turn, 0.97)
  flight.clock = 3
  assert.equal(beds(flight, 'chase').turn, 1)
})

const contact = (state = {}) => ({
  flight: flying({ height: 30, ...state }),
  parked: false,
  reading: { skidGap: 30, distance: 0 },
})
const kinds = (due) => due.map((cue) => cue.kind)

test('each contact, strike and caption sounds once (#360)', () => {
  const c = contact()
  assert.deepEqual(cues(c, null, null), [])
  c.flight.vy = -1.4
  assert.deepEqual(cues(c), [])
  c.reading.skidGap = 0
  const [hard] = cues(c)
  assert.equal(hard.kind, 'skid')
  assert.deepEqual(cues(c), [])
  c.reading.skidGap = 1
  c.flight.vy = -0.2
  cues(c)
  c.reading.skidGap = 0
  const [soft] = cues(c)
  assert.ok(soft.level < hard.level && soft.which !== hard.which)
  c.reading.skidGap = 1
  cues(c)
  c.reading.skidGap = 0
  c.flight.speed = 3
  assert.deepEqual(kinds(cues(c, { type: 'firm' })), ['skid', 'scrape'])
  assert.deepEqual(cues(c), [])
  c.reading.skidGap = 1
  cues(c)
  // A strike is one sound, with nothing for the skids as the aircraft is put back.
  c.reading.skidGap = 0
  c.flight.striking = true
  assert.deepEqual(kinds(cues(c, { type: 'impact' })), ['strike'])
  c.reading.skidGap = 1
  assert.deepEqual(cues(c), [])
  c.reading.skidGap = 0
  assert.deepEqual(cues(c), [])
  c.flight.striking = false
  assert.deepEqual(cues(c, { type: 'recovered' }), [])
  // One squelch a caption, and none when a warning that hid it goes.
  const said = { text: 'Wind on the nose' }
  assert.deepEqual(kinds(cues(c, null, said)), ['squelch'])
  assert.deepEqual(cues(c, null, said), [])
  assert.deepEqual(cues(c, null, null), [])
  assert.deepEqual(cues(c, null, said), [])
  assert.deepEqual(kinds(cues(c, null, { ...said })), ['squelch'])
})

test('warning tones: one low at 10 m and two at 3, high while terrain or sink warns, master once (#360)', () => {
  const c = contact({ height: 12 })
  cues(c)
  const down = (height) => {
    c.flight.height = height
    return cues(c)
  }
  assert.deepEqual(down(9.5), [{ kind: 'low', times: 1 }])
  assert.deepEqual(down(5), [])
  assert.deepEqual(down(2.9), [{ kind: 'low', times: 2 }])
  for (const state of [{ terrainWarning: true }, { settlingRisk: 0.8 }]) {
    const w = contact(state)
    let n = 0
    for (let i = 0; i < 180; i++) {
      w.flight.clock = i / 60
      n += cues(w).length
    }
    assert.equal(n, 4)
    // Silent on the ground and through a strike, as the banners are.
    assert.deepEqual(cues({ ...contact(state), parked: true }), [])
    assert.deepEqual(cues(contact({ ...state, striking: true })), [])
  }
  for (const key of ['settling', 'overTorque', 'spent']) {
    const w = contact({ [key]: true, settlingRisk: key === 'settling' ? 1 : 0 })
    assert.deepEqual(kinds(cues(w)), ['master'])
    assert.deepEqual(cues(w), [])
    w.flight[key] = false
    cues(w)
    Object.assign(w.flight, { [key]: true, clock: 1 })
    assert.deepEqual(cues(w), [], 'not again within 4 s')
  }
})

test('landing near the snow sounds the terrain tone once, and cruise repeats it (#360)', () => {
  // The leg to Hidden Lake Overlook flown to the ground, and the climb of the snow under it.
  const cruise = [],
    near = []
  let warned = 0
  const { event } = fly({
    to: 'hidden-lake-overlook',
    rules: 2,
    watch(c, event) {
      const { speed, clock, terrainWarning } = c.flight
      const landing = speed < 6 && c.reading.distance < 200
      if (landing && terrainWarning) warned++
      for (const { kind } of cues(c, event, null)) if (kind === 'high') (landing ? near : cruise).push(clock)
    },
  })
  assert.equal(event, 'arrival')
  // The warning itself still shows for much of the landing.
  assert.ok(warned > 600)
  assert.ok(near.length <= 3, String(near.length))
  assert.ok(near.length + cruise.length <= 25, String(near.length + cruise.length))
  // Seconds of 0.9 s repeats while it slows from cruise over the last ridge.
  const repeats = cruise.filter((t, i) => t - cruise[i - 1] < 1)
  assert.ok(repeats.length >= 8, String(repeats.length))
  const count = (state, distance, seconds, on = () => true) => {
    const c = contact(state)
    c.reading.distance = distance
    let n = 0
    for (let i = 0; i < seconds * 60; i++) {
      c.flight.clock = i / 60
      c.flight.terrainWarning = on(i / 60)
      n += cues(c).length
    }
    return n
  }
  // Fast near a pad and slow far from one it repeats; the sink tone does so anywhere.
  assert.equal(count({ speed: 20 }, 100, 9), 10)
  assert.equal(count({ speed: 3 }, 400, 9), 10)
  assert.equal(count({ speed: 3 }, 100, 60), 1)
  assert.equal(count({ speed: 3, settlingRisk: 0.8 }, 100, 9), 10)
  // One that comes and goes is the same one, and one after a quiet spell is new.
  assert.equal(
    count({ speed: 3 }, 100, 60, (t) => t % 2 < 1),
    1,
  )
  assert.equal(
    count({ speed: 3 }, 100, 40, (t) => t < 5 || t > 20),
    2,
  )
})

const ramps = ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']
// The parts of Web Audio the synthesis adds. `shots` are the sources that end by themselves.
async function heli(t) {
  const base = await fixture(t)
  const { sound } = base
  // The fixture has flown under rules 1.
  sound.mix('menu')
  const c = sound.ctx
  const shots = []
  const extend = (make) => () => {
    const audio = make()
    for (const param of Object.values(audio))
      if (param?.setTargetAtTime) for (const name of ramps) param[name] = (v) => assert.ok(Number.isFinite(v))
    audio.stop = () => shots.push(audio)
    return audio
  }
  for (const name of ['createGain', 'createBiquadFilter', 'createBufferSource'])
    c[name] = extend(c[name].bind(c))
  c.createOscillator = extend(() => ({ ...node('frequency'), start() {} }))
  c.sampleRate = 8000
  c.createBuffer = (_, length) => ({
    data: new Float32Array(length),
    getChannelData: function () {
      return this.data
    },
  })
  const camera = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 100, 20, 1] } }
  const say = (one, event, view = 'chase', caption = null) => {
    c.currentTime += 0.05
    hear(sound, one, event, { view, camera, caption })
  }
  say(contact({ power: 1, cloud: 0.6 }))
  const gains = () => Object.values(sound.heli.beds).map((bed) => bed.gain.target)
  return { ...base, shots, say, gains, c }
}

test('under rules 2 the beds share the effects bus, and the cockpit lowers and dulls all but its rattle (#360)', async (t) => {
  const { sound, say, gains, sources } = await heli(t)
  const { beds: bed, dull, pan, duck } = sound.heli
  for (const name of ['rotor', 'turbine', 'wind']) assert.equal(bed[name].source.output.output.output, dull)
  assert.equal(dull.output, pan)
  assert.equal(pan.output, duck)
  assert.equal(duck.output, sound.bus.effects)
  // Rules 1's own loops stay down.
  for (const name of ['rotor', 'turbine', 'wind']) assert.equal(sound.loops[name].gain.target, 0)
  const one = contact({ power: 1, cloud: 0.6, rough: 0.8 })
  say(one)
  const outside = gains()
  const open = dull.frequency.target
  assert.ok(outside.slice(0, 5).every((g) => g > 0) && outside[5] === 0)
  say(one, null, 'cockpit')
  gains()
    .slice(0, 5)
    .forEach((g, i) => assert.ok(g > 0 && g < outside[i]))
  assert.ok(gains()[5] > 0 && dull.frequency.target < open)
  // Heard from where the chase view draws it, and in the middle from inside.
  say(contact({ x: 15 }))
  assert.ok(pan.pan.target > 0.2)
  say(contact({ x: 15 }), null, 'cockpit')
  assert.equal(pan.pan.target, 0)
  // Another flight builds nothing more.
  const n = sources.length
  sound.mix('menu')
  say(contact())
  say(contact())
  assert.equal(sources.length, n)
})

test('rules 2 is silent paused, at the menu and on the slope, and keeps nothing for later (#360)', async (t) => {
  const { sound, say, gains, shots } = await heli(t)
  const { opened } = sound.heli
  const flown = gains()
  for (const mode of ['pause', 'menu', 'mixer', 'count', 'range']) {
    sound.mix(mode, { count: 3 })
    assert.deepEqual(gains(), [0, 0, 0, 0, 0, 0], mode)
    assert.ok(
      opened.every(({ gain }) => gain.target === 0),
      mode,
    )
    say(contact({ power: 1, cloud: 0.6 }))
    assert.deepEqual(gains(), flown)
    assert.ok(opened.every(({ gain }) => gain.target === 1))
  }
  // Muted, or before the clock runs, a cue makes no nodes at all.
  const strike = { type: 'impact' }
  shots.length = 0
  sound.mute()
  say(contact(), strike)
  sound.mute()
  sound.ctx.state = 'suspended'
  say(contact(), strike)
  sound.ctx.state = 'running'
  assert.equal(shots.length, 0)
  say(contact(), strike)
  assert.ok(shots.length > 0)
})

test('tones follow Warning tones and contacts the effects level, and a strike ducks the rest for 0.5 s (#360)', async (t) => {
  const { sound, say, shots } = await heli(t)
  const bus = (audio) => {
    while (audio.output && audio !== sound.bus.effects && audio !== sound.bus.tones) audio = audio.output
    return audio
  }
  shots.length = 0
  say(contact({ terrainWarning: true }))
  assert.ok(shots.length && shots.every((s) => bus(s) === sound.bus.tones))
  sound.level('tones', 0)
  shots.length = 0
  say(contact({ terrainWarning: true }))
  assert.equal(shots.length, 0)
  const held = []
  for (const { gain } of [sound.heli.duck, sound.duck]) {
    const own = []
    held.push(own)
    gain.setTargetAtTime = (value, time) => own.push([value, time])
  }
  say(contact(), { type: 'impact' })
  assert.ok(shots.length && shots.every((s) => bus(s) === sound.bus.effects))
  for (const [[low, from], [back, to]] of held)
    assert.ok(low < 0.5 && back === 1 && Math.abs(to - from - 0.5) < 1e-9)
  sound.level('effects', 0)
  shots.length = 0
  say(contact(), { type: 'impact' })
  assert.equal(shots.length, 0)
})

test('rules 2 flies without Web Audio (#360)', (t) => {
  globalThis.window = {}
  t.after(() => delete globalThis.window)
  const sound = new Sound()
  hear(sound, contact(), { type: 'impact' }, { view: 'chase', camera: null, caption: null })
  assert.equal(sound.heli, undefined)
})
