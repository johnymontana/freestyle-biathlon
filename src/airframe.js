// Metres in helicopter space. The origin is on the snow between the skids.
// +X is right, +Y is up and −Z points through the windshield.
export const SKID_POINTS = [
  { x: -1, y: 0, z: -1.5 },
  { x: -1, y: 0, z: 1.5 },
  { x: 1, y: 0, z: -1.5 },
  { x: 1, y: 0, z: 1.5 },
]

export const MAIN_ROTOR = { x: 0, y: 3.14, z: 0, radius: 5.25 }
export const TAIL_ROTOR = { x: 0.36, y: 2.08, z: 6.52, radius: 0.88 }
