// Map key ids (#286). Each layer lists in `keys` every legend entry it can
// draw, and calls mark() for those it drew in this frame; compose() returns
// them in out.keys, so the key shows only what is on the map.
export function mark(state, ...ids) {
  const keys = state.out?.keys
  if (keys) for (const id of ids) keys.add(id)
}
