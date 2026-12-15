import { Vector3, Quaternion, MathUtils } from 'three'
import { sample, ballRadius, mph, rad } from '../physics.js'

// Right-handed world in meters. +X downrange, +Y up, +Z right of target.
// Keep the ball's center one radius above the solver's ground-relative trace.
const v = (x, y, z) => new Vector3(x, y, z)
export const address = -1.4
// Paused comparisons open after the paths diverge. Play always starts at address.
export const replayPreview = (shot, pin, full) => (pin || full ? shot.apex.t : address)
// All paths run on one clock. Each stops on its own last recorded sample.
export const replayEnd = (shot, pin, trackman) =>
  Math.max(shot.end.t, pin?.end.t ?? 0, trackman?.end.t ?? 0)
export const worldPoint = (p) => v(p.x, p.z + ballRadius, p.y)
export const ballAt = (shot, t) => worldPoint(sample(shot.path, t))
export const smooth = (t, a, b) => MathUtils.smoothstep(t, a, b)

export function phaseAt(shot, t, motionSource = shot) {
  const { takeaway, top, finish } = swingEvents(motionSource)
  if (t < takeaway) return 'Address'
  if (Math.abs(t - top) < 0.0005) return 'Top of swing'
  if (t < top) return 'Backswing'
  if (t < -0.001) return 'Downswing'
  if (t < 0.001) return 'Impact'
  if (t >= shot.end.t) return 'Rest'
  if (Math.abs(t - shot.hang) < 0.001) return 'Landing'
  if (Math.abs(t - finish) < 0.0005 && t < shot.hang && Math.abs(t - shot.apex.t) > 0.001)
    return 'Finish'
  if (t < shot.hang) return Math.abs(t - shot.apex.t) < 0.001 ? 'Apex' : 'Flight'
  return sample(shot.path, t).z > 0 ? 'Bounce' : 'Roll'
}

