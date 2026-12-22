// Map key entries for the course map dialog (#287, #288): difficulty pins,
// districts, the scouting line's marks, the slope classes, the snow and the
// hazards. legend.js lists them after its own; swatches draw with the same
// functions and tokens as the map.
import { CLASSES } from './districts.js'
import { coursePin } from './layers/districts.js'
import { slopeLook } from './palette.js'
import { difficulty, districts, hazards, scoutLine, slope, snowBand, tint } from './style.js'
import { symbol } from './symbols.js'

const ground = tint(1600)
function patch(c, w, h, colour) {
  c.beginPath()
  c.roundRect(1, 1, w - 2, h - 2, 3)
  c.fillStyle = colour
  c.fill()
}
const across = (c, w, h) => {
  c.beginPath()
  c.moveTo(3, h / 2)
  c.lineTo(w - 3, h / 2)
}
const mode = { dot: 7.5, font: 11 }
const example = { easy: 1, intermediate: 2, advanced: 3, expert: 13 }
const LEVELS = { easy: 'Open', intermediate: 'Steep', advanced: 'Expert', expert: 'Double black' }

export const COURSE_SECTIONS = [{ id: 'scout', title: 'Slope and snow' }]

export const COURSE_ENTRIES = [
  // Difficulty pins: shape and colour.
  ...CLASSES.map((cls) => ({
    id: 'pin-' + cls,
    section: 'race',
    label: 'Course, ' + difficulty[cls].label.toLowerCase(),
    draw: (c, w, h) => {
      c.save()
      coursePin(c, w / 2, h / 2, { run: example[cls], level: LEVELS[cls] }, mode, false)
      c.restore()
    },
  })),
  {
    id: 'district-badge',
    section: 'race',
    label: 'Courses in a district',
    draw: (c, w, h) => {
      const { fill, edge, text } = districts.badge
      c.beginPath()
      c.roundRect(w / 2 - 9, h / 2 - 8, 18, 16, 8)
      c.fillStyle = fill
      c.fill()
      c.strokeStyle = edge
      c.lineWidth = 1.5
      c.stroke()
      c.fillStyle = text
      c.font = '700 11px Barlow'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('5', w / 2, h / 2 + 1)
    },
  },
  {
    id: 'district',
    section: 'race',
    label: 'Course district',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      const { colour, alpha, width } = districts.bracket
      c.globalAlpha = alpha
      c.strokeStyle = colour
      c.lineWidth = width
      c.beginPath()
      for (const [x, y, sx, sy] of [
        [4, 3, 1, 1],
        [w - 4, 3, -1, 1],
        [w - 4, h - 3, -1, -1],
        [4, h - 3, 1, -1],
      ]) {
        c.moveTo(x + sx * 6, y)
        c.lineTo(x, y)
        c.lineTo(x, y + sy * 5)
      }
      c.stroke()
      c.globalAlpha = 1
    },
  },
  // The scouting line's marks.
  ...['shortcut', 'air', 'safe'].map((type) => ({
    id: 'fork-' + type,
    section: 'race',
    label: { shortcut: 'Fork, shortcut', air: 'Fork, air', safe: 'Fork, safe' }[type],
    draw: (c, w, h) => {
      const look = scoutLine.forks[type]
      across(c, w - 12, h)
      c.strokeStyle = scoutLine.casing
      c.lineWidth = 4.5
      c.stroke()
      c.setLineDash(look.dash)
      c.lineCap = look.dash.length && look.dash[0] < 2 ? 'round' : 'butt'
      c.strokeStyle = look.colour
      c.lineWidth = 2.2
      c.stroke()
      c.setLineDash([])
      symbol(c, 'fork-' + type, w - 8, h / 2, 13)
    },
  })),
  { id: 'jump', section: 'race', label: 'Jump', draw: (c, w, h) => symbol(c, 'jump', w / 2, h / 2) },
  {
    id: 'distance-mark',
    section: 'race',
    label: 'Distance along the course',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      across(c, w, h)
      c.strokeStyle = scoutLine.casing
      c.lineWidth = 5
      c.stroke()
      c.strokeStyle = scoutLine.core
      c.lineWidth = 3
      c.stroke()
      c.beginPath()
      c.moveTo(w / 2, h / 2 - 6)
      c.lineTo(w / 2, h / 2 + 6)
      c.strokeStyle = scoutLine.casing
      c.lineWidth = 2
      c.stroke()
    },
  },
  // Slope classes, fall lines and hazards.
  ...slope.classes.map((cls, i) => ({
    id: 'slope-' + cls.from,
    section: 'scout',
    label: 'Slope ' + cls.label,
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      const look = slopeLook()
      c.globalAlpha = look.opacity
      patch(c, w, h, look.classes[i].colour)
      c.globalAlpha = 1
    },
  })),
  {
    id: 'fall-line',
    section: 'scout',
    label: 'Fall line',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      const { colour, alpha } = slope.arrows
      c.globalAlpha = alpha
      c.strokeStyle = colour
      c.fillStyle = colour
      c.lineWidth = 1.2
      c.beginPath()
      c.moveTo(w / 2 - 7, h / 2 - 4)
      c.lineTo(w / 2 + 5, h / 2 + 2)
      c.stroke()
      c.beginPath()
      c.moveTo(w / 2 + 8, h / 2 + 3.5)
      c.lineTo(w / 2 + 2, h / 2 + 4.5)
      c.lineTo(w / 2 + 5, h / 2 - 1.5)
      c.closePath()
      c.fill()
      c.globalAlpha = 1
    },
  },
  {
    id: 'hazard-cliff',
    section: 'scout',
    label: 'Cliff band near the line',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      c.beginPath()
      for (let x = 7; x < w - 4; x += 6) {
        c.moveTo(x, h / 2 - 4)
        c.lineTo(x, h / 2 + 4)
        c.moveTo(x, h / 2)
        c.lineTo(x + 3, h / 2)
      }
      c.lineCap = 'round'
      c.strokeStyle = hazards.halo
      c.lineWidth = 3.4
      c.stroke()
      c.strokeStyle = hazards.cliff
      c.lineWidth = 1.6
      c.stroke()
    },
  },
  {
    id: 'hazard-water',
    section: 'scout',
    label: 'Water near the line',
    draw: (c, w, h) => {
      patch(c, w, h, ground)
      c.beginPath()
      c.arc(w / 2, h / 2, 5, 0, 2 * Math.PI)
      c.setLineDash([2, 2])
      c.strokeStyle = hazards.water
      c.lineWidth = 1.4
      c.stroke()
      c.setLineDash([])
    },
  },
  // Snow along the corridor.
  ...[
    ['snow-ice', 'Ice', 'ice'],
    ['snow-moguls', 'Moguls', 'moguls'],
    ['snow-powder', 'Powder, deeper in darker blue', 'powder'],
    ['snow-well', 'Tree well', 'well'],
  ].map(([id, label, kind]) => ({
    id,
    section: 'scout',
    label,
    draw: (c, w, h) => {
      if (kind === 'powder') {
        snowBand.powder.forEach((colour, i) => {
          c.beginPath()
          c.rect(2 + (i * (w - 4)) / 4, 3, (w - 4) / 4, h - 6)
          c.fillStyle = colour
          c.fill()
        })
        return
      }
      patch(c, w, h, { ice: snowBand.ice, moguls: snowBand.moguls, well: snowBand.well }[kind])
      c.beginPath()
      if (kind === 'ice')
        for (let x = 4; x < w; x += 5) {
          c.moveTo(x - 2, h - 4)
          c.lineTo(x + 2, 4)
        }
      if (kind === 'ice') {
        c.strokeStyle = snowBand.iceHatch
        c.lineWidth = 1
        c.stroke()
      }
      if (kind === 'moguls') {
        for (let x = 6; x < w - 3; x += 6)
          for (const y of [h / 2 - 3, h / 2 + 3]) {
            c.moveTo(x + 1.2, y)
            c.arc(x, y, 1.2, 0, 2 * Math.PI)
          }
        c.fillStyle = snowBand.mogulDot
        c.fill()
      }
    },
  })),
]
