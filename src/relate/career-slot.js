// Opens the career store once, lazily (#70, ADR 0047): never on the title screen, first at a
// heat's results or when the player asks to back up, restore or delete it (#73). main.js creates the slot
// only with Relate on (./engine.js), and `load` is its import of src/relate/career.js, so the
// client and the worker stay out of the offline file.

export const NOTICES = Object.freeze({
  lost: 'Your career history was cleared by the browser. Restore a backup, or start again.',
})

// Which kinds of store have held a heat in this browser: 'durable', 'memory'. The key is the browser's own
// and no part of the profile, which travels to other browsers and which an open tab may save as it was
// before a deletion. It is read afresh each time, since another tab may have changed it.
export const HISTORY_KEY = 'glacier.career.v1'
const KINDS = ['durable', 'memory']

function watch({ storage, data }) {
  const read = () => {
    try {
      const kept = JSON.parse(storage.getItem(HISTORY_KEY))
      return Array.isArray(kept) ? KINDS.filter((kind) => kept.includes(kind)) : null
    } catch {
      return null
    }
  }
  const write = (kinds) => {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(kinds))
    } catch {
      // Blocked or full. A career cleared later then goes unnoticed.
    }
  }
  // Earlier versions kept these as flags in the profile. They are taken over once, and stay there unread
  // until a deletion.
  if (storage && read() === null) write(KINDS.filter((kind) => data.onboarding['history-' + kind]))
  const held = () => read() ?? []
  return {
    held,
    set(kind, on) {
      const kinds = held()
      if (kinds.includes(kind) !== on) write(on ? [...kinds, kind] : kinds.filter((k) => k !== kind))
    },
    write,
  }
}

