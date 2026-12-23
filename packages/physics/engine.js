// One clock for both interactive stepping and recording. SI [forward, right,
// up], angular velocity in rad/s, position relative to the initial ball center.
import { airStep, atmosphere, golfAero, foamAero } from './air.js'
import { collide, materials } from './contact.js'
import {
  ballMass,
  ballRadius,
  clubContact,
  impactOptions,
  withBallProperties,
  cross,
  dot,
  launchAngles,
  mph,
  rad,
  unit,
} from './equipment.js'

import { checkTee } from './turf.js'
import { section, followGround } from './terrain.js'

export const engine = 'arc-lab/materials-v2'
export const hz = 480
export const balls = Object.freeze({
  golf: Object.freeze({
    massKg: ballMass,
    radiusM: ballRadius,
    inertiaFactor: 0.4,
    material: materials.cover,
    aero: golfAero,
  }),
  // Illustrative practice ball. Measure the specific ball before fitting.
  foam: Object.freeze({
    massKg: 0.007,
    radiusM: 0.0213,
    inertiaFactor: 0.4,
    material: materials.foam,
    aero: foamAero,
  }),
})

// Exchange only bounded aerodynamic coefficients, never measured outcomes
// or executable configuration. Every other property stays on the golf preset.
export function golfWithAero(raw) {
  const limits = { dragBase: 1, dragSpin: 2, dragSlow: 1, liftSpin: 8, liftLimit: 20 }
  if (raw && Object.hasOwn(raw, 'dragLimit')) limits.dragLimit = 6
  if (raw && Object.hasOwn(raw, 'liftLow')) {
    limits.liftLow = 6
    limits.liftScale = 0.05
  }
  const fields = Object.keys(limits)
  if (
    !raw ||
    Object.getPrototypeOf(raw) !== Object.prototype ||
    Object.keys(raw).length !== fields.length ||
    fields.some(
      (key) =>
        !Object.hasOwn(raw, key) ||
        !Number.isFinite(raw[key]) ||
        raw[key] < 0 ||
        raw[key] > limits[key],
    ) ||
    raw.dragBase === 0 ||
    (Object.hasOwn(raw, 'liftLow') && raw.liftScale < 0.005)
  )
    throw RangeError('Invalid golf calibration. Check the aerodynamic coefficients.')
  return { ...balls.golf, aero: { ...golfAero, ...raw } }
}

// Keep all three calibrations independent. Missing stages preserve their
// standard properties. Measured launch bypasses the club completely.
export function golfStudy(input, profile) {
  const allowed = ['aero', 'impact', 'tee', 'ballProperties']
  if (
    !profile ||
    Object.getPrototypeOf(profile) !== Object.prototype ||
    !Object.keys(profile).length ||
    Object.keys(profile).some((key) => !allowed.includes(key) || profile[key] === undefined) ||
    (input.ball !== undefined && input.ball !== 'golf') ||
    input.head !== undefined ||
    input.faceMaterial !== undefined ||
    Boolean(input.delivery) === Boolean(input.launch) ||
    (input.launch && profile.impact !== undefined)
  )
    throw RangeError('Invalid golf study inputs.')
  const options = {
    ...input,
    ball: withBallProperties(
      profile.aero === undefined ? balls.golf : golfWithAero(profile.aero),
      profile.ballProperties,
    ),
    ...impactOptions(input.delivery, profile.impact, materials),
  }
  if (profile.tee !== undefined) {
    if (input.surface !== undefined && input.surface !== 'fairway')
      throw RangeError('Tee substitution requires a fairway control.')
    checkTee(profile.tee)
    options.surface = { ...materials.fairway, teeResponse: { ...profile.tee } }
  }
  return options
}

function resolve(table, key, label) {
  if (typeof key === 'object' && key && !Array.isArray(key)) return structuredClone(key)
  if (typeof key === 'string' && Object.hasOwn(table, key)) return table[key]
  throw RangeError('Unknown ' + label)
}

function vector(a) {
  return Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)
}

function plane(wall) {
  if (wall === null) return null
  const { normal, point, material } = wall
  if (!vector(normal) || !vector(point) || Math.abs(Math.hypot(...normal) - 1) > 1e-8)
    throw RangeError('Supply a barrier point and inward unit normal.')
  return {
    normal: [...normal],
    point: [...point],
    material: resolve(materials, material, 'barrier material'),
  }
}

