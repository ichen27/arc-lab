import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { simulate, initial, limits, clubs, sample, foot, yard, mph, rad } from '../src/physics.js'
import { csv } from '../src/export.js'

const run = (changes = {}) => simulate({ ...initial, ...changes })
const close = (a, b, tolerance = 1e-7) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' should be within ' + tolerance + ' of ' + b)
test('Reference agreement with the public flat fairway game at b877b4e', () => {
  const records = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url), 'utf8'))
  for (const { launch, carry, total, peak, offline, hang } of records) {
    const s = run(launch)
    close(s.carry * yard, carry)
    close(s.total * yard, total)
    close(s.height * foot, peak)
    close(s.hang, hang)
    close(s.offline * yard, offline)
  }
})
for (const engine of ['Dimple', 'Cannon']) {
  test(engine + ' gravity-only flight agrees with analytic projectile within one step', () => {
    const s = run({ engine, drag: 0, lift: 0, spin: 7500, axis: 42, wind: 25 })
    const speed = initial.speed * mph,
      a = initial.loft * rad
    close(s.hang, (2 * speed * Math.sin(a)) / initial.gravity, 0.0101)
    close(s.carry * yard, (speed ** 2 * Math.sin(2 * a)) / initial.gravity, 0.71)
    close(s.offline, 0)
  })
  test(engine + ' spin and wind mirror laterally', () => {
    const a = run({ engine, axis: 15, wind: 4, bearing: 90 }),
      b = run({ engine, axis: -15, wind: 4, bearing: -90 })
    close(a.offline, -b.offline)
    close(a.carry, b.carry)
    assert.ok(a.offline > 0)
    assert.ok(run({ engine, lift: 0 }).height < run({ engine }).height)
    assert.ok(run({ engine, wind: 12, bearing: 180 }).carry < run({ engine }).carry)
  })
  test(
    engine + ' every preset starts at the origin, lands and rolls in chronological order',
    () => {
      for (const [speed, loft, spin] of Object.values(clubs)) {
        const s = run({ engine, speed, loft, spin })
        assert.equal(s.path[0].t, 0)
        assert.equal(s.path[0].z, 0)
        assert.equal(s.first.z, 0)
        assert.ok(s.end.t > s.hang)
        assert.ok(s.total >= s.carry)
        assert.equal(s.end.z, 0)
        assert.ok(
          s.path.every(
            (q, i) =>
              q.z >= 0 && Object.values(q).every(Number.isFinite) && (!i || q.t > s.path[i - 1].t),
          ),
        )
      }
    },
  )
}
test('Two numerical steppers, same aerodynamic model', () => {
  const a = run(),
    b = run({ engine: 'Cannon' })
  assert.notEqual(a.carry, b.carry)
  close(a.carry, b.carry, 1)
})
test('Surface choice affects roll without changing carry', () => {
  const fair = run(),
    sand = run({ surface: 'Bunker' })
  close(fair.carry, sand.carry)
  assert.ok(fair.total > sand.total)
})
test('Scrubbing interpolates samples and clamps at endpoints', () => {
  const { path } = run()
  assert.equal(sample(path, -1), path[0])
  assert.equal(sample(path, 999), path.at(-1))
  close(sample(path, 0.005).x, path[1].x / 2)
})
test('Each setting is bounded and invalid inputs are rejected', () => {
  for (const [key, [min, max]] of Object.entries(limits)) {
    for (const value of [NaN, Infinity, min - 1, max + 1, null, '10'])
      assert.throws(() => run({ [key]: value }), RangeError)
    for (const value of [min, max]) assert.ok(Number.isFinite(run({ [key]: value }).total))
  }
  for (const key of ['surface', 'engine'])
    assert.throws(() => run({ [key]: 'constructor' }), RangeError)
})
test('CSV includes both independent series and the settings used for each shot', () => {
  const a = run(),
    b = run({ engine: 'Cannon', axis: 12 })
  const rows = csv(a, b).trim().split('\r\n')
  assert.equal(rows.length, a.path.length + b.path.length + 1)
  assert.equal(rows.filter((r) => r.includes(',landing,')).length, 2)
  assert.ok(rows[1].endsWith(',Dimple'))
  assert.ok(rows.at(-1).endsWith(',Cannon'))
  assert.ok(rows.every((r) => r.split(',').length === rows[0].split(',').length))
})
