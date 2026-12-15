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

export function phaseAt(shot, t) {
  const { takeaway, top, finish } = swingEvents(shot)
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

// A procedural swing, independent of the flight. Interpolate the grip, club
// rotation in the swing plane, shoulder and hip turns, weight transfer and rise.
// The middle key is constrained to the selected face position at t = 0.
const keys = [
  // time, grip xyz, club angle, chest, pelvis, lateral shift, rise
  [-1.4, 0.012, 0.81, -0.465, -1, 0, 0, 0, 0],
  [-1.21, 0.012, 0.81, -0.465, -1, 0, 0, 0, 0],
  [-0.98, -0.31, 0.88, -0.5, -32, -23, -10, -0.02, 0],
  [-0.73, -0.56, 1.16, -0.68, -103, -55, -25, -0.045, 0],
  [-0.49, -0.58, 1.52, -0.85, -180, -77, -34, -0.06, 0.015],
  [-0.285, -0.44, 1.78, -1.04, -249, -90, -39, -0.055, 0.03],
  [-0.21, -0.48, 1.65, -0.91, -226, -74, -19, -0.018, 0.015],
  [-0.125, -0.51, 1.34, -0.67, -159, -48, 2, 0.034, -0.005],
  [-0.067, -0.39, 1.04, -0.5, -100, -22, 17, 0.064, -0.022],
  [-0.033, -0.2, 0.875, -0.454, -55, -6, 26, 0.082, -0.016],
  [0, 0.055, 0.81, -0.465, 0, 16, 37, 0.1, 0],
  [0.033, 0.31, 0.875, -0.49, 55, 34, 45, 0.116, 0.02],
  [0.075, 0.52, 1.095, -0.58, 103, 56, 55, 0.128, 0.05],
  [0.16, 0.61, 1.45, -0.79, 166, 76, 67, 0.145, 0.09],
  [0.29, 0.48, 1.76, -1.12, 226, 97, 78, 0.164, 0.127],
  [0.53, 0.42, 1.86, -1.26, 312, 113, 88, 0.166, 0.152],
  [0.82, 0.43, 1.79, -1.25, 302, 106, 84, 0.162, 0.148],
  [1.24, 0.435, 1.755, -1.24, 295, 103, 82, 0.154, 0.142],
]
// The range golfer has a compact mid-iron alternative. These are authored
// poses and approximate timings, independent of the static portrait.
const ironKeys = [
  keys[0],
  [-1.03, 0.012, 0.81, -0.465, -1, 0, 0, 0, 0],
  [-0.856, -0.285, 0.856, -0.511, -31, -22, -9, -0.01, 0],
  [-0.695, -0.503, 1.038, -0.618, -79, -48, -21, -0.018, -0.002],
  [-0.54, -0.56, 1.277, -0.77, -134, -67, -32, -0.025, -0.004],
  [-0.4, -0.502, 1.518, -0.892, -189, -82, -39, -0.029, -0.002],
  [-0.31, -0.445, 1.628, -0.937, -222, -89, -41, -0.023, 0],
  [-0.244, -0.403, 1.661, -0.95, -236, -91, -35, -0.012, -0.004],
  [-0.188, -0.438, 1.57, -0.87, -224, -78, -17, 0.012, -0.02],
  [-0.125, -0.486, 1.316, -0.675, -169, -50, 5, 0.043, -0.04],
  [-0.067, -0.392, 1.002, -0.51, -105, -23, 22, 0.073, -0.035],
  [-0.033, -0.194, 0.863, -0.457, -56, -3, 31, 0.089, -0.02],
  keys[10],
  [0.033, 0.31, 0.856, -0.49, 54, 38, 49, 0.115, 0.007],
  [0.08, 0.527, 1.046, -0.562, 106, 60, 59, 0.134, 0.033],
  [0.155, 0.591, 1.406, -0.784, 162, 82, 73, 0.154, 0.076],
  [0.257, 0.484, 1.696, -1.092, 222, 101, 84, 0.171, 0.122],
  [0.39, 0.419, 1.81, -1.197, 269, 112, 89, 0.175, 0.149],
  [0.57, 0.414, 1.763, -1.239, 283, 109, 88, 0.172, 0.15],
  [0.81, 0.428, 1.715, -1.236, 264, 106, 85, 0.168, 0.147],
  [1.08, 0.433, 1.69, -1.23, 253, 104, 84, 0.164, 0.145],
]
const midIron = (shot) => /^[678] Iron$/.test(shot.delivery?.club)
const trackFor = (shot) => (midIron(shot) ? ironKeys : keys)
export function swingEvents(shot) {
  const track = trackFor(shot)
  return {
    takeaway: track[1][0],
    top: track === ironKeys ? ironKeys[7][0] : keys[5][0],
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
const gripAtContact = v(0.055, 0.81, -0.465)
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
  const wood = d ? /Driver|Wood/.test(d.club) : shot.input.loft < 16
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
  const tempo = MathUtils.clamp(clubSpeed / 35, 0.55, 1.36)
  function raw(t) {
    // Alter the tempo near contact while keeping the address and finish times fixed.
    const u = t * (1 + (tempo - 1) * (1 - smooth(Math.abs(t), 0, 0.22)))
    const [x, y, z, angle, chest, hips, shift, rise] = pose(track, u)
    const rotation = spin(angle),
      grip = v(x, y, z)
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