// Input at the display boundary. Angles in degrees, speed in mph and spin
// in rpm. Tilt the backspin axis in the plane perpendicular to travel.
function fromLaunch({ speed, loft, direction, spin, axis }) {
  if (
    ![speed, loft, direction, spin, axis].every(Number.isFinite) ||
    speed <= 0 ||
    speed > 300 ||
    Math.abs(loft) > 90 ||
    Math.abs(direction) > 180 ||
    spin < 0 ||
    spin > 30000 ||
    Math.abs(axis) > 180
  )
    throw RangeError('Invalid ball launch.')
  const u = unit(direction, loft),
    right = unit(direction + 90, 0),
    up = cross(u, right)
  return {
    velocity: u.map((n) => n * speed * mph),
    omega: right.map(
      (n, i) => ((spin * Math.PI) / 30) * (up[i] * Math.sin(axis * rad) - n * Math.cos(axis * rad)),
    ),
  }
}

function gap({ position }, target, radius) {
  if (target.at) return position[2] - target.at(position[0]).z
  return dot(position, target.normal) - dot(target.point, target.normal) - radius
}

function slide(state, wall, radius, ground) {
  const distance = gap(state, wall, radius)
  if (distance > 1e-10) return state
  // At the wall-floor junction, constrain motion within the supporting
  // plane so the wall reaction does not drive a resting ball into the floor.
  let correction = wall.normal
  if (ground) {
    const n = ground.at ? ground.at(state.position[0]).normal : ground.normal
    const tilt = dot(wall.normal, n)
    if (Math.abs(tilt) < 1 - 1e-10)
      correction = wall.normal.map((v, i) => (v - tilt * n[i]) / (1 - tilt * tilt))
  }
  const inward = Math.min(0, dot(state.velocity, wall.normal))
  return {
    ...state,
    position: state.position.map((p, i) => p - distance * correction[i]),
    velocity: state.velocity.map((v, i) => v - inward * correction[i]),
  }
}

// Refine a swept crossing using the same dynamics on each side. Recording
// a contact only on the next image would miss fast impacts by centimeters.
function crossing(advance, dt, target, radius) {
  let lo = 0,
    hi = dt
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (gap(advance(mid), target, radius) > 0) lo = mid
    else hi = mid
  }
  return hi
}

