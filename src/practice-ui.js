// The practice range's picker (#325): grade, stage, arrival pulse and forecast, then Start. Loaded
// lazily from the title menu, How to play and the pause menu, so the entry chunk carries none of it.
import { GRADES, STAGES } from './range-grades.js'
import { PULSE_NAMES, courseOfGrade } from './practice.js'
import { cardTitle } from './range-cards.js'

const radios = (name, options, chosen) =>
  '<div class="practiceChoice" role="radiogroup" aria-label="' +
  name +
  '">' +
  options
    .map(
      ([value, label]) =>
        '<label><input type="radio" name="' +
        name +
        '" value="' +
        value +
        '"' +
        (String(value) === String(chosen) ? ' checked' : '') +
        '><span>' +
        label +
        '</span></label>',
    )
    .join('') +
  '</div>'

// Shows the picker in the game's panel. panel: main.js's panel(); grades: the open grades;
// setup: the last choice; names: course names by id; forecasts: the forecast names; onStart(setup)
// starts practice; onBack returns to where the picker was opened.
export function practicePicker({ panel, el, grades, setup = {}, names, forecasts, onStart, onBack }) {
  const grade = grades.includes(setup.grade) ? setup.grade : grades.at(-1)
  const content =
    '<p class="practiceNote">Shoot a course’s range with no ski leg, five targets a set, as often as you like. ' +
    'Practice writes no bests and leaves your tour and circuit as they are.</p>' +
    '<label class="practiceRow"><small>Range grade</small><select id="practiceGrade">' +
    GRADES.filter((g) => grades.includes(g.grade))
      .map(
        (g) =>
          '<option value="' +
          g.grade +
          '"' +
          (g.grade === grade ? ' selected' : '') +
          '>' +
          g.grade +
          ' · ' +
          names[courseOfGrade(g.grade)] +
          ' · ' +
          cardTitle(g.grade) +
          '</option>',
      )
      .join('') +
    '</select></label>' +
    (grades.length < 13 ? '<p class="practiceNote">Finish a course to open the next grade.</p>' : '') +
    '<div class="practiceRow"><small>Position</small>' +
    radios(
      'practiceStage',
      STAGES.map((s, i) => [i, s[0].toUpperCase() + s.slice(1)]),
      setup.stage ?? 0,
    ) +
    '</div><div class="practiceRow"><small>Arrival pulse</small>' +
    radios('practicePulse', Object.entries(PULSE_NAMES), setup.pulse ?? 'race') +
    '</div><div class="practiceRow"><small>Weather</small>' +
    radios(
      'practiceWeather',
      forecasts.map((f, i) => [i, f]),
      setup.weather ?? 0,
    ) +
    '</div>'
  const read = () => ({
    grade: +el.querySelector('#practiceGrade').value,
    stage: +el.querySelector('[name=practiceStage]:checked').value,
    pulse: el.querySelector('[name=practicePulse]:checked').value,
    weather: +el.querySelector('[name=practiceWeather]:checked').value,
  })
  panel(
    'Range practice',
    'Practice range',
    content,
    [
      ['Start practice', () => onStart(read())],
      ['Back', onBack],
    ],
    onBack,
  )
}
