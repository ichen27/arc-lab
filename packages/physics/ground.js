import {
  ballMass as mass,
  ballRadius as radius,
  initial,
  rad,
  simulate,
  surfaces,
  yard,
} from '../../src/physics.js'

// Illustrative, uncalibrated parameters. Restitution at low speed, tangential
// damping (s/m) and friction. Keep the standard model's rolling resistance.
const turf = {
  Fairway: [0.48, 0.03, 0.36],
  Green: [0.4, 0.028, 0.41],
  Rough: [0.22, 0.078, 0.55],
  Bunker: [0.05, 0.55, 0.7],
}
const inertia = 0.4 // I / (m r²)
const stick = inertia / (1 + inertia)
const energy = (v, w) =>
  0.5 * mass * (Math.hypot(...v) ** 2 + inertia * (radius * Math.hypot(...w)) ** 2)

// The bottom of the sphere moves with v + omega × (0, 0, -radius).
function slip(v, w) {
  return [v[0] - radius * w[1], v[1] + radius * w[0]]
}

// Apply the same impulse to translation and rotation. Limit impulse/mass to
// the Coulomb bound or exactly what would stop slip, whichever is smaller.
function friction(v, w, limit) {
  const [x, y] = slip(v, w)
  const speed = Math.hypot(x, y)
  if (!speed) return
  const factor = -Math.min(stick, limit / speed)
  v[0] += factor * x
  v[1] += factor * y
  w[0] += (factor * y) / (inertia * radius)
  w[1] -= (factor * x) / (inertia * radius)
}

// Velocities are in m/s and angular velocities in rad/s, in the target frame.
export function rebound(velocity, omega, surface = 'Fairway') {
  if (!Object.hasOwn(turf, surface)) throw RangeError('Unknown turf surface.')
  for (const vector of [velocity, omega]) {
    if (!Array.isArray(vector) || vector.length !== 3 || ![...vector].every(Number.isFinite))
      throw RangeError('Expected three finite velocity components.')
  }
  const down = -velocity[2]
  if (down < 0) throw RangeError('Incoming ball must be descending.')
  const [elasticity, damping, mu] = turf[surface]
  const up = (down * elasticity) / (1 + 0.03 * down)
  const retention = 1 / (1 + damping * down)
  const v = [velocity[0] * retention, velocity[1] * retention, up]
  const w = omega.map((x) => x * retention)
  friction(v, w, mu * (down + up))
  const beforeJ = energy(velocity, omega)
  const afterJ = energy(v, w)
  return { velocity: v, omega: w, beforeJ, afterJ, absorbedJ: beforeJ - afterJ }
}

function landingSpin({ axis, loft, direction, spin, decay }, t) {
  // Match forces() in the flight solver, then rotate into the target frame.
  const tilt = axis * rad,
    pitch = loft * rad,
    angle = direction * rad
  const a = -Math.sin(tilt) * Math.sin(pitch),
    b = -Math.cos(tilt),
    c = Math.sin(tilt) * Math.cos(pitch)
  const speed = ((spin * Math.PI) / 30) * Math.exp((-decay * t) / 100)
  return [
    a * Math.cos(angle) - b * Math.sin(angle),
    a * Math.sin(angle) + b * Math.cos(angle),
    c,
  ].map((n) => n * speed)
}

export function groundShot(input, flight = simulate(input)) {
  const { first } = flight
  const { surface } = input
  const { gravity: g } = flight.input
  const path = flight.path.slice(0, flight.path.indexOf(first) + 1)
  // Average over at least one full step where available. The final flight
  // sample is interpolated, and can be arbitrarily close to its predecessor.
  const previous = path.at(-3) ?? path.at(-2)
  if (!previous || first.t <= previous.t || first.z !== 0 || !Number.isFinite(g) || g <= 0)
    throw RangeError('Expected a descending flight with a timed landing.')
  const dt = first.t - previous.t
  let v = [
    (first.x - previous.x) / dt,
    (first.y - previous.y) / dt,
    -previous.z / dt - 0.5 * g * dt,
  ]
  let w = landingSpin(flight.input, first.t)
  const contacts = []
  let { x, y, t } = first
  function record(z, speed) {
    if (
      path.length >= 12000 ||
      t > 125 ||
      t <= path.at(-1).t ||
      ![x, y, z, t, speed].every(Number.isFinite)
    )
      throw RangeError('Ground motion exceeded the replay limits.')
    path.push({ x, y, z, t, speed })
  }
  for (;;) {
    const bounce = rebound(v, w, surface)
    contacts.push({ t, incomingVelocity: [...v], incomingOmega: [...w], ...bounce })
    v = [...bounce.velocity]
    w = [...bounce.omega]
    const up = v[2]
    if ((up * up) / (2 * g) < 0.001) break
    const duration = (2 * up) / g
    const steps = 2 * Math.ceil(duration / 0.04)
    const start = t
    for (let i = 1; i <= steps; ++i) {
      const elapsed = duration * (i / steps)
      t = start + elapsed
      x += (v[0] * duration) / steps
      y += (v[1] * duration) / steps
      record(0.5 * g * elapsed * (duration - elapsed), Math.hypot(v[0], v[1], up - g * elapsed))
    }
    v[2] = -up
  }

  // Resolve the remaining slip before rolling. Count a sub-millimetre hop
  // as dissipated along with the final skid, roll and residual spin.
  v[2] = 0
  const mu = turf[surface][2]
  function advance(h, vx, vy) {
    x += ((vx + v[0]) * h) / 2
    y += ((vy + v[1]) * h) / 2
    t += h
    record(0, Math.hypot(...v))
  }
  for (;;) {
    const remaining = (stick * Math.hypot(...slip(v, w))) / (mu * g)
    if (remaining < 1e-9) break
    const h = Math.min(0.02, remaining)
    const [vx, vy] = v
    friction(v, w, mu * g * h)
    advance(h, vx, vy)
  }
  const rollingJ = energy(v, w)
  do {
    const [vx, vy] = v
    const speed = Math.hypot(...v)
    const decel = surfaces[surface][2] + 0.025 * speed ** 2
    const factor = speed > 0 ? Math.max(0, 1 - (decel * 0.02) / speed) : 0
    for (let i = 0; i < 3; i++) {
      v[i] *= factor
      w[i] *= factor
    }
    advance(0.02, vx, vy)
  } while (path.at(-1).speed > 0)
  const end = path.at(-1)
  const ground = { contacts, skidLossJ: contacts.at(-1).afterJ - rollingJ, rollLossJ: rollingJ }
  return {
    ...flight,
    input: { ...flight.input, surface },
    profile: 'Experimental turf',
    path,
    end,
    total: Math.hypot(end.x, end.y) / yard,
    ground,
  }
}

export function groundTests() {
  const input = { ...initial, speed: 70, loft: 62, spin: 13000, surface: 'Green' }
  const pinned = simulate(input)
  return [
    {
      name: 'Wedge · Backspin on the green',
      notes:
        'A steep launch with high backspin makes the experimental ball hop backward. The pinned ball continues forward. Both share the same flight. This is an uncalibrated stress test.',
      current: groundShot(input, pinned),
      pinned,
    },
  ]
}