export function createShot({
  delivery,
  launch,
  ball: profile = 'golf',
  air: weather = {},
  surface = 'fairway',
  heightM = 0,
  barrier = null,
  faceMaterial,
  head,
  terrain,
}) {
  if (Boolean(delivery) === Boolean(launch))
    throw RangeError('Supply either club delivery or ball launch.')
  if (launch && head !== undefined) throw RangeError('Head properties require a delivery.')
  if (!Number.isFinite(heightM) || heightM < 0 || heightM > 100)
    throw RangeError('Invalid launch height.')
  const ball = resolve(balls, profile, 'ball')
  const air = atmosphere(weather)
  if (air.gravity <= 0) throw RangeError('A shot to rest needs positive gravity.')
  if (terrain && heightM !== 0) throw RangeError('Supply terrain or a flat launch height.')
  const ground = {
    ...(terrain !== undefined ? { at: section(terrain) } : {}),
    normal: [0, 0, 1],
    point: [0, 0, -heightM - ball.radiusM],
    material: resolve(materials, surface, 'surface'),
  }
  let wall = plane(barrier)
  let state = { time: 0, position: [0, 0, 0], velocity: [0, 0, 0], omega: [0, 0, 0] }
  const events = []
  const properties = {
    ball,
    air,
    ground: { material: ground.material, heightM, terrain },
    barrier: wall,
  }
  function impact(kind, target) {
    const incoming = state
    const { state: out, ...budget } = collide(ball, state, target)
    state = out
    events.push({
      kind,
      time: out.time,
      position: [...out.position],
      normal: target.normal,
      incoming: incoming.velocity,
      omegaIn: incoming.omega,
      outgoing: out.velocity,
      omegaOut: out.omega,
      ...budget,
    })
  }
  if (delivery) {
    const face =
      faceMaterial ??
      (['Driver', '3 Wood', '5 Wood'].includes(delivery.club) ? 'titanium' : 'steel')
    properties.club = {
      ...clubContact(delivery, head),
      material: resolve(materials, face, 'club material'),
    }
    impact('club', properties.club)
  } else state = { ...state, ...fromLaunch(launch) }

  const initial = launchAngles(state)
  let grounded = false,
    done = false,
    tick = 0
  function setBarrier(next) {
    const candidate = plane(next)
    if (candidate && gap(state, candidate, ball.radiusM) < -1e-8)
      throw RangeError('Barrier intersects the ball or lies behind it.')
    wall = candidate
    properties.barrier = candidate
  }
  setBarrier(barrier)
  // A callback can replace a stationary wall between ticks. This does not
  // model a wall moving continuously or impart work by teleporting a surface.
  function step() {
    if (done) return state
    if (++tick > 90 * hz) throw RangeError('Shot did not settle within 90 s.')
    const until = tick / hz
    let iterations = 0
    while (until - state.time > 1e-12) {
      if (++iterations > 10) throw RangeError('Unresolved simultaneous contacts.')
      const dt = until - state.time
      const free = grounded
        ? (h) => followGround(ball, state, ground, air.gravity, h)
        : (h) => airStep(ball, state, air, h, ground.at ? -ground.at(state.position[0]).z : heightM)
      // A tangent or fully inelastic hit can leave the sphere supported by
      // the wall. Cancel only inward drift and allow immediate separation.
      const sliding =
        wall &&
        gap(state, wall, ball.radiusM) <= 1e-8 &&
        Math.abs(dot(state.velocity, wall.normal)) <= 1e-9
      const advance = sliding
        ? (h) => slide(free(h), wall, ball.radiusM, grounded ? ground : null)
        : free
      const next = advance(dt)
      let limit = dt,
        target = null
      for (const obstacle of [wall, grounded ? null : ground]) {
        if (!obstacle || (sliding && obstacle === wall)) continue
        const bound =
          obstacle.at?.crossingBound(state.position[0], next.position[0], dt, advance) ?? dt
        if (bound === dt && gap(next, obstacle, ball.radiusM) > 0) continue
        const hit = crossing(advance, bound, obstacle, ball.radiusM)
        if (hit <= limit) {
          limit = hit
          target = obstacle
        }
      }
      if (!target) {
        state = next
        break
      }
      const at = advance(limit)
      const error = gap(at, target, ball.radiusM)
      if (target.at) target.normal = target.at(at.position[0]).normal
      state = {
        ...at,
        position: at.position.map(
          (p, i) => p - error * (target.at ? Number(i === 2) : target.normal[i]),
        ),
      }
      if (dot(state.velocity, target.normal) < -1e-9)
        impact(target === ground ? 'ground' : 'barrier', target)
      if (target === ground || grounded) {
        // Replace hops below 0.1 mm with supported motion. Preserve all
        // tangential velocity and angular velocity for slip resolution.
        const normal = ground.at ? ground.at(state.position[0]).normal : ground.normal
        const up = dot(state.velocity, normal)
        grounded = up ** 2 <= 2 * air.gravity * 0.0001
        if (grounded) {
          state = {
            ...state,
            position: [
              state.position[0],
              state.position[1],
              ground.at ? ground.at(state.position[0]).z : -heightM,
            ],
            velocity: state.velocity.map((v, i) => v - up * normal[i]),
          }
          if (sliding) state = slide(state, wall, ball.radiusM, ground)
        }
      }
    }
    done = grounded && Math.hypot(...state.velocity) === 0 && Math.hypot(...state.omega) === 0
    return state
  }
  return {
    engine,
    properties,
    initial,
    events,
    step,
    setBarrier,
    get done() {
      return done
    },
    get state() {
      return state
    },
  }
}

export function simulateShot(options) {
  const { fps = 240 } = options
  if (!Number.isInteger(fps) || fps < 1 || hz % fps !== 0)
    throw RangeError('Choose an integer capture rate dividing 480 Hz.')
  const shot = createShot(options)
  const positions_m = [shot.state.position]
  let ticks = 0,
    apexM = 0
  while (!shot.done) {
    const state = shot.step()
    apexM = Math.max(apexM, state.position[2])
    if (++ticks % (hz / fps) === 0 || shot.done) positions_m.push(state.position)
  }
  const first = shot.events.find((e) => e.kind === 'ground')
  const landing = first?.position ?? [0, 0, 0]
  const end = shot.state.position
  return {
    engine,
    properties: shot.properties,
    launch: shot.initial,
    events: shot.events,
    fps,
    positions_m,
    summary: {
      carryM: Math.hypot(...landing.slice(0, 2)),
      sideM: landing[1],
      apexM,
      hangS: first?.time ?? 0,
      totalM: Math.hypot(...end.slice(0, 2)),
      restS: shot.state.time,
    },
  }
}
