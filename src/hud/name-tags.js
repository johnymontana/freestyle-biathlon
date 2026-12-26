import * as T from 'three'
import { ordinal } from '../rivals/standings.js'
import { crewColour, tagScale } from './field.js'

// The name tag above a rival (#184): the crew colour, the rider's place and name, and a word
// when the rider is down, so neither place nor state rests on colour alone. One sprite per
// rider, the same draw the #53 tag cost; the canvas is redrawn only when what it says changes.
// The top third of the canvas is kept clear for the tell icon from #209 (see tell()).

const W = 256
const H = 96
// The tell slot: a 32 px square centred above the tag body.
const TELL = 32
// The tag's height on screen at full size, as a fraction of the view height (sizeAttenuation
// off), and its height above the rider's root in metres.
const SIZE = 0.045
const LIFT = 2.05

function paint(c, { name, colour, place, down, tell }) {
  c.clearRect(0, 0, W, H)
  if (tell) {
    c.font = '600 26px "Barlow Condensed", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = 'rgba(8, 16, 28, 0.72)'
    c.beginPath()
    c.arc(W / 2, TELL / 2, TELL / 2 - 1, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#ffffff'
    c.fillText(tell, W / 2, TELL / 2 + 1)
  }
  const y = TELL
  c.fillStyle = 'rgba(8, 16, 28, 0.72)'
  c.beginPath()
  c.roundRect(4, y + 6, W - 8, H - TELL - 12, 14)
  c.fill()
  c.fillStyle = colour
  c.fillRect(14, y + 16, 8, H - TELL - 32)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  let x = 32
  if (place) {
    const text = ordinal(place)
    c.font = '700 30px "Barlow Condensed", sans-serif'
    c.fillStyle = '#ffffff'
    c.fillText(text, x, y + 33)
    x += c.measureText(text).width + 10
  }
  c.font = '600 26px "Barlow Condensed", sans-serif'
  c.fillStyle = down ? '#ffd166' : 'rgba(255, 255, 255, 0.92)'
  c.fillText(down ? name + ' · down' : name, x, y + 33, W - x - 16)
}

// One tag. draw(place, down) repaints when either changes; tell(glyph) fills or clears the slot.
export function nameTag(rider) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map, depthWrite: false, transparent: true, sizeAttenuation: false }),
  )
  sprite.name = 'Tag ' + rider.id
  // Anchor at the bottom centre, so a larger tag grows upward from the head.
  sprite.center.set(0.5, 0)
  sprite.position.y = LIFT
  sprite.renderOrder = 2
  const state = {
    name: rider.name,
    colour: crewColour(rider.persona),
    place: null,
    down: false,
    tell: null,
  }
  let drawn = ''
  const repaint = () => {
    const key = state.place + '|' + state.down + '|' + state.tell
    if (key === drawn) return
    drawn = key
    paint(c, state)
    map.needsUpdate = true
  }
  return {
    sprite,
    // scale: from tagScale, 0 hides the tag.
    update(scale, place, down) {
      sprite.visible = scale > 0
      if (!sprite.visible) return
      sprite.scale.set(SIZE * scale * (W / H), SIZE * scale, 1)
      state.place = place
      state.down = !!down
      repaint()
    },
    // The tell icon slot (#209): a short glyph above the tag, or null to clear it.
    tell(glyph) {
      state.tell = glyph || null
      repaint()
    },
    dispose() {
      sprite.removeFromParent()
      map.dispose()
      sprite.material.dispose()
    },
  }
}

// Tags for a field of riders, each a child of the group that stands at its rider. update() is
// given the camera, each rider's state (or null) and place, and whether the player is in the
// range sight.
export function nameTags(riders, groups) {
  const tags = riders.map((rider, i) => {
    const tag = nameTag(rider)
    groups[i].add(tag.sprite)
    return tag
  })
  return {
    tags,
    update(camera, states, places, ranging) {
      tags.forEach((tag, i) => {
        const g = groups[i]
        const r = states[i]
        // The groups sit in the race group, which stays at the origin.
        const distance = g.visible && r && !r.far ? g.position.distanceTo(camera.position) : Infinity
        tag.update(tagScale(distance, ranging), places[i] ?? null, r?.down)
      })
    },
    tell(i, glyph) {
      tags[i]?.tell(glyph)
    },
    dispose() {
      for (const tag of tags) tag.dispose()
    },
  }
}
