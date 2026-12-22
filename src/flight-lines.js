// Every line the leg briefing and the guide on the radio can say (#353), in one table for a later
// translation. {} marks what the code fills in, in the player's units.
export const kinds = {
  shelf: 'Level shelf',
  slope: 'Sloped pad',
  confined: 'Forest clearing',
  ridge: 'Ridge top',
  knoll: 'Knoll',
  'toe-in': 'Toe-in bar',
}

// Each drop grade's new idea, and how.
export const ideas = {
  1: ['First landing', 'Slow down early, stop over the ring, then lower the lift gently'],
  3: ['Steady wind', 'Point the nose into it, and it does half the braking for you'],
  4: ['Over the Divide', 'The windward side lifts you and the lee sinks you. Cross high'],
  5: ['Gusts', 'Small corrections. Wait a gust out before you set down'],
  6: ['Rotor-wash snow cloud', 'Keep it moving, nose into the wind, and watch the orange stake'],
  7: ['Flat light', 'The snow hides its shape. Judge height by the trees and the ring'],
  8: ['Slope landing', 'Uphill skid first, hold level, lower the other skid slowly'],
  9: ['Clearing in the timber', 'Stay high to the edge, then come down steeply with the tail clear'],
  10: ['Thin power', 'Keep some airspeed to the ring. Straight down is how you settle'],
  11: ['Ridge in the wind', 'Come in from downwind and a little high. The lee side sinks'],
  12: ['Whiteout on a knoll', 'One steady approach to the stake. If you lose it, go around'],
  13: ['Toe-in on the summit', 'Toes on the bar, tail over the edge, and hold it still for four seconds'],
  14: ['Slope in a strong wind', 'Nose across the slope, hold against the wind, then uphill skid first'],
}
// Rising Wolf is a knoll on Assisted.
export const knoll = ['Summit knoll', 'Slow early and land into the wind. It falls away on every side']

export const card = {
  leg: 'Leg to {}',
  zone: ['Landing zone', '{} · {} ring'],
  elevation: 'Elevation',
  wind: ['Surface wind', 'From {} · {} gusting {}'],
  calm: 'Calm',
  group: ['Group', 'Guide + {}'],
  light: ['Light', { clear: 'Clear', flat: 'Flat light' }],
  route: ['Route', '{} · about {} min on autopilot'],
  margin: 'Hover margin at the pad',
  arrow: '{} as you fly the marked approach',
  go: 'Ready',
  mute: 'Don’t show again',
}

const units =
  'calm one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  )
const tens = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
export const spoken = (n) =>
  units[n] ?? (tens[Math.floor(n / 10)] ?? n) + (n % 10 && n < 100 ? '-' + units[n % 10] : '')

// Where a direction lies from the nose, for the last 3 km. `turn` is radians clockwise from it.
export const clock = (turn) => units[(((Math.round((turn * 6) / Math.PI) % 12) + 23) % 12) + 1] + ' o’clock'
export const side = (turn) => {
  const k = Math.cos(turn)
  if (Math.abs(k) > 0.92) return k > 0 ? 'on the nose' : 'behind you'
  return 'from your ' + (Math.sin(turn) > 0 ? 'right' : 'left')
}

// The guide's calls, most urgent first, by id.
export const calls = {
  downwind: 'You are downwind. Go around and come in from your {}.',
  tail: 'Wind on the tail. Turn into it.',
  sink: 'We are in the sink. Add power, turn toward the lift.',
  settled: 'Good recovery. Keep her moving on the way down.',
  whiteout: 'Losing the ground. Watch the stake, keep it moving.',
  gust: 'Gust. Hold what you have.',
  around: 'Good call. Take it round again.',
  toes: 'Toes on the bar, tail over the edge. We step out when it is still.',
  slope: 'Uphill skid first. Then lower the other one slowly.',
  sight: 'Pad in sight. Wind {}, {} gusting {}.',
  calm: 'Pad in sight. The wind is calm.',
  stake: 'On the stake. Nice.',
  spot: 'Right on the spot. Nice.',
  firm: 'That was firm. Everyone okay back here.',
}

// Flight school (#354): each step's name and what to do.
export const school = {
  intro: 'Five minutes of hover practice at the base in calm air. Nothing depends on it.',
  start: 'Start',
  carry: 'Carry on',
  again: 'Fly it again',
  done: '✓',
  back: 'Back to the second box, then keep the nose still',
  steps: {
    hover: ['Hover', 'Lift to 5 m and hold it there'],
    pedal: ['Pedal turn', 'Turn all the way round over the pad'],
    taxi: ['Hover-taxi', 'Taxi 60 m ahead and stop in the box'],
    slide: ['Sideways', 'Slide right to the third box, nose still'],
    circuit: ['Circuit', 'Climb to 60 m, turn back and line up on the boxes and the pad'],
    land: ['Landing', 'Set it down inside the base ring'],
    wind: ['Wind hover', 'Nose into the wind. Hold over the H for 8 seconds'],
    slope: ['Slope pad', 'Uphill skid first, then lower the other one slowly'],
    toe: ['Toe-in bar', 'Toes on the bar, tail over the edge, for 4 seconds'],
  },
}

// The logbook (#355): its columns, totals and each rating's name and requirement.
export const logbook = {
  head: ['Run', 'Site', 'Grade', 'Best', 'Landed', 'Strikes'],
  totals: ['Hand flown', 'Autopilot', 'Legs', 'Go-arounds', 'Strikes', 'Exceedances'],
  fresh: 'New ratings',
}
