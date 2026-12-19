import * as T from 'three'

// Stand-in views for AI riders (#53): a coloured capsule with a name tag per rider, until #54
// draws them as skiers and #184 replaces the tags. Placement helpers come from the world, so
// rivals sit where the player would at the same race state.
const HIDE_BEYOND = 400

// In a range every rider stands on the same spot until #149 gives them lanes, so a rival there
// would sit on the player's camera.
export const onViewer = (r, viewer) =>
  Math.abs(r.d - viewer.d) < 4 && Math.abs(r.lateral - lateral(viewer)) < 1.5

// A replayed state has no lateral getter; a live race and a replayed rival do.
const lateral = (r) => r.lateral ?? r.x + (r.line?.offset(r.d) ?? 0)

function nameTag(name, colour) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const c = canvas.getContext('2d')
  c.fillStyle = 'rgba(8, 16, 28, 0.72)'
  c.beginPath()
  c.roundRect(4, 8, 248, 48, 14)
  c.fill()
  c.fillStyle = colour
  c.fillRect(16, 22, 8, 20)
  c.fillStyle = '#ffffff'
  c.font = '600 28px "Barlow Condensed", sans-serif'
  c.textBaseline = 'middle'
  c.fillText(name, 34, 33, 210)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  // A fixed size on screen, so the tag reads at 100 m and does not fill the view up close.
  const tag = new T.Sprite(
    new T.SpriteMaterial({ map, depthWrite: false, transparent: true, sizeAttenuation: false }),
  )
  tag.scale.set(0.12, 0.03, 1)
  tag.position.y = 2.35
  return tag
}

// riders: heat riders with persona.colour. place(group, race) positions a group at a race state.
export function rivalMarkers(parent, riders, place) {
  const body = new T.CapsuleGeometry(0.34, 1.1, 4, 10)
  const views = riders.map((rider) => {
    const g = new T.Group()
    const mesh = new T.Mesh(body, new T.MeshStandardMaterial({ color: rider.persona.colour, roughness: 0.6 }))
    mesh.position.y = 0.9
    // A stand-in casts no shadow (#54: rivals cast shadows only as skiers, within 40 m).
    g.add(mesh, nameTag(rider.name, rider.persona.colour))
    parent.add(g)
    return { rider, g, mesh }
  })
  return {
    views,
    // Places every marker from its rider's live race, or from races[i] in replay, where a
    // missing state hides the rider; hides riders far from the viewer. body says whether a
    // rider's capsule shows; its name tag shows either way.
    update(viewer, races = null, body = () => true) {
      views.forEach(({ rider, g, mesh }, i) => {
        const r = races ? races[i] : rider.race
        g.visible = !!r && Math.abs(r.d - viewer.d) <= HIDE_BEYOND && !onViewer(r, viewer)
        if (!g.visible) return
        place(g, r)
        mesh.visible = body(rider)
      })
    },
    dispose() {
      for (const { g } of views) {
        g.removeFromParent()
        g.traverse((m) => {
          if (m.material?.map) m.material.map.dispose()
          m.material?.dispose()
        })
      }
      body.dispose()
    },
  }
}
