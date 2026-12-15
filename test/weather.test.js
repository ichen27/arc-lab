import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packShot, unpackShot, validateTest } from '../packages/physics/contract.js'
import {
  normalizeAtmosphere,
  weatherAir,
  weatherShot,
  weatherTests,
} from '../packages/physics/weather.js'
import { initial, simulate } from '../src/physics.js'

const close = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be near ${expected}`)

test('Atmosphere keeps validated settings and only one source of pressure', () => {
  const defaults = { altitudeM: 0, temperatureC: 15, humidityPct: 0, shearExponent: 0 }
  assert.deepEqual(normalizeAtmosphere(), defaults)
  const raw = Object.freeze({ pressureHpa: 900, humidityPct: 65, extra: 'omit' })
  const shot = weatherShot(initial, raw)
  assert.deepEqual(shot.input, initial)
  assert.equal(shot.profile, 'Weather study')
  assert.deepEqual(shot.atmosphere, {
    pressureHpa: 900,
    temperatureC: 15,
    humidityPct: 65,
    shearExponent: 0,
  })
  assert.deepEqual(normalizeAtmosphere(shot.atmosphere), shot.atmosphere)
  for (const invalid of [null, [], '900', { altitudeM: 0, pressureHpa: 900 }])
    assert.throws(() => weatherShot(initial, invalid))
  for (const [field, min, max] of [
    ['altitudeM', -500, 5000],
    ['pressureHpa', 500, 1100],
    ['humidityPct', 0, 100],
    ['temperatureC', 0, 50],
    ['shearExponent', 0, 0.5],
  ]) {
    for (const value of [min - 0.1, max + 0.1, NaN, Infinity, null, String(min)])
      assert.throws(() => weatherAir({ [field]: value }), RangeError)
    for (const value of [min, max]) assert.ok(weatherAir({ [field]: value }).density > 0)
  }
})

test('Estimated pressure follows the U.S. Standard Atmosphere at geometric elevations', () => {
  close(weatherAir().density, 1.225, 0.00002)
  // Recover pressure from the dry gas law at the chosen local temperature.
  // PDAS Table 2 (SI) lists pressures in Pa rounded to whole numbers.
  for (const [altitudeM, pressure] of [
    [-500, 107477],
    [0, 101325],
    [1000, 89876],
    [5000, 54048],
  ]) {
    const density = weatherAir({ altitudeM, temperatureC: 25 }).density
    close(density * 287.05 * 298.15, pressure, 1.1)
  }
  assert.equal(weatherAir({ pressureHpa: 1013.25 }).density, weatherAir({ altitudeM: 0 }).density)
})

test('Water vapor displaces dry air at fixed station pressure', () => {
  const dry = weatherAir().density
  const saturated = weatherAir({ humidityPct: 100 }).density
  // FAO-56 Example 3 gives 1.705 kPa saturation vapor pressure at 15 °C.
  close(saturated, ((101325 - 1705) / 287.05 + 1705 / 461.5) / 288.15, 0.000003)
  assert.ok(saturated < dry)
  close(weatherAir({ humidityPct: 50 }).density, (dry + saturated) / 2)
  assert.ok(weatherAir({ temperatureC: 30 }).density < dry)
})

test('Power-law wind is anchored at 10 m and bounded outside the flight region', () => {
  const uniform = weatherAir().windFactor
  const shear = weatherAir({ shearExponent: 0.5 }).windFactor
  for (const z of [0, 10, 40]) assert.equal(uniform(z), 1)
  assert.equal(shear(10), 1)
  assert.equal(shear(2.5), 0.5)
  assert.equal(shear(40), 2)
  assert.ok(shear(0) > 0 && shear(0) < shear(2.5))
  assert.equal(shear(-1), shear(0))
  assert.equal(shear(1000), shear(100))
})

for (const engine of ['Dimple', 'Cannon']) {
  test(engine + ' scales lift and drag with density and preserves gravity-only motion', () => {
    const launch = { ...initial, engine, wind: 8, bearing: 90, direction: 5, axis: 12 }
    const weather = { pressureHpa: 840, humidityPct: 70, temperatureC: 25 }
    const shot = weatherShot(launch, weather)
    const scale = weatherAir(weather).density / 1.184
    const control = simulate({ ...launch, drag: 100 * scale, lift: 100 * scale })
    for (const key of ['carry', 'offline', 'height', 'hang']) close(shot[key], control[key])
    assert.ok(shot.offline > 0)
    const ballistic = { ...launch, drag: 0, lift: 0 }
    const changed = weatherShot(ballistic, { ...weather, shearExponent: 0.3 })
    assert.deepEqual(changed.path, simulate(ballistic).path)
  })

  test(engine + ' samples the local headwind during low and high flights', () => {
    for (const loft of [5, 18]) {
      const launch = { ...initial, engine, loft, wind: 15, bearing: 180 }
      const uniform = weatherShot(launch)
      const shear = weatherShot(launch, { shearExponent: 1 / 7 })
      if (loft === 5) {
        assert.ok(shear.apex.z < 10)
        assert.ok(shear.carry > uniform.carry)
      } else {
        assert.ok(shear.apex.z > 30)
        assert.ok(shear.carry < uniform.carry)
      }
    }
  })
}

test('Each weather comparison changes only one atmospheric setting', () => {
  const examples = weatherTests()
  assert.equal(examples.length, 2)
  for (const [i, { name, notes, current, pinned }] of examples.entries()) {
    assert.ok(name.length <= 80 && notes.length <= 500)
    assert.deepEqual(current.input, pinned.input)
    const changed = Object.keys(current.atmosphere).filter(
      (key) => current.atmosphere[key] !== pinned.atmosphere[key],
    )
    assert.deepEqual(changed, [i === 0 ? 'pressureHpa' : 'shearExponent'])
    assert.notEqual(current.carry, pinned.carry)
    for (const shot of [current, pinned]) {
      assert.equal(shot.profile, 'Weather study')
      assert.equal(shot.end, shot.path.at(-1))
      assert.ok(shot.path.includes(shot.first) && shot.path.includes(shot.apex))
      assert.deepEqual(weatherShot(shot.input, shot.atmosphere), shot)
    }
  }
})

test('Lower pressure can improve driver carry but shorten a slower, low shot', () => {
  const [{ current, pinned }] = weatherTests()
  assert.ok(current.carry > pinned.carry)
  const low = { ...initial, speed: 85, loft: 10, spin: 3500 }
  const thin = weatherShot(low, current.atmosphere)
  const dense = weatherShot(low, pinned.atmosphere)
  assert.ok(thin.hang < dense.hang)
  assert.ok(thin.carry < dense.carry)
})

test('A portable comparison preserves station and elevation settings and both recorded flights', () => {
  const current = weatherShot(initial, { pressureHpa: 850, temperatureC: 28, humidityPct: 70 })
  const pinned = weatherShot(initial, { altitudeM: 1450, shearExponent: 1 / 7 })
  const json = (value) => JSON.parse(JSON.stringify(value))
  const record = json({
    schema: 'arc-lab/test-v1',
    name: 'Two sources of pressure',
    current: packShot(current),
    pinned: packShot(pinned),
  })
  record.current.atmosphere.extra = 'omit'
  const saved = validateTest(record)
  for (const [key, flight] of Object.entries({ current, pinned })) {
    const restored = unpackShot(saved[key])
    assert.deepEqual(restored, json(flight))
    assert.deepEqual(packShot(restored), saved[key])
    assert.equal(restored.first, restored.path[saved[key].first])
    assert.equal(restored.apex, restored.path[saved[key].apex])
  }
  record.pinned.atmosphere.pressureHpa = 850
  assert.throws(() => validateTest(record), /pressure or elevation/)
  record.current.atmosphere.humidityPct = 200
  assert.throws(() => unpackShot(record.current), /humidity/)
})
