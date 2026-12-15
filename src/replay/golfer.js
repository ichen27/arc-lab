import {
  Color,
  Group,
  Vector3,
  Matrix4,
  MeshStandardMaterial,
  Mesh,
  SphereGeometry,
  CylinderGeometry,
  BoxGeometry,
} from 'three'
import { smooth } from './motion.js'

const v = (x, y, z) => new Vector3(x, y, z)
const up = v(0, 1, 0)
const sideways = (a) => v(Math.cos(a), 0, -Math.sin(a))
const facing = (a) => v(Math.sin(a), 0, Math.cos(a))
const point = (a, b, t) => a.clone().lerp(b, t)

export function golfer() {
  const root = new Group(),
    materials = new Map()
  const shirt = 0x104767,
    trim = 0x68c4ac,
    pants = 0xc3b694,
    leather = 0x3d2e24,
    white = 0xf6f7ef
  const skin = 0xb87149,
    hair = 0x30271f,
    metal = 0x929fa6,
    dark = 0x172635
  function mesh(geo, color, parent = root) {
    if (!materials.has(color))
      materials.set(
        color,
        new MeshStandardMaterial({
          color: new Color(color),
          roughness: color === metal ? 0.32 : 0.86,
          metalness: color === metal ? 0.32 : 0,
        }),
      )
    const m = new Mesh(geo, materials.get(color))
    m.castShadow = true
    parent.add(m)
    return m
  }
  const sphere = new SphereGeometry(1, 18, 12)
  function oval(color, w, h, d, parent = root, x = 0, y = 0, z = 0) {
    const m = mesh(sphere, color, parent)
    m.scale.set(w, h, d)
    m.position.set(x, y, z)
    return m
  }
  function rod(color, r1, r2 = r1, depth = 1) {
    const m = mesh(new CylinderGeometry(r2, r1, 1, 16), color)
    return (a, b, across) => {
      const axis = b.clone().sub(a)
      m.position.copy(point(a, b, 0.5))
      m.scale.set(1, axis.length(), depth)
      axis.normalize()
      if (across) {
        const forward = across.clone().cross(axis).normalize()
        m.quaternion.setFromRotationMatrix(
          new Matrix4().makeBasis(axis.clone().cross(forward), axis, forward),
        )
      } else m.quaternion.setFromUnitVectors(up, axis)
    }
  }

  const seat = oval(pants, 0.183, 0.122, 0.134),
    belt = rod(leather, 0.186, 0.181, 0.82)
  const beltBuckle = oval(metal, 0.04, 0.021, 0.016)
  const belly = rod(shirt, 0.181, 0.165, 0.79),
    chest = rod(shirt, 0.165, 0.214, 0.7)
  const shoulders = oval(shirt, 0.235, 0.11, 0.138)
  const neck = rod(skin, 0.063),
    collar = rod(shirt, 0.092, 0.078)
  const head = new Group()
  root.add(head)
  oval(skin, 0.093, 0.119, 0.099, head)
  oval(skin, 0.077, 0.069, 0.074, head, 0, -0.052, 0.024)
  oval(hair, 0.097, 0.097, 0.081, head, 0, 0.017, -0.037)
  oval(skin, 0.016, 0.024, 0.019, head, 0, -0.02, 0.095)
  for (const i of [-1, 1]) {
    oval(skin, 0.016, 0.029, 0.019, head, i * 0.09, -0.009, -0.005)
    oval(hair, 0.012, 0.004, 0.004, head, i * 0.034, 0.012, 0.091)
  }
  oval(white, 0.107, 0.083, 0.118, head, 0, 0.075, -0.005)
  oval(white, 0.103, 0.012, 0.104, head, 0, 0.049, 0.098)
  oval(trim, 0.016, 0.016, 0.004, head, 0, 0.092, 0.111)
  oval(dark, 0.044, 0.01, 0.006, head, 0, 0.056, -0.12)

  const limbs = [-1, 1].map((sign) => {
    const thigh = rod(pants, 0.101, 0.071),
      knee = oval(pants, 0.071, 0.078, 0.073)
    const calf = rod(pants, 0.071, 0.061)
    const foot = new Group()
    root.add(foot)
    oval(dark, 0.064, 0.027, 0.15, foot, 0, -0.041, 0.04)
    oval(white, 0.063, 0.055, 0.145, foot, 0, -0.013, 0.04)
    oval(white, 0.059, 0.058, 0.089, foot, 0, 0.004, -0.01)
    oval(trim, 0.065, 0.017, 0.025, foot, 0, -0.009, -0.012)
    const deltoid = oval(shirt, 0.085, 0.09, 0.087)
    const sleeve = rod(shirt, 0.085, 0.064),
      seam = rod(trim, 0.065, 0.065)
    const arm = rod(skin, 0.054, 0.041),
      elbow = oval(skin, 0.041, 0.045, 0.042)
    const forearm = rod(skin, 0.047, 0.029),
      hand = oval(sign > 0 ? white : skin, 0.045, 0.063, 0.039)
    const cuff = rod(sign > 0 ? white : skin, 0.034, 0.033)
    return (p, t, pelvis, shoulderCenter, across) => {
      const lead = sign === 1
      const heel = lead ? 0 : smooth(t, -0.05, 0.38)
      const ankle = v(0.255 * sign + heel * 0.094, 0.067 + heel * 0.085, -0.95 + heel * 0.056)
      const hip = pelvis.clone().addScaledVector(sideways(p.hips), sign * 0.094)
      const leg = point(hip, ankle, 0.51).add(
        v((lead ? 0.008 : 0.03) + p.shift * (lead ? 0.24 : 0.55), 0, 0.121 - 0.56 * p.rise),
      )
      thigh(hip, leg)
      knee.position.copy(leg)
      calf(leg, ankle)
      foot.position.copy(ankle)
      foot.rotation.set(0.78 * heel, lead ? 0.29 : -0.1 + heel * 0.98, 0, 'YXZ')

      const shoulder = shoulderCenter.clone().addScaledVector(across, sign * 0.18)
      shoulder.y += Math.sin(p.chest) * sign * 0.061
      const wrist = p.grip.clone().addScaledVector(p.shaft, sign * 0.043)
      // A straighter lead arm in the backswing. The trail elbow folds toward the ribcage.
      const bend = lead ? smooth(t, 0.02, 0.24) : 1 - smooth(t, -0.18, 0.02) + smooth(t, 0.21, 0.45)
      const pole = v(sign * (0.6 + 0.2 * bend), -0.82, -0.65).applyAxisAngle(up, p.chest * 0.55)
      pole.lerp(v(0.95, -0.56, sign > 0 ? -0.28 : 0.75), smooth(t, 0.13, 0.4))
      const dir = wrist.clone().sub(shoulder).normalize()
      pole.addScaledVector(dir, -dir.dot(pole)).normalize()
      const mid = point(shoulder, wrist, 0.5)
      const radius = Math.sqrt(Math.max(0, 0.335 ** 2 - shoulder.distanceToSquared(wrist) / 4))
      const joint = mid.addScaledVector(pole, Math.min(radius, 0.038 + bend * 0.21))
      const edge = point(shoulder, joint, 0.63)
      deltoid.position.copy(shoulder)
      sleeve(shoulder, edge)
      seam(point(shoulder, joint, 0.59), edge)
      arm(edge, joint)
      elbow.position.copy(joint)
      forearm(joint, wrist)
      cuff(point(joint, wrist, 0.79), point(joint, wrist, 0.92))
      hand.position.copy(wrist)
      hand.quaternion.setFromUnitVectors(up, p.shaft)
    }
  })

  const shaft = rod(metal, 0.0065, 0.0048),
    handle = rod(dark, 0.012, 0.014)
  const socket = rod(metal, 0.01)
  const club = new Group()
  root.add(club)
  const iron = mesh(new BoxGeometry(0.016, 0.051, 0.093), metal, club)
  iron.position.x = -0.008
  const driver = oval(dark, 0.059, 0.031, 0.057, club, -0.058, 0.002, 0)
  const face = mesh(new BoxGeometry(0.003, 0.045, 0.086), 0xc8d1d2, club)
  face.position.x = -0.0015
  for (let i = -3; i <= 3; i++) {
    const groove = mesh(new BoxGeometry(0.0005, 0.00075, 0.078), 0x52616a, club)
    groove.position.y = i * 0.005
  }
  function draw(p, t) {
    const pelvis = v(p.shift, 0.908 + p.rise * 0.36, -0.97)
    const top = pelvis.clone().add(v(-0.024, 0.443 + p.rise * 0.43, 0.253 - p.rise * 1.53))
    const lateral = sideways(p.chest)
    const torso = point(pelvis, top, 0.44)
    const waist = point(pelvis, top, 0.128)
    seat.position.copy(pelvis)
    seat.rotation.y = p.hips
    belt(point(pelvis, top, 0.076), point(pelvis, top, 0.145), sideways(p.hips))
    beltBuckle.position.copy(waist).addScaledVector(facing(p.hips), 0.149)
    beltBuckle.rotation.y = p.hips
    belly(waist, torso, sideways((p.hips + p.chest) * 0.5))
    chest(torso, top, lateral)
    shoulders.position.copy(top)
    shoulders.rotation.set(0, p.chest, Math.sin(p.chest) * 0.35, 'YXZ')
    const watch = smooth(t, 0.035, 0.42)
    head.position.copy(top).add(v(0.08 * watch, 0.192, 0.102 - 0.07 * watch))
    head.rotation.set(0.64 - 0.78 * watch, watch * 1.36 + 0.11 * p.chest, 0, 'YXZ')
    neck(top, head.position)
    collar(point(top, head.position, 0.25), point(top, head.position, 0.43))
    for (const limb of limbs) limb(p, t, pelvis, top, lateral)

    const end = p.grip.clone().addScaledVector(p.shaft, 0.106)
    shaft(end, p.hosel)
    handle(p.grip.clone().addScaledVector(p.shaft, -0.125), end)
    socket(p.hosel.clone().addScaledVector(p.shaft, 0.048), p.hosel)
    iron.visible = !p.wood
    driver.visible = p.wood
    club.position.copy(p.head)
    club.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(p.normal, p.high, p.toe))
  }
  return { root, draw }
}
