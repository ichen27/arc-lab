import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packShot, unpackShot, validateTest, demoTests } from '../packages/physics/contract.js'
import { initial, simulate } from '../src/physics.js'
import { example, impactShot } from '../src/impact.js'
import { csv } from '../src/export.js'

const json = (value) => JSON.parse(JSON.stringify(value))
const saved = () => ({
  schema: 'arc-lab/test-v1',
  name: 'Test drive',
  current: packShot(simulate(initial)),
})

test('Portable club and manual shots preserve events, units and CSV through JSON', () => {
  const a = impactShot(initial, { ...example, side: 7, height: -3 })
  const b = simulate({ ...initial, engine: 'Cannon', axis: -15, wind: 12 })
  const record = validateTest(json({ ...saved(), current: packShot(a), pinned: packShot(b) }))
  assert.deepEqual(record.current.delivery, { ...example, side: 7, height: -3 })
  assert.ok(!Object.hasOwn(record.pinned, 'delivery'))
  const current = unpackShot(record.current)
  const pinned = unpackShot(record.pinned)
  assert.equal(current.first, current.path[record.current.first])
  assert.equal(current.apex, current.path[record.current.apex])
  assert.equal(current.end, current.path.at(-1))
  assert.deepEqual(json(current), json({ ...a, profile: 'Arc Lab' }))
  assert.deepEqual(json(pinned), json({ ...b, profile: 'Arc Lab' }))
  assert.equal(csv(current, pinned), csv(a, b))
  assert.deepEqual(packShot(current), record.current)
})

test('Read-only Dimple launches restore the supplied path and independent measurements', () => {
  const current = { ...saved().current, profile: 'Dimple calibrated' }
  current.input.axis = 76.7
  current.path = [
    [0, 0, 0, 0, 52],
    [1, 30, 2, 10, 35],
    [2, 60, 8, 0, 29],
    [3, 68, 10, 0, 0],
  ]
  current.apex = 1
  current.first = 2
  const reference = {
    carry: 80,
    offline: -2,
    spin: 7132,
    axis: -56.1,
    speed: 115,
    loft: 9,
    direction: 2,
  }
  const record = validateTest({ ...saved(), source: 'Dimple replay', current, reference })
  assert.deepEqual(record.reference, reference)
  const shot = unpackShot(record.current)
  assert.equal(shot.input.axis, 76.7)
  assert.equal(shot.first.x, 60)
  assert.equal(shot.profile, 'Dimple calibrated')
  assert.deepEqual(packShot(shot), current)
  assert.equal(simulate(current.input).input.axis, 76.7)
  assert.throws(
    () => unpackShot({ ...current, input: { ...current.input, axis: 96 }, profile: 'Arc Lab' }),
    /axis/,
  )
})

test('Validation creates a clean snapshot and keeps private fields out of serialized tests', () => {
  const original = saved()
  const raw = JSON.parse('{"__proto__":{"flag":true},"secret":"private"}')
  const value = {
    ...raw,
    ...json(original),
    name: ' Test drive ',
    notes: 'First line\nSecond line',
  }
  value.current = {
    ...raw,
    ...value.current,
    input: { ...value.current.input, ...raw, aero: [1, 2, 3] },
  }
  value.pinned = value.current
  const clean = validateTest(value)
  assert.equal(clean.name, 'Test drive')
  assert.equal(clean.notes, value.notes)
  assert.deepEqual(clean.current, original.current)
  assert.doesNotMatch(JSON.stringify(clean), /secret|private|aero|__proto__/)
  value.current.path[0][4] = 0
  clean.pinned.input.speed = 42
  assert.deepEqual(clean.current, original.current)
  assert.ok(!Object.hasOwn(clean, 'reference'))
})

test('Invalid or unbounded test metadata, settings and reference values are rejected', () => {
  const base = saved()
  const reference = { carry: 104, offline: 3, spin: 5432, axis: 12 }
  for (const patch of [
    { schema: 'arc-lab/test-v2' },
    { name: ' ' },
    { name: 'x'.repeat(81) },
    { notes: 'x'.repeat(501) },
    { source: 'x'.repeat(61) },
    { source: 'bad\u0000source' },
    { current: null },
    { pinned: {} },
    { reference: {} },
    { reference: { ...reference, offline: -105 } },
    { reference: { ...reference, axis: 181 } },
    { reference: { ...reference, speed: '93' } },
  ])
    assert.throws(() => validateTest({ ...base, ...patch }))
  const { current } = base
  for (const patch of [
    { speed: null },
    { direction: NaN },
    { spin: Infinity },
    { engine: 'unknown' },
    { surface: 'constructor' },
  ])
    assert.throws(() => unpackShot({ ...current, input: { ...current.input, ...patch } }))
  for (const patch of [
    { club: '__proto__' },
    { side: 32, height: 17 },
    { clubSpeed: 0 },
    { path: '0' },
  ])
    assert.throws(() => unpackShot({ ...current, delivery: { ...example, ...patch } }))
})

