// Range grades (#309, ADR 0050): how hard each course's ranges are. Runs 1 to 13 take one grade
// each, one new idea per course, in the order of the permanent run numbers. A later course shares
// the grade that suits it: Iceberg Lake shares grade 8. Keyed by course id (ADR 0015), never by
// list order or difficulty. No value gets easier from one grade to the next;
// tests/range-grades.test.js checks it. Every number is a start value, tuned in #328 and #329. No
// three, DOM or audio.
//
// radius: hit radius in target units (1 is the standing radius at grade 1) for each stage.
// motion: scales breath, pulse and tremor together (#310). wind: mean strength, gust strength and
// how often the side swirls, each 0 to 1 (#314). zero: the share of the mean wind the sight is
// zeroed for as the player arrives (#315): 1 zeroes it for them, 0 leaves every click to them, and
// at a share between they click the rest (#328). spares: rounds beyond the five;
// load: 'auto' or 'hand' (#316). bolt: seconds to cycle the bolt (#312). breath: seconds a held
// breath stays steady (#310). assist: aim assist, 'full', 'half', 'touch' (touch only) or 'off'
// (#320). clock: the range clock of a run alone, in seconds. intro: what is new, for the range
// card.

// The range clock in a heat: a hidden safety cap, the same at every grade (#306, decision 5).
export const HEAT_CLOCK = 30
// Whether a heat uses the grade's spares, the relay rule (#306, decision 3, #316). false gives
// every heat five rounds a range, as rules 2 has; a run alone always has the grade's spares.
export const HEAT_SPARES = true
// The two stages: range 0 is prone, range 1 standing (ADR 0050).
export const STAGES = Object.freeze(['prone', 'standing'])

// Grades 6 to 8 zero the sight for half the mean wind, two clicks of the four or five it needs, so a
// player who never clicks learns to over three courses rather than one (#328).
const HALF = 0.5
const calm = { mean: 0, gust: 0, swirl: 0 }
const row = (grade, standing, prone, motion, wind, zero, spares, load, bolt, breath, assist, intro) =>
  Object.freeze({
    grade,
    radius: Object.freeze({ standing, prone }),
    motion,
    wind: Object.freeze(wind),
    zero,
    spares,
    load,
    bolt,
    breath,
    assist,
    // 26 s at grade 1, falling evenly to 20 s at grade 13.
    clock: 26 - (grade - 1) * 0.5,
    intro,
  })

// prettier-ignore
export const GRADES = Object.freeze([
  row(1, 1.0, 0.7, 0.6, calm, 1, 3, 'auto', 0.5, 4.0, 'full', 'Prone on the first range, standing on the second. Hold your breath to steady the sight'),
  row(2, 0.96, 0.65, 0.7, calm, 1, 3, 'auto', 0.55, 3.8, 'full', 'Your pulse on arrival matters: ease off before the range'),
  row(3, 0.92, 0.6, 0.78, calm, 1, 3, 'auto', 0.65, 3.6, 'full', 'Recoil and the bolt: keep a rhythm, and do not pull the shot'),
  row(4, 0.88, 0.55, 0.85, { mean: 0.2, gust: 0, swirl: 0 }, 1, 3, 'auto', 0.7, 3.4, 'full', 'Wind flags: a light, steady wind, and the sight is zeroed for you'),
  row(5, 0.84, 0.51, 0.9, { mean: 0.22, gust: 0, swirl: 0 }, 1, 3, 'hand', 0.75, 3.2, 'half', 'Spare rounds are loaded by hand'),
  row(6, 0.8, 0.47, 0.95, { mean: 0.6, gust: 0, swirl: 0 }, HALF, 3, 'hand', 0.8, 3.0, 'half', 'The sight is only half zeroed for the wind: click the rest yourself'),
  row(7, 0.76, 0.43, 1.0, { mean: 0.6, gust: 0.35, swirl: 0 }, HALF, 3, 'hand', 0.85, 2.9, 'half', 'Gusts: wait for the lull, or hold off'),
  row(8, 0.72, 0.39, 1.05, { mean: 0.62, gust: 0.4, swirl: 0 }, HALF, 2, 'hand', 0.9, 2.8, 'touch', 'Two spare rounds'),
  row(9, 0.68, 0.35, 1.1, { mean: 0.64, gust: 0.45, swirl: 0.4 }, 0, 2, 'hand', 0.9, 2.7, 'touch', 'Swirling wind: its side can flip, and every click of the sight is yours'),
  row(10, 0.64, 0.31, 1.15, { mean: 0.66, gust: 0.6, swirl: 0.4 }, 0, 1, 'hand', 0.95, 2.6, 'touch', 'One spare round, and strong gusts'),
  row(11, 0.6, 0.27, 1.2, { mean: 0.68, gust: 0.65, swirl: 0.4 }, 0, 0, 'hand', 0.95, 2.5, 'touch', 'No spares: five rounds for five targets'),
  row(12, 0.56, 0.23, 1.28, { mean: 0.72, gust: 0.75, swirl: 0.7 }, 0, 0, 'hand', 1.0, 2.4, 'off', 'Cold hands: the tremor grows through the bout'),
  row(13, 0.5, 0.2, 1.35, { mean: 0.75, gust: 0.85, swirl: 0.8 }, 0, 0, 'hand', 1.05, 2.2, 'off', 'Everything at once, at the real prone-to-standing ratio'),
])

// Each course's grade, by permanent course id.
export const COURSE_GRADES = Object.freeze({
  'logan-pass': 1,
  'hidden-lake': 2,
  'reynolds-creek': 3,
  'many-glacier': 4,
  'two-medicine': 5,
  'bowman-lake': 6,
  'lake-mcdonald': 7,
  'piegan-shoulder': 8,
  'numa-woods': 9,
  'josephine-bowl': 10,
  'garden-wall': 11,
  'mount-brown': 12,
  'rising-wolf': 13,
  'iceberg-lake': 8,
})

// A course's grade row, from a course or its id. A course with no grade throws, so a new course
// cannot ship without one.
export function gradeOf(course) {
  const id = typeof course === 'string' ? course : course?.id
  if (!Object.hasOwn(COURSE_GRADES, id)) throw new Error(`course ${id} has no range grade`)
  return GRADES[COURSE_GRADES[id] - 1]
}

// The stage's name from a range index (0 prone, 1 standing) or a name.
export function stageOf(stage) {
  const name = typeof stage === 'number' ? STAGES[stage] : stage
  if (!STAGES.includes(name)) throw new Error(`unknown range stage ${stage}`)
  return name
}

// A course's range setup for a stage: the grade row with the stage and its hit radius picked.
export function rangeSetup(course, stage) {
  const row = gradeOf(course)
  const name = stageOf(stage)
  return Object.freeze({ ...row, stage: name, radius: row.radius[name] })
}

// Throws unless every course has a grade, for the course identity checks.
export function checkGrades(courses) {
  for (const course of courses) gradeOf(course)
}
