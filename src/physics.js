import { World, Body, Vec3 } from 'cannon-es'

// SI internally. The local frame is down the initial launch line, right and up.
// Rotate into the target frame when recording samples. Angles in degrees.
export const yard = 0.9144,
  foot = 0.3048,
  mph = 0.44704,
  rad = Math.PI / 180
export const ballRadius = 0.021335,
  ballMass = 0.04593
const R = ballRadius,
  M = ballMass,
  K = (0.5 * 1.184 * Math.PI * R * R) / M
export const clubs = {
  Driver: [158, 12, 2650],
  '3 Wood': [145, 13, 3400],
  '5 Wood': [135, 15, 4200],
  '4 Iron': [129, 15, 4600],
  '5 Iron': [121, 16, 5100],
  '6 Iron': [115, 18, 5600],
  '7 Iron': [108, 20, 6300],
  '8 Iron': [101, 22, 7300],
  '9 Iron': [94, 25, 8100],
  'Pitching wedge': [86, 28, 8800],
  'Sand wedge': [70, 34, 9400],
  'Lob wedge': [59, 38, 9100],
}
export const surfaces = {
  Fairway: [0.06, 0.8, 1.55],
  Green: [0.06, 0.81, 1.22],
  Rough: [0.035, 0.45, 3.8],
  Bunker: [0, 0.12, 7.5],
}
export const limits = {
  speed: [10, 200, 1],
  loft: [1, 65, 0.5],
  direction: [-30, 30, 0.5],
  spin: [0, 14000, 50],
  axis: [-90, 90, 1],
  wind: [0, 35, 1],
  bearing: [-180, 180, 5],
  gravity: [3.71, 18, 0.01],
  drag: [0, 150, 1],
  lift: [0, 150, 1],
  decay: [0, 12, 0.5],
}
export const initial = Object.freeze({
  speed: 158,
  loft: 12,
  direction: 0,
  spin: 2650,
  axis: 0,
  wind: 0,
  bearing: 90,
  gravity: 9.80665,
  drag: 100,
  lift: 100,
  decay: 4,
  surface: 'Fairway',
  engine: 'Dimple',
})

function check(input) {
  for (const [key, [low, high]] of Object.entries(limits)) {
    if (!Number.isFinite(input[key]) || input[key] < low || input[key] > high)
      throw RangeError('Invalid ' + key)
  }
  if (!Object.hasOwn(surfaces, input.surface) || !['Cannon', 'Dimple'].includes(input.engine))
    throw RangeError('Invalid simulation mode')
}

// Public default coefficients from the SwingScope flight study. No fitted weights.
function forces(
  params,
  air,
  [dragBase, dragSpin, dragSlow, liftSpin, liftLimit] = [0.21, 0.18, 0.1, 1.6, 3],
) {
  const scale = air ? K * (air.density / 1.184) : K
  const { axis, loft, spin, wind, bearing, direction, drag, lift, decay } = params
  const tilt = axis * rad,
    pitch = loft * rad,
    angle = (bearing - direction) * rad
  const wx = wind * mph * Math.cos(angle),
    wy = wind * mph * Math.sin(angle)
  const a = -Math.sin(tilt) * Math.sin(pitch),
    b = -Math.cos(tilt),
    c = Math.sin(tilt) * Math.cos(pitch)
  return ([vx, vy, z], t, height) => {
    const factor = air ? air.windFactor(Math.max(0, height)) : 1
    const x = vx - wx * factor,
      y = vy - wy * factor,
      u = Math.max(1e-7, Math.hypot(x, y, z))
    const ratio = Math.min(0.6, (((spin * Math.PI) / 30) * R * Math.exp((-decay * t) / 100)) / u)
    const cd = ((dragBase + dragSpin * ratio + dragSlow / (1 + (u / 28) ** 6)) * drag) / 100
    const cl = (((liftSpin * ratio) / (1 + liftLimit * ratio)) * lift) / 100
    return [
      cl * (b * z - c * y) - cd * x,
      cl * (c * x - a * z) - cd * y,
      cl * (a * y - b * x) - cd * z,
    ].map((n) => n * scale * u)
  }
}

const advance = (a, b, dt) => a.map((v, i) => v + b[i] * dt)

function midpoint(input, air, coefficients) {
  const aero = forces(input, air, coefficients)
  function accel(v, t, height) {
    const a = aero(v, t, height)
    a[2] -= input.gravity
    return a
  }
  return (p, v, t, dt) => {
    const half = advance(v, accel(v, t, p[2]), dt / 2)
    return [advance(p, half, dt), advance(v, accel(half, t + dt / 2, p[2] + (v[2] * dt) / 2), dt)]
  }
}

