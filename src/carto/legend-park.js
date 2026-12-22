// Map key entries for the course map's park overlays: the life zones (#295)
// and the generalised bedrock (#298). legend.js lists them after the course
// entries; swatches draw with the same tokens as the layers.
import { BEDROCK_KEYS, FAMILIES } from './bedrock.js'
import { bedrockLook, zoneLook } from './palette.js'
import { ZONE_KEYS } from './layers/zones.js'
import { ice, tint, water, zones } from './style.js'
import { ZONES, ZONE_NAMES } from './zones.js'

const ground = tint(2000)
function patch(c, x, y, w, h, colour) {
  c.beginPath()
  c.roundRect(x, y, w, h, 3)
  c.fillStyle = colour
  c.fill()
}

export const PARK_SECTIONS = [
  { id: 'zones', title: 'Life zones' },
  { id: 'bedrock', title: 'Bedrock, generalised' },
]

// What grows in each zone: the trees canopy() and understory() plant there.
const GROWS = {
  cedar: 'western redcedar with lodgepole pine and western larch',
  montane: 'lodgepole pine, with western larch and some redcedar west of the Divide',
  subalpine: 'Engelmann spruce and subalpine fir',
  belt: 'whitebark pine and krummholz among low spruce and fir',
  alpine: 'sedge, rock and snow above the trees',
  ice: 'lakes, glaciers and permanent snow',
}

export const PARK_ENTRIES = [
  ...ZONES.map((zone, i) => ({
    id: ZONE_KEYS[i],
    section: 'zones',
    label: ZONE_NAMES[zone] + ', ' + GROWS[zone],
    draw: (c, w, h) => {
      if (zone === 'ice') {
        patch(c, 1, 1, w / 2 - 1, h - 2, water.fill)
        patch(c, w / 2, 1, w / 2 - 1, h - 2, ice.fill)
        return
      }
      patch(c, 1, 1, w - 2, h - 2, ground)
      const look = zoneLook()
      c.globalAlpha = look.opacity
      patch(c, 1, 1, w - 2, h - 2, look.colours[zone])
      c.globalAlpha = 1
      if (zone !== 'belt') return
      const { spacing, radius, colour, alpha } = zones.belt
      c.globalAlpha = alpha
      c.fillStyle = colour
      c.beginPath()
      for (let y = 4, row = 0; y < h - 2; y += spacing / 1.6, row++)
        for (let x = 4 + (row % 2) * (spacing / 2); x < w - 2; x += spacing) {
          c.moveTo(x + radius, y)
          c.arc(x, y, radius, 0, 2 * Math.PI)
        }
      c.fill()
      c.globalAlpha = 1
    },
  })),
  // The rock families: name and rock. docs/cartography/places.md has each one's line and age.
  ...FAMILIES.map((f, i) => ({
    id: BEDROCK_KEYS[i],
    section: 'bedrock',
    label: f.name + ', ' + f.rock,
    draw: (c, w, h) => {
      patch(c, 1, 1, w - 2, h - 2, ground)
      c.globalAlpha = bedrockLook().opacity
      patch(c, 1, 1, w - 2, h - 2, bedrockLook().colours[i])
      c.globalAlpha = 1
    },
  })),
]
