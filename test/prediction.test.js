import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareShot, predictLanding } from '../src/prediction.js'
import { spinComparison } from '../src/comparison.js'
import { initial, simulate } from '../src/physics.js'
import { example, impactShot } from '../src/impact.js'
import { unpackShot, validateTest } from '../packages/physics/contract.js'
import { csv } from '../src/export.js'

const model = {
  aero: [0.22, 0.18, 0.1, 1.6, 3],
  center: [158, 12, 0, 2650, 0],
  scale: [20, 10, 5, 1000, 5],
  low: [60, 5, -12, 1500, -45],
  high: [170, 45, 15, 9000, 45],
  correction: [1, 1, 1, 120, 1].map((v) => [v, 0, 0, 0, 0, 0]),
  residual: [[[2, 1, 1, 1], 1, 0.1]],
}
const input = initial

test('Any launch creates three controlled paths and a separately identified prediction', () => {
  const t = compareShot({ input }, model)
  const { reference, current, pinned, trackman } = t
  assert.deepEqual(pinned.input, input)
  assert.deepEqual(current.input, { ...input, spin: 2770, axis: 1 })
  assert.deepEqual(trackman.input, {
    ...input,
    speed: 159,
    loft: 13,
    direction: 1,
    spin: 2770,
    axis: 1,
  })
  assert.equal(reference.prediction, 'estimated')
  assert.equal(unpackShot(pinned).carry, simulate(input, undefined, model.aero).carry)
  assert.notEqual(unpackShot(trackman).carry, reference.carry)
  assert.ok(spinComparison(current, pinned, trackman))
  assert.ok(!spinComparison({ ...current, input }, pinned, trackman))
  assert.throws(() => validateTest({ ...t, reference: { ...reference, prediction: 'measured' } }))
  const rows = csv(...[current, pinned, trackman].map(unpackShot), reference)
  assert.match(rows, /predicted_launch,/)
  assert.match(rows, /predicted_spin,/)
  assert.doesNotMatch(rows, /\ntrackman,/)
})
test('Weather, turf and solver edits reach every path and leave the standard target fixed', () => {
  const base = compareShot({ input }, model)
  const changed = compareShot(
    { input: { ...input, wind: 8, engine: 'Cannon' }, atmosphere: { altitudeM: 1000 }, turf: true },
    model,
  )
  assert.deepEqual(changed.reference, base.reference)
  for (const key of ['pinned', 'current', 'trackman']) {
    const flight = changed[key]
    assert.equal(flight.input.engine, 'Cannon')
    assert.equal(flight.atmosphere.altitudeM, 1000)
    assert.ok(flight.ground)
    assert.notEqual(unpackShot(flight).offline, unpackShot(base[key]).offline)
  }
  const { prediction, ...recorded } = base.reference
  const replay = compareShot({ input: { ...input, drag: 95 }, recorded }, model)
  assert.deepEqual(replay.reference, recorded)
  assert.equal(replay.trackman.input.drag, 95)
  assert.equal(replay.trackman.input.spin, recorded.spin)
})
test('Club delivery belongs to the Dimple launch and survives the saved experiment', () => {
  const launch = impactShot(input, example)
  const t = compareShot(launch, model)
  assert.equal(t.pinned.delivery.club, '7 Iron')
  assert.equal(t.pinned.input.speed, launch.input.speed)
  assert.equal(t.current.delivery, undefined)
  assert.deepEqual(validateTest(JSON.parse(JSON.stringify(t))), t)
})
test('The estimator flags unsupported training ranges and mirrors signed curve', () => {
  assert.equal(
    compareShot({ input: { ...input, speed: 190 } }, model).reference.prediction,
    'extrapolated',
  )
  const left = predictLanding({ speed: 100, loft: 20, direction: -3, spin: 4000, axis: -12 }, model)
  const right = predictLanding({ speed: 100, loft: 20, direction: 3, spin: 4000, axis: 12 }, model)
  assert.equal(left.carry, right.carry)
  assert.equal(left.offline, -right.offline)
})

test('Changing the launch solver does not change a club-only estimate or the landing marker', () => {
  const deliveryModel = {
    schema: 'arc-lab/delivery-v1',
    low: [15, 4, -15, -20, -20, -32, -17],
    high: [135, 67, 12, 20, 20, 32, 17],
    weights: Array.from({ length: 7 }, (_, i) => Array([2, 4, 6].includes(i) ? 12 : 19).fill(0)),
    support: {},
  }
  const a = compareShot({ input, delivery: example }, model, deliveryModel)
  const b = compareShot(
    { input: { ...input, speed: 112, spin: 2500, wind: 10 }, delivery: example },
    model,
    deliveryModel,
  )
  assert.equal(a.reference.method, 'delivery')
  assert.equal(a.reference.prediction, 'extrapolated')
  assert.deepEqual(a.reference, b.reference)
  assert.notEqual(a.pinned.input.speed, b.pinned.input.speed)
  assert.notDeepEqual(a.trackman.path, b.trackman.path)
  assert.ok(spinComparison(b.current, b.pinned, b.trackman))
  const source = { ...a.reference }
  delete source.method
  delete source.prediction
  assert.deepEqual(
    compareShot({ input, recorded: source, delivery: example }, model, deliveryModel).reference,
    source,
  )
  assert.throws(() => validateTest({ ...b, reference: { ...source, method: 'delivery' } }))
})
