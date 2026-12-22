// A longitudinal section sampled from the venue. Heights are supported
// center heights relative to the initial center. No cross slope or edges.
import { groundStep } from './contact.js'
import { dot } from './equipment.js'

export function section(points) {
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    !points.some((row) => row?.[0] === 0 && row?.[1] <= 0) ||
    points.some(
      (row, i) =>
        !Array.isArray(row) ||
        row.length !== 2 ||
        !row.every(Number.isFinite) ||
        (i > 0 && row[0] <= points[i - 1][0]),
    )
  )
    throw RangeError(
      'Expected increasing [forward, supported height] terrain samples including x = 0.',
    )
  const data = structuredClone(points)
  function indexAt(x) {
    let lo = -1,
      hi = data.length
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (data[mid][0] > x) hi = mid
      else lo = mid
    }
    return lo
  }
  function sample(x) {
    const lo = indexAt(x),
      hi = lo + 1
    if (lo < 0 || hi === data.length) return { z: data[lo < 0 ? 0 : lo][1], normal: [0, 0, 1] }
    const [start, h] = data[lo],
      [end, k] = data[hi]
    const slope = (k - h) / (end - start),
      c = 1 / Math.hypot(1, slope)
    return { z: h + (x - start) * slope, normal: [-slope * c, 0, c] }
  }
  // Both endpoints of a flight step can clear the ground while an intervening
  // ridge lies above the ball. Visit the terrain vertices in travel order and
  // bracket the first penetration before the ordinary time-of-impact solve.
  sample.crossingBound = (start, end, dt, advance) => {
    const sign = end > start ? 1 : -1
    let i = indexAt(start) + (sign > 0 ? 1 : 0)
    for (; i >= 0 && i < data.length && sign * (end - data[i][0]) > 0; i += sign) {
      const [x, z] = data[i]
      if (x === start) continue
      let lo = 0,
        hi = dt
      for (let j = 0; j < 30; j++) {
        const mid = (lo + hi) / 2
        if (sign * (advance(mid).position[0] - x) < 0) lo = mid
        else hi = mid
      }
      if (advance(hi).position[2] < z) return hi
    }
    return dt
  }
  return sample
}

// Resolve slip and resistance in the local tangent frame. Include gravity
// along the slope before resolving the rolling constraint. Align the final
// velocity and spin to the new tangent without adding rotational energy.
export function followGround(ball, state, ground, gravity, dt) {
  if (!ground.at) return groundStep(ball, state, ground.material, gravity, dt)
  const [x, y] = state.position
  const { normal: n } = ground.at(x)
  const forward = [n[2], 0, -n[0]]
  const local = (v) => [dot(v, forward), v[1], dot(v, n)]
  const [vx, vy] = local(state.velocity),
    omega = local(state.omega)
  const normalGravity = gravity * n[2],
    downhill = -gravity * forward[2]
  let acceleration = downhill,
    spinUp = 0
  if (downhill) {
    // Static friction can maintain rolling without a fictitious skid at
    // the start of every tick. The contact must supply the spin-up torque.
    const { radiusM: r, inertiaFactor: k } = ball
    const rolling = downhill / (1 + k)
    const grip = Math.sqrt(ball.material.friction * ground.material.friction) * normalGravity
    const slip = Math.hypot(vx - r * omega[1], vy + r * omega[0])
    if (slip < 1e-12 && Math.abs(k * rolling) <= grip) {
      acceleration = rolling
      spinUp = rolling / r
    }
  }
  function advance(h) {
    return groundStep(
      ball,
      {
        position: [0, 0, 0],
        velocity: [vx + acceleration * h, vy, 0],
        omega: [omega[0], omega[1] + spinUp * h, omega[2]],
        time: state.time,
      },
      ground.material,
      normalGravity,
      h,
    )
  }
  const next = advance(dt)
  let moving = dt
  if (downhill && (vx || vy) && !next.velocity[0] && !next.velocity[1]) {
    // A stop can occur before this tick ends. Using the whole interval
    // would give a slow uphill ball more height than its energy permits.
    let lo = 0
    for (let i = 0; i < 30; i++) {
      const mid = (lo + moving) / 2
      const { velocity: v } = advance(mid)
      if (v[0] || v[1]) lo = mid
      else moving = mid
    }
  }
  // Gravity acts throughout the tick. Averaging the endpoint velocities
  // is exact for constant acceleration. Keep the level solver's exact
  // roll and stop distances on flat sections.
  const dx = downhill ? ((vx + next.velocity[0]) * moving) / 2 : next.position[0]
  const dy = downhill ? ((vy + next.velocity[1]) * moving) / 2 : next.position[1]
  const x1 = x + forward[0] * dx
  const { z, normal: m } = ground.at(x1)
  const world = ([a, b, c]) => [a * m[2] + c * m[0], b, -a * m[0] + c * m[2]]
  return {
    time: next.time,
    position: [x1, y + dy, z],
    velocity: world(next.velocity),
    omega: world(next.omega),
  }
}
