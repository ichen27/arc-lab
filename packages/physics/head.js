import { cross, dot, validMoments } from './equipment.js'

// A freely recoiling head with zero initial angular velocity. The club's
// input velocity is at its center, not a second estimate from ball launch.
export function headImpulse(
  target,
  normalSpeedChange,
  slip,
  invMass,
  ballInvRotation,
  mu,
  tangentScale = 1,
) {
  const {
    normal,
    rotation: { toe, armM, inertiaKgM2, tangent },
  } = target
  const finite = (a) => Array.isArray(a) && a.length === 3 && [...a].every(Number.isFinite)
  if (
    (tangent !== undefined &&
      (!tangent ||
        ![tangent.toe, tangent.up].every((e) => Number.isFinite(e) && Math.abs(e) <= 1))) ||
    !finite(toe) ||
    !finite(armM) ||
    !validMoments(inertiaKgM2) ||
    Math.abs(dot(normal, toe)) > 1e-8 ||
    Math.abs(dot(toe, toe) - 1) > 1e-8
  )
    throw RangeError('Invalid head rotation frame.')
  const up = cross(normal, toe)
  const world = ([a, b, c]) => normal.map((n, i) => a * n + b * toe[i] + c * up[i])
  const [d, s, h] = armM,
    [roll, pitch, yaw] = inertiaKgM2
  // Effective inverse mass at the contact, including both bodies. Eliminate
  // the normal impulse to solve the coupled tangential condition in 2D.
  const nn = invMass + (h * h) / pitch + (s * s) / yaw
  const nt = (-d * s) / yaw,
    nu = (-d * h) / pitch
  const lateral = invMass + ballInvRotation
  const tt = lateral + (h * h) / roll + (d * d) / yaw - (nt * nt) / nn
  const uu = lateral + (s * s) / roll + (d * d) / pitch - (nu * nu) / nn
  const tu = (-s * h) / roll - (nt * nu) / nn
  const center = normalSpeedChange / nn
  // Relative slip after contact targets -e times its incoming value
  // along each face axis. A zero coefficient recovers sticking. Scale
  // the incoming slip only, leaving rotational recoil fully coupled.
  const rhsT = -dot(slip, toe) * (1 + tangentScale * (tangent?.toe ?? 0)) - nt * center
  const rhsU = -dot(slip, up) * (1 + tangentScale * (tangent?.up ?? 0)) - nu * center
  const determinant = tt * uu - tu * tu
  const t = (rhsT * uu - tu * rhsU) / determinant
  const u = (rhsU * tt - tu * rhsT) / determinant
  // If the candidate exceeds the friction cone, shorten that tangent impulse
  // while solving normal restitution again along the same line.
  const coupling = (nt * t + nu * u) / nn
  const frictionCost = Math.hypot(t, u) + mu * coupling
  const gain = frictionCost > mu * center ? (mu * center) / frictionCost : 1
  const local = [center - gain * coupling, t * gain, u * gain]
  const angularImpulse = cross(local, armM)
  const omega = angularImpulse.map((j, i) => j / inertiaKgM2[i])
  return {
    point: world(local),
    normalMassKg: 1 / nn,
    targetOmega: world(omega),
    targetRotationJ: dot(angularImpulse, omega) / 2,
  }
}