// Hand-authored down-the-line study. Times are relative to impact, estimated
// from the three clips. Depth, joint angles and the unseen side are inferred.
// time, grip xyz (m), club rotation, chest, hips (degrees), shift, rise (m)
const woodKeys = [
  [address, -0.012, 0.836, -0.605, -1, 0, 0, 0, 0],
  [-0.818, -0.012, 0.836, -0.605, -1, 0, 0, 0, 0],
  [-0.693, -0.231, 0.858, -0.627, -23, -16, -7, -0.011, 0],
  [-0.567, -0.512, 0.978, -0.704, -69, -44, -18, -0.021, -0.003],
  [-0.446, -0.604, 1.262, -0.87, -126, -72, -31, -0.031, -0.004],
  [-0.331, -0.536, 1.56, -1.026, -205, -89, -41, -0.035, -0.004],
  [-0.281, -0.467, 1.67, -1.07, -241, -95, -43, -0.03, -0.008],
  [-0.247, -0.422, 1.699, -1.092, -259, -97, -39, -0.024, -0.013],
  [-0.18, -0.477, 1.535, -1.01, -231, -78, -17, 0.012, -0.054],
  [-0.108, -0.532, 1.202, -0.805, -158, -46, 5, 0.045, -0.079],
  [-0.061, -0.405, 1.005, -0.681, -101, -21, 19, 0.074, -0.051],
  [-0.03, -0.229, 0.887, -0.623, -56, -5, 30, 0.09, -0.025],
  [0, 0.018, 0.836, -0.605, 0, 15, 39, 0.106, 0],
  [0.03, 0.281, 0.899, -0.636, 52, 34, 48, 0.121, 0.018],
  [0.071, 0.512, 1.088, -0.735, 103, 56, 58, 0.142, 0.046],
  [0.132, 0.595, 1.422, -0.955, 164, 78, 71, 0.173, 0.085],
  [0.219, 0.483, 1.755, -1.31, 220, 100, 83, 0.204, 0.127],
  [0.303, 0.376, 1.86, -1.417, 258, 116, 91, 0.222, 0.151],
  [0.422, 0.323, 1.742, -1.44, 273, 121, 94, 0.228, 0.159],
  [0.59, 0.31, 1.687, -1.43, 274, 118, 92, 0.227, 0.156],
  [0.85, 0.314, 1.69, -1.426, 273, 116, 91, 0.225, 0.155],
]
const ironKeys = [
  [address, 0.012, 0.81, -0.465, -1, 0, 0, 0, 0],
  [-0.78, 0.012, 0.81, -0.465, -1, 0, 0, 0, 0],
  [-0.652, -0.239, 0.846, -0.511, -27, -19, -8, -0.007, 0],
  [-0.548, -0.476, 1.017, -0.604, -73, -45, -19, -0.015, -0.002],
  [-0.446, -0.557, 1.258, -0.73, -126, -65, -30, -0.023, -0.004],
  [-0.348, -0.513, 1.497, -0.875, -185, -82, -38, -0.027, -0.005],
  [-0.298, -0.46, 1.6, -0.921, -215, -88, -40, -0.024, -0.007],
  [-0.244, -0.404, 1.646, -0.955, -240, -92, -36, -0.012, -0.012],
  [-0.185, -0.444, 1.557, -0.89, -224, -79, -18, 0.012, -0.036],
  [-0.125, -0.486, 1.31, -0.684, -169, -50, 5, 0.043, -0.052],
  [-0.067, -0.392, 1.002, -0.518, -105, -23, 22, 0.073, -0.047],
  [-0.033, -0.194, 0.863, -0.457, -56, -3, 31, 0.089, -0.026],
  [0, 0.055, 0.81, -0.465, 0, 16, 37, 0.1, 0],
  [0.033, 0.31, 0.856, -0.49, 54, 38, 49, 0.115, 0.007],
  [0.08, 0.527, 1.046, -0.562, 106, 60, 59, 0.134, 0.033],
  [0.155, 0.591, 1.406, -0.784, 162, 82, 73, 0.154, 0.076],
  [0.24, 0.484, 1.696, -1.092, 222, 101, 84, 0.171, 0.122],
  [0.322, 0.399, 1.809, -1.214, 258, 113, 90, 0.182, 0.145],
  [0.424, 0.345, 1.751, -1.278, 274, 115, 92, 0.185, 0.154],
  // Hold the balanced position before the player ducks to check the flight.
  [0.562, 0.339, 1.692, -1.269, 265, 110, 89, 0.183, 0.154],
  [0.73, 0.35, 1.68, -1.253, 259, 108, 87, 0.18, 0.153],
]
const chipKeys = [
  [address, 0.083, 0.778, -0.394, -1, 5, 9, 0.025, 0],
  [-0.766, 0.083, 0.778, -0.394, -1, 5, 9, 0.025, 0],
  [-0.624, -0.065, 0.789, -0.405, -15, -7, 4, 0.023, 0],
  [-0.47, -0.276, 0.854, -0.452, -46, -23, -4, 0.022, 0],
  [-0.34, -0.41, 0.988, -0.543, -93, -40, -12, 0.019, -0.003],
  [-0.272, -0.451, 1.08, -0.612, -117, -48, -16, 0.021, -0.005],
  [-0.233, -0.455, 1.102, -0.625, -122, -50, -14, 0.024, -0.006],
  [-0.161, -0.406, 1.028, -0.571, -106, -38, -3, 0.031, -0.01],
  [-0.088, -0.235, 0.876, -0.45, -65, -18, 12, 0.047, -0.011],
  [-0.037, -0.063, 0.796, -0.403, -29, 1, 24, 0.063, -0.006],
  [0, 0.118, 0.778, -0.394, 0, 18, 32, 0.073, 0],
  [0.056, 0.346, 0.841, -0.436, 42, 36, 43, 0.088, 0.014],
  [0.124, 0.504, 1.013, -0.565, 91, 54, 55, 0.095, 0.035],
  [0.211, 0.579, 1.191, -0.754, 128, 71, 67, 0.102, 0.058],
  [0.337, 0.58, 1.257, -0.921, 151, 84, 72, 0.108, 0.075],
  [0.473, 0.562, 1.231, -0.964, 155, 89, 75, 0.109, 0.08],
  [0.68, 0.553, 1.204, -0.969, 153, 90, 76, 0.108, 0.08],
]
export function swingFamily(shot) {
  const d = shot.delivery
  if (d?.chip === true) return 'Chip'
  if (d ? /Driver|Wood/i.test(d.club) : shot.input.loft < 16) return 'Wood'
  return 'Iron'
}
const trackFor = (shot) => ({ Wood: woodKeys, Iron: ironKeys, Chip: chipKeys })[swingFamily(shot)]
export function swingEvents(shot) {
  const track = trackFor(shot)
  return {
    takeaway: track[1][0],
    top: track.reduce((a, b) => (a[4] < b[4] ? a : b))[0],
    finish: track.at(-1)[0],
  }
}

