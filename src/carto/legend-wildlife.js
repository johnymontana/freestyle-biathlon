// Map key entries for wildlife (#296): the guides' range shading and flyby stretches, and the
// course map's sightings and goat cliffs. Swatches draw with the layers' tokens.
import { sightingSymbol } from './layers/sightings.js'
import { tint, wildlife } from './style.js'

const ground = tint(1600)
function patch(c, w, h, colour, alpha = 1) {
  c.beginPath()
  c.roundRect(1, 1, w - 2, h - 2, 3)
  c.globalAlpha = alpha
  c.fillStyle = colour
  c.fill()
  c.globalAlpha = 1
}
// Three steps side by side, weakest first.
const steps = (colour) => (c, w, h) => {
  patch(c, w, h, ground)
  const third = (w - 2) / 3
  wildlife.range.alpha.forEach((a, i) => {
    c.globalAlpha = a
    c.fillStyle = colour
    c.fillRect(1 + i * third, 1, third, h - 2)
  })
  c.globalAlpha = 1
}

export const WILDLIFE_SECTIONS = [{ id: 'wildlife', title: 'Wildlife' }]

export const WILDLIFE_ENTRIES = [
  {
    id: 'range-animal',
    section: 'wildlife',
    label: 'Range, where the game places the animal, from seldom to most often',
    draw: steps(wildlife.range.animal),
  },
  {
    id: 'range-tree',
    section: 'wildlife',
    label: "Range, the tree form's share of the forest, from some to most",
    draw: steps(wildlife.range.tree),
  },
  {
    id: 'flyby',
    section: 'wildlife',
    label: 'Eagle flyby, darker where this eagle flies more often',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      const f = wildlife.flyby
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(5, h / 2)
      c.lineTo(w - 5, h / 2)
      c.strokeStyle = f.casing
      c.lineWidth = f.width + 2
      c.stroke()
      c.strokeStyle = f.colour
      c.lineWidth = f.width
      c.stroke()
    },
  },
  {
    id: 'sighting',
    section: 'wildlife',
    label: 'Wildlife sighting, where you first saw a species',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      sightingSymbol(c, w / 2, h / 2)
    },
  },
  {
    id: 'goat-cliff',
    section: 'wildlife',
    label: 'Cliff a mountain goat may climb, named once you see one',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      const f = wildlife.cliff
      c.beginPath()
      c.roundRect(4, 4, w - 8, h - 8, (h - 8) / 2)
      c.setLineDash(f.dash)
      c.lineWidth = f.width
      c.strokeStyle = f.line
      c.stroke()
      c.setLineDash([])
    },
  },
]
