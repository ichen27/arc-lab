import { teeImpulse } from './turf.js'
import { headImpulse } from './head.js'
import { cross, dot, validNormalResponse } from './equipment.js'

// Illustrative effective properties of the whole object + support, not bulk
// material constants or measurements. Rate controls rebound with normal speed.
// Rolling resistance opposes motion with acceleration g*Crr + k*v².
function material(
  stiffnessNPerM,
  restitution,
  ratePerMps,
  friction,
  rollingResistance,
  rollDragPerM,
  shearLossPerMps = 0,
) {
  return Object.freeze({
    stiffnessNPerM,
    restitution,
    ratePerMps,
    friction,
    rollingResistance,
    rollDragPerM,
    shearLossPerMps,
  })
}

export const materials = Object.freeze({
  cover: material(2e6, 0.88, 0.003, 0.44, 0.006, 0.01),
  foam: material(6e4, 0.64, 0.009, 0.65, 0.05, 0.05),
  steel: material(4e7, 0.91, 0.001, 0.13, 0.005, 0.01),
  titanium: material(1.5e7, 0.95, 0.001, 0.1, 0.005, 0.01),
  concrete: material(3e7, 0.77, 0.004, 0.6, 0.012, 0.015),
  wood: material(1.6e6, 0.65, 0.006, 0.38, 0.016, 0.015),
  screen: material(6e3, 0.06, 0.016, 0.29, 0.27, 0.11, 0.2),
  pad: material(1.2e4, 0.04, 0.033, 0.7, 0.36, 0.14, 0.25),
  mat: material(3e5, 0.42, 0.012, 0.65, 0.12, 0.04, 0.015),
  fairway: material(5e4, 0.47, 0.03, 0.39, 0.15, 0.07, 0.03),
  green: material(8e4, 0.4, 0.028, 0.42, 0.11, 0.05, 0.028),
  rough: material(2.6e4, 0.21, 0.06, 0.8, 0.38, 0.2, 0.078),
  bunker: material(1e4, 0.05, 0.1, 1, 0.72, 0.74, 0.55),
})

const positive = (n) => Number.isFinite(n) && n > 0
const vector = (a) => Array.isArray(a) && a.length === 3 && [...a].every(Number.isFinite)
const add = (a, b, scale) => a.map((n, i) => n + scale * b[i])

function checkMaterial(m) {
  if (
    !positive(m?.stiffnessNPerM) ||
    ![
      m.restitution,
      m.ratePerMps,
      m.friction,
      m.rollingResistance,
      m.rollDragPerM,
      m.shearLossPerMps,
    ].every((n) => Number.isFinite(n) && n >= 0) ||
    m.restitution > 1
  )
    throw RangeError('Invalid contact material.')
}

function check(ball, state, surface) {
  if (![ball.massKg, ball.radiusM, ball.inertiaFactor].every(positive) || ball.inertiaFactor > 1)
    throw RangeError('Invalid ball mass, radius or inertia.')
  if (![state.position, state.velocity, state.omega].every(vector) || !Number.isFinite(state.time))
    throw RangeError('Invalid contact state.')
  checkMaterial(ball.material)
  checkMaterial(surface)
}

const friction = (a, b) => Math.sqrt(a.friction * b.friction)

// The more compliant body stores a larger share of the strain energy.
// Approximate the pair's restitution by that share of each response.
// This is an instantaneous, dissipative law, not a deformation time series.
function rebound(a, b, speed) {
  const shareA = b.stiffnessNPerM / (a.stiffnessNPerM + b.stiffnessNPerM)
  const response = (m) => m.restitution / (1 + m.ratePerMps * speed)
  return response(a) * shareA + response(b) * (1 - shareA)
}

// Peak elastic compression estimate for the unloaded, normal mode. Two
// linear springs in series see the same force. The reduced mass already
// includes the moment arm of an eccentric hit. This diagnostic neglects
// loading losses and tangential coupling, and never modifies the impulse.
function compressionEstimate(normalMassKg, approach, ball, face) {
  const compliance = 1 / ball.stiffnessNPerM + 1 / face.stiffnessNPerM
  const forceN = approach * Math.sqrt(normalMassKg / compliance)
  return {
    forceN,
    normalMassKg,
    ballM: forceN / ball.stiffnessNPerM,
    faceM: forceN / face.stiffnessNPerM,
  }
}

