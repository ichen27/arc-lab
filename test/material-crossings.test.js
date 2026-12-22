import assert from 'node:assert/strict'
import test from 'node:test'
import { materials } from '../packages/physics/contact.js'
import { balls, createShot, hz, simulateShot } from '../packages/physics/engine.js'
import { mph } from '../packages/physics/equipment.js'
import { followGround, section } from '../packages/physics/terrain.js'

const launch = { speed: 160, loft: 0, spin: 0, direction: 0, axis: 0 }
const air = { density: 0 }
const barrier = (x, material = 'pad') => ({ normal: [-1, 0, 0], point: [x, 0, 0], material })

test('The live barrier description follows successful replacements and removal', () => {
  const shot = createShot({ launch, air, heightM: 1, barrier: barrier(5) })
  shot.step()
  shot.setBarrier(barrier(2, 'screen'))
  assert.deepEqual(shot.properties.barrier, { ...barrier(2), material: materials.screen })
  assert.throws(() => shot.setBarrier(barrier(0.05)), RangeError)
  assert.equal(shot.properties.barrier.point[0], 2)
  shot.setBarrier(null)
  assert.equal(shot.properties.barrier, null)
})

test('A sphere moving along a touching plane slides without a new impact', () => {
  const input = { launch: { ...launch, direction: 90 }, air, heightM: 1 }
  const a = simulateShot({ ...input, barrier: barrier(balls.golf.radiusM) })
  const b = simulateShot(input)
  assert.ok(a.events.every((e) => e.kind === 'ground'))
  assert.equal(a.summary.hangS, b.summary.hangS)
  assert.ok(a.positions_m.every(([x]) => Math.abs(x) < 1e-8))
})

test('A fully inelastic normal impact settles against the wall without a duplicate bounce', () => {
  const ball = { ...balls.golf, material: { ...materials.cover, restitution: 0 } }
  const wall = barrier(1, { ...materials.pad, restitution: 0 })
  for (const wind of [
    [0, 0, 0],
    [10, 0, 0],
  ]) {
    const r = simulateShot({
      launch,
      heightM: 1,
      air: { wind },
      ball,
      barrier: wall,
      surface: { ...materials.fairway, restitution: 0 },
    })
    assert.deepEqual(
      r.events.map((e) => e.kind),
      ['barrier', 'ground'],
    )
    assert.ok(r.positions_m.every(([x]) => x <= 1 - ball.radiusM + 1e-8))
    assert.ok(Math.abs(r.events[0].outgoing[0]) < 1e-10)
  }
})

test('Fast flight hits the first narrow ridge even when both tick endpoints are clear', () => {
  for (const sign of [1, -1]) {
    const terrain = [
      [0, -0.05],
      [0.05, 0.01],
      [0.09, -0.05],
      [0.11, 0.02],
      [0.125, -0.05],
      [100, -0.05],
    ].map(([x, z]) => [sign * x, z])
    if (sign < 0) terrain.reverse()
    const s = createShot({ launch: { ...launch, direction: sign > 0 ? 0 : 180 }, air, terrain })
    s.step()
    const [hit] = s.events
    assert.equal(hit?.kind, 'ground')
    assert.ok(hit.time > 0 && hit.time < 1 / hz)
    const [x, , z] = hit.position
    assert.ok(sign * x > 0 && sign * x < 0.05)
    assert.ok(Math.abs(z + 0.05 - 1.2 * sign * x) < 1e-9)
    assert.ok(Math.abs(sign * x - launch.speed * mph * hit.time) < 1e-9)
  }
})

test('Extra flat terrain vertices leave a free flight unchanged', () => {
  const input = { launch: { ...launch, loft: 8 }, air }
  const flat = simulateShot(input),
    sampled = simulateShot({
      ...input,
      terrain: [
        [0, 0],
        [0.025, 0],
        [0.05, 0],
        [0.1, 0],
        [300, 0],
      ],
    })
  assert.ok(Math.abs(flat.summary.carryM - sampled.summary.carryM) < 1e-7)
  assert.ok(Math.abs(flat.summary.totalM - sampled.summary.totalM) < 1e-7)
})

