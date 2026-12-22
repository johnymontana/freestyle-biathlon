// The rider's first-person debrief. Keep each source row with its line
// for inspection. Only the corroborated tip chain comes from the paddock.
import { STEP } from '../terrain.js'
import { isOpen, readSnapshot } from './seed.js'
import { paddockReport } from './paddock.js'
import { riderName } from './reasons.js'
import { dossier } from './statements/dossier.js'

const upper = (text) => text[0].toUpperCase() + text.slice(1)
const pct = (x) => Math.round(100 * x) + '%'
const actions = {
  carveL: 'Turning left',
  carveR: 'Turning right',
  brake: 'Braking',
  tuck: 'Tucking',
  jump: 'Jumping',
  fork: 'Taking the fork',
}
const feature = (kind) =>
  ({ goodLine: 'a good line', well: 'a tree well', shortcut: 'a shortcut', crossing: 'a crossing' })[kind] ??
  kind
const at = (key) => Number(/:s(\d+):/.exec(key)?.[1]) * STEP + ' m'

export function dossierText(kind, row) {
  switch (kind) {
    case 'grudge':
      return upper(riderName(row.id)) + ' shoved ' + riderName(row.victim) + ' in heat ' + row.heat + '.'
    case 'tactic':
      return upper(row.tactic) + ' was my most-used tactic, averaging ' + row.mean.toFixed(2) + ' per try.'
    case 'scar':
      return 'I remember trouble at ' + Math.round(row.d) + ' m while using ' + row.tactic + '.'
    case 'change':
      return (
        'My confidence in ' +
        feature(row.key.split('@')[0]) +
        ' at ' +
        at(row.key) +
        ' went from ' +
        pct(row.prior) +
        ' to ' +
        pct(row.conf) +
        '.'
      )
    case 'habit':
      return actions[row.action] + ' paid off on average over ' + row.n + ' attempts.'
    case 'tip':
      return (
        'Word of ' +
        feature(row.kind) +
        ' at ' +
        at(row.spot) +
        ' went from ' +
        row.chain.toReversed().map(riderName).join(' to ') +
        '.'
      )
    case 'steps':
      return 'I planned ' + row + ' steps down the course.'
    case 'hazards':
      return 'I marked ' + row + ' likely hazards on the course.'
    case 'skill':
      return 'My skill rating is ' + pct(row) + '.'
  }
}

// The public snapshot belongs to a field. Each rider contributes only
// its own private facts. Neither graph receives rows from the other.
export async function readDossiers(engine, minds, paddock) {
  const [report, ...rows] = await Promise.all([
    paddockReport(engine, paddock),
    ...minds.map((mind) => readSnapshot(engine, mind.handle, [[dossier, { run: mind.run }]])),
  ])
  const reports = rows.map((snapshot, i) => {
    const facts = snapshot?.[0]?.[0]
    return facts ? dossierLines(facts, report?.tips.get(minds[i].id)) : null
  })
  return { web: report?.web, reports }
}

export async function readDossier(engine, mind, paddock) {
  if (!engine || !isOpen(mind)) return null
  const { reports } = await readDossiers(engine, [mind], paddock)
  return reports[0]
}

function dossierLines(facts, tip) {
  const lines = []
  for (const kind of ['grudge', 'tip', 'tactic', 'change', 'scar', 'habit', 'hazards', 'steps', 'skill']) {
    if (lines.length >= 5 || (lines.length >= 3 && ['hazards', 'steps', 'skill'].includes(kind))) break
    const row = kind === 'tip' ? tip : facts[kind]
    if (row != null) lines.push({ kind, row, text: dossierText(kind, row) })
  }
  return lines
}