test('Reject invalid times, coordinates, sample lengths and landing markers', () => {
  const { current } = saved()
  const path = [
    [0, 0, 0, 40],
    [1, 30, 2, 10, 35],
    [2, 60, 8, 0, 29],
    [3, 68, 10, 0, 0],
  ]
  const clean = { ...current, first: 2, apex: 1, path }
  for (const patch of [
    { path: [] },
    { path: Array(12001) },
    { first: 1.5 },
    { first: 0 },
    { first: 4 },
    { first: 3 },
    { first: 1 },
    { apex: 0 },
    { apex: 3 },
  ])
    assert.throws(() => unpackShot({ ...clean, ...patch }))
  for (const [i, row] of [
    [0, [0, 2, 0, 0, 40]],
    [1, [0, 30, 2, 10, 35]],
    [1, [1, 30, 2, 10]],
    [1, [1, 30, NaN, 10, 35]],
    [1, [1, 30, 2, -2, 35]],
    [2, [2, 60, 8, 0, -1]],
    [3, [3, 68, 10, 1, 0]],
  ]) {
    const invalid = path.slice()
    invalid[i] = row
    assert.throws(() => unpackShot({ ...clean, path: invalid }))
  }
})

test('All five synthetic lessons are independent, portable and illustrate the intended changes', () => {
  const demos = demoTests()
  assert.equal(demos.length, 5)
  assert.equal(new Set(demos.map((d) => d.name)).size, demos.length)
  for (const d of demos) {
    assert.equal(d.source, 'Synthetic')
    assert.ok(d.notes)
    assert.deepEqual(validateTest(json(d)), json(d))
  }
  const [[opposite, center], [toe], [noLift, driver], [wind], [sand]] = demos.map((d) => [
    unpackShot(d.current),
    unpackShot(d.pinned),
  ])
  assert.ok(opposite.input.axis * center.input.axis < 0)
  assert.ok(
    Math.hypot(opposite.first.x - center.first.x, opposite.first.y - center.first.y) < 0.0508,
  )
  assert.equal(toe.delivery.side, 20)
  assert.ok(toe.carry < center.carry)
  assert.ok(noLift.hang < driver.hang)
  assert.ok(wind.offline > driver.offline)
  assert.equal(sand.carry, driver.carry)
  assert.ok(sand.total < driver.total)
  assert.notEqual(demos[0].pinned.path, demos[1].pinned.path)
})

test('Shallow launches have a real landing interval in either stepper', () => {
  for (const engine of ['Cannon', 'Dimple']) {
    const run = simulate({ ...initial, engine, loft: 1, speed: 10, gravity: 18, spin: 0 })
    assert.ok(run.hang > 0 && run.first !== run.path[0])
    assert.ok(unpackShot(packShot(run)).hang > 0)
  }
})

test('Turf and atmosphere diagnostics survive saving, including event spin in CSV', async () => {
  const { groundShot } = await import('../packages/physics/ground.js')
  const { weatherShot } = await import('../packages/physics/weather.js')
  const input = { ...initial, wind: 10, bearing: 180 }
  const s = groundShot(input, weatherShot(input, { altitudeM: 1600, shearExponent: 0.14 }))
  const packed = json(packShot(s))
  const restored = unpackShot(packed)
  assert.deepEqual(restored.ground, json(s.ground))
  assert.deepEqual(restored.atmosphere, s.atmosphere)
  const [names, ...samples] = csv(restored)
    .trim()
    .split('\r\n')
    .map((r) => r.split(','))
  const column = (k) => names.indexOf(k)
  assert.equal(samples[0][column('altitude_m')], '1600')
  assert.equal(samples[0][column('flight_profile')], 'Experimental turf')
  assert.equal(
    samples.filter((s) => s[column('rebound_spin_rpm')]).length,
    s.ground.contacts.length,
  )
  assert.equal(samples.at(-1)[column('airborne_spin_rpm')], '')
  packed.ground.contacts[0].t = 0
  assert.throws(() => unpackShot(packed), /contact/)
})

test('Synthetic strike maps preserve all trials across the shared spatial bins', async () => {
  const { readFileSync } = await import('node:fs')
  const coverage = JSON.parse(
    readFileSync(new URL('../examples/strike-coverage.json', import.meta.url)),
  )
  assert.deepEqual(coverage.thresholds, [6, 4])
  assert.deepEqual(
    coverage.series.map((s) => s.both),
    [0, 16414, 45946],
  )
  for (const s of coverage.series) {
    assert.equal(s.grid.length, 11)
    assert.ok(s.grid.every((row) => row.length === 17))
    assert.ok(s.grid.flat().every((c) => Number.isInteger(c) && c >= 0))
    assert.equal(
      s.grid.flat().reduce((a, b) => a + b),
      s.n,
    )
    assert.equal(s.n, 100000)
  }
})

test('Full TrackMan retains a third independent trajectory and requires all five matching labels', () => {
  const record = saved()
  const trackman = packShot(
    simulate({ ...initial, speed: 140, loft: 14, direction: 4, spin: 3210, axis: 8 }),
  )
  const reference = {
    speed: 140,
    loft: 14,
    direction: 4,
    spin: 3210,
    axis: 8,
    carry: 234,
    offline: 12,
  }
  const test = validateTest({ ...record, trackman, reference })
  assert.deepEqual(packShot(unpackShot(test.trackman)), trackman)
  assert.deepEqual(test.current, record.current)
  assert.match(
    csv(unpackShot(record.current), null, unpackShot(trackman)),
    /\r\ntrackman,0\.000000,/,
  )
  for (const key of ['speed', 'loft', 'direction', 'spin', 'axis']) {
    assert.throws(
      () => validateTest({ ...test, reference: { ...reference, [key]: reference[key] + 1 } }),
      /matching reference/,
    )
  }
  assert.throws(() => validateTest({ ...test, reference: undefined }), /matching reference/)
  assert.throws(() => validateTest({ ...test, trackman: { ...trackman, first: -1 } }))
  assert.equal(validateTest({ ...record, reference }).trackman, undefined)
})