// Normal points from the surface into the sphere. A finite effective mass
// recoils freely. A fixed plane is stationary, so neither can add energy.
export function collide(ball, state, target) {
  const { normal, velocity: face = [0, 0, 0], material, massKg, grip = 1 } = target
  check(ball, state, material)
  const fixed = massKg === undefined
  if (
    !vector(normal) ||
    Math.abs(Math.hypot(...normal) - 1) > 1e-8 ||
    !vector(face) ||
    (fixed ? face.some((v) => v !== 0) : !positive(massKg)) ||
    !Number.isFinite(grip) ||
    grip < 0 ||
    grip > 1
  )
    throw RangeError('Expected an inward unit normal and stationary or finite-mass target.')

  const { massKg: m, radiusM: r, inertiaFactor: k } = ball
  const inertia = k * m * r * r
  const invMass = 1 / m + (fixed ? 0 : 1 / massKg)
  const relative = add(state.velocity, face, -1)
  const approach = -dot(relative, normal)
  if (approach <= 0) throw RangeError('Contact requires an approaching sphere.')
  const energy = (v, w, u) =>
    0.5 * (m * dot(v, v) + inertia * dot(w, w) + (fixed ? 0 : massKg * dot(u, u)))
  const beforeJ = energy(state.velocity, state.omega, face)
  const tolerance = 1e-12 * Math.max(1, beforeJ)
  function passive(result) {
    if (!Number.isFinite(result.afterJ) || result.afterJ > beforeJ + tolerance)
      throw RangeError('Unphysical contact energy.')
    return result
  }
  if (material.teeResponse !== undefined) {
    if (!fixed || target.rotation || grip !== 1)
      throw RangeError('Tee response requires stationary ground.')
    const hit = teeImpulse(ball, state, normal, material.teeResponse)
    const afterJ = energy(hit.state.velocity, hit.state.omega, face)
    return passive({ ...hit, beforeJ, afterJ, lossJ: Math.max(0, beforeJ - afterJ) })
  }
  // A pair measurement replaces the two individual material estimates.
  // Both paths use the same eccentric impulse, friction and energy limit.
  const pair = material.normalResponse
  if (pair !== undefined && (!target.rotation || !validNormalResponse(pair)))
    throw RangeError('Invalid ball and rotating head response.')
  const requested =
    pair === undefined
      ? rebound(ball.material, material, approach)
      : pair.restitution / (1 + pair.ratePerMps * approach)
  const jn = ((1 + requested) * approach) / invMass

  // An embedded ball can lose tangential motion to a distributed patch,
  // even when the point of contact rolls without slipping. Apply ground.js's
  // illustrative loss separately from the Coulomb-limited point impulse.
  // Relative translation and spin shrink, preserving pair momentum.
  const retention = 1 / (1 + material.shearLossPerMps * approach)
  const tangent = add(relative, normal, approach)
  const shearImpulse = tangent.map((v) => (v * (retention - 1)) / invMass)
  const spin = state.omega.map((w) => w * retention)

  // Slip is the relative speed of the actual contact point. Limit its
  // correction by Coulomb friction and never reverse it through sticking.
  const slip = add(
    tangent.map((v) => v * retention),
    cross(spin, normal),
    -r,
  )
  const speed = Math.hypot(...slip)
  const gain = speed
    ? Math.min(grip / (invMass + 1 / (k * m)), (friction(ball.material, material) * jn) / speed)
    : 0
  if (target.rotation && (fixed || retention !== 1 || grip !== 1))
    throw RangeError('A rotating head requires a finite mass and point contact.')
  function response(restitution, tangentScale = 1) {
    const {
      point,
      targetOmega,
      targetRotationJ = 0,
      normalMassKg,
    } = target.rotation
      ? headImpulse(
          target,
          (1 + restitution) * approach,
          slip,
          invMass,
          1 / (k * m),
          friction(ball.material, material),
          tangentScale,
        )
      : { point: normal.map((n, i) => n * jn - slip[i] * gain) }
    const impulse = add(point, shearImpulse, 1)
    const velocity = add(state.velocity, impulse, 1 / m)
    const omega = add(spin, cross(point, normal), r / inertia)
    const targetVelocity = fixed ? [...face] : add(face, impulse, -1 / massKg)
    const afterJ = energy(velocity, omega, targetVelocity) + targetRotationJ
    return {
      state: { ...state, velocity, omega },
      impulse,
      shearImpulse,
      targetVelocity,
      ...(targetOmega ? { targetOmega, targetRotationJ } : {}),
      ...(target.rotation && !pair
        ? {
            compressionEstimate: compressionEstimate(
              normalMassKg,
              approach,
              ball.material,
              material,
            ),
          }
        : {}),
      restitution,
      beforeJ,
      afterJ,
      lossJ: Math.max(0, beforeJ - afterJ),
    }
  }
  let result = response(requested)
  // Re-solve all restitution targets together. With directional slip,
  // setting normal restitution alone to zero need not be passive. At
  // zero scale the target is fully inelastic on all three axes.
  if (target.rotation && result.afterJ > beforeJ + tolerance) {
    let lo = 0,
      hi = 1
    result = response(0, 0)
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2
      const attempt = response(requested * mid, mid)
      if (attempt.afterJ > beforeJ) hi = mid
      else {
        lo = mid
        result = attempt
      }
    }
    if (target.rotation.tangent) result.tangentScale = lo
    result.requestedRestitution = requested
  }
  return passive(result)
}

