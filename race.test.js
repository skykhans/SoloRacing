import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from './src/race.js'
import { length, track, targetSpeed } from './src/track.js'

const dt = 1 / 120
const gas = { gas: true, turn: 0 }

test('the grid wraps onto the same road without counting a lap', () => {
  const race = new Race({ solo: true, laps: 1 })
  const before = track(-3), after = track(length - 3)
  assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < 1e-6)
  for (let i = 0; i < 120; i++) race.update(dt, gas)
  assert.ok(race.player.distance > 0)
  assert.equal(race.times.length, 0)
  assert.equal(race.others.length, 0)
})

test('barrier contact slows the car and recovery does not skip distance', () => {
  const race = new Race({ solo: true, laps: 1 })
  Object.assign(race.player, { speed: 50, angle: .3, lane: 9.24 })
  race.update(dt, gas)
  assert.ok(race.player.speed < 26 && race.player.lane < 9.25)
  const { distance } = race.player
  race.resetCar()
  assert.equal(race.player.distance, distance)
  assert.equal(race.player.lane, 0)
  assert.equal(race.player.speed, 0)
})

test('rivals scale with difficulty and move ahead of a stationary player', () => {
  const leads = [0,1,2].map(difficulty => {
    const race = new Race({ difficulty, laps: 1 })
    for (let i = 0; i < 600; i++) race.update(dt, { turn: 0 })
    assert.equal(race.place, 6)
    return race.others[0].distance
  })
  assert.ok(leads[2] > leads[1] && leads[1] > leads[0])
})

test('a complete two-lap race ranks drivers and freezes time on finish', () => {
  const race = new Race({ difficulty: 1, laps: 2 })
  const p = race.player
  for (let i = 0; i < 180 / dt && !race.finished; i++) {
    const brake = p.speed > targetSpeed(p.distance, 18)
    const yaw = track(p.distance + 9).bend * p.speed
    const turn = Math.sign(Math.round((yaw * .15 - p.lane * .065 - p.angle * .4) * (1 + .017 * p.speed) / .38))
    race.update(dt, { gas: !brake, brake, turn })
  }
  assert.equal(race.place, 1)
  assert.equal(race.times.length, 2)
  const total = race.times[0] + race.times[1]
  race.update(dt, gas)
  assert.equal(race.elapsed, total)
})
