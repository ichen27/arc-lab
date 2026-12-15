// Right-handed impulse model, after SwingScope course/range/impact.js (b877b4e).
// Local axes are forward, right and up. Delivery settings are kept separate
// from the launch so the original inputs survive playback, pinning and export.
import { ballMass, ballRadius, limits, mph, rad, simulate } from './physics.js'

// Head mass (kg), club speed (mph), dynamic loft, attack, gear effect (deg/mm).
export const profiles = {
  Driver: [0.203, 106, 15, 3, 0.5],
  '3 Wood': [0.216, 98, 17, 0, 0.5],
  '5 Wood': [0.222, 94, 19, -1, 0.5],
  '4 Iron': [0.245, 89, 18, -3, 0.12],
  '5 Iron': [0.252, 87, 20, -3, 0.12],
  '6 Iron': [0.259, 84, 22, -4, 0.12],
  '7 Iron': [0.266, 81, 25, -4, 0.12],
  '8 Iron': [0.273, 78, 28, -4, 0.12],
  '9 Iron': [0.28, 76, 31, -5, 0.12],
  'Pitching wedge': [0.291, 74, 35, -5, 0.12],
  'Gap wedge': [0.291, 71, 38, -5, 0.12],
  'Sand wedge': [0.291, 68, 42, -5, 0.12],
  'Lob wedge': [0.291, 64, 47, -5, 0.12],
}
export const deliveryLimits = {
  clubSpeed: [15, 135, 0.1],
  dynamicLoft: [4, 67, 0.1],
  attack: [-15, 12, 0.1],
  face: [-20, 20, 0.1],
  path: [-20, 20, 0.1],
}
export function stock(club) {
  const [, clubSpeed, dynamicLoft, attack] = profiles[club]
  return { club, clubSpeed, dynamicLoft, attack, face: 0, path: 0, side: 0, height: 0 }
}
// A reduced-speed demonstration. A full wedge always retains its full swing.
export const chipExample = Object.freeze({
  ...stock('Sand wedge'),
  chip: true,
  clubSpeed: 34,
  dynamicLoft: 38,
  attack: -4,
})
export const example = Object.freeze({
  ...stock('7 Iron'),
  clubSpeed: 92.2,
  dynamicLoft: 24.9,
  attack: -5.4,
  face: 0.2,
  path: -1.4,
})

// A normalized ellipse mapped to the shared illustrative hitting area, in mm.
export function contact(side, height) {
  const scale = Math.max(1, Math.hypot(side / 32, height / 17))
  return { side: Math.round(side / scale), height: Math.round(height / scale) }
}

const unit = (yaw, pitch) => [
  Math.cos(yaw * rad) * Math.cos(pitch * rad),
  Math.sin(yaw * rad) * Math.cos(pitch * rad),
  Math.sin(pitch * rad),
]
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0)
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]

export function angles({ face, path, dynamicLoft, attack }) {
  const cosine = dot(unit(face, dynamicLoft), unit(path, attack))
  return {
    faceToPath: face - path,
    spinLoft: Math.acos(Math.max(-1, Math.min(1, cosine))) / rad,
  }
}

export function strike(delivery) {
  const { club, clubSpeed, dynamicLoft, attack, face, path, side, height } = delivery
  if (
    !Object.hasOwn(profiles, club) ||
    ![side, height].every(Number.isFinite) ||
    Math.abs(side) > 32 ||
    Math.abs(height) > 17 ||
    Math.hypot(side / 32, height / 17) > 1.04 ||
    Object.entries(deliveryLimits).some(
      ([k, [min, max]]) => !Number.isFinite(delivery[k]) || delivery[k] < min || delivery[k] > max,
    )
  )
    throw RangeError('Check club, strike and delivery inputs.')

  const [mass, , , , gear] = profiles[club]
  const normal = unit(face, dynamicLoft)
  const velocity = unit(path, attack).map((n) => n * clubSpeed * mph)
  const approach = dot(velocity, normal)
  if (approach <= 0) throw RangeError('No forward contact. Reduce dynamic loft or steepness.')

  // Reduced effective head mass away from center. Bound the tangential impulse
  // by the available friction, then combine with the normal impulse.
  const effective = mass / (1 + (side / 50) ** 2 + (height / 38) ** 2)
  const invMass = 1 / ballMass + 1 / effective
  const impulse = (1.8 * approach) / invMass
  const tangent = velocity.map(
    (v, i) => ((v - approach * normal[i]) * 0.78) / (invMass + 2.5 / ballMass),
  )
  const scale = Math.min(1, (0.23 * impulse) / Math.max(1e-10, Math.hypot(...tangent)))
  const friction = tangent.map((v) => v * scale)
  const v = normal.map((n, i) => (impulse * n + friction[i]) / ballMass)
  const omega = cross(friction, normal).map((x) => (x * 2.5) / (ballRadius * ballMass))
  const magnitude = Math.hypot(...v)
  const direction = Math.atan2(v[1], v[0]) / rad
  const right = unit(direction + 90, 0)
  const up = cross(
    v.map((x) => x / magnitude),
    right,
  )
  const rotation = Math.hypot(...omega)
  const tilt = rotation < 1e-8 ? 0 : Math.atan2(dot(omega, up), -dot(omega, right)) / rad
  return {
    speed: magnitude / mph,
    loft: Math.asin(v[2] / magnitude) / rad,
    direction,
    spin: Math.max(0, (rotation * 30) / Math.PI - height * 35),
    axis: ((tilt - side * gear + 540) % 360) - 180,
  }
}

export function impactShot(settings, delivery, flight = simulate) {
  const launch = strike(delivery)
  const advice = {
    speed: 'Adjust club speed for a ball speed of 10–200 mph.',
    loft: 'Adjust dynamic loft for a launch of 1–65°.',
    direction: 'Keep launch direction within 30° of target.',
    spin: 'Reduce speed or spin loft to stay below 14,000 rpm.',
    axis: 'Spin axis exceeds ±45°. Bring face closer to path, center contact or increase dynamic loft.',
  }
  for (const [key, value] of Object.entries(launch)) {
    // The delivery model's supported range is narrower than direct launch input.
    const [min, max] = key === 'axis' ? [-45, 45] : limits[key]
    if (value < min || value > max) throw RangeError(advice[key])
  }
  return {
    ...flight({ ...settings, ...launch }),
    delivery: { ...delivery, ...angles(delivery), smash: launch.speed / delivery.clubSpeed },
  }
}