function pose(keys, t) {
  const i = keys.findIndex((k) => k[0] >= t)
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1].slice(1)
  const a = keys[i - 1],
    b = keys[i],
    p = keys[Math.max(0, i - 2)],
    n = keys[Math.min(keys.length - 1, i + 1)]
  const dt = b[0] - a[0],
    k = (t - a[0]) / dt
  return a.slice(1).map((start, j) => {
    const end = b[j + 1],
      from = (end - p[j + 1]) / (b[0] - p[0]),
      to = (n[j + 1] - start) / (n[0] - a[0])
    // Ease into local extremes to keep transitions smooth and reversible.
    const m = (start - p[j + 1]) * (end - start) > 0 ? from : 0
    const l = (n[j + 1] - end) * (end - start) > 0 ? to : 0
    return start + (end - start) * k * k * (3 - 2 * k) + dt * k * (1 - k) * ((1 - k) * m - k * l)
  })
}
const planeAxis = v(0, 0.47, 0.884).normalize()
const origin = v(0, ballRadius, 0)
const spin = (a) => new Quaternion().setFromAxisAngle(planeAxis, a * rad)
const direction = (yaw, pitch) =>
  v(
    Math.cos(yaw * rad) * Math.cos(pitch * rad),
    Math.sin(pitch * rad),
    Math.sin(yaw * rad) * Math.cos(pitch * rad),
  )

export function swingFor(shot) {
  const track = trackFor(shot)
  const d = shot.delivery
  const wood = track === woodKeys
  const chip = track === chipKeys
  const contact = track.find((k) => k[0] === 0)
  const gripAtContact = v(...contact.slice(1, 4))
  const face = d?.face ?? shot.input.direction
  const normal = direction(face, d?.dynamicLoft ?? shot.input.loft)
  const toe = direction(face + 90, 0)
  const high = toe.clone().cross(normal)
  const center = origin
    .clone()
    .addScaledVector(normal, -ballRadius)
    .addScaledVector(toe, -(d?.side ?? 0) / 1000)
    .addScaledVector(high, -(d?.height ?? 0) / 1000)
  const shaftOffset = center.clone().sub(gripAtContact)
  const clubSpeed = d ? d.clubSpeed * mph : MathUtils.clamp((shot.input.speed * mph) / 1.4, 12, 52)
  const tempo = MathUtils.clamp(clubSpeed / (chip ? 16 : wood ? 43 : 35), 0.55, 1.36)
  // The shaft wraps behind the shoulders on a full swing. A chip stays in
  // front of the chest. Rotate the entire head and hosel together in 3D.
  const finishAxis = (
    chip ? v(0.446, 0.765, 0.092) : wood ? v(-0.606, -0.097, 0.81) : v(-0.753, 0.16, 0.552)
  ).normalize()
  const basis = shaftOffset.clone().normalize()
  function raw(t) {
    // Alter the tempo near contact while keeping the address and finish times fixed.
    const u = t * (1 + (tempo - 1) * (1 - smooth(Math.abs(t), 0, 0.16)))
    const [x, y, z, angle, chest, hips, shift, rise] = pose(track, u)
    const rotation = spin(angle),
      grip = v(x, y, z)
    const wrap = smooth(u, chip ? 0.11 : 0.188, chip ? 0.408 : 0.512)
    if (wrap > 0) {
      const axis = basis.clone().applyQuaternion(rotation)
      const tilt = new Quaternion().setFromUnitVectors(axis, finishAxis)
      rotation.premultiply(new Quaternion().slerp(tilt, wrap))
    }
    const head = shaftOffset.clone().applyQuaternion(rotation).add(grip)
    return { grip, head, rotation, chest: chest * rad, hips: hips * rad, shift, rise }
  }
  // Match the local clubhead velocity, without extrapolating an entire
  // person's kinematics from five delivery settings.
  const h = 0.00001
  const correction = direction(d?.path ?? face, d?.attack ?? 0)
    .multiplyScalar(clubSpeed)
    .sub(
      raw(h)
        .head.sub(raw(-h).head)
        .divideScalar(2 * h),
    )
  return (t) => {
    const p = raw(t)
    const factor = t * (1 - smooth(Math.abs(t), 0, 0.018))
    p.grip.addScaledVector(correction, factor)
    p.head.addScaledVector(correction, factor)
    const rotate = (axis) => axis.clone().applyQuaternion(p.rotation)
    const n = rotate(normal),
      up = rotate(high),
      side = rotate(toe)
    const hosel = p.head
      .clone()
      .addScaledVector(side, -0.043)
      .addScaledVector(n, -0.01)
      .addScaledVector(up, 0.009)
    const shaft = p.grip.clone().sub(hosel).normalize()
    return { ...p, normal: n, high: up, toe: side, hosel, shaft, wood }
  }
}
