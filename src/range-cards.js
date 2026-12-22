// Range cards (#325): before the first range of a course whose grade brings something new, the
// game pauses for a card naming it, with one drawing, dismissed by fire or after CARD_SECONDS, so a
// run nobody is attending never stays paused. A card is shown once per profile per grade
// (profile.data.onboarding['range' + grade]); How to play shows them all.
// Loaded lazily, so the entry chunk carries none of it.
import { GRADES } from './range-grades.js'

// Seconds a card holds the run before it dismisses itself: time to read the longest twice.
export const CARD_SECONDS = 15

// The profile's onboarding key for a grade's card.
export const cardKey = (grade) => 'range' + grade

// The card due as the rider reaches a range, or null: on the first range of a course, under the
// graded range, when the profile has not seen its grade's card. onboarding: profile.data.onboarding.
export function cardDue(race, onboarding = {}) {
  if (!race?.shooting || race.practice || race.next !== 0) return null
  const grade = race.setup.grade
  return onboarding[cardKey(grade)] ? null : grade
}

const titles = [
  'Prone, then standing',
  'Arrival pulse',
  'Recoil and the bolt',
  'Wind flags',
  'Spares by hand',
  'Click the sight',
  'Gusts',
  'Two spares',
  'Swirling wind',
  'One spare',
  'No spares',
  'Cold hands',
  'Everything at once',
]
export const cardTitle = (grade) => titles[grade - 1]

// One drawing a grade, as SVG on a 120 by 72 grid: the idea the grade brings in.
const disc = (x, y, r = 7) => `<circle cx="${x}" cy="${y}" r="${r}" class="t"/>`
const bank = (y = 22, hits = 0) =>
  [0, 1, 2, 3, 4]
    .map((i) => (i < hits ? `<circle cx="${24 + i * 18}" cy="${y}" r="7" class="h"/>` : disc(24 + i * 18, y)))
    .join('')
const flag = (x, y, d = 1, len = 26) =>
  `<path d="M${x} ${y + 30}V${y}" class="s"/><path d="M${x} ${y}l${d * len} 5l${-d * len} 5z" class="f"/>`
const round = (x, y) => `<rect x="${x}" y="${y}" width="6" height="16" rx="3" class="f"/>`
const wave = (y) => `<path d="M8 ${y}q12 -14 24 0t24 0t24 0t24 0t24 0" class="s"/>`
const drawings = [
  // 1: a prone and a standing rider, and the breath held flat.
  `<path d="M10 58h34M18 54l18-4l8 2" class="s"/><circle cx="14" cy="52" r="4" class="f"/><path d="M84 30v24M84 54l-5 12M84 54l5 12M84 36l14-4" class="s"/><circle cx="84" cy="24" r="5" class="f"/>${wave(12).replace('class="s"', 'class="s w"')}`,
  // 2: a pulse trace easing off.
  `<path d="M6 40h18l5-22l6 40l6-30l4 12h20l4-10l4 16l4-8h38" class="s"/><text x="60" y="66">bpm</text>`,
  // 3: recoil kicking the sight, the bolt and a steady rhythm.
  `${disc(40, 40, 12)}<circle cx="40" cy="40" r="20" class="s"/><path d="M52 28l14-14m0 0h-8m8 0v8" class="s"/><path d="M78 54h8m8 0h8m8 0h4" class="s"/>`,
  // 4: a wind flag over the bank, the sight zeroed.
  `${bank(52)}${flag(14, 6)}<text x="66" y="22">zeroed</text>`,
  // 5: spare rounds loaded by hand.
  `${round(20, 30)}${round(32, 30)}${round(44, 30)}<path d="M64 38h22m0 0l-6-6m6 6l-6 6" class="s"/>${disc(102, 38)}`,
  // 6: the sight clicked into the wind.
  `${flag(10, 8)}<circle cx="70" cy="38" r="18" class="s"/>${disc(70, 38, 6)}<text x="44" y="68">◄ click ►</text>`,
  // 7: gusts: a flag streaming, then a lull.
  `${flag(14, 8, 1, 34)}${flag(78, 8, 1, 12)}<path d="M54 20h14M50 28h18" class="s w"/>`,
  // 8: two spares.
  `${round(40, 28)}${round(58, 28)}<text x="30" y="64">two spares</text>`,
  // 9: the wind's side flipping.
  `${flag(30, 8, 1)}${flag(90, 8, -1)}<path d="M50 54q10 -12 20 0" class="s"/><path d="M70 54l-4 -6m4 6l-7 1" class="s"/>`,
  // 10: one spare and strong gusts.
  `${round(20, 28)}${flag(64, 8, 1, 40)}<path d="M40 16h14M36 24h18M40 32h14" class="s w"/>`,
  // 11: five rounds for five targets.
  `${bank(20)}${[0, 1, 2, 3, 4].map((i) => round(21 + i * 18, 42)).join('')}`,
  // 12: cold hands: the tremor grows.
  `<path d="M8 40l4-2l4 3l4-3l4 3l6-5l6 6l6-7l8 9l8-10l8 11l8-12l10 14l10-14l10 12" class="s"/><path d="M100 8v14M93 12l14 6M93 18l14-6" class="s"/>`,
  // 13: everything: the bank, the wind, the clicks and no spares.
  `${bank(48)}${flag(10, 4)}<circle cx="92" cy="20" r="12" class="s"/>${disc(92, 20, 4)}`,
]
export function drawing(grade) {
  return `<svg class="cardArt" viewBox="0 0 120 72" role="img" aria-label="${cardTitle(grade)}">${drawings[grade - 1]}</svg>`
}

// The card's HTML for a grade: its number, title, drawing and the grade table's intro.
export function cardHtml(grade, { hint = '' } = {}) {
  const row = GRADES[grade - 1]
  return (
    '<div class="rangeCardBody"><small class="eyebrow">Range grade ' +
    grade +
    ' · New on this course</small><h2>' +
    cardTitle(grade) +
    '</h2>' +
    drawing(grade) +
    '<p>' +
    row.intro +
    '.</p>' +
    (hint ? '<small class="cardHint">' + hint + '</small>' : '') +
    '</div>'
  )
}

// Shows a grade's card over the game until dismiss() is called. Returns the element.
export function showCard(grade, hint) {
  let el = document.getElementById('rangeCard')
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'rangeCard', role: 'dialog' })
    el.setAttribute('aria-modal', 'false')
    document.getElementById('game').append(el)
  }
  el.innerHTML = cardHtml(grade, { hint })
  el.hidden = false
  return el
}
export function hideCard() {
  const el = document.getElementById('rangeCard')
  if (el) el.hidden = true
}

// Every card, for How to play: a list of the thirteen.
export const allCards = () =>
  '<div class="cardList">' +
  GRADES.map(
    ({ grade, intro }) =>
      '<div class="cardRow">' +
      drawing(grade) +
      '<div><b>' +
      grade +
      ' · ' +
      cardTitle(grade) +
      '</b><span>' +
      intro +
      '.</span></div></div>',
  ).join('') +
  '</div>'
