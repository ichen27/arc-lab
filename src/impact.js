// Right-handed impulse model, after SwingScope course/range/impact.js (b877b4e).
// Local axes are forward, right and up. Delivery settings are kept separate
// from the launch so the original inputs survive playback, pinning and export.
import { limits, simulate } from './physics.js'
import { collide, materials } from '../packages/physics/contact.js'
import {
  ballMass,
  ballRadius,
  clubContact,
  deliveryLimits,
  dot,
  launchAngles,
  profiles,
  rad,
  unit,
} from '../packages/physics/equipment.js'
export { profiles, deliveryLimits }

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

export function angles({ face, path, dynamicLoft, attack }) {
  const cosine = dot(unit(face, dynamicLoft), unit(path, attack))
  return {
    faceToPath: face - path,
    spinLoft: Math.acos(Math.max(-1, Math.min(1, cosine))) / rad,
  }
}

// Preserve archived settings and empirical gear corrections for the v1
// editor. Resolve the impulse with the same law as the material engine.
export function strike(delivery) {
  const target = clubContact(delivery)
  const material = { ...materials.cover, restitution: 0.8, ratePerMps: 0, friction: 0.23 }
  const { state } = collide(
    { massKg: ballMass, radiusM: ballRadius, inertiaFactor: 0.4, material },
    { position: [0, 0, 0], velocity: [0, 0, 0], omega: [0, 0, 0], time: 0 },
    { ...target, material, grip: 0.78 },
  )
  const { spin, axis, ...launch } = launchAngles(state)
  return {
    ...launch,
    spin: Math.max(0, spin - delivery.height * 35),
    axis: ((axis - delivery.side * profiles[delivery.club][4] + 540) % 360) - 180,
  }
}

export function validateLaunch(launch) {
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
}
export function impactShot(settings, delivery, flight = simulate) {
  const launch = strike(delivery)
  validateLaunch(launch)
  return {
    ...flight({ ...settings, ...launch }),
    delivery: { ...delivery, ...angles(delivery), smash: launch.speed / delivery.clubSpeed },
  }
}
