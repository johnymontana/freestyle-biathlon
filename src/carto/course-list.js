// A course's features in order down the run (#300): start, forks, jumps, ranges and finish, each
// { id, d, x, z, text }. The course map's Tab key walks them and the dialog lists them for
// screen readers. No DOM.
import { freestyleLayout } from './course-features.js'
import { along } from './draw.js'
import { distance, height } from './units.js'

const FORKS = { shortcut: 'Shortcut fork', air: 'Air fork', safe: 'Safe fork' }

export function courseList(line) {
  const at = (d, lateral = 0) => {
    const { x, z } = lateral ? along(line, d, lateral) : line.at(d)
    return { d, x, z }
  }
  const list = [{ id: 'start', ...at(0), text: 'Start, ' + height(line.pts[0].alt) }]
  for (const [i, fork] of (line.glades ?? []).entries()) {
    const mid = (fork.enter + fork.exit) / 2
    list.push({
      id: 'fork' + i,
      ...at(mid, fork.offset(mid)),
      d: fork.enter,
      text:
        (FORKS[fork.type] ?? 'Forest fork') +
        ' on the ' +
        (fork.side < 0 ? 'left' : 'right') +
        ', ' +
        distance(fork.enter) +
        ' to ' +
        distance(fork.exit) +
        ' down the course',
    })
  }
  for (const [i, j] of freestyleLayout(line)
    .filter((f) => f.kind === 'jump')
    .entries())
    list.push({
      id: 'jump' + i,
      ...at(j.d, j.line ? j.line.offset(j.d) : 0),
      text: (j.large ? 'Large jump' : 'Jump') + (j.line ? ' on a fork' : '') + ', ' + distance(j.d),
    })
  for (const [i, d] of line.ranges.entries())
    list.push({ id: 'range' + i, ...at(d), text: 'Range ' + (i + 1) + ', ' + distance(d) })
  list.push({
    id: 'finish',
    ...at(line.length),
    text: 'Finish, ' + distance(line.length) + ', ' + height(line.pts.at(-1).alt),
  })
  return list.sort((a, b) => a.d - b.d)
}
