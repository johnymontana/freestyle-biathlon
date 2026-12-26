// The career's settings entries (#73): its status line, "Back up career", "Restore career" and
// "Delete history", added under the profile's entries at run time, so index.html and the
// offline file stay as they are. main.js calls this only with Relate on (./engine.js).

const make = (tag, props, ...children) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const describe = ({ heats, riders }) => `${plural(heats, 'heat')} and ${plural(riders, 'rider')}`

// `after` is the element the block follows (the profile's status line, in the settings dialog).
// Returns { line(text) }, which shows the career's settings line, and wires the buttons to `slot`
// (career-slot.js).
export function careerSettings(slot, after) {
  const status = make('p', { id: 'careerStatus' })
  status.setAttribute('role', 'status')
  const backup = make('button', { id: 'backupCareer', type: 'button' }, 'Back up career')
  const restore = make('button', { id: 'restoreCareer', type: 'button' }, 'Restore career')
  const erase = make('button', { id: 'deleteCareer', type: 'button', className: 'quiet' }, 'Delete history')
  const picker = make('input', {
    type: 'file',
    id: 'careerFile',
    accept: 'application/json,.json',
    hidden: true,
  })
  picker.setAttribute('aria-label', 'Career backup file')
  // The confirmation stays in the panel, as buttons, so touch and a controller both reach it.
  const question = make('p')
  const accept = make('button', { id: 'careerYes', type: 'button' })
  const cancel = make('button', { id: 'careerNo', type: 'button' })
  const confirm = make('div', { className: 'setupActions', hidden: true }, accept, cancel)
  const block = [
    make('small', {}, 'Career · Rivals and head-to-head'),
    make('div', { className: 'setupActions' }, backup, restore, erase),
    picker,
    question,
    confirm,
    status,
  ]
  after.after(...block)
  const dialog = after.closest('dialog')

  const say = (text) => (status.textContent = text)
  // What the career says of itself.
  let line = ''
  // What the open question does when the player accepts, and the entry it came from.
  let pending = null
  // Runs one operation at a time: a backup, a file check, a restore or a deletion. The entries stay
  // disabled until it ends, so a second one cannot queue behind a long restore. The first one of a visit
  // opens the career, which takes a moment, so `working` shows until there is something else to say.
  const busy = async (working, fn) => {
    if (backup.disabled) return
    for (const b of [backup, restore, erase, accept]) b.disabled = true
    say(working)
    try {
      await fn()
    } finally {
      if (status.textContent === working) say(line)
      for (const b of [backup, restore, erase, accept]) b.disabled = false
    }
  }
  const close = () => {
    pending = null
    question.textContent = ''
    question.hidden = confirm.hidden = true
  }
  // `quiet` leaves the answer that keeps things as they are the prominent one.
  const ask = (text, { yes, no, from, working, run, quiet = false }) => {
    // The player has left the settings meanwhile.
    if (!dialog.open) return
    pending = { from, working, run }
    accept.className = quiet ? 'quiet' : ''
    question.textContent = text
    accept.textContent = yes
    cancel.textContent = no
    question.hidden = confirm.hidden = false
  }

  backup.onclick = () =>
    busy('Backing up career…', async () => {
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
    close()
    await busy('Checking the backup…', async () => {
      const text = await file.text()
      const checked = await slot.check(text)
      if (!checked.ok) return say(checked.reason)
      ask(
        `Replace this career (${describe(checked.current)}) with the backup (${describe(checked)})? ` +
          'The current career cannot be recovered.',
        {
          yes: 'Replace career',
          no: 'Keep current career',
          from: restore,
          working: 'Restoring career…',
          run: async () => {
            const result = await slot.restore(text)
            say(result.counts ? `Career restored: ${describe(result.counts)}.` : result.error)
          },
        },
      )
    })
    if (pending) accept.focus()
  }
  erase.onclick = async () => {
    close()
    await busy('Opening career history…', async () => {
      const held = await slot.holds()
      if (held.error) return say(held.error)
      if (held.empty) return say('There is no career history to delete.')
      ask(
        `Delete the career history on this device (${describe(held)})? Only a backup can bring it back. ` +
          'Your bests, unlocks and tour progress stay.',
        {
          yes: 'Delete history',
          no: 'Keep history',
          quiet: true,
          from: erase,
          working: 'Deleting career history…',
          run: async () => {
            const { error, left } = await slot.clear()
            if (error) say(error)
            else if (left)
              say('Career history deleted, but an older copy in this browser would not go. Try again.')
            else say('Career history deleted.')
          },
        },
      )
    })
    // The safe answer has the focus, since the press that asked may repeat.
    if (pending) cancel.focus()
  }
  cancel.onclick = () => {
    const from = pending?.from
    close()
    say('Career kept.')
    from?.focus()
  }
  accept.onclick = async () => {
    if (!pending) return
    const { from, working, run } = pending
    close()
    await busy(working, run)
    from.focus()
  }
  // Escape answers an open question before it closes the settings, and a question goes with them if they
  // close all the same. The file picker has a cancel event too, which bubbles.
  dialog.addEventListener('cancel', (e) => {
    if (e.target !== dialog || !pending) return
    e.preventDefault()
    cancel.onclick()
  })
  dialog.addEventListener('close', close)
  close()
  return { line: (text) => say((line = text)) }
}
