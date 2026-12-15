import assert from 'node:assert/strict'
import test from 'node:test'
import { ballRadius as r, clubs, initial, simulate, surfaces } from '../src/physics.js'
import { packShot, unpackShot } from '../packages/physics/contract.js'
import { groundShot, groundTests, rebound } from '../packages/physics/ground.js'
import { weatherShot } from '../packages/physics/weather.js'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} differs from ${b}`)

test('contact can reverse translation under backspin, or accelerate it under topspin', () => {
  const v = Object.freeze([2, 0, -15])
  const back = rebound(v, [0, -1000, 0])
  const top = rebound(v, [0, 1000, 0])
  assert.ok(back.velocity[0] < 0)
  assert.ok(top.velocity[0] > v[0])
  for (const x of [back, top]) {
    assert.ok(x.afterJ < x.beforeJ)
    close(x.velocity[0], r * x.omega[1])
    close(x.velocity[1], -r * x.omega[0])
  }
})

test('a glancing contact caps the friction impulse while conserving its angular effect', () => {
  const { velocity: v, omega: w } = rebound([40, 30, -1], [0, 0, 0])
  const dx = v[0] - 40 / 1.03,
    dy = v[1] - 30 / 1.03
  close(Math.hypot(dx, dy), 0.36 * (1 + v[2]))
  close(0.4 * r * w[0], dy)
  close(0.4 * r * w[1], -dx)
  assert.ok(v[0] - r * w[1] > 0)
  assert.ok(v[1] + r * w[0] > 0)
})

test('bad inputs fail before calculating a rebound', () => {
  assert.throws(() => rebound([1, 0, 1], [0, 0, 0]), /descending/)
  assert.throws(() => rebound([1, 0, -1], [0, 0, NaN]), /finite/)
  assert.throws(() => rebound([1, 0, -1], [0, 0, 0], 'constructor'), /surface/)
})

test('both steppers preserve flight exactly and dissipate all landing energy on every surface', () => {
  for (const engine of ['Dimple', 'Cannon'])
    for (const surface of Object.keys(surfaces)) {
      for (const [speed, loft, spin] of Object.values(clubs)) {
        const input = { ...initial, engine, surface, speed, loft, spin, axis: 17, direction: -8 }
        const standard = simulate(input)
        const shot = groundShot(input)
        const n = standard.path.indexOf(standard.first) + 1
        assert.deepEqual(shot.path.slice(0, n), standard.path.slice(0, n))
        assert.equal(shot.profile, 'Experimental turf')
        assert.equal(shot.end.speed, 0)
        assert.equal(shot.end.z, 0)
        assert.ok(shot.end.t > shot.first.t && shot.end.t < 125)
        const copy = unpackShot(packShot(shot))
        assert.equal(copy.profile, shot.profile)
        assert.equal(copy.total, shot.total)
        const { contacts, skidLossJ, rollLossJ } = shot.ground
        assert.ok(contacts.length > 0 && contacts.length < 16)
        assert.ok(skidLossJ >= 0 && rollLossJ >= 0)
        let loss = skidLossJ + rollLossJ
        for (const [i, c] of contacts.entries()) {
          assert.ok(c.absorbedJ >= 0)
          loss += c.absorbedJ
          if (i > 0) {
            const prior = contacts[i - 1]
            close(c.beforeJ, prior.afterJ)
            close(c.t - prior.t, (2 * prior.velocity[2]) / input.gravity)
          }
        }
        close(contacts[0].beforeJ, loss)
      }
    }
})

test('weather and launch stay frozen while comparing two surfaces', () => {
  const input = { ...initial, wind: 12, direction: 16 }
  const weather = weatherShot(input, { altitudeM: 1200, shearExponent: 0.2 })
  const before = structuredClone(weather)
  const shot = groundShot({ ...input, surface: 'Bunker' }, weather)
  assert.deepEqual(weather, before)
  assert.equal(shot.first, weather.first)
  assert.equal(shot.apex, weather.apex)
  assert.equal(shot.carry, weather.carry)
  assert.equal(shot.input.surface, 'Bunker')
  assert.deepEqual(packShot(shot).atmosphere, weather.atmosphere)
})

test('synthetic wedge reverses after the same landing as the pinned shot', () => {
  const [{ current, pinned }] = groundTests()
  assert.equal(current.first, pinned.first)
  assert.ok(current.total < current.carry)
  assert.ok(pinned.total > pinned.carry)
  assert.ok(current.ground.contacts[0].velocity[0] < 0)
  assert.ok(current.ground.contacts.length > 1)
})

test('rotating a low, skidding flight rotates the finish and preserves its energy losses', () => {
  const input = { ...initial, loft: 2, drag: 0, lift: 0, axis: 24, gravity: 3.71 }
  const straight = groundShot(input)
  const turned = groundShot({ ...input, direction: 30 })
  const c = Math.cos(Math.PI / 6),
    s = Math.sin(Math.PI / 6)
  close(turned.end.x, c * straight.end.x - s * straight.end.y)
  close(turned.end.y, s * straight.end.x + c * straight.end.y)
  assert.ok(straight.ground.skidLossJ > 1)
  close(turned.ground.skidLossJ, straight.ground.skidLossJ)
  close(turned.ground.rollLossJ, straight.ground.rollLossJ)
})
