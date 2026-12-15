import { ballRadius, initial, simulate } from '../../src/physics.js'

function bounded(value, min, max, field) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw RangeError(`Check ${field}. Expected a number between ${min} and ${max}.`)
  return value
}

// Keep only reproducible inputs. Pressure measured at the station already
// accounts for elevation, so accept just one source of pressure.
export function normalizeAtmosphere(raw = {}) {
  if (!raw || typeof raw !== 'object' || Object.getPrototypeOf(raw) !== Object.prototype)
    throw TypeError('Expected an object for the atmosphere.')
  const { pressureHpa, altitudeM, temperatureC = 15, humidityPct = 0, shearExponent = 0 } = raw
  if (pressureHpa !== undefined && altitudeM !== undefined)
    throw RangeError('Choose station pressure or elevation.')
  return {
    ...(pressureHpa === undefined
      ? { altitudeM: bounded(altitudeM === undefined ? 0 : altitudeM, -500, 5000, 'elevation (m)') }
      : { pressureHpa: bounded(pressureHpa, 500, 1100, 'station pressure (hPa)') }),
    temperatureC: bounded(temperatureC, 0, 50, 'temperature (°C)'),
    humidityPct: bounded(humidityPct, 0, 100, 'relative humidity (%)'),
    shearExponent: bounded(shearExponent, 0, 0.5, 'wind shear exponent'),
  }
}

// U.S. Standard Atmosphere, 1976. Convert geometric elevation to geopotential
// height in km, then use the first layer's temperature gradient only for P.
function standardPressurePa(altitudeM) {
  const altitudeKm = altitudeM / 1000
  const heightKm = altitudeKm / (1 + altitudeKm / 6356.766)
  return 101325 * (1 - (6.5 * heightKm) / 288.15) ** (34.1631947 / 6.5)
}

function airFor({ pressureHpa, altitudeM, temperatureC, humidityPct, shearExponent }) {
  const pressure = pressureHpa === undefined ? standardPressurePa(altitudeM) : 100 * pressureHpa
  const kelvin = 273.15 + temperatureC
  // FAO-56 Eq. 11, expressed in Pa. Dry air and water vapor share the pressure.
  const saturation = 610.8 * Math.exp((17.27 * temperatureC) / (temperatureC + 237.3))
  const vapor = saturation * (humidityPct / 100)
  const density = ((pressure - vapor) / 287.05 + vapor / 461.5) / kelvin

  // The launch input describes wind at 10 m. Bound the power-law extrapolation
  // near the turf and above ordinary golf flights. See docs/weather.md.
  const windFactor = (heightM) =>
    (Math.max(ballRadius, Math.min(heightM, 100)) / 10) ** shearExponent
  return { density, windFactor }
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
