export function shootNextTarget(race) {
  if (race.phase === 'range' && !race.cooldown) race.shoot(race.targets.indexOf(false))
}
