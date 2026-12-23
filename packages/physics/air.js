// All vectors are [forward, right, up]. SI except weather station inputs.
// Public coefficient curve from the SwingScope flight study. The practice
// ball is an illustrative higher-drag, lower-lift profile pending measurements.
export const golfAero = Object.freeze({
  dragBase: 0.21,
  dragSpin: 0.18,
  dragSlow: 0.1,
  transitionMps: 28,
  liftSpin: 1.6,
  liftLimit: 3,
  spinDecayPerS: 0.04,
})
export const foamAero = Object.freeze({
  ...golfAero,
  dragBase: 0.4,
  dragSpin: 0.12,
  dragSlow: 0.06,
  liftSpin: 0.8,
  spinDecayPerS: 0.18,
})
const referenceDensity = 1.184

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

export function weatherDensity({ pressureHpa, altitudeM, temperatureC, humidityPct }) {
  const pressure = pressureHpa === undefined ? standardPressurePa(altitudeM) : 100 * pressureHpa
  const kelvin = 273.15 + temperatureC
  // FAO-56 Eq. 11, expressed in Pa. Dry air and water vapor share the pressure.
  const saturation = 610.8 * Math.exp((17.27 * temperatureC) / (temperatureC + 237.3))
  const vapor = saturation * (humidityPct / 100)
  return ((pressure - vapor) / 287.05 + vapor / 461.5) / kelvin
}

// The wind vector describes airflow at 10 m. Bound the power law close
// to the turf and above ordinary golf flights. See docs/weather.md.
export function windFactor(heightM, radiusM, shearExponent) {
  return (Math.max(radiusM, Math.min(heightM, 100)) / 10) ** shearExponent
}

function vector(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    Number.isFinite(v[0]) &&
    Number.isFinite(v[1]) &&
    Number.isFinite(v[2])
  )
}

// Return a serializable air profile. Give either density in kg/m³ (0 for
// vacuum) or weather observations. With neither, retain the public baseline.
export function atmosphere(options = {}) {
  const weather = normalizeAtmosphere(options)
  const { density, gravity = 9.80665, wind = [0, 0, 0] } = options
  const measured = ['pressureHpa', 'altitudeM', 'temperatureC', 'humidityPct'].some(
    (field) => options[field] !== undefined,
  )
  if (density !== undefined && measured) throw RangeError('Choose density or weather observations.')
  if (!vector(wind)) throw RangeError('Supply wind as [forward, right, up] in m/s.')
  return {
    gravity: bounded(gravity, 0, 100, 'gravity (m/s²)'),
    wind: [...wind],
    density: measured
      ? weatherDensity(weather)
      : bounded(density === undefined ? referenceDensity : density, 0, 5, 'density (kg/m³)'),
    shearExponent: weather.shearExponent,
  }
}

// Half the air density times projected area per mass. Factor the density
// ratio separately to preserve rounding in older saved comparisons.
export function aeroScale(massKg, radiusM, density = referenceDensity) {
  return (
    ((0.5 * referenceDensity * Math.PI * radiusM * radiusM) / massKg) * (density / referenceDensity)
  )
}

