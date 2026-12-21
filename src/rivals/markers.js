import * as T from 'three'
import { lateralOf } from '../race.js'
import { nameTags } from '../hud/name-tags.js'

// Stand-in views for AI riders (#53): a coloured capsule per rider, drawn where #54 does not
// pose a skier, and the name tag from #184 above every rider. Placement helpers come from the world, so
// rivals sit where the player would at the same race state.
const HIDE_BEYOND = 400

// A rival right on the viewer would sit on the player's camera. Replayed states carry no
// lateral getter, so both sides use lateralOf.
// Riders on the podium (#186) stand close beside the player and are always drawn.
export const onViewer = (r, viewer) =>
  !r.podium && Math.abs(r.d - viewer.d) < 4 && Math.abs(lateralOf(r) - lateralOf(viewer)) < 1.5

// riders: heat riders with persona.colour. place(group, race) positions a group at a race state.
export function rivalMarkers(parent, riders, place) {
  const body = new T.CapsuleGeometry(0.34, 1.1, 4, 10)
  const views = riders.map((rider) => {
    const g = new T.Group()
    const mesh = new T.Mesh(body, new T.MeshStandardMaterial({ color: rider.persona.colour, roughness: 0.6 }))
    mesh.position.y = 0.9
    // A stand-in casts no shadow (#54: rivals cast shadows only as skiers, within 40 m).
    g.add(mesh)
    parent.add(g)
    return { rider, g, mesh }
  })
  const tags = nameTags(
    riders,
    views.map((v) => v.g),
  )
  return {
    views,
    tags,
    // Places every marker from races[i], its rider's live race or replayed state; a missing
    // state hides the rider, as does distance from the viewer. body says whether a rider's
    // capsule shows; its name tag shows either way, within reach (see label).
    update(viewer, races, body = () => true, pair = null) {
      views.forEach(({ rider, g, mesh }, i) => {
        const r = races[i]
        g.visible =
          !!r && Math.abs(r.d - viewer.d) <= HIDE_BEYOND && (rider.id === pair || !onViewer(r, viewer))
        if (!g.visible) return
        place(g, r)
        mesh.visible = body(rider)
      })
    },
    // Sizes and fills each name tag after update has placed the groups. places[i] is rider i's
    // place or null; ranging hides every tag while the player is in the range sight.
    label(camera, races, places, ranging) {
      tags.update(camera, races, places, ranging)
    },
    dispose() {
      tags.dispose()
      for (const { g } of views) {
        g.removeFromParent()
        g.traverse((m) => m.material?.dispose())
      }
      body.dispose()
    },
  }
}
