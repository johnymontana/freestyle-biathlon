import test from 'node:test'
import assert from 'node:assert/strict'
import { careerSettings } from '../src/relate/career-settings.js'
import { riders } from '../src/rivals/cast.js'

class Element {
  children = []
  textContent = ''
  append(...children) {
    this.children.push(...children)
  }
  after(...siblings) {
    this.siblings = siblings
  }
  setAttribute(name, value) {
    this[name] = value
  }
  focus() {}
}

test('forgetting one rival or everyone requires confirmation and clears only the selected session rows', async (t) => {
  const before = globalThis.document
  globalThis.document = { createElement: () => new Element() }
  t.after(() => {
    if (before) globalThis.document = before
    else delete globalThis.document
  })
  const after = new Element()
  const saved = []
  const local = []
  let restored = false
  const slot = {
    forgetRivals: async (id) => {
      saved.push(id)
      return true
    },
  }
  careerSettings(slot, after, (id, imported = false) => {
    local.push(id)
    restored = imported
  })
  const [, , picker, question, confirmation, status, , controls] = after.siblings
  const [choose, one, all] = controls.children
  const [remove, cancel] = confirmation.children
  choose.value = riders[0].id
  one.onclick()
  assert.ok(question.textContent.includes(riders[0].name))
  cancel.onclick()
  assert.deepEqual(saved, [])
  all.onclick()
  choose.onchange()
  await remove.onclick()
  assert.deepEqual(saved, [])
  one.onclick()
  await remove.onclick()
  assert.deepEqual(saved, [riders[0].id])
  assert.match(status.textContent, /results kept/)
  all.onclick()
  await remove.onclick()
  assert.deepEqual(local, [riders[0].id, null])
  assert.deepEqual(local, saved)

  // A file choice supersedes even a pending deletion.
  slot.check = async () => ({ ok: false, reason: 'Bad backup' })
  all.onclick()
  await picker.onchange({ target: { files: [{ text: async () => '' }] } })
  await remove.onclick()
  assert.equal(status.textContent, 'Bad backup')
  assert.equal(saved.length, 2)
  slot.forgetRivals = async () => false
  one.onclick()
  await remove.onclick()
  assert.equal(local.length, 2)
  assert.match(status.textContent, /Unable/)
  assert.equal(restored, false)
  slot.check = async () => ({ ok: true, counts: { heats: 2, riders: 3 }, current: { heats: 1, riders: 2 } })
  slot.restore = async () => ({ counts: { heats: 2, riders: 3 } })
  await picker.onchange({ target: { files: [{ text: async () => 'backup' }] } })
  await remove.onclick()
  assert.equal(restored, true)
  assert.equal(local.at(-1), null)
})
