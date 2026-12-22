import test from 'node:test'
import assert from 'node:assert/strict'
import { createShot, simulateShot, balls, hz } from '../packages/physics/engine.js'
import { mph } from '../packages/physics/equipment.js'
import { stock } from '../src/impact.js'
const delivery = stock('7 Iron')
const barrier = (distance, material = 'pad') => ({
  normal: [-1, 0, 0],
  point: [distance, 0, 0],
  material,
})
const launch = { speed: 160, loft: 5, spin: 0, axis: 0, direction: 0 }
const near = (x, y, tol = 1e-7) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
test('Both clock modes share every key including contacts and final rest', () => {
  for (const ball of ['golf', 'foam']) {
    const input = { delivery, ball, barrier: barrier(2), surface: 'wood' }
    const a = simulateShot(input),
      live = createShot(input)
    const keys = [live.state.position]
    for (let i = 1; !live.done; i++) {
      live.step()
      if (i % 2 === 0 || live.done) keys.push(live.state.position)
    }
    assert.deepEqual(keys, a.positions_m)
    assert.deepEqual(live.events, a.events)
    assert.deepEqual(live.state.velocity.map(Math.abs), [0, 0, 0])
    assert.deepEqual(live.state.omega.map(Math.abs), [0, 0, 0])
    assert.deepEqual(
      a.events.slice(0, 3).map((e) => e.kind),
      ['club', 'barrier', 'ground'],
    )
    assert.ok(a.events.every((e) => e.beforeJ + 1e-9 >= e.afterJ && e.lossJ >= 0))
    assert.deepEqual(a.events[1].omegaOut.map(Math.sign), a.events[2].omegaIn.map(Math.sign))
    assert.ok(Math.hypot(...a.events[1].omegaOut) > 0)
    assert.deepEqual(simulateShot({ ...input, fps: 30 }).events, a.events)
  }
})

test('At 160 mph a sphere contacts a repositioned wall exactly between the first two ticks', () => {
  const live = createShot({ launch, air: { density: 0 }, heightM: 1, barrier: barrier(3) })
  live.step()
  live.setBarrier(barrier(0.23))
  live.step()
  const [hit] = live.events
  assert.equal(hit.kind, 'barrier')
  near(hit.position[0], 0.23 - balls.golf.radiusM)
  near(
    hit.time,
    (0.23 - balls.golf.radiusM) / (launch.speed * mph * Math.cos((5 * Math.PI) / 180)),
    1e-10,
  )
  assert.ok(hit.time > 1 / hz && hit.time < 2 / hz && live.state.velocity[0] < 0)
  assert.throws(() => live.setBarrier(barrier(0.01)), /intersects/)
})

test('Swapping ball properties changes impact and flight. Fixed launch isolates flight', () => {
  const golf = simulateShot({ delivery }),
    foam = simulateShot({ delivery, ball: 'foam' })
  assert.notEqual(golf.launch.speed, foam.launch.speed)
  const fixed = simulateShot({ launch: golf.launch, ball: 'foam' })
  near(fixed.launch.speed, golf.launch.speed)
  assert.ok(fixed.summary.carryM < golf.summary.carryM)
  assert.equal(fixed.events[0].kind, 'ground')
  const custom = simulateShot({ delivery, ball: { ...balls.golf, massKg: 0.03 } })
  assert.ok(custom.launch.speed > golf.launch.speed)
  const hard = simulateShot({ delivery, barrier: barrier(3, 'concrete') })
  const soft = simulateShot({ delivery, barrier: barrier(3, 'screen') })
  assert.deepEqual(hard.events[1].incoming, soft.events[1].incoming)
  assert.ok(hard.events[1].restitution > soft.events[1].restitution)
})
test('Ascending terrain advances contact and keeps the supported center on the section', () => {
  const level = simulateShot({ delivery }),
    hill = simulateShot({
      delivery,
      terrain: [
        [-2, 0],
        [0, 0],
        [250, 10],
      ],
    })
  assert.ok(hill.summary.hangS < level.summary.hangS)
  assert.ok(hill.events[1].normal[0] < 0)
  const [x, , z] = hill.positions_m.at(-1)
  near(z, 0.04 * x)
  assert.ok(hill.positions_m.every(([x, , z]) => z >= 0.04 * x - 1e-7))
})
test('Invalid combinations and missing material names fail closed', () => {
  for (const input of [
    { launch, delivery },
    {},
    { launch, air: { gravity: 0 } },
    { launch, ball: 'unknown' },
    { launch, barrier: barrier(0) },
    { delivery, surface: '__proto__' },
    {
      delivery,
      terrain: [
        [0, 0],
        [0, 2],
      ],
    },
    { launch, fps: 13 },
  ])
    assert.throws(() => simulateShot(input), RangeError)
})
