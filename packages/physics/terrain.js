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
  return (x) => {
    let lo = 0,
      hi = data.length - 1
    if (x < data[0][0] || x >= data[hi][0])
      return { z: data[x < data[0][0] ? 0 : hi][1], normal: [0, 0, 1] }
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (data[mid][0] > x) hi = mid
      else lo = mid
    }
    const [start, h] = data[lo],
      [end, k] = data[hi]
    const slope = (k - h) / (end - start),
      c = 1 / Math.hypot(1, slope)
    return { z: h + (x - start) * slope, normal: [-slope * c, 0, c] }
  }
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
  const velocity = local(state.velocity)
  velocity[2] = 0
  velocity[0] -= gravity * forward[2] * dt
  const next = groundStep(
    ball,
    { position: [0, 0, 0], velocity, omega: local(state.omega), time: state.time },
    ground.material,
    gravity * n[2],
    dt,
  )
  const x1 = x + forward[0] * next.position[0]
  const { z, normal: m } = ground.at(x1)
  const world = ([a, b, c]) => [a * m[2] + c * m[0], b, -a * m[0] + c * m[2]]
  return {
    time: next.time,
    position: [x1, y + next.position[1], z],
    velocity: world(next.velocity),
    omega: world(next.omega),
  }
}
