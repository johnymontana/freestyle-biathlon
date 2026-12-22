import { lines } from './geo.js'

export const RING_RADIUS = 12

// Fictional clearings on the packed DEM. Local metres east and south, outward
// approach bearing in degrees from grid north, measured metres from the gate.
// The base offset is from the approximate West Entrance reference (55410, 67310).
function fix(x, z, from, offset) {
  return { x, z, heading: (((from + 180) % 360) * Math.PI) / 180, offset }
}

function stop(role, course, ...point) {
  const { name } = lines.find((line) => line.id === course)
  const link = role === 'drop' ? { courses: [course] } : { courses: [], pickup: course }
  return {
    id: role + '-' + course,
    role,
    name: name + (role === 'drop' ? ' start' : ' pickup'),
    ...link,
    ...fix(...point),
  }
}

// The courses array lists ski choices. A pickup only links back to the finished run.
export const sites = [
  {
    id: 'west-glacier',
    role: 'base',
    name: 'West Glacier',
    courses: [],
    ...fix(55450, 67190, 45, 126.49),
  },
  {
    id: 'hidden-lake-overlook',
    role: 'drop',
    name: 'Hidden Lake Overlook',
    courses: ['logan-pass', 'hidden-lake'],
    ...fix(74310, 47725, 225, 89.46),
  },
  stop('pickup', 'logan-pass', 75955, 46930, 165, 92.06),
  stop('pickup', 'hidden-lake', 73165, 48030, 60, 62.93),
  stop('drop', 'reynolds-creek', 76040, 46785, 90, 93.78),
  stop('pickup', 'reynolds-creek', 78325, 47660, 180, 66.53),
  stop('drop', 'many-glacier', 79800, 34200, 195, 96.49),
  stop('pickup', 'many-glacier', 80280, 36090, 90, 70.82),
  stop('drop', 'two-medicine', 95920, 70445, 195, 72.58),
  stop('pickup', 'two-medicine', 97915, 72135, 120, 62.48),
  stop('drop', 'bowman-lake', 41600, 26660, 225, 77.15),
  stop('pickup', 'bowman-lake', 44420, 25795, 120, 64.52),
  stop('drop', 'lake-mcdonald', 67080, 56325, 180, 64.38),
  stop('pickup', 'lake-mcdonald', 63730, 55540, 330, 66.91),
  stop('drop', 'piegan-shoulder', 78685, 46805, 210, 92.68),
  stop('pickup', 'piegan-shoulder', 79020, 48705, 210, 64.59),
  stop('drop', 'numa-woods', 42790, 24800, 225, 83.84),
  stop('pickup', 'numa-woods', 41215, 25935, 180, 65.51),
  stop('drop', 'josephine-bowl', 81400, 37480, 300, 81.15),
  stop('pickup', 'josephine-bowl', 79480, 37790, 345, 62.07),
  stop('drop', 'garden-wall', 76695, 44215, 255, 73.97),
  stop('pickup', 'garden-wall', 74310, 44095, 300, 70.41),
  stop('drop', 'mount-brown', 67090, 54255, 210, 82.47),
  stop('pickup', 'mount-brown', 64955, 55185, 300, 66.13),
  stop('drop', 'rising-wolf', 98800, 69900, 150, 63.15),
  stop('pickup', 'rising-wolf', 98590, 71625, 195, 65.49),
  stop('drop', 'iceberg-lake', 75560, 31645, 225, 68.47),
  stop('pickup', 'iceberg-lake', 74510, 33140, 15, 92.52),
]

export const siteById = (id) => sites.find((site) => site.id === id)
export const dropFor = (course) => sites.find((site) => site.courses.includes(course))
export const pickupFor = (course) => sites.find((site) => site.role === 'pickup' && site.pickup === course)

export function siteAt(x, z, radius = RING_RADIUS) {
  // Preserve an inclusive edge after subtracting two large UTM coordinates.
  const limit = (radius + 1e-9) ** 2
  for (const site of sites) {
    if ((x - site.x) ** 2 + (z - site.z) ** 2 <= limit) return site
  }
}

// Distance and bearing to a course's drop site. Grid north is -Z. Never use displaced
// map labels or ski gates as flight fixes.
export function flightGuide(flight, target) {
  const site = dropFor(target)
  if (!site) return { site, distance: 0, bearing: 0 }
  const dx = site.x - flight.x,
    dz = site.z - flight.z
  const distance = Math.hypot(dx, dz)
  const bearing = distance ? Math.atan2(dx, -dz) : 0
  return { site, distance, bearing: bearing < 0 ? bearing + 2 * Math.PI : bearing }
}