// Air acceleration only. scale = density * frontal area / (2 * mass).
// Keep the legacy percentage controls at unity for property-driven shots.
export function aeroAcceleration(
  aero,
  [x, y, z],
  [a, b, c],
  rimSpeed,
  scale,
  drag = 100,
  lift = 100,
) {
  const { dragBase, dragSpin, dragSlow, transitionMps, liftSpin, liftLimit, dragLimit = 0 } = aero
  if (!Number.isFinite(dragLimit) || dragLimit < 0 || dragLimit > 6)
    throw RangeError('Check drag saturation. Expected a coefficient between 0 and 6.')
  const u = Math.max(1e-7, Math.hypot(x, y, z))
  const ratio = Math.min(0.6, rimSpeed / u)
  // A positive limit lets the extra drag from spin grow more slowly at
  // larger rim-speed ratios. Zero reproduces the original linear curve.
  const spinDrag = (dragSpin * ratio) / (1 + dragLimit * ratio)
  const cd = ((dragBase + spinDrag + dragSlow / (1 + (u / transitionMps) ** 6)) * drag) / 100
  // Local correction to the low-spin lift curve. It vanishes at zero
  // spin, peaks at liftScale and decays at higher rim-speed ratios.
  let liftCoefficient = (liftSpin * ratio) / (1 + liftLimit * ratio)
  if (Object.hasOwn(aero, 'liftLow') || Object.hasOwn(aero, 'liftScale')) {
    const { liftLow, liftScale } = aero
    if (
      !Number.isFinite(liftLow) ||
      liftLow < 0 ||
      // A validated coefficient up to 6 can be scaled to 150% in the editor.
      liftLow > 9 ||
      !Number.isFinite(liftScale) ||
      liftScale < 0.005 ||
      liftScale > 0.05
    )
      throw RangeError('Check low-spin lift and scale.')
    liftCoefficient += liftLow * ratio * Math.exp(-ratio / liftScale)
  }
  const cl = (liftCoefficient * lift) / 100
  return [
    cl * (b * z - c * y) - cd * x,
    cl * (c * x - a * z) - cd * y,
    cl * (a * y - b * x) - cd * z,
  ].map((n) => n * scale * u)
}

const advance = (a, b, dt) => a.map((x, i) => x + b[i] * dt)

// Explicit midpoint with exponential spin decay. Keep rotation across
// collisions. The illustrative decay rate scales with local air density,
// so a torque-free sphere in vacuum retains its angular velocity.
export function airStep(ball, state, air, dt, heightOffsetM = 0) {
  const { massKg, radiusM, aero } = ball
  const { time, position, velocity, omega } = state
  const { gravity, density, wind, shearExponent } = air
  if (
    !Number.isFinite(dt) ||
    dt < 0 ||
    !Number.isFinite(time) ||
    !Number.isFinite(heightOffsetM) ||
    !vector(position) ||
    !vector(velocity) ||
    !vector(omega)
  )
    throw RangeError('Check air step duration, height and state vectors.')
  if (
    !Number.isFinite(massKg) ||
    massKg <= 0 ||
    !Number.isFinite(radiusM) ||
    radiusM <= 0 ||
    !aero ||
    !(aero.transitionMps > 0) ||
    ![
      aero.dragBase,
      aero.dragSpin,
      aero.dragSlow,
      aero.liftSpin,
      aero.liftLimit,
      aero.transitionMps,
      aero.spinDecayPerS,
    ].every((n) => Number.isFinite(n) && n >= 0)
  )
    throw RangeError('Check ball mass, radius and aerodynamic coefficients.')
  if (
    !vector(wind) ||
    ![density, gravity, shearExponent].every((n) => Number.isFinite(n) && n >= 0)
  )
    throw RangeError('Supply a valid atmosphere.')
  const scale = aeroScale(massKg, radiusM, density)
  const spin = Math.hypot(...omega)
  const axis = spin ? omega.map((x) => x / spin) : [0, 0, 0]
  const halfDecay = Math.exp((-0.5 * dt * aero.spinDecayPerS * density) / referenceDensity)
  function acceleration(v, z, rotation) {
    const factor = windFactor(z + heightOffsetM, radiusM, shearExponent)
    const relative = v.map((x, i) => x - wind[i] * factor)
    const result = aeroAcceleration(aero, relative, axis, rotation * radiusM, scale)
    result[2] -= gravity
    return result
  }
  const midV = advance(velocity, acceleration(velocity, position[2], spin), dt / 2)
  const midZ = position[2] + (velocity[2] * dt) / 2
  return {
    position: advance(position, midV, dt),
    velocity: advance(velocity, acceleration(midV, midZ, spin * halfDecay), dt),
    omega: omega.map((x) => x * halfDecay * halfDecay),
    time: time + dt,
  }
}
