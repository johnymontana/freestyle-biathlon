// Check the same source bytes in the web cache and the standalone document.
// Vite's texture glob can expand successfully even if a region is missing.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { regions } from '../src/surface-regions.js'

export const required = [
  'geo/glacier.bin',
  'geo/trails.json',
  'models/skier.glb',
  'models/forest.glb',
  'models/wildlife.glb',
  'models/helicopter.glb',
  'audio/slope.mp3',
  'art/boughs.webp',
  'art/stands.webp',
  'surfaces/snow.webp',
  'surfaces/drift.webp',
  'surfaces/cliff.webp',
  'surfaces/slate.webp',
]
for (const region of Object.keys(regions)) {
  required.push('surfaces/' + region + '.webp', 'surfaces/' + region + '-light.webp')
}

// Vite compiles the JSON cue sheet into JS alongside the player.
export function checkFlightCues(code) {
  const cues = JSON.parse(readFileSync('src/assets/audio/slope.json', 'utf8'))
  for (const name of ['rotor', 'turbine']) {
    const pair = cues[name]
    assert.ok(pair?.length === 2 && code.includes(JSON.stringify(pair)), 'Missing flight cue: ' + name)
  }
}
