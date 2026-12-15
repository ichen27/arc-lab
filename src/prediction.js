// Private deployment only. Fit and serve coefficients outside the static app.
import { initial, limits, simulate, rad, yard } from './physics.js'
import { packShot, validateTest } from '../packages/physics/contract.js'
import { weatherAir, normalizeAtmosphere } from '../packages/physics/weather.js'
import { groundShot } from '../packages/physics/ground.js'

import { predictDelivery } from './delivery-model.js'
const keys = ['speed', 'loft', 'direction', 'spin', 'axis']
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
const dot = (x, y) => x.reduce((s, n, i) => s + n * y[i], 0)

function launchEstimate(input, model) {
  const x = keys.map((key, i) => (input[key] - model.center[i]) / model.scale[i])
  // Smoothly shrink the correction away from the observed launch region.
  const distance = Math.max(...x.map(Math.abs))
  const trust = Math.min(1, 2 / Math.max(1, distance))
  const launch = {}
  for (const [i, k] of keys.entries()) {
    const delta = dot([1, ...x.map((v) => clamp(v, -3, 3))], model.correction[i])
    launch[k] = clamp(input[k] + trust * delta, ...limits[k])
  }
  return {
    launch,
    extrapolated: keys.some((k, i) => input[k] < model.low[i] || input[k] > model.high[i]),
  }
}

// Learn residual carry and horizontal curve in the launch frame. The target
// is a separate still-air estimate. Changing the lab wind cannot move it.
export function predictLanding(launch, model) {
  const control = simulate({ ...initial, ...launch }, undefined, model.aero)
  const { speed, loft, spin, axis, direction } = launch
  const theta = direction * rad
  const bend = Math.abs(Math.sin(axis * rad))
  const x = [speed / 60, loft / 27, spin / 4000, Math.cos(axis * rad)]
  let length = 0,
    curve = 0
  for (const [features, dy, dc] of model.residual) {
    const w = Math.exp(-features.reduce((d, v, i) => d + (v - x[i]) ** 2, 0))
    length += w * dy
    curve += w * dc
  }
  const scale = Math.min(3, (speed / 90) ** 2)
  const carry = Math.max(0.01, control.carry + scale * length)
  const base = control.offline * Math.cos(theta) - (control.first.x / yard) * Math.sin(theta)
  const lateral = clamp(base + Math.sign(spin * axis) * scale * (0.1 + bend) * curve, -carry, carry)
  const offline =
    lateral * Math.cos(theta) + Math.sqrt(Math.max(0, carry ** 2 - lateral ** 2)) * Math.sin(theta)
  return { carry, offline: clamp(offline, -carry, carry) }
}

function trace(input, model, atmosphere, turf) {
  const flight = simulate(input, atmosphere && weatherAir(atmosphere), model.aero)
  flight.profile = 'Dimple calibrated'
  if (atmosphere) flight.atmosphere = atmosphere
  const shot = turf ? groundShot(input, flight) : flight
  // Preserve event indices and keep the interactive response small.
  if (!turf)
    shot.path = shot.path.filter(
      (q, i) => i % 4 === 0 || q === shot.first || q === shot.apex || q === shot.end,
    )
  return shot
}

export function compareShot({ input, atmosphere, turf, delivery, recorded }, model, deliveryModel) {
  if (recorded?.prediction) throw Error('Expected a recorded reference.')
  const air = atmosphere && normalizeAtmosphere(atmosphere)
  const pinned = trace(input, model, air, turf)
  if (delivery) pinned.delivery = delivery
  const target =
    recorded ??
    (delivery && deliveryModel
      ? { ...predictDelivery(delivery, deliveryModel), method: 'delivery' }
      : null)
  const { launch, extrapolated } = target
    ? { launch: Object.fromEntries(keys.map((k) => [k, target[k]])) }
    : launchEstimate(input, model)
  const current = trace({ ...input, spin: launch.spin, axis: launch.axis }, model, air, turf)
  const trackman = trace({ ...input, ...launch }, model, air, turf)
  const reference = target ?? {
    ...launch,
    ...predictLanding(launch, model),
    prediction: extrapolated ? 'extrapolated' : 'estimated',
  }
  return validateTest({
    schema: 'arc-lab/test-v1',
    name: 'Predicted comparison',
    reference,
    current: packShot(current),
    pinned: packShot(pinned),
    trackman: packShot(trackman),
  })
}
