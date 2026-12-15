import { yard } from './physics.js'

// TrackMan carry is radial distance, not a distance along the target line.
export function targetPoint({ carry, offline }) {
  return { x: Math.sqrt(Math.max(0, carry ** 2 - offline ** 2)) * yard, y: offline * yard, z: 0 }
}

export function landingMiss(point, reference) {
  const goal = targetPoint(reference)
  return Math.hypot(point.x - goal.x, point.y - goal.y) / yard
}

// Keep the list small. Only open a full trace when a test is selected.
function flight(record, reference) {
  const { first, path, input, delivery } = record
  const [, x, y] = path[first]
  const stride = Math.max(1, Math.ceil(first / 34))
  const shape = []
  for (let i = 0; i < first; i += stride) shape.push([path[i][1], path[i][3]])
  shape.push([x, path[first][3]])
  return {
    carry: Math.hypot(x, y) / yard,
    total: Math.hypot(path.at(-1)[1], path.at(-1)[2]) / yard,
    offline: y / yard,
    shape,
    spin: input.spin,
    axis: input.axis,
    club: delivery?.club,
    ...(reference && { miss: landingMiss({ x, y }, reference) }),
  }
}

export function summary(
  { name, source, notes, current, pinned, trackman, reference },
  id,
  created,
) {
  return {
    name,
    source,
    notes,
    id,
    created,
    ...(reference?.prediction ? { prediction: reference.prediction } : {}),
    current: flight(current, reference),
    ...(trackman && { trackman: flight(trackman, reference) }),
    ...(pinned && { pinned: flight(pinned, reference) }),
  }
}
