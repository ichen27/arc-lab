// Convert the editor's display settings and the engine's SI samples at one
// boundary. The chart, saved tests and inspection dialog all use the same shot.
import { balls, createShot, golfWithAero } from '../packages/physics/engine.js'
import { mph, rad, yard } from '../packages/physics/equipment.js'
import { angles, validateLaunch } from './impact.js'
import { foot, initial } from './physics.js'

export const editorDefaults = { ...initial, engine: 'Materials' }

export function materialOptions({ input, delivery, atmosphere }, profile = 'golf', golfAero) {
  const { gravity, wind, bearing, surface, drag, lift, decay } = input
  const angle = bearing * rad
  const base =
      profile === 'golf' && golfAero !== undefined ? golfWithAero(golfAero) : balls[profile],
    a = base.aero
  const ball = {
    ...base,
    aero: {
      ...a,
      dragBase: a.dragBase * (drag / 100),
      dragSpin: a.dragSpin * (drag / 100),
      dragSlow: a.dragSlow * (drag / 100),
      liftSpin: a.liftSpin * (lift / 100),
      spinDecayPerS: a.spinDecayPerS * (decay / initial.decay),
    },
  }
  return {
    ...(delivery ? { delivery } : { launch: input }),
    ball,
    surface: surface.toLowerCase(),
    air: {
      ...atmosphere,
      gravity,
      wind: [wind * mph * Math.cos(angle), wind * mph * Math.sin(angle), 0],
    },
  }
}
export function materialShot(input, delivery, atmosphere) {
  const shot = createShot(materialOptions({ input, delivery, atmosphere }))
  const launch = shot.initial
  if (delivery) validateLaunch(launch)
  const path = [],
    contacts = []
  let first,
    tick = 0
  const airborneSpinRpm = []
  function record(t, [x, y, z], velocity, omega) {
    if (!first) airborneSpinRpm.push((Math.hypot(...omega) * 30) / Math.PI)
    const point = { t, x, y, z, speed: Math.hypot(...velocity) }
    path.push(point)
    return point
  }
  record(0, shot.state.position, shot.state.velocity, shot.state.omega)
  while (!shot.done) {
    const start = shot.events.length
    const { time, position, velocity } = shot.step()
    for (let i = start; i < shot.events.length; i++) {
      const e = shot.events[i]
      const point = record(e.time, [e.position[0], e.position[1], 0], e.incoming, e.omegaIn)
      first ??= point
      contacts.push({
        t: e.time,
        incomingVelocity: e.incoming,
        incomingOmega: e.omegaIn,
        velocity: e.outgoing,
        omega: e.omegaOut,
        beforeJ: e.beforeJ,
        afterJ: e.afterJ,
        absorbedJ: e.lossJ,
      })
    }
    // Decimate display samples only. Keep each contact time at full precision.
    if ((++tick % 4 === 0 || shot.done) && time > path.at(-1).t)
      record(time, position, velocity, shot.state.omega)
  }
  if (!first) throw RangeError('No airborne segment for this launch.')
  const apex = path.reduce((a, p) => (p.t <= first.t && p.z > a.z ? p : a))
  const end = path.at(-1)
  return {
    input: delivery ? { ...input, ...launch } : { ...input },
    ...(delivery
      ? { delivery: { ...delivery, ...angles(delivery), smash: launch.speed / delivery.clubSpeed } }
      : {}),
    ...(atmosphere ? { atmosphere } : {}),
    profile: 'Arc Lab materials v2',
    ground: { contacts, airborneSpinRpm, postContactLossJ: contacts.at(-1).afterJ },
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
