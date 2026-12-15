import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliveryBasis, predictDelivery } from '../src/delivery-model.js'
import { stock, profiles, chipExample } from '../src/impact.js'

const example = stock('7 Iron')
const { even, odd } = deliveryBasis(example)
const low = [60, 10, -7, -5, -5, -10, -12]
const high = [90, 35, 5, 5, 5, 10, 12]
function fixture() {
  return {
    schema: 'arc-lab/delivery-v1',
    low,
    high,
    support: { '7 Iron': { count: 20, low, high } },
    weights: Array.from({ length: 7 }, (_, i) =>
      Array([2, 4, 6].includes(i) ? odd.length : even.length).fill(0.01),
    ),
  }
}
test('Only club measurements influence the delivery estimate', () => {
  const model = fixture()
  const baseline = predictDelivery(example, model)
  assert.equal(baseline.prediction, 'estimated')
  const extra = {
    ...example,
    speed: 20,
    loft: 25,
    direction: 13,
    axis: 12,
    spin: 3333,
    carry: 700,
    wind: 8,
  }
  assert.deepEqual(predictDelivery(extra, model), baseline)
  model.weights[0][0] += 0.1
  const next = predictDelivery(example, model)
  assert.notEqual(next.speed, baseline.speed)
  assert.equal(next.carry, baseline.carry)
  assert.equal(next.offline, baseline.offline)
})
test('The learned correction is undiminished inside the pooled domain and tapers beyond it', () => {
  const model = fixture()
  for (const clubSpeed of [70, 90, 110]) {
    const d = { ...example, clubSpeed }
    const base = predictDelivery(d, model)
    const changed = fixture()
    changed.weights[0][0] += 0.05
    const gain = predictDelivery(d, changed).speed - base.speed
    assert.ok(Math.abs(gain - clubSpeed * 0.05 * (clubSpeed > 90 ? 0.5 : 1)) < 1e-8)
    assert.equal(base.prediction, clubSpeed > 90 ? 'extrapolated' : 'estimated')
  }
})
test('Mirroring the delivery reflects start, axis and offline but preserves carry and speed', () => {
  const model = fixture()
  model.low = [60, 10, -7, -3, -2, -4, -12]
  const launch = (sign) =>
    predictDelivery({ ...example, face: sign * 8, path: -sign, side: sign * 7 }, model)
  const left = launch(-1),
    right = launch(1)
  for (const k of ['speed', 'spin', 'loft', 'carry']) assert.equal(left[k], right[k])
  for (const k of ['axis', 'direction', 'offline']) assert.equal(left[k], -right[k])
})
test('All clubs and chip have finite estimates with sparse clubs explicitly flagged', () => {
  const model = fixture()
  model.support['7 Iron'].count = 9
  for (const d of [...Object.keys(profiles).map(stock), chipExample]) {
    const { prediction, ...r } = predictDelivery(d, model)
    assert.equal(prediction, 'extrapolated')
    assert.ok(Object.values(r).every(Number.isFinite))
    assert.ok(Math.abs(r.offline) <= r.carry)
  }
})
test('A missing or invalid measurement cannot become a stock prediction', () => {
  for (const patch of [
    { club: 'other' },
    { attack: null },
    { height: undefined },
    { side: 32, height: 15 },
    { path: Infinity },
    { clubSpeed: 0 },
  ]) {
    assert.throws(() => predictDelivery({ ...example, ...patch }, fixture()), RangeError)
  }
  assert.throws(() => predictDelivery(example, {}), /model/)
})
