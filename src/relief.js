import { clamp, sample } from './terrain.js'
// Paint each resolution only when it first enters the atlas. Sampling the
// actual DEM keeps measured contours, profiles and the 3D terrain in register.
function render(tile) {
  const detail = tile.step === 10
  const scale = detail ? 2 : 1
  const canvas = document.createElement('canvas')
  canvas.width = tile.w * scale
  canvas.height = tile.h * scale
  const c = canvas.getContext('2d')
  const frame = c.createImageData(canvas.width, canvas.height),
    data = frame.data
  let i = 0
  const line = (h, step, width) => clamp(1.1 - Math.abs(h - step * Math.round(h / step)) / width, 0, 1)
  for (let j = 0; j < canvas.height; j++)
    for (let k = 0; k < canvas.width; k++) {
      const u = Math.floor(k / scale),
        v = Math.floor(j / scale),
        p = u + v * tile.w
      const x = tile.x + ((k + 0.5) * tile.step) / scale,
        z = tile.z + ((j + 0.5) * tile.step) / scale
      const y = detail ? sample(tile, x, z) : tile.heights[p],
        s = tile.step
      const dx = (tile.heights[p + (u + 1 < tile.w ? 1 : 0)] - tile.heights[p - (u > 0 ? 1 : 0)]) / (s * 2)
      const dz =
        (tile.heights[p + (v + 1 < tile.h ? tile.w : 0)] - tile.heights[p - (v > 0 ? tile.w : 0)]) / (s * 2)
      const slope = Math.sqrt(dx * dx + dz * dz)
      const sun = (0.59 * dx + 0.62 * dz + 0.46) / Math.sqrt(1 + slope * slope)
      const forest = tile.land[p] === 1,
        ice = tile.land[p] === 4
      const tone = clamp(0.12 + (y - 920) * 0.000235 + sun * 0.32 + (ice ? 0.15 : 0), 0.01, 1)
      const w = Math.min(6, 0.39 + slope * 4)
      const contour = detail ? line(y, 20, w) * 0.19 + line(y, 100, w * 1.32) * 0.28 : line(y, 100, w) * 0.14
      if (tile.land[p] === 3) {
        data[i++] = 9
        data[i++] = 116
        data[i++] = 153
      } else {
        data[i++] = 6 + tone * tone * (forest ? 57 : 137) + 73 * contour
        data[i++] = 19 + tone * (forest ? 89 : 117) + 92 * contour
        data[i++] = 37 + tone * (forest ? 74 : 117) + 91 * contour
      }
      data[i++] = 255
    }
  c.putImageData(frame, 0, 0)
  return canvas
}
export function relief(grid) {
  const cache = new Map()
  return (ctx, xy, k, w, h) => {
    for (const tile of [...grid].reverse()) {
      if (k < 0.045 && tile.step < 40) continue
      const [x, z] = xy(tile.x, tile.z)
      const width = k * tile.w * tile.step,
        height = k * tile.h * tile.step
      if (x > w || z > h || x + width < 0 || z + height < 0) continue
      if (
        tile.step === 40 &&
        k > 0.045 &&
        grid.slice(0, -1).some((t) => {
          const [a, b] = xy(t.x, t.z)
          return a < 0 && b < 0 && a + k * t.w * t.step > w && b + k * t.h * t.step > h
        })
      )
        continue
      if (!cache.has(tile)) cache.set(tile, render(tile))
      ctx.drawImage(cache.get(tile), x, z, width, height)
    }
  }
}
