import { branchTypes } from './speed.js'
// The catalog order controls progression. Published IDs and run numbers belong to the course.
export function validateCourses(courses) {
  const ids = new Set()
  const numbers = new Set()
  for (const { id, run, branches } of courses) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id) || ids.has(id))
      throw new Error('Invalid or duplicate course ID: ' + id)
    if (!Number.isSafeInteger(run) || run < 1 || numbers.has(run))
      throw new Error('Invalid or duplicate run number: ' + run)
    if (
      branches !== undefined &&
      // One type per leg's fork: three forks a course (#151).
      (!Array.isArray(branches) || branches.length !== 3 || branches.some((b) => !branchTypes.includes(b)))
    )
      throw new Error('Invalid fork branches on ' + id)
    ids.add(id)
    numbers.add(run)
  }
}

export function courseFromSearch(courses, search) {
  const value = new URLSearchParams(search).get('run')
  const run = Number(value)
  return (
    courses.find((course) => course.id === value || course.run === run) ??
    courses.find((course) => course.run === 1) ??
    courses[0]
  )
}

export function nextCourse(courses, current) {
  const index = courses.findIndex((course) => course.id === current.id)
  return courses[(index + 1) % courses.length]
}

function points(value) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}

// The saved best without writing: the higher of rush.best.<id> and the legacy rush.best.<run - 1>.
export function bestOf({ id, run }, storage = globalThis.localStorage) {
  return Math.max(
    points(storage.getItem('rush.best.' + id)),
    points(storage.getItem('rush.best.' + (run - 1))),
  )
}

// Return the previous best for the HUD and the finish announcement. Older builds
// may still improve the numeric record, so keep reading it without overwriting it.
export function personalBest({ id, run }, score = 0, storage) {
  let previous = 0
  try {
    storage ??= globalThis.localStorage
    const key = 'rush.best.' + id
    const saved = points(storage.getItem(key))
    previous = bestOf({ id, run }, storage)
    const highest = Math.max(previous, points(score))
    if (highest > saved) storage.setItem(key, String(highest))
  } catch {
    // Storage can be blocked or read-only. A failed write must not hide a readable best.
  }
  return previous
}
