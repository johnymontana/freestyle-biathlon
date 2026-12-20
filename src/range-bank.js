import { laneGap, laneSpan, lanes } from './heat.js'
import { targetX } from './race.js'

// Target banks at a range (#264). No DOM, three or audio: world.js draws what this lays out, and
// venue.js places the mats and shelter from the same lanes.
//
// Under rules 1 one bank stands on the course line, BANK_WIDTH across. Under rules with lanes
// every rider shoots at a bank of its own in its own lane, so a lane's bank is scaled down by
// LANE_BANK to fit between its neighbours, and the range camera zooms by RANGE_ZOOM: the
// player's own targets keep LANE_BANK / RANGE_ZOOM of their rules 1 size on screen, and the
// neighbours' nearest targets show at the edges.
export const BANK_WIDTH = 9.6
// Half the width of a target disc, as world.js draws it.
export const TARGET_RADIUS = 0.774
export const LANE_BANK = (0.92 * laneGap) / BANK_WIDTH
export const RANGE_ZOOM = LANE_BANK / 0.8

// The most riders a range lays banks out for: the player and up to seven rivals (MAX_RIVALS in
// src/rivals/field.js and src/frame-trial-heat.js). world.js sizes its instance buffers by it,
// and tests/venue.test.js checks the two agree.
export const MAX_FIELD = 8

// The lane offsets of a field of n riders, left to right: the range mats and, under lanes, the
// banks. Every heat's lanes are a seeded order of these.
export const rangeLanes = (n) => lanes(Math.max(1, n), 0).toSorted((a, b) => a - b)

// The frame posts stand clear of the outermost lane's bank, and with a field the target shelter
// is widened until the inner faces of its side boards, SHELTER_INNER from its middle in
// scripts/venue.py, clear it too.
export const POST_X = laneSpan + 1
export const SHELTER_INNER = 5.05
export const shelterWidth = (n) =>
  n > 1 ? (laneSpan + (LANE_BANK * BANK_WIDTH) / 2 + 0.3) / SHELTER_INNER : 1

// Where a lane's targets stand across the course: target i of the bank at lane x.
export const laneTargetX = (x, i) => x + targetX(i) * LANE_BANK

// The lane a rider at x shoots from: the nearest of the field's lanes.
export const laneOf = (lanes, x) =>
  lanes.reduce((best, lane) => (Math.abs(lane - x) < Math.abs(best - x) ? lane : best), lanes[0])

// The range a rider is shooting at or has just left, or -1 off a range: targets stand again once
// the rider skis on.
export const shootingAt = (r) => (r.phase === 'range' ? r.next : r.phase === 'leaving' ? r.next - 1 : -1)