// Integrate the same external forces in a rigid-body world. End the stepper
// at first ground contact so both paths use the same surface response.
function cannon(input, velocity, air, coefficients) {
  const aero = forces(input, air, coefficients)
  const world = new World({ gravity: new Vec3(0, 0, -input.gravity) })
  const ball = new Body({
    mass: M,
    velocity: new Vec3(...velocity),
    linearDamping: 0,
    allowSleep: false,
  })
  world.addBody(ball)
  return (p, v, t, dt) => {
    const acc = aero(v, t, p[2])
    ball.force.set(acc[0] * M, acc[1] * M, acc[2] * M)
    world.step(dt)
    return [ball.position.toArray(), ball.velocity.toArray()]
  }
}

export function simulate(input, air, coefficients) {
  check(input)
  const { speed, loft, direction, spin, axis, surface, gravity, decay } = input
  const ca = Math.cos(direction * rad),
    sa = Math.sin(direction * rad)
  let p = [0, 0, 0],
    v = [speed * mph * Math.cos(loft * rad), 0, speed * mph * Math.sin(loft * rad)],
    t = 0
  const path = []
  const record = () =>
    path.push({
      t,
      x: p[0] * ca - p[1] * sa,
      y: p[0] * sa + p[1] * ca,
      z: p[2],
      speed: Math.hypot(...v),
    })
  record()
  const step =
    input.engine === 'Cannon'
      ? cannon(input, v, air, coefficients)
      : midpoint(input, air, coefficients)
  // Subdivide only the first step of extremely shallow launches. Both
  // steppers must produce a positive flight interval before first contact.
  const initialDt = Math.min(0.01, v[2] / (2 * gravity))
  while (t < 90) {
    const dt = t === 0 ? initialDt : 0.01
    const [next, newV] = step(p, v, t, dt)
    v = newV
    if (next[2] <= 0) {
      const fraction = p[2] / (p[2] - next[2] || 1)
      p = p.map((n, i) => n + (next[i] - n) * fraction)
      p[2] = 0
      t += dt * fraction
      record()
      break
    }
    t += dt
    p = next
    record()
  }
  if (p[2] > 0) throw RangeError('No landing within 90 seconds. Reduce lift or wind.')
  const first = path.at(-1),
    apex = path.reduce((a, b) => (a.z > b.z ? a : b))
  const [elasticity, retention, friction] = surfaces[surface]
  const backspin = ((spin * Math.PI) / 30) * R * Math.cos(axis * rad) * Math.exp((-decay * t) / 100)
  let bounced = false,
    rolling = false
  // The reference game rounds gravity to 9.81 for the hop only.
  const groundGravity = Math.round(gravity * 100) / 100
  const h = 0.02
  for (let i = 0; i < 1600; i++) {
    if (!rolling && p[2] < 0.001 && v[2] <= 0) {
      const u = Math.hypot(v[0], v[1]),
        down = -v[2]
      const tangential = bounced
        ? 0.8 * u
        : retention * Math.max(0.07 * u, u - 0.42 * down - 0.28 * backspin)
      const ratio = Math.min(1, tangential / Math.max(1e-9, u))
      v = [v[0] * ratio, v[1] * ratio, bounced ? 0 : elasticity * down]
      bounced = true
      rolling = v[2] < 0.65
    }
    if (rolling) {
      const u = Math.hypot(v[0], v[1])
      if (u < 0.12 + friction * h) {
        if (path.at(-1) !== first) path.at(-1).speed = 0
        break
      }
      const loss = Math.max(0, 1 - ((friction + 0.025 * u * u) * h) / u)
      v = [v[0] * loss, v[1] * loss, 0]
    } else v[2] -= groundGravity * h
    p = advance(p, v, h)
    p[2] = Math.max(0, p[2])
    t += h
    record()
  }
  const end = path.at(-1)
  return {
    input: { ...input },
    path,
    first,
    apex,
    end,
    carry: Math.hypot(first.x, first.y) / yard,
    total: Math.hypot(end.x, end.y) / yard,
    height: apex.z / foot,
    offline: first.y / yard,
    hang: first.t,
  }
}

export function sample(path, t) {
  if (t <= 0) return path[0]
  if (t >= path.at(-1).t) return path.at(-1)
  let lo = 0,
    hi = path.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t >= path[mid].t) lo = mid
    else hi = mid
  }
  const a = path[lo],
    b = path[hi]
  const f = (t - a.t) / (b.t - a.t)
  const mix = (k) => a[k] + (b[k] - a[k]) * f
  return { t, x: mix('x'), y: mix('y'), z: mix('z'), speed: mix('speed') }
}