// `profile` is the player profile (ADR 0034); `storage` is navigator.storage; `onLine` hears the
// settings line whenever it changes, and `onNotice` a message the player should see once.
export function careerSlot(
  load,
  { profile, storage = globalThis.navigator?.storage, onLine = () => {}, onNotice = () => {} },
) {
  let opening = null
  let line = null
  let module = null
  let checked = false
  // Whether a deletion in this visit left a copy behind.
  let left = false
  const flag = (name) => {
    const flags = profile.data.onboarding
    if (flags[name]) return false
    flags[name] = true
    profile.save()
    return true
  }
  const history = watch(profile)
  const tell = (handler, text) => {
    try {
      handler(text)
    } catch (error) {
      console.warn('Career listener failed', error)
    }
  }
  function show(text) {
    if (text === line) return
    line = text
    tell(onLine, text)
  }
  // Once per page load: a career that held heats in this same kind of store and now opens empty
  // was cleared by the browser. A durable store and the in-memory fallback keep separate copies,
  // and an unreadable earlier dump is still in IndexedDB, so neither of those counts. Say so once;
  // the watch starts again with the next heat written.
  async function checkLoss(career) {
    if (checked || career.status === 'none') return
    checked = true
    if (!history.held().includes(career.status) || career.saved === false) return
    const [counts] = (await career.call('career.counts')) ?? []
    if (counts?.heats !== 0) return
    history.set(career.status, false)
    show(NOTICES.lost)
    tell(onNotice, NOTICES.lost)
  }
  // Resolves to the career, whose status may be 'none', or to null when the module fails to load.
  function open() {
    opening ??= load()
      .then(async (loaded) => {
        module = loaded
        const career = await loaded.openCareer({ onChange: (c) => show(loaded.careerLine(c)) })
        show(loaded.careerLine(career))
        await checkLoss(career)
        return career
      })
      .catch((error) => {
        console.warn('Career unavailable', error)
        show('Career unavailable.')
        return null
      })
    return opening
  }
  const usable = (career) => career && career.status !== 'none'
  // A deletion the player asks for tries again when another tab held the career last time.
  async function retry() {
    const career = await open()
    if (career?.status !== 'none' || career.reason !== 'locked') return career
    opening = null
    return open()
  }
  function refusal(career) {
    if (usable(career)) return null
    if (career?.reason === 'locked')
      return { error: 'Another tab holds the career. Close it, then delete the history here.' }
    return { error: 'The career is unavailable.' }
  }
  return {
    open,
    // At a heat's results: opens the career and records that one exists. Resolves to the career, as
    // open() does.
    async afterHeat() {
      const career = await open()
      if (usable(career)) flag('career')
      return career
    },
    // Once the whole field has finished (#71): writes the heat from its capture
    // (src/heat-capture.js's captureHeat), with the tour stop's `site` when the heat ran from one.
    // Resolves to the heat's number, or null when nothing was written.
    async recordHeat(capture, { site = null, story = null } = {}) {
      const career = await open()
      if (!usable(career) || career.readOnly) return null
      const n = await module.recordHeat(career, module.heatRecord(capture, { site, story }))
      if (n == null) return null
      // Only a heat that reached storage counts: a memory career whose save failed is gone at the
      // next visit, and that is not the browser clearing it.
      if (career.saved !== false) history.set(career.status, true)
      return n
    },
    // The career as backup text, or null when there is no career to back up: none open, or one
    // that holds no heat yet.
    async backup() {
      const career = await open()
      const file = usable(career) ? await career.exportFile() : null
      if (!file?.nodes?.some((n) => n.label === 'Heat')) return null
      // The player shows that the career matters to them, so ask the browser to keep it, once per
      // browser profile. Firefox asks the player in turn, which nothing else should set off.
      if (flag('persist'))
        storage?.persist?.()?.catch?.(() => {
          /* The career stays losable; the backup is the defence (#73). */
        })
      return JSON.stringify(file)
    },
    // Checks a backup's text before anything changes. Resolves to { ok, reason } and, when ok, the
    // backup's { heats, riders } and the current career's as `current`.
    async check(text) {
      const career = await open()
      if (!usable(career) || !module) return { ok: false, reason: 'The career is unavailable.' }
      if (career.readOnly)
        return { ok: false, reason: 'This career was saved by a newer version of the game.' }
      const result = module.checkBackup(text)
      if (!result.ok) return result
      const [counts] = (await career.call('career.counts')) ?? []
      return { ...result, current: { heats: counts?.heats ?? 0, riders: counts?.riders ?? 0 } }
    },
    // Replaces the career with a backup's text. Resolves to { counts } or { error }.
    async restore(text) {
      const career = await open()
      if (!usable(career)) return { error: 'The career is unavailable.' }
      const result = await career.importFile(text)
      if (result.counts) {
        if (result.counts.heats === 0) history.set(career.status, false)
        else if (career.saved !== false) history.set(career.status, true)
      }
      return result
    },
    // What a deletion would take: { heats, riders, empty }, or { error }. empty: there is nothing, not
    // even a copy that this visit cannot open.
    async holds() {
      const career = await retry()
      const refused = refusal(career)
      if (refused) return refused
      const [counts] = (await career.call('career.counts')) ?? []
      const { heats = 0, riders = 0 } = counts ?? {}
      const empty = !!counts && !heats && career.saved !== false && !left && !history.held().length
      return { heats, riders, empty }
    },
    // Deletes the career, in whichever store it is, and the watch for a browser that clears it. The
    // watch ends first: the page may close before the answer, and the next visit would blame the
    // browser. Resolves to { left } as career.clear() does, or to { error }.
    async clear() {
      const career = await retry()
      const refused = refusal(career)
      if (refused) return refused
      const kinds = history.held()
      history.write([])
      const result = await module.clearCareer(career)
      // A heat that was still being written has left its mark meanwhile, and went with the rest.
      history.write(result.error ? [...new Set([...kinds, ...history.held()])] : [])
      left = !!result.left
      // An earlier version, if the player goes back to one, still reads its flags and would blame the browser.
      const flags = profile.data.onboarding
      const old = KINDS.map((kind) => 'history-' + kind).filter((name) => flags[name])
      if (!result.error && old.length) {
        for (const name of old) delete flags[name]
        profile.save()
      }
      return result
    },
  }
}
