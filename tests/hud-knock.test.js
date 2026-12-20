import test from 'node:test'
import assert from 'node:assert/strict'
import { KNOCK_WINDOW, knockNotice } from '../src/hud/knock.js'

test('a knockdown in the air joins the wipeout it brings on landing, and nothing joins it twice', () => {
  // Knocked down in the air at 10 s: the wipeout comes on landing, 1.8 s later.
  let { msg, knock } = knockNotice(null, 'knockdown', 'Rider Five knocked you down', 10, true)
  assert.equal(msg, 'Rider Five knocked you down')
  ;({ msg, knock } = knockNotice(knock, 'fall', 'Wipeout', 11.8))
  assert.equal(msg, 'Rider Five knocked you down · Wipeout')
  assert.equal(knock, null)
  // A later fall stands alone.
  assert.equal(knockNotice(knock, 'fall', 'Wipeout', 12).msg, 'Wipeout')
})

test('a fall joins a shove only in the same tick, and a knockdown the player landed never later', () => {
  const shove = knockNotice(null, 'shove', 'You shoved Rider Five', 5).knock
  assert.equal(knockNotice(shove, 'fall', 'Wipeout', 5).msg, 'You shoved Rider Five · Wipeout')
  assert.equal(knockNotice(shove, 'fall', 'Wipeout', 5.5).msg, 'Wipeout')
  const landed = knockNotice(null, 'knockdown', 'You knocked Rider Five down', 5, false).knock
  assert.equal(knockNotice(landed, 'fall', 'Wipeout', 6).msg, 'Wipeout')
  // A knockdown of the player joins only within the window.
  const mine = knockNotice(null, 'knockdown', 'Rider Five knocked you down', 5, true).knock
  assert.equal(knockNotice(mine, 'fall', 'Wipeout', 5 + KNOCK_WINDOW).msg, 'Wipeout')
  // Other notices pass through and keep the last knock.
  assert.deepEqual(knockNotice(mine, 'gem', 'Crystal', 6), { msg: 'Crystal', knock: mine })
})