test('A ball sliding down an inclined wall can settle in the corner without repeated impacts', () => {
  const angle = -Math.PI / 180
  const normal = [-Math.cos(angle), 0, Math.sin(angle)]
  const ball = { ...balls.golf, material: { ...materials.cover, restitution: 0 } }
  const r = simulateShot({
    launch,
    heightM: 1,
    air: { wind: [10, 0, 0] },
    ball,
    barrier: { ...barrier(1, { ...materials.pad, restitution: 0 }), normal },
    surface: { ...materials.fairway, restitution: 0 },
  })
  assert.deepEqual(
    r.events.map((e) => e.kind),
    ['barrier', 'ground'],
  )
  for (const [x, , z] of r.positions_m) {
    assert.ok(z >= -1 - 1e-8)
    assert.ok((x - 1) * normal[0] + z * normal[2] >= ball.radiusM - 1e-8)
  }
})

// A straight slope with no rolling losses has constant acceleration. Sliding
// puts all potential energy into translation, rolling also spins up the ball.
for (const rolling of [false, true]) {
  test(`A ${rolling ? 'rolling' : 'frictionless'} sphere on a grade conserves mechanical energy`, () => {
    const material = {
      ...materials.cover,
      friction: rolling ? 0.5 : 0,
      rollingResistance: 0,
      rollDragPerM: 0,
    }
    const ball = { ...balls.golf, material }
    const g = 9.81,
      dt = 1 / hz
    const k = rolling ? ball.inertiaFactor : 0
    for (const grade of [-0.1, 0.1]) {
      const at = section([
        [-1, -grade],
        [0, 0],
        [1, grade],
      ])
      const a = (-g * grade) / ((1 + grade ** 2) * (1 + k))
      let state = { time: 0, position: [0, 0, 0], velocity: [0, 0, 0], omega: [0, 0, 0] }
      for (let i = 1; i <= 48; i++) {
        state = followGround(ball, state, { at, material }, g, dt)
        const t = i * dt
        assert.ok(Math.abs(state.position[0] - (a * t ** 2) / 2) < 1e-12)
        assert.ok(Math.abs(state.velocity[0] - a * t) < 1e-12)
        const velocity = state.velocity[0] * Math.hypot(1, grade)
        const spin = state.omega[1] * ball.radiusM
        assert.ok(Math.abs(spin - (rolling ? velocity : 0)) < 1e-12)
        const energy = (velocity ** 2 + ball.inertiaFactor * spin ** 2) / 2 + g * state.position[2]
        assert.ok(Math.abs(energy) < 1e-12)
      }
    }
  })
}

test('Rolling resistance holds a shallow grade and acts for the entire tick on a steeper one', () => {
  const material = { ...materials.cover, rollingResistance: 0.025, rollDragPerM: 0 }
  const ball = { ...balls.golf, material }
  const g = 9.81,
    dt = 1 / hz
  for (const grade of [0.04, 0.1]) {
    const at = section([
      [0, 0],
      [1, -grade],
    ])
    const state = { time: 0, position: [0, 0, 0], velocity: [0, 0, 0], omega: [0, 0, 0] }
    const next = followGround(ball, state, { at, material }, g, dt)
    const a =
      (g * Math.max(0, grade / (1 + ball.inertiaFactor) - 2 * material.rollingResistance)) /
      (1 + grade ** 2)
    assert.ok(Math.abs(next.velocity[0] - a * dt) < 1e-12)
    assert.ok(Math.abs(next.position[0] - (a * dt ** 2) / 2) < 1e-12)
    if (!a) assert.equal(Math.hypot(...next.omega), 0)
  }
})

test('A slow uphill roll stops within one tick without gaining potential energy', () => {
  const material = { ...materials.cover, rollingResistance: 0.025, rollDragPerM: 0 }
  const ball = { ...balls.golf, material }
  const grade = 0.04,
    g = 9.81,
    dt = 1 / hz,
    vx = 1e-4
  const at = section([
    [0, 0],
    [1, grade],
  ])
  const state = {
    position: [0, 0, 0],
    velocity: [vx, 0, vx * grade],
    omega: [0, (vx * Math.hypot(1, grade)) / ball.radiusM, 0],
    time: 0,
  }
  const next = followGround(ball, state, { at, material }, g, dt)
  const a =
    (g * (grade / (1 + ball.inertiaFactor) + 2 * material.rollingResistance)) / (1 + grade ** 2)
  assert.equal(next.time, dt)
  assert.equal(Math.hypot(...next.velocity), 0)
  assert.ok(Math.abs(next.position[0] - (vx * vx) / (2 * a)) < 1e-15)
})
