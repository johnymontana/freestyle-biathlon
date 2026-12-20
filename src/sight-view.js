import { Vector3 } from 'three'

// The graded range's sight picture (#318, ADR 0050). plain becomes a copy of the set-up camera with
// no view offset, which rangePoint and rangeAim project through, so the rings and a pointer's aim
// follow this frame's picture and never the hold. With reduce motion's hold, { x, y } in target
// units, the camera's view then moves by the hold so the rings stay still and the target moves
// under them; without one the camera keeps no offset.
export function sightView(camera, plain, { anchor, unit, hold = null, width, height }) {
  if (camera.view?.enabled) camera.clearViewOffset()
  plain.copy(camera)
  if (!hold) return
  const a = anchor.localToWorld(new Vector3(0, 0, 0)).project(plain)
  const b = anchor.localToWorld(new Vector3(hold.x * unit, hold.y * unit, 0)).project(plain)
  camera.setViewOffset(width, height, ((b.x - a.x) * width) / 2, ((a.y - b.y) * height) / 2, width, height)
}
