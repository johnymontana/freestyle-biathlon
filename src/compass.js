// Whole-degree compass reading of a heading in radians, zero-padded to `pad` digits.
export const compass = (radians, pad = 0) =>
  String(((Math.round((radians * 180) / Math.PI) % 360) + 360) % 360).padStart(pad, '0') + '°'
