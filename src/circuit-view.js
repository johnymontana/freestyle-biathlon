import { STAGES, advancing } from './circuit.js'
import { ordinal } from './rivals/standings.js'
import { formatOf, formatsFor } from './formats.js'

// The circuit's menu panels as HTML (#192): the ladder of tiers and events, and the card shown
// between heats with who went through and the next line-up. No state and no listeners: main.js
// puts these in its panel and binds the event buttons by their data-course attribute. Race 6
// owns the full line-up card (#185) and finish flow (#186); they read Circuit.lineup() and
// Circuit.advanced() rather than this markup.

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
const MEDAL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }

// names: course id to course name.
export function circuitBoard(circuit, names) {
  const event = circuit.event
  const won = Object.values(circuit.medals).filter((m) => m in MEDAL).length
  const total = circuit.tiers().reduce((n, t) => n + t.courses.length, 0)
  const tiers = circuit
    .tiers()
    .map((tier, i, all) => {
      const events = tier.events
        .map(({ id, medal }) => {
          const current = event?.course === id
          // Each event's format (#193): the event's own once begun, else the course's circuit format.
          const format = formatOf(current ? event.format : formatsFor(id)[0]).name
          return (
            '<button class="event' +
            (medal ? ' ' + medal : '') +
            '" data-course="' +
            id +
            '"' +
            (tier.open ? '' : ' disabled') +
            '><b>' +
            escape(names[id] ?? id) +
            '</b><small>' +
            (current ? STAGES[event.stage].name : medal ? MEDAL[medal] : tier.open ? 'Open' : 'Locked') +
            ' · ' +
            format +
            '</small></button>'
          )
        })
        .join('')
      const lock = tier.open
        ? ''
        : '<small>Medal in ' +
          tier.needs +
          ' of ' +
          all[i - 1].courses.length +
          ' ' +
          all[i - 1].name +
          ' events</small>'
      return '<section class="tier"><h3>' + tier.name + lock + '</h3><div>' + events + '</div></section>'
    })
    .join('')
  return (
    '<p>Three heats on each course: quarter-final, semi-final and final. The top half goes through. A retry is free.</p>' +
    '<div class="circuit">' +
    tiers +
    '</div><p class="checkpoint">' +
    won +
    ' / ' +
    total +
    ' medals' +
    (event
      ? ' · ' + escape(names[event.course] ?? event.course) + ' ' + STAGES[event.stage].name + ' in progress'
      : '') +
    '</p>'
  )
}

// What the last heat meant for the player, or ''.
export function outcomeText(outcome) {
  if (!outcome) return ''
  const finished = 'You finished ' + ordinal(outcome.place) + ' of ' + outcome.of
  if (outcome.medal) return finished + ' and win ' + MEDAL[outcome.medal].toLowerCase() + '.'
  if (outcome.through)
    return finished + ' and go through to the ' + STAGES[outcome.stage + 1].name.toLowerCase() + '.'
  const need = outcome.stage === STAGES.length - 1 ? 'the podium' : 'the top ' + advancing(outcome.of)
  return finished + '. You need ' + need + '. Race it again: a retry is free.'
}

// The next heat's line-up from Circuit.lineup(), riders through from the last heat marked.
export function lineupCard(lineup, outcome) {
  const rows = [{ name: 'You', you: true }, ...lineup.rivals]
    .map((p) => {
      // A quarter-final's riders are all new, so only later heats mark them.
      const tag = p.you || !lineup.stage ? '' : lineup.through.includes(p.id) ? 'Through' : 'New'
      const swatch = p.colour ? '<i style="background:' + p.colour + '"></i>' : ''
      return (
        '<tr' +
        (p.you ? ' class="you"' : '') +
        '><td>' +
        swatch +
        escape(p.name) +
        '</td><td>' +
        tag +
        '</td></tr>'
      )
    })
    .join('')
  return (
    (outcome ? '<p class="outcome">' + outcomeText(outcome) + '</p>' : '') +
    '<div class="standings lineup"><table><thead><tr><th>' +
    formatOf(lineup.format).name +
    ' · ' +
    lineup.stageName +
    ' line-up</th><th>' +
    (lineup.retry ? 'Retry · free' : '') +
    '</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div>'
  )
}
