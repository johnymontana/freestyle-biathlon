// SCRATCH: the steady speed of ride() in src/ski-contact.js on a uniform cell, tucked, riding straight.
export function cellSpeed({ grade, ice, powder, well }) {
  const gravity = (9.81 * grade) / Math.hypot(1, grade)
  const net = (v) => gravity + 3.75 + 1.7 - (0.0069 - 0.00185) * v * v - (1 - ice * 0.77) * 0.7 - powder * (1.55 + 0.113 * v) - well * (7 + 0.48 * v)
  let lo = 5, hi = 51
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (net(m) > 0) lo = m; else hi = m }
  return lo / Math.hypot(1, grade) // along the course
}
