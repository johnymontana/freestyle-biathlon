// Rock drawing for the relief tiles (#279), in the Swiss manner: short
// hachures down the fall line on rock steeper than ground.rock.steep, darker
// on the shadowed side, and a scree stipple on rock between ground.rock.scree
// and that. The marks sit on a jittered lattice fixed to the world and each
// reads its slope and cover from world position alone, so a mark that crosses
// a tile edge is the same in both tiles and nothing moves when the map pans.
import { elevation, sample, tileAt } from '../terrain.js'
import { ground } from './style.js'
import { hash, smoothstep, stamp } from './ink.js'
import { FOREST, ICE, ROCK, WATER } from './cover.js'

const RAD = Math.PI / 180

const tan = (degrees) => Math.tan(degrees * RAD)
const SCREE = tan(ground.rock.scree),
  STEEP = tan(ground.rock.steep),
  CLIFF0 = tan(ground.rock.cliff - 4),
  CLIFF1 = tan(ground.rock.cliff + 4)

// How much a point counts as drawn rock, in [0, 1], from its rock, forest,
// water and ice fractions and its slope (rise per metre): rock-class ground
// from the scree slope up, and any snow-free ground steeper than the cliff
// slope, since snow does not hold there.
export function rockiness(rock, forest, water, ice, slope) {
  let r = 0
  if (rock > 0.35 && slope > SCREE) r = smoothstep(0.35, 0.65, rock) * smoothstep(SCREE, STEEP, slope)
  if (slope > CLIFF0)
    r = Math.max(r, smoothstep(CLIFF0, CLIFF1, slope) * (1 - forest) * (1 - water) * (1 - ice))
  return r
}

// Stamps hachures and scree into `ink` (TILE by TILE coverage) for tile (i, j)
// of a band `s` (relief.bands in style.js). `at` reads cover fractions at a
// world point (coverSampler), `light` turns a gradient into a light level.
export function* hachure(ink, size, s, i, j, field, at, light) {
  const { hachure: style, stipple } = ground.rock
  const m = s.metres,
    spacing = style.spacing * m,
    reach = (style.length + 2) * m
  const x0 = i * size * m,
    z0 = j * size * m,
    x1 = x0 + size * m,
    z1 = z0 + size * m
  const height = field.length > 1 ? (x, z) => elevation(field, x, z) : (x, z) => sample(field[0], x, z)
  const f = new Float32Array(4),
    base = field.at(-1),
    ex = s.exaggeration
  for (let J = Math.floor((z0 - reach) / spacing), row = 0; J * spacing < z1 + reach; J++, row++) {
    if (row % 32 === 31) yield
    for (let I = Math.floor((x0 - reach) / spacing); I * spacing < x1 + reach; I++) {
      const x = (I + 0.15 + 0.7 * hash(I, J, 11)) * spacing,
        z = (J + 0.15 + 0.7 * hash(I, J, 12)) * spacing
      at(x, z, f)
      if (f[ROCK] < 0.35 && f[FOREST] + f[WATER] + f[ICE] > 0.95) continue
      // Slopes over half a base cell where only the 40 m base lies, as the
      // painter blurs it there.
      const e = Math.max(5, 2 * m, tileAt(field, x, z) === base ? base.step / 2 : 0)
      const gx = (height(x + e, z) - height(x - e, z)) / (2 * e),
        gz = (height(x, z + e) - height(x, z - e)) / (2 * e)
      const slope = Math.hypot(gx, gz)
      const r = rockiness(f[ROCK], f[FOREST], f[WATER], f[ICE], slope)
      if (r <= 0 || hash(I, J, 13) >= r) continue
      const u = (x - x0) / m,
        v = (z - z0) / m
      if (slope >= STEEP) {
        // Down the fall line, longer on steeper rock, darker facing away from the light.
        const shadow = Math.min(1, Math.max(0, 1 - 2 * light(gx * ex, gz * ex)))
        const len = style.length * (0.75 + 0.5 * hash(I, J, 14)),
          dx = (-gx / slope) * len,
          dz = (-gz / slope) * len
        const a = style.lit + (style.shadow - style.lit) * shadow
        stamp(ink, size, size, u - dx / 2, v - dz / 2, u + dx / 2, v + dz / 2, style.width, a)
      } else if (hash(I, J, 15) < 0.6 && (I + J) % 2 === 0) {
        stamp(ink, size, size, u, v, u, v, stipple.radius * 2, stipple.alpha)
      }
    }
  }
}
