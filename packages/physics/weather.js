import { ballRadius, initial, simulate } from '../../src/physics.js'
import { normalizeAtmosphere, weatherDensity, windFactor } from './air.js'

export { normalizeAtmosphere }

function airFor(settings) {
  return {
    density: weatherDensity(settings),
    windFactor: (heightM) => windFactor(heightM, ballRadius, settings.shearExponent),
  }
}

export function weatherAir(raw) {
  return airFor(normalizeAtmosphere(raw))
}

export function weatherShot(input, raw) {
  const atmosphere = normalizeAtmosphere(raw)
  return { ...simulate(input, airFor(atmosphere)), profile: 'Weather study', atmosphere }
}

export function weatherTests() {
  const base = { pressureHpa: 1013.25, temperatureC: 20, humidityPct: 50, shearExponent: 0 }
  const headwind = { ...initial, loft: 18, wind: 15, bearing: 180 }
  return [
    {
      name: 'Driver · Lower station pressure',
      notes:
        'Station pressure falls from 1013.25 hPa (pinned) to 850 hPa. Both shots use still air at 20 °C and 50% relative humidity. Watch how lower air density affects both lift and drag.',
      current: weatherShot(initial, { ...base, pressureHpa: 850 }),
      pinned: weatherShot(initial, base),
    },
    {
      name: 'Driver · Headwind and wind shear',
      notes:
        'Both drives launch at 18° into a 15 mph headwind at 10 m, with 1013.25 hPa, 20 °C and 50% relative humidity. The pinned wind is uniform. The current wind uses a 1/7 shear exponent, weaker below 10 m and stronger above it.',
      current: weatherShot(headwind, { ...base, shearExponent: 1 / 7 }),
      pinned: weatherShot(headwind, base),
    },
  ]
}
