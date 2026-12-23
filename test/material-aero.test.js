import test from 'node:test'
import assert from 'node:assert/strict'
import { aeroAcceleration, airStep, atmosphere } from '../packages/physics/air.js'
import { balls, golfWithAero, simulateShot } from '../packages/physics/engine.js'

const raw = { dragBase: 0.24, dragSpin: 0.5, dragSlow: 0.08, liftSpin: 1.5, liftLimit: 3 }
const launch = { speed: 125, loft: 15, direction: 3, spin: 2200, axis: -8 }

test('The optional spin drag curve preserves linear profiles, spinless flight and launch', () => {
  const run = (ball, spin = launch.spin) => simulateShot({ launch: { ...launch, spin }, ball })
  const linear = golfWithAero(raw),
    zero = golfWithAero({ ...raw, dragLimit: 0 }),
    curved = golfWithAero({ ...raw, dragLimit: 2 })
  const a = run(linear),
    b = run(zero),
    c = run(curved)
  assert.deepEqual(a.positions_m, b.positions_m)
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(a.launch, c.launch)
  assert.notEqual(a.summary.carryM, c.summary.carryM)
  // Contact can impart spin to a spinless launch, so only compare through first landing.
  assert.deepEqual(run(linear, 0).events[0], run(curved, 0).events[0])
  assert.equal(Object.hasOwn(balls.golf.aero, 'dragLimit'), false)
})

test('Spin drag grows monotonically with diminishing slope, independently of lift', () => {
  const base = golfWithAero(raw),
    curved = golfWithAero({ ...raw, dragLimit: 2 })
  const vx = 40
  const force = (ball, ratio) => aeroAcceleration(ball.aero, [vx, 0, 0], [0, -1, 0], vx * ratio, 1)
  const drag = (ratio) => -force(curved, ratio)[0] / vx ** 2
  for (const r of [0, 0.1, 0.2, 0.3, 0.5, 0.6]) {
    assert.equal(force(base, r)[2], force(curved, r)[2])
    assert.ok(Math.abs(drag(r) - drag(0) - (raw.dragSpin * r) / (1 + 2 * r)) < 1e-12)
    assert.ok(drag(r) > 0)
  }
  assert.ok(drag(0.2) > drag(0.1))
  assert.ok(drag(0.2) - drag(0.1) < drag(0.1) - drag(0))
  assert.equal(drag(1), drag(0.6))
})

test('Reject invalid drag saturation at the calibration and force boundaries', () => {
  const { aero } = balls.golf
  const state = { time: 0, position: [0, 0, 0], velocity: [10, 0, 0], omega: [0, 0, 0] }
  for (const dragLimit of [null, NaN, Infinity, -0.1, 6.01, '1']) {
    assert.throws(() => golfWithAero({ ...raw, dragLimit }), /Invalid golf calibration/)
    const ball = { ...balls.golf, aero: { ...aero, dragLimit } }
    assert.throws(() => airStep(ball, state, atmosphere(), 1 / 480), /drag saturation/)
  }
  assert.equal(golfWithAero({ ...raw, dragLimit: 6 }).aero.dragLimit, 6)
  assert.throws(
    () => golfWithAero({ ...raw, dragLimit: 2, carry: 200 }),
    /Invalid golf calibration/,
  )
  const { dragBase, ...incomplete } = raw
  assert.throws(() => golfWithAero({ ...incomplete, dragLimit: 1 }), /Invalid golf calibration/)
})

test('Low-spin lift has a localized peak, no drag coupling and zero effect at zero spin', () => {
  const extra = { liftLow: 3, liftScale: 0.025 }
  const force = (ratio, coefficients) =>
    aeroAcceleration(
      golfWithAero({ ...raw, ...coefficients }).aero,
      [50, 0, 0],
      [0, -1, 0],
      50 * ratio,
      1,
    )
  const difference = (ratio) => {
    const before = force(ratio, {}),
      after = force(ratio, extra)
    assert.deepEqual(force(ratio, { ...extra, liftLow: 0 }), before)
    assert.equal(after[0], before[0])
    return (after[2] - before[2]) / 2500
  }
  assert.equal(difference(0), 0)
  assert.ok(Math.abs(difference(0.025) - (3 * 0.025) / Math.E) < 1e-14)
  assert.ok(difference(0.025) > difference(0.008))
  assert.ok(difference(0.025) > difference(0.06))
  assert.ok(difference(0.5) < 1e-8)
})

test('Both lift parameters are required and bounded even with a custom ball', () => {
  const extra = { liftLow: 3, liftScale: 0.025 }
  assert.throws(() => golfWithAero({ ...raw, ...extra, liftLow: 6.1 }), RangeError)
  for (const bad of [
    { liftLow: 1 },
    { liftScale: 0.025 },
    ...[null, -0.01, 9.1, NaN, '2'].map((liftLow) => ({ ...extra, liftLow })),
    ...[0, 0.004, 0.051, Infinity, undefined].map((liftScale) => ({ ...extra, liftScale })),
  ]) {
    assert.throws(() => golfWithAero({ ...raw, ...bad }), RangeError)
    assert.throws(
      () => aeroAcceleration({ ...balls.golf.aero, ...bad }, [30, 0, 0], [0, 1, 0], 1, 1),
      RangeError,
    )
  }
})
