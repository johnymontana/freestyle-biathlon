// Which token set the map's colour classes use (#300): the standard ones, or the colour-safe
// set in style.js that tests/carto-palette.test.js checks under simulated protanopia and
// deuteranopia. Layers and legends ask here as they draw; caches of drawn tints key on
// paletteKey().
import { bedrock, bedrockColourSafe, slope, slopeColourSafe, zones, zonesColourSafe } from './style.js'

let safe = false
export const setColourSafe = (on) => {
  safe = !!on
}
export const paletteKey = () => (safe ? 'safe' : 'standard')
export const slopeLook = () => (safe ? slopeColourSafe : slope)
export const zoneLook = () => (safe ? zonesColourSafe : zones)
export const bedrockLook = () => (safe ? bedrockColourSafe : bedrock)
