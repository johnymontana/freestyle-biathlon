// The map key (#286): one entry per symbol, line or tint a layer can draw,
// grouped in sections, each with a text name and a swatch drawn by the same
// symbol functions and style tokens as the map. compose() reports which
// entries a frame drew (keys.js); legendFor() turns them into the sections a
// surface shows, so the key lists only what is on the map at this band.
//
// No DOM here: src/atlas.js builds the key's markup and gives each swatch a
// canvas context, sized in CSS pixels.
import { arrow, dot, stroke } from './draw.js'
import { TAWS } from './heights.js'
import { KINDS } from './layers/facilities.js'
import { seaArrow } from './layers/divide.js'
import { pinBody, pinCheck } from './layers/pins.js'
import { roadWidth, shield } from './layers/roads.js'
import { TRAIL_DASH } from './layers/trails.js'
import { padSize, symbol } from './symbols.js'
import {
  borders,
  boundaryBand,
  contour,
  contours,
  divides,
  flight,
  forest,
  glaciers,
  ground,
  human,
  ice,
  iceTint,
  key,
  lakes,
  legacy,
  mix,
  multiply,
  roads,
  rock,
  sheet,
  streams,
  tint,
  weights,
} from './style.js'
import { font } from './text.js'
import { paletteKey } from './palette.js'
import { contourLines } from './layers/contours.js'
import { height, heightName, heightNumber, usUnits } from './units.js'
import { COURSE_ENTRIES, COURSE_SECTIONS } from './legend-course.js'
import { PARK_ENTRIES, PARK_SECTIONS } from './legend-park.js'
import { WILDLIFE_ENTRIES, WILDLIFE_SECTIONS } from './legend-wildlife.js'

export const SECTIONS = [
  { id: 'race', title: 'Race' },
  ...COURSE_SECTIONS,
  ...PARK_SECTIONS,
  ...WILDLIFE_SECTIONS,
  { id: 'flight', title: 'Flight' },
  { id: 'ground', title: 'Ground' },
  { id: 'water', title: 'Water and ice' },
  { id: 'roads', title: 'Roads and trails' },
  { id: 'borders', title: 'Borders and divides' },
  { id: 'places', title: 'Places' },
]

// Swatch helpers, in CSS pixels of a w by h box.
const wave = (c, w, h, lift = 0) => {
  c.beginPath()
  c.moveTo(3, h * 0.68 + lift)
  c.bezierCurveTo(w * 0.35, h * 0.1 + lift, w * 0.6, h * 0.95 + lift, w - 3, h * 0.32 + lift)
}
const across = (c, w, h, y = h / 2) => {
  c.beginPath()
  c.moveTo(2, y)
  c.lineTo(w - 2, y)
}
function patch(c, w, h, colour, inset = 1) {
  c.beginPath()
  c.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, 3)
  c.fillStyle = colour
  c.fill()
}
const ground1 = tint(1600)
// The swatch's lettering face.
const small = { family: 'Barlow, sans-serif', style: 'normal', weight: 700, size: 11 }

const centre = (draw) => (c, w, h) => draw(c, w / 2, h / 2)
const symbolSwatch = (id, size) => centre((c, x, y) => symbol(c, id, x, y, size))
const raceLine =
  (colour, width, casing = legacy.ink) =>
  (c, w, h) => {
    wave(c, w, h)
    stroke(c, casing, width + 3)
    stroke(c, colour, width)
  }
// A line on a strip of ground, so light lines read as they do on the map.
const onGround = (draw) => (c, w, h, band) => {
  patch(c, w, h, ground1)
  draw(c, w, h, band)
}
const roadSwatch = (cls, shut = false) =>
  onGround((c, w, h, band) => {
    const width = roadWidth(cls, band) || roadWidth(cls, 'course')
    across(c, w, h)
    c.lineCap = 'butt'
    c.strokeStyle = shut ? roads.closed.casing : roads.casing
    c.lineWidth = width + 2 * roads.casingWidth
    c.setLineDash(shut ? roads.closed.dash : [])
    c.stroke()
    c.setLineDash([])
    c.strokeStyle = shut ? roads.closed.fill : roads.fill[cls]
    c.lineWidth = width
    c.stroke()
  })