// Integrate a supported sphere on a level surface. Split at the exact onset
// of rolling and end of runout so a large step cannot reverse the ball.
export function groundStep(ball, state, surface, gravity, dt) {
  check(ball, state, surface)
  if (!positive(gravity) || !Number.isFinite(dt) || dt < 0 || state.velocity[2] !== 0)
    throw RangeError(
      'Expected supported horizontal motion, positive gravity and a nonnegative step.',
    )
  const { radiusM: r, inertiaFactor: k, material } = ball
  const [x, y, z] = state.position
  let dx = 0,
    dy = 0
  let [vx, vy] = state.velocity
  let [wx, wy, wz] = state.omega
  const slipX = vx - r * wy,
    slipY = vy + r * wx
  const slip = Math.hypot(slipX, slipY)
  const drag = friction(material, surface) * gravity
  const skid = slip < 1e-12 ? 0 : ((k / (k + 1)) * slip) / drag
  const h = Math.min(dt, skid)
  if (h > 0) {
    const dvx = (-drag * h * slipX) / slip,
      dvy = (-drag * h * slipY) / slip
    dx += h * (vx + dvx / 2)
    dy += h * (vy + dvy / 2)
    vx += dvx
    vy += dvy
    wx += dvy / (k * r)
    wy -= dvx / (k * r)
  }
  if (dt > skid) {
    const speed = Math.hypot(vx, vy)
    const a = gravity * (material.rollingResistance + surface.rollingResistance)
    const b = material.rollDragPerM + surface.rollDragPerM
    // dv/dt = -a - b*v², integrated through rest.
    const t = dt - skid
    let next, distance
    if (a > 0 && b > 0) {
      const u = Math.sqrt(a / b)
      next = u * Math.tan(Math.max(0, Math.atan(speed / u) - t * Math.sqrt(a * b)))
      distance = Math.log1p((b * (speed * speed - next * next)) / (a + b * next * next)) / (2 * b)
    } else if (b > 0) {
      next = speed / (1 + b * speed * t)
      distance = Math.log1p(b * speed * t) / b
    } else {
      next = Math.max(0, speed - a * t)
      distance = ((speed + next) / 2) * Math.min(t, a ? speed / a : t)
    }
    if (speed) {
      dx += (distance * vx) / speed
      dy += (distance * vy) / speed
      vx *= next / speed
      vy *= next / speed
    }
    wx = -vy / r
    wy = vx / r
  }
  // Approximate the torsional friction arm as 5% of the sphere radius.
  wz = Math.sign(wz) * Math.max(0, Math.abs(wz) - (0.05 * drag * dt) / (k * r))
  return {
    time: state.time + dt,
    position: [x + dx, y + dy, z],
    velocity: [vx, vy, 0],
    omega: [wx, wy, wz],
  }
}
