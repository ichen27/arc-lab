// Pebble Beach Golf Links, blue tees. The 2026 scorecard measures to green
// centres. Keep this separate from the older route fit and the in-game pins.
// https://www.pebblebeach.com/content/uploads/PebbleBeach-Scorecard.pdf
export const blueTees = [
  378, 509, 397, 333, 189, 498, 107, 416, 483, 444, 370, 202, 401, 559, 392, 400, 182, 541,
]

export const distanceYards = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / 0.9144

export function layup(route, point) {
  return {
    fromTee: Math.round(distanceYards(route[0], point)),
    toPin: Math.round(distanceYards(point, route.at(-1))),
  }
}

// The pin never moves with the camera. Rise is measured at the two ground
// contacts and excludes the pole, the camera and the terrain between them.
export function pinReading(route, projection) {
  const direct = distanceYards(route[0], route.at(-1))
  if (
    !projection ||
    ![
      projection.x,
      projection.y,
      projection.depth,
      projection.horizontal,
      projection.rise,
      projection.pitch,
    ].every(Number.isFinite)
  )
    return null
  // Ignore stale data from a different frame or a mismatched player.
  if (Math.abs(direct * 0.9144 - projection.horizontal) > 0.02) return null
  return { yards: Math.round(direct), feet: Math.round(projection.rise / 0.3048) }
}
