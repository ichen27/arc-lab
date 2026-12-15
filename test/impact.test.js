import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  strike,
  angles,
  example,
  stock,
  contact,
  impactShot,
  profiles,
  deliveryLimits,
} from '../src/impact.js'
import { initial, simulate } from '../src/physics.js'
import { csv } from '../src/export.js'

const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const iron = stock('7 Iron')
const run = (d, env = {}) => impactShot({ ...initial, ...env }, d)

test('Face to path is signed and spin loft uses both planes', () => {
  near(angles(iron).spinLoft, 29)
  near(angles(example).faceToPath, 1.6)
  near(angles(example).spinLoft, 30.339958739)
  near(angles({ ...example, face: 10.2, path: 8.6 }).spinLoft, angles(example).spinLoft)
  assert.ok(angles({ ...iron, face: 8 }).spinLoft > 29)
  near(angles({ ...iron, dynamicLoft: 7, attack: 7 }).spinLoft, 0, 1e-5)
})

test('Example agrees with the public Dimple impact function, including signs and units', () => {
  const { input, delivery } = run(example)
  near(input.speed, 122.540598283826)
  near(input.loft, 20.276979704)
  near(input.direction, -0.071319654)
  near(input.spin, 4947.7950009234)
  near(input.axis, 3.050328369)
  near(delivery.smash, input.speed / 92.2)
})
test('Each stock delivery launches into either engine without changing the input', () => {
  for (const club of Object.keys(profiles)) {
    const d = Object.freeze(stock(club))
    for (const engine of ['Dimple', 'Cannon']) {
      const s = run(d, { engine })
      assert.ok(s.carry > 0 && s.total >= s.carry)
      assert.equal(s.input.engine, engine)
      near(s.offline, 0)
      assert.deepEqual(s.path, simulate({ ...initial, engine, ...strike(d) }).path)
    }
  }
})

test('Pinning captures independent delivery and launch inputs, separate from wind and manual launch', () => {
  const d = { ...example }
  const s = run(d)
  d.face = 5
  const changed = run(d, { wind: 12 })
  assert.equal(s.delivery.face, 0.2)
  assert.notEqual(changed.input.direction, s.input.direction)
  const windy = run(example, { wind: 12, speed: 10, spin: 0 })
  for (const k of ['speed', 'loft', 'spin', 'direction', 'axis']) near(s.input[k], windy.input[k])
  assert.ok(windy.offline > s.offline)
})

test('Changing face or path changes the initial line and curvature independently', () => {
  const straight = strike(iron)
  const open = strike({ ...iron, face: 4 })
  const inside = strike({ ...iron, path: 4 })
  assert.ok(open.direction > inside.direction && inside.direction > straight.direction)
  assert.ok(open.axis > 0 && inside.axis < 0)
  const push = run({ ...iron, face: 4, path: 4 })
  near(push.input.direction, 4)
  near(push.input.axis, 0)
  assert.ok(push.offline > 0)
  const steep = strike({ ...iron, attack: -8 })
  assert.ok(steep.loft < straight.loft && steep.spin > straight.spin)
})

test('Equally off-center strikes lose speed and mirror gear effect, with more tilt on driver', () => {
  for (const d of [stock('Driver'), iron]) {
    const center = run(d),
      toe = run({ ...d, side: 20 }),
      heel = run({ ...d, side: -20 })
    near(toe.input.speed, heel.input.speed)
    near(toe.offline, -heel.offline)
    near(toe.input.axis, d.club === 'Driver' ? -10 : -2.4)
    assert.ok(toe.input.speed < center.input.speed && toe.offline < 0)
    const high = strike({ ...d, height: 10 }),
      low = strike({ ...d, height: -10 })
    near(high.speed, low.speed)
    near(low.spin - high.spin, 700)
  }
})

test('Strike area clamps drags to an ellipse, permitting millimeter rounding at the boundary', () => {
  assert.deepEqual(contact(48, 0), { side: 32, height: 0 })
  assert.deepEqual(contact(0, -36), { side: 0, height: -17 })
  for (let x = -100; x <= 100; x += 4)
    for (let y = -100; y <= 100; y += 4) {
      const pt = contact(x, y)
      assert.ok(Number.isFinite(strike({ ...iron, ...pt }).speed))
      assert.ok(Math.hypot(pt.side / 32, pt.height / 17) < 1.04)
    }
})

test('Rejects impossible inputs and unsupported launches without clipping calculated results', () => {
  for (const [key, [min, max]] of Object.entries(deliveryLimits))
    for (const x of [min - 1, max + 1, NaN, null, Infinity, '10'])
      assert.throws(() => run({ ...iron, [key]: x }), RangeError)
  for (const bad of [
    { club: '__proto__' },
    { side: 32, height: 17 },
    { height: NaN },
    { side: -33 },
  ])
    assert.throws(() => run({ ...iron, ...bad }), RangeError)
  assert.throws(() => run({ ...stock('Driver'), face: 20, path: -20 }), /Spin axis/)
  assert.throws(() => run({ ...iron, clubSpeed: 135, dynamicLoft: 5 }), /ball speed/)
})

test('CSV records the actual delivery for each comparison and leaves manual entries empty', () => {
  const a = run(example),
    b = run({ ...example, side: 18, height: -4 })
  for (const other of [b, simulate(initial)]) {
    const rows = csv(a, other)
      .trim()
      .split('\r\n')
      .map((r) => r.split(','))
    const get = (row, key) => rows.at(row)[rows[0].indexOf(key)]
    assert.ok(rows.every((r) => r.length === rows[0].length))
    assert.equal(get(1, 'club'), '7 Iron')
    near(Number(get(1, 'club_speed_mph')), 92.2)
    near(Number(get(1, 'smash_factor')), a.delivery.smash)
    near(Number(get(1, 'face_to_path_deg')), 1.6)
    assert.equal(get(-1, 'toe_mm'), other.delivery ? '18' : '')
    assert.equal(get(-1, 'high_mm'), other.delivery ? '-4' : '')
    assert.equal(get(-1, 'shot'), 'pinned')
  }
})