const borderSwatch = (cls) =>
  onGround((c, w, h) => {
    const s = borders[cls]
    across(c, w, h)
    c.lineCap = 'butt'
    if (s.band) {
      c.strokeStyle = s.band
      c.lineWidth = 5
      c.stroke()
    }
    c.strokeStyle = borders.halo
    c.lineWidth = s.width + 2
    c.stroke()
    c.strokeStyle = s.colour
    c.lineWidth = s.width
    c.setLineDash(s.dash)
    c.stroke()
    c.setLineDash([])
  })
const divideSwatch = (cls) =>
  onGround((c, w, h, band) => {
    const width = weights[band].boundary * divides[cls].scale
    across(c, w, h)
    c.lineCap = 'butt'
    c.strokeStyle = divides.halo
    c.lineWidth = width + 2
    c.stroke()
    c.strokeStyle = divides[cls].colour
    c.lineWidth = width
    c.setLineDash(divides[cls].dash)
    c.stroke()
    c.setLineDash([])
  })
const lines = (band) => contourLines(band) ?? contourLines('course')
const contourSwatch = (kind) =>
  onGround((c, w, h, band) => {
    const weight = weights[band].contour
    c.globalAlpha = contours.opacity[kind]
    c.strokeStyle = contour.ground
    c.lineWidth = Math.max(0.6, kind === 'index' ? weight.index : weight.minor)
    c.setLineDash(kind === 'helper' ? contours.dash : [])
    for (const lift of kind === 'index' ? [0] : [-3.5, 3.5]) {
      wave(c, w, h, lift)
      c.stroke()
    }
    c.setLineDash([])
    c.globalAlpha = 1
  })
const rockTone = (band) => {
  const g = tint(2200)
  return mix(g, multiply(g, rock.fill), ground.rock.tone[band] ?? ground.rock.tone.course)
}
const padSwatch = (id) => symbolSwatch(id, padSize(8))
function tawsSwatch(c, w, h, kind) {
  patch(c, w, h, tint(1800))
  c.globalAlpha = flight.taws.alpha[kind]
  patch(c, w, h, flight.taws[kind])
  c.globalAlpha = 1
}
function turnPoint(c, x, y) {
  c.beginPath()
  c.arc(x, y, 3.6, 0, 2 * Math.PI)
  c.fillStyle = legacy.ink
  c.fill()
  stroke(c, legacy.acid, 1.6)
}
const pinMode = { dot: 8, font: 11, radius: 9, check: 9 }
const pin = (done) => (c, w, h) => {
  c.textAlign = 'center'
  pinBody(c, w / 2, h / 2, '01', pinMode, false, true)
  if (done) pinCheck(c, w / 2, h / 2 + 1, pinMode)
}

