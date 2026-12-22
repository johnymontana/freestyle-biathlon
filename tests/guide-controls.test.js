import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actions, keyName, defaultBindings, padNames } from '../src/controls.js'
import { moves } from '../src/freestyle.js'

// The player guide names every control the game binds (#325), checked against src/controls.js:
// each bindable action has a row in one of the guide's tables naming its default key, and a new
// action fails here until the guide has it. Each entry is the text a single table row must hold.
const guide = readFileSync(new URL('../docs/gameplay.md', import.meta.url), 'utf8')
const rows = guide.split('\n').filter((line) => line.startsWith('|'))
const trick = (type) => ['| ' + moves[type].name, '| ' + keyName(moves[type].key) + ' ']
const GUIDE = {
  left: ['Carve', 'A/D or left/right'],
  right: ['Carve', 'A/D or left/right'],
  tuck: ['Tuck / brake', 'W/S or up/down'],
  brake: ['Tuck / brake', 'W/S or up/down'],
  jump: ['Hop / load a ramp', 'Space'],
  boost: ['Boost', 'Hold Shift'],
  spin: trick('spin'),
  flip: trick('flip'),
  cork: trick('cork'),
  grab: trick('grab'),
  front: trick('front'),
  daffy: trick('daffy'),
  rodeo: trick('rodeo'),
  cross: trick('cross'),
  signature: ['Signature trick', 'T'],
  shoveLeft: ['Shove left / right', 'Comma / period'],
  shoveRight: ['Shove left / right', 'Comma / period'],
  pause: ['Pause', 'Escape or P'],
  replay: ['Instant replay', '| I '],
  look: ['Look back', 'Hold B'],
  map: ['Map', 'M or click the mini-map'],
  clickLeft: ['Click the sight', '`[` and `]`, or Z and C', 'D-pad ← / →'],
  clickRight: ['Click the sight', '`[` and `]`, or Z and C', 'D-pad ← / →'],
  load: ['Load a spare', '| R ', '| X '],
  leave: ['Leave the range', 'L or Enter', 'Hold B'],
}

test('every bindable action has a guide entry', () => {
  assert.deepEqual(actions.map((a) => a.id).sort(), Object.keys(GUIDE).sort())
})

test('the guide names each action with its default key in one table row', () => {
  for (const [id, parts] of Object.entries(GUIDE)) {
    const row = rows.find((line) => parts.every((p) => line.includes(p)))
    assert.ok(row, `no guide row for ${id} holding ${JSON.stringify(parts)}`)
  }
})

test("the guide's keys are the default bindings", () => {
  const { keys } = defaultBindings()
  // The letters and symbols each entry names are the action's own default keys.
  for (const a of actions) {
    const named = keys[a.id].map(keyName)
    const text = GUIDE[a.id].join(' ')
    const letters = named.filter((n) => /^[A-Z]$/.test(n))
    for (const n of letters) assert.ok(text.includes(n), `${a.id}: ${n} is not named`)
  }
  // The pad's tricks: the trick reference names each trick's button.
  for (const a of actions.filter((x) => moves[x.id] && x.button != null)) {
    const row = rows.find((line) => line.startsWith('| ' + moves[a.id].name))
    const pad = padNames[a.button].replace(
      /[↑↓←→]/,
      (d) => ({ '↑': 'up', '↓': 'down', '←': 'left', '→': 'right' })[d],
    )
    assert.ok(row.includes(pad), `${a.id}: ${pad} is not named`)
  }
})
