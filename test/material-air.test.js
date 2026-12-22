import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atmosphere, airStep, golfAero, foamAero } from '../packages/physics/air.js'
import { ballMass, ballRadius, mph, rad } from '../packages/physics/equipment.js'
import { weatherAir } from '../packages/physics/weather.js'
import { initial, simulate } from '../src/physics.js'

const ball = { massKg: ballMass, radiusM: ballRadius, aero: golfAero }
const state = { time: 0, position: [0, 0, 0], velocity: [50, 0, 0], omega: [0, -500, 0] }
const close = (x, y, tol = 1e-10) => assert.ok(Math.abs(x - y) <= tol, x + ' differs from ' + y)
const dt = 1 / 480

test('Vacuum preserves spin and matches analytic motion regardless of wind or ball', () => {
  const air = atmosphere({ density: 0, wind: [-12, 20, 5] })
  const launch = { ...state, velocity: [40, 3, 14], omega: [300, 100, -75] }
  for (const aero of [golfAero, foamAero]) {
    let current = launch
    for (let i = 1; i <= 960; i++) current = airStep({ ...ball, aero }, current, air, dt)
    close(current.time, 2)
    assert.deepEqual(current.omega, launch.omega)
    close(current.velocity[2], 14 - 2 * air.gravity)
    ;[80, 6, 28 - 2 * air.gravity].forEach((x, i) => close(current.position[i], x))
  }
})

test('Drag follows relative velocity, projected area, mass and profile', () => {
  const launch = { ...state, omega: [0, 0, 0] }
  const air = atmosphere({ gravity: 0 })
  const forward = (properties, env = air) => airStep(properties, launch, env, dt).velocity[0]
  const reference = forward(ball)
  assert.ok(reference < launch.velocity[0])
  assert.ok(forward({ ...ball, massKg: 0.007 }) < reference)
  assert.ok(forward({ ...ball, aero: foamAero }) < reference)
  assert.ok(forward({ ...ball, radiusM: 2 * ballRadius }) < reference)
  close(forward({ ...ball, radiusM: 2 * ballRadius, massKg: 4 * ballMass }), reference)
  close(forward(ball, { ...air, wind: launch.velocity }), 50)
  assert.ok(forward(ball, { ...air, wind: [60, 0, 0] }) > 50)
})

test('Backspin lifts, sidespin curves, and spin decays over elapsed air time', () => {
  const air = atmosphere({ gravity: 0 })
  const step = (omega) => airStep(ball, { ...state, omega }, air, dt)
  const back = step(state.omega)
  const right = step([0, 0, 500])
  assert.ok(back.velocity[2] > 0 && right.velocity[1] > 0)
  close(back.velocity[2], right.velocity[1])
  close(back.velocity[2], -step([0, 500, 0]).velocity[2])
  close(right.velocity[1], -step([0, 0, -500]).velocity[1])
  close(step([500, 0, 0]).velocity[2], 0)
  close(back.omega[1], -500 * Math.exp(-golfAero.spinDecayPerS * dt))
})

test('Air settings share the weather study and anchor shear to ground height', () => {
  const settings = { altitudeM: 730, temperatureC: 17, humidityPct: 68, shearExponent: 0.3 }
  const air = atmosphere({ ...settings, wind: [-15, 0, 3] })
  assert.equal(air.density, weatherAir(settings).density)
  assert.deepEqual(atmosphere(JSON.parse(JSON.stringify(air))), air)
  const atGround = airStep(ball, state, air, dt)
  const atTen = airStep(ball, state, air, dt, 10)
  assert.ok(atTen.velocity[0] < atGround.velocity[0])
  assert.ok(atTen.velocity[2] > atGround.velocity[2])
  assert.deepEqual(atTen, airStep(ball, state, { ...air, shearExponent: 0 }, dt))
})

test('Same SI air law reproduces the public midpoint trajectory up to landing', () => {
  const reference = simulate(initial)
  const pitch = initial.loft * rad
  let current = {
    ...state,
    velocity: [initial.speed * mph * Math.cos(pitch), 0, initial.speed * mph * Math.sin(pitch)],
    omega: [0, (-initial.spin * Math.PI) / 30, 0],
  }
  const air = atmosphere()
  for (const sample of reference.path) {
    if (sample === reference.first) break
    close(current.position[0], sample.x)
    close(current.position[1], sample.y)
    close(current.position[2], sample.z)
    close(Math.hypot(...current.velocity), sample.speed)
    current = airStep(ball, current, air, 0.01)
  }
})

test('Reject invalid air, geometry and states before propagating bad samples', () => {
  for (const options of [
    { density: -1 },
    { wind: [0, 0] },
    { wind: [0, 0, NaN] },
    { humidityPct: 101 },
    { density: 1.18, temperatureC: 20 },
    { pressureHpa: 1013, altitudeM: 100 },
  ])
    assert.throws(() => atmosphere(options), RangeError)
  const air = atmosphere()
  for (const invalid of [
    { massKg: 0 },
    { radiusM: Infinity },
    { aero: { ...golfAero, dragBase: -1 } },
  ])
    assert.throws(() => airStep({ ...ball, ...invalid }, state, air, dt), RangeError)
  assert.throws(() => airStep(ball, { ...state, omega: [0, Infinity, 0] }, air, dt), RangeError)
  assert.throws(() => airStep(ball, state, air, -dt), RangeError)
})
