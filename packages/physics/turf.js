import { cross, dot } from './equipment.js'

// Effective properties of a measured golf ball / tee turf pair. A separate
// rolling-resistance test is needed to replace the ground roll coefficients.
const limits = {
  restitution: 1,
  ratePerMps: 0.2,
  rollLossPerMps: 0.2,
  friction: 1,
  tangentialRestitution: 1,
  slipLossPerMps: 0.2,
  pitchPerMps: 0.05,
}
export function checkTee(pair) {
  const bounds =
    pair && Object.hasOwn(pair, 'shearPerMps2') ? { ...limits, shearPerMps2: 0.005 } : limits
  if (
    !pair ||
    Object.getPrototypeOf(pair) !== Object.prototype ||
    Object.keys(pair).length !== Object.keys(bounds).length ||
    Object.entries(bounds).some(
      ([key, max]) =>
        !Object.hasOwn(pair, key) ||
        !Number.isFinite(pair[key]) ||
        pair[key] < 0 ||
        pair[key] > max,
    )
  )
    throw RangeError('Invalid golf tee response.')
}

const add = (a, b, k) => a.map((v, i) => v + k * b[i])
const scale = (a, k) => a.map((v) => v * k)

// Resolve the distributed contact in a tilted local frame. The effective
// normal faces the advancing ball. Rotation of the frame preserves energy.
// The geometric normal still governs intersection, separation and support.
export function teeImpulse(ball, state, normal, pair) {
  checkTee(pair)
  const { radiusM: r, inertiaFactor: k, massKg: m } = ball
  const { velocity: v, omega: w } = state
  const down = -dot(v, normal)
  const tangent = add(v, normal, down)
  const axis = add(normal, tangent, (-pair.pitchPerMps * down) / Math.hypot(...v))
  const n = scale(axis, 1 / Math.hypot(...axis))
  const approach = -dot(v, n)
  const e = pair.restitution / (1 + (pair.ratePerMps * approach) ** 2)
  const t = add(v, n, approach)
  const wheel = scale(cross(w, n), r)
  // Orthogonal in the kinetic-energy metric: |t|² + k |wheel|² =
  // (1+k)|rolling|² + k/(1+k)|slip|². Both modes are contractive.
  const rolling = scale(add(t, wheel, k), 1 / (1 + k))
  const slip = add(t, wheel, -1)
  const speed = Math.hypot(...slip)
  // Sliding while the ball compresses the turf can damp both modes.
  // No extra loss at pure rolling or zero normal approach.
  const shear = (pair.shearPerMps2 ?? 0) * speed
  const retain = Math.exp(-(pair.rollLossPerMps + shear) * approach)
  const slide = Math.exp(-(pair.slipLossPerMps + shear) * approach)
  const limit = pair.friction * (1 + e) * approach * (1 + 1 / k)
  const change = speed ? Math.min(slide + pair.tangentialRestitution, limit / speed) : 0
  const nextSlip = scale(slip, slide - change)
  const roll = scale(rolling, retain)
  const out = add(roll, nextSlip, k / (1 + k))
  const rim = add(roll, nextSlip, -1 / (1 + k))
  const omega = add(scale(cross(n, rim), 1 / r), n, dot(w, n) * retain)
  const released = add(out, n, e * approach)
  // A reverse exit can still point into the original supporting plane.
  // Cancel only that inward component, removing its residual normal energy.
  const support = Math.max(0, -dot(released, normal))
  const velocity = add(released, normal, support)
  const damped = add(roll, slip, (slide * k) / (1 + k))
  return {
    state: { ...state, velocity, omega },
    impulse: scale(add(velocity, v, -1), m),
    shearImpulse: scale(add(damped, t, -1), m),
    targetVelocity: [0, 0, 0],
    restitution: e,
    contactNormal: n,
    supportImpulse: scale(normal, m * support),
  }
}
