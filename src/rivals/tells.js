import { live } from './intent.js'

const warnings = {
  block: ' is moving to block you',
  shove: ' is lining up a shove',
  slingshot: ' is about to slingshot past you',
}

// A refresh can change the expiry of the held intent. The original warning still
// has its own deadline. Switching targets or tactics always needs a fresh tell.
const matches = (warning, it, t) =>
  live(warning, t) && warning.tactic === it.tactic && warning.target === it.target && t - warning.t <= 1

// One warning per rival in this heat. Start the clock when a decision reaches
// the holder, after its usual lag. A marked intent repeats this on a tape even
// when the player is driven by a script. Old tapes and silent minds stay silent.
export function riderTells(enabled = false) {
  const pending = new Map()
  return {
    take(rider, it, heat) {
      if (
        !it ||
        !(it.tell === true || (enabled && heat.player && heat.player.id === it.target)) ||
        !Object.hasOwn(warnings, it.tactic)
      ) {
        pending.delete(rider.id)
        return it
      }
      const { tactic, target, expiry, reason } = it
      const t = heat.clock
      if (!matches(pending.get(rider.id), it, t)) {
        // A late turn may have too little time left to give fair warning.
        if (live(it, t + 0.5)) {
          pending.set(rider.id, { tactic, target, expiry, t })
          const msg = rider.name + warnings[tactic]
          heat.log(rider, 'tell', msg, { tactic, target, ...(reason !== 'rule' && { reason }) })
          heat.notify(msg, null, 'tell')
        } else pending.delete(rider.id)
      }
      return it.tell === true ? it : Object.freeze({ ...it, tell: true })
    },
    ready(rider, it, heat) {
      if (it?.tell !== true) return true
      const warning = pending.get(rider.id)
      return live(it, heat.clock) && matches(warning, it, heat.clock) && heat.clock - warning.t >= 0.5
    },
  }
}
