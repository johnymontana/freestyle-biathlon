// Opens the career store once, lazily (#70, ADR 0047): never on the title screen, first at a
// heat's results. main.js creates the slot only behind __RELATE__ and ?relate=1, and `load` is its
// import of src/relate/career.js, so the client and the worker stay out of the offline file.

// `profile` is the player profile (ADR 0034); `storage` is navigator.storage; `onLine` hears the
// settings line whenever it changes.
export function careerSlot(load, { profile, storage = globalThis.navigator?.storage, onLine = () => {} }) {
  let opening = null
  let line = null
  const flag = (name) => {
    if (profile.data.onboarding[name]) return false
    profile.data.onboarding[name] = true
    profile.save()
    return true
  }
  function show(text) {
    if (text === line) return
    line = text
    try {
      onLine(text)
    } catch (error) {
      console.warn('Career line failed', error)
    }
  }
  // Resolves to the career, whose status may be 'none', or to null when the module fails to load.
  function open() {
    opening ??= load()
      .then(async ({ openCareer, careerLine }) => {
        const career = await openCareer({ onChange: (c) => show(careerLine(c)) })
        show(careerLine(career))
        return career
      })
      .catch((error) => {
        console.warn('Career unavailable', error)
        show('Career unavailable.')
        return null
      })
    return opening
  }
  return {
    open,
    // After a completed heat: asks once per browser profile for persistent storage, while the
    // results screen is still the player's last action, then opens the career and records that one
    // exists.
    async afterHeat() {
      if (flag('persist'))
        storage?.persist?.()?.catch?.(() => {
          /* The career stays losable; backups are the defence (#73). */
        })
      const career = await open()
      if (career && career.status !== 'none') flag('career')
      return career
    },
  }
}
