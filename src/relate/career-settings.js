// The career's settings entries (#73): its status line, "Back up career" and "Restore career",
// added under the profile's entries at run time, so index.html and the offline file stay as they
// are. main.js calls this only behind __RELATE__ and ?relate=1.

import { riders } from '../rivals/cast.js'

const make = (tag, props, ...children) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const describe = ({ heats, riders }) => `${plural(heats, 'heat')} and ${plural(riders, 'rider')}`

// `after` is the element the block follows (the profile's status line). Returns { line(text) },
// which shows the career's settings line, and wires the buttons to `slot` (career-slot.js).
export function careerSettings(slot, after, clear = () => {}) {
  const status = make('p', { id: 'careerStatus' })
  status.setAttribute('role', 'status')
  const backup = make('button', { id: 'backupCareer', type: 'button' }, 'Back up career')
  const restore = make('button', { id: 'restoreCareer', type: 'button' }, 'Restore career')
  const picker = make('input', {
    type: 'file',
    id: 'careerFile',
    accept: 'application/json,.json',
    hidden: true,
  })
  picker.setAttribute('aria-label', 'Career backup file')
  // The confirmation stays in the panel, as buttons, so touch and a controller both reach it.
  const question = make('p')
  const replace = make('button', { type: 'button' }, 'Replace career')
  const cancel = make('button', { type: 'button' }, 'Keep current career')
  const confirm = make('div', { className: 'setupActions', hidden: true }, replace, cancel)
  const block = [
    make('small', {}, 'Career · Rivals and head-to-head'),
    make('div', { className: 'setupActions' }, backup, restore),
    picker,
    question,
    confirm,
    status,
  ]
  const choose = make(
    'select',
    { id: 'memoryRider' },
    ...riders.map(({ id, name }) => make('option', { value: id }, name)),
  )
  choose.setAttribute('aria-label', 'Rival to forget')
  const forget = make('button', { type: 'button' }, 'Forget this rival')
  const all = make('button', { type: 'button' }, 'Forget everyone')
  if (slot.forgetRivals)
    block.push(
      make('small', {}, 'Rider memory'),
      make('div', { className: 'setupActions' }, choose, forget, all),
    )
  after.after(...block)
  question.hidden = true

  const say = (text) => (status.textContent = text)
  let deletion
  let pending = null
  let checked = null
  // Runs one operation at a time: a backup, a file check or a restore. The entries stay disabled
  // until it ends, so a second one cannot queue behind a long restore.
  const busy = async (fn) => {
    if (backup.disabled) return
    for (const b of [backup, restore, replace, choose, forget, all, cancel]) b.disabled = true
    try {
      await fn()
    } finally {
      for (const b of [backup, restore, replace, choose, forget, all, cancel]) b.disabled = false
    }
  }
  const ask = (text) => {
    question.textContent = text
    question.hidden = confirm.hidden = !text
    if (text) replace.focus()
  }

  const forgetQuestion = (id) => {
    const name = id === null ? 'all rivals' : riders.find((r) => r.id === id)?.name
    if (!name || backup.disabled) return
    pending = checked = null
    deletion = id
    replace.textContent = 'Forget permanently'
    cancel.textContent = 'Keep memories'
    ask('Clear learned memories for ' + name + '? Race results will stay. This cannot be undone.')
  }
  forget.onclick = () => forgetQuestion(choose.value)
  all.onclick = () => forgetQuestion(null)
  choose.onchange = () => {
    if (deletion === undefined) return
    deletion = undefined
    ask('')
  }

  backup.onclick = () =>
    busy(async () => {
      const text = await slot.backup()
      if (!text) return say('There is no career to back up.')
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      make('a', { href: url, download: 'glacier-rush-career.json' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      say('Career backed up.')
    })
  restore.onclick = () => picker.click()
  picker.onchange = async (e) => {
    const [file] = e.target.files
    e.target.value = ''
    if (!file) return
    // A new file replaces any question still open, so Replace can only restore the file it names.
    pending = checked = null
    deletion = undefined
    replace.textContent = 'Replace career'
    cancel.textContent = 'Keep current career'
    ask('')
    await busy(async () => {
      const text = await file.text()
      checked = await slot.check(text)
      if (!checked.ok) return say(checked.reason)
      pending = text
    })
    if (pending && checked?.ok)
      ask(
        `Replace this career (${describe(checked.current)}) with the backup (${describe(checked)})? ` +
          'The current career cannot be recovered.',
      )
  }
  cancel.onclick = () => {
    pending = null
    ask('')
    if (deletion !== undefined) {
      deletion = undefined
      say('Memories kept.')
      return forget.focus()
    }
    say('Career kept.')
    restore.focus()
  }
  replace.onclick = async () => {
    const text = pending
    pending = null
    ask('')
    if (deletion !== undefined) {
      const id = deletion
      deletion = undefined
      await busy(async () => {
        try {
          if (!(await slot.forgetRivals(id))) return say('Unable to clear memories in this tab.')
          await clear(id)
          say('Memories cleared. Race results kept.')
        } catch {
          say('Unable to clear memories in this tab.')
        }
      })
      return forget.focus()
    }
    if (!text) return
    say('Restoring career…')
    await busy(async () => {
      const result = await slot.restore(text)
      if (result.counts) await clear(null, true)
      say(result.counts ? `Career restored: ${describe(result.counts)}.` : result.error)
    })
    restore.focus()
  }
  return { line: say }
}
