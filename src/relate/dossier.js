// The rider's first-person debrief. Keep each source row with its line
// for inspection. Only the corroborated tip chain comes from the paddock.
import { STEP } from '../terrain.js'
import { isOpen, readSnapshot } from './seed.js'
import { reportRow } from './paddock.js'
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

export async function readDossier(engine, mind, paddock) {
  if (!engine || !isOpen(mind)) return null
  const [rows] = (await readSnapshot(engine, mind.handle, [[dossier, { run: mind.run }]])) ?? []
  const facts = rows?.[0]
  if (!facts) return null
  const tip = await reportRow(engine, paddock, 'tradedTip', { id: mind.id })
  if (tip) {
    const source = await reportRow(engine, paddock, 'tipChain', { key: tip.key })
    // Without a public origin the direct trade still has two known ends.
    facts.tip = { ...tip, chain: source?.chain ?? [tip.to, tip.from] }
  }
  const lines = []
  for (const kind of ['grudge', 'tip', 'tactic', 'change', 'scar', 'habit', 'hazards', 'steps', 'skill']) {
    if (lines.length >= 5 || (lines.length >= 3 && ['hazards', 'steps', 'skill'].includes(kind))) break
    const row = facts[kind]
    if (row != null) lines.push({ kind, row, text: dossierText(kind, row) })
  }
  return lines
}