// Every entry the map can show, in the order the key lists them. A label may
// depend on the band.
export const ENTRIES = [
  // Race.
  { id: 'race-line', section: 'race', label: 'Race line', draw: raceLine(legacy.acid, 4) },
  { id: 'preview-line', section: 'race', label: 'Course preview', draw: raceLine(legacy.track, 4) },
  { id: 'ski-course', section: 'race', label: 'Course, skied part', draw: raceLine(legacy.skiCourse, 4) },
  { id: 'course', section: 'race', label: 'Other courses', draw: raceLine(legacy.course, 2) },
  { id: 'start', section: 'race', label: 'Start', draw: symbolSwatch('start') },
  { id: 'finish', section: 'race', label: 'Finish', draw: symbolSwatch('finish') },
  { id: 'range', section: 'race', label: 'Shooting range', draw: symbolSwatch('range') },
  {
    id: 'fork',
    section: 'race',
    label: 'Off-piste fork',
    draw: raceLine(legacy.fork, 2.6, legacy.forkCasing),
  },
  {
    id: 'tree-well',
    section: 'race',
    label: 'Tree well',
    draw: onGround(
      centre((c, x, y) => {
        dot(c, x, y, 5.5, legacy.tree, legacy.treeEdge, 1)
        dot(c, x, y, 1.6, legacy.trunk, legacy.trunkEdge, 1)
      }),
    ),
  },
  { id: 'trail-profile', section: 'race', label: 'Trail profile', draw: raceLine(legacy.explored, 3.5) },
  { id: 'pin', section: 'race', label: 'Course number', draw: pin(false) },
  { id: 'pin-done', section: 'race', label: 'Course completed', draw: pin(true) },
  {
    id: 'here',
    section: 'race',
    label: 'You',
    draw: centre((c, x, y) => dot(c, x, y, 5.5, legacy.here, legacy.white, 2.5)),
  },
  {
    id: 'rival',
    section: 'race',
    label: 'Rival',
    draw: centre((c, x, y) => dot(c, x, y, 5.5, legacy.course, legacy.skiRival, 2)),
  },
  // Flight.
  {
    id: 'aircraft',
    section: 'flight',
    label: 'Helicopter, nose',
    draw: centre((c, x, y) => arrow(c, x, y, Math.PI / 2, legacy.heading, 8)),
  },
  {
    id: 'track',
    section: 'flight',
    label: 'Track over the ground',
    draw: (c, w, h) => {
      across(c, w - 6, h)
      stroke(c, legacy.ink, 4)
      stroke(c, legacy.track, 2)
      arrow(c, w - 8, h / 2, Math.PI / 2, legacy.track, 6)
    },
  },
  { id: 'planned', section: 'flight', label: 'Autopilot route', draw: raceLine(legacy.acid, 2.5) },
  { id: 'pad-target', section: 'flight', label: 'Destination pad', draw: padSwatch('pad-target') },
  { id: 'pad-drop', section: 'flight', label: 'Drop pad, ski start', draw: padSwatch('pad-drop') },
  { id: 'pad-pickup', section: 'flight', label: 'Pickup pad', draw: padSwatch('pad-pickup') },
  { id: 'pad-base', section: 'flight', label: 'Helicopter base', draw: padSwatch('pad-base') },
  // Flight maps (#291, #292, #293).
  {
    id: 'taws-red',
    section: 'flight',
    label: 'Ground at or above the helicopter',
    draw: (c, w, h) => tawsSwatch(c, w, h, 'red'),
  },
  {
    id: 'taws-amber',
    section: 'flight',
    label: () => 'Ground within ' + height(TAWS.caution) + ' below',
    draw: (c, w, h) => tawsSwatch(c, w, h, 'amber'),
  },
  {
    id: 'height-steps',
    section: 'flight',
    label: () => 'Height steps, ' + flight.steps.limits.map(heightNumber).join(', ') + ' ' + heightName(),
    wide: true,
    draw(c, w, h) {
      const n = flight.steps.colours.length
      for (const [i, colour] of flight.steps.colours.entries()) {
        c.fillStyle = colour
        c.fillRect(1 + ((w - 2) * i) / n, 1, (w - 2) / n + 0.5, h * 0.55)
      }
      c.strokeStyle = key.rule
      c.lineWidth = 1
      c.strokeRect(1, 1, w - 2, h * 0.55)
    },
  },
  {
    id: 'mef',
    section: 'flight',
    label: () => 'Highest ground in its grid square, in hundreds of ' + (usUnits() ? 'feet' : 'metres'),
    draw: centre((c, x, y) => {
      patch(c, x * 2, y * 2, ground1)
      c.fillStyle = flight.mef.colour
      c.textBaseline = 'middle'
      c.textAlign = 'right'
      c.font = font(flight.mef, 17)
      c.fillText('2', x + 1, y + 1)
      c.textAlign = 'left'
      c.font = font(flight.mef, 11)
      c.fillText('7', x + 2, y - 3)
    }),
  },
  {
    id: 'range-ring',
    section: 'flight',
    label: 'Range ring',
    draw: (c, w, h) => {
      c.beginPath()
      c.arc(w / 2, h + 10, 22, Math.PI * 1.15, Math.PI * 1.85)
      stroke(c, flight.ring, 1, [3, 3])
    },
  },
  { id: 'turn-point', section: 'flight', label: 'Route turn point', draw: centre(turnPoint) },
  {
    id: 'bearing-line',
    section: 'flight',
    label: 'Bearing to the destination',
    draw: (c, w, h) => {
      across(c, w, h)
      stroke(c, legacy.ink, 3.5, [7, 5])
      stroke(c, legacy.acid, 1.6, [7, 5])
    },
  },
  {
    id: 'approach-line',
    section: 'flight',
    label: 'Approach heading',
    draw: (c, w, h) => {
      across(c, w, h)
      stroke(c, legacy.ink, 3.6)
      stroke(c, legacy.acid, 1.8, [5, 3])
    },
  },
  {
    id: 'spot-height',
    section: 'flight',
    label: () => 'Highest ground in view, ' + heightName(),
    draw: centre((c, x, y) => {
      c.beginPath()
      c.arc(x, y + 4, 2.2, 0, 2 * Math.PI)
      c.fillStyle = flight.spot.colour
      c.fill()
      c.font = font(flight.spot, 11)
      c.textAlign = 'center'
      c.fillText(heightNumber(2641), x, y - 4)
    }),
  },
  {
    id: 'ruler',
    section: 'flight',
    label: 'Bearing and distance ruler',
    draw: (c, w, h) => {
      across(c, w, h)
      stroke(c, legacy.ink, 4.5)
      stroke(c, flight.ruler, 2)
    },
  },
  // Ground.
  {
    id: 'height',
    section: 'ground',
    label: () => 'Height, ' + heightNumber(key.ramp[0]) + ' to ' + height(key.ramp[1]),
    wide: true,
    draw(c, w, h) {
      const [lo, hi] = key.ramp
      const bar = h * 0.5
      const g = c.createLinearGradient(1, 0, w - 1, 0)
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, tint(lo + ((hi - lo) * i) / 8))
      c.beginPath()
      c.roundRect(1, 1, w - 2, bar, 3)
      c.fillStyle = g
      c.fill()
      c.strokeStyle = key.rule
      c.lineWidth = 1
      c.stroke()
      c.fillStyle = key.soft
      c.font = font(small)
      c.textBaseline = 'bottom'
      for (const [m, align, x] of [
        [lo, 'left', 1],
        [(lo + hi) / 2, 'center', w / 2],
        [hi, 'right', w - 1],
      ]) {
        c.textAlign = align
        c.fillText(m === hi ? height(m) : heightNumber(m), x, h)
      }
    },
  },
  {
    id: 'forest',
    section: 'ground',
    label: 'Forest',
    draw(c, w, h, band) {
      const fill = multiply(ground1, forest.multiply)
      patch(c, w, h, fill)
      if (ground.forest.crowns[band]) {
        c.fillStyle = forest.crown
        c.globalAlpha = ground.forest.crownAmount
        for (const [x, y, r] of [
          [0.25, 0.35, 4],
          [0.6, 0.6, 5],
          [0.85, 0.3, 3],
        ]) {
          c.beginPath()
          c.arc(x * w, y * h, r, 0, 2 * Math.PI)
          c.fill()
        }
        c.globalAlpha = 1
      }
    },
  },
  {
    id: 'krummholz',
    section: 'ground',
    label: 'Krummholz, above the trees',
    draw(c, w, h) {
      patch(c, w, h, tint(2200))
      const k = ground.forest.krummholz
      c.fillStyle = forest.krummholz
      c.globalAlpha = k.alpha
      for (let i = 0; i < 9; i++) {
        c.beginPath()
        c.arc(4 + ((i * 7.3) % (w - 8)), 4 + ((i * 5.1) % (h - 8)), k.radius * 1.4, 0, 2 * Math.PI)
        c.fill()
      }
      c.globalAlpha = 1
    },
  },
  {
    id: 'rock',
    section: 'ground',
    label: 'Rock and cliffs',
    draw: (c, w, h, band) => patch(c, w, h, rockTone(band)),
  },
  {
    id: 'rock-steep',
    section: 'ground',
    label: 'Steep rock and scree',
    draw(c, w, h, band) {
      patch(c, w, h, rockTone(band))
      const s = ground.rock.hachure
      c.strokeStyle = rock.line
      c.lineWidth = s.width
      c.globalAlpha = s.shadow
      c.beginPath()
      for (let x = 4; x < w - 2; x += s.spacing) {
        const y = 3 + ((x * 3.7) % 4)
        c.moveTo(x, y)
        c.lineTo(x + 1, y + s.length * 1.6)
      }
      c.stroke()
      c.globalAlpha = 1
    },
  },
  {
    id: 'snow',
    section: 'ground',
    label: 'Perennial snow',
    draw: (c, w, h) => patch(c, w, h, mix(tint(2400), ice.fill, iceTint)),
  },
  {
    id: 'contour',
    section: 'ground',
    label: (band) => 'Contour, every ' + lines(band).minor + ' ' + heightName(),
    draw: contourSwatch('minor'),
  },
  {
    id: 'contour-index',
    section: 'ground',
    label: (band) => 'Index contour, every ' + lines(band).index + ' ' + heightName(),
    draw: contourSwatch('index'),
  },
  {
    id: 'contour-helper',
    section: 'ground',
    label: (band) =>
      'Helper contour, ' +
      (lines(band).helper || contourLines('detail').helper) +
      ' ' +
      heightName() +
      ', on gentle ground',
    draw: contourSwatch('helper'),
  },
  // Water and ice.
  {
    id: 'lake',
    section: 'water',
    label: 'Lake, frozen',
    draw(c, w, h, band) {
      const s = lakes.widths[band]
      patch(c, w, h, ground1, 0)
      c.beginPath()
      c.ellipse(w / 2, h / 2, w / 2 - 3, h / 2 - 3, 0, 0, 2 * Math.PI)
      if (s.rim) {
        c.strokeStyle = lakes.rim
        c.lineWidth = s.shore + 2 * s.rim
        c.stroke()
      }
      c.fillStyle = lakes.centre
      c.fill()
      if (s.edge) {
        c.save()
        c.clip()
        c.strokeStyle = lakes.edge
        c.lineWidth = 2 * s.edge
        c.stroke()
        c.restore()
      }
      c.strokeStyle = lakes.shore
      c.lineWidth = Math.max(s.shore, 0.6)
      c.stroke()
    },
  },
  {
    id: 'stream',
    section: 'water',
    label: 'Stream or river',
    draw: onGround((c, w, h, band) => {
      wave(c, w, h)
      c.strokeStyle = streams.colour
      c.lineWidth = streams.byOrder[3] * streams.scale[band]
      c.lineCap = 'round'
      c.stroke()
    }),
  },
  { id: 'fall', section: 'water', label: 'Waterfall', draw: onGround(symbolSwatch('fall')) },
  {
    id: 'glacier',
    section: 'water',
    label: 'Glacier ice, 2015',
    draw(c, w, h, band) {
      patch(c, w, h, ground1, 0)
      c.beginPath()
      c.roundRect(4, 3, w - 8, h - 6, 6)
      c.globalAlpha = glaciers.alpha
      c.fillStyle = glaciers.fill
      c.fill()
      c.globalAlpha = 1
      c.strokeStyle = glaciers.edge
      c.lineWidth = glaciers.edgeWidth[band]
      c.stroke()
    },
  },
  {
    id: 'glacier-1966',
    section: 'water',
    label: 'Glacier margin, 1966',
    draw(c, w, h, band) {
      patch(c, w, h, ground1, 0)
      c.beginPath()
      c.roundRect(10, 6, w - 14, h - 10, 4)
      c.globalAlpha = glaciers.alpha
      c.fillStyle = glaciers.fill
      c.fill()
      c.globalAlpha = 1
      c.strokeStyle = glaciers.edge
      c.lineWidth = glaciers.edgeWidth[band]
      c.stroke()
      c.beginPath()
      c.roundRect(3, 2.5, w - 6, h - 5, 6)
      c.strokeStyle = glaciers.margin
      c.lineWidth = glaciers.marginWidth
      c.setLineDash(glaciers.marginDash)
      c.stroke()
      c.setLineDash([])
    },
  },
  {
    id: 'drainage',
    section: 'water',
    label: 'Drains to, from Triple Divide Peak',
    draw: onGround((c, w, h) => seaArrow(c, 3, h / 2, 0, 0, w - 6)),
  },
  // Roads and trails.
  { id: 'road-highway', section: 'roads', label: 'Highway', draw: roadSwatch('highway') },
  { id: 'road-main', section: 'roads', label: 'Park road', draw: roadSwatch('main') },
  { id: 'road-minor', section: 'roads', label: 'Gravel road', draw: roadSwatch('minor') },
  {
    id: 'road-closed',
    section: 'roads',
    label: 'Closed by snow in winter',
    draw: roadSwatch('main', true),
  },
  {
    id: 'shield',
    section: 'roads',
    label: 'Route number',
    draw: centre((c, x, y) => {
      const t = roads.shield.type
      shield(c, { boxes: [{ l: x - 11, t: y - 7, r: x + 11, b: y + 7 }] })
      c.fillStyle = t.colour
      c.font = font(t, 10)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('US 2', x, y + 0.5)
    }),
  },
  {
    id: 'trail',
    section: 'roads',
    label: 'NPS trail',
    draw: onGround((c, w, h, band) => {
      across(c, w, h)
      stroke(c, human.trail, weights[band].trail || 1, TRAIL_DASH)
    }),
  },
  // Borders and divides.
  {
    id: 'boundary',
    section: 'borders',
    label: 'Glacier National Park',
    draw(c, w, h, band) {
      patch(c, w, h, ground1, 0)
      c.fillStyle = boundaryBand.colour
      c.fillRect(0, h / 2, w, boundaryBand.width)
      across(c, w, h)
      stroke(c, human.boundary, weights[band].boundary * boundaryBand.line)
    },
  },
  {
    id: 'outside',
    section: 'borders',
    label: 'Outside the park',
    draw(c, w, h) {
      patch(c, w, h, ground1, 0)
      c.fillStyle = sheet.outside
      c.fillRect(w / 2, 0, w / 2, h)
    },
  },
  {
    id: 'border-international',
    section: 'borders',
    label: 'Canada – US border',
    draw: borderSwatch('international'),
  },
  {
    id: 'border-park',
    section: 'borders',
    label: 'Waterton Lakes National Park',
    draw: borderSwatch('park'),
  },
  {
    id: 'border-reservation',
    section: 'borders',
    label: 'Blackfeet Indian Reservation',
    draw: borderSwatch('reservation'),
  },
  {
    id: 'border-forest',
    section: 'borders',
    label: 'Flathead National Forest',
    draw: borderSwatch('forest'),
  },
  {
    id: 'divide-continental',
    section: 'borders',
    label: 'Continental Divide',
    draw: divideSwatch('continental'),
  },
  { id: 'divide-hudson', section: 'borders', label: 'Hudson Bay Divide', draw: divideSwatch('hudson') },
  {
    id: 'triple-divide',
    section: 'borders',
    label: 'Triple Divide Peak',
    draw: onGround(symbolSwatch('triple-divide', 15)),
  },
  {
    id: 'grid',
    section: 'borders',
    label: 'UTM grid',
    draw(c, w, h) {
      patch(c, w, h, ground1, 0)
      c.beginPath()
      c.moveTo(w / 2, 0)
      c.lineTo(w / 2, h)
      c.moveTo(0, h / 2)
      c.lineTo(w, h / 2)
      stroke(c, sheet.grid, 1)
    },
  },
  // Places.
  { id: 'peak', section: 'places', label: 'Summit', draw: symbolSwatch('peak') },
  { id: 'pass', section: 'places', label: 'Pass', draw: symbolSwatch('pass') },
  ...KINDS.map((kind) => ({
    id: kind,
    section: 'places',
    label: {
      'visitor-centre': 'Visitor centre',
      lodge: 'Lodge',
      chalet: 'Backcountry chalet',
      'ranger-station': 'Ranger station',
      headquarters: 'Park headquarters',
      entrance: 'Park entrance',
      store: 'Store',
    }[kind],
    draw: symbolSwatch(kind),
  })),
  { id: 'place', section: 'places', label: 'Place or facility', draw: symbolSwatch('place') },
  // The course map dialog's entries (#287, #288).
  ...COURSE_ENTRIES,
  // The course map's life zones and bedrock (#295, #298).
  ...PARK_ENTRIES,
  // Wildlife: the guides' ranges and the course map's sightings (#296).
  ...WILDLIFE_ENTRIES,
]

export const ENTRY = new Map(ENTRIES.map((e) => [e.id, e]))

export const entryLabel = (entry, band) =>
  typeof entry.label === 'function' ? entry.label(band) : entry.label

// The key's sections for the entries a frame drew at a band: [{ id, title,
// entries: [{ id, label, wide, draw }] }], sections and entries in key order.
// `lines` is the band whose contours were drawn, when the painter used another's (#301).
export function legendFor(keys, band, lines = band) {
  const shown = ENTRIES.filter((e) => keys.has(e.id))
  return SECTIONS.map((s) => ({
    ...s,
    entries: shown
      .filter((e) => e.section === s.id)
      .map((e) => ({
        id: e.id,
        label: entryLabel(e, e.id.startsWith('contour') ? lines : band),
        wide: !!e.wide,
        draw: e.draw,
      })),
  })).filter((s) => s.entries.length)
}

// A string that changes when the key would: compare before rebuilding it.
export const legendSignature = (keys, band, lines = band) =>
  band +
  lines +
  heightName() +
  paletteKey() +
  ':' +
  ENTRIES.filter((e) => keys.has(e.id))
    .map((e) => e.id)
    .join(',')
